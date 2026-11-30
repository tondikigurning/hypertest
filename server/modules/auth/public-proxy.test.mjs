import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import test from "node:test";
import { createApp } from "../../app.mjs";

test("trusted HTTPS proxy produces secure OAuth cookies and rejects cross-origin writes", async () => {
  const names = ["ALLOW_PUBLIC_ACCESS", "GITHUB_CALLBACK_URL", "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  Object.assign(process.env, {
    ALLOW_PUBLIC_ACCESS: "true",
    GITHUB_CALLBACK_URL: "https://demo.trycloudflare.com/api/auth/github/callback",
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
  });
  const app = createApp();
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}`;
  const headers = { host: "demo.trycloudflare.com", "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.1" };
  const send = (path, options = {}) =>
    new Promise((resolve, reject) => {
      const req = request(`${url}${path}`, { ...options, headers: { ...headers, ...options.headers } }, (res) => {
        res.resume();
        res.on("end", () => resolve(res));
      });
      req.on("error", reject);
      req.end();
    });
  try {
    const start = await send("/api/auth/github");
    assert.equal(start.statusCode, 302);
    assert.match(start.headers["set-cookie"][0], /; Secure/i);
    assert.match(start.headers["set-cookie"][0], /; SameSite=Lax/i);
    const rejected = await send("/api/auth/logout", {
      method: "POST",
      headers: { ...headers, origin: "https://evil.example" },
    });
    assert.equal(rejected.statusCode, 403);
    const missing = await send("/api/auth/logout", { method: "POST" });
    assert.equal(missing.statusCode, 403);
  } finally {
    server.close();
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
