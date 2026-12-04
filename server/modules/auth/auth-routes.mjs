import { timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { githubLoginAllowed } from "./github-allowlist.mjs";
import { createGithubOAuth } from "./github-oauth.mjs";
import { changeViewerPassword, loginViewer, saveGithubIdentity } from "./identity-store.mjs";
import { requireLocalSameOrigin } from "./request-guard.mjs";
import { createWorkspaceSession, findWorkspaceSession, revokeWorkspaceSession } from "./session-store.mjs";

const sessionCookie = "automation_session";
const oauthCookie = "automation_oauth";
const attempts = new Map();
function cookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || "")
      .split(";")
      .map((entry) => entry.trim().split("=", 2))
      .filter(([key, value]) => key && value),
  );
}
function cookieOptions(req, maxAge) {
  return { httpOnly: true, secure: req.secure, sameSite: "lax", path: "/", maxAge };
}
function validState(actual, expected) {
  if (
    typeof actual !== "string" ||
    typeof expected !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(actual) ||
    !/^[A-Za-z0-9_-]{43}$/.test(expected)
  )
    return false;
  return timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}
function databaseErrorMetadata(error) {
  const metadata = [];
  let current = error;
  for (let depth = 0; depth < 3 && current && typeof current === "object"; depth += 1) {
    const fields = { depth };
    for (const key of ["code", "constraint", "column", "detail"]) {
      const value = current[key];
      if (typeof value === "string" && value) {
        fields[key] =
          key === "detail"
            ? value.replace(/\b(?:gh[oprsu]_[A-Za-z0-9_]+|v1\.[A-Za-z0-9_.-]+)\b/g, "[REDACTED]")
            : value;
      }
    }
    if (typeof current.name === "string") fields.category = current.name;
    if (Object.keys(fields).length > 1) metadata.push(fields);
    current = current.cause;
  }
  return metadata.length ? metadata : undefined;
}
function safeIdentityFailure(error) {
  const messages = new Set([
    "Invalid GitHub identity.",
    "Account unavailable.",
    "Configure AGENT_ENCRYPTION_KEY before saving provider API keys.",
    "AGENT_ENCRYPTION_KEY must be a base64-encoded 32-byte key.",
    "Enter a provider API key.",
  ]);
  let current = error;
  for (let depth = 0; depth < 3 && current && typeof current === "object"; depth += 1) {
    if (typeof current.message === "string" && messages.has(current.message)) return current.message;
    current = current.cause;
  }
  return undefined;
}
function throttle(key) {
  const now = Date.now();
  for (const [address, record] of attempts) if (record.until <= now) attempts.delete(address);
  const record = attempts.get(key) || { count: 0, until: now + 15 * 60 * 1000 };
  record.count += 1;
  attempts.set(key, record);
  return record.count <= 10;
}
export function createAuthRouter({
  oauthFactory = () =>
    createGithubOAuth({
      clientId: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
      callbackUrl: process.env.GITHUB_CALLBACK_URL,
    }),
} = {}) {
  const router = Router();
  router.use(requireLocalSameOrigin);
  router.use(express.json({ limit: "16kb" }));
  async function establish(req, res, user) {
    await revokeWorkspaceSession(cookies(req)[sessionCookie]);
    const session = await createWorkspaceSession(user.id);
    res.cookie(sessionCookie, session.token, cookieOptions(req, session.expiresAt.getTime() - Date.now()));
  }
  router.get("/session", async (req, res, next) => {
    try {
      const session = await findWorkspaceSession(cookies(req)[sessionCookie]);
      if (!session) return res.json({ user: null });
      const { githubId: _githubId, ...user } = session;
      res.json({ user });
    } catch (error) {
      next(error);
    }
  });
  router.post("/login", async (req, res, next) => {
    try {
      if (!throttle(req.ip)) return res.status(429).json({ error: "Too many attempts. Try again later." });
      const result = await loginViewer(req.body?.username, req.body?.password);
      if (!result) return res.status(401).json({ error: "Invalid username or password." });
      attempts.delete(req.ip);
      await revokeWorkspaceSession(cookies(req)[sessionCookie]);
      res.cookie(
        sessionCookie,
        result.session.token,
        cookieOptions(req, result.session.expiresAt.getTime() - Date.now()),
      );
      return res.json({ user: result.user });
    } catch (error) {
      return next(error);
    }
  });
  router.post("/logout", async (req, res, next) => {
    try {
      await revokeWorkspaceSession(cookies(req)[sessionCookie]);
      res.clearCookie(sessionCookie, cookieOptions(req));
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });
  router.post("/password", async (req, res, next) => {
    try {
      const user = await findWorkspaceSession(cookies(req)[sessionCookie]);
      if (!user) return res.status(401).json({ error: "Sign in required." });
      if (user.role !== "viewer") return res.status(403).json({ error: "Not permitted." });
      if (
        typeof req.body?.newPassword !== "string" ||
        req.body.newPassword.length < 12 ||
        Buffer.byteLength(req.body.newPassword, "utf8") > 1024
      )
        return res.status(400).json({ error: "Use a password of at least 12 characters and at most 1024 bytes." });
      if (!(await changeViewerPassword(user.id, req.body?.currentPassword, req.body?.newPassword)))
        return res.status(400).json({ error: "Current password is incorrect." });
      res.clearCookie(sessionCookie, cookieOptions(req));
      return res.json({ signedOut: true });
    } catch (error) {
      return next(error);
    }
  });
  router.get("/github", (req, res) => {
    try {
      const start = oauthFactory().start();
      res.cookie(oauthCookie, `${start.state}.${start.verifier}`, cookieOptions(req, 10 * 60 * 1000));
      return res.redirect(start.url);
    } catch {
      return res.status(503).json({ error: "GitHub sign-in is unavailable. Check the server configuration." });
    }
  });
  router.get("/github/callback", async (req, res) => {
    const [state, verifier, ...extra] = (cookies(req)[oauthCookie] || "").split(".");
    res.clearCookie(oauthCookie, cookieOptions(req));
    const stateMatches = validState(req.query.state, state);
    const verifierMatches = typeof verifier === "string" && /^[A-Za-z0-9_-]{43}$/.test(verifier);
    if (extra.length || !stateMatches || !verifierMatches || typeof req.query.code !== "string" || req.query.error) {
      const reason = req.query.error
        ? "provider_rejected"
        : extra.length
          ? "malformed_oauth_cookie"
          : !stateMatches
            ? "state_mismatch"
            : !verifierMatches
              ? "pkce_mismatch"
              : "missing_authorization_code";
      // biome-ignore lint/suspicious/noConsole: OAuth callback failures must be visible in server logs.
      console.error("[auth.github.callback]", { stage: "state_pkce_validation", reason });
      return res.redirect("/auth/login?error=github");
    }
    let stage = "token_exchange";
    try {
      const identity = await oauthFactory().exchange(req.query.code, verifier);
      if (!githubLoginAllowed(identity.displayName))
        return res.status(403).send("Access denied: this GitHub account is not authorized.");
      stage = "identity_save";
      const user = await saveGithubIdentity(identity);
      stage = "session_create";
      await establish(req, res, user);
      return res.redirect("/?auth=github");
    } catch (error) {
      const category =
        error && typeof error === "object" && typeof error.code === "string"
          ? error.code
          : error instanceof Error
            ? error.name
            : "unknown";
      const reason = stage === "identity_save" ? safeIdentityFailure(error) : undefined;
      // biome-ignore lint/suspicious/noConsole: OAuth callback failures must be visible in server logs.
      console.error("[auth.github.callback]", {
        stage: error?.stage || stage,
        category,
        ...(Number.isInteger(error?.status) ? { status: error.status } : {}),
        ...(stage === "identity_save" || stage === "session_create"
          ? { database: databaseErrorMetadata(error) || [] }
          : {}),
        ...(reason ? { reason } : {}),
      });
      return res.redirect("/auth/login?error=github");
    }
  });
  return router;
}
export async function workspacePrincipal(req) {
  return findWorkspaceSession(cookies(req)[sessionCookie]);
}
