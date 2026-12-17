import { eq } from "drizzle-orm";
import { database } from "../../database.mjs";
import { scenarioJiraTickets } from "../results/schema.mjs";
import { catalogStore } from "./catalog-store.mjs";

const store = {
  async list() {
    return (await database().select().from(scenarioJiraTickets)).map(({ scenarioId, ticketId }) => [
      scenarioId,
      ticketId,
    ]);
  },
  async set(id, ticketId) {
    if (ticketId)
      await database()
        .insert(scenarioJiraTickets)
        .values({ scenarioId: id, ticketId })
        .onConflictDoUpdate({ target: scenarioJiraTickets.scenarioId, set: { ticketId } });
    else await database().delete(scenarioJiraTickets).where(eq(scenarioJiraTickets.scenarioId, id));
  },
};

export function createJiraTicketService({ catalog = catalogStore, store: ticketStore = store } = {}) {
  return {
    list: () => ticketStore.list(),
    async set(id, file, ticketId) {
      if (
        typeof id !== "string" ||
        !id ||
        typeof file !== "string" ||
        !file ||
        typeof ticketId !== "string" ||
        (ticketId && !/^[A-Z][A-Z0-9]+-\d+$/.test(ticketId))
      )
        throw new Error("Provide a valid scenario identity and Jira ticket ID.");
      const matches = (await catalog.list()).filter((scenario) => scenario.id === id);
      if (matches.length !== 1 || matches[0].file !== file)
        throw new Error("Scenario identity must be unique and match its source file.");
      await ticketStore.set(id, ticketId);
    },
  };
}

export const jiraTicketService = createJiraTicketService();
