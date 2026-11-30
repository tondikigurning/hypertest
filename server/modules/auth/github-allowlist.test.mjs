import assert from "node:assert/strict";
import test from "node:test";
import { githubLoginAllowed } from "./github-allowlist.mjs";

test("GitHub allowlist handles optional, case-insensitive, comma-separated logins", () => {
  assert.equal(githubLoginAllowed("anyone", ""), true);
  assert.equal(githubLoginAllowed("Test-User", " other, TEST-user "), true);
  assert.equal(githubLoginAllowed("different", " other, TEST-user "), false);
  assert.equal(githubLoginAllowed("", "other"), false);
  assert.equal(githubLoginAllowed("someone", ", ,"), false);
});
