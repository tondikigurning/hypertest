# Hypertest

Local Hypertest preview (web UI + API) and Playwright BDD runner for authoring, running, and reviewing E2E scenarios against a target environment.

## Prerequisites

- **Node.js** 22+ and **pnpm** 11.1.3
- **Docker Desktop** (Linux containers) or a local **PostgreSQL 17** instance
- **GitHub App** credentials for Engineer OAuth sign-in (see [Workspace sign-in](#workspace-sign-in-and-ai-agent))

## Quick Start (Local)

1. **Install dependencies, icons, and Playwright Chromium:**

   ```sh
   pnpm install
   pnpm --filter @hyperscal/icons gen
   pnpm --filter @hyperscal/icons build
   pnpm --filter e2e exec playwright install chromium
   ```

2. **Configure environment files:**
   - Copy `.env.example` to `.env.local` in the repository root:
     - Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_CALLBACK_URL=http://localhost:3110/api/auth/github/callback` for Engineer sign-in.
     - `DATABASE_URL` is optional if using the Compose PostgreSQL service below (defaults to `postgresql://automation:automation@127.0.0.1:55432/automation`).
     - `AGENT_ENCRYPTION_KEY` is optional; if omitted, a 32-byte key is generated in `.cache/automation-agent/encryption.key` on first provider save. Preserve whichever key you use across restarts.
   - Create `e2e/.env.local` if you run BDD tests from the CLI or use terminal AI agents:
     - Set `ENV` (e.g. `ENV=stt1` -> `https://converge.stt1.hyperscal.com/`), `E2E_USERNAME`, `E2E_PASSWORD`, and any scenario-specific variables listed in [`.env.example`](.env.example).
   - Keep `.env.local` files untracked and never paste credentials into chat.

3. **Start PostgreSQL and apply migrations:**

   ```sh
   docker compose up -d postgres
   pnpm db:migrate
   ```

4. **Start the dev servers:**

   ```sh
   pnpm dev
   ```

   Open `http://localhost:3110/` (Vite runs on port `3110`, API on `3111`, both bound to loopback).

   > **Note:** `pnpm dev` does not auto-restart the API on server file changes so active Q-Rex turns are not interrupted. Restart `pnpm dev` manually after server edits, or use `pnpm dev:api:watch` for API development.

## Testing and Verification

### Code checks and unit tests

Run from the repository root after code changes:

```sh
pnpm exec biome check src server vite.config.ts drizzle.config.ts
pnpm typecheck
pnpm build
node --test "server/**/*.test.mjs"
pnpm exec tsx --test "src/**/*.test.ts" "server/**/*.test.ts"
```

> **Note:** `server/**/*.test.mjs` includes database integration tests that require PostgreSQL running (step 3 above).

### Run BDD scenarios in the Hypertest UI

1. Sign in at `http://localhost:3110/`.
2. Select a target environment and enter `E2E_USERNAME` and `E2E_PASSWORD` (plus any required `E2E_CASE_*` or `E2E_SKY_*` variables) in the **Variables** panel. Variables are stored per browser tab in session storage; the UI does not prefill from `e2e/.env.local`.
3. Select a menu or scenario and click **Run scenario**.

### Run BDD scenarios from the CLI

With `e2e/.env.local` configured (`ENV`, `E2E_USERNAME`, `E2E_PASSWORD`, etc.), run:

```sh
pnpm test:bdd
```

> **Data safety:** BDD scenarios run against the selected live non-production environment and can create or mutate data (cases, work orders, emails, assignments). Review scenario steps and [data-safety guidance](.agents/skills/write-e2e-scenarios/references/data-safety.md) before running.

### Refresh the scenario catalog

The API syncs `e2e/tests/bdd/features` into PostgreSQL at startup. To refresh without restarting the API:

```sh
pnpm db:sync-catalog
```

## Workspace Sign-in and AI Agent

- **Workspace sign-in:** Engineers sign in with GitHub OAuth and can create Viewer accounts (salted scrypt passwords, 8-hour sessions). Configure your GitHub App with callback `http://localhost:3110/api/auth/github/callback`, repository **Contents: write**, **Pull requests: write**, and optionally **Email addresses: read**.
- **In-app AI agent (Q-Rex):** Sign in as an Engineer, open **Provider settings**, enter an OpenAI-compatible base URL (for example `https://openrouter.ai/api/v1` or `http://127.0.0.1:20128/v1` for local 9Router) and API key, then choose a model that passes the tool-calling check.
- **Terminal AI agents:** Read [AGENTS.md](AGENTS.md) and the [Q-Rex workflow guide](docs/automation/README.md) for skills (`.agents/skills`), database PRD access, and review gates.

## Optional: Docker Preview and Evidence Storage

- **Full Docker preview** (serves the Vite build and API on port `3111`):
  Set `QREX_SHARED_DIR` (host directory writable by UID `1000`) and `DOCKER_GID` (numeric GID of `/var/run/docker.sock`) in `.env`, then run:

  ```sh
  docker compose build app
  docker compose up -d postgres
  docker compose run --rm app pnpm db:migrate
  docker compose run --rm app pnpm db:sync-catalog
  docker compose up -d app
  ```

  For reverse-proxy access, set `ALLOW_PUBLIC_ACCESS=true`, `GITHUB_ALLOWED_LOGINS`, and an HTTPS `GITHUB_CALLBACK_URL`.

- **Cloudflare R2 evidence:** Configure `CLOUDFLARE_R2_*` in `.env.local` (see [`.env.example`](.env.example)) to upload run evidence; otherwise evidence uploads are skipped.

## Reference Docs

- [AGENTS.md](AGENTS.md) — architecture, invariants, and contributor rules
- [docs/automation/README.md](docs/automation/README.md) — Q-Rex and terminal agent workflow
- [docs/automation/test-organization.md](docs/automation/test-organization.md) — BDD folder structure, IDs, and PRD ownership
- [docs/SPEC.md](docs/SPEC.md) — Hypertest app layout and local-preview limits
- [.env.example](.env.example) — all supported environment variables
