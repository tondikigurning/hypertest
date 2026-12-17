import assert from "node:assert/strict";
import { test } from "node:test";
import { readRunVariables, writeRunVariables, setVariablesPrincipal, writeVariables } from "./run-variables";

test("case data is scoped to the selected environment and never inherited from legacy values", () => {
  setVariablesPrincipal("profile-test");
  writeVariables({
    E2E_USERNAME: "user",
    E2E_CASE_CUSTOMER_ID: "legacy",
    E2E_CASE_ROUTING_STEP: "Legacy step",
    E2E_CASE_ROUTING_TEAM: "Legacy team",
  });
  assert.equal(readRunVariables("stt1").E2E_CASE_CUSTOMER_ID, undefined);
  writeRunVariables("stt1", {
    E2E_USERNAME: "user",
    E2E_CASE_CUSTOMER_ID: "one",
    E2E_CASE_ROUTING_STEP: "Old step",
    E2E_CASE_ROUTING_TEAM: "Old team",
    E2E_CASE_NOTIFICATION_EMAIL: "old@example.invalid",
    E2E_SKY_CASE_NOTIFICATION_EMAIL: "old-sky@example.invalid",
  });
  writeRunVariables("stt2", { E2E_USERNAME: "user", E2E_CASE_CUSTOMER_ID: "two" });
  assert.equal(readRunVariables("stt1").E2E_CASE_CUSTOMER_ID, "one");
  assert.equal(readRunVariables("stt1").E2E_CASE_ROUTING_STEP, undefined);
  assert.equal(readRunVariables("stt1").E2E_CASE_ROUTING_TEAM, undefined);
  assert.equal(readRunVariables("stt1").E2E_CASE_NOTIFICATION_EMAIL, undefined);
  assert.equal(readRunVariables("stt1").E2E_SKY_CASE_NOTIFICATION_EMAIL, undefined);
  assert.equal(readRunVariables("stt2").E2E_CASE_CUSTOMER_ID, "two");
  assert.equal(readRunVariables("stt1").E2E_USERNAME, "user");
  setVariablesPrincipal("other-profile-test");
  assert.equal(readRunVariables("stt1").E2E_CASE_CUSTOMER_ID, undefined);
});
