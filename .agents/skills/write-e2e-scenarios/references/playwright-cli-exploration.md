# Browser exploration by host

Read the [shared workflow contract](../../ask-qa/references/workflow-contract.md) for scope/environment/entity defaults and approval boundaries, and [data safety](data-safety.md) before interaction. Select the profile from the tools actually exposed, not commands mentioned in a reference.

Before starting or using a browser, apply [exploration reuse](../../ask-qa/references/exploration-context.md). Recover prior live evidence and the menu record, identify a specific remaining question, and skip browser calls when applicable evidence already answers the phase's needs. Persist new browser facts there during all three phases. The loop below applies only to those remaining questions.

## Q-Rex managed browser

Use the provided `playwright_cli` tool. The runtime owns the authenticated named session and starts it on demand; do not open another session, perform a separate login, inspect secret files or request credentials in chat. Missing configuration is resolved through the selected environment and browser Variables.

| Need | Supported action |
| --- | --- |
| Current element refs | `snapshot`; `find` with target text; read returned snapshot files with `read_file` |
| Navigation | `goto` with a URL/path within the selected target origin |
| Interaction | `click`, `fill`, `press`, `check`, `uncheck`, `select`, with the required `dataOwner` and native approval |
| Locator verification | `generate-locator` with a current element ref |
| Available network/console context | `requests`, `console` |
| Session cleanup | `close` for this managed browser only |

These tools do not expose shell/help commands, `request <n>` or full bodies/headers, DOM `eval`, `run-code`, screenshots, tracing, recording, network routing/mocking, storage operations or arbitrary browser JavaScript. Do not express an unsupported operation through another argument or tool. A terminal CLI's larger command set is not a bridge capability.

Use snapshots and locator generation for verified alternatives. Request listings establish only the fields they actually return; do not infer request bodies, response schemas or hidden attributes. For a mock whose contract remains unknown, inspect relevant existing reviewed test contracts and report any remaining implementation gap rather than inventing one.

For evidence, record a dated sanitized factual observation, environment, screen/role, exact visible outcome, verified locator expressions and available snapshot/request context in the shared exploration record. Cite it from the PRD/review output. State that an image/trace/full request was not captured when unavailable. Never fabricate a saved artifact path. An unsupported evidence format alone need not block documenting an otherwise observed defect or PRD.

## Terminal CLI

Read [playwright-cli](../../playwright-cli/SKILL.md) and verify installed command support once in the available context; reuse known help/capabilities across skill switches, checking again for changed support or an error. Use the `.cmd` shim if PowerShell blocks `.ps1`. Do not automatically install or upgrade. Reuse one owned named session while browser work remains; `open` and login below are needed only when no applicable session exists:

```bash
playwright-cli -s=qa-task open <url>
playwright-cli -s=qa-task snapshot
playwright-cli -s=qa-task find "<text>"
playwright-cli -s=qa-task click <ref>
playwright-cli -s=qa-task requests
playwright-cli -s=qa-task request <index>
playwright-cli -s=qa-task generate-locator <ref>
playwright-cli -s=qa-task close
```

Log in with configured credentials without printing them. Use a persistent profile only when needed, preserve other sessions and protect stored authentication. Use supported element inspection when snapshots are insufficient. Capture safe screenshots/traces where useful and supported; retain their real returned paths. Generic CLI examples do not override project authoring or data-safety gates.

When installed support is verified, a short `run-code` operation may combine related read-only observations in the owned session using verified locators and explicit readiness checks. Return only the minimal sanitized facts needed; avoid raw page contents, credentials and customer data. Apply [custom Playwright code](../../playwright-cli/references/running-code.md), the same target and data-safety boundaries, and report only outcomes actually observed. Dependent actions remain sequential; mutations and host approvals are not bypassed. Q-Rex does not support `run-code`.

## Evidence loop for both hosts

For PRD and scenario discovery, reconcile the shared inventory of in-scope functions and consequential behavior from readable sources and the app. Count applicable earlier attempts; investigate missing or affected items according to the active skill's scope and priorities. Record evidence, each specific blocker, pending user answer, explicit exclusion or unverified/deferred item and next step. Include consequential nested, role- or state-dependent actions. Do not equate an inventory with proof that inaccessible, deferred or unknown product behavior was explored.

The focused PRD pass may defer known outcomes with explicit gaps. Scenario discovery follows its own coverage and investigation requirements; a PRD deferral does not mark a scenario branch covered or waive its later review.

1. Open an explicitly supplied URL on the authorized host, or navigate through accessible app navigation using PRD/test artifacts as leads. Do not guess routes.
2. Use the latest returned snapshot and current `eNN` refs; obtain a new snapshot only when current refs or information are missing. Search or scope large snapshots instead of loading the whole tree. Verified supported locators may also be used.
3. Follow prioritized journeys through their observable outcomes when needed and allowed by data safety. Search for or create E2E-owned data when that outcome is needed and honor host-native approvals. An unsubmitted form does not verify a mutation; record any deferred outcome. After navigation or material rerenders, use fresh refs from the returned snapshot or request one if necessary. Prefer observable state over sleeps or blanket network-idle waits.
4. Verify locators against the current page; if no supported alternative verifies one, record the gap.
5. Inspect available request evidence before asserting API/mock contracts. A response or request listing does not prove the visible state promised by a scenario.
6. If an item stated in the PRD or other source cannot be found or accessed after reasonable investigation, ask the user how to reach it and explain what was tried. If a required mutation form value cannot be determined safely from the UI, sources or E2E data conventions, ask for a suitable value or how to obtain one. Follow the [shared question boundary](../../ask-qa/references/workflow-contract.md#question-boundary); record remaining inaccessible roles, data, blocked mutations and tooling limits individually. Protect credentials, customer data and sensitive request contents in questions, notes and artifacts; do not request secrets in chat.

If no supported browser is available, use applicable prior live evidence and continue the supported scope under its review gates. Retain the draft and exact blocker only where required evidence is missing. PRD text alone cannot establish browser discovery; its linked prior observations may satisfy that prerequisite without new interaction.
