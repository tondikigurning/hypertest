import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { createAgentLanguageModel } from "./agent-provider.mjs";
import { createSession } from "./agent-session.mjs";

const git = promisify(execFile);
const secret = "fake-private-provider-value";

test("PRD operations fail when the database store is unavailable", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "automation-prd-session-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const session = createSession({ stateFile: join(root, "session.json") });
  await assert.rejects(session.prds(), /database store is unavailable/);
  await assert.rejects(session.prdVersions("sales", "orders"), /database store is unavailable/);
  await assert.rejects(session.createPrdVersion({ module: "sales", menu: "orders" }), /database store is unavailable/);
  await assert.rejects(readFile(join(root, "docs/prd/sales/orders.md")), { code: "ENOENT" });
});

test("selected provider and model survive session reload before a workspace exists", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "automation-agent-settings-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = {
    stateFile: join(root, "session.json"),
    runtime: { getProviderCredential: async () => ({ apiKey: secret }), isModelVerified: async () => true },
  };
  await createSession(options).setModel("openai", "example-model");
  const restored = createSession(options).snapshot();
  assert.equal(restored.provider, "openai");
  assert.equal(restored.model, "example-model");
});

test("a recovered session save clears the previous persistence error", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "automation-agent-save-recovery-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const stateFile = join(root, "session.json");
  const session = createSession({
    stateFile,
    runtime: { getProviderCredential: async () => ({ apiKey: secret }), isModelVerified: async () => true },
  });
  await mkdir(`${stateFile}.tmp`);
  await assert.rejects(session.setModel("openai", "example-model"), /Could not save/);
  assert.match(session.snapshot().error, /Could not save this conversation for restart/);
  await rm(`${stateFile}.tmp`, { recursive: true });
  await session.setModel("openai", "example-model");
  assert.equal(session.snapshot().error, "");
  const saved = JSON.parse(await readFile(stateFile, "utf8"));
  assert.equal(saved.error, "");
});

test("a previously saved persistence error clears after a successful save following restart", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "automation-agent-save-restart-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const stateFile = join(root, "session.json");
  await writeFile(
    stateFile,
    JSON.stringify({
      workspace: root,
      baseCommit: "fixture",
      messages: [],
      error: "Could not save this conversation for restart. The current workspace is retained.",
    }),
  );
  const options = {
    stateFile,
    runtime: { getProviderCredential: async () => ({ apiKey: secret }), isModelVerified: async () => true },
  };
  const session = createSession(options);
  assert.match(session.snapshot().error, /Could not save this conversation/);
  await session.setModel("openai", "example-model");
  assert.equal(session.snapshot().error, "");
  assert.equal(createSession(options).snapshot().error, "");
});

test("new chats and draft sessions retain the selected provider and model", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "automation-agent-preferences-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = {
    stateFile: join(root, "first.json"),
    preferencesFile: join(root, "preferences.json"),
    runtime: { getProviderCredential: async () => ({ apiKey: secret }), isModelVerified: async () => true },
  };
  const session = createSession(options);
  await session.setModel("openai", "example-model");
  await session.reset();
  assert.equal(session.snapshot().provider, "openai");
  assert.equal(createSession(options).snapshot().model, "example-model");
  const next = createSession({ ...options, stateFile: join(root, "next.json") });
  assert.equal(next.snapshot().provider, "openai");
  assert.equal(next.snapshot().model, "example-model");
  await next.clearProvider("openai");
  assert.equal(createSession({ ...options, stateFile: join(root, "third.json") }).snapshot().provider, undefined);
});

async function waitUntil(predicate) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const result = predicate();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Agent did not reach the expected state.");
}

