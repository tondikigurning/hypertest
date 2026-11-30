import "./load-env.mjs";
import { createApp } from "./app.mjs";
import { syncScenarioCatalog } from "./modules/catalog/catalog-sync.mjs";
import { localApiHost, localApiPort } from "./shared/local-api-config.mjs";

// Container port publishing must remain bound to the host loopback interface.
const host = process.env.CONTAINER_LISTEN === "1" ? "0.0.0.0" : localApiHost;
const port = localApiPort;
const scenarioCount = await syncScenarioCatalog();
createApp().listen(port, host, () => {
  process.stdout.write(
    `Automation API listening at http://${host}:${port}; ${scenarioCount} scenarios loaded into PostgreSQL.\n`,
  );
});
