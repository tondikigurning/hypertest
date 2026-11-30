export function isAllowedWebHost(host) {
  const port = process.env.WEB_PORT || "3110";
  const localWebHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  const configured = process.env.WEB_ALLOWED_HOSTS?.split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const allowedHosts = configured
    ? new Set([...localWebHosts, ...configured.map((value) => (value.includes(":") ? value : `${value}:${port}`))])
    : localWebHosts;
  return allowedHosts.has(host || "");
}

export function isLocalRequest(req) {
  return (
    isAllowedWebHost(req.headers.host) && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
  );
}

export function publicAccessEnabled() {
  return process.env.ALLOW_PUBLIC_ACCESS === "true";
}

export function isAllowedRequest(req) {
  if (isLocalRequest(req)) return true;
  if (!publicAccessEnabled()) return false;
  const origin = requestOrigin(req);
  if (!origin) return false;
  if (origin.protocol === "http:" && isAllowedWebHost(req.headers.host)) return true;
  try {
    const callback = new URL(process.env.GITHUB_CALLBACK_URL);
    return (
      callback.protocol === "https:" &&
      !callback.username &&
      !callback.password &&
      callback.pathname === "/api/auth/github/callback" &&
      !callback.search &&
      !callback.hash &&
      origin.origin === callback.origin
    );
  } catch {
    return false;
  }
}

function requestOrigin(req) {
  try {
    const origin = new URL(`${req.protocol || "http"}://${req.headers.host}`);
    if (origin.host !== req.headers.host || origin.username || origin.password || origin.pathname !== "/") return;
    return origin;
  } catch {
    return;
  }
}

export function isSameOrigin(req) {
  const expected = requestOrigin(req);
  if (!expected) return false;
  const supplied = req.headers.origin || req.headers.referer;
  if (!supplied) return false;
  try {
    const actual = new URL(supplied);
    if (req.headers.origin && actual.href !== `${actual.origin}/`) return false;
    return actual.origin === expected.origin;
  } catch {
    return false;
  }
}
