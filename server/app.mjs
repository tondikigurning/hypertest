import { resolve } from "node:path";
import express from "express";
import { errorHandler } from "./middleware/error-handler.mjs";
import { notFound } from "./middleware/not-found.mjs";
import { createAgentRouter } from "./modules/agent/agent-routes.mjs";
import { createAuthRouter } from "./modules/auth/auth-routes.mjs";
import { createAuthorization } from "./modules/auth/authorization.mjs";
import { createMembersRouter } from "./modules/auth/members-routes.mjs";
import { createCatalogRouter } from "./modules/catalog/catalog-routes.mjs";
import { createEvidenceRouter } from "./modules/evidence/evidence-routes.mjs";
import { createReport } from "./modules/reports/report-controller.mjs";
import { createRunRouter } from "./modules/runs/run-routes.mjs";
import { publicAccessEnabled } from "./shared/local-request.mjs";

export function createApp({ catalogHandler, evidenceHandler, resolveAgentIdentity } = {}) {
  const app = express();
  if (publicAccessEnabled()) app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/auth", createAuthRouter());
  app.use("/api/members", createMembersRouter());
  const authorize = createAuthorization();
  app.use((req, res, next) => (/^\/api(?:\/|$)/i.test(req.path) ? authorize(req, res, next) : next()));
  app.use(
    "/api/agent",
    createAgentRouter({
      resolveIdentity: resolveAgentIdentity || ((req) => ({ userId: req.workspacePrincipal.id, authenticated: true })),
    }),
  );
  app.use("/api/local", createRunRouter());
  app.use("/api/evidence", createEvidenceRouter(evidenceHandler));
  app.get("/api/reports/export", createReport);
  app.use("/api/scenarios", createCatalogRouter(catalogHandler));
  if (process.env.NODE_ENV === "production") {
    const dist = resolve(import.meta.dirname, "../dist");
    app.use(express.static(dist));
    app.get(/^(?!\/api(?:\/|$)).*/i, (_req, res, next) => {
      res.sendFile(resolve(dist, "index.html"), (error) => {
        if (error) next(error);
      });
    });
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
