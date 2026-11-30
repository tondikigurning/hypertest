# Exploration checklist

Apply this checklist to recovered evidence, then fill only missing/affected facts in the skill's evidence-gap step. Before live interaction, apply the shared [playwright-cli exploration](../../write-e2e-scenarios/references/playwright-cli-exploration.md) and [data safety](../../write-e2e-scenarios/references/data-safety.md) references; reuse instructions already loaded.

Exploration finds possible journeys. It does not prove the PRD is complete. Relevant findings recorded in the PRD are `observed`, never intent without review.

## Contents

- Before you start
- Ground rules
- Checklist by area
- How to record an observation
- Evidence
- Recording what you could not reach
- Stop and ask
- Coverage statement

## Before you start

- [ ] Apply [exploration reuse](../../ask-qa/references/exploration-context.md): recover the menu record and prior context, mark applicable evidence, and list only missing or affected questions for live work. Existing observations count toward this checklist; skip browser setup when none are missing.
- [ ] Scope is settled: module, menu, environment.
- [ ] Available context for roles, accounts, production restrictions and known issues has been gathered; gaps are recorded. Discover required data during exploration.
- [ ] Credentials come from the environment's configured variables. Never print or echo them.
- [ ] E2E-owned operations are within the requested task and host approval rules; seed/shared data remains read-only without a scoped exception.
- [ ] If live work remains, the host's managed Q-Rex browser or an owned terminal CLI session is ready. Identify it accurately in the log; do not invent an unavailable session name.
- [ ] If reference material was supplied, list its statements so you can compare them with the live app.

## Ground rules

1. Explore E2E-owned records within task scope and host approvals; follow data safety for every mutation.
2. Mutate E2E-owned records, named `E2E <relevant words> <DDMMYYYYHHmm>`, where data safety permits. Seed data and shared settings are read-only unless the specific record and operation receive the applicable scoped exception under data safety.
3. If E2E data needed for the current investigation cannot be found or created, follow the data-safety exception procedure before any non-E2E mutation. Restoring state afterward is not permission. Defer an outcome that is not needed for the current proposal and record the gap.
4. Open the explicitly supplied target URL when it matches the authorized host; otherwise use known routes or the app's navigation. Do not guess URLs.
5. Use the latest snapshot returned by an action when it contains what is needed; search or scope large snapshots. Request another snapshot only when needed for a current ref or missing information.
6. Drive interactions with current `eNN` refs, or with verified supported locators. Refresh temporary refs after navigation or material re-render when the returned snapshot does not already supply them.
7. Use supported request evidence for method/path/status. Terminal hosts may inspect `request <n>`; Q-Rex exposes request listings only. Record missing contract fields as unverified.
8. Screenshots show what you saw. They are never a locator source.
9. When the UI shows real data, describe it generically. Do not copy real names, emails, phone numbers or order numbers into notes or evidence names.

## Checklist by area

Use these areas as prompts for the focused pass, not a mandatory test list, PRD sections or a requirement quota. Retain findings that define a business outcome, consequential branch, prerequisite or explicit requirement; routine control inventories stay in working notes. Claim an area does not exist only when checked; inaccessible or deferred areas remain unverified. Consolidate coverage limits in the PRD instead of copying this checklist into it.

Before exploring, reconcile the saved inventory with in-scope functions and consequential branches from readable sources. During the focused pass capture the menu's primary actions and consequential newly discovered journeys. Reuse applicable attempts and prioritize the reported issue and information needed for main journeys, including permitted E2E-owned mutations where useful. For each known consequential item, record evidence, a specific blocker, pending answer, explicit exclusion or unverified/deferred status and next action in `.exploration.md`. An untried item is not explored. Do not independently exercise every routine option, filter combination, table setting or unreachable role merely to check a box; record consequential limits and investigate further when requested or needed for an actual decision. This inventory does not turn every control into a PRD requirement or E2E scenario.

### 1. Entry and navigation

