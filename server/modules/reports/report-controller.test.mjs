import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import sharp from "sharp";
import { createReportHandler } from "./report-controller.mjs";

test("loads remote evidence concurrently while preserving its order", async () => {
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  const prefix = "stt1/sales/orders/ONE/";
  let active = 0;
  let peak = 0;
  const handler = createReportHandler({
    catalog: { list: async () => [{ file: "sales/orders.feature", id: "ONE", title: "Order", steps: [] }] },
    resultsStore: {
      list: async () => [
        {
          scenarioId: "ONE",
          runId: "run-1",
          status: "passed",
          uploadStatus: "uploaded",
          evidenceUrl: `r2://bucket/${prefix}`,
        },
      ],
    },
    bugsStore: { list: async () => [] },
    ticketsStore: { list: async () => [] },
    storageFactory: () => ({
      bucket: "bucket",
      list: async () => ["first.png", "second.png", "third.png"].map((name) => ({ Key: prefix + name })),
      get: async (key) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, key.endsWith("first.png") ? 30 : 5));
        active--;
        return { body: image, metadata: { "run-id": "run-1", "scenario-id": "ONE", environment: "stt1" } };
      },
      close() {},
    }),
  });
  let data;
  await handler(
    { query: { environment: "stt1", scope: "sales/orders" } },
    {
      setHeader() {},
      send(pdf) {
        data = pdf;
      },
    },
    (error) => {
      throw error;
    },
  );
  assert.ok(peak > 1 && peak <= 4);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: true }).promise;
  const contents = (
    await Promise.all(
      Array.from({ length: document.numPages }, async (_, index) =>
        (await (await document.getPage(index + 1)).getTextContent()).items.map((item) => item.str).join(" "),
      ),
    )
  ).join(" ");
  assert.ok(contents.indexOf("first.png") < contents.indexOf("second.png"));
  assert.ok(contents.indexOf("second.png") < contents.indexOf("third.png"));
});

test("reports each scenario once with essential context and no redundant metadata", async () => {
  const handler = createReportHandler({
    catalog: {
      list: async () => [
        {
          file: "sales/orders.feature",
          line: 3,
          id: "ONE",
          title: "Place order",
          steps: ["Given a customer"],
          flow: "Ordering",
          type: "positive",
          tags: ["@smoke"],
        },
        { file: "sales/orders.feature", line: 8, id: "", title: "Unidentified scenario", steps: ["Then check"] },
      ],
    },
    resultsStore: {
      list: async () => [{ scenarioId: "ONE", status: "failed", executedAt: "2026-01-01T00:00:00Z", durationMs: 42 }],
    },
    bugsStore: { list: async () => ["ONE"] },
    ticketsStore: { list: async () => [] },
    storageFactory: () => null,
  });
  let data;
  await handler(
    { query: { environment: "stt1", scope: "sales/orders" } },
    {
      setHeader() {},
      send(pdf) {
        data = pdf;
      },
    },
    (error) => {
      throw error;
    },
  );
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: true }).promise;
  const pages = await Promise.all(
    Array.from({ length: document.numPages }, async (_, index) =>
      (await (await document.getPage(index + 1)).getTextContent()).items.map((item) => item.str).join(" "),
    ),
  );
  assert.match(pages[0], /Scenarios/);
  assert.match(pages[0], /ONE.*Place order.*FAILED/);
  assert.match(pages[0], /ID unavailable.*Unidentified scenario.*UNMATCHED/);
  const content = pages.join(" ");
  assert.equal((content.match(/Place order/g) || []).length, 2);
  assert.equal((content.match(/Unidentified scenario/g) || []).length, 2);
  assert.match(content, /sales\/orders\.feature/);
  assert.match(content, /Given a customer/);
  assert.match(content, /Known bug/);
  assert.match(content, /UNMATCHED/);
  assert.match(content, /Evidence unavailable/);
  assert.doesNotMatch(
    content,
    /Tags:|Flow:|Type:|42 ms|Result dates:|No recorded run date|No result evidence available/,
  );
});

