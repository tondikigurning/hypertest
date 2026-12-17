import assert from "node:assert/strict";
import { test } from "node:test";
import { readVariables, setVariablesPrincipal, writeVariables } from "../runs/run-variables";
import { readAgentVariables } from "./agent-variables";

test("all variables survive refreshes and remain available after use", () => {
  const originals = { localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage };
  const local = new Map<string, string>([
    ["automation-run-variables:v1:alice", JSON.stringify({ E2E_USERNAME: "old-user", E2E_CASE_CUSTOMER_ID: "old-id" })],
  ]);
  const session = new Map<string, string>([["automation-run-variables", "old secret"]]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => local.set(key, value),
      removeItem: (key: string) => local.delete(key),
    },
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => session.set(key, value),
      removeItem: (key: string) => session.delete(key),
    },
  });
  try {
    setVariablesPrincipal("alice");
    assert.deepEqual(readVariables(), { E2E_USERNAME: "old-user", E2E_CASE_CUSTOMER_ID: "old-id" });
    assert.equal(local.has("automation-run-variables:v1:alice"), false);

    writeVariables({ E2E_USERNAME: "user", E2E_PASSWORD: "password", E2E_CASE_CUSTOMER_ID: "123", E2E_ENTITY: "Entity A", E2E_MSP: "MSP A" });
    assert.deepEqual(readAgentVariables(), { E2E_USERNAME: "user", E2E_PASSWORD: "password", E2E_ENTITY: "Entity A", E2E_MSP: "MSP A" });
    const persisted = JSON.parse(session.get("automation-run-variables:v2:alice") || "{}");
    assert.deepEqual(persisted, {
      E2E_USERNAME: "user",
      E2E_PASSWORD: "password",
      E2E_CASE_CUSTOMER_ID: "123",
      E2E_ENTITY: "Entity A",
      E2E_MSP: "MSP A",
    });
    assert.equal(session.has("automation-run-variables"), false);

    setVariablesPrincipal("bob");
    assert.deepEqual(readVariables(), {});
    setVariablesPrincipal("alice");
    assert.deepEqual(readVariables(), persisted);

    assert.deepEqual(readVariables(), persisted);
    assert.equal(session.get("automation-run-variables:v2:alice"), JSON.stringify(persisted));
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: originals.localStorage });
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: originals.sessionStorage });
  }
});
