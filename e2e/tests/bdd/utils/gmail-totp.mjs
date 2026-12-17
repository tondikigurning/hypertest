import { createHmac } from "node:crypto";

// RFC 6238 defaults, as used by authenticator apps for Google accounts.
export function gmailTotp(secret, now = Date.now()) {
  const encoded = secret.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();
  if (!encoded || !/^[A-Z2-7]+$/.test(encoded)) throw new Error("Invalid authenticator secret.");
  let bits = "";
  for (const character of encoded) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(character).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) || []).map((byte) => Number.parseInt(byte, 2)));
  if (!key.length) throw new Error("Invalid authenticator secret.");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
