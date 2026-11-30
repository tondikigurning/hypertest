import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const expected = readFileSync("/opt/hypertest-image-commit", "utf8").trim();
const actual = execFileSync("git", ["rev-parse", "HEAD"], { cwd: "/app", encoding: "utf8" }).trim();
if (!/^[a-f0-9]{40,64}$/.test(expected) || actual !== expected) {
  throw new Error(
    "The persisted Git repository does not match this image. Reconcile it without discarding draft worktrees before restarting.",
  );
}
const remote = process.env.QREX_GIT_REMOTE;
if (remote) {
  if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(remote)) {
    throw new Error("QREX_GIT_REMOTE must be a GitHub HTTPS repository URL without credentials.");
  }
  let existing;
  try {
    existing = execFileSync("git", ["remote", "get-url", "origin"], { cwd: "/app", encoding: "utf8" }).trim();
  } catch {
    existing = undefined;
  }
  if (existing && existing !== remote) throw new Error("The persisted origin does not match QREX_GIT_REMOTE.");
  if (!existing) execFileSync("git", ["remote", "add", "origin", remote], { cwd: "/app" });
}
await import("./server.mjs");
