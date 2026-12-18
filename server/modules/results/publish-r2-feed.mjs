import "../../load-env.mjs";
import { database } from "../../database.mjs";
import { backfillEvidenceGalleries, publishEnvironmentFeed } from "./r2-feed.mjs";

const args = process.argv.slice(2);
const envIndex = args.indexOf("--environment");
const environment = envIndex >= 0 ? args[envIndex + 1] : process.env.ENVIRONMENT_ID || "stt1";
const prefixIndex = args.indexOf("--prefix");
const scenarioPrefix = prefixIndex >= 0 ? args[prefixIndex + 1] || "" : "";
const shouldBackfill = args.includes("--backfill-galleries");

try {
  if (shouldBackfill) {
    const backfill = await backfillEvidenceGalleries({ environment, scenarioPrefix });
    process.stdout.write(`Gallery backfill (${environment}): ${JSON.stringify(backfill)}\n`);
  }
  const feed = await publishEnvironmentFeed({ environment });
  process.stdout.write(`R2 feed publish (${environment}): ${JSON.stringify(feed)}\n`);
} finally {
  await database().$client.end();
}
