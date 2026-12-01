import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const skillRoot = new URL("../../../.agents/skills/", import.meta.url);

function instruction(path) {
  return readFile(new URL(path, skillRoot), "utf8");
}

test("scenario guidance preserves business outcomes, data safety and host review boundaries", async () => {
  const [coverage, safety, workflow] = await Promise.all([
    instruction("write-e2e-scenarios/references/scenario-coverage.md"),
    instruction("write-e2e-scenarios/references/data-safety.md"),
    instruction("ask-qa/references/workflow-contract.md"),
  ]);

  assert.doesNotMatch(coverage, /at least three|up to 12 flows/i);
  assert.match(coverage, /resulting business state on the exact record/);
  assert.match(coverage, /active PRD can support drafting success before live submission/);
  assert.match(safety, /before any live mutation apply the full procedure/);
  assert.match(workflow, /implement and check the approved group before writing the next group/);
  assert.match(workflow, /Q-Rex reviews cumulative changed/);
});
