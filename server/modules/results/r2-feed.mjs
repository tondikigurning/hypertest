import { renderEvidenceGalleryHtml } from "../../../packages/internal/test-utils/src/export/evidence-gallery.mjs";
import {
  createR2Storage,
  parseR2EvidenceLocation,
  r2EvidenceIndexKey,
  r2LatestResultsFeedKey,
  resolveR2Config,
} from "../../../packages/internal/test-utils/src/export/r2-client.mjs";
import { catalogStore } from "../catalog/catalog-store.mjs";
import { resultStore } from "./result-store.mjs";

const FEED_HEADERS = [
  "scenario_id",
  "environment",
  "status",
  "executed_at",
  "duration_ms",
  "evidence_url",
  "video_url",
  "title",
  "module",
  "file",
  "run_id",
  "upload_status",
];

function escapeCsvCell(value) {
  const text = String(value ?? "");
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}

function toIsoTimestamp(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function uniqueCatalogByScenarioId(catalogRows) {
  const counts = new Map();
  const byId = new Map();
  for (const scenario of catalogRows) {
    if (!scenario?.id) continue;
    counts.set(scenario.id, (counts.get(scenario.id) ?? 0) + 1);
    byId.set(scenario.id, scenario);
  }
  const unique = new Map();
  for (const [id, count] of counts) {
    if (count === 1) unique.set(id, byId.get(id));
  }
  return unique;
}

function buildPublicObjectUrl(publicBaseUrl, key) {
  if (!publicBaseUrl || !key) return "";
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  return `${publicBaseUrl.replace(/\/+$/, "")}/${encodedKey}`;
}

function findVideoName(examples = []) {
  for (const example of examples) {
    for (const name of example.evidenceNames ?? []) {
      if (/\.(webm|mp4)$/i.test(name)) return name;
    }
  }
  return "";
}

/**
 * Build the append-only v1 CSV feed of latest official results for one environment.
 */
export function buildLatestResultsCsv({ environment, catalogRows = [], results = [], publicBaseUrl = "" }) {
  const uniqueCatalog = uniqueCatalogByScenarioId(catalogRows);
  const sorted = [...results].sort((a, b) => String(a.scenarioId).localeCompare(String(b.scenarioId)));
  const lines = [FEED_HEADERS.join(",")];

  for (const row of sorted) {
    if (!row?.scenarioId) continue;
    const scenario = uniqueCatalog.get(row.scenarioId);
    const parsedLocation =
      row.uploadStatus === "uploaded" && row.evidenceUrl ? parseR2EvidenceLocation(row.evidenceUrl) : null;
    const evidenceUrl = parsedLocation
      ? buildPublicObjectUrl(publicBaseUrl, r2EvidenceIndexKey(parsedLocation.prefix))
      : "";
    const videoName = parsedLocation ? findVideoName(row.examples) : "";
    const videoUrl = videoName ? buildPublicObjectUrl(publicBaseUrl, `${parsedLocation.prefix}${videoName}`) : "";

    const values = [
      row.scenarioId,
      environment,
      row.status ?? "",
      toIsoTimestamp(row.executedAt),
      row.durationMs ?? "",
      evidenceUrl,
      videoUrl,
      scenario?.title ?? "",
      scenario?.module ?? "",
      scenario?.file ?? "",
      row.runId ?? "",
      row.uploadStatus ?? "",
    ];
    lines.push(values.map(escapeCsvCell).join(","));
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Publish <env>/latest-results.csv to Cloudflare R2 from PostgreSQL latest results.
 */
export async function publishEnvironmentFeed({
  environment,
  catalog = catalogStore,
  resultsStore = resultStore,
  configResult = resolveR2Config(),
  storageFactory = createR2Storage,
} = {}) {
  if (!environment || !/^[a-z0-9-]+$/.test(environment)) {
    throw new Error("Invalid environment for R2 feed publish.");
  }
  if (configResult.status === "missing") return { status: "skipped", reason: "r2_unconfigured" };
  if (configResult.status !== "configured") throw new Error(configResult.error);

  const storage = storageFactory(configResult);
  if (!storage) return { status: "skipped", reason: "r2_unconfigured" };

  try {
    const [catalogRows, results] = await Promise.all([catalog.list(), resultsStore.list(environment)]);
    const csv = buildLatestResultsCsv({
      environment,
      catalogRows,
      results,
      publicBaseUrl: configResult.config.publicBaseUrl ?? "",
    });
    const key = r2LatestResultsFeedKey(environment);
    await storage.put({
      key,
      body: Buffer.from(csv, "utf8"),
      contentType: "text/csv; charset=utf-8",
      cacheControl: "no-cache, max-age=0",
      environment,
    });
    return {
      status: "published",
      key,
      count: results.length,
      publicUrl: storage.publicUrl?.(key) ?? "",
    };
  } finally {
    storage.close();
  }
}

/**
 * Generate and upload missing/updated index.html galleries for already-uploaded R2 results.
 */
export async function backfillEvidenceGalleries({
  environment,
  scenarioPrefix = "",
  catalog = catalogStore,
  resultsStore = resultStore,
  configResult = resolveR2Config(),
  storageFactory = createR2Storage,
} = {}) {
  if (!environment || !/^[a-z0-9-]+$/.test(environment)) {
    throw new Error("Invalid environment for gallery backfill.");
  }
  if (configResult.status === "missing") return { status: "skipped", reason: "r2_unconfigured", updated: 0 };
  if (configResult.status !== "configured") throw new Error(configResult.error);

  const storage = storageFactory(configResult);
  if (!storage) return { status: "skipped", reason: "r2_unconfigured", updated: 0 };

  try {
    const [catalogRows, results] = await Promise.all([catalog.list(), resultsStore.list(environment)]);
    const uniqueCatalog = uniqueCatalogByScenarioId(catalogRows);
    let updated = 0;

    for (const row of results) {
      if (scenarioPrefix && !row.scenarioId.startsWith(scenarioPrefix)) continue;
      if (row.uploadStatus !== "uploaded" || !row.evidenceUrl) continue;
      const location = parseR2EvidenceLocation(row.evidenceUrl);
      if (!location || location.bucket !== storage.bucket) continue;

      const objects = await storage.list(location.prefix);
      const attachmentNames = objects
        .map((item) => item.Key?.slice(location.prefix.length))
        .filter((name) => Boolean(name && name !== "index.html"));
      const scenario = uniqueCatalog.get(row.scenarioId);
      const html = renderEvidenceGalleryHtml({
        scenarioId: row.scenarioId,
        title: scenario?.title ?? "",
        environment,
        status: row.status,
        executedAt: toIsoTimestamp(row.executedAt),
        durationMs: row.durationMs,
        runId: row.runId,
        featureFile: scenario?.file ?? "",
        examples: row.examples ?? [],
        attachmentNames,
      });

      await storage.put({
        key: r2EvidenceIndexKey(location.prefix),
        body: Buffer.from(html, "utf8"),
        contentType: "text/html; charset=utf-8",
        cacheControl: "no-cache, max-age=0",
        runId: row.runId,
        scenarioId: row.scenarioId,
        environment,
      });
      updated++;
    }

    return { status: "ok", updated };
  } finally {
    storage.close();
  }
}
