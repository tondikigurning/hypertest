import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReportRows } from "./report-data.mjs";

test("preserves ambiguous scenarios and matches results only for unique IDs", () => {
  const catalog = [
    { key: "a:1", file: "a.feature", id: "A", title: "First" },
    { key: "a:2", file: "a.feature", id: "B", title: "Second" },
    { key: "b:1", file: "b.feature", id: "B", title: "Third" },
    { key: "a:3", file: "a.feature", id: "", title: "Fourth" },
  ];
  const rows = buildReportRows(
    catalog,
    [
      { scenarioId: "A", status: "passed" },
      { scenarioId: "B", status: "failed" },
    ],
    "a",
  );
  assert.deepEqual(
    rows.map((row) => row.status),
    ["passed", "unmatched", "unmatched"],
  );
});
