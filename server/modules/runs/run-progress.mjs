/** Reduce trusted reporter events into a run view. Each outline example keeps its own test ID. */
export function createRunProgress() {
  return { status: "pending", tests: {}, startedAt: null, finishedAt: null };
}

function allBddStepsPassed(test) {
  const steps = (test.steps || []).filter((step) => step.bddPassed);
  const total = steps[0]?.bddTotal;
  return (
    Number.isInteger(total) &&
    total > 0 &&
    steps.length === total &&
    steps.every((step) => step.bddTotal === total && step.status === "passed") &&
    new Set(steps.map((step) => step.bddIndex)).size === total &&
    steps.every((step) => step.bddIndex >= 1 && step.bddIndex <= total)
  );
}

export function applyRunEvent(state, event) {
  const next = { ...state, tests: { ...state.tests } };
  if (event.type === "run-started") {
    next.status = "running";
    next.startedAt = event.at;
    for (const test of event.tests) {
      if (test.testId && !next.tests[test.testId]) next.tests[test.testId] = { ...test, status: "pending" };
    }
  } else if (event.type === "test-started" && next.tests[event.testId]) {
    next.tests[event.testId] = { ...next.tests[event.testId], status: "running", startedAt: event.at };
  } else if (event.type === "step-started" && next.tests[event.testId]) {
    const test = next.tests[event.testId];
    next.tests[event.testId] = {
      ...test,
      steps: [...(test.steps || []), { id: event.stepId, title: event.title, status: "running" }],
    };
  } else if (event.type === "step-finished" && next.tests[event.testId]) {
    const test = next.tests[event.testId];
    next.tests[event.testId] = {
      ...test,
      steps: (test.steps || []).map((step) =>
        step.id === event.stepId
          ? {
              ...step,
              status: event.status,
              durationMs: event.durationMs,
              bddIndex: event.bddIndex,
              bddTotal: event.bddTotal,
              bddPassed: event.bddPassed,
            }
          : step,
      ),
    };
  } else if (event.type === "test-finished" && next.tests[event.testId]) {
    const test = next.tests[event.testId];
    next.tests[event.testId] = {
      ...test,
      steps: (test.steps || []).map((step) => (step.status === "running" ? { ...step, status: "interrupted" } : step)),
      status: allBddStepsPassed(test) ? "passed" : event.status,
      startedAt: event.startedAt,
      finishedAt: event.at,
      durationMs: event.durationMs,
      bddStepIds: event.bddStepIds,
      attachments: event.attachments ?? [],
      error: event.error,
    };
  } else if (event.type === "run-finished") {
    next.status = event.status;
    next.finishedAt = event.at;
    for (const [id, test] of Object.entries(next.tests)) {
      if (test.status === "pending" || test.status === "running")
        next.tests[id] = {
          ...test,
          status: allBddStepsPassed(test) ? "passed" : "interrupted",
          steps: (test.steps || []).map((step) =>
            step.status === "running" ? { ...step, status: "interrupted" } : step,
          ),
        };
    }
  }
  return next;
}

/** Preserve a pass only when all BDD steps were recorded before the worker exited. */
export function interruptRun(state, at = new Date().toISOString()) {
  if (state.finishedAt) return state;
  const next = { ...state, status: "interrupted", finishedAt: at, tests: { ...state.tests } };
  for (const [id, test] of Object.entries(next.tests)) {
    if (test.status === "pending" || test.status === "running")
      next.tests[id] = {
        ...test,
        status: allBddStepsPassed(test) ? "passed" : "interrupted",
        steps: (test.steps || []).map((step) =>
          step.status === "running" ? { ...step, status: "interrupted" } : step,
        ),
      };
  }
  return next;
}
