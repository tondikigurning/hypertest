let principalId = "";
let variableValues: Record<string, string> = {};
const memoryValuesByPrincipal = new Map<string, Record<string, string>>();

function withoutRetiredVariables(values: Record<string, string>) {
  const {
    E2E_WFM_TEST_PHONE: _retiredPhone,
    E2E_CASE_ROUTING_STEP: _retiredRoutingStep,
    E2E_CASE_ROUTING_TEAM: _retiredRoutingTeam,
    E2E_CASE_NOTIFICATION_EMAIL: _retiredNotificationEmail,
    E2E_SKY_CASE_NOTIFICATION_EMAIL: _retiredSkyNotificationEmail,
    ...remaining
  } = values;
  return remaining;
}

function storageKey() {
  return principalId ? `automation-run-variables:v2:${principalId}` : undefined;
}

function readStoredValues() {
  const key = storageKey();
  if (!key) return {};
  try {
    const current = sessionStorage.getItem(key);
    if (current) return JSON.parse(current);

    // Migrate values saved by older versions into tab-scoped storage.
    const legacySecretKey = `automation-run-variables:secrets:v1:${principalId}`;
    const oldSessionValues = JSON.parse(sessionStorage.getItem(legacySecretKey) || "{}");
    const oldLocalKey = `automation-run-variables:v1:${principalId}`;
    const oldLocalValues = JSON.parse(localStorage.getItem(oldLocalKey) || "{}");
    const migrated = { ...oldLocalValues, ...oldSessionValues };
    if (Object.keys(migrated).length) sessionStorage.setItem(key, JSON.stringify(migrated));
    localStorage.removeItem(oldLocalKey);
    sessionStorage.removeItem(legacySecretKey);
    sessionStorage.removeItem("automation-run-variables");
    return migrated;
  } catch {
    return {};
  }
}

export function setVariablesPrincipal(id: string) {
  principalId = id;
  variableValues = readStoredValues();
  if (!Object.keys(variableValues).length) variableValues = memoryValuesByPrincipal.get(id) || {};
}

export function readVariables(defaults: Record<string, string> = {}): Record<string, string> {
  return { ...defaults, ...variableValues };
}

export function writeVariables(values: Record<string, string>) {
  variableValues = values;
  memoryValuesByPrincipal.set(principalId, values);
  const key = storageKey();
  try {
    if (key) sessionStorage.setItem(key, JSON.stringify(values));
  } catch {
    /* Keep values in this tab when session storage is unavailable. */
  }
}

function isTestData(name: string) {
  return name.startsWith("E2E_CASE_") || name.startsWith("E2E_SKY_CASE_") || name === "E2E_WFM_TEST_PHONE";
}

const profiles = new Map<string, Record<string, string>>();

function profileKey(environment: string) {
  return `automation-run-profile:v1:${principalId}:${environment}`;
}

export function readRunVariables(environment: string, defaults: Record<string, string> = {}) {
  const shared = withoutRetiredVariables(
    Object.fromEntries(Object.entries(readVariables(defaults)).filter(([name]) => !isTestData(name))),
  );
  if (!principalId || !environment) return shared;
  const key = profileKey(environment);
  try {
    const stored = sessionStorage.getItem(key);
    if (stored) return withoutRetiredVariables({ ...shared, ...JSON.parse(stored) });
  } catch {
    // Fall back to this tab's memory.
  }
  return withoutRetiredVariables({ ...shared, ...profiles.get(key) });
}

export function writeRunVariables(environment: string, values: Record<string, string>) {
  if (!principalId || !environment) return;
  values = withoutRetiredVariables(values);
  const data = Object.fromEntries(Object.entries(values).filter(([name]) => isTestData(name)));
  const shared = Object.fromEntries(Object.entries(values).filter(([name]) => !isTestData(name)));
  // Keep legacy values available for explicit review and copying.
  const legacy = withoutRetiredVariables(
    Object.fromEntries(Object.entries(readVariables()).filter(([name]) => isTestData(name))),
  );
  writeVariables({ ...legacy, ...shared });
  const key = profileKey(environment);
  profiles.set(key, data);
  try {
    sessionStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Keep the profile in memory when storage is unavailable.
  }
}
