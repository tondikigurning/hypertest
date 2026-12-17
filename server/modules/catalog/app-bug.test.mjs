import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createAgentTools } from "../agent/agent-tools.mjs";
import { createAppBugService } from "./app-bug.mjs";
import { createCatalogController } from "./catalog-controller.mjs";

test("flags only a uniquely identified catalog scenario and clears its flag", async () => {
  const flags = new Set();
  const service = createAppBugService({
    catalog: { list: async () => [{ id: "ONE", file: "one.feature" }, { id: "DUP" }, { id: "DUP" }] },
    store: { list: async () => [...flags], set: async (id, value) => (value ? flags.add(id) : flags.delete(id)) },
  });
  await service.set("ONE", "one.feature", true);
  assert.deepEqual(await service.list(), ["ONE"]);
  await assert.rejects(service.set("DUP", "one.feature", true), /unique/i);
  await assert.rejects(service.set("ONE", "wrong.feature", true), /unique/i);
  await service.set("ONE", "one.feature", false);
  assert.deepEqual(await service.list(), []);
});

test("agent flags a scenario through the shared app bug service", async () => {
  let selection;
  const tools = createAgentTools({
    flagAppBug: async (id, file) => {
      selection = [id, file];
    },
  });
  const result = await tools.flag_app_bug.execute({ scenarioId: "ONE", file: "one.feature" });
  assert.deepEqual(selection, ["ONE", "one.feature"]);
  assert.equal(result.flagged, true);
});

test("catalog exposes database flags only for unambiguous scenario IDs", async () => {
  const scenarios = [{ id: "ONE" }, { id: "DUP" }, { id: "DUP" }, { id: "" }];
  const handler = createCatalogController({
    catalog: { list: async () => scenarios },
    appBugs: { list: async () => ["ONE", "DUP"] },
    jiraTickets: { list: async () => [] },
    results: { list: async () => [] },
    availableEnvironments: [{ id: "test" }],
  });
  let output;
  await handler(
    { query: { environment: "test" } },
    {
      json: (value) => {
        output = value;
      },
    },
    (error) => {
      throw error;
    },
  );
  assert.deepEqual(
    output.map(({ appBug, appBugEditable }) => [appBug, appBugEditable]),
    [
      [true, true],
      [false, false],
      [false, false],
      [false, false],
    ],
  );
});
