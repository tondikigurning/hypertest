import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { scenarioCatalog } from "../../server/modules/catalog/scenario-catalog.mjs";

const cwd = process.env.BDD_PREFLIGHT_WORKSPACE ? join(process.env.BDD_PREFLIGHT_WORKSPACE, "e2e") : fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const ids = [...new Set(process.argv.slice(2))];
if (ids.some((id) => !/^[A-Z]{2,4}_[A-Z0-9_]+_E2E_\d{3,4}$/.test(id))) {
  throw new Error("Supply exact scenario IDs or omit them to check all registered scenarios.");
}

function resolveExpectedSelection() {
  if (!ids.length) return [];
  const features = join(cwd, "tests", "bdd", "features");
  const catalog = scenarioCatalog(features);
  const fromBdd = createRequire(require.resolve("playwright-bdd"));
  const { generateMessages } = fromBdd("@cucumber/gherkin");
  const { IdGenerator, SourceMediaType } = fromBdd("@cucumber/messages");
  const compiled = new Map();
  return ids.map((id) => {
    const matches = catalog.filter((entry) => entry.id === id);
    if (matches.length !== 1) throw new Error(id + " must identify one source scenario. Found " + matches.length + ".");
    const { file, line } = matches[0];
    if (!compiled.has(file)) {
      const envelopes = generateMessages(
        readFileSync(join(features, file), "utf8"),
        file,
        SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN,
        { includeSource: false, includeGherkinDocument: false, includePickles: true, newId: IdGenerator.uuid() },
      );
      if (envelopes.some((item) => item.parseError)) throw new Error("Unable to parse " + file);
      compiled.set(file, envelopes.flatMap(({ pickle }) => pickle ? [pickle] : []));
    }
    const count = compiled.get(file).filter((pickle) => pickle.tags.some((tag) => tag.name === "@" + id)).length;
    if (!count) throw new Error(id + " has no executable instances in " + file);
    return { id, file, line, count };
  });
}

const expected = resolveExpectedSelection();
mkdirSync(join(cwd, "test-results"), { recursive: true });
const output = mkdtempSync(join(cwd, "test-results", "preflight-"));
const env = {
  ...process.env,
  BDD_PREFLIGHT_DIR: output,
  SELECTED_ENV: "preflight",
  OUTPUT_DIR: join(output, "results"),
  BDD_FEATURES: expected.length
    ? JSON.stringify([...new Set(expected.map(({ file }) => `tests/bdd/features/${file}`))])
    : "",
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
  const project = expected.length && expected.every(({ file }) => file.startsWith("organization-management/"))
    ? ["--project=bdd-chromium-org"]
    : [];
  const report = JSON.parse(run("Playwright collection", require.resolve("@playwright/test/cli"), [
    "test", config, "--list", "--no-deps", "--reporter=json", ...project, ...grep,
  ], true));
  const specs = (suites) => suites.flatMap((suite) => [...(suite.specs ?? []), ...specs(suite.suites ?? [])]);
  const collected = specs(report.suites).filter((spec) => spec.tags?.some((tag) => /_E2E_\d+$/.test(tag)) && (!project.length || spec.tests.some(({ projectName }) => projectName === "bdd-chromium-org")));
  if (!collected.length) throw new Error("Playwright collected no tagged scenarios.");
  for (const { id, file, line, count } of expected) {
    const matches = collected.filter((spec) => spec.tags.some((tag) => tag.replace(/^@/, "") === id));
    const expectedPath = "/tests/bdd/features/" + file + ".spec.js";
    const instances = matches.flatMap((spec) => spec.tests
      .filter(({ projectName }) => !project.length || projectName === "bdd-chromium-org")
      .map(({ projectName }) => ({
        title: spec.title,
        project: projectName,
        file: spec.file.replaceAll("\\", "/").split("/tests/bdd/features/").pop(),
        line: spec.line,
      })));
    const wrongPath = matches.some((spec) => !("/" + spec.file.replaceAll("\\", "/")).endsWith(expectedPath));
    if (wrongPath || instances.length !== count || new Set(instances.map((instance) => instance.project)).size !== 1) {
      throw new Error("Collection mismatch for " + id + " at " + file + ":" + line +
        ". Expected " + count + " instances in one project, found " + instances.length +
        ". Collection details: " + JSON.stringify(instances.slice(0, 10)) +
        (instances.length > 10 ? " (first 10 shown)" : ""));
    }
    console.log(JSON.stringify({ id, file, line, instances }));
  }
  console.log("E2E types and bindings passed. Collected " + collected.reduce((count, spec) => count + spec.tests.length, 0) + " tagged test instances.");
} finally {
  rmSync(output, { recursive: true, force: true });
}
