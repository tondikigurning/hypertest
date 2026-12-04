import assert from "node:assert/strict";
import test from "node:test";
import { createGithubOAuth } from "./github-oauth.mjs";

test("GitHub OAuth binds PKCE and validates the provider identity", async () => {
  const requests = [];
  const oauth = createGithubOAuth({
    clientId: "client",
    clientSecret: "secret",
    callbackUrl: "http://localhost:3110/api/auth/github/callback",
    request: async (url, options) => {
      requests.push({ url, options });
      return {
        ok: true,
        status: 200,
        json: async () =>
          requests.length === 1
            ? { access_token: "token", expires_in: 3600 }
            : requests.length === 2
              ? { id: 123, login: "engineer" }
              : [{ email: "engineer@example.com", primary: true, verified: true }],
      };
    },
  });
  const start = oauth.start();
  assert.equal(new URL(start.url).searchParams.get("state"), start.state);
  assert.equal(new URL(start.url).searchParams.get("scope"), "offline_access repo");
  assert.equal(new URL(start.url).searchParams.get("code_challenge_method"), "S256");
  const identity = await oauth.exchange("code", start.verifier);
  assert.equal(identity.githubId, "123");
  assert.equal(identity.email, "engineer@example.com");
  assert.equal(new URLSearchParams(requests[0].options.body).get("code_verifier"), start.verifier);
  assert.equal(requests[1].options.headers.Authorization, "Bearer token");
  await assert.rejects(oauth.exchange("", start.verifier));
  assert.throws(() =>
    createGithubOAuth({
      clientId: "x",
      clientSecret: "x",
      callbackUrl: "https://example.com/api/auth/github/callback",
    }),
  );
});

test("GitHub App sign-in tolerates unavailable private email and uses a noreply address", async () => {
  const requests = [];
  const oauth = createGithubOAuth({
    clientId: "Ov23li-client",
    clientSecret: "secret",
    callbackUrl: "http://localhost:3110/api/auth/github/callback",
    request: async (url, options) => {
      requests.push({ url, options });
      if (url.endsWith("/access_token"))
        return { ok: true, status: 200, json: async () => ({ access_token: "token", expires_in: 3600 }) };
      if (url.endsWith("/user"))
        return { ok: true, status: 200, json: async () => ({ id: 123, login: "octocat", email: null }) };
      return { ok: false, status: 403, json: async () => ({ message: "Resource not accessible by integration" }) };
    },
  });

  const start = oauth.start();
  const identity = await oauth.exchange("code", start.verifier);

  assert.equal(identity.email, "123+octocat@users.noreply.github.com");
  assert.equal(requests.length, 3);
  assert.equal(requests[0].options.headers.Accept, "application/json");
  assert.equal(requests[0].options.headers["Content-Type"], "application/x-www-form-urlencoded");
  const tokenBody = new URLSearchParams(requests[0].options.body);
  assert.equal(tokenBody.get("client_id"), "Ov23li-client");
  assert.equal(tokenBody.get("client_secret"), "secret");
  assert.equal(tokenBody.get("redirect_uri"), "http://localhost:3110/api/auth/github/callback");
  assert.equal(tokenBody.get("code_verifier"), start.verifier);
  assert.equal(requests[2].url, "https://api.github.com/user/emails");
});

test("public OAuth callbacks require explicit access and HTTPS", () => {
  const previous = process.env.ALLOW_PUBLIC_ACCESS;
  const options = {
    clientId: "x",
    clientSecret: "x",
    callbackUrl: "https://demo.trycloudflare.com/api/auth/github/callback",
  };
  try {
    process.env.ALLOW_PUBLIC_ACCESS = "true";
    assert.doesNotThrow(() => createGithubOAuth(options));
    assert.throws(() =>
      createGithubOAuth({ ...options, callbackUrl: "http://demo.trycloudflare.com/api/auth/github/callback" }),
    );
    assert.throws(() =>
      createGithubOAuth({ ...options, callbackUrl: "https://user@demo.trycloudflare.com/api/auth/github/callback" }),
    );
  } finally {
    if (previous === undefined) delete process.env.ALLOW_PUBLIC_ACCESS;
    else process.env.ALLOW_PUBLIC_ACCESS = previous;
  }
});