test("starts each scenario on a separate page and tolerates invalid run dates", async () => {
  const scenarios = ["First", "Second", "Third"].map((title, index) => ({
    file: "sales/orders.feature",
    line: index + 1,
    id: `CASE${index}`,
    title,
    steps: ["Given a customer"],
  }));
  const handler = createReportHandler({
    catalog: { list: async () => scenarios },
    resultsStore: { list: async () => [{ scenarioId: "CASE0", status: "passed", executedAt: "invalid" }] },
    bugsStore: { list: async () => [] },
    ticketsStore: { list: async () => [] },
    storageFactory: () => null,
  });
  let pdf;
  await handler(
    { query: { environment: "stt1", scope: "sales/orders" } },
    {
      setHeader() {},
      send(data) {
        pdf = data;
      },
    },
    (error) => {
      throw error;
    },
  );
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  const contents = await Promise.all(
    Array.from({ length: document.numPages }, async (_, i) =>
      (await (await document.getPage(i + 1)).getTextContent()).items.map((item) => item.str).join(" "),
    ),
  );
  assert.match(contents.join(" "), /Third/);
  for (const [index, scenario] of scenarios.entries()) {
    const page = contents.find((content) => content.includes("SCENARIO DETAILS") && content.includes(scenario.title));
    assert.match(page, new RegExp(`CASE${index}`));
    assert.equal(scenarios.filter((item) => page.includes(item.title)).length, 1);
  }
});

test("serves an actual downloadable PDF over HTTP", async () => {
  const app = express();
  app.get(
    "/api/reports/export",
    createReportHandler({
      catalog: {
        list: async () => [
          { file: "sales/orders.feature", line: 1, id: "ONE", title: "Place order", steps: ["Given a customer"] },
        ],
      },
      resultsStore: { list: async () => [] },
      bugsStore: { list: async () => [] },
      ticketsStore: { list: async () => [] },
      storageFactory: () => null,
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/reports/export?scope=sales%2Forders&environment=stt1`,
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^application\/pdf/);
    assert.match(response.headers.get("content-disposition"), /^attachment;.*\.pdf/);
    const data = new Uint8Array(await response.arrayBuffer());
    assert.equal(Buffer.from(data.subarray(0, 5)).toString(), "%PDF-");
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
    const text = (await (await pdf.getPage(2)).getTextContent()).items.map((item) => item.str).join(" ");
    assert.match(text, /Place order/);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});

test("rejects invalid report requests and empty scopes with useful HTTP status", async () => {
  const handler = createReportHandler({
    catalog: { list: async () => [] },
    resultsStore: { list: async () => [] },
    bugsStore: { list: async () => [] },
    ticketsStore: { list: async () => [] },
  });
  for (const [query, expected] of [
    [{ environment: "invalid", scope: "sales" }, 400],
    [{ environment: "stt1", scope: "../sales" }, 400],
    [{ environment: "stt1", scope: "sales" }, 404],
  ]) {
    let status;
    let body;
    await handler(
      { query },
      {
        status(value) {
          status = value;
          return this;
        },
        json(value) {
          body = value;
        },
      },
      (error) => {
        throw error;
      },
    );
    assert.equal(status, expected);
    assert.ok(body.error);
  }
});

test("exports a readable PDF including matching evidence", async () => {
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  const scenario = {
    key: "sales/orders.feature:3",
    file: "sales/orders.feature",
    line: 3,
    id: "ONE",
    title: "Place order",
    steps: ["Given a customer"],
    background: [],
    tags: [],
    flow: "Ordering",
  };
  const prefix = "stt1/sales/orders/ONE/";
  const handler = createReportHandler({
    catalog: { list: async () => [scenario] },
    resultsStore: {
      list: async () => [
        {
          scenarioId: "ONE",
          runId: "run-1",
          status: "passed",
          executedAt: new Date(),
          durationMs: 42,
          uploadStatus: "uploaded",
          evidenceUrl: `r2://bucket/${prefix}`,
          examples: [],
        },
      ],
    },
    bugsStore: { list: async () => [] },
    ticketsStore: { list: async () => [] },
    storageFactory: () => ({
      bucket: "bucket",
      list: async () => [{ Key: `${prefix}image.png` }],
      get: async () => ({ body: image, metadata: { "run-id": "run-1", "scenario-id": "ONE", environment: "stt1" } }),
      close() {},
    }),
  });
  let pdf;
  const response = {
    setHeader() {},
    send(data) {
      pdf = data;
    },
    status() {
      throw new Error("unexpected status");
    },
  };
  await handler({ query: { environment: "stt1", scope: "sales/orders" } }, response, (error) => {
    throw error;
  });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  const page = await document.getPage(2);
  const content = await page.getTextContent();
  assert.match(content.items.map((item) => item.str).join(" "), /Place order/);
  assert.ok(document.numPages >= 2);
});

