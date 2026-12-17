import { resolve } from "node:path";
import { json, Router } from "express";
import { appBugService } from "./app-bug.mjs";
import { getCatalog } from "./catalog-controller.mjs";
import { jiraTicketService } from "./jira-ticket.mjs";
import { automationCatalog } from "./scenario-catalog.mjs";

export function createCatalogRouter(getCatalogHandler = getCatalog) {
  const router = Router();
  router.get("/snapshot", (_req, res, next) => {
    try {
      return res.json(automationCatalog(resolve(import.meta.dirname, "../../../e2e/tests/bdd/features")));
    } catch (error) {
      return next(error);
    }
  });
  router.get("/", getCatalogHandler);
  router.put("/app-bug", json({ limit: "4kb" }), async (req, res, next) => {
    try {
      await appBugService.set(req.body?.scenarioId, req.body?.file, req.body?.flagged);
      return res.json({ ok: true });
    } catch (error) {
      if (error.message.startsWith("Provide") || error.message.startsWith("Scenario identity"))
        return res.status(400).json({ error: error.message });
      return next(error);
    }
  });
  router.put("/jira-ticket", json({ limit: "4kb" }), async (req, res, next) => {
    try {
      await jiraTicketService.set(req.body?.scenarioId, req.body?.file, req.body?.ticketId);
      return res.json({ ok: true });
    } catch (error) {
      if (error.message.startsWith("Provide") || error.message.startsWith("Scenario identity"))
        return res.status(400).json({ error: error.message });
      return next(error);
    }
  });
  return router;
}
