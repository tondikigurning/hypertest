import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { generateText } from "ai";
import { initializeAgentEncryption } from "./agent-crypto.mjs";
import {
  agentReasoningSettings,
  closeAgentLanguageModel,
  createAgentLanguageModel,
  discoverCompatibleModels,
  getAgentEffortOptions,
  getAgentModelContextWindow,
  modelIsListed,
  normalizeOpenAICompatibleBaseUrl,
  providerConnectionError,
  verifyToolCalling,
} from "./agent-provider.mjs";

test("provider errors give actionable diagnostics without exposing upstream messages", () => {
  assert.match(providerConnectionError({ providerStatus: 401 }), /API key/);
  assert.match(providerConnectionError({ providerStatus: 401 }), /HTTP 401/);
  assert.match(providerConnectionError({ providerStatus: 404 }), /\/v1/);
  assert.match(providerConnectionError({ cause: { code: "ENOTFOUND" } }), /DNS/);
  assert.match(providerConnectionError({ cause: { code: "ENOTFOUND" } }), /ENOTFOUND/);
  assert.match(providerConnectionError(new Error("fetch failed", { cause: { code: "ETIMEDOUT" } })), /ETIMEDOUT/);
  assert.match(
    providerConnectionError(new Error("fetch failed", { cause: { code: "DEPTH_ZERO_SELF_SIGNED_CERT" } })),
    /DEPTH_ZERO_SELF_SIGNED_CERT/,
  );
  assert.match(providerConnectionError({ name: "TimeoutError" }), /timed out/);
  assert.doesNotMatch(providerConnectionError(new Error("secret-fixture")), /secret-fixture/);
  assert.match(
    providerConnectionError(new Error("fetch failed", { cause: new AggregateError([{ code: "ENETUNREACH" }]) })),
    /could not connect/,
  );
  assert.match(
    providerConnectionError(new Error("failed", { cause: { code: "ECONNREFUSED" } }), {
      baseUrl: "http://localhost:20128/v1",
    }),
    /localhost refers to the Hypertest container/,
  );
  assert.match(
    providerConnectionError(
      new Error("The saved provider API key could not be decrypted. Check the configured encryption key."),
    ),
    /Restore the original Hypertest encryption key/,
  );
});

