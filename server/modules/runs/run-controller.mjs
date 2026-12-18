import { createReadStream, readFileSync, realpathSync, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { isAllowedRequest, isSameOrigin } from "../../shared/local-request.mjs";
import { automationCatalog, scenarioCatalog } from "../catalog/scenario-catalog.mjs";
import { resultStore } from "../results/result-store.mjs";
import { createLocalRunService } from "./local-run-service.mjs";
import { resolveSelection } from "./run-selection.mjs";

const e2eWorkspace = resolve(import.meta.dirname, "../../../e2e");
const service = createLocalRunService({ resultStore, safeProcessEnvironment: true });
const variables = [
  { name: "E2E_USERNAME", label: "E2E username", hidden: false, required: false },
  { name: "E2E_PASSWORD", label: "E2E password", hidden: true, required: false },
  { name: "E2E_SKY_USERNAME", label: "SKY username", hidden: false, required: false },
  { name: "E2E_SKY_PASSWORD", label: "SKY password", hidden: true, required: false },
  { name: "E2E_SKY_ENTITY", label: "SKY entity", hidden: false, required: false, defaultValue: "Sky Cable" },
  { name: "E2E_SKY_MSP", label: "SKY MSP", hidden: false, required: false, defaultValue: "Sky Cable" },
  { name: "E2E_SKY_CASE_CUSTOMER_ID", label: "SKY case customer ID", hidden: false, required: false },
  { name: "E2E_SKY_CASE_SECOND_CUSTOMER_ID", label: "Second SKY case customer ID", hidden: false, required: false },
  { name: "E2E_ENTITY", label: "E2E entity", hidden: false, required: false, defaultValue: "Converge" },
  { name: "E2E_MSP", label: "E2E MSP", hidden: false, required: false, defaultValue: "Converge" },
  { name: "E2E_CASE_CUSTOMER_ID", label: "E2E case customer ID", hidden: false, required: false },
  { name: "E2E_CASE_TRANSFER_AGENT_EMAIL", label: "Case transfer agent email", hidden: false, required: false },
  { name: "E2E_CASE_SECOND_CUSTOMER_ID", label: "Second E2E case customer ID", hidden: false, required: false },
  {
    name: "E2E_CASE_INBOUND_DESTINATION_EMAIL",
    label: "E2E case inbound destination email",
    hidden: false,
    required: false,
  },
  {
    name: "E2E_CASE_INBOUND_KNOWN_SENDER_EMAIL",
    label: "E2E case inbound known sender email",
    hidden: false,
    required: false,
  },
  {
    name: "E2E_CASE_INBOUND_UNKNOWN_SENDER_EMAIL",
    label: "E2E case inbound unknown sender email",
    hidden: false,
    required: false,
  },
  { name: "E2E_CASE_GMAIL_PASSWORD", label: "E2E Gmail password", hidden: true, required: false },
  { name: "E2E_CASE_GMAIL_TOTP_SECRET", label: "E2E Gmail authenticator secret", hidden: true, required: false },
  {
    name: "E2E_CASE_GMAIL_KNOWN_PASSWORD",
    label: "Gmail password for known customer sender",
    hidden: true,
    required: false,
  },
  {
    name: "E2E_CASE_GMAIL_KNOWN_TOTP_SECRET",
    label: "Gmail authenticator secret for known customer sender",
    hidden: true,
    required: false,
  },
  { name: "E2E_CASE_INBOUND_CRM_PRODUCT", label: "Inbound expected CRM product", hidden: false, required: false },
  {
    name: "E2E_CASE_INBOUND_NOTIFICATION_SUBJECT",
    label: "Inbound notification subject (include {caseNumber})",
    hidden: false,
    required: false,
  },
];

function json(res, status, value) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(value));
}

export function resolveAgentEnvironment(id) {
  const selected = service.environments.find((item) => item.id === id);
  if (!selected) throw new Error("Select a valid environment.");
  const url = new URL(selected.target);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw new Error("The selected environment URL is invalid.");
  return { label: selected.label, target: url.href };
}

export function getRunConfig(_req, res) {
  return json(res, 200, {
    target: service.target,
    environments: service.environments,
    defaultEnvironment: service.defaultEnvironment,
    variables,
  });
}

export function getRun(_req, res) {
  return json(res, 200, service.publicRun());
}

export function getCurrentRunSnapshot() {
  return service.publicRun();
}

export function getReportRunImages(runId, scenarioId, target) {
  const run = service.publicRun();
  if (!run?.done || run.id !== runId || run.target !== target || run.cancelRequested) return [];
  return run.tests
    .filter((test) => test.scenarioId === scenarioId)
    .flatMap((test) =>
      test.attachments.flatMap((attachment) => {
        if (!attachment.contentType.startsWith("image/")) return [];
        try {
          const original = service.attachment(test.testId, attachment.index);
          const file = realpathSync(original.path);
          const rel = relative(realpathSync(service.outputPath()), file);
          if (!rel || rel.startsWith("..") || isAbsolute(rel)) return [];
          return [
            {
              data: readFileSync(file),
              name: `${test.testId}-${attachment.index}`,
              example: test.title,
              exampleId: test.testId,
              stepId: attachment.stepId,
            },
          ];
        } catch {
          return [];
        }
      }),
    );
}

