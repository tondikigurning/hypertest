# Hypertest

This repository contains the local Hypertest preview and the BDD feature files and runner dependencies it uses. The app is available at `/` and runs selected scenarios against a configured environment.

## Start

For direct BDD runs, set `E2E_ENTITY` and `E2E_MSP` in `e2e/.env.local` to the exact displayed names. The entity defaults to `Converge`; MSP-dependent selection requires `E2E_MSP`. Case Management SKY uses the `Sky Cable` entity and `SKY` MSP in its scenario context. In Hypertest, set the organization values in the navbar's **Variables** panel for regular and isolated draft runs. A configured value that is unavailable must not silently fall back to another option.

Regular Hypertest runs use `E2E_USERNAME` and `E2E_PASSWORD` for the default account. Case Management SKY runs use `E2E_SKY_USERNAME` and `E2E_SKY_PASSWORD`. Direct full-suite runs authenticate the default and SKY feature projects separately. SKY uses its own `E2E_SKY_ENTITY`, `E2E_SKY_MSP`, `E2E_SKY_CASE_CUSTOMER_ID`, and `E2E_SKY_CASE_SECOND_CUSTOMER_ID`; case data never falls back to the regular Cases values.

The Cases WFM endorsement scenario uses a fixed dummy Philippine phone number and creates a persistent work order in the selected non-production environment.

In Variables, organization settings are optional, and Cases test data is saved separately for each selected environment in the current browser tab. Previous shared Cases values can be copied into the selected environment for review before saving; they are not applied automatically. Cases data applies to regular runs; isolated draft runs currently receive only the credentials, entity and MSP.

The Cases customer-change scenario requires `E2E_CASE_SECOND_CUSTOMER_ID`, a different authorized test customer, alongside `E2E_CASE_CUSTOMER_ID`. The test restores the original case customer when possible.

The Cases classification-change scenario selects an alternative active sub-type from the Edit CTS dropdown, then selects the first available workflow step and team in the routing dialog. Saving changes the case's routing and may affect its SLA; it is not automatically restored.

The submit-to-team scenario selects an available routing step and team from the case's Submit to Team choices, choosing a destination different from the current team. The assignment change is not automatically restored.

The Previous workflow scenario uses an E2E-owned In Progress case assigned to the signed-in agent. It skips when that case does not offer Previous and verifies the same case remains assigned and In Progress after the action.

The Cases transfer scenarios use `E2E_CASE_TRANSFER_AGENT_EMAIL` to select the controlled agent by email from the transfer list in both regular and SKY Case Management. Configure it in Hypertest Variables or `e2e/.env.local` for direct BDD runs. The transfer scenarios end after asserting the success dialog and leave the reassignment in place. Automatically added watchers may remain.

The pending-customer-reply scenarios select an E2E-owned In Progress case assigned to the current agent and confirm the transition when the case offers Pending to Customer Reply. No notification-email variable is required. The transition persists and may send a customer notification.

The resolution scenarios also select an E2E-owned In Progress case assigned to the current agent without requiring a notification-email variable. Resolving the case persists and may send a notification to its customer.

The inbound email scenarios use Converge STT1 and installed Google Chrome. For an unknown sender, set `E2E_CASE_INBOUND_DESTINATION_EMAIL`, `E2E_CASE_INBOUND_UNKNOWN_SENDER_EMAIL`, `E2E_CASE_GMAIL_PASSWORD` and, if enrolled, `E2E_CASE_GMAIL_TOTP_SECRET`. The pending reply scenario also needs `E2E_CASE_CUSTOMER_ID` for the authorized test account in the reply body. Use a dedicated test mailbox and an email destination configured for STT1. The run attaches a Gmail send video alongside the case evidence. Authentication runs outside the recording, and the Gmail session is held in memory. Google can require an interactive challenge, which fails the Gmail setup with the sign-in stage in the error.

The Case List is checked immediately after the Gmail send and refreshed periodically for up to five minutes. The test moves on as soon as the exact case and required state are visible.

Known-customer email scenarios require a separate controlled Gmail account registered to the test customer. Set `E2E_CASE_INBOUND_KNOWN_SENDER_EMAIL`, `E2E_CASE_GMAIL_KNOWN_PASSWORD` and, if enrolled, `E2E_CASE_GMAIL_KNOWN_TOTP_SECRET`. CRM enrichment also uses `E2E_CASE_INBOUND_CRM_PRODUCT` for the expected service product. The ticket creation notification uses `E2E_CASE_INBOUND_NOTIFICATION_SUBJECT` for the exact configured Mailpit subject, with `{caseNumber}` in place of the generated case number. Enter these in Hypertest Variables for regular runs or in `e2e/.env.local` for terminal runs. Authenticator secrets are Base32 setup keys. Keep them out of chat.

