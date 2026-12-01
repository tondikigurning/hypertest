import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const cwd = process.env.BDD_PREFLIGHT_WORKSPACE ? join(process.env.BDD_PREFLIGHT_WORKSPACE, "e2e") : fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const ids = [...new Set(process.argv.slice(2))];
if (ids.some((id) => !/^[A-Z]{2,4}_[A-Z0-9_]+_E2E_\d{3,4}$/.test(id))) {
  throw new Error("Supply exact scenario IDs or omit them to check all registered scenarios.");
}

mkdirSync(join(cwd, "test-results"), { recursive: true });
const output = mkdtempSync(join(cwd, "test-results", "preflight-"));
const env = {
  ...process.env,
  BDD_PREFLIGHT_DIR: output,
  SELECTED_ENV: "preflight",
  OUTPUT_DIR: join(output, "results"),
  BDD_FEATURES: "",
  EVENTS_FILE: "",
  STORAGE_STATE: "",
  SETUP_AUTH_FILE: "",
};
for (const key of Object.keys(env)) {
  if (/^(E2E_|CLOUDFLARE_R2_|DATABASE_URL$)/.test(key)) delete env[key];
}

function run(label, cli, args, capture = false) {
  const started = performance.now();
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd,
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (result.stdout) process.stderr.write(result.stdout.slice(0, 6000));
    throw new Error(label + " failed.");
  }
  console.log(label + ": " + Math.round(performance.now() - started) + " ms");
  return result.stdout;
}

try {
  run("E2E typecheck", require.resolve("typescript/bin/tsc"), ["-p", "tsconfig.json"]);
  const config = "--config=playwright.bdd.config.ts";
  run("BDD generation", join(dirname(require.resolve("playwright-bdd")), "cli", "index.js"), [config]);
  const grep = ids.length ? ["--grep", "(?:^|\\s)@(?:" + ids.join("|") + ")(?=\\s|$)"] : [];
  const report = JSON.parse(run("Playwright collection", require.resolve("@playwright/test/cli"), [
    "test", config, "--list", "--no-deps", "--reporter=json", ...grep,
  ], true));
  const specs = (suites) => suites.flatMap((suite) => [...(suite.specs ?? []), ...specs(suite.suites ?? [])]);
  const collected = specs(report.suites).filter((spec) => spec.tags?.some((tag) => /_E2E_\d+$/.test(tag)));
  const missing = ids.filter((id) => !collected.some((spec) => spec.tags.includes(id) || spec.tags.includes("@" + id)));
  if (!collected.length || missing.length) throw new Error("Missing executable selection: " + (missing.join(", ") || "no scenarios"));
  if (ids.length) {
    for (const { file, line, title, tests } of collected) {
      console.log(JSON.stringify({ file, line, title, instances: tests.length }));
    }
  }
  console.log("E2E types and bindings passed. Collected " + collected.reduce((count, spec) => count + spec.tests.length, 0) + " tagged test instances.");
} finally {
  rmSync(output, { recursive: true, force: true });
}
