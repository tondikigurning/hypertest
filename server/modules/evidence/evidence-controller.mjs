import {
  createR2Storage,
  intermediateR2EvidencePrefix,
  legacyR2EvidencePrefix,
  parseR2EvidenceLocation,
  r2EvidencePrefix,
} from "../../../packages/internal/test-utils/src/export/r2-client.mjs";
import { isAllowedRequest } from "../../shared/local-request.mjs";
import { catalogStore } from "../catalog/catalog-store.mjs";
import { resultStore } from "../results/result-store.mjs";
import { createLocalRunService } from "../runs/local-run-service.mjs";

const environments = createLocalRunService().environments;

export function createEvidenceHandler({
  catalog = () => catalogStore.list(),
  r2 = createR2Storage,
  results = resultStore,
} = {}) {
  return async function evidence(req, res) {
    const fail = (status, error) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error }));
    };
    if (!isAllowedRequest(req) || req.method !== "GET") return fail(403, "Local requests only.");
    const url = new URL(req.url, "http://localhost");
    const environment = url.searchParams.get("environment");
    if (!environment || !environments.some((item) => item.id === environment))
      return fail(404, "Evidence folder is unavailable.");

    let scenario;
    try {
      scenario = (await catalog()).find((item) => item.key === url.searchParams.get("scenario"));
    } catch {
      return fail(503, "Scenario catalog is unavailable.");
    }
    if (!scenario?.file || !scenario.id || scenario.availability === "unavailable")
      return fail(404, "Evidence folder is unavailable.");

    let latest;
    try {
      latest = (await results.list(environment)).find((item) => item.scenarioId === scenario.id);
    } catch {
      return fail(503, "Run results are unavailable.");
    }
    const withSteps = url.searchParams.get("view") === "steps";
    const sendFiles = (files, error) => {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      return res.end(
        JSON.stringify(
          withSteps
            ? { runId: latest?.runId, examples: latest?.examples ?? [], files, ...(error ? { error } : {}) }
            : files,
        ),
      );
    };
    if (latest?.uploadStatus !== "uploaded" || !latest.evidenceUrl) {
      if (url.searchParams.has("file")) return fail(404, "Evidence file is unavailable.");
      return sendFiles([], latest?.uploadStatus === "failed" ? "Evidence upload failed." : undefined);
    }

    const r2Location = parseR2EvidenceLocation(latest.evidenceUrl);
    if (!r2Location) {
      if (url.searchParams.has("file")) return fail(404, "Evidence file is unavailable.");
      return sendFiles([]);
    }

    let storage;
    try {
      storage = r2();
      if (!storage || storage.bucket !== r2Location.bucket) {
        if (withSteps) return sendFiles([], "Evidence storage is unavailable.");
        return fail(503, "R2 credentials are not configured.");
      }
      const expectedPrefixes = [
        r2EvidencePrefix(environment, "scenarios", scenario.file.replace(/\.feature$/i, ""), scenario.id),
        intermediateR2EvidencePrefix(environment, "scenarios", scenario.file.replace(/\.feature$/i, ""), scenario.id),
        legacyR2EvidencePrefix(environment, "scenarios", scenario.file.replace(/\.feature$/i, ""), scenario.id),
      ];
      if (!expectedPrefixes.includes(r2Location.prefix)) return fail(404, "Evidence folder is unavailable.");
      const prefix = r2Location.prefix;
      const exampleNames = new Map(
        (latest.examples ?? []).flatMap((example) =>
          (example.evidenceNames ?? []).map((name) => [name, { id: example.id, title: example.title }]),
        ),
      );
      const objects = await storage.list(prefix);
      const files = await Promise.all(
        objects
          .filter((item) => {
            if (!item.Key) return false;
            const name = item.Key.slice(prefix.length);
            if (!name || name === "index.html") return false;
            return !exampleNames.size || exampleNames.has(name);
          })
          .map(async (item) => {
            const id = item.Key;
            const name = id.slice(prefix.length);
            const mimeType = mimeTypeForEvidenceName(name);
            const publicUrl = storage.publicUrl?.(id);
            return {
              id,
              name,
              mimeType,
              url: await storage.signDownload(
                id,
                mimeType.startsWith("image/") || mimeType.startsWith("video/") ? undefined : name,
              ),
              ...(publicUrl ? { publicUrl } : {}),
              ...(exampleNames.has(name)
                ? { exampleId: exampleNames.get(name).id, exampleTitle: exampleNames.get(name).title }
                : {}),
            };
          }),
      );
      const fileId = url.searchParams.get("file");
      if (fileId) {
        const selected = files.find((file) => file.id === fileId);
        if (!selected) return fail(404, "Evidence file is unavailable.");
        res.statusCode = 302;
        res.setHeader("Location", selected.url);
        res.setHeader("Cache-Control", "no-store");
        return res.end();
      }
      return sendFiles(files);
    } catch {
      if (withSteps) return sendFiles([], "Unable to load evidence from Cloudflare R2.");
      return fail(502, "Unable to load evidence from Cloudflare R2. Check the local R2 configuration.");
    } finally {
      storage?.close();
    }
  };
}

export const evidenceHandler = createEvidenceHandler();

function mimeTypeForEvidenceName(name) {
  const extension = name.split(".").at(-1)?.toLowerCase();
  return (
    {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      mp4: "video/mp4",
      webm: "video/webm",
      zip: "application/zip",
      json: "application/json",
      txt: "text/plain",
      log: "text/plain",
      bin: "application/octet-stream",
    }[extension] || "application/octet-stream"
  );
}