The outbound email scenario sends to the customer email on the selected E2E case, after checking that the preview contains exactly that recipient. The sent email and its activity remain in the E2E case. Closing a resolved E2E case also persists and may send a customer notification.

Use Node.js 22 or later and pnpm 11.1.3. From the repository root:

```powershell
pnpm install
pnpm --filter @hyperscal/icons gen
pnpm --filter @hyperscal/icons build
docker compose up -d
pnpm db:migrate
pnpm dev
```

PostgreSQL is required for API startup because the API syncs the scenario catalog and stores app data. Start Docker Desktop with Linux containers before running `docker compose up -d`. Open `http://localhost:3110/`. Vite and the API bind to loopback on ports 3110 and 3111. Keep the preview local.

Engineers can flag a uniquely identified catalog scenario as an app bug in Scenario Details and clear the flag after verification. The Fixme badge appears in the list and details; the flag is shared database metadata and does not change the feature file, test execution, or test result. Q-Rex can flag an existing catalog scenario after confirming a product defect; draft-only or changed scenarios must first match the catalog. Apply migrations and restart the API to load this capability.

The API does not restart automatically when server files change, so edits do not interrupt an active QA Agent turn. Restart `pnpm dev` manually to load server changes after the agent finishes. For API development, `pnpm dev:api:watch` opts into automatic restarts; those restarts interrupt active turns.

Set `DATABASE_URL` in the API and migration process environments to use a non-default database. Optional Cloudflare R2 evidence configuration uses `CLOUDFLARE_R2_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, and `CLOUDFLARE_R2_BUCKET`; an optional `CLOUDFLARE_R2_ENDPOINT` overrides the standard account endpoint. Keep the bucket private by default and scope its access key to list, read, write, and delete the latest evidence objects. To enable permanent **Copy URL** links, configure `CLOUDFLARE_R2_PUBLIC_URL` as the HTTPS public domain serving that bucket and enable public object access in Cloudflare. Anyone with a copied URL can then access that evidence object without authentication or expiration; only configure this for evidence approved for public-link sharing. Without it, the viewer cannot copy a permanent URL. The runner reads these values from the repository-root `.env.local` or process environment. Evidence uploads are skipped when R2 is not configured. Set `ENV` in `e2e/.env.local` (for example, `ENV=stt1`); the target is `https://converge.${ENV}.hyperscal.com/`. The UI defaults to that environment and can select another listed environment. Terminal agents read tenant variables from that file. For runs in the Hypertest UI, enter the default `E2E_USERNAME` and `E2E_PASSWORD`, or the Case Management SKY `E2E_SKY_USERNAME` and `E2E_SKY_PASSWORD`, under **Variables**. Add `E2E_CASE_CUSTOMER_ID` when the selected case scenarios need it. The UI does not prefill values from `e2e/.env.local`. Variables are stored in this tab's session storage and remain available across refreshes, runs, and agent requests. The hidden setting only masks a value in the input. Direct `pnpm --filter e2e test:bdd` reads BDD credentials from `e2e/.env.local`. Keep these files ignored, and never put credentials in agent chat or committed files. `.env.example` lists supported variable names; it is not loaded automatically.

The local QA Agent automatically prepares one workspace per signed-in Engineer using the current local checkout branch. Before each chat turn it checks that branch's committed HEAD, without fetching from origin. Q-Rex can also read tracked and non-ignored files, including uncommitted changes, from the local checkout through separate read-only tools. Its draft worktree under `.cache/automation-agent/workspaces` starts from committed source; draft changes and checkout changes are separate. Conversations and worktrees survive API restarts. Existing unfinished workspaces are retained. Review changes before submitting a pull request using the signed-in Engineer GitHub authorization. The optional session-scoped **Allow all agent approvals** mode can automatically permit agent review and live browser decisions; see the workflow guide for its scope. This remains a loopback development preview, not a hosted service; repository collaborators may see pushed branches.

In **Provider settings**, enter an OpenAI-compatible endpoint and API key. Apply database migrations first. Available models load from the saved provider; selecting a model checks tool calling before enabling it for chat. OpenRouter uses `https://openrouter.ai/api/v1`. For 9Router running on the same machine as a non-containerized Hypertest API, use `http://127.0.0.1:20128/v1`. In Docker, localhost refers to the app container, so use an HTTPS endpoint reachable from the container. Remote endpoints require HTTPS and a public address. Provider and model availability, streaming, and reasoning support depend on the endpoint and model. OpenRouter's official hostname uses its reasoning format; other endpoints use the OpenAI-compatible format. Previously saved connections remain available for selection.

When the first connection is saved, setup creates a randomly generated encryption key in `.cache/automation-agent/encryption.key` if no key is configured. Preserve this file across restarts and backups: saved provider keys cannot be decrypted without it. Alternatively, configure a 32-byte key in the ignored repository-root `.env.local` before setup:

