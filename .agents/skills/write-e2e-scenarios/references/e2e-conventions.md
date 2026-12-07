# E2E conventions (e2e BDD)

## Where things live

```
e2e/tests/bdd/
  features/<module>/<menu>.feature # small menus; _components/ holds reusable master contracts
  features/<module>/<menu>/**/*.feature # child groups/files for larger or integration scopes
  steps/<module>/<feature>.steps.ts     # _shared/ holds cross-module steps
  pages/<module>/<PageName>.ts          # one POM per page, grouped by module
  components/<ComponentName>.ts         # flat: COMs are UI-component scoped
  fixtures/base.fixture.ts              # registers POMs/COMs, pageContext, MSW network fixture
  utils/                                # list-page constants + network helpers
```

Naming rule: folder names inside `features/`, `steps/` and `pages/` must match the route module segment exactly. Auth lives under `auth/` (maps to `_public+/`). `features/_components/` is reserved for reusable master contracts. Their steps resolve from `steps/_shared/` or module files, not `steps/_components/`, which must stay empty.

For feature ownership, splitting, integration journeys, child groups and PRD mapping, follow
[test organization](../../../../docs/automation/test-organization.md). Read all files belonging to the target
menu, including its flat file and nested folder when both exist, before discovering coverage or assigning IDs.
Child names describe test scope; only module and menu names mirror the product menu/route.

## Scenario IDs

- Menu and module scenarios: `TEN_<CODE>_<FLG>_E2E_<NNN>`
  - New `<CODE>` allocations are exactly 3 uppercase letters: the menu code when the module has menus, otherwise the module code. Reuse the established PRD/feature code and preserve legacy IDs.
  - `<FLG>` is exactly 3 characters: the abbreviated flow section.
  - `<NNN>` restarts at `001` for each `<FLG>` section.
- Component masters: `TEN_COM_<CMP>_E2E_<NNN>` (no `<FLG>`; one file per component).

Examples: `TEN_USR_LST_E2E_003` (flow `TEN_USR_LIST_FLOW`), `TEN_AUT_LOG_E2E_001` (flow `TEN_LOGIN_FLOW`), `TEN_COM_FSR_E2E_001`.

IDs are permanent. Retire, never renumber. To pick the next number, find the highest `NNN` for the same `<CODE>_<FLG>` across every file in the owning menu and known retired IDs, and add 1. Moving or splitting files does not reset the sequence.

## Test data values

Two rules, decided per field:

- **Unique or findable test record** (name, subject, title, login email): `E2E <relevant words> <DDMMYYYYHHmm>` —
  `E2E profanity word 271020261108`. Relevant words, never a module code (`E2E-PRF-…`) and never an epoch
  (`Date.now()`). An updated value appends the operation (`E2E user group 271020261108 edited`).
- **Plain free text** (description, comment, remarks, body, notes): a realistic domain sentence with no `E2E` flag and
  no stamp.

