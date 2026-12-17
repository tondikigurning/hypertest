import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import AutomationReporter from "./playwright-reporter.mjs";

test("run event output redacts browser passwords in nested data", async () => {
  const directory = await mkdtemp(join(tmpdir(), "automation-event-redaction-"));
  const priorFile = process.env.EVENTS_FILE;
  const priorPassword = process.env.E2E_PASSWORD;
  const priorUsername = process.env.E2E_USERNAME;
  const output = join(directory, "events.jsonl");
  process.env.EVENTS_FILE = output;
  process.env.E2E_PASSWORD = 'fixture-"secret"';
  process.env.E2E_USERNAME = "fixture-user";
  try {
    const reporter = new AutomationReporter();
    reporter.emit({
      error: `Login failed: ${process.env.E2E_PASSWORD}`,
      nested: [{ title: process.env.E2E_PASSWORD }, { title: process.env.E2E_USERNAME }],
    });
    const data = JSON.parse((await readFile(output, "utf8")).trim());
    assert.equal(data.error, "Login failed: [REDACTED]");
    assert.equal(data.nested[0].title, "[REDACTED]");
    assert.equal(data.nested[1].title, "[REDACTED]");
    reporter.emit({ error: `${"x".repeat(995)}${process.env.E2E_PASSWORD}` });
    const last = JSON.parse((await readFile(output, "utf8")).trim().split("\n").at(-1));
    assert.equal(last.error.length, 1000);
    assert.doesNotMatch(last.error, /fixture/);
  } finally {
    if (priorFile === undefined) delete process.env.EVENTS_FILE;
    else process.env.EVENTS_FILE = priorFile;
    if (priorPassword === undefined) delete process.env.E2E_PASSWORD;
    else process.env.E2E_PASSWORD = priorPassword;
    if (priorUsername === undefined) delete process.env.E2E_USERNAME;
    else process.env.E2E_USERNAME = priorUsername;
    await rm(directory, { recursive: true, force: true });
  }
});

test("run events redact additional E2E credential values", async () => {
  const directory = await mkdtemp(join(tmpdir(), "automation-event-secret-"));
  const priorFile = process.env.EVENTS_FILE;
  const priorSecret = process.env.E2E_CASE_GMAIL_TOTP_SECRET;
  process.env.EVENTS_FILE = join(directory, "events.jsonl");
  process.env.E2E_CASE_GMAIL_TOTP_SECRET = "fixture-totp-secret";
  try {
    new AutomationReporter().emit({ error: "failed with fixture-totp-secret" });
    const event = JSON.parse((await readFile(process.env.EVENTS_FILE, "utf8")).trim());
    assert.equal(event.error, "failed with [REDACTED]");
  } finally {
    if (priorFile === undefined) delete process.env.EVENTS_FILE;
    else process.env.EVENTS_FILE = priorFile;
    if (priorSecret === undefined) delete process.env.E2E_CASE_GMAIL_TOTP_SECRET;
    else process.env.E2E_CASE_GMAIL_TOTP_SECRET = priorSecret;
    await rm(directory, { recursive: true, force: true });
  }
});