for (const rejectEffort of [false, true])
  test(`agent loop pauses and redacts keys (effort rejection: ${rejectEffort})`, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "automation-agent-session-"));
    const workspace = join(root, "workspace");
    await mkdir(join(workspace, ".agents/skills/ask-qa"), { recursive: true });
    await mkdir(join(workspace, "e2e/node_modules"), { recursive: true });
    await mkdir(join(workspace, "node_modules"), { recursive: true });
    await mkdir(join(workspace, "packages/internal/test-utils/node_modules"), { recursive: true });
    await writeFile(join(workspace, ".gitignore"), "node_modules/\n");
    await writeFile(join(workspace, ".agents/skills/ask-qa/SKILL.md"), "Answer the user's QA question.");
    const options = { cwd: workspace };
    await git("git", ["init", "--quiet"], options);
    await git("git", ["add", "."], options);
    await git(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-qm",
        "base",
      ],
      options,
    );
    const head = (await git("git", ["rev-parse", "HEAD"], options)).stdout.trim();
    const branch = (await git("git", ["branch", "--show-current"], options)).stdout.trim();
    let calls = 0;
    const requestBodies = [];
    let rejectedRequests = 0;
    const server = createServer((req, res) => {
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        requestBodies.push(body);
        if (rejectEffort && !rejectedRequests && JSON.parse(body).reasoning?.effort) {
          rejectedRequests++;
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: { message: "Unsupported parameter: reasoning_effort" } }));
          return;
        }
        calls++;
        const delta =
          calls === 1
            ? {
                role: "assistant",
                tool_calls: [
                  {
                    index: 0,
                    id: "call-1",
                    type: "function",
                    function: {
                      name: "ask_user",
                      arguments: JSON.stringify({
                        question: `Which option? ${secret}`,
                        options: [
                          { label: "First", description: "Recommended for this test.", recommended: true },
                          { label: "Second", description: "Alternative.", recommended: false },
                        ],
                        isSecret: false,
                      }),
                    },
                  },
                ],
              }
            : { role: "assistant", content: `Done. ${secret}` };
        const finish = calls === 1 ? "tool_calls" : "stop";
        res.writeHead(200, { "content-type": "text/event-stream" });
        res.write(
          `data: ${JSON.stringify({ id: `response-${calls}`, object: "chat.completion.chunk", created: 1, model: "test/model", choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`,
        );
        res.write(
          `data: ${JSON.stringify({ id: `response-${calls}`, object: "chat.completion.chunk", created: 1, model: "test/model", choices: [{ index: 0, delta: {}, finish_reason: finish }] })}\n\n`,
        );
        res.end("data: [DONE]\n\n");
      });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(async () => {
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
      await rm(root, { recursive: true, force: true });
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
    const session = createSession({
      stateFile: join(root, "session.json"),
      prepareWorkspace: async () => ({ workspace, branch, baseCommit: head, expectedHead: head, baseBranch: branch }),
      runtime: {
        getProviderCredential: async () => ({ apiKey: secret, baseUrl }),
        isModelVerified: async () => true,
        createAgentLanguageModel,
        recordAgentUsage: async () => {},
        getAgentModelContextWindow: async () => undefined,
        getAgentEffortOptions: async () => ["high"],
      },
    });
    await session.setModel("openrouter", "test/model");
    const effortTarget = { provider: "openrouter", model: "test/model" };
    await assert.rejects(
      session.send("Hello", undefined, undefined, [], undefined, undefined, undefined, "high"),
      /different provider or model/,
    );
    await assert.rejects(
      session.send("Hello", undefined, undefined, [], undefined, undefined, undefined, "invented-effort", effortTarget),
      /not available/,
    );
    assert.equal(session.snapshot().busy, false);
    assert.equal(session.snapshot().messages.length, 0);
    await session.send(
      "Please help with QA.",
      undefined,
      undefined,
      [],
      undefined,
      undefined,
      undefined,
      "high",
      effortTarget,
    );
    if (rejectEffort) {
      await waitUntil(() => !session.snapshot().busy);
      assert.match(session.snapshot().error, /provider rejected the selected high reasoning effort/i);
      assert.equal(rejectedRequests, 1);
      assert.equal(requestBodies.length, 1);
      assert.equal(JSON.parse(requestBodies[0]).reasoning?.effort, "high");
      assert.equal(calls, 0);
      assert.doesNotMatch(JSON.stringify(session.snapshot()), /fake-private-provider-value/);
      return;
    }
    const question = await waitUntil(() => session.snapshot().userRequest);
    assert.equal(session.snapshot().busy, true);
    assert.match(question.questions[0].question, /\[redacted\]/);
    assert.equal(calls, 1);
    session.answer(question.id, { [question.questions[0].id]: "Use the first option" });
    await waitUntil(() => !session.snapshot().busy);
    assert.equal(session.snapshot().error, "");
    assert.equal(calls, 2);
    assert.ok(requestBodies.every((body) => JSON.parse(body).reasoning?.effort === "high"));
    assert.equal(rejectedRequests, 0);
    await session.send("Continue with the provider default.");
    await waitUntil(() => !session.snapshot().busy);
    assert.equal(calls, 3);
    assert.equal(JSON.parse(requestBodies[2]).reasoning?.effort, undefined);
    assert.match(JSON.stringify(session.snapshot().messages), /Done\. \[redacted\]/);
    assert.doesNotMatch(JSON.stringify(session.snapshot()), /fake-private-provider-value/);
    assert.doesNotMatch(requestBodies.join("\n"), /fake-private-provider-value/);
    assert.doesNotMatch(await readFile(join(root, "session.json"), "utf8"), /fake-private-provider-value/);
  });
