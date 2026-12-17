import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { writeFileSync } from "node:fs";
import test from "node:test";
import { createLocalRunService } from "./local-run-service.mjs";

test("local runner passes selected variables without exposing server credentials", async () => {
  const previous = process.env.GITHUB_CLIENT_SECRET;
  process.env.GITHUB_CLIENT_SECRET = "test-server-secret";
  let childEnvironment;
  let finish;
  const finished = new Promise((resolve) => {
    finish = resolve;
  });
  const service = createLocalRunService({
    safeProcessEnvironment: true,
    fingerprint: () => "fixture",
    onFinished: async () => finish(),
    spawnProcess: (_command, _args, options) => {
      childEnvironment = options.env;
      const child = new EventEmitter();
      process.nextTick(() => child.emit("close", 1));
      return child;
    },
  });
  try {
    service.start(
      { selection: { kind: "scenario", scenarioId: "fixture" }, ids: ["fixture"], files: ["fixture.feature"] },
      {
        E2E_USERNAME: "fixture-user",
        E2E_PASSWORD: "fixture-password",
        E2E_ENTITY: "Entity A",
        E2E_MSP: "MSP A",
        E2E_CASE_SECOND_CUSTOMER_ID: "customer-test",
        E2E_CASE_INBOUND_DESTINATION_EMAIL: "case@example.invalid",
        E2E_CASE_INBOUND_KNOWN_SENDER_EMAIL: "known@example.invalid",
        E2E_CASE_INBOUND_UNKNOWN_SENDER_EMAIL: "unknown@example.invalid",
        E2E_CASE_GMAIL_PASSWORD: "fixture-gmail-password",
        E2E_CASE_GMAIL_TOTP_SECRET: "fixture-totp-secret",
      },
    );
    await finished;
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(childEnvironment.E2E_PASSWORD, "fixture-password");
    assert.equal(childEnvironment.E2E_ENTITY, "Entity A");
    assert.equal(childEnvironment.E2E_MSP, "MSP A");
    assert.equal(childEnvironment.E2E_CASE_SECOND_CUSTOMER_ID, "customer-test");
    assert.equal(childEnvironment.E2E_CASE_INBOUND_DESTINATION_EMAIL, "case@example.invalid");
    assert.equal(childEnvironment.E2E_CASE_INBOUND_KNOWN_SENDER_EMAIL, "known@example.invalid");
    assert.equal(childEnvironment.E2E_CASE_INBOUND_UNKNOWN_SENDER_EMAIL, "unknown@example.invalid");
    assert.equal(childEnvironment.E2E_CASE_GMAIL_PASSWORD, "fixture-gmail-password");
    assert.equal(childEnvironment.E2E_CASE_GMAIL_TOTP_SECRET, "fixture-totp-secret");
    assert.equal(childEnvironment.GITHUB_CLIENT_SECRET, undefined);
  } finally {
    service.dispose();
    if (previous === undefined) delete process.env.GITHUB_CLIENT_SECRET;
    else process.env.GITHUB_CLIENT_SECRET = previous;
  }
});

test("unexpected runner errors log their stage and code without sensitive details", async () => {
  const logged = [];
  let finish;
  const finished = new Promise((resolve) => {
    finish = resolve;
  });
  const service = createLocalRunService({
    logError: (details) => logged.push(details),
    fingerprint: () => {
      throw Object.assign(new Error("sensitive fixture password"), { code: "MODULE_NOT_FOUND" });
    },
    onFinished: async () => finish(),
  });
  try {
    service.start(
      { selection: { kind: "scenario", scenarioId: "fixture" }, ids: ["fixture"], files: ["fixture.feature"] },
      {},
    );
    await finished;
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(service.publicRun().error, "The local runner could not complete.");
    assert.match(JSON.stringify(logged), /generating/);
    assert.match(JSON.stringify(logged), /MODULE_NOT_FOUND/);
    assert.doesNotMatch(JSON.stringify(logged), /sensitive fixture password/);
  } finally {
    service.dispose();
  }
});

test("draft run exposes sanitized test errors while ordinary runs omit them", async () => {
  for (const includeError of [false, true]) {
    let finish;
    const finished = new Promise((resolve) => {
      finish = resolve;
    });
    const service = createLocalRunService({
      fingerprint: () => "fixture",
      sanitizeTestError: includeError ? (error) => error.replaceAll("fixture-secret", "[redacted]") : undefined,
      onFinished: async () => finish(),
      spawnProcess: (_command, _args, options) => {
        const child = new EventEmitter();
        const fixture = { testId: "test-1", scenarioId: "fixture", title: "fixture" };
        writeFileSync(
          options.env.EVENTS_FILE,
          `${[
            { type: "run-started", tests: [fixture] },
            { type: "test-finished", ...fixture, status: "failed", error: "Missing locator fixture-secret" },
          ]
            .map((event) => JSON.stringify(event))
            .join("\n")}\n`,
        );
        process.nextTick(() => child.emit("close", 1));
        return child;
      },
    });
    try {
      service.start(
        { selection: { kind: "scenario", scenarioId: "fixture" }, ids: ["fixture"], files: ["a.feature"] },
        {},
      );
      await finished;
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(service.publicRun().tests[0].error, includeError ? "Missing locator [redacted]" : undefined);
    } finally {
      service.dispose();
    }
  }
});
