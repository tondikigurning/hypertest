import { createHash, randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { eq } from "drizzle-orm";
import { Router } from "express";
import { database } from "../../database.mjs";
import { isAllowedRequest, isSameOrigin } from "../../shared/local-request.mjs";
import { workspaceUsers } from "../results/schema.mjs";
import { resolveAgentEnvironment, sendRunEvidence } from "../runs/run-controller.mjs";
import { initializeAgentEncryption, isAgentEncryptionConfigured } from "./agent-crypto.mjs";
import {
  agentProviders,
  createAgentLanguageModel,
  discoverAgentModels,
  getAgentEffortOptions,
  modelIsListed,
  providerConnectionError,
  verifyToolCalling,
} from "./agent-provider.mjs";
import { agentSession, createSession } from "./agent-session.mjs";
import {
  deleteProviderCredential,
  getProviderCredential,
  getUsageSummary,
  hasAnyProviderCredentials,
  isModelVerified,
  listProviderCredentials,
  listVerifiedModels,
  recordAgentUsage,
  recordModelCheck,
  saveProviderCredential,
} from "./agent-store.mjs";
import {
  createLocalDraft,
  finalizeLocalDraft,
  getLocalDraft,
  listLocalDrafts,
  listLocalPullRequests,
  listSharedPullRequests,
  restoreLocalDraft,
  touchLocalDraft,
  updateLocalPullRequests,
} from "./draft-store.mjs";
import {
  createDraftWorkspace,
  githubCommitEnvironment,
  listDraftTargets,
  refreshDraftForTurn,
  synchronizeDraftWorkspace,
} from "./draft-workspace.mjs";
import { readFlowDocument } from "./flow-document.mjs";
import { createGithubOperations } from "./github-operations.mjs";
import { createPrdDatabase } from "./prd-database.mjs";
import { refreshPullRequests } from "./publish-draft.mjs";

const sessions = new Map();
const sessionsRoot = resolve(import.meta.dirname, "../../../.cache/automation-agent/users");
const agentVariableNames = new Set(["E2E_USERNAME", "E2E_PASSWORD", "E2E_ENTITY", "E2E_MSP"]);

function resolveAgentVariables(value) {
  if (value == null) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Provide browser credentials through the Variables panel.");
  if (Object.keys(value).some((name) => !agentVariableNames.has(name)))
    throw new Error("The agent accepts only supported E2E variables from browser Variables.");
  const variables = {};
  for (const name of agentVariableNames) {
    if (value[name] === undefined) continue;
    if (typeof value[name] !== "string" || value[name].length > 4096)
      throw new Error("Browser variables must be text of up to 4096 characters.");
    variables[name] = value[name];
  }
  return variables;
}

function sessionFor(id, draftId, draft, authenticated = false) {
  if (id === "local-preview-user" && draftId === "default") return agentSession;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return undefined;
  if (
    draftId !== "default" &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(draftId || "")
  )
    return undefined;
  const key = `${id}:${draftId}:${authenticated}`;
  if (!sessions.has(key)) {
    const stateFile =
      draftId === "default"
        ? join(sessionsRoot, id, "session.json")
        : join(sessionsRoot, id, "drafts", draftId, "session.json");
    sessions.set(
      key,
      createSession({
        userId: id,
        prdStore: createPrdDatabase(),
        stateFile,
        preferencesFile: join(sessionsRoot, id, "model-preferences.json"),
        refreshWorkspace: refreshDraftForTurn,
        ...(authenticated
          ? {
              publish: createGithubOperations(id).publish,
              synchronize: (options) =>
                synchronizeDraftWorkspace({ ...options, fetchTarget: createGithubOperations(id).fetchTarget }),
            }
          : {}),
        ...(draftId !== "default" && draft
          ? {
              prepareWorkspace: () =>
                createDraftWorkspace({
                  userId: id,
                  draftId,
                  branch: draft.branch,
                  targetBranch: draft.targetBranch,
                }),
            }
          : {}),
      }),
    );
  }
  return sessions.get(key);
}

export function sendDraftRunFrame(service, req, res) {
  if (!service?.active() || !service.matches(req.query.run)) return res.status(404).end();
  const frame = service.liveFrame();
  if (!frame) return res.status(204).end();
  const etag = `"${createHash("sha256").update(frame).digest("hex")}"`;
  res.setHeader("ETag", etag);
  if (req.headers["if-none-match"] === etag) return res.status(304).end();
  return res.type("image/jpeg").send(frame);
}

export function createAgentRouter({
  resolveSession = sessionFor,
  resolveIdentity = (req) =>
    req.workspacePrincipal ? { userId: req.workspacePrincipal.id, authenticated: true } : undefined,
} = {}) {
  const router = Router();
  router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (!isAllowedRequest(req) || (!["GET", "HEAD"].includes(req.method) && !isSameOrigin(req))) {
      return res.status(403).json({ error: "Local requests only." });
    }
    return next();
  });
  router.use(
    Router().use((req, res, next) => {
      if (req.method !== "POST" && req.method !== "PUT") return next();
      if (Number(req.headers["content-length"]) > 15000000)
        return res.status(413).json({ error: "Request body is too large." });
      const chunks = [];
      let bodyBytes = 0;
      let tooLarge = false;
      req.on("data", (chunk) => {
        if (tooLarge) return;
        bodyBytes += chunk.length;
        if (bodyBytes > 15000000) {
          tooLarge = true;
          res.status(413).json({ error: "Request body is too large." });
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", () => {
        if (tooLarge) return;
        try {
          const body = Buffer.concat(chunks).toString("utf8");
          req.body = body ? JSON.parse(body) : {};
          next();
        } catch {
          res.status(400).json({ error: "Invalid request." });
        }
      });
    }),
  );
  const prdStore = createPrdDatabase();
  router.get("/checkout-flow-document", async (req, res) => {
    try {
      res.json(await readFlowDocument(resolve(import.meta.dirname, "../../../"), req.query.module, req.query.menu));
    } catch (error) {
      res.status(400).json({ error: error.message || "Could not load flows." });
    }
  });
  router.get("/prds", async (_req, res) => {
    try {
      res.json(await prdStore.list());
    } catch {
      res.status(503).json({ error: "Could not read PRDs." });
    }
  });
  router.get("/prd-versions", async (req, res) => {
    try {
      const module = new URL(req.url, "http://localhost").searchParams.get("module") || "";
      const menu = new URL(req.url, "http://localhost").searchParams.get("menu") || "";
      res.json(await prdStore.versions(module, menu));
    } catch (error) {
      res.status(400).json({ error: error.message || "Could not read PRD versions." });
    }
  });
  router.post("/prd-versions", async (req, res) => {
    try {
      res.status(201).json(await prdStore.mutate("create", req.body || {}));
    } catch (error) {
      res.status(400).json({ error: error.message || "Could not create a PRD version." });
    }
  });
  router.put("/prd-versions/:versionId", async (req, res) => {
    try {
      res.json(
        await prdStore.mutate("update", {
          module: req.body?.module,
          menu: req.body?.menu,
          versionId: req.params.versionId,
          name: req.body?.name,
          content: req.body?.content,
          expectedContent: req.body?.expectedContent,
        }),
      );
    } catch (error) {
      res.status(400).json({ error: error.message || "Could not update the PRD version." });
    }
  });
  router.post("/prd-versions/:versionId/activate", async (req, res) => {
    try {
      res.json(
        await prdStore.mutate("activate", {
          module: req.body?.module,
          menu: req.body?.menu,
          versionId: req.params.versionId,
        }),
      );
    } catch (error) {
      res.status(400).json({ error: error.message || "Could not activate the PRD version." });
    }
  });
  router.delete("/prd-versions/:versionId", async (req, res) => {
    try {
      const module = new URL(req.url, "http://localhost").searchParams.get("module") || "";
      const menu = new URL(req.url, "http://localhost").searchParams.get("menu") || "";
      res.json(
        await prdStore.mutate("delete", {
          module,
          menu,
          versionId: req.params.versionId,
        }),
      );
    } catch (error) {
      res.status(400).json({ error: error.message || "Could not delete the PRD version." });
    }
  });
  router.use((req, res, next) => {
    try {
      req.agentIdentity = resolveIdentity(req);
      if (!req.agentIdentity?.userId) return res.status(401).json({ error: "Sign in required." });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    return next();
  });
  router.get("/draft-targets", async (_req, res) => {
    try {
      res.json(await listDraftTargets());
    } catch {
      res.status(503).json({ error: "Could not read local Git branches." });
    }
  });
  router.get("/drafts", (req, res) => res.json(listLocalDrafts(req.agentIdentity.userId)));
  router.post("/workspace", async (req, res) => {
    try {
      const existing = listLocalDrafts(req.agentIdentity.userId);
      if (existing.length > 1)
        return res.status(409).json({
          error: "Multiple previous workspaces exist. They have been preserved; resolve them before continuing.",
        });
      if (existing.length === 1) {
        const workspace =
          existing[0].status === "archived" ? restoreLocalDraft(req.agentIdentity.userId, existing[0].id) : existing[0];
        return res.json(workspace);
      }
      const targets = await listDraftTargets();
      if (!targets.defaultBranch) throw new Error("Create a local target branch before starting Q-Rex.");
      // Another request may have created the workspace while branches were loading.
      const current = listLocalDrafts(req.agentIdentity.userId);
      if (current.length) {
        if (current.length !== 1 || current[0].status !== "active")
          throw new Error("Previous workspaces need attention before continuing.");
        return res.json(current[0]);
      }
      return res.status(201).json(
        createLocalDraft(req.agentIdentity.userId, {
          title: "Q-Rex workspace",
          targetBranch: targets.defaultBranch,
        }),
      );
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });
  router.post("/drafts", async (req, res) => {
    try {
      const targets = await listDraftTargets();
      if (!targets.branches.includes(req.body?.targetBranch))
        throw new Error("Choose a target branch from this repository.");
      const draft = createLocalDraft(req.agentIdentity.userId, req.body || {});
      res.status(201).json(draft);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.post("/drafts/:draftId/restore", (req, res) => {
    try {
      res.json(restoreLocalDraft(req.agentIdentity.userId, req.params.draftId));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.get("/pull-requests", async (req, res, next) => {
    if (!req.workspacePrincipal) return res.json(listLocalPullRequests(req.agentIdentity.userId));
    try {
      const engineers = await database()
        .select({ id: workspaceUsers.id })
        .from(workspaceUsers)
        .where(eq(workspaceUsers.role, "engineer"));
      return res.json(listSharedPullRequests(engineers.map((user) => user.id)));
    } catch (error) {
      return next(error);
    }
  });
  router.post("/pull-requests/refresh", async (req, res) => {
    try {
      const history = listLocalPullRequests(req.agentIdentity.userId);
      const pullRequests = req.workspacePrincipal
        ? await createGithubOperations(req.agentIdentity.userId).refresh({
            workspace: resolve(import.meta.dirname, "../../../"),
            pullRequests: history,
          })
        : await refreshPullRequests(history);
      res.json(updateLocalPullRequests(req.agentIdentity.userId, pullRequests));
    } catch (error) {
      res.status(503).json({ error: error.message || "Could not refresh pull-request status from GitHub." });
    }
  });
  router.use((req, res, next) => {
    try {
      const draftId = req.get("X-Automation-Draft-Id") || "default";
      const draft = getLocalDraft(req.agentIdentity.userId, draftId);
      if (!draft) return res.status(404).json({ error: "Create a local draft first." });
      if (req.method !== "GET" && draft.status !== "active")
        return res
          .status(409)
          .json({ error: "This draft is archived or finalized. Restore an archived draft to continue." });
      req.agentDraft = draft;
      req.agentSession = resolveSession(req.agentIdentity.userId, draftId, draft, req.agentIdentity.authenticated);
      if (!req.agentSession) return res.status(400).json({ error: "Invalid local draft identity." });
      req.agentDraftId = draftId;
      return next();
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });
  router.get("/session", (req, res) => res.json({ ...req.agentSession.snapshot(), draft: req.agentDraft }));
  router.get("/exploration-frame", async (req, res) => {
    const frame = await req.agentSession.explorationFrame();
    if (!frame) return res.status(204).end();
    return res.type("image/jpeg").send(frame);
  });
  router.get("/model", async (req, res) => {
    const snapshot = req.agentSession.snapshot();
    res.json({ provider: snapshot.provider, model: snapshot.model });
  });
  router.get("/models", async (req, res) => {
    try {
      const requestedProvider = new URL(req.url, "http://localhost").searchParams.get("provider");
      const configured = new Set(
        (await listProviderCredentials(req.agentIdentity.userId)).map((item) => item.provider),
      );
      const providers = await Promise.all(
        agentProviders
          .filter((provider) => ["openrouter", "9router"].includes(provider.id))
          .map(async (provider) => {
            const checked = configured.has(provider.id)
              ? await listVerifiedModels(req.agentIdentity.userId, provider.id)
              : [];
            const checks = new Map(checked.map((item) => [item.modelId, item.checkedAt]));
            return {
              ...provider,
              ...(provider.id === "9router" &&
              (process.env.ALLOW_PUBLIC_ACCESS === "true" || process.env.CONTAINER_LISTEN === "1")
                ? { defaultBaseUrl: undefined }
                : {}),
              configured: configured.has(provider.id),
              verifiedModels: checked.map((item) => item.modelId),
              models: provider.models.map((model) => ({
                ...model,
                tested: checks.has(model.id),
                checkedAt: checks.get(model.id)?.toISOString(),
              })),
            };
          }),
      );
      const snapshot = req.agentSession.snapshot();
      res.json({
        providers: requestedProvider ? providers.filter((item) => item.id === requestedProvider) : providers,
        provider: snapshot.provider,
        model: snapshot.model,
      });
    } catch {
      res.status(503).json({ error: "Provider settings are unavailable. Run the database migrations first." });
    }
  });
  router.get("/settings", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const snapshot = req.agentSession.snapshot();
      const [credentials, usage] = await Promise.all([
        listProviderCredentials(req.agentIdentity.userId, { includeApiKeys: true }),
        getUsageSummary(req.agentIdentity.userId, snapshot.taskId),
      ]);
      res.json({
        encryptionConfigured: isAgentEncryptionConfigured(),
        authenticated: req.agentIdentity.authenticated === true,
        credentials,
        usage,
        provider: snapshot.provider,
        model: snapshot.model,
      });
    } catch {
      res.status(503).json({ error: "Provider settings are unavailable. Run the database migrations first." });
    }
  });
  router.post("/encryption", async (_req, res) => {
    try {
      if (!isAgentEncryptionConfigured() && (await hasAnyProviderCredentials()))
        return res.status(409).json({
          error:
            "Previously saved provider keys exist but their encryption key is missing. Restore the original key before continuing.",
        });
      initializeAgentEncryption();
      return res.json({ encryptionConfigured: true });
    } catch {
      return res.status(500).json({
        error: "Could not set up local key encryption. Check the configured encryption key and local file permissions.",
      });
    }
  });
  router.put("/credentials", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await saveProviderCredential(req.agentIdentity.userId, req.body || {});
      const session = await req.agentSession.clearProvider(req.body?.provider);
      res.json({
        encryptionConfigured: isAgentEncryptionConfigured(),
        credentials: await listProviderCredentials(req.agentIdentity.userId, { includeApiKeys: true }),
        session,
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.delete("/credentials/:provider", async (req, res) => {
    try {
      const result = await deleteProviderCredential(req.agentIdentity.userId, req.params.provider);
      const session = await req.agentSession.clearProvider(req.params.provider);
      res.json({ ...result, session });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.post("/model-test", async (req, res) => {
    const { provider, model: modelId } = req.body || {};
    try {
      if (!modelIsListed(provider, modelId)) throw new Error("Choose a supported model.");
      const credential = await getProviderCredential(req.agentIdentity.userId, provider);
      if (!credential) throw new Error("Save an API key for this provider first.");
      const model = createAgentLanguageModel({ provider, modelId, ...credential });
      const usage = await verifyToolCalling(model);
      const testSessionId = randomUUID();
      await Promise.all([
        recordModelCheck(req.agentIdentity.userId, provider, modelId, true),
        recordAgentUsage({
          userId: req.agentIdentity.userId,
          sessionId: testSessionId,
          provider,
          modelId,
          purpose: "model_test",
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
        }),
      ]);
      res.json({ provider, model: modelId, tested: true, usage });
    } catch (error) {
      if (provider && modelId && modelIsListed(provider, modelId))
        await recordModelCheck(req.agentIdentity.userId, provider, modelId, false).catch(() => {});
      const knownSetupError = [
        "Choose a supported model.",
        "Save an API key for this provider first.",
        "The selected model did not complete the tool-calling check.",
      ].includes(error.message);
      res.status(400).json({
        error: knownSetupError
          ? error.message
          : "The model check failed. Confirm the provider key, endpoint, model access, and tool-calling support.",
      });
    }
  });
  router.post("/effort-options", async (req, res) => {
    let credential;
    try {
      const { provider, model } = req.body || {};
      if (!modelIsListed(provider, model)) throw new Error("Choose a supported model.");
      credential = await getProviderCredential(req.agentIdentity.userId, provider);
      if (!credential) throw new Error("Save this provider before loading effort options.");
      const efforts = await getAgentEffortOptions({ provider, modelId: model, ...credential });
      res.json({ efforts });
    } catch (error) {
      res.status(400).json({ error: providerConnectionError(error, { baseUrl: credential?.baseUrl }) });
    }
  });
  router.post("/discover-models", async (req, res) => {
    let credential;
    try {
      const provider = req.body?.provider;
      credential = await getProviderCredential(req.agentIdentity.userId, provider);
      if (!credential) return res.status(400).json({ error: "Save this provider before loading models." });
      const models = await discoverAgentModels({ provider, ...credential });
      res.json({ models });
    } catch (error) {
      const { inspect } = await import("node:util");
      const secret = credential?.apiKey?.trim();
      const redact = (value) => {
        const detail = inspect(value, { depth: null, maxStringLength: null, maxArrayLength: null });
        return secret ? detail.split(secret).join("[redacted]") : detail;
      };
      process.stderr.write(
        `Provider model discovery failed: ${redact(error?.message)} cause: ${redact(error?.cause)}\n`,
      );
      res.status(400).json({
        error: providerConnectionError(error, { baseUrl: credential?.baseUrl }),
      });
    }
  });
  router.post("/model", async (req, res) => {
    try {
      if (!(await isModelVerified(req.agentIdentity.userId, req.body?.provider, req.body?.model)))
        throw new Error("Test this model's tool-calling support before selecting it.");
      res.json(await req.agentSession.setModel(req.body?.provider, req.body?.model));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.get("/usage", async (req, res) => {
    try {
      res.json(await getUsageSummary(req.agentIdentity.userId, req.agentSession.snapshot().taskId));
    } catch {
      res.status(503).json({ error: "Token usage is unavailable. Run the database migrations first." });
    }
  });
  router.get("/draft-run", (req, res) => res.json(req.agentSession.draftRun()));
  router.get("/draft-run-frame", (req, res) => sendDraftRunFrame(req.agentSession.draftEvidenceService(), req, res));
  router.get("/draft-run-evidence", (req, res) => {
    const service = req.agentSession.draftEvidenceService();
    if (!service) return res.status(404).json({ error: "Evidence unavailable." });
    return sendRunEvidence(service, req, res);
  });
  router.post("/draft-run", async (req, res) => {
    try {
      const result = await req.agentSession.runDraft(
        req.body,
        req.body?.environment ? resolveAgentEnvironment(req.body.environment) : undefined,
        resolveAgentVariables(req.body?.variables),
      );
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json(result);
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.post("/draft-run/cancel", async (req, res) => {
    try {
      if (req.query.run && !req.agentSession.draftEvidenceService()?.matches(req.query.run))
        return res.status(409).json({ error: "This draft run is no longer active." });
      const run = await req.agentSession.cancelDraftRun();
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json(run);
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.post("/draft-run/clear", async (req, res) => {
    try {
      await req.agentSession.discardDraftRun();
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json({ ok: true });
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });

  router.get("/draft", async (req, res) => {
    try {
      res.json(await req.agentSession.draft());
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.get("/diff", async (req, res) => {
    try {
      res.json(await req.agentSession.diff());
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.get("/flow-document", async (req, res) => {
    try {
      res.json(await req.agentSession.flowDocument(req.query.module, req.query.menu));
    } catch (error) {
      res.status(409).json({ error: error.message || "Could not load flows." });
    }
  });
  router.get("/context-files", async (req, res) => {
    try {
      res.json(await req.agentSession.contextFiles(new URL(req.url, "http://localhost").searchParams.get("query")));
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.post("/messages", async (req, res) => {
    try {
      if (req.body?.scenarioKey !== undefined)
        throw new Error("The selected scenario identity is incomplete. Refresh the app and select it again.");
      await req.agentSession.send(
        req.body?.message,
        req.body?.scenario,
        req.body?.feature,
        req.body?.contexts || [],
        req.body?.skill,
        req.body?.environment ? resolveAgentEnvironment(req.body.environment) : undefined,
        resolveAgentVariables(req.body?.variables),
        req.body?.effort,
        req.body?.effortTarget,
      );
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.status(202).json({ ...req.agentSession.snapshot(), draft: req.agentDraft });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.post("/reset", async (req, res) => {
    try {
      await req.agentSession.reset();
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json({ ...req.agentSession.snapshot(), draft: req.agentDraft });
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.post("/cancel", async (req, res) => {
    try {
      await req.agentSession.cancel();
      res.json(req.agentSession.snapshot());
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.post("/answers", (req, res) => {
    try {
      req.agentSession.answer(
        req.body?.requestId,
        req.body?.answers,
        req.body?.environment ? resolveAgentEnvironment(req.body.environment) : undefined,
        resolveAgentVariables(req.body?.variables),
      );
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json({ ...req.agentSession.snapshot(), draft: req.agentDraft });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.post("/approval", (req, res) => {
    try {
      req.agentSession.decideApproval(req.body?.requestId, req.body?.decision);
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json({ ...req.agentSession.snapshot(), draft: req.agentDraft });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.post("/approval-mode", (req, res) => {
    try {
      req.agentSession.setAllowAll(req.body?.allowAll);
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json({ ...req.agentSession.snapshot(), draft: req.agentDraft });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.post("/sync", async (req, res) => {
    try {
      const result = await req.agentSession.syncWithTarget(
        req.body?.message,
        req.body?.digest,
        githubCommitEnvironment(req.workspacePrincipal),
      );
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json(result);
    } catch (error) {
      res.status(409).json({ error: error.message, sync: error.sync });
    }
  });
  router.post("/reset-changes", async (req, res) => {
    try {
      await req.agentSession.resetChanges(req.body?.digest);
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json(req.agentSession.snapshot());
    } catch (error) {
      res.status(409).json({ error: error.message });
    }
  });
  router.post("/finalize", async (req, res) => {
    try {
      const result = await req.agentSession.finalize(
        req.body?.message,
        req.body?.digest,
        githubCommitEnvironment(req.workspacePrincipal),
      );
      let pullRequest;
      try {
        pullRequest = finalizeLocalDraft(req.agentIdentity.userId, req.agentDraftId, {
          title: req.body?.message,
          url: result.pullRequest.url,
          number: result.pullRequest.number,
          branch: result.session.branch || req.agentDraft.branch,
          baseBranch: req.agentDraft.targetBranch,
          status: result.pullRequest.state || "OPEN",
        });
      } catch {
        return res.status(503).json({
          error: "The pull request was created, but local History PR could not be saved. Retry to record it.",
        });
      }
      return res.json({ ...result, pullRequest, draft: getLocalDraft(req.agentIdentity.userId, req.agentDraftId) });
    } catch (error) {
      if (error.sync) return res.status(409).json({ error: error.message, sync: error.sync });
      if (error.message?.includes("Could not save") || error.message?.includes("history could not be saved"))
        return res
          .status(503)
          .json({ error: "The pull request was created, but local history could not be saved. Retry to record it." });
      return res.status(400).json({ error: error.message });
    }
  });
  router.post("/commit", async (req, res) => {
    try {
      const result = await req.agentSession.commitChanges(
        req.body?.message,
        req.body?.digest,
        githubCommitEnvironment(req.workspacePrincipal),
      );
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  router.post("/approve-scenarios", async (req, res) => {
    try {
      await req.agentSession.approveScenarios(req.body?.digest);
      touchLocalDraft(req.agentIdentity.userId, req.agentDraftId);
      res.json({ ...req.agentSession.snapshot(), draft: req.agentDraft });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  return router;
}
