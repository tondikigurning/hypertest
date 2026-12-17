import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { createEvidenceHandler } from "../evidence/evidence-controller.mjs";

const root = resolve(import.meta.dirname, "../../..");
const runId = "11111111-1111-4111-8111-111111111111";

test("uploaded step names stay attached to the correct example", { timeout: 30000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "hypertest-upload-evidence-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const objects = new Map();
  const storageServer = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "GET" && url.searchParams.get("list-type") === "2") {
      response.writeHead(200, { "Content-Type": "application/xml" });
      return response.end('<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>');
    }
    if (request.method === "PUT") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      objects.set(decodeURIComponent(url.pathname.replace(/^\/bucket\//, "")), Buffer.concat(chunks));
      response.writeHead(200, { ETag: '"fixture"' });
      return response.end();
    }
    response.writeHead(500);
    return response.end();
  });
  await new Promise((resolvePromise) => storageServer.listen(0, "127.0.0.1", resolvePromise));
  t.after(() => new Promise((resolvePromise) => storageServer.close(resolvePromise)));
  const attachmentA = join(directory, "a.png");
  const attachmentB = join(directory, "b.png");
  await writeFile(attachmentA, "image-a");
  await writeFile(attachmentB, "image-b");
  const resultsPath = join(directory, "results.json");
  await writeFile(
    resultsPath,
    JSON.stringify([
      {
        meta: { id: "TEN_EVIDENCE_E2E_001" },
        runner: "playwright",
        status: "failed",
        executedAt: "2026-01-01T00:00:00.000Z",
        file: "e2e/tests/bdd/features/demo/menu.feature",
        evidenceAttachments: [
          { path: attachmentA, contentType: "image/png", name: "bdd-step-1", exampleId: "a", stepId: 1 },
          { path: attachmentB, contentType: "image/png", name: "bdd-step-8", exampleId: "b", stepId: 2 },
        ],
        examples: [
          {
            id: "a",
            title: "pass",
            status: "passed",
            durationMs: 1,
            evidenceNames: [],
            steps: [{ id: 1, title: "a", status: "passed" }],
          },
          {
            id: "b",
            title: "fail",
            status: "failed",
            durationMs: 1,
            evidenceNames: [],
            steps: [{ id: 2, title: "b", status: "failed" }],
          },
        ],
      },
    ]),
  );
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "packages/internal/test-utils/src/export/evidence-cli.ts",
      "--push",
      "--auto",
      "--results",
      resultsPath,
      "--environment",
      "stt1",
      "--run-id",
      runId,
    ],
    {
      cwd: root,
      windowsHide: true,
      env: {
        ...process.env,
        CLOUDFLARE_R2_ACCOUNT_ID: "test",
        CLOUDFLARE_R2_ACCESS_KEY_ID: "test",
        CLOUDFLARE_R2_SECRET_ACCESS_KEY: "test",
        CLOUDFLARE_R2_BUCKET: "bucket",
        CLOUDFLARE_R2_ENDPOINT: `http://127.0.0.1:${storageServer.address().port}`,
      },
    },
  );
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const exitCode = await new Promise((resolvePromise, reject) => {
    child.on("error", reject);
    child.on("close", resolvePromise);
  });
  assert.equal(exitCode, 0, output);
  const [result] = JSON.parse(await readFile(resultsPath, "utf8"));
  assert.notEqual(result.examples[0].steps[0].evidenceName, result.examples[1].steps[0].evidenceName);
  assert.equal(objects.size, 2);
  const handler = createEvidenceHandler({
    catalog: async () => [
      { key: "demo/menu.feature:1", file: "demo/menu.feature", id: result.meta.id, availability: "unknown" },
    ],
    results: {
      list: async () => [
        {
          scenarioId: result.meta.id,
          uploadStatus: "uploaded",
          evidenceUrl: result.evidenceUrl,
          examples: result.examples,
        },
      ],
    },
    r2: () => ({
      bucket: "bucket",
      list: async () => [...objects.keys()].map((Key) => ({ Key })),
      signDownload: async (key) => `https://example.invalid/${key}`,
      close() {},
    }),
  });
  const query = new URLSearchParams({ scenario: "demo/menu.feature:1", environment: "stt1", view: "steps" });
  const request = {
    method: "GET",
    headers: { host: "127.0.0.1:3110" },
    socket: { remoteAddress: "127.0.0.1" },
    url: `/?${query}`,
  };
  const response = {
    setHeader() {},
    end(body) {
      this.body = body;
    },
  };
  await handler(request, response);
  const returned = JSON.parse(response.body);
  assert.deepEqual(returned.examples, result.examples);
  assert.deepEqual(returned.files.map((file) => file.exampleId).sort(), ["a", "b"]);
  assert.deepEqual(
    returned.files.map((file) => file.name).sort(),
    result.examples.map((example) => example.steps[0].evidenceName).sort(),
  );
});
