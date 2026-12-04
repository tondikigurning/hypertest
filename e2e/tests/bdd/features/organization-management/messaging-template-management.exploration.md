# Messaging Template Management exploration

## Scope and sources

- Owner: `organization-management/messaging-template-management`; scope: entity-scoped template list, details/preview, create and row mutations.
- Target: STT1; user-provided entity URL/IDs omitted. Authenticated role unknown.
- Active PRD: `docs/prd/organization-management/messaging-template-management.md`, `PRD_MTM_001-005`, automatically validated 2026-12-02. Validation covers observed UI only; successful mutation results, authorization, default rules and consumers remain open issues.
- Existing `TEN_ORG_ENTITIES_FLOW` in the Organizations menu remains unchanged; its matching menu PRD is absent.
- Current local checkout differs from draft base; the relevant existing feature excerpt was compared and matches.
- Continuation: mutation-success scenarios were added for five operations; scenario snapshot is awaiting native scenario review. Implementation work started under active code phase. `check_draft` attempted twice but Docker sandbox image build failed; no successful type/binding/collection result. No scenarios executed and no live mutation performed.

## Exploration inventory

| Item | PRD/evidence | State / gap |
| --- | --- | --- |
| Authenticated route/list columns | PRD_MTM_001; MTM-live-01 | Observed read-only; user role unknown. |
| No-match search/reset | PRD_MTM_001; MTM-live-02 | Observed read-only; matching search, filters, sort and pagination remain unverified. |
| Details/Preview | PRD_MTM_002; MTM-live-01 | Observed read-only; template content not retained. |
| Create form/cancel | PRD_MTM_003-004; MTM-live-01 | Form opened/cancelled; no submit. |
| Rename/edit/default/delete entry points | PRD_MTM_005; MTM-live-01/02 | Menu/dialog options observed. No mutation submitted. |

## Evidence

### MTM-live-01 — Authenticated list/detail/create/action UI

- 2026-12-02, Q-Rex managed browser, STT1. Signed-in application visible, role unknown; actions automatically approved, not human review.
- Settled list showed Template Name, Communication Type, Template Type, Domain Type, Default, Status, Created At. Detail panel provided Details/Preview; Preview rendered subject/body. New Template opened four-step wizard with required Template Name, Communication Type, Domain, Template Type; Email default, Template Type disabled pending Domain, Set as Default visible. Cancel returned to list. Menu exposed Rename Template, Edit Content, Set as Default, Delete Template. Rename dialog fields/actions observed and cancelled.
- Locators: New Template button, Cancel button, row title click, Preview tab. Exact target-row locator not fully established.
- Schema GET and filter POST returned 200. No body/schema retained. Offline/live updates paused and console errors appeared; read-only actions worked. No screenshot/trace.

### MTM-live-02 — Search no-match/reset and menu

- 2026-12-02, same authenticated STT1 managed browser. Unique search settled to `No Data Available` / `There are no items to display at this time.` Reset restored list. Locators: `getByTestId('filter-search-input')`, `getByTestId('btn-clear-filters')`.
- `getByRole('cell', { name: 'Open menu' }).first()` opened menu with Rename Template, Edit Content, Set as Default, Delete Template. Edit Content activation failed at the browser tool. No mutation/data change.

## Flow confirmation provenance

### Messaging Template Management — 2026-12-02

- `confirm_flows` approved automatically under Allow all (not human confirmation) for feature `e2e/tests/bdd/features/organization-management/messaging-template-management.feature`, matching PRD `docs/prd/organization-management/messaging-template-management.md`, IDs `TEN_MTM_LIST_FLOW`, `TEN_MTM_VIEW_DETAIL_FLOW`, `TEN_MTM_CREATE_FLOW`, `TEN_MTM_RENAME_FLOW`, `TEN_MTM_EDIT_CONTENT_FLOW`, `TEN_MTM_DEFAULT_FLOW`, `TEN_MTM_DELETE_FLOW`. All seven were reconfirmed before mutation scenario changes.
- Existing `TEN_ORG_ENTITIES_FLOW` is a separate Organizations-menu flow, not included; matching Organizations PRD is absent and prior ownership checks rejected the new PRD.

## Scenario handoffs

### Mutation-success intent correction — 2026-12-02

- Added `TEN_MTM_CRT_E2E_002`, `TEN_MTM_REN_E2E_002`, `TEN_MTM_EDT_E2E_002`, `TEN_MTM_DFL_E2E_002`, `TEN_MTM_DEL_E2E_002`; existing scenario IDs/intent retained. Feature diff was presented; no native scenario-approval result is in evidence.
- Mapping: PRD_MTM_003 → CRT_002, submit and assert exact E2E-owned saved configuration/content. PRD_MTM_005 → REN_002 updated name, EDT_002 saved content, DFL_002 default state, DEL_002 non-default deletion/absence. Each uses exact E2E-owned record. Scenarios specify product outcomes; none was observed live.
- Safety gaps: no mutations performed. Provision/search unique E2E records, identify exact ownership, use only supported values, and define safe default restoration/cleanup before execution. Never mutate seed records. Default setup must use an E2E-owned prior default with matching type/domain; if no safe state, fail/skip rather than alter seed. Delete target is E2E-owned, non-default.
- **Implementation:** new files `pages/organization-management/MessagingTemplateManagementPage.ts`, `steps/organization-management/messaging-template-management.steps.ts`; fixture wiring added to `fixtures/base.fixture.ts`. The POM implements read-only, create, rename, edit, default, delete and cleanup helpers; step bindings route to them. Do not mark implemented until preflight passes.
- **Earlier offline check:** `check_draft` for all 14 menu IDs failed twice because the isolated Docker sandbox image could not be built; this does not describe the subsequent scoped check below.
- **Domain select repair — 2026-12-03:** Reported failure was TEN_MTM_CRT_E2E_002 at Domain selection. Code now targets `data-testid="dropdown-domain"` directly, waits for the exact Domain value, chooses the semantic option/menuitem when present and falls back to a unique visible exact-text option, then asserts the selected value is shown. The system-settings Message Templates implementation uses the same dedicated Domain test id; the Organization menu's live dropdown DOM was not captured.
- **Offline verification:** After the change, `check_draft` for TEN_MTM_CRT_E2E_002 passed typecheck, BDD generation, and collection of exactly one `bdd-chromium-org` instance.
- **Live verification attempts, STT1:** User separately authorized this exact scenario with E2E-owned data. First draft run failed in the create step because neither role `option` nor `menuitem` for exact `Report` became visible after opening the Domain dropdown (10s). The unique-visible-text fallback was added and offline check passed again. Second run did not reach the scenario; Given/setup timed out navigating to `/organization-management` after 90s. Managed exploration browser shows the signed-in user, Offline/live updates paused, and HTTP 500 on that route; no authenticated session expiry was observed. Thus the fallback is not live-verified and the user-reported failure is not yet demonstrated resolved. The first run may have registered the unique name for fixture cleanup before failing; cleanup completion/data residue is not evidenced. Reconcile that exact generated E2E record before any retry; never touch shared seed data.
- **Continuation:** restore a healthy STT1 Organization Management route/service, reconcile any exact uniquely generated record from the first run, then rerun only TEN_MTM_CRT_E2E_002 with the existing scoped E2E-owned-data authorization if still applicable. If Domain still fails, inspect the opened dropdown's actual DOM/request contract before another selector change. Do not change scenario intent.
