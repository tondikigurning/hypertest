export function buildReportRows(catalog, results, scope) {
  const counts = new Map();
  for (const scenario of catalog) {
    if (scenario.id) counts.set(scenario.id, (counts.get(scenario.id) || 0) + 1);
  }
  const byId = new Map(results.map((result) => [result.scenarioId, result]));
  return catalog
    .filter((scenario) => scenario.file === `${scope}.feature` || scenario.file.startsWith(`${scope}/`))
    .map((scenario) => {
      const ambiguous = !scenario.id || counts.get(scenario.id) !== 1;
      const result = ambiguous ? undefined : byId.get(scenario.id);
      return { ...scenario, result, status: ambiguous ? "unmatched" : result?.status || "not run" };
    });
}