- [ ] Path through the app's navigation to the menu (menu labels as shown).
- [ ] Page title, breadcrumbs, tabs and sub-navigation.
- [ ] Default landing state: selected tab, default filters, default sort.
- [ ] What happens on refresh and on browser back from a detail or dialog.
- [ ] Behavior for a role that should not have access (redirect, message, hidden menu item). Only if such an account is available.

### 2. List and table

- [ ] Columns, their labels, and which are sortable.
- [ ] Default sort order and page size; pagination controls and page-size options.
- [ ] Search: scope (which fields), trigger (typing, button, Enter), clear behavior, no-result state.
- [ ] Filters: each filter, its options, combination behavior, reset behavior.
- [ ] Row actions and bulk actions; which are conditional on status or role.
- [ ] Status badges or labels and what each value means as shown.
- [ ] Empty state (no data) and no-match state (search or filter with no result), including message text.
- [ ] Loading state, if visible.
- [ ] Export or download controls and what they offer (do not rely on file contents unless verified).

### 3. Detail and view

- [ ] How a record is opened (row click, link, action menu) and where it opens (page, drawer, dialog).
- [ ] Sections, fields and labels shown; read-only versus editable.
- [ ] Tabs inside the detail and what each contains.
- [ ] Related records, history or audit sections.
- [ ] State-dependent content (fields or actions that appear only for certain statuses).

### 4. Actions (create, edit, delete and others)

For each action the menu supports (create, edit, delete, activate/deactivate, approve/reject, import, export, duplicate, assign, and so on):

- [ ] Entry point (button, menu item, row action) and its exact label.
- [ ] Form or dialog: title, fields, labels, required markers, defaults, placeholders, field types, option lists.
- [ ] Cancel and close behavior; unsaved-changes prompts.
- [ ] Confirmation dialogs: exact title, body text and button labels.
- [ ] Submit result (only if mutation is permitted): success message, where the user lands, how the list or detail updates.
- [ ] Failure result: error message text and where it appears (field, banner, toast).
- [ ] Side effects visible in the UI (status change, counters, related lists).
- [ ] The action's available request evidence: method/path/status only where returned. Note unavailable body/response details.

If mutation is not permitted, open the form and observe it, but do not submit. Record the submit result as unverified.

### 5. Validation and business rules

Only check validation that can be triggered without submitting data you must not create, or with E2E-owned data.

- [ ] Required fields: what happens when each is empty (inline message, disabled button, blocked submit) and the exact text.
- [ ] Format rules: length limits, allowed characters, numeric ranges, date rules, email or phone format.
- [ ] Duplicate rules: which field must be unique and the message shown.
- [ ] Dependent fields: fields that show, hide, enable or disable based on another field.
- [ ] Cross-record rules: for example, an item that cannot be deleted while in use, with the message shown.
- [ ] Rules the user stated in the interview, each confirmed or contradicted.

### 6. Messages and feedback

- [ ] Assertion-relevant success, error, warning and info messages, copied exactly.
- [ ] For each: trigger, where it appears (toast, banner, inline, dialog), whether it auto-dismisses.
- [ ] Tooltips and helper text on controls.
- [ ] Differences between client-side messages and server-side messages, when distinguishable.

### 7. Empty, loading and error states

- [ ] First-use empty state and its call to action.
- [ ] Loading indicators and what the page shows while loading.
- [ ] Error state when a list or detail fails to load, if it can be reached safely. Do not break the environment to force one.
- [ ] Session timeout or unauthorized behavior, only if the user asked for it and it is safe.

### 8. Role-dependent and state-dependent behavior

- [ ] For each available role: what is visible, enabled, hidden or denied.
- [ ] For each record status: which actions are available.
- [ ] Controls that appear only under conditions (feature flags, settings, data), and what the condition appears to be. Mark the condition `observed`, not as a rule.

### 9. Cross-cutting UI

- [ ] Menus, popovers, dropdowns and their option lists.
- [ ] Keyboard behavior that matters to the flow (Enter submits, Escape closes), only if you tested it.
- [ ] Language or locale variations, only if the user raised them.
- [ ] Responsive behavior, only if in scope.

### 10. Cross-menu and platform journeys

