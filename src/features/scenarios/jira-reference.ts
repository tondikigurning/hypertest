export function jiraReferenceUrl(id: string): string | undefined {
  return /^[A-Z][A-Z0-9]+-\d+$/.test(id) ? `https://hyperscal-solutions.atlassian.net/browse/${id}` : undefined;
}
