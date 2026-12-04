import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const git = promisify(execFile);

test("workspace startup uses the cached target when origin is unreachable", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qrex-local-target-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const moduleDir = join(root, "server/modules/agent");
  await mkdir(moduleDir, { recursive: true });
  await copyFile(new URL("./draft-workspace.mjs", import.meta.url), join(moduleDir, "draft-workspace.mjs"));
  const cwd = { cwd: root };
  await git("git", ["init", "--quiet"], cwd);
  await git(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--allow-empty",
      "-qm",
      "base",
    ],
    cwd,
  );
  const head = (await git("git", ["rev-parse", "HEAD"], cwd)).stdout.trim();
  await git("git", ["remote", "add", "origin", join(root, "missing-origin.git")], cwd);
  await git("git", ["update-ref", "refs/remotes/origin/development", head], cwd);
  const { createDraftWorkspace, refreshDraftForTurn } = await import(
    pathToFileURL(join(moduleDir, "draft-workspace.mjs")).href
  );
  const result = await createDraftWorkspace({
    userId: randomUUID(),
    draftId: randomUUID(),
    branch: "draft/local/test-1234abcd",
    targetBranch: "development",
  });
  assert.equal(result.baseCommit, head);
  await writeFile(join(result.workspace, "exploration.md"), "Existing exploration evidence\n");
  await git(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--allow-empty",
      "-qm",
      "source change",
    ],
    cwd,
  );
  const refreshed = await refreshDraftForTurn(result);
  assert.equal(refreshed.sourceChanged, true);
  assert.equal(refreshed.baseCommit, head);
  assert.equal((await git("git", ["rev-parse", "HEAD"], { cwd: result.workspace })).stdout.trim(), head);
  assert.equal(await readFile(join(result.workspace, "exploration.md"), "utf8"), "Existing exploration evidence\n");
});

test("refreshing an agent turn preserves a workspace with an unfinished merge", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qrex-merge-turn-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const moduleDir = join(root, "server/modules/agent");
  await mkdir(moduleDir, { recursive: true });
  await copyFile(new URL("./draft-workspace.mjs", import.meta.url), join(moduleDir, "draft-workspace.mjs"));
  const cwd = { cwd: root };
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false"];
  await git("git", ["init", "--quiet", "-b", "main"], cwd);
  await writeFile(join(root, "preflight.mjs"), "base\n");
  await git("git", ["add", "preflight.mjs"], cwd);
  await git("git", [...identity, "commit", "-qm", "base"], cwd);
  const base = (await git("git", ["rev-parse", "HEAD"], cwd)).stdout.trim();
  await git("git", ["branch", "development", base], cwd);

  const { createDraftWorkspace, refreshDraftForTurn } = await import(
    pathToFileURL(join(moduleDir, "draft-workspace.mjs")).href
  );
  const result = await createDraftWorkspace({
    userId: randomUUID(),
    draftId: randomUUID(),
    branch: "draft/local/merge-test-12345678",
    targetBranch: "development",
  });
  const draftCwd = { cwd: result.workspace };
  await git("git", ["switch", "-c", "draft/local/merge-test-12345678"], draftCwd);
  await writeFile(join(result.workspace, "preflight.mjs"), "draft version\n");
  await git("git", ["add", "preflight.mjs"], draftCwd);
  await git("git", [...identity, "commit", "-qm", "draft change"], draftCwd);

  await git("git", ["switch", "development"], cwd);
  await writeFile(join(root, "preflight.mjs"), "target version\n");
  await git("git", ["add", "preflight.mjs"], cwd);
  await git("git", [...identity, "commit", "-qm", "target change"], cwd);
  const targetHead = (await git("git", ["rev-parse", "HEAD"], cwd)).stdout.trim();
  await assert.rejects(git("git", ["merge", targetHead], draftCwd));

  const refreshed = await refreshDraftForTurn(result);
  assert.equal(refreshed.sourceChanged, true);
  assert.equal(refreshed.baseCommit, base);
  assert.match((await git("git", ["status", "--porcelain"], draftCwd)).stdout, /UU preflight\.mjs/);
});

test("authenticated synchronization uses the fetched remote target instead of a stale local branch", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qrex-user-fetch-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const moduleDir = join(root, "server/modules/agent");
  await mkdir(moduleDir, { recursive: true });
  await copyFile(new URL("./draft-workspace.mjs", import.meta.url), join(moduleDir, "draft-workspace.mjs"));
  const cwd = { cwd: root };
  await git("git", ["init", "--quiet"], cwd);
  const commit = [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "-qm",
  ];
  await git("git", [...commit, "base"], cwd);
  const base = (await git("git", ["rev-parse", "HEAD"], cwd)).stdout.trim();
  await git("git", ["branch", "development", base], cwd);
  await git("git", ["remote", "add", "origin", join(root, "missing-origin.git")], cwd);
  await git("git", ["update-ref", "refs/remotes/origin/development", base], cwd);
  const { createDraftWorkspace, githubCommitEnvironment, synchronizeDraftWorkspace } = await import(
    pathToFileURL(join(moduleDir, "draft-workspace.mjs")).href
  );
  const draft = await createDraftWorkspace({
    userId: randomUUID(),
    draftId: randomUUID(),
    branch: "draft/local/test-1234abcd",
    targetBranch: "development",
  });
  await git("git", [...commit, "remote update"], cwd);
  const remoteHead = (await git("git", ["rev-parse", "HEAD"], cwd)).stdout.trim();
  let fetched = false;
  const sync = await synchronizeDraftWorkspace({
    workspace: draft.workspace,
    branch: draft.branchCandidate,
    targetBranch: "development",
    fetchTarget: async ({ targetBranch }) => {
      assert.equal(targetBranch, "development");
      fetched = true;
      await git("git", ["update-ref", "refs/remotes/origin/development", remoteHead], cwd);
    },
  });
  assert.equal(fetched, true);
  assert.equal(sync.baseCommit, remoteHead);
  assert.equal((await git("git", ["rev-parse", "HEAD"], { cwd: draft.workspace })).stdout.trim(), remoteHead);

  const draftCwd = { cwd: draft.workspace };
  await git("git", [...commit, "draft work"], draftCwd);
  await git("git", [...commit, "second remote update"], cwd);
  const secondRemoteHead = (await git("git", ["rev-parse", "HEAD"], cwd)).stdout.trim();
  await git("git", ["config", "--local", "commit.gpgsign", "false"], cwd);
  const merged = await synchronizeDraftWorkspace({
    workspace: draft.workspace,
    branch: sync.branch,
    targetBranch: "development",
    commitEnvironment: githubCommitEnvironment({ role: "engineer", githubId: "456", displayName: "other-engineer" }),
    fetchTarget: async () => {
      await git("git", ["update-ref", "refs/remotes/origin/development", secondRemoteHead], cwd);
    },
  });
  assert.equal(merged.status, "updated");
  assert.equal(merged.baseCommit, secondRemoteHead);
  const { stdout } = await git("git", ["log", "-1", "--format=%ae %ce"], draftCwd);
  const email = "456+other-engineer@users.noreply.github.com";
  assert.equal(stdout.trim(), `${email} ${email}`);
});
