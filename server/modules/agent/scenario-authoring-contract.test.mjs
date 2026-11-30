import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const skillRoot = new URL("../../../.agents/skills/", import.meta.url);

async function instruction(path) {
  return readFile(new URL(path, skillRoot), "utf8");
}

test("shared scenario instructions retain coverage, mutation and continuation boundaries", async () => {
  const [entry, coverage, review, safety, continuation, discovery, exploration, reliability] = await Promise.all([
    instruction("write-e2e-scenarios/SKILL.md"),
    instruction("write-e2e-scenarios/references/scenario-coverage.md"),
    instruction("write-e2e-scenarios/references/scenario-review.md"),
    instruction("write-e2e-scenarios/references/data-safety.md"),
    instruction("ask-qa/references/workflow-contract.md"),
    instruction("write-e2e-scenarios/references/flow-discovery.md"),
    instruction("ask-qa/references/exploration-context.md"),
    instruction("write-e2e-scenarios/references/reliable-e2e.md"),
  ]);

  assert.match(entry, /Target at least three distinct supported scenarios per flow/);
  assert.match(coverage, /not a quota or cap/);
  assert.match(coverage, /Never invent cases or duplicate equivalent outcomes/);
  assert.match(coverage, /write the Gherkin now, even without a live submission/);
  assert.match(coverage, /exact-record assertion/);
  assert.match(coverage, /actual outcome unverified/);
  assert.match(safety, /before any live mutation apply the full procedure/);
  assert.match(review, /For every flow report the count/);
  assert.match(coverage, /including one split across batches/);
  assert.match(coverage, /including when the total is 12 or fewer/);
  assert.match(exploration, /active PRD expectation can support scenario authoring without a live observation/);
  assert.match(reliability, /active PRD can establish the expected business outcome/);
  assert.match(continuation, /unfinished branches within a reviewed batch/);
  assert.doesNotMatch(discovery, /missing live evidence still blocks affected scenario authoring/);
});
