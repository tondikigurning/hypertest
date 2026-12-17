import PDFDocument from "pdfkit";
import sharp from "sharp";
import {
  createR2Storage,
  intermediateR2EvidencePrefix,
  legacyR2EvidencePrefix,
  parseR2EvidenceLocation,
  r2EvidencePrefix,
} from "../../../packages/internal/test-utils/src/export/r2-client.mjs";
import { appBugService } from "../catalog/app-bug.mjs";
import { catalogStore } from "../catalog/catalog-store.mjs";
import { jiraTicketService } from "../catalog/jira-ticket.mjs";
import { resultStore } from "../results/result-store.mjs";
import { createLocalRunService } from "../runs/local-run-service.mjs";
import { getReportRunImages } from "../runs/run-controller.mjs";
import { buildReportRows } from "./report-data.mjs";
import { renderReport } from "./report-pdf.mjs";

const environments = createLocalRunService().environments;

async function mapConcurrent(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;
  const workers = await Promise.allSettled(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await mapper(items[index]);
      }
    }),
  );
  const failed = workers.find((worker) => worker.status === "rejected");
  if (failed) throw failed.reason;
  return results;
}

async function imagesFor(row, environment, storage, localImages) {
  const result = row.result;
  if (!result) return { images: [], note: "No result evidence available." };
  if (result.uploadStatus !== "uploaded" || !result.evidenceUrl) {
    const target = environments.find((item) => item.id === environment)?.target;
    const images = localImages(result.runId, row.id, target);
    return { images, note: images.length ? "" : `Evidence ${result.uploadStatus || "unavailable"}.` };
  }
  const location = parseR2EvidenceLocation(result.evidenceUrl);
  const path = row.file.replace(/\.feature$/i, "");
  const valid = [r2EvidencePrefix, intermediateR2EvidencePrefix, legacyR2EvidencePrefix].map((fn) =>
    fn(environment, "scenarios", path, row.id),
  );
  if (!storage || !location || location.bucket !== storage.bucket || !valid.includes(location.prefix))
    return { images: [], note: "Evidence unavailable." };
  const names = new Map(
    (result.examples || []).flatMap((example) => (example.evidenceNames || []).map((name) => [name, example.title])),
  );
  const images = [];
  let missing = 0;
  try {
    const objects = await storage.list(location.prefix);
    const loaded = await mapConcurrent(objects, 4, async (item) => {
      const name = item.Key.slice(location.prefix.length);
      if (!/\.(png|jpe?g|webp)$/i.test(name)) return null;
      try {
        const object = await storage.get(item.Key);
        if (
          object.metadata["run-id"] !== result.runId ||
          object.metadata["scenario-id"] !== row.id ||
          object.metadata.environment !== environment
        ) {
          missing++;
          return null;
        }
        return { data: object.body, name, example: names.get(name) };
      } catch {
        missing++;
        return null;
      }
    });
    images.push(...loaded.filter(Boolean));
    const listedNames = new Set(objects.map((item) => item.Key.slice(location.prefix.length)));
    for (const name of names.keys()) {
      if (/\.(png|jpe?g|webp)$/i.test(name) && !listedNames.has(name)) missing++;
    }
  } catch {
    return { images, note: "Evidence could not be loaded." };
  }
  return {
    images,
    note: missing
      ? `${missing} image(s) unavailable or could not be matched to this run.`
      : images.length
        ? ""
        : "No images available.",
  };
}

export function createReportHandler({
  catalog = catalogStore,
  resultsStore = resultStore,
  bugsStore = appBugService,
  ticketsStore = jiraTicketService,
  storageFactory = createR2Storage,
  localImages = getReportRunImages,
} = {}) {
  return async function createReport(req, res, next) {
    const { environment, scope } = req.query;
    if (
      typeof environment !== "string" ||
      !environments.some((item) => item.id === environment) ||
      typeof scope !== "string" ||
      !scope ||
      scope.includes("..") ||
      scope.includes("\\")
    )
      return res.status(400).json({ error: "Invalid report scope or environment." });
    try {
      const [catalogRows, results, bugs, tickets] = await Promise.all([
        catalog.list(),
        resultsStore.list(environment),
        bugsStore.list(),
        ticketsStore.list(),
      ]);
      const rows = buildReportRows(catalogRows, results, scope);
      if (!rows.length) return res.status(404).json({ error: "No scenarios found for this scope." });
      let storage;
      try {
        storage = storageFactory();
      } catch {
        storage = null;
      }
      try {
        await mapConcurrent(rows, 4, async (row) => {
          row.evidence = await imagesFor(row, environment, storage, localImages);
          const usable = [];
          let corrupt = 0;
          for (const image of row.evidence.images) {
            try {
              const data = await sharp(image.data, { limitInputPixels: 100000000 }).rotate().png().toBuffer();
              usable.push({ ...image, data });
            } catch {
              corrupt++;
            }
          }
          row.evidence.images = usable;
          if (corrupt)
            row.evidence.note = [row.evidence.note, `${corrupt} image(s) could not be rendered.`]
              .filter(Boolean)
              .join(" ");
        });
      } finally {
        storage?.close();
      }
      const doc = new PDFDocument({
        size: "A4",
        margin: 50,
        bufferPages: true,
        info: { Title: `Hypertest report - ${scope}` },
      });
      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      const done = new Promise((resolve, reject) => {
        doc.on("end", resolve);
        doc.on("error", reject);
      });
      await renderReport(doc, { rows, scope, environment, bugs, tickets });
      doc.end();
      await done;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="hypertest-report-${environment}.pdf"`);
      res.setHeader("Cache-Control", "no-store");
      return res.send(Buffer.concat(chunks));
    } catch (error) {
      return next(error);
    }
  };
}

export const createReport = createReportHandler();
