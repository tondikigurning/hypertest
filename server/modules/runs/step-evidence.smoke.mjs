import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { createRunEventReader } from "./run-event-reader.mjs";

const root = resolve(import.meta.dirname, "../../..");
const require = createRequire(join(root, "e2e/package.json"));
const { chromium } = require("playwright");
const bdd = require.resolve("playwright-bdd");
const bddgen = join(dirname(bdd), "cli/index.js");
const playwright = join(dirname(require.resolve("@playwright/test")), "cli.js");
const source = (file) => JSON.stringify(join(root, file).replaceAll("\\", "/"));

function run(command, args, options) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [command, ...args], { ...options, windowsHide: true });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolvePromise({ code, output }));
  });
}

test("BDD screenshots and failure status follow each example and background step", { timeout: 90000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "hypertest-step-evidence-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = join(directory, "playwright.config.ts");
  const events = join(directory, "events.jsonl");
  await writeFile(join(directory, "package.json"), '{"type":"module"}');
  await writeFile(
    join(directory, "example.feature"),
    `Feature: Local evidence
  Background:
    Given a local page
  @TEN_EVIDENCE_E2E_001
  Scenario Outline: Example results
    When the value is "<value>"
    Then the example succeeds
    Examples:
      | value |
      | pass  |
      | fail  |
  @TEN_EVIDENCE_E2E_002
  Scenario: Closed page
    When the page is closed
  @TEN_EVIDENCE_E2E_003
  Scenario: Interrupted step
    When the step times out
  @TEN_EVIDENCE_E2E_004 @cleanup_failure
  Scenario: Cleanup failure
    Then the example succeeds
  @TEN_EVIDENCE_E2E_005
  Scenario: Skipped step
    When the scenario skips
    Then the example succeeds
`,
  );
  await writeFile(
    join(directory, "steps.ts"),
    `import { createBdd } from ${JSON.stringify(bdd.replaceAll("\\", "/"))};
import { test, expect } from ${source("e2e/tests/bdd/fixtures/base.fixture.ts")};
const { Given, When, Then, Before, After } = createBdd(test);
Before(async () => { await test.step('preparation', async () => {}); });
After({ tags: '@cleanup_failure' }, async () => { throw new Error('cleanup failed'); });
Given('a local page', async ({ page }) => { await page.setContent('<input id="password" type="text" value="secret"><h1>Example</h1>'); });
When('the value is {string}', async ({ page }, value) => { await page.locator('h1').textContent(); expect(value).toBe('pass'); });
Then('the example succeeds', async ({ page }) => { await expect(page.locator('h1')).toHaveText('Example'); });
When('the page is closed', async ({ page }) => { await page.close(); });
When('the step times out', async ({ $testInfo }) => { $testInfo.setTimeout(2000); await new Promise(resolve => setTimeout(resolve, 5000)); });
When('the scenario skips', async () => { test.skip(true, 'fixture skip'); });
`,
  );
  await writeFile(
    config,
    `import { defineBddProject } from ${JSON.stringify(bdd.replaceAll("\\", "/"))};
export default { timeout: 30000, workers: 1, retries: 0,
  projects: [defineBddProject({ name: 'local', features: 'example.feature', steps: ['steps.ts', ${source("e2e/tests/bdd/fixtures/step-evidence.ts")}], importTestFrom: ${source("e2e/tests/bdd/fixtures/base.fixture.ts")}, outputDir: 'generated' })],
  reporter: [[${source("server/modules/runs/playwright-reporter.mjs")}]],
  outputDir: 'output', use: { screenshot: 'on', video: 'off' } };
`,
  );
  const options = {
    cwd: directory,
    env: { ...process.env, EVENTS_FILE: events, HYPERTEST_STEP_EVIDENCE: "1", SELECTED_ENV: "stt1" },
  };
  const generation = await run(bddgen, ["--config", config], options);
  assert.equal(generation.code, 0, generation.output);
  const execution = await run(playwright, ["test", "--config", config], options);
  assert.equal(execution.code, 1, execution.output);
  const progress = createRunEventReader(events)(true);
  const examples = Object.values(progress.tests).filter((item) => item.scenarioId === "TEN_EVIDENCE_E2E_001");
  assert.equal(examples.length, 2, execution.output);
  assert.deepEqual(
    examples.map((example) => example.status),
    ["passed", "failed"],
  );
  assert.deepEqual(
    examples.map((example) =>
      example.steps.filter((step) => example.bddStepIds.includes(step.id)).map((step) => step.status),
    ),
    [
      ["passed", "passed", "passed"],
      ["passed", "failed"],
    ],
  );
  assert.deepEqual(
    examples.map((example) =>
      example.attachments.filter((item) => item.name?.startsWith("bdd-step-")).map((item) => item.name),
    ),
    [
      ["bdd-step-1", "bdd-step-2", "bdd-step-3"],
      ["bdd-step-1", "bdd-step-2"],
    ],
  );
  for (const example of examples) {
    for (const attachment of example.attachments.filter((item) => item.name?.startsWith("bdd-step-"))) {
      assert.ok((await readFile(attachment.path)).length > 100, "screenshot has contents");
      const index = Number(attachment.name.slice("bdd-step-".length)) - 1;
      assert.equal(attachment.stepId, example.bddStepIds[index], "screenshot references its own step");
    }
  }
  const closed = Object.values(progress.tests).find((item) => item.scenarioId === "TEN_EVIDENCE_E2E_002");
  assert.equal(closed.status, "passed");
  assert.equal(closed.bddStepIds.length, 2);
  assert.deepEqual(
    closed.attachments.filter((item) => item.name?.startsWith("bdd-step-")).map((item) => item.name),
    ["bdd-step-1"],
  );
  const timedOut = Object.values(progress.tests).find((item) => item.scenarioId === "TEN_EVIDENCE_E2E_003");
  assert.equal(timedOut.status, "timedOut");
  assert.ok(timedOut.steps.some((step) => step.status === "failed" || step.status === "interrupted"));
  const cleanup = Object.values(progress.tests).find((item) => item.scenarioId === "TEN_EVIDENCE_E2E_004");
  assert.equal(cleanup.status, "passed");
  assert.match(cleanup.error, /cleanup failed/);
  const skipped = Object.values(progress.tests).find((item) => item.scenarioId === "TEN_EVIDENCE_E2E_005");
  assert.equal(skipped.status, "skipped");
  const screenshot = examples[0].attachments.find((item) => item.name === "bdd-step-1");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const image = (await readFile(screenshot.path)).toString("base64");
    const pixel = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return [...context.getImageData(20, 18, 1, 1).data].slice(0, 3);
    }, image);
    assert.deepEqual(pixel, [255, 0, 255], "visible password field is masked");
  } finally {
    await browser.close();
  }
  const disabledEvents = join(directory, "disabled.jsonl");
  const disabledOptions = {
    ...options,
    env: { ...options.env, EVENTS_FILE: disabledEvents, HYPERTEST_STEP_EVIDENCE: "0" },
  };
  const disabledGeneration = await run(bddgen, ["--config", config], disabledOptions);
  assert.equal(disabledGeneration.code, 0, disabledGeneration.output);
  const disabledRun = await run(
    playwright,
    ["test", "--config", config, "--grep", "Example results|Cleanup failure"],
    disabledOptions,
  );
  assert.equal(disabledRun.code, 1, disabledRun.output);
  const disabledProgress = createRunEventReader(disabledEvents)(true);
  assert.ok(
    Object.values(disabledProgress.tests).every(
      (item) =>
        !item.attachments.some((attachment) => attachment.name?.startsWith("bdd-step-")) &&
        Array.isArray(item.bddStepIds),
    ),
  );
  assert.equal(
    Object.values(disabledProgress.tests).find((item) => item.scenarioId === "TEN_EVIDENCE_E2E_004").status,
    "passed",
  );
});
