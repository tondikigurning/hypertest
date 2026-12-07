# Carry out E2E and Hypertest app work

Use this for E2E execution, scenario maintenance, test infrastructure and Hypertest app changes. Apply the scenario or code skill when the work changes those artifacts.

## When no workflow fits

1. Establish the requested outcome and inspect the relevant app behavior, feature files, runner configuration and consumers.
2. Choose the smallest action within the user's scope. Preserve scenario IDs, review history, generated artifacts and the local runner's access limits.
3. Validate with evidence appropriate to the change. Do not treat a successful build or test generation as a passed browser scenario.
4. Report completed changes, checks actually run and any remaining constraint.

## Run BDD scenarios

These command steps apply to a terminal host with the checkout runner. Q-Rex can run one approved, implemented scenario through `run_draft_scenario`, using its isolated Docker bridge and separate scoped data-safety approval. Use `check_draft` for offline type and collection checks in Docker. If unavailable, provide the [external verification handoff](workflow-contract.md#turns-batches-and-completion). Do not treat an explorer checkout run as verification of unmerged draft changes or express a shell command through browser tools.

1. Read the selected .feature setup, steps, tags and page/component objects. Follow .agents/skills/write-e2e-scenarios/references/data-safety.md before scenarios that can mutate live data.
2. Establish the target environment and credentials using the host-specific shared contract without printing secret values. Before production execution, exclude `@production-restricted` and mutation scenarios with unresolved production eligibility until an approved safe treatment exists; the tag alone is not enforced.
3. Check the working tree and report the command, selection and material side effects before running.
4. Inspect e2e/package.json and its runner script, then select only the authorized scenarios using supported options. pnpm test:bdd runs BDD generation and Playwright and may sync the catalog, import results and upload evidence when configured. Do not run BDD generation concurrently with the Hypertest local runner because generated files are shared.
5. Inspect the selected count, failures, skips and generated output paths. A filtered run does not freshly verify scenarios it did not execute.

The runner skips @quarantine scenarios unless RUN_QUARANTINE=1 is set. The app bug flag is database metadata and is not added to feature files: scenarios still run and retain their actual Playwright outcome. Q-Rex uses `flag_app_bug`; use the UI when that tool is unavailable. Inspect the active fixture and filters before interpreting a selection; do not suppress assertions to manufacture a pass.

## Maintain scenarios and scenario metadata

- Change scenario intent only through the flow-list confirmation and scenario review gates in write-e2e-scenarios. Technical implementation and repair of reviewed scenarios follow write-e2e-code.
- Keep BDD feature files as the authored scenario source. The Hypertest API syncs their metadata to PostgreSQL; BDD runs write result JSON separately.
- Keep catalog metadata, actual Playwright outcomes and evidence upload status distinct.

## Maintain the Hypertest app

Read README.md, docs/automation/README.md, docs/SPEC.md, package.json and vite.config.ts before changes to the app or runner. Trace UI, server, catalog, result and evidence consumers as applicable. The local preview is loopback-only and is not a hosted execution service.

Use available checks appropriate to the changed code: pnpm exec biome check src server vite.config.ts drizzle.config.ts, pnpm typecheck, and pnpm build. Q-Rex reports these as pending when no execution evidence is supplied; naming a command is not running it. Use the browser skill when browser behavior needs inspection. Run BDD scenarios only when requested or needed for the change, after checking data safety.

For reporter or catalog changes, trace authored feature metadata → PostgreSQL catalog sync, and Playwright execution → result JSON → evidence handling. For runner or CI changes, inspect working directories, environment names, selection, failure propagation and artifact paths. A workflow definition is not evidence of a successful run.

## Review coverage

Compare business requirements and user-visible outcomes with the actual feature scenarios and recent execution evidence. Report missing journeys, weak assertions, mock boundaries, inaccessible roles/data and misleading coverage metrics with paths and impact. A matching flow tag or passing batch does not prove that the complete business flow has been discovered or covered.
