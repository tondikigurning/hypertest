import assert from "node:assert/strict";
import test from "node:test";
import { gmailTotp } from "./gmail-totp.mjs";

test("generates six-digit RFC 6238 codes and accepts formatted Base32", () => {
  const secret = "GEZDGNBV GY3TQOJQ GEZDGNBV GY3TQOJQ";
  assert.equal(gmailTotp(secret, 59_000), "287082");
  assert.equal(gmailTotp(secret, 1_111_111_109_000), "081804");
  assert.throws(() => gmailTotp("bad!"), /Invalid authenticator secret/);
});