```powershell
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))"
```

For a remote 9Router, check connectivity from the Hypertest API container or host, not just the browser. Use the router's HTTPS base URL including `/v1`, a publicly resolvable hostname and the key issued by that router. Model loading requests `/v1/models`; authentication errors, missing paths, DNS and connection failures have distinct messages when available. Check the router's firewall, DNS, TLS certificate and VPS outbound access if the connection fails. Never paste API keys into logs or support messages. A successful model list does not establish that a model supports the agent's tool calls.

The API encrypts provider keys before storing them in PostgreSQL. Saved keys are returned to the signed-in Engineer's provider settings and are not added to the agent prompt. An explicitly configured environment key takes precedence over the generated key: do not switch keys while retaining encrypted credentials. Provider keys and token totals are partitioned by the signed-in Engineer. Previous browser-partitioned data remains separate.

Q-Rex draft scenarios appear in Explorer. Select one and use **Run scenario** in Scenario Details; approved draft scenarios run through an isolated Docker runner after separate data-safety approval. The live run view shows browser frames and scenario progress while the draft runs. Hypertest UI runs retain screenshots and video but disable Playwright traces and HTML reports because they can contain credentials. The runner removes its temporary browser authentication state after the run. Draft results and evidence remain temporary and separate from official explorer results. The regular explorer runner executes scenarios from the current checkout and cannot verify unmerged agent changes. Browser exploration uses an origin-restricted proxy and may not work when the target depends on separate SSO, API, or asset origins. While Q-Rex explores, a draggable browser preview appears in Hypertest and closes when exploration ends. Chromium runs headlessly so no desktop browser window opens; the preview shows the managed CLI session.

## Docker image (local preview)

The image serves the Vite build and API on port 3111. Before using Compose, prepare the private shared directory and Docker socket group described below, then set `QREX_SHARED_DIR` and `DOCKER_GID` in `.env`. For a fresh database, build the image and apply migrations before starting the app:

```sh
docker compose build app
docker compose up -d postgres
docker compose run --rm app pnpm db:migrate
docker compose run --rm app pnpm db:sync-catalog
docker compose up -d app
```

The app and database ports are published on host loopback only. To accept Docker bridge or reverse proxy requests, set `ALLOW_PUBLIC_ACCESS=true` in `.env`. For HTTPS access, set `GITHUB_CALLBACK_URL` to the public origin followed by `/api/auth/github/callback` and register the same URL with the GitHub App. Only that configured HTTPS origin and configured local web hosts are accepted. The proxy must preserve the Host header and supply `X-Forwarded-Proto` and `X-Forwarded-For`; Express trusts exactly one proxy hop. Restrict direct access to the app to that trusted proxy, since a direct client could otherwise forge those headers. The app health endpoint reports that the server is listening, not database or feature readiness.

The container image includes Git, the BDD workspace, Chromium and the Docker CLI. Build it from a normal Git checkout with a committed HEAD; Git objects and refs enter the build context and image, but the checkout's Git configuration, hooks, worktree metadata and credentials do not. Treat the image as containing repository history. Set `QREX_GIT_REMOTE` to the credential-free GitHub HTTPS repository URL for GitHub operations; authentication still uses the signed-in Engineer's token.

Compose mounts the host Docker socket so Q-Rex can start its restricted draft runner. Access to that socket grants control of the host Docker daemon. Restrict proxy access, set `GITHUB_ALLOWED_LOGINS`, and use this configuration only on a trusted host. On the host, create a private absolute directory for sandbox temporary files, owned by UID 1000 and writable by that user. Set `QREX_SHARED_DIR` to that same absolute path and `DOCKER_GID` to the socket's numeric group ID (for example, `stat -c %g /var/run/docker.sock`) in `.env`. The path is mounted unchanged so the host daemon can see draft snapshots. Back up the Git and cache volumes together: they contain linked worktree state and encryption keys. A rebuild at a different commit refuses to start with a mismatched existing Git volume; reconcile the repository and retained worktrees before updating rather than deleting or resetting them.

GitHub sign-in creates an Engineer account after OAuth. Optionally set `GITHUB_ALLOWED_LOGINS` to a comma-separated list of allowed GitHub usernames; matching ignores case. A removed login cannot use an existing Engineer session. An empty value allows any GitHub identity. This setting does not restrict Viewer accounts. Before exposing the app, restrict access at the proxy to authorized users. Engineer accounts can access repository and agent operations.

The named cache volume retains local encryption state; back it up alongside PostgreSQL if it contains keys. Compose loads optional OAuth, encryption, and evidence settings from the root `.env` file when present; do not bake secrets into the image. The Compose database URL overrides a value in `.env`. After startup, run `docker compose exec app pnpm db:migrate` or `docker compose exec app pnpm db:sync-catalog` as needed. Migrations are explicit and are not run automatically at startup. The default database credentials are for local use only.