test("compatible gateways send the selected effort unchanged", async (t) => {
  const bodies = [];
  const server = createServer((req, res) => {
    if (req.url === "/v1/models") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          data: [
            { id: "test/model", reasoning: { supported_efforts: ["high", "low", "none"], mandatory: true } },
            { id: "test/all", reasoning: { supported_efforts: null } },
            { id: "test/unknown" },
          ],
        }),
      );
      return;
    }
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      bodies.push(JSON.parse(body));
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "fixture",
          object: "chat.completion",
          created: 1,
          model: "test/model",
          choices: [{ index: 0, message: { role: "assistant", content: "OK" }, finish_reason: "stop" }],
        }),
      );
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))));
  const connection = {
    provider: "openrouter",
    modelId: "test/model",
    baseUrl: `http://127.0.0.1:${server.address().port}/v1`,
  };
  const options = await getAgentEffortOptions(connection);
  assert.deepEqual(await getAgentEffortOptions({ ...connection, provider: "9router" }), options);
  assert.throws(() => agentReasoningSettings("openrouter", "invalid", options), /not available/);
  assert.deepEqual(agentReasoningSettings("openrouter", "provider-default"), {});
  const model = createAgentLanguageModel(connection);
  try {
    for (const effort of options) {
      await generateText({ model, prompt: "Hello", ...agentReasoningSettings("openrouter", effort, options) });
      assert.deepEqual(bodies.at(-1).reasoning, { effort });
      assert.deepEqual(bodies.at(-1).provider, { require_parameters: true });
    }
  } finally {
    await closeAgentLanguageModel(model);
  }
  const routerModel = createAgentLanguageModel({ ...connection, provider: "9router" });
  try {
    for (const effort of options) {
      await generateText({
        model: routerModel,
        prompt: "Hello",
        ...agentReasoningSettings("9router", effort, options),
      });
      assert.equal(bodies.at(-1).reasoning_effort, effort);
    }
  } finally {
    await closeAgentLanguageModel(routerModel);
  }
});
test("native provider adapters send the chosen low effort", async (t) => {
  let body;
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    body = JSON.parse(init.body);
    throw new Error("captured");
  });
  for (const [provider, modelId, read] of [
    ["openai", "gpt-5.4", (value) => value.reasoning?.effort],
    ["anthropic", "claude-opus-4-6", (value) => value.output_config?.effort],
    ["google", "gemini-3.1-pro-preview", (value) => value.generationConfig?.thinkingConfig?.thinkingLevel],
  ]) {
    body = undefined;
    const model = createAgentLanguageModel({ provider, modelId, apiKey: "fixture-key" });
    await assert.rejects(
      generateText({ model, prompt: "Hello", maxRetries: 0, ...agentReasoningSettings(provider, "low", ["low"]) }),
    );
    assert.equal(read(body), "low", provider);
  }
});
test("UI encryption setup creates a stable local key without replacing an existing one", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "automation-provider-key-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const options = { keyFile: join(directory, "nested", "encryption.key"), environment: {}, fileEnvironment: {} };
  initializeAgentEncryption(options);
  const first = (await readFile(options.keyFile, "utf8")).trim();
  assert.equal(Buffer.from(first, "base64url").length, 32);
  initializeAgentEncryption(options);
  assert.equal((await readFile(options.keyFile, "utf8")).trim(), first);
  assert.throws(
    () => initializeAgentEncryption({ ...options, environment: { AGENT_ENCRYPTION_KEY: "invalid" } }),
    /32-byte/,
  );
  assert.equal((await readFile(options.keyFile, "utf8")).trim(), first);
});

test("custom provider endpoints allow loopback but reject private network and insecure remote URLs", async () => {
  assert.equal(await normalizeOpenAICompatibleBaseUrl("http://127.0.0.1:20128/v1/"), "http://127.0.0.1:20128/v1");
  assert.equal(await normalizeOpenAICompatibleBaseUrl("http://localhost:11434/v1"), "http://localhost:11434/v1");
  await assert.rejects(normalizeOpenAICompatibleBaseUrl("http://192.168.1.10/v1"), /HTTPS/);
  await assert.rejects(normalizeOpenAICompatibleBaseUrl("https://127.0.0.2/v1"), /public/);
  await assert.rejects(normalizeOpenAICompatibleBaseUrl("http://user:pass@localhost:1234/v1"), /unsupported/);
  assert.equal(modelIsListed("openai", "gpt-custom-2026"), true);
  assert.equal(modelIsListed("9router", "provider/model:latest"), true);
  assert.equal(modelIsListed("openai-compatible", "@cf/meta/model"), true);
  assert.equal(modelIsListed("unknown", "model"), false);
});

test("local model discovery uses the configured endpoint and filters malformed IDs", async (t) => {
  const server = createServer((req, res) => {
    assert.equal(req.url, "/v1/models");
    assert.equal(req.headers.authorization, "Bearer fake-test-key");
    assert.match(req.headers["user-agent"], /^Mozilla\/5\.0/);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        data: [
          { id: "router/model", context_length: 131072 },
          { id: "router/model" },
          { id: "bad model" },
          { id: "local:latest" },
        ],
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))));
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
  assert.deepEqual(
    await discoverCompatibleModels({ provider: "9router", apiKey: "  fake-test-key  ", baseUrl: ` ${baseUrl}/ ` }),
    ["router/model", "local:latest"],
  );
  await assert.rejects(
    discoverCompatibleModels({ provider: "9router", apiKey: "bad\nkey", baseUrl }),
    /invalid header characters/,
  );
  assert.deepEqual(await discoverCompatibleModels({ provider: "9router", apiKey: "fake-test-key", baseUrl }), [
    "router/model",
    "local:latest",
  ]);
  assert.deepEqual(
    await discoverCompatibleModels({ provider: "9router", apiKey: "fake-test-key", baseUrl: `${baseUrl}///` }),
    ["router/model", "local:latest"],
  );
  assert.equal(
    await getAgentModelContextWindow({
      provider: "9router",
      modelId: "router/model",
      apiKey: "fake-test-key",
      baseUrl,
    }),
    131072,
  );
  assert.equal(
    await getAgentModelContextWindow({
      provider: "9router",
      modelId: "local:latest",
      apiKey: "fake-test-key",
      baseUrl,
    }),
    undefined,
  );
});

