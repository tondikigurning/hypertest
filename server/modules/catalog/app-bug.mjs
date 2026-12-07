import { eq } from "drizzle-orm";
import { database } from "../../database.mjs";
import { scenarioAppBugs } from "../results/schema.mjs";
import { catalogStore } from "./catalog-store.mjs";

const store = {
  async list() {
    const rows = await database().select().from(scenarioAppBugs);
    return rows.map((row) => row.scenarioId);
  },
  async set(id, flagged) {
    if (flagged) await database().insert(scenarioAppBugs).values({ scenarioId: id }).onConflictDoNothing();
    else await database().delete(scenarioAppBugs).where(eq(scenarioAppBugs.scenarioId, id));
  },
};

export function createAppBugService({ catalog = catalogStore, store: flagStore = store } = {}) {
  return {
    list: () => flagStore.list(),
    async set(id, file, flagged) {
      if (typeof id !== "string" || !id || typeof file !== "string" || !file || typeof flagged !== "boolean")
        throw new Error("Provide a scenario ID, source file, and flag state.");
      const matches = (await catalog.list()).filter((scenario) => scenario.id === id);
      if (matches.length !== 1 || matches[0].file !== file)
        throw new Error("Scenario identity must be unique and match its source file.");
      await flagStore.set(id, flagged);
    },
  };
}

export const appBugService = createAppBugService();
