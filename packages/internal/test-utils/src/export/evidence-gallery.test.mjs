import assert from "node:assert/strict";
import test from "node:test";
import { renderEvidenceGalleryHtml } from "./evidence-gallery.mjs";

test("renderEvidenceGalleryHtml escapes HTML and renders steps, failed state, and video", () => {
  const html = renderEvidenceGalleryHtml({
    scenarioId: "TEN_CSK_CRT_E2E_001",
    title: "Create <script>alert(1)</script> SKY case",
    environment: "stt1",
    status: "failed",
    executedAt: "2026-12-18T08:00:00.000Z",
    durationMs: 12400,
    runId: "run-123",
    featureFile: "case-management-sky/cases.feature",
    examples: [
      {
        id: "ex-1",
        title: "Example 1",
        steps: [
          { id: 1, title: "Given Cases list is open", status: "passed", evidenceName: "run-123-attachment-001.png" },
          {
            id: 2,
            title: "When user submits <form>",
            status: "failed",
            error: "AssertionError: expected <ok>",
            evidenceName: "run-123-attachment-002.png",
          },
        ],
      },
    ],
    attachmentNames: [
      "index.html",
      "run-123-attachment-001.png",
      "run-123-attachment-002.png",
      "run-123-attachment-003.webm",
      "run-123-attachment-004.png",
    ],
  });

  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.equal(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), true);
  assert.equal(html.includes("status-failed"), true);
  assert.equal(html.includes("step-card-failed"), true);
  assert.equal(html.includes('src="./run-123-attachment-003.webm"'), true);
  assert.equal(html.includes('src="./run-123-attachment-001.png"'), true);
  assert.equal(html.includes("Additional Screenshots"), true);
  assert.equal(html.includes("./index.html"), false);
});

test("renderEvidenceGalleryHtml handles empty attachments cleanly", () => {
  const html = renderEvidenceGalleryHtml({
    scenarioId: "TEN_CSK_LST_E2E_001",
    environment: "pp",
    status: "passed",
  });
  assert.equal(html.includes("status-passed"), true);
  assert.equal(html.includes("No media attachments were uploaded for this run."), true);
});
