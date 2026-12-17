import assert from "node:assert/strict";
import test from "node:test";
import { organizeEvidence } from "./evidence-files";

test("orders screenshots and missing steps within their own examples", () => {
  const examples = [
    { id: "one", title: "First", steps: [
      { id: 1, title: "start", status: "passed", evidenceName: "first.png" },
      { id: 2, title: "failed", status: "failed" },
    ] },
    { id: "two", title: "Second", steps: [
      { id: 3, title: "start", status: "passed", evidenceName: "second.png" },
    ] },
  ];
  const files = [
    { id: "b", name: "second.png", mimeType: "image/png" },
    { id: "v", name: "video.webm", mimeType: "video/webm" },
    { id: "a", name: "first.png", mimeType: "image/png" },
  ];
  const result = organizeEvidence(files, examples);
  assert.deepEqual(result.map((item) => item.name), ["Step 1: start", "Step 2: failed", "Step 1: start", "video.webm"]);
  assert.deepEqual(result.map((item) => item.exampleTitle), ["First", "First", "Second", undefined]);
  assert.equal(result[1].unavailable, true);
  assert.equal(result[1].failed, true);
});

test("uses example identity when local attachment names repeat", () => {
  const files = [
    { id: "a", name: "bdd-step-1", mimeType: "image/png", exampleId: "a" },
    { id: "b", name: "bdd-step-1", mimeType: "image/png", exampleId: "b" },
  ];
  const examples = ["a", "b"].map((id) => ({ id, title: id, steps: [
    { id: 1, title: id, status: "passed", evidenceName: "bdd-step-1" },
  ] }));
  assert.deepEqual(organizeEvidence(files, examples).map((item) => item.id), ["a", "b"]);
});
