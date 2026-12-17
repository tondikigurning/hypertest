import assert from "node:assert/strict";
import test from "node:test";
import { mergeRunResults } from "./merge-run-results.mjs";

test("a passed result does not retain a Playwright teardown error", () => {
  const results = [{ meta: { id: "TEN_TEST_E2E_001" }, status: "failed", error: "Scenario failed." }];
  const progress = { tests: { one: { testId: "one", scenarioId: "TEN_TEST_E2E_001", status: "passed" } } };
  const merged = mergeRunResults(results, progress)[0];
  assert.equal(merged.status, "passed");
  assert.equal(merged.error, undefined);
});

test("a failed outline example keeps the whole scenario failed", () => {
  const results = [{ meta: { id: "TEN_TEST_E2E_001" } }];
  const progress = {
    tests: {
      one: { testId: "one", scenarioId: "TEN_TEST_E2E_001", status: "passed" },
      two: { testId: "two", scenarioId: "TEN_TEST_E2E_001", status: "failed" },
    },
  };
  assert.equal(mergeRunResults(results, progress)[0].status, "failed");
});

test("retains each example's step outcomes with its result", () => {
  const steps = [{ id: 1, title: "When the request fails", status: "failed" }];
  const results = [{ meta: { id: "TEN_TEST_E2E_001" }, executedAt: "2026-01-01" }];
  const progress = {
    tests: { example: { testId: "example", scenarioId: "TEN_TEST_E2E_001", status: "failed", steps } },
  };
  assert.deepEqual(mergeRunResults(results, progress)[0].examples[0].steps, steps);
});

test("retains only identified Gherkin steps in execution order", () => {
  const steps = [
    { id: 10, title: "setup helper", status: "passed" },
    { id: 11, title: "Given a page", status: "passed" },
    { id: 12, title: "When it fails", status: "failed" },
  ];
  const results = [{ meta: { id: "TEN_TEST_E2E_001" }, executedAt: "2026-01-01" }];
  const progress = {
    tests: {
      example: { testId: "example", scenarioId: "TEN_TEST_E2E_001", status: "failed", steps, bddStepIds: [11, 12] },
    },
  };
  assert.deepEqual(mergeRunResults(results, progress)[0].examples[0].steps, steps.slice(1));
});