test("includes run-matched images even when example mappings are incomplete and reports corrupt images", async () => {
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: "blue" } })
    .png()
    .toBuffer();
  const prefix = "stt1/sales/orders/ONE/";
  const handler = createReportHandler({
    catalog: {
      list: async () => [
        { file: "sales/orders.feature", line: 1, id: "ONE", title: "Order", steps: ["Given a customer", "Then check"] },
      ],
    },
    resultsStore: {
      list: async () => [
        {
          scenarioId: "ONE",
          runId: "run-1",
          status: "passed",
          executedAt: new Date(),
          durationMs: 1,
          uploadStatus: "uploaded",
          evidenceUrl: `r2://bucket/${prefix}`,
          examples: [
            {
              title: "First",
              evidenceNames: ["first.png"],
              steps: [{ title: "Given a customer", evidenceName: "first.png" }],
            },
            { title: "Second", evidenceNames: [] },
          ],
        },
      ],
    },
    bugsStore: { list: async () => [] },
    ticketsStore: { list: async () => [] },
    storageFactory: () => ({
      bucket: "bucket",
      list: async () => ["first.png", "second.png", "broken.png"].map((name) => ({ Key: prefix + name })),
      get: async (key) => ({
        body: key.endsWith("broken.png") ? Buffer.from("broken") : image,
        metadata: { "run-id": "run-1", "scenario-id": "ONE", environment: "stt1" },
      }),
      close() {},
    }),
  });
  let pdf;
  await handler(
    { query: { environment: "stt1", scope: "sales/orders" } },
    {
      setHeader() {},
      send(data) {
        pdf = data;
      },
    },
    (error) => {
      throw error;
    },
  );
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  const pages = await Promise.all(
    Array.from({ length: document.numPages }, async (_, index) =>
      (await (await document.getPage(index + 1)).getTextContent()).items.map((item) => item.str).join(" "),
    ),
  );
  const content = pages.join(" ");
  assert.ok(content.indexOf("Given a customer") < content.indexOf("first.png"));
  assert.ok(content.indexOf("first.png") < content.indexOf("Then check"));
  assert.match(content, /Other evidence/);
  assert.match(content, /second\.png/);
  assert.match(content, /1 image\(s\) could not be rendered/);
});

test("interleaves local step screenshots with recorded outline steps on the same page", async () => {
  const image = await sharp({ create: { width: 400, height: 160, channels: 3, background: "blue" } })
    .png()
    .toBuffer();
  const handler = createReportHandler({
    catalog: {
      list: async () => [
        { file: "sales/orders.feature", id: "ONE", title: "Order", steps: ["Given customer <name>", "Then confirm"] },
      ],
    },
    resultsStore: {
      list: async () => [
        {
          scenarioId: "ONE",
          runId: "run-1",
          status: "passed",
          examples: [
            {
              id: "example-1",
              title: "Alice",
              steps: [
                { id: 11, title: "Given customer Alice" },
                { id: 12, title: "Then confirm" },
              ],
            },
          ],
        },
      ],
    },
    bugsStore: { list: async () => [] },
    ticketsStore: { list: async () => [] },
    storageFactory: () => null,
    localImages: () => [
      { data: image, name: "shot-1", exampleId: "example-1", stepId: 11 },
      { data: image, name: "shot-2", exampleId: "example-1", stepId: 12 },
    ],
  });
  let pdf;
  await handler(
    { query: { environment: "stt1", scope: "sales/orders" } },
    {
      setHeader() {},
      send(data) {
        pdf = data;
      },
    },
    (error) => {
      throw error;
    },
  );
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  const pages = await Promise.all(
    Array.from({ length: document.numPages }, async (_, index) =>
      (await (await document.getPage(index + 1)).getTextContent()).items.map((item) => item.str).join(" "),
    ),
  );
  const content = pages.join(" ");
  assert.ok(content.indexOf("Given customer Alice") < content.indexOf("shot-1"));
  assert.ok(content.indexOf("shot-1") < content.indexOf("Then confirm"));
  assert.ok(content.indexOf("Then confirm") < content.indexOf("shot-2"));
  assert.ok(pages.some((page) => page.includes("Given customer Alice") && page.includes("shot-1")));
  assert.ok(pages.some((page) => page.includes("Then confirm") && page.includes("shot-2")));
  assert.doesNotMatch(content, /Other evidence|Other catalog steps/);
});
