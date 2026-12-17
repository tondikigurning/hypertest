import assert from "node:assert/strict";
import { test } from "node:test";
import { jiraReferenceUrl } from "./jira-reference";

test("links only complete Jira issue keys", () => {
  assert.equal(jiraReferenceUrl("HST-3783"), "https://hyperscal-solutions.atlassian.net/browse/HST-3783");
  for (const id of ["TEN_COM_FSR_E2E_001", "HST-1/other", "HST-", "hst-12"]) {
    assert.equal(jiraReferenceUrl(id), undefined);
  }
});
