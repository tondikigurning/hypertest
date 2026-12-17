import assert from "node:assert/strict";
import test from "node:test";
import { applyRunEvent, createRunProgress, interruptRun } from "./run-progress.mjs";

function progress(events) {
  return events.reduce(applyRunEvent, createRunProgress());
}

const started = [
  { type: "run-started", tests: [{ testId: "one", scenarioId: "TEN_TEST_E2E_001" }] },
  { type: "test-started", testId: "one" },
  { type: "step-started", testId: "one", stepId: 1, title: "Given" },
];

test("a completed BDD scenario stays passed when teardown fails", () => {
  const state = progress([
    ...started,
    { type: "step-finished", testId: "one", stepId: 1, status: "passed", bddIndex: 1, bddTotal: 1, bddPassed: true },
    { type: "test-finished", testId: "one", status: "failed", error: "cleanup failed" },
  ]);
  assert.equal(state.tests.one.status, "passed");
  assert.equal(state.tests.one.error, "cleanup failed");
});

test("partial steps and failed steps cannot establish a pass", () => {
  for (const step of [
    { status: "passed", bddIndex: 1, bddTotal: 2, bddPassed: true },
    { status: "failed", bddIndex: 1, bddTotal: 1, bddPassed: false },
  ]) {
    const state = progress([
      ...started,
      { type: "step-finished", testId: "one", stepId: 1, ...step },
      { type: "test-finished", testId: "one", status: "failed" },
    ]);
    assert.equal(state.tests.one.status, "failed");
  }
});

test("a worker interruption preserves a proven completed scenario", () => {
  const state = progress([
    ...started,
    { type: "step-finished", testId: "one", stepId: 1, status: "passed", bddIndex: 1, bddTotal: 1, bddPassed: true },
  ]);
  assert.equal(interruptRun(state).tests.one.status, "passed");
});
