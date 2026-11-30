export function githubLoginAllowed(login, configured = process.env.GITHUB_ALLOWED_LOGINS) {
  if (configured === undefined || configured.trim() === "") return true;
  if (typeof login !== "string" || !login) return false;
  const normalized = login.toLowerCase();
  return configured.split(",").some((entry) => entry.trim().toLowerCase() === normalized);
}
