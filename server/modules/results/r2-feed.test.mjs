import assert from "node:assert/strict";
import test from "node:test";
import { buildLatestResultsCsv, publishEnvironmentFeed } from "./r2-feed.mjs";

test("buildLatestResultsCsv formats RFC-4180 CSV with stable v1 headers and unique catalog metadata", () => {
  const csv = buildLatestResultsCsv({
    environment: "stt1",
    publicBaseUrl: "https://evidence.qahyperscal.my.id/",
    catalogRows: [
      {
        id: "TEN_CSK_CRT_E2E_001",
        title: 'Create "SKY", case',
        module: "Case Management SKY",
        file: "case-management-sky/cases.feature",
      },
      { id: "DUP_ID", title: "First", module: "M1", file: "a.feature" },
      { id: "DUP_ID", title: "Second", module: "M2", file: "b.feature" },
    ],
    results: [
      {
        scenarioId: "DUP_ID",
        status: "failed",
        executedAt: new Date("2026-12-18T02:00:00.000Z"),
        durationMs: 2500,
        runId: "run-2",
        uploadStatus: "unavailable",
        evidenceUrl: null,
        examples: [],
      },
      {
        scenarioId: "TEN_CSK_CRT_E2E_001",
        status: "passed",
        executedAt: new Date("2026-12-18T01:00:00.000Z"),
        durationMs: 12000,
        runId: "run-1",
        uploadStatus: "uploaded",
        evidenceUrl: "r2://hypertest/stt1/case-management-sky/cases/TEN_CSK_CRT_E2E_001/",
        examples: [
          {
            id: "ex-1",
            evidenceNames: ["run-1-attachment-001.png", "run-1-attachment-002.webm"],
          },
        ],
      },
    ],
  });

  const lines = csv.trimEnd().split("\n");
  assert.equal(
    lines[0],
    "scenario_id,environment,status,executed_at,duration_ms,evidence_url,video_url,title,module,file,run_id,upload_status",
  );
  // Sorted alphabetically: DUP_ID before TEN_CSK_CRT_E2E_001; ambiguous DUP_ID omits catalog title/module/file.
  assert.equal(lines[1], "DUP_ID,stt1,failed,2026-12-18T02:00:00.000Z,2500,,,,,,run-2,unavailable");
  assert.equal(
    lines[2],
    'TEN_CSK_CRT_E2E_001,stt1,passed,2026-12-18T01:00:00.000Z,12000,https://evidence.qahyperscal.my.id/stt1/case-management-sky/cases/TEN_CSK_CRT_E2E_001/index.html,https://evidence.qahyperscal.my.id/stt1/case-management-sky/cases/TEN_CSK_CRT_E2E_001/run-1-attachment-002.webm,"Create ""SKY"", case",Case Management SKY,case-management-sky/cases.feature,run-1,uploaded',
  );
});

test("publishEnvironmentFeed skips cleanly when R2 is not configured", async () => {
  const result = await publishEnvironmentFeed({
    environment: "stt1",
    configResult: { status: "missing" },
    catalog: { list: async () => [] },
    resultsStore: { list: async () => [] },
  });
  assert.deepEqual(result, { status: "skipped", reason: "r2_unconfigured" });
});

test("publishEnvironmentFeed uploads latest-results.csv with no-cache header", async () => {
  const uploads = [];
  let closed = false;
  const result = await publishEnvironmentFeed({
    environment: "stt1",
    configResult: {
      status: "configured",
      config: {
        accountId: "acc",
        accessKeyId: "key",
        secretAccessKey: "sec",
        bucket: "hypertest",
        endpoint: "https://acc.r2.cloudflarestorage.com",
        publicBaseUrl: "https://evidence.qahyperscal.my.id",
      },
    },
    catalog: { list: async () => [] },
    resultsStore: { list: async () => [] },
    storageFactory: () => ({
      bucket: "hypertest",
      async put(input) {
        uploads.push(input);
      },
      publicUrl(key) {
        return `https://evidence.qahyperscal.my.id/${key}`;
      },
      close() {
        closed = true;
      },
    }),
  });

  assert.equal(closed, true);
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].key, "stt1/latest-results.csv");
  assert.equal(uploads[0].contentType, "text/csv; charset=utf-8");
  assert.equal(uploads[0].cacheControl, "no-cache, max-age=0");
  assert.equal(result.publicUrl, "https://evidence.qahyperscal.my.id/stt1/latest-results.csv");
});
