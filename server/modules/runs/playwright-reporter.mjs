import fs from "node:fs";
import path from "node:path";

const SCENARIO_ID = /^@?[A-Z]{2,4}_[A-Z0-9_]+_E2E_\d{3,4}$/;

/** Append-only events for the Automation worker; each Playwright example keeps its own test ID. */
export default class AutomationReporter {
  constructor() {
    const output = process.env.EVENTS_FILE;
    if (!output || !path.isAbsolute(output)) throw new Error("EVENTS_FILE must be an absolute path");
    this.output = output;
    this.secrets = Object.entries(process.env)
      .filter(([name, value]) => /^E2E_/.test(name) && /(?:USERNAME|PASSWORD|SECRET|TOKEN)/.test(name) && value)
      .map(([, value]) => value)
      .sort((a, b) => b.length - a.length);
    this.stepIds = new WeakMap();
    this.nextStepId = 0;
    fs.mkdirSync(path.dirname(output), { recursive: true });
  }

  emit(event) {
    const redact = (value) => {
      if (typeof value === "string")
        return this.secrets.reduce((text, secret) => text.split(secret).join("[REDACTED]"), value);
      if (Array.isArray(value)) return value.map(redact);
      if (value && typeof value === "object")
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redact(item)]));
      return value;
    };
    const safeEvent = redact({ ...event, at: new Date().toISOString() });
    if (typeof safeEvent.error === "string") safeEvent.error = safeEvent.error.slice(0, 1000);
    fs.appendFileSync(this.output, `${JSON.stringify(safeEvent)}\n`, {
      mode: 0o600,
    });
  }

  scenario(test) {
    const id = test.tags?.find((tag) => SCENARIO_ID.test(tag));
    return id ? { scenarioId: id.replace(/^@/, ""), testId: test.id, title: test.title } : null;
  }

  onBegin(_config, suite) {
    const tests = suite
      .allTests()
      .map((test) => this.scenario(test))
      .filter(Boolean);
    this.emit({ type: "run-started", tests });
  }

  onTestBegin(test) {
    const scenario = this.scenario(test);
    if (scenario) this.emit({ type: "test-started", ...scenario });
  }

  onStepBegin(test, _result, step) {
    const scenario = this.scenario(test);
    const isLowLevelPollAssertion = /^Expect ["']poll toBe["']$/.test(step.title);
    if (!scenario || step.category !== "test.step" || step.parent?.category === "test.step" || isLowLevelPollAssertion)
      return;
    const stepId = ++this.nextStepId;
    this.stepIds.set(step, stepId);
    this.emit({ type: "step-started", testId: scenario.testId, stepId, title: step.title });
  }

  onStepEnd(test, _result, step) {
    const scenario = this.scenario(test);
    const stepId = this.stepIds.get(step);
    if (!scenario || !stepId) return;
    const attachments = [];
    const collect = (item) => {
      attachments.push(...(item.attachments ?? []));
      for (const child of item.steps ?? []) collect(child);
    };
    collect(step);
    const success = attachments.map((item) => /^bdd-step-success-(\d+)-(\d+)$/.exec(item.name)).find(Boolean);
    this.emit({
      type: "step-finished",
      testId: scenario.testId,
      stepId,
      status: success ? "passed" : step.error ? "failed" : "passed",
      ...(success ? { bddIndex: Number(success[1]), bddTotal: Number(success[2]), bddPassed: true } : {}),
      durationMs: step.duration,
    });
  }

  onTestEnd(test, result) {
    const scenario = this.scenario(test);
    if (!scenario) return;
    const attachmentSteps = new Map();
    const bddSteps = new Map();
    const visit = (step, parentId) => {
      const stepId = this.stepIds.get(step) ?? parentId;
      if (stepId) {
        for (const attachment of step.attachments ?? []) {
          if (attachment.path) attachmentSteps.set(attachment.path, stepId);
          const match = /^bdd-step-marker-(\d+)$/.exec(attachment.name);
          if (match) bddSteps.set(Number(match[1]), stepId);
        }
      }
      for (const child of step.steps ?? []) visit(child, stepId);
    };
    for (const step of result.steps ?? []) visit(step);
    this.emit({
      type: "test-finished",
      ...scenario,
      status: result.status,
      durationMs: result.duration,
      startedAt: result.startTime.toISOString(),
      bddStepIds: [...bddSteps.entries()].sort(([a], [b]) => a - b).map(([, id]) => id),
      attachments: result.attachments
        .filter((item) => item.path && /^(image|video)\//.test(item.contentType))
        .map((item) => ({
          path: item.path,
          contentType: item.contentType,
          name: item.name,
          ...(attachmentSteps.has(item.path) ? { stepId: attachmentSteps.get(item.path) } : {}),
        })),
      error: result.errors?.[0]?.message,
    });
  }

  onEnd(result) {
    this.emit({ type: "run-finished", status: result.status });
  }
}