export function cancelRun(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (!isAllowedRequest(req) || !isSameOrigin(req)) return json(res, 403, { error: "Local requests only." });
  if (!service.active() || !service.matches(url.searchParams.get("run")))
    return json(res, 409, { error: "This run is no longer active." });
  if (service.publicRun().executionDone)
    return json(res, 409, { error: "Scenario execution has finished; only run finalization remains." });
  return json(res, 202, service.cancel());
}

export function getLiveFrame(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (!service.active() || !service.matches(url.searchParams.get("run")))
    return json(res, 404, { error: "Not found." });
  const frame = service.framePath();
  return sendLiveFrame(frame, req, res);
}

/** Read metadata and bytes from the same open frame while the producer replaces it. */
export async function sendLiveFrame(frame, req, res) {
  let file;
  try {
    file = await open(frame, "r");
    const metadata = await file.stat();
    const etag = `"${metadata.mtimeMs}-${metadata.size}"`;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("ETag", etag);
    if (req.headers["if-none-match"] === etag) {
      res.statusCode = 304;
      return res.end();
    }
    const data = await file.readFile();
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "no-store");
    return res.end(data);
  } catch {
    res.statusCode = 204;
    return res.end();
  } finally {
    await file?.close();
  }
}

export function startRun(req, res) {
  if (!isAllowedRequest(req) || !isSameOrigin(req)) return json(res, 403, { error: "Local requests only." });
  if (service.active()) return json(res, 409, { error: "A run is already in progress." });
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 16384) req.destroy();
  });
  req.on("end", () => {
    // Another request may have started a run while this body was being read.
    if (service.active()) return json(res, 409, { error: "A run is already in progress." });
    let input;
    try {
      input = JSON.parse(body);
    } catch {
      return json(res, 400, { error: "Invalid request." });
    }
    const values = input?.variables;
    if (!values || typeof values !== "object")
      return json(res, 400, { error: "Set the required environment variables before running a scenario." });
    const environment = Object.fromEntries(
      variables.flatMap(({ name }) => {
        const value = values[name];
        return typeof value === "string" && value.trim() ? [[name, value]] : [];
      }),
    );
    const target = service.environments.find((item) => item.id === input.environment)?.target;
    if (!target) return json(res, 400, { error: "Select a valid environment." });
    let resolved;
    try {
      const root = join(e2eWorkspace, "tests/bdd/features");
      resolved = resolveSelection(input.selection || input, scenarioCatalog(root), automationCatalog(root));
    } catch (error) {
      return json(res, 400, { error: error.message });
    }
    const hasSkyFeatures = resolved.files.some((file) => file.startsWith("case-management-sky/"));
    const hasDefaultFeatures = resolved.files.some((file) => !file.startsWith("case-management-sky/"));
    const requiredNames = [
      ...(hasDefaultFeatures ? ["E2E_USERNAME", "E2E_PASSWORD"] : []),
      ...(hasSkyFeatures ? ["E2E_SKY_USERNAME", "E2E_SKY_PASSWORD"] : []),
    ];
    const missingNames = requiredNames.filter((name) => typeof values[name] !== "string" || !values[name].trim());
    if (missingNames.length) {
      return json(res, 400, {
        error: `Set ${missingNames.join(" and ")} in Variables before running this selection.`,
      });
    }
    return json(res, 202, service.start(resolved, environment, target));
  });
  return;
}

export function getRunEvidence(req, res) {
  return sendRunEvidence(service, req, res);
}

export function sendRunEvidence(service, req, res) {
  const url = new URL(req.url, "http://localhost");
  if (!service.matches(url.searchParams.get("run"))) return json(res, 404, { error: "Not found." });
  const rawIndex = url.searchParams.get("index");
  const index = rawIndex !== null && /^\d+$/.test(rawIndex) ? Number(rawIndex) : NaN;
  const attachment =
    Number.isInteger(index) && index >= 0 ? service.attachment(url.searchParams.get("test"), index) : undefined;
  try {
    const file = attachment && realpathSync(attachment.path);
    const rel = file && relative(realpathSync(service.outputPath()), file);
    if (!file || !rel || rel.startsWith("..") || isAbsolute(rel) || !/^(image|video)\//.test(attachment.contentType))
      throw new Error();
    res.setHeader("Content-Type", attachment.contentType);
    res.setHeader("Cache-Control", "no-store");
    const size = statSync(file).size;
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if (req.headers.range && !range) {
      res.statusCode = 416;
      res.setHeader("Content-Range", `bytes */${size}`);
      return res.end();
    }
    if (range) {
      const start = Number(range[1]),
        end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start >= size || end < start) {
        res.statusCode = 416;
        res.setHeader("Content-Range", `bytes */${size}`);
        return res.end();
      }
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      res.setHeader("Content-Length", end - start + 1);
      res.setHeader("Accept-Ranges", "bytes");
      return createReadStream(file, { start, end })
        .on("error", () => res.destroy())
        .pipe(res);
    }
    res.setHeader("Content-Length", size);
    res.setHeader("Accept-Ranges", "bytes");
    return createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    return json(res, 404, { error: "Evidence unavailable." });
  }
}
