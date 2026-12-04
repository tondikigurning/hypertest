import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { createSession } from "./agent-session.mjs";
import { githubCommitEnvironment } from "./draft-workspace.mjs";
import { refreshPullRequests } from "./publish-draft.mjs";

const git = promisify(execFile);

test("finalization can retry a draft commit without a configured Git identity", async (t) => {
  const workspaces = new URL("../../../.cache/automation-agent/workspaces/", import.meta.url);
  await mkdir(workspaces, { recursive: true });
  const root = await mkdtemp(new URL("git-identity-", workspaces));
  t.after(() => rm(root, { recursive: true, force: true }));
  const gitEnvironment = {
    GIT_CONFIG_GLOBAL: join(root, "empty-gitconfig"),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: undefined,
    GIT_AUTHOR_EMAIL: undefined,
    GIT_COMMITTER_NAME: undefined,
    GIT_COMMITTER_EMAIL: undefined,
    EMAIL: undefined,
  };
  for (const [key, value] of Object.entries(gitEnvironment)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  const workspace = join(root, "workspace");
  await mkdir(workspace);
  const options = { cwd: workspace };
  const branch = "draft/local/example-12345678";
  await git("git", ["init", "--quiet", "--initial-branch", branch], options);
  await git("git", ["config", "--local", "commit.gpgsign", "false"], options);
  await git(
    "git",
    ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-qm", "base"],
    options,
  );
  await git("git", ["config", "--local", "user.useConfigOnly", "true"], options);
  await assert.rejects(git("git", ["var", "GIT_AUTHOR_IDENT"], options), /no email was given/);
  const baseCommit = (await git("git", ["rev-parse", "HEAD"], options)).stdout.trim();
  const stateFile = join(root, "session.json");
  await writeFile(
    stateFile,
    JSON.stringify({ workspace, branch, baseCommit, baseBranch: "development", messages: [] }),
  );
  const pullRequest = { url: "https://github.com/example/repo/pull/1", number: 1 };
  const publish = t.mock.fn(async () => pullRequest);
  const session = createSession({
    stateFile,
    publish,
    synchronize: async () => ({ status: "current", branch, targetBranch: "development", baseCommit, conflicts: [] }),
  });
  await writeFile(join(workspace, "draft.txt"), "reviewed draft\n");
  const review = await session.diff();

  await assert.rejects(session.finalize("Publish draft", review.digest), /Configure Git author and committer/);
  assert.equal(publish.mock.callCount(), 0);
  assert.equal((await session.diff()).digest, review.digest);

  const email = "123+octocat@users.noreply.github.com";
  const result = await session.finalize(
    "Publish draft",
    review.digest,
    githubCommitEnvironment({ role: "engineer", githubId: "123", displayName: "octocat" }),
  );
  assert.deepEqual(result.pullRequest, pullRequest);
  assert.equal(publish.mock.callCount(), 1);
  const { stdout } = await git("git", ["log", "-1", "--format=%an <%ae>%n%cn <%ce>"], options);
  assert.deepEqual(stdout.trim().split(/\r?\n/), [`octocat <${email}>`, `octocat <${email}>`]);
});

test("reset discards reviewed draft content including committed changes, but rejects a stale review", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "automation-agent-reset-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workspace = join(root, "workspace");
  await mkdir(workspace);
  const options = { cwd: workspace };
  await git("git", ["init", "-q"], options);
  await writeFile(join(workspace, ".gitignore"), "node_modules/\n");
  await writeFile(join(workspace, "file.txt"), "base\n");
  await git("git", ["add", "."], options);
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
      "-qm",
      "base",
    ],
    options,
  );
  const base = (await git("git", ["rev-parse", "HEAD"], options)).stdout.trim();
  const branch = (await git("git", ["branch", "--show-current"], options)).stdout.trim();
  const session = createSession({
    stateFile: join(root, "state.json"),
    prepareWorkspace: async () => ({ workspace, branch, baseCommit: base, baseBranch: branch, expectedHead: base }),
  });
  await session.contextFiles("file");
  await writeFile(join(workspace, "file.txt"), "first\n");
  const stale = await session.diff();
  await writeFile(join(workspace, "file.txt"), "second\n");
  await assert.rejects(session.resetChanges(stale.digest), /changed since review/i);
  await git("git", ["add", "file.txt"], options);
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
      "-qm",
      "draft",
    ],
    options,
  );
  const committed = (await git("git", ["rev-parse", "HEAD"], options)).stdout.trim();
  const syncedSession = createSession({
    stateFile: join(root, "synced.json"),
    prepareWorkspace: async () => ({
      workspace,
      branch,
      baseCommit: base,
      baseBranch: branch,
      expectedHead: committed,
    }),
  });
  await syncedSession.contextFiles("file");
  await writeFile(join(workspace, "new.txt"), "new\n");
  const current = await syncedSession.diff();
  await syncedSession.resetChanges(current.digest);
  assert.equal((await readFile(join(workspace, "file.txt"), "utf8")).replaceAll("\r\n", "\n"), "base\n");
  await assert.rejects(readFile(join(workspace, "new.txt")), { code: "ENOENT" });
  assert.equal((await syncedSession.diff()).patch, "");
});

test("PR history accepts GitHub's MERGED state", async () => {
  const item = { number: 42, url: "https://github.com/example/repo/pull/42", status: "OPEN" };
  const result = await refreshPullRequests([item], async () => ({
    stdout: JSON.stringify({ ...item, state: "MERGED", mergedAt: "2026-01-01T00:00:00Z" }),
  }));
  assert.equal(result[0].status, "MERGED");
});

test("PR history looks up the recorded PR in its original repository and clears old closing dates", async () => {
  const item = {
    number: 42,
    url: "https://github.com/example/other-repo/pull/42",
    status: "CLOSED",
    closedAt: "2026-01-01T00:00:00Z",
  };
  const result = await refreshPullRequests([item], async (_command, args) => {
    assert.equal(args[2], item.url);
    return { stdout: JSON.stringify({ ...item, state: "OPEN", mergedAt: null, closedAt: null }) };
  });
  assert.equal(result[0].status, "OPEN");
  assert.equal(result[0].closedAt, undefined);
});
