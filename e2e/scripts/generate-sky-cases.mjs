import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../tests/bdd/features/", import.meta.url));
const source = join(root, "case-management", "cases");
const destination = join(root, "case-management-sky", "cases");
const ids = {
  ASN_E2E_001: "ASN_E2E_002",
  ASN_E2E_002: "ASN_E2E_003",
  CLS_E2E_001: "CLS_E2E_002",
  CLS_E2E_002: "CLS_E2E_001",
  RSL_E2E_001: "RSL_E2E_005",
  WFM_E2E_001: "WFM_E2E_002",
  WFM_E2E_002: "WFM_E2E_003",
  WFM_E2E_003: "WFM_E2E_004",
  WFM_E2E_004: "WFM_E2E_001",
};
const check = process.argv.includes("--check");
const files = readdirSync(source).filter((file) => file.endsWith(".feature")).sort();
const seen = new Set();
let drift = false;
if (!check) mkdirSync(destination, { recursive: true });
for (const file of files) {
  const input = readFileSync(join(source, file), "utf8").replaceAll("\r\n", "\n");
  const output = input
    .replace(/@TEN_CAS_([A-Z0-9_]+_E2E_\d+)/g, (_, id) => {
      const mapped = `TEN_CSK_${ids[id] ?? id}`;
      if (seen.has(mapped)) throw new Error(`Duplicate SKY scenario ID: ${mapped}`);
      seen.add(mapped);
      return `@${mapped}`;
    })
    .replaceAll("@flow:TEN_CAS_", "@flow:TEN_CSK_")
    .replaceAll(" @bypass-e2e-data-safety", "")
    .replace(/^(Feature:)/m, "@organization-sky\n$1");
  const target = join(destination, file);
  if (check) {
    if (!existsSync(target) || readFileSync(target, "utf8").replaceAll("\r\n", "\n") !== output) {
      console.error(`SKY feature drift: ${file}`);
      drift = true;
    }
  } else {
    writeFileSync(target, output);
  }
}
if (seen.size !== 96) throw new Error(`Expected 96 Cases scenarios, found ${seen.size}.`);
if (existsSync(destination)) {
  for (const file of readdirSync(destination).filter((name) => name.endsWith(".feature"))) {
    if (!files.includes(file)) throw new Error(`Unexpected SKY feature: ${file}`);
  }
}
if (drift) process.exitCode = 1;