test("model discovery reports authentication errors without returning the provider response", async (t) => {
  const server = createServer((_req, res) => {
    res.writeHead(401, { "content-type": "text/plain" });
    res.end("sensitive provider detail");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))));
  try {
    await discoverCompatibleModels({
      provider: "9router",
      apiKey: "fake-test-key",
      baseUrl: `http://127.0.0.1:${server.address().port}/v1`,
    });
    assert.fail("Expected authentication failure");
  } catch (error) {
    assert.match(providerConnectionError(error), /API key/);
    assert.match(providerConnectionError(error), /HTTP 401/);
    assert.doesNotMatch(providerConnectionError(error), /sensitive provider detail/);
  }
});

test("a local OpenAI-compatible provider can pass the tool check without an API key", async (t) => {
  let calls = 0;
  const server = createServer((req, res) => {
    assert.equal(req.url, "/v1/chat/completions");
    assert.equal(req.headers.authorization, undefined);
    req.resume();
    req.on("end", () => {
      calls++;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: `response-${calls}`,
          object: "chat.completion",
          created: 1,
          model: "example/model",
          choices: [
            {
              index: 0,
              message:
                calls === 1
                  ? {
                      role: "assistant",
                      content: null,
                      tool_calls: [
                        {
                          id: "call-1",
                          type: "function",
                          function: { name: "verify_agent_tools", arguments: '{"value":"agent-tools-ready"}' },
                        },
                      ],
                    }
                  : { role: "assistant", content: "Verified." },
              finish_reason: calls === 1 ? "tool_calls" : "stop",
            },
          ],
          usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 },
        }),
      );
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))));
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
  const model = createAgentLanguageModel({ provider: "9router", modelId: "example/model", baseUrl });
  await verifyToolCalling(model);
  assert.equal(calls, 1);
});

test("provider redirects cannot forward an API key to another endpoint", async (t) => {
  let destinationCalls = 0;
  const destination = createServer((_req, res) => {
    destinationCalls++;
    res.writeHead(200).end();
  });
  destination.listen(0, "127.0.0.1");
  await once(destination, "listening");
  const source = createServer((_req, res) => {
    res.writeHead(302, { location: `http://127.0.0.1:${destination.address().port}/stolen` }).end();
  });
  source.listen(0, "127.0.0.1");
  await once(source, "listening");
  t.after(async () => {
    await Promise.all([
      new Promise((resolve, reject) => source.close((error) => (error ? reject(error) : resolve()))),
      new Promise((resolve, reject) => destination.close((error) => (error ? reject(error) : resolve()))),
    ]);
  });
  const model = createAgentLanguageModel({
    provider: "9router",
    modelId: "example/model",
    apiKey: "fake-test-key",
    baseUrl: `http://127.0.0.1:${source.address().port}/v1`,
  });
  await assert.rejects(verifyToolCalling(model));
  await assert.rejects(
    discoverCompatibleModels({
      provider: "9router",
      apiKey: "fake-test-key",
      baseUrl: `http://127.0.0.1:${source.address().port}/v1`,
    }),
    (error) => /redirected/.test(providerConnectionError(error)),
  );
  assert.equal(destinationCalls, 0);
});
