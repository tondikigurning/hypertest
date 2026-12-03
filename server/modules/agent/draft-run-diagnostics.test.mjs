import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeDraftTestError } from "./draft-run.mjs";

test("draft diagnostic keeps the failure while removing credentials and URL parameters", () => {
  const error = sanitizeDraftTestError(
    'Timeout finding button for user-123 pass-123; token="abc123" https://example.invalid/path?key=value',
    { E2E_USERNAME: "user-123", E2E_PASSWORD: "pass-123" },
  );
  assert.match(error, /Timeout finding button/);
  assert.doesNotMatch(error, /user-123|pass-123|abc123|key=value/);
  assert.match(error, /\[redacted\]/);
});
