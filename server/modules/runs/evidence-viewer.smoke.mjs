import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "../../..");
const require = createRequire(join(root, "e2e/package.json"));
const { chromium } = require("playwright");
const image = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  "base64",
);

test("evidence viewer selects the failed step and supports example navigation", { timeout: 60000 }, async (t) => {
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    const file = path.startsWith("/assets/") ? join(root, "dist", path) : join(root, "dist/index.html");
    try {
      const body = await readFile(file);
      response.setHeader(
        "Content-Type",
        path.endsWith(".js")
          ? "text/javascript"
          : path.endsWith(".css")
            ? "text/css"
            : path.endsWith(".svg")
              ? "image/svg+xml"
              : "text/html",
      );
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolvePromise) => server.listen(0, "127.0.0.1", resolvePromise));
  t.after(() => new Promise((resolvePromise) => server.close(resolvePromise)));
  const address = server.address();
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const examples = [
    {
      id: "first",
      title: "Example pass",
      status: "passed",
      durationMs: 10,
      evidenceNames: ["a.png"],
      steps: [{ id: 1, title: "Given a page", status: "passed", evidenceName: "a.png" }],
    },
    {
      id: "second",
      title: "Example fail",
      status: "failed",
      durationMs: 10,
      evidenceNames: ["b.png"],
      steps: [
        { id: 2, title: "Given another page", status: "passed" },
        { id: 3, title: "When the check fails", status: "failed", evidenceName: "b.png" },
      ],
    },
  ];
  const scenario = {
    key: "demo/menu.feature:1",
    line: 1,
    id: "TEN_UI_E2E_001",
    hasId: true,
    title: "Evidence scenario",
    feature: "Menu",
    module: "demo",
    file: "demo/menu.feature",
    tags: [],
    catalogTags: [],
    steps: ["Given a page"],
    background: [],
    outline: true,
    flow: "Flow",
    type: "positive",
    method: "e2e",
    expect: "",
    status: "failed",
    lastRun: "2026-01-01",
    duration: "10ms",
    evidenceLabel: "View evidence",
    evidenceUrl: "r2://fixture/",
    examples,
    availability: "unknown",
    availabilityReasons: [],
  };
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await t.test(`${viewport.width}px`, async () => {
      const context = await browser.newContext({ viewport });
      try {
        const page = await context.newPage();
        let mode = "remote";
        await page.route("**/api/**", async (route) => {
          const url = new URL(route.request().url());
          if (url.pathname === "/api/image" || url.pathname === "/api/local/evidence")
            return route.fulfill({ status: 200, contentType: "image/png", body: image });
          let body = [];
          if (url.pathname === "/api/auth/session")
            body = { user: { id: "viewer", role: "viewer", displayName: "Viewer", mustChangePassword: false } };
          else if (url.pathname === "/api/local/config")
            body = {
              defaultEnvironment: "stt1",
              environments: [{ id: "stt1", label: "STT1", target: "https://example.invalid" }],
              variables: [],
            };
          else if (url.pathname === "/api/local/run")
            body =
              mode === "local" || mode === "stale"
                ? {
                    id: "run",
                    target: "https://example.invalid",
                    scenarioIds: [scenario.id],
                    done: true,
                    evidenceUpload: { status: "failed", scenarioIds: [] },
                    tests: examples.map((example) => ({
                      testId: example.id,
                      scenarioId: scenario.id,
                      title: example.title,
                      status: example.status,
                      steps: example.steps,
                      bddStepIds: example.steps.map((step) => step.id),
                      attachments:
                        example.id === "second"
                          ? [{ index: 0, name: "bdd-step-2", contentType: "image/png", stepId: 3 }]
                          : [],
                    })),
                  }
                : null;
          else if (url.pathname === "/api/scenarios") body = [scenario];
          else if (url.pathname === "/api/evidence")
            body =
              mode === "storage-failed"
                ? { examples, files: [], error: "Storage unavailable" }
                : {
                    runId: mode === "local" ? "run" : "new-run",
                    examples,
                    files: [
                      { id: "b", name: "b.png", mimeType: "image/png", exampleId: "second", url: "/api/image" },
                      { id: "a", name: "a.png", mimeType: "image/png", exampleId: "first", url: "/api/image" },
                    ],
                  };
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
        });
        page.setDefaultTimeout(10000);
        await page.goto(`http://127.0.0.1:${address.port}/demo/menu`, { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /Evidence scenario/ }).click();
        await page.getByRole("button", { name: /View evidence/ }).click();
        const dialog = page.getByRole("dialog");
        await dialog.locator(".evidence-stage-header").getByText("FAILED STEP", { exact: false }).waitFor();
        assert.equal(await dialog.locator("button[aria-pressed=true]").count(), 1);
        assert.match(await dialog.locator("button[aria-pressed=true]").innerText(), /When the check fails/);
        assert.equal(await dialog.locator(".evidence-stage-failed").count(), 1);
        assert.equal(
          await dialog
            .locator(".evidence-stage-header")
            .evaluate((element) => getComputedStyle(element).backgroundColor),
          "rgb(255, 240, 239)",
        );
        assert.deepEqual(await dialog.locator(".evidence-example-heading").allTextContents(), [
          "Example pass",
          "Example fail",
        ]);
        const previous = dialog.getByRole("button", { name: /previous/i });
        await previous.focus();
        await page.keyboard.press("Enter");
        assert.match(await dialog.locator("button[aria-pressed=true]").innerText(), /Given another page/);
        await dialog.getByText("Screenshot unavailable").first().waitFor();
        await page.keyboard.press("Escape");
        assert.equal(await dialog.count(), 0);
        for (const nextMode of ["storage-failed", "local", "stale"]) {
          mode = nextMode;
          await page.getByRole("button", { name: /View evidence/ }).click();
          await dialog.locator(".evidence-stage-header").getByText("FAILED STEP", { exact: false }).waitFor();
          assert.match(await dialog.locator("button[aria-pressed=true]").innerText(), /When the check fails/);
          if (mode === "storage-failed") await dialog.getByText("Screenshot unavailable").first().waitFor();
          if (mode === "local" || mode === "stale") {
            const image = dialog.locator(".evidence-media img");
            await image.waitFor({ state: "attached" });
            await page.waitForFunction(
              (expected) => document.querySelector(".evidence-media img")?.getAttribute("src")?.includes(expected),
              mode === "local" ? "/api/local/evidence" : "/api/image",
            );
            assert.match(await image.getAttribute("src"), mode === "local" ? /\/api\/local\/evidence/ : /\/api\/image/);
          }
          await page.keyboard.press("Escape");
        }
      } finally {
        await context.close();
      }
    });
  }
});
