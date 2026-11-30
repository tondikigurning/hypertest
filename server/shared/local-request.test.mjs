import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedRequest, isSameOrigin } from "./local-request.mjs";

test("public proxy access is opt-in and constrained to the configured HTTPS origin", () => {
  const previousAccess = process.env.ALLOW_PUBLIC_ACCESS;
  const previousCallback = process.env.GITHUB_CALLBACK_URL;
  const req = {
    headers: { host: "demo.trycloudflare.com", origin: "https://demo.trycloudflare.com" },
    protocol: "https",
    socket: { remoteAddress: "172.18.0.1" },
  };
  try {
    process.env.GITHUB_CALLBACK_URL = "https://demo.trycloudflare.com/api/auth/github/callback";
    delete process.env.ALLOW_PUBLIC_ACCESS;
    assert.equal(isAllowedRequest(req), false);
    process.env.ALLOW_PUBLIC_ACCESS = "true";
    assert.equal(isAllowedRequest(req), true);
    assert.equal(isSameOrigin(req), true);
    assert.equal(isSameOrigin({ ...req, headers: { ...req.headers, origin: "https://evil.example" } }), false);
    assert.equal(
      isSameOrigin({ ...req, headers: { host: req.headers.host, referer: "https://demo.trycloudflare.com/path" } }),
      true,
    );
    assert.equal(isSameOrigin({ ...req, headers: { host: req.headers.host } }), false);
    assert.equal(isAllowedRequest({ ...req, headers: { host: "evil.example" } }), false);
    assert.equal(isAllowedRequest({ ...req, protocol: "http" }), false);
    assert.equal(isAllowedRequest({ ...req, headers: { host: "localhost:3110" }, protocol: "http" }), true);
  } finally {
    if (previousAccess === undefined) delete process.env.ALLOW_PUBLIC_ACCESS;
    else process.env.ALLOW_PUBLIC_ACCESS = previousAccess;
    if (previousCallback === undefined) delete process.env.GITHUB_CALLBACK_URL;
    else process.env.GITHUB_CALLBACK_URL = previousCallback;
  }
});
