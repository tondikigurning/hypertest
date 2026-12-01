---
name: write-e2e-code
description: Implement approved or eligible existing Gherkin and maintain steps, Page Objects, components, fixtures and mocks without changing scenario intent; continue after scenario review.
---

# Write E2E Code

Complete all eligible scenarios in the requested scope as reusable steps/POMs/COMs and fixtures, preserving assertions and permanent IDs. Continue independent feasible work when one scenario is blocked; a representative pass does not finish a batch.

Apply the [shared workflow contract](../ask-qa/references/workflow-contract.md), especially **Continue and resume** and **Read only what the next action needs**, [exploration reuse](../ask-qa/references/exploration-context.md), [E2E conventions](../write-e2e-scenarios/references/e2e-conventions.md) and [data safety](../write-e2e-scenarios/references/data-safety.md). Reuse instructions, source maps, contracts and evidence already in context; read only missing/changed material. Review, command/file permission, live-data authorization and execution evidence remain separate.

## 1. Resolve eligibility and resume

Inventory exact feature paths/scenario instances across the requested menu/files and approved batches, including inherited tags/backgrounds/examples, bindings and path/fixture registration. Reuse the previous phase's inventory and implementation map. Missing/duplicate IDs require source locations; matching step names or catalog rows alone do not establish implementation.

Apply the shared contract's **Check for questions** to unresolved scenario intent, exact selection, safe data and execution constraints; reuse applicable answers and evidence from earlier phases.

For an implementation request, plan live verification in the same session unless the user limits the work to code or offline checks. Identify the target, runnable selection and applicable execution permissions early. Reuse existing authorizations and inspect setup and data safety before any run.

| Source/intent | Decision |
| --- | --- |
| New or changed scenario intent | Require acceptance of the current exact snapshot/scope. |
| Unchanged committed-baseline scenario with a clear contract | Missing implementation may proceed without another design gate; compare actual baseline including inherited context. Historical review stays unknown unless evidenced. |
| Existing implementation, intent-preserving repair/refactor | Preserve the contract and inspect safety; no new scenario-design gate. |
| Missing scenario or ambiguous/changed intent | Apply `write-e2e-scenarios` to the same target, retaining context and this implementation objective for return. A host write block does not mean the scenario is missing. |

Apply the host review gate in the shared contract. In terminal, first record explicit acceptance against unchanged bytes using the [review record](../write-e2e-scenarios/references/flow-registry.md#terminal-scenario-review-record). Reuse the batch handoff and read only the affected contract or evidence. A missing PRD or handoff need not block an independently eligible repair.

## 2. Build shared paths from evidence

Inspect affected feature contracts and relevant `steps/_shared/`, module steps/POMs/COMs, fixtures, utilities and callers. Follow `@ref:TEN_COM_*` masters and [test organization](../../../docs/automation/test-organization.md) for nested ownership. Use known paths and scoped searches before broad discovery. Map scenarios to shared bindings and components once, then inspect additional bodies or callers only when an affected contract requires them.

Apply [reliable E2E contracts and interactions](../write-e2e-scenarios/references/reliable-e2e.md). From the existing scenario map, group scenarios by shared setup or UI transition. Start with the unverified path that affects the most scenarios. Implement one representative that exercises that path through its assertion and cleanup. Run it as soon as it is independently runnable and authorized, before extending the path across the batch. Include a consequential alternate when it uses a different transition. Small batches may use their first complete run for this feedback. Each scenario has independent setup and an exact target.

For new or changed critical controls, verify the actual locator's scope and uniqueness in the relevant state, including opened pickers, dialogs and post-submit screens. Reuse applicable verified code or browser evidence. When evidence is missing or contradicted, use [host browser capabilities](../write-e2e-scenarios/references/playwright-cli-exploration.md) for that gap only. A blocked probe leaves a specific locator gap. Keep code that depends on an unverified assumption as draft and continue independent paths.

## 3. Implement the contract

- Steps delegate: Given establishes prerequisites, When acts, Then/POM `expect*` asserts. COMs own shared interaction; reusable step text lives in `steps/_shared/`. Register injectable classes in `fixtures/base.fixture.ts` and preserve other callers.
- Implement consequential reviewed branches alongside the primary journey. Changed assertions/intent return to scenario review; retain this implementation objective across the detour. Bind readiness to the required next control/result, including reset/search/filter/tab completion and exact identity through setup/action/assertion/cleanup. Use bounded observation retries; never retry mutations or entire journeys to hide failures.
- Apply the existing data-value helper and readable collision handling to scoped touched step/POM files; list aligned fields without an unrelated sweep. Verify current ownership/state, provision safely and follow the scoped seed exception before skipping unavailable mutations. Preserve failure-safe cleanup and downstream/restoration limits. Old comments and historical data identities grant no current permission.
- For reviewed `@mock` work, read [MSW guidance](references/msw-mocking.md) and actual request contracts. No smoke mocks or fabricated schemas. Assert promised visible behavior on the identified target; status/toast alone does not replace its outcome or required real integration.

## 4. Validate the exact selection

Use offline preflight to check bindings, E2E types and exact collection. Inspect the selected setup and [execution instructions](../ask-qa/references/testing-operations.md) before running. Reuse matching preflight results and skip duplicate checks on unchanged inputs.

| Host | Verification |
| --- | --- |
| Terminal | Run `pnpm --filter e2e preflight <scenario-id> [<scenario-id> ...]` on the first runnable selection and on the final scope when relevant inputs or selection change. Compare collected instances with the reviewed paths/examples. Run the planned browser selection and use the full private Playwright diagnostics. |
| Q-Rex | Use `check_draft` for offline checks. Use `run_draft_scenario` for one uniquely identified approved and implemented scenario at a time with E2E-owned data, browser Variables and separate native data-safety approval. Prioritize shared-path checks. Complete the remaining eligible selection with supported runs or one exact external batch handoff if local completion is infeasible. Draft outcomes are temporary. |

When live execution is authorized and available, continue from the early run through diagnosis, repair and full verification in the same session. After a failure, use [diagnosis before retrying](../write-e2e-scenarios/references/reliable-e2e.md#diagnose-before-retrying) to fix the earliest shared cause. Rerun a representative before spending time on dependent failures. Once the shared paths pass, verify every required eligible instance and affected shared caller against the final implementation. If authorization, data or runner access blocks any part, retain its exact scope, reason and next action.

## 5. Save evidence and report

Update affected exploration evidence/handoffs and the continuation entry in place, preserving original dates, stable IDs and unrelated work. Reference contracts/evidence rather than copying logs or features; `.flows.md` keeps inventory and PRD/actual gaps only.

Report the first-attempt pass count over the exact required eligible instances. Keep retries, skips, blocked and unrun cases visible. Group identical failures with their affected IDs and the evidence for the first failing transition. Use the shared contract's completion states. Report **implementation draft; checks pending** when offline checks are missing. If they pass, report **implemented** and state the actual live failures or pending checks. For an external handoff supply branch/base, matching patch/snapshot, exact instances and commands, intended environment, existing approvals and pending data-safety decisions. Invalidate affected results after relevant changes.