- [ ] Identify journeys owned by this menu that hand off to or receive results from another menu, module or platform, using the PRD sources, existing scenarios and reachable UI.
- [ ] Record the participating areas, entry point, prerequisites, observable outcome, dependencies and relevant supporting PRDs in the owning menu's PRD. Follow accessible steps, including permitted E2E-owned mutations, within the established scope and data-safety rules.
- [ ] Mark any inaccessible or unverified handoff, upstream behavior or external outcome with its reason and what is needed to verify it. A mocked response does not verify the real integration.

## How to record an observation

For each observation that affects a requirement or coverage gap, capture the relevant context below. Several observations may support one requirement; a control or label does not automatically become a requirement.

| Field | Example |
| --- | --- |
| Area | Store list > Create |
| What happened | Clicking "Add" opens a dialog titled "Add Store" |
| Exact text | "Add Store", "Name", "Code", "Save" |
| Where | Store list, staging |
| Date | YYYY-MM-DD |
| Account/role | role name only |
| Request | POST, path, status (if an action) |
| Evidence ref | `STL-create-01` |

Synthesize relevant findings into condition/action/outcome requirements using [prd-template.md](prd-template.md), with a shared evidence reference where possible. Keep notes factual: what you saw, not why you think it behaves that way. Request/locator details remain exploration evidence rather than PRD content unless explicitly required.

Persist these notes and useful verified locator expressions in the shared `.exploration.md` as each meaningful chunk completes. Follow its record format, sanitization and per-item applicability rules; temporary snapshot refs are not reusable locators. Keep PRD evidence references aligned with the record.

## Evidence

- Save safe evidence only through capabilities the host actually exposes. Q-Rex cannot capture screenshots/traces: use dated sanitized factual log entries with available snapshot/network context. Terminal hosts may retain safe artifacts at their real returned paths. Reference actual evidence and record limits without claiming an artifact exists. Do not commit large binaries unless requested.
- Name evidence `<CODE>-<area>-<NN>`, for example `STL-create-01`. Names must not contain customer names, emails, tokens or other personal data.
- One evidence item per observation that matters. Do not screenshot every step.
- Before saving a screenshot, check it for visible real customer data or secrets. If present, do not store it as evidence; describe the observation in words instead.

## Recording what you could not reach

Absence from the current account or data is not evidence that a feature does not exist. Record consequential gaps under the PRD's Open issues, or the equivalent section in an existing PRD, with affected requirement IDs or the unexplored journey and a reason:

| Reason | How to write it |
| --- | --- |
| No account for that role | "Role <name> not available for exploration." |
| No suitable data | "No record in status <X> existed; action <Y> for that status not seen." |
| Needs a mutation not permitted | "Submit not performed; mutation not permitted in <env>." |
| Environment limitation | "Feature not reachable in <env>: <what you saw>." |
| Needs a condition you could not set | "Control appeared to depend on <condition>; not reproduced." |

Add what would be needed to verify it: an account, data, or explicit permission.

## Stop and ask

Pause the affected interaction and ask the user when:

- An item described in a PRD or source cannot be found or reached after checking available navigation, roles and data: explain what was tried and ask how to access it.
- A required form value for a permitted mutation cannot be determined safely from the UI, sources or E2E data conventions: ask for a suitable value or how to obtain one without requesting secrets in chat.
- A step would change data you are not sure you may change.
- You need E2E data you cannot find or create within scope.
- The UI shows real customer data and you are unsure how to handle it.
- A discrepancy is confirmed as a product defect but its ticket ID is missing. Never invent one.
- You hit a login wall, MFA or a protected environment you were not cleared to use.
- The product menu that owns the requested journey remains ambiguous after checking the request, navigation, PRDs and feature sources. A journey crossing another menu or platform is not by itself a change of ownership or a reason to stop documenting it in the owner's PRD.

## Coverage statement

End every exploration pass by saving the shared record and a short coverage statement for the PRD, distinguishing reused evidence from newly observed scope:

- Covered: the areas and actions you exercised, per this checklist.
- Not covered: each source item or discovered action not exercised, including the affected role, state or mutation, reason and next step.
- Coverage is not exhaustive: it reflects the account, data and environment you used on that date.
