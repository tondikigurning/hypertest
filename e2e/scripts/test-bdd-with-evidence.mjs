import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scenarioCatalog } from "../../server/modules/catalog/scenario-catalog.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(appDir, "..");
const args = process.argv.slice(2);
const featuresDir = path.join(appDir, "tests", "bdd", "features");
const scenarioIdPattern = /^[A-Z]{2,4}_[A-Z0-9_]+_E2E_\d{3,4}$/;
const nodeMajorVersion = Number(process.versions.node.split(".")[0]);
const bddEnvironment = { ...process.env };
if (nodeMajorVersion >= 26) {
  bddEnvironment.NODE_OPTIONS = [bddEnvironment.NODE_OPTIONS, "--no-experimental-webstorage"]
    .filter(Boolean)
    .join(" ");
}
const environment = process.env.ENVIRONMENT_ID;
if (environment && (!/^[a-z0-9-]+$/.test(environment) || !process.env.DATABASE_URL))
  throw new Error("Set a valid ENVIRONMENT_ID and DATABASE_URL together.");
bddEnvironment.HYPERTEST_STEP_EVIDENCE = environment ? "1" : "0";

function run(command, commandArgs, cwd, env = process.env) {
  return spawnSync(command, commandArgs, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
    env,
  });
}

function requestedScenarioIds(playwrightArgs) {
  const grepValues = [];
  for (let index = 0; index < playwrightArgs.length; index += 1) {
    const arg = playwrightArgs[index];
    if (arg === "-g" || arg === "--grep") {
      if (!playwrightArgs[index + 1]) return null;
      grepValues.push(playwrightArgs[++index]);
    } else if (arg.startsWith("--grep=")) {
      grepValues.push(arg.slice("--grep=".length));
    }
  }
  if (grepValues.length !== 1) return null;

  const values = grepValues[0].split(/\s+or\s+|\|/i).map((value) => value.trim().replace(/^@/, ""));
  if (!values.length || values.some((value) => !scenarioIdPattern.test(value))) return null;
  return [...new Set(values)];
}

function scopeGenerationToGrep(playwrightArgs, env) {
  const ids = requestedScenarioIds(playwrightArgs);
  if (!ids) return [];

  const catalog = scenarioCatalog(featuresDir);
  const selected = ids.map((id) => {
    const matches = catalog.filter((scenario) => scenario.id === id);
    if (matches.length !== 1) {
      throw new Error(`${id} must identify one BDD scenario. Found ${matches.length}.`);
    }
    return matches[0];
  });
  env.BDD_FEATURES = JSON.stringify([...new Set(selected.map(({ file }) => `tests/bdd/features/${file}`))]);
  return ["--tags", ids.map((id) => `@${id}`).join(" or ")];
}

if (process.env.DATABASE_URL) {
  const syncCatalog = spawnSync(
    process.execPath,
    [path.join(repoRoot, "server/modules/catalog/sync-catalog.mjs")],
    { cwd: repoRoot, stdio: "inherit", env: process.env, windowsHide: true },
  );
  if (syncCatalog.error) throw syncCatalog.error;
  if (syncCatalog.status !== 0) process.exit(syncCatalog.status ?? 1);
}

const generationTags = scopeGenerationToGrep(args, bddEnvironment);
const generate = run("pnpm", ["exec", "bddgen", "--config=playwright.bdd.config.ts", ...generationTags], appDir, bddEnvironment);
if (generate.error) throw generate.error;
if (generate.status !== 0) process.exit(generate.status ?? 1);

const sourceResults = path.join(repoRoot, "temp/test-results/tenants/bdd.results.json");
const runResults = path.join(appDir, "test-results", `bdd-evidence-${process.pid}-${Date.now()}.results.json`);
const runId = randomUUID();
const eventsPath = `${runResults}.events`;
const importScript = path.join(repoRoot, "server/modules/results/import-results.mjs");
const importResults = (phase) => spawnSync(process.execPath, [importScript, environment, runId, runResults, eventsPath, phase], {
  cwd: repoRoot, stdio: "inherit", env: process.env, windowsHide: true,
});
const playwright = run(
  "pnpm",
  ["exec", "playwright", "test", "--config=playwright.bdd.config.ts", ...args],
  appDir,
  { ...bddEnvironment, AGGREGATE_REPORT: process.env.AGGREGATE_REPORT || "1", BDD_RESULTS_FILE: runResults,
    ...(environment ? { EVENTS_FILE: eventsPath, HYPERTEST_STEP_EVIDENCE: "1" } : {}) },
);
if (playwright.error) throw playwright.error;
const testExitCode = playwright.status ?? 1;

let evidenceExitCode = 0;
if (fs.existsSync(runResults)) {
  let importExitCode = 0;
  if (environment) importExitCode = importResults("before").status ?? 1;
  const evidence = importExitCode === 0
    ? run("pnpm", ["test:evidence", "--push", "--auto", "--results", runResults, ...(environment ? ["--environment", environment, "--run-id", runId] : [])], repoRoot)
    : { status: 1 };
  if (evidence.error) throw evidence.error;
  evidenceExitCode = evidence.status ?? 1;
  if (environment && importExitCode === 0) {
    const imported = importResults(evidenceExitCode ? "failed" : "after");
    if (imported.status !== 0) evidenceExitCode = 1;
  }
  fs.copyFileSync(runResults, sourceResults);
  if (evidenceExitCode === 0) fs.rmSync(runResults, { force: true });
  if (environment && evidenceExitCode === 0) fs.rmSync(eventsPath, { force: true });
} else {
  console.warn("BDD did not produce a results file; evidence upload was skipped.");
}

if (testExitCode !== 0) process.exit(testExitCode);
if (evidenceExitCode !== 0) process.exit(evidenceExitCode);