## Scenario safety

See the [Q-Rex workflow guide](docs/automation/README.md) for skill handoffs, review gates, available tools and agent verification commands.

BDD feature files under `e2e/tests/bdd/features` are the authored scenario source. The Hypertest API creates or replaces the PostgreSQL scenario catalog at startup. Run `pnpm db:sync-catalog` to refresh it without restarting the API. BDD reporters write run results only; scenario catalog files are not generated in Markdown.

The sidebar follows module → menu → optional child test groups/files. Large menus and integration journeys stay inside their owning menu; see [test organization](docs/automation/test-organization.md) for paths, PRD ownership, IDs and migration rules. Selecting a parent shows and can run all its descendant scenarios.

Scenario execution can change live data. Before running a feature, review its setup, steps, tags, and the E2E data-safety guidance in `.agents/skills/write-e2e-scenarios/references/data-safety.md`. Repository checks do not run BDD scenarios or upload external evidence.

The runner requires Chromium and the local BDD workspace. Install Chromium with `pnpm --filter e2e exec playwright install chromium`. The runner is available only through the loopback API, validates each selected scenario against Playwright collection, and reports test outcomes separately from evidence uploads. See the [Hypertest specification](docs/SPEC.md) for the app layout, runner behavior, and local-preview limits.

Explorer runs capture available screenshots after each Gherkin step, including background steps. Scenario Details identifies failed steps, and View evidence groups screenshots by example and highlights the failed step. If capture or upload is unavailable, step results remain visible. Imported terminal runs use the same evidence when `ENVIRONMENT_ID` and `DATABASE_URL` are configured. Existing results retain their original evidence until the next run.

## Checks

```powershell
pnpm exec biome check src server vite.config.ts drizzle.config.ts
pnpm typecheck
pnpm build
```

Select a menu to use **View PRD**. Its one document covers the menu and all child test groups/files; child views do not have separate PRDs. Q-Rex stores PRDs and their versions in the configured PostgreSQL database, shared across browser identities; `docs/prd/<module>/<menu>.md` is their virtual identifier in agent tools, not a repository file. Manage versions in the PRD view; edit any version manually, or use **Edit with Q-Rex** on the active version. Attach a PDF, DOCX, Markdown, or text file in chat when importing. The agent explores the selected environment and requests review before marking observations validated. Documents have no draft or reviewed status. PRD edits do not become Git changes.

Select **View flows** on a menu to read its `.flows.md` from the current checkout, with any uncommitted Q-Rex draft change for that document applied to the view.

Terminal agents access the same PRDs using the same configured database and the [database access procedure](.agents/skills/ask-qa/references/prd-database-access.md), including reading, writing and explicitly requested version deletion.

The shared PRD migration stops if different browser identities have records for the same module and menu. Preserve and reconcile those records before retrying the migration. Non-conflicting legacy rows are retained in `automation_agent_prds_legacy_backup` when the migration succeeds.

The [terminal agent workflow](docs/automation/README.md#terminal-agent-workflow) uses the same local skills and reusable exploration records directly from the checkout. It can resume saved, uncommitted work in that checkout without a Q-Rex session or API restart.

## Workspace sign-in

The preview requires a workspace session. Engineers sign in with GitHub; only Engineers create Viewer accounts. Viewers must change their temporary password on first sign-in and after reset. Both roles can browse and run supported local scenarios; Q-Rex authoring and account management are Engineer-only. GitHub synchronization and PR operations use the active Engineer authorization. Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_CALLBACK_URL` in the repository-root `.env.local` or API process environment; process environment values take precedence. Configure the GitHub App with repository Contents write and Pull requests write permissions, install it on the configured repository, and register `http://localhost:3110/api/auth/github/callback` as the GitHub App callback and use that same URL in the environment; use the same loopback hostname in the browser. Enable the GitHub App's user **Email addresses: read** permission if sign-in should save a verified account email; when GitHub does not provide one or that permission is unavailable, Hypertest stores the account's GitHub noreply address. For a trusted public proxy, use the HTTPS callback and access flag described above. Set `AGENT_ENCRYPTION_KEY` to a stable random 32-byte base64url key before saving OAuth credentials. Preserve the key for existing encrypted provider credentials. Viewer passwords use salted scrypt and sessions expire after eight hours. Real GitHub OAuth requires the configured GitHub App and has not been exercised by the local mock tests.

Draft-run evidence saved in the browser is separated by workspace account. Evidence saved before account isolation remains in the old browser database and is not automatically assigned to an account or deleted. Keep it if it is needed for a deliberate recovery; it is not shown as evidence for the newly signed-in account.