Shared helper: `e2e/tests/bdd/utils/e2e-test-data.ts` (`e2eTimestamp()`, `e2eValue("<relevant words>")`).
Inspect its implementation; minute precision is formatting, not guaranteed uniqueness. Full rules, readable collision handling and missing-helper guidance: [data-safety.md](data-safety.md#test-data-values).

When a workflow touches a step or POM file, align the data values in that file to these rules in the same pass.

### Module and menu codes

| Level      | Code  | Maps to                                        |
| ---------- | ----- | ---------------------------------------------- |
| module     | `HOM` | `_protected+` shell (home landing + launcher)  |
| menu | `USR` | `user-management` / `users`                    |
| menu | `UGP` | `user-management` / `user-groups`              |
| module     | `AUT` | `auth` (login / logout)                        |
| module     | `IAM` | `iam`                                          |
| menu | `ACR` | `iam` / `access-roles`                         |
| menu | `PMS` | `iam` / `permission-sets`                      |
| module     | `CAS` | `case-management` (and its `cases` menu) |
| menu | `CDB` | `case-management` / `dashboard`                |
| module     | `ORG` | `organization-management`                      |
| module     | `WFM` | `workforce-management`                         |
| menu | `WKO` | `workforce-management` / `work-orders`         |
| menu | `WDB` | `workforce-management` / `dashboard`           |
| module     | `AUD` | `audit-center`                                 |
| module     | `SYS` | `system-settings`                              |
| module     | `DSH` | `dashboard`                                    |

Outage management is a menu of `case-management` (route `case-management+/outage-management+/`). If it has no code in the table yet, propose one that does not collide with `CAS` or `CDB`, and confirm it with the user before adding it here.

### Flow tags and flow sections

Use flow tags for meaningful business journeys, not every UI control or endpoint. The catalog groups scenarios by these tags and shows each group as a collapsible category. An existing tag or passing scenario shows coverage of the scenario, not necessarily all branches of the journey. Report PRD-only candidates and unresolved discovery gaps in the review summary; the generated flow-coverage metric counts only categories represented by feature scenarios. See [flow discovery](scenario-coverage.md#discover-flows).

Flow tag convention: `@flow:TEN_<CODE>_<ACTION>_FLOW` (menu and module scenarios). Use full readable action names (`LIST`, `CREATE`, `LOGIN`, `FILTER_SEARCH`). The `<FLG>` in the ID is the 3-character abbreviation of the same section.

Flow IDs are stable forever. Never rename or reuse one.

`USR` mapping:

| `@flow:`                     | `<FLG>` | Scenario ID example   | Section                      |
| ---------------------------- | ------- | --------------------- | ---------------------------- |
| `TEN_USR_LIST_FLOW`          | `LST`   | `TEN_USR_LST_E2E_001` | List, pipeline, filter, sort |
| `TEN_USR_VIEW_DETAIL_FLOW`   | `VDT`   | `TEN_USR_VDT_E2E_001` | View detail panel            |
| `TEN_USR_CREATE_FLOW`        | `CRT`   | `TEN_USR_CRT_E2E_001` | Create user wizard           |
| `TEN_USR_EDIT_FLOW`          | `EDT`   | `TEN_USR_EDT_E2E_001` | Edit user                    |
| `TEN_USR_UPDATE_ACCESS_FLOW` | `UAC`   | `TEN_USR_UAC_E2E_001` | Update application access    |
| `TEN_USR_MANAGE_GROUPS_FLOW` | `MGP`   | `TEN_USR_MGP_E2E_001` | Manage group memberships     |
| `TEN_USR_SUSPEND_FLOW`       | `SUS`   | `TEN_USR_SUS_E2E_001` | Suspend user                 |
| `TEN_USR_ACTIVATE_FLOW`      | `ACT`   | `TEN_USR_ACT_E2E_001` | Activate user                |
| `TEN_USR_REMOVE_FLOW`        | `RMV`   | `TEN_USR_RMV_E2E_001` | Remove user                  |
| `TEN_USR_RESEND_INVITE_FLOW` | `RIN`   | `TEN_USR_RIN_E2E_001` | Resend invite                |
| `TEN_USR_CANCEL_INVITE_FLOW` | `CIN`   | `TEN_USR_CIN_E2E_001` | Cancel invite                |
| `TEN_USR_UNLOCK_FLOW`        | `ULK`   | `TEN_USR_ULK_E2E_001` | Unlock account               |

Auth: `TEN_LOGIN_FLOW` → `LOG` (`TEN_AUT_LOG_E2E_001`), `TEN_LOGOUT_FLOW` → `LGO` (`TEN_AUT_LGO_E2E_001`).

Component masters, optional `@flow` (coverage only, not encoded in the ID):

| Component file          | ID prefix             | Optional `@flow:`            |
| ----------------------- | --------------------- | ---------------------------- |
| `filter-search.feature` | `TEN_COM_FSR_E2E_NNN` | `TEN_COM_FILTER_SEARCH_FLOW` |
| `filter.feature`        | `TEN_COM_FIL_E2E_NNN` | `TEN_COM_FILTER_FLOW`        |
| `pipeline.feature`      | `TEN_COM_PIP_E2E_NNN` | `TEN_COM_PIPELINE_TAB_FLOW`  |
| `sort.feature`          | `TEN_COM_SAP_E2E_NNN` | `TEN_COM_SORT_FLOW`          |
| `view-detail.feature`   | `TEN_COM_VDT_E2E_NNN` | `TEN_COM_VIEW_DETAIL_FLOW`   |

`@mock` scenarios belong in the same flow section as their happy-path counterparts.

## Feature file header and tags

```gherkin
# ID prefix: TEN_<CODE>_<FLG>_E2E_NNN  (NNN resets per flow section)
# Component masters: TEN_COM_<CMP>_E2E_NNN
#   @TEN_DSH_LST_E2E_001        scenario ID (required, stable forever)
#   @smoke / @regression        cross-cutting labels
#   @mock                       MSW interception (never on @smoke)
#   @quarantine                 flaky test (runner-specific execution policy)
#   @production-restricted      forbidden production mutation; requires safe treatment
#   @flow:TEN_DASHBOARD_FLOW    journey identifier for coverage
#   @type:positive              positive | negative | ui-interaction | edge-case
#   @ref:TEN_COM_*_E2E_*        optional reusable component link
#   @ref:HC-467                 optional issue link
#   App bug flag                database metadata; add @ref:<ticket> when filed
# Data safety: use E2E-owned records; seed mutations require explicit scoped approval here.
#   Explain upstream-only data dependencies before confirmation; restore and verify wherever possible.

Feature: Dashboard Access

  @TEN_DSH_LST_E2E_001 @smoke @flow:TEN_DASHBOARD_FLOW @type:positive
  Scenario: Open the dashboard
    When they navigate to the dashboard
    Then the dashboard page is visible
```

Tag order: ID, cross-cutting (`@smoke`/`@regression`), `@mock`, `@quarantine`, `@production-restricted`, `@flow`, `@type`, `@ref`.

## Tag policy

- `@smoke`: business-critical, release-gating success journeys. For menu E2E, the baseline includes at least the happy path of each supported, in-scope create, read, update and delete operation, unless the user explicitly excludes one. CRUD is a minimum: identify and recommend happy paths for other main business functions as smoke too, using requirements, discovery and user context. Do not invent unsupported operations or classify all error and validation variants as smoke. Document blocked or unavailable operations, and preserve the no-`@mock` and data-safety rules.
- `@production-restricted`: user-identified forbidden production mutation. Record the affected operation and restriction; exclude from production until an approved safe treatment exists. This tag alone has no runtime enforcement.
- `@regression`: important non-smoke E2E scenarios, including applicable business validation, negative paths and bug guards. In a full pass, plan these alongside smoke using the [coverage checklist](scenario-coverage.md#choose-a-batch); smoke priority does not defer them by default. The tag does not by itself justify isolated component checks.
- `@mock`: see the rule in `write-e2e-code/references/msw-mocking.md`.
- App bug (`Fixme`): confirmed application defect stored in the Hypertest database, never in the feature file. Q-Rex uses `flag_app_bug` for a unique existing catalog scenario; a terminal agent without that tool reports the finding for an engineer to flag in the UI. A ticket is not a prerequisite. Add `@ref:<JIRA-ID>` once a ticket exists, without inventing an ID. The flag does not skip or rewrite the test result. Keep the assertion that captures the defect. Clear the flag only after an observed pass; preserve review requirements for scenario-intent changes. A draft-only scenario cannot be flagged until it exists uniquely in the catalog.
- `quarantine`: the E2E scenario is unreliable. The BDD fixture currently skips `@quarantine` unless `RUN_QUARANTINE=1` is set. Check the selected runner and CI job rather than assuming quarantine is non-blocking.
- Never use `@fixme` and `quarantine` interchangeably.
