import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { eq } from "drizzle-orm";
import express from "express";
import { closeDatabase, database } from "../../database.mjs";
import { workspaceGithubCredentials, workspaceSessions, workspaceUsers } from "../results/schema.mjs";
import { createAuthRouter } from "./auth-routes.mjs";
import { createGithubOAuth } from "./github-oauth.mjs";
import { getGithubCredential } from "./identity-store.mjs";
import { findWorkspaceSession } from "./session-store.mjs";

test("GitHub App callback stores a fallback-email identity, encrypted credential, and PostgreSQL session", async () => {
  const db = database();
  const previousKey = process.env.AGENT_ENCRYPTION_KEY;
  const previousPort = process.env.WEB_PORT;
  const githubId = String(BigInt(`0x${randomBytes(6).toString("hex")}`) + 1n);
  const login = `fixture-${randomUUID().replaceAll("-", "").slice(0, 20)}`;
  const expectedEmail = `${githubId}+${login}@users.noreply.github.com`;
  const accessToken = `ghu-fixture-${randomUUID()}`;
  const requests = [];
  process.env.AGENT_ENCRYPTION_KEY = randomBytes(32).toString("base64url");

  const app = express();
  app.use(
    "/api/auth",
    createAuthRouter({
      oauthFactory: () =>
        createGithubOAuth({
          clientId: "Ov23li-fixture",
          clientSecret: "fixture-client-secret",
          callbackUrl: "http://localhost:3110/api/auth/github/callback",
          request: async (url, options = {}) => {
            requests.push({ url, options });
            if (url.endsWith("/access_token"))
              return {
                ok: true,
                status: 200,
                json: async () => ({ access_token: accessToken, expires_in: 3600 }),
              };
            if (url === "https://api.github.com/user")
              return { ok: true, status: 200, json: async () => ({ id: Number(githubId), login, email: null }) };
            return { ok: false, status: 404, json: async () => ({ message: "Not Found" }) };
          },
        }),
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.WEB_PORT = String(server.address().port);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) =>
    fetch(`${origin}${path}`, { redirect: "manual", ...options, headers: { ...options.headers } });

  try {
    const start = await request("/api/auth/github");
    assert.equal(start.status, 302);
    const oauthCookie = start.headers.get("set-cookie").split(";")[0];
    const [, stateAndVerifier] = oauthCookie.split("=");
    const [state] = stateAndVerifier.split(".");
    const callback = await request(`/api/auth/github/callback?state=${state}&code=fixture-code`, {
      headers: { cookie: oauthCookie },
    });

    assert.equal(callback.headers.get("location"), "/?auth=github");
    const sessionCookie = callback.headers
      .getSetCookie()
      .find((value) => value.startsWith("automation_session="))
      .split(";")[0];
    const session = await findWorkspaceSession(sessionCookie.split("=")[1], db);
    assert.equal(session.role, "engineer");

    const [user] = await db
      .select({ id: workspaceUsers.id, email: workspaceUsers.email })
      .from(workspaceUsers)
      .where(eq(workspaceUsers.githubId, githubId));
    assert.equal(user.email, expectedEmail);
    const credential = await getGithubCredential(user.id, db);
    assert.equal(credential.accessToken, accessToken);
    assert.equal(requests.length, 3);
    assert.equal(requests[2].url, "https://api.github.com/user/emails");
    assert.equal(new URLSearchParams(requests[0].options.body).get("client_id"), "Ov23li-fixture");
    assert.equal(new URLSearchParams(requests[0].options.body).get("code_verifier").length, 43);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    const [user] = await db
      .select({ id: workspaceUsers.id })
      .from(workspaceUsers)
      .where(eq(workspaceUsers.githubId, githubId));
    if (user) {
      await db.delete(workspaceSessions).where(eq(workspaceSessions.userId, user.id));
      await db.delete(workspaceGithubCredentials).where(eq(workspaceGithubCredentials.userId, user.id));
      await db.delete(workspaceUsers).where(eq(workspaceUsers.id, user.id));
    }
    if (previousKey === undefined) delete process.env.AGENT_ENCRYPTION_KEY;
    else process.env.AGENT_ENCRYPTION_KEY = previousKey;
    if (previousPort === undefined) delete process.env.WEB_PORT;
    else process.env.WEB_PORT = previousPort;
    await closeDatabase();
  }
});
