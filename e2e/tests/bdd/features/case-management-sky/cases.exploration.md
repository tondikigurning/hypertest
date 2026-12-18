# Case Management SKY / Cases exploration

## Scope and sources

- Requested endpoint: a separate Hypertest module using reusable Case Management scenarios with Entity and MSP fixed to `SKY`.
- Current phase: expanded scenario inventory drafted and staged for exact terminal review. Next: after flow and snapshot approval, parameterize the SKY CTS path, run exact offline preflight, then sync the Hypertest catalog. Do not execute live BDD until SKY data, permissions, tenant state, and mutation safety are confirmed.
- Owner PRD: `docs/prd/case-management/cases.md`, shared with the real Cases menu per the one-PRD-per-menu rule. No artificial SKY PRD was created. The existing PRD describes Residence behavior and does not establish SKY-specific configuration.
- Source spreadsheets supplied by the user: [SKY readiness and scenarios](https://docs.google.com/spreadsheets/d/1WtHebGm8OWff_b3gJFlqJL5MrrbE9JkwS62jOCzrbf8/edit), [SKY CTS matrix](https://docs.google.com/spreadsheets/d/1M7V5nXDZzUp1Ca_Yq7wTLxf3uJOkK-XnnbtsX050Fp0/edit), [work-order templates](https://docs.google.com/spreadsheets/d/16RdgQbQIzi_-E5h0OXIYHSjXCdzZjxx-/edit), and [messaging rules](https://docs.google.com/spreadsheets/d/1Dmu7BZV-wUklwEvI6UPnubOLT3Y9HgVB/edit). All tabs were inspected; document statements are not live tenant observations.

## Exploration inventory

- The first SKY draft contained 10 Cases scenarios. The expanded review batch now contains 86 Cases scenarios across `cases.feature` plus nine child files, plus 9 Survey Template Manager scenarios in its own menu. It mirrors 85 of the 96 current Cases source scenarios (9 semantically duplicate outcomes reuse the existing SKY IDs; 11 channel/data-dependent scenarios are explicitly excluded) and the 9 Survey Template Manager scenarios.
- Existing shared Cases steps and page objects are reused. A scenario-scoped organization context fixes `e2eEntity()` and `e2eMsp()` to `SKY`; no environment variables or shared run settings are mutated.
- Case Management SKY is the requested Explorer grouping for a variant of the existing Cases menu; its feature points to the existing Cases PRD.

## Evidence


### E53 - SKY module coverage audit - 2026-12-14

- Re-opened all four user-provided spreadsheets as XLSX and checked every tab. Document 1 has 10 tabs; document 2 has 2; document 3 has 3; document 4 has 2. The main Scenarios tab contains 29 cross-brand cases; only the SKY broadband plus SKY TV scenario is wholly SKY-owned. The other rows describe Converge/SKY crossover, privacy, ownership, routing, SLA, survey, field-visit, or reporting decisions and are not copied into a SKY-only mirror.
- The readiness workbook describes the CMS as shared with a separate SKY Entity. It lists separate SKY email, IVR, chatbot, and live-chat channels; inbound email and IVR are still to be set up, and the live-chat workbench integration is undefined. It lists SKY MSP providers, but the exact WFM form option `SKY` is not established by the sheet.
- The SKY CTS workbook has a signed-off `Request > Billing & Payments > Statement of Account` classification and signed-off `Complaint > Service > No Connection` entries. Its strikethrough tab contains pending/retired rows; those are not used. The duplicate-warning/classification coverage must use the SKY Statement of Account path instead of the Residence Billing Documents subtype. The matrix gives severity `Complex`, while priority varies by customer segment; no segment-specific priority expectation was established.
- The work-order workbook contains three SLI/SLR template tabs and separate approval fields; it supports treating WFM as relevant but does not prove the SKY WFM/MSP option is active in the current tenant. The final workbook contains profanity and messaging-channel rules, not additional CMS UI scenarios to mirror.
- Scope decision for this proposal: retain every current shared-CMS Cases scenario whose UI steps do not require a Converge-only channel or prior Converge seed-data exception; separately mirror all 9 Survey Template Manager scenarios because it is a sibling menu and its shared page object selects the scenario-scoped entity. Exclusions and reasons are recorded under Flow confirmation provenance below.

- 2026-12-14, STT1, terminal browser, authenticated role unknown: the Cases list loaded and displayed Create New. Selecting it did not reveal the creation form during this attempt; the tenant displayed Offline / Unavailable. No submission or data mutation was made. SKY Entity choices and CTS could not be observed.
- The readiness document describes shared CMS with a separate SKY Entity and lists open questions about customer data, field work and channel integrations.
- The CTS matrix contains SKY-specific classifications, teams and SLA/OLA values, including pending and struck-through entries. None has been verified against the configured tenant.
- Offline verification on 2026-12-14: E2E typecheck, BDD generation and Playwright collection passed for all 10 SKY scenario IDs, each collected once under `case-management-sky/cases.feature` in `bdd-chromium-authenticated`.
- `pnpm db:sync-catalog` completed and stored 468 BDD scenarios in the local Hypertest catalog. Root `pnpm typecheck` and `pnpm build` passed; build reported the existing large JavaScript chunk warning.
- No SKY BDD scenario has been run against the tenant. The customer reference, role permissions, SKY CTS/routing, MSP option and WFM outcome remain unverified. Production-restricted scenarios still require a recognized non-production target.

## Flow confirmation provenance

### Confirmed flow — SKY inbound email merge

- Scope: only `TEN_CSK_MERGE_FLOW`, scenario `TEN_CSK_MRG_E2E_001` in `case-management-sky/cases.feature`. Replace manual case creation in setup with selection of two existing E2E-owned Open cases from inbound email with the same customer and CTS; open a case and its Merge menu, confirm the exact pair, and verify the merged case and master interaction. No additional merge branches are included.
- Sources at pending review: active `docs/prd/case-management/cases.md` SHA-256 `e573997c271c85a8b9a3615a2415b315414233d5ac929e1b6c93260eb7c0d7dd`; complete feature raw-byte SHA-256 `15EA23CC497B45C1CFE89866B2139BAF349A023E830E73AAAE167F616896B3B0`. The user described the inbound-email flow and requested the change; this pending comparison is not flow or scenario approval.
- PRD_CAS_070 and PRD_CAS_046 describe consolidation and interaction visibility as unvalidated source requirements. Previous isolated SKY retry evidence is in the merge investigation below; its manually prepared pair does not establish the new inbound-email selection or menu behavior. Master selection, suitable E2E inbound records, exact UI and cleanup remain to be verified; preserve the dialog's identified direction without assuming a master-selection rule.
- Flow confirmed manually on 2026-12-17 by the user (identity not recorded): "aku setuju terkait skenario merge case, tolong mulai implemen". The active PRD and complete feature hashes above were rechecked and matched before authoring. This confirms only the described flow, not the changed scenario snapshot or live mutation.
- Next: author the exact scenario and request separate scenario review. Implementation and live execution remain pending; live mutation requires applicable data-safety handling.


### SKY expansion inventory (pending, 2026-12-14)

- User direction: broaden the first 10-scenario draft and reuse as much of the current CMS Residence suite as is relevant, fixing the scenario context to Entity SKY and MSP SKY.
- Proposed inventory: 86 Cases scenarios across `case-management-sky/cases/` and 9 Survey Template Manager scenarios at `case-management-sky/survey-template-manager.feature`; 95 total, 95 unique IDs, every feature tagged `@entity-sky`. The exact feature files and IDs are listed under Scenario handoffs and their flow registries.
- The Cases source has 96 rows. Eleven are excluded: seven inbound-email/reply scenarios use a hardcoded Converge STT1 mailbox/Mailpit path and SKY mailboxes are not yet configured; live chat and IVR each require separate SKY channels not yet set up; cancellation requires an E2E-owned abandoned Live Chat case; child-case creation requires a non-E2E Enterprise Case parent and its previous approval was specific to Converge STT1. The remaining 85 source rows are mirrored, with nine semantically duplicate outcomes already covered by the first SKY draft, leaving 76 new source mirrors plus 10 retained core scenarios = 86 Cases scenarios.
- Survey Template Manager is included as a sibling menu because the source test-organization places it beside Cases; all 9 source scenarios reuse existing step and page-object code. The SKY readiness sheet's survey language, frequency, and delivery rules are outside these list/CRUD/report assertions and remain gaps.
- The main cross-brand Scenarios tab is not a source for this SKY-only mirror except for its SKY-only product context (scenario 5). Cross-entity privacy, routing, endorsement, outage, survey, and reporting decisions are not invented as new SKY test contracts here.
- Flow confirmation and terminal scenario review are both pending for the current exact batch. The general request to broaden coverage does not record acceptance of these current feature bytes.

#### Exclusions

| Source | Reason for exclusion from the SKY mirror |
| --- | --- |
| `TEN_CAS_INB_E2E_001`-`TEN_CAS_INB_E2E_007` | Implementation fixes inbound destination/Reply-To to Converge STT1 and Mailpit; the SKY readiness sheet says SKY mailbox setup is still pending. |
| `TEN_CAS_LIV_E2E_001` | SKY live-chat workbench and CMS handoff are not defined in the readiness sheet. |
| `TEN_CAS_IVR_E2E_001` | SKY IVR is a separate Tencent flow and is still to be set up. |
| `TEN_CAS_CAN_E2E_002` | Requires an E2E-owned abandoned Live Chat case; the SKY channel prerequisite is unavailable. |
| `TEN_CAS_CCH_E2E_002` | Uses a non-E2E Enterprise Case parent; the prior STT1 approval is scoped to the Converge scenario and cannot transfer to SKY. |

#### Terminal scenario review

- Decision: pending. The expanded batch has not been accepted. A later response must explicitly accept the complete current feature snapshot below; general intent approval or the earlier 10-scenario request is not snapshot acceptance.
- Batch: `case-management-sky` Cases menu and Survey Template Manager menu. Cases IDs: 86 unique `TEN_CSK_*` rows; Survey Template Manager IDs: 9 unique `TEN_CSK_STM_*` rows. Per-file IDs and SHA-256 digests are recorded under Scenario handoffs below.
- No BDD run, preflight, or catalog sync has been performed for this expanded snapshot. The existing 10-row SKY catalog still points to its original valid feature path; the expanded scenarios are not yet in the catalog.

- The user directed reuse of the existing Cases scenarios with Entity and MSP changed to SKY. The candidate inventory is recorded in `cases.flows.md`; this conversation does not contain a separate acceptance of the exact 8-flow / 10-scenario shortlist. The feature and flow rows therefore remain pending scenario review.
- The active Residence Cases PRD does not contain a SKY-specific requirement set. The grouping reuses the real Cases menu owner PRD; this does not confirm SKY tenant configuration.

## Scenario handoffs

### Simplified SKY merge — pending review, 2026-12-17

- Scope: `TEN_CSK_MRG_E2E_001` in `e2e/tests/bdd/features/case-management-sky/cases.feature` only. The user confirmed the described flow with `setuju` on 2026-12-17; identity not recorded. Pre-edit feature SHA-256 `D953AD52EC9DA7AC487AF42401A638AFC97D05E586C80642FF62BCE27EF80E12`; active Cases PRD SHA-256 `e573997c271c85a8b9a3615a2415b315414233d5ac929e1b6c93260eb7c0d7dd`, also rechecked after authoring. The preceding review presented the exact flow; its pre-decision PRD comparison relies on the recorded prior active version, not a fresh read in that turn.
- User-directed outcome: search matching E2E-owned Open Email cases, open one and merge via the Related Case duplicate card, then assert the newer case Closed and the older case survives. PRD_CAS_070 supports consolidation as an unvalidated source; the older-survives rule is user-provided and not live verified. Interaction-feed coverage in the previous scenario is removed at the user's request to focus on the specified outcome.
- The qualifying pair, reliable creation chronology, dialog direction, status locators and cleanup remain unverified. Live mutation requires the data-safety workflow; no live run has been made for this revision. Existing bindings do not implement the revised wording; implementation and checks follow scenario approval.
- Implementation: select the matching pair from the filtered list, open one case and its duplicate card, check both exact IDs and the dialog's older-main statement before confirmation, then check the newer case is Closed and the older case remains accessible and unmerged. Email source alone does not establish inbound direction; the reviewed contract only requires Email. No interaction-feed assertion remains in this scenario.
- Offline verification: 8 focused selection, confirmation and shared-merge tests passed; exact preflight collected one `TEN_CSK_MRG_E2E_001` and one shared `TEN_CAS_MRG_E2E_001`, with E2E types and bindings passing. Node emitted experimental localStorage warnings. No live run or catalog sync was made for this revision; the last read-only inspection found no qualifying pair. The dialog's older-case text and post-merge UI remain unverified for this pair, and safe pair availability/provisioning remains a live verification prerequisite.
- Follow-up on 2026-12-17: `pnpm db:sync-catalog` stored 483 scenarios; a database read found exactly one `TEN_CSK_MRG_E2E_001` with the revised title and `case-management-sky/cases.feature` path. This is catalog availability, not a live execution result.
- Next action: verify the exact scenario against a suitable E2E-owned pair in the configured non-production environment after establishing availability and data safety; reconcile the catalog through its producer when appropriate.

#### Terminal scenario review

- Decision: accepted manually on 2026-12-17 by user (identity not recorded), response `setuju`. Batch: `TEN_CSK_MRG_E2E_001`; complete `e2e/tests/bdd/features/case-management-sky/cases.feature` raw-byte SHA-256 `84042B09B3384902738DD064E168B1224FB504FCD3C0D26E0C664BEA6E62B728`, rechecked before implementation. This decision does not authorize non-E2E mutation.

### SKY inbound email merge scenario — pending review, 2026-12-17

- Batch: `TEN_CSK_MRG_E2E_001` in `e2e/tests/bdd/features/case-management-sky/cases.feature`. Agent-authored change under the confirmed flow: locate two E2E-owned inbound-email Open cases with matching customer and CTS, establish the Merge action, confirm the exact pair and dialog-indicated master, and assert duplicate consolidation and its interactions on the master. PRD_CAS_070 and PRD_CAS_046 provide unvalidated source support for the outcome; inbound-email selection is user-provided. The active PRD remains `e573997c271c85a8b9a3615a2415b315414233d5ac929e1b6c93260eb7c0d7dd`.
- Existing historical SKY merge observations below used a manually prepared pair and do not verify inbound-email discovery, source-filter behavior, menu availability, master selection or current E2E-owned data. No live execution or mutation was performed for this change. Safe pair availability, interaction types and cleanup remain open; do not infer master choice.
- Implementation draft: SKY-specific bindings select E2E-subject Open Email rows with matching customer and complete CTS, check both case details and capture their visible subject interaction, and expose the Merge menu. Confirmation code validates the two identities and dialog direction but is deliberately gated by a prerequisite skip: `Email` source alone does not prove inbound direction. The regular Cases merge setup remains separate. A focused offline pair-selection test and E2E TypeScript check passed. Inbound identification, source filter/list readiness, interaction locator, duplicate menu and confirmation have not been live verified. Preflight was not run because another BDD runner or generation process was active; no live mutation was attempted. Next: verify an inbound-specific indicator and locators with safe read-only tenant inspection, enable the guarded confirmation, complete exact preflight when no runner is active, then evaluate safe live execution on the identified E2E pair.
- 2026-12-17 read-only STT1 SKY inspection: Open pipeline and E2E search were reachable, but the tenant showed Offline / Unavailable and the Case Source filter's options search stayed disabled. No email pair or inbound-specific indicator could be verified; no case was mutated. The task-owned browser session was closed.
- Follow-up on 2026-12-17: the tenant still showed Offline / Unavailable, but Case Source eventually offered Email. Applying Open, the E2E search and the Email filter returned No Data Available. No E2E-owned pair or inbound-specific detail indicator could be inspected and no mutation was made. The SKY inbound email channel remains unverified; do not remove the prerequisite skip on the basis of an Email source alone. The task-owned browser was closed.
- Exact preflight `pnpm --filter e2e preflight TEN_CSK_MRG_E2E_001` passed E2E types, bindings and collection of one instance in `bdd-chromium-sky`. The previously detected process was an idle editor Playwright test server; preflight used its own temporary generation directory. This is not a live scenario result. The prerequisite skip and lack of eligible cases mean the scenario is not ready for a successful Hypertest run.
- Subsequent user direction: finish the implementation for a Hypertest run using the agreed Open + Email selection. The unconditional skip was replaced with checks for System-created E2E-owned Email cases and a matching subject interaction on each; the confirmation validates both exact IDs and captures the direction shown. System-created Email plus the matching feed is a conservative implementation indicator, not independently verified proof of inbound direction in SKY. When no eligible pair is found the scenario skips; it does not create a case or fall back to customer data.
- Final offline checks: focused selection, confirmation and shared merge regression tests passed (7/7). Exact preflight passed for `TEN_CSK_MRG_E2E_001` and the shared regular `TEN_CAS_MRG_E2E_001`, one instance each. `pnpm db:sync-catalog` stored 483 scenarios; the database catalog contains exactly one SKY merge entry with the updated title. The last read-only STT1 search had no Open E2E Email cases and the tenant showed Offline / Unavailable. The final implementation and its locators have not been exercised against a qualifying pair; no live merge, official run result or evidence upload is claimed.
- 2026-12-17 Hypertest skip investigation: the recorded run ended during pair selection with the Open/E2E list still showing a Correspondent Agent row while one filter was applied. The implementation previously read the table immediately after selecting Email, before filtered rows were confirmed. Read-only Playwright CLI inspection confirmed the table column mapping, but the Case Source options request timed out in STT1; a fresh Email-filter result could not be verified. The selection now waits for a successful cases filter response and for Email-only rows or the empty state before assessing the pair. A browser-based regression simulates delayed table rendering. No live case was mutated; qualifying E2E inbound-email data and the complete merge path remain unverified.

#### Terminal scenario review

- Accepted manually on 2026-12-17 by user (identity not recorded), response `setuju`: `e2e/tests/bdd/features/case-management-sky/cases.feature`, scenario `TEN_CSK_MRG_E2E_001`, complete raw-byte SHA-256 `D953AD52EC9DA7AC487AF42401A638AFC97D05E586C80642FF62BCE27EF80E12`. Matching bytes were verified before implementation. This decision does not authorize live-data mutation.

- Prior draft: `case-management-sky/cases.feature`; 10 IDs were collected and synced before this expansion. Its source path remains `case-management-sky/cases.feature`; the catalog currently contains the prior 10 rows, so the 85 additional eligible source mirrors are not selectable until sync after acceptance.
- Review/execution status: the expanded feature snapshot is drafted and pending review. Offline preflight and catalog sync have not been run after the expansion. No BDD run was made; SKY live behavior remains unconfirmed.
- Live run prerequisites: authorized non-production target; controlled SKY customer and E2E-owned cases; supported SKY CTS/routing and MSP; required role permissions; safe WFM work-order data and cleanup expectations. Keep existing production restrictions and E2E-owned data rules.


### Expanded terminal review batch (pending, 2026-12-14)

- Scope: 86 Cases scenarios in 10 `.feature` files and 9 Survey Template Manager scenarios in one `.feature` file. Each scenario is explicitly listed with its file and SHA-256. The feature content reuses source steps/POMs; the new scenario tag fixes both organization values to SKY. All 95 authored IDs are unique.
- Cases source inventory: 96 scenarios; 11 specifically excluded in the Flow confirmation provenance section; 9 duplicate source outcomes map to retained IDs `TEN_CSK_AAS_E2E_001`, `TEN_CSK_CRT_E2E_001`, `TEN_CSK_CRT_E2E_002`, and `TEN_CSK_CRT_E2E_003`, `TEN_CSK_WFM_E2E_001`, `TEN_CSK_RSL_E2E_001`, `TEN_CSK_CLS_E2E_001`, `TEN_CSK_LST_E2E_001`, and `TEN_CSK_VDT_E2E_001`. The remaining 76 eligible source outcomes receive new `TEN_CSK_*` identities; the two Assign variants, three WFM read-only variants, and close-cancellation variant receive collision-free IDs documented in their feature files.
- SKY-specific data adaptation in the draft: `TEN_CSK_CRT_E2E_004` selects the signed-off SKY `Request > Billing & Payments > Statement of Account` classification and checks the documented `Complex` severity. The source's `Medium` priority assertion is omitted because the CTS matrix makes priority depend on customer segment. The shared POM/step implementation change for this CTS choice remains after review. The module label also needs a small UI capitalization mapping so the sidebar shows the requested `Case Management SKY` instead of title-cased `Case Management Sky`.
- Live BDD is not authorized by this scenario review. The prior browser observation showed the configured tenant Offline / Unavailable; no SKY Entity/CTS/MSP, customer, permissions, routing, survey or WFM result is verified. E2E customer ID, non-production target, and safe mutation state must be checked before execution.
- Expanded feature hashes and per-file scenario IDs are pending below. Do not sync the catalog or claim Hypertest readiness until approval, exact preflight, and catalog sync complete.

#### Expanded snapshot identity - pending review


| Feature path | Scenario IDs | SHA-256 |
| --- | --- | --- |
| `case-management-sky/cases/assignment.feature` (10) | TEN_CSK_VWF_E2E_001, TEN_CSK_ASN_E2E_002, TEN_CSK_ASN_E2E_003, TEN_CSK_UNA_E2E_001, TEN_CSK_TRA_E2E_001, TEN_CSK_TRA_E2E_002, TEN_CSK_TRA_E2E_003, TEN_CSK_CCH_E2E_001, TEN_CSK_SUB_E2E_001, TEN_CSK_PRS_E2E_001 | `F8906AA167DAEAB278D8FDE191B33C1AE3E8C7090917382EA7FF1071838DE5E3` |
| `case-management-sky/cases/bulk.feature` (5) | TEN_CSK_BUL_E2E_001, TEN_CSK_BUL_E2E_002, TEN_CSK_BUL_E2E_003, TEN_CSK_BUL_E2E_004, TEN_CSK_BUL_E2E_005 | `F1301E7466A650DA05824FCB0AF2B8E80770D49A464C72334052738381072B41` |
| `case-management-sky/cases/collaboration.feature` (12) | TEN_CSK_ACT_E2E_001, TEN_CSK_ACT_E2E_002, TEN_CSK_ACT_E2E_003, TEN_CSK_ACT_E2E_004, TEN_CSK_ACT_E2E_005, TEN_CSK_REL_E2E_001, TEN_CSK_REL_E2E_002, TEN_CSK_REL_E2E_003, TEN_CSK_WAT_E2E_001, TEN_CSK_WAT_E2E_002, TEN_CSK_MRG_E2E_001, TEN_CSK_HND_E2E_001 | `01A12C1AE61732A0B70B1724F34749FD15FBB02EE4D69732761D95D27E2EE588` |
| `case-management-sky/cases/communications.feature` (6) | TEN_CSK_FED_E2E_001, TEN_CSK_EML_E2E_001, TEN_CSK_EML_E2E_002, TEN_CSK_EML_E2E_003, TEN_CSK_EML_E2E_004, TEN_CSK_EML_E2E_005 | `96F4A345FC3925883F657BBC388AC665944CAB55077B5E09C43E7073E318A33D` |
| `case-management-sky/cases/create.feature` (3) | TEN_CSK_CRT_E2E_004, TEN_CSK_DUP_E2E_001, TEN_CSK_DUP_E2E_002 | `08CA50BDB3A83E886F6AD743E4515802DB3D4FD876438BC6ABCAC33F8B54F6FE` |
| `case-management-sky/cases/editing.feature` (6) | TEN_CSK_EDT_E2E_001, TEN_CSK_EDT_E2E_002, TEN_CSK_ECT_E2E_001, TEN_CSK_ECT_E2E_002, TEN_CSK_CCT_E2E_001, TEN_CSK_CCT_E2E_002 | `0BAE7E67D2CA1A8C120C751D2B18871DF7C303ADFF96B1AF3898971402BF03BD` |
| `case-management-sky/cases/integrations.feature` (4) | TEN_CSK_WFM_E2E_002, TEN_CSK_WFM_E2E_003, TEN_CSK_WFM_E2E_004, TEN_CSK_MSI_E2E_001 | `6BF7E4D8BE9F4B498346C2332E3D9605A48DB2C23C25FE3173CF8A4299AD2528` |
| `case-management-sky/cases/lifecycle.feature` (14) | TEN_CSK_STT_E2E_001, TEN_CSK_PND_E2E_001, TEN_CSK_PND_E2E_002, TEN_CSK_RSL_E2E_002, TEN_CSK_RSL_E2E_003, TEN_CSK_RSL_E2E_004, TEN_CSK_CLS_E2E_002, TEN_CSK_CAN_E2E_001, TEN_CSK_SLA_E2E_001, TEN_CSK_SLA_E2E_002, TEN_CSK_SLA_E2E_003, TEN_CSK_SLA_E2E_004, TEN_CSK_SLA_E2E_005, TEN_CSK_REO_E2E_001 | `4DF0A458AB4D6F0EDB062816746C53D3D20A9322E44A8AB7754F43C793558606` |
| `case-management-sky/cases/list-and-detail.feature` (16) | TEN_CSK_LST_E2E_002, TEN_CSK_LST_E2E_003, TEN_CSK_LST_E2E_004, TEN_CSK_LST_E2E_005, TEN_CSK_LST_E2E_006, TEN_CSK_LST_E2E_007, TEN_CSK_LST_E2E_008, TEN_CSK_LST_E2E_009, TEN_CSK_LST_E2E_010, TEN_CSK_LST_E2E_011, TEN_CSK_LST_E2E_012, TEN_CSK_LST_E2E_013, TEN_CSK_LST_E2E_014, TEN_CSK_LST_E2E_015, TEN_CSK_VDT_E2E_002, TEN_CSK_VDT_E2E_003 | `865C630DB5557BB37E30896DB7B90EFCFB8BD37CDFFA875AFD8ED4EF44F6B9C9` |
| `case-management-sky/cases.feature` (10) | TEN_CSK_CRT_E2E_001, TEN_CSK_CRT_E2E_002, TEN_CSK_CRT_E2E_003, TEN_CSK_LST_E2E_001, TEN_CSK_VDT_E2E_001, TEN_CSK_ASN_E2E_001, TEN_CSK_AAS_E2E_001, TEN_CSK_RSL_E2E_001, TEN_CSK_CLS_E2E_001, TEN_CSK_WFM_E2E_001 | `E1F064C099B908256773A76862110C2C6D587D043A6B66F5086016203438CC45` |
| `case-management-sky/survey-template-manager.feature` (9) | TEN_CSK_STM_LST_E2E_001, TEN_CSK_STM_LST_E2E_002, TEN_CSK_STM_LST_E2E_003, TEN_CSK_STM_LST_E2E_004, TEN_CSK_STM_LST_E2E_005, TEN_CSK_STM_CRT_E2E_001, TEN_CSK_STM_EDT_E2E_001, TEN_CSK_STM_DEL_E2E_001, TEN_CSK_STM_RPT_E2E_001 | `B6A76E4DAF0AE3EC432C0F00553DEC147076BF0383FECF80ABCB5C14F838E891` |

### E54 - authenticated SKY tenant spot check - 2026-12-14

- Target: configured STT1 host; authenticated with the local SKY credentials. The home page and Cases list opened, but the tenant status indicator showed Offline / Unavailable. No case was created, submitted, assigned, changed, or otherwise mutated.
- The Create New Case dialog opened read-only. Its Main Entity default was `Sky Cable`, not `SKY`; Case Template defaulted to `Trouble Case`. This corrects the earlier `@entity-sky` assumption: `SKY` is the Organization context, while the actual Entity label is `Sky Cable`.
- The Case list and dialog were accessible despite the Offline indicator. CTS, customer-specific values, Organization switching, and WFM MSP choices were not verified. No assumption that literal MSP `SKY` is a selectable value should be used until observed in the WFM dialog.
- Recommended focused carry-over (not an all-feature mirror): create case with selected organization/entity context and verify Entity `Sky Cable`; required-field validation; SKY CTS `Request > Billing & Payments > Statement of Account` and expected severity from the signed-off workbook; duplicate warning; list search and open exact case; assign/route an E2E-owned case; classification edit using a valid Sky Cable CTS; resolve and close E2E-owned cases. Add one SKY-specific DOCSIS + SKY TV case only if the actual CMS form supports the scenario's required product/CTS. Keep WFM endorsement as conditional until its actual MSP option and safe work-order inputs are observed. Exclude broad generic bulk, survey CRUD/report, and redundant list/pipeline variants from the initial SKY module because they do not establish the organization/entity-specific contract.
- The form was closed by closing the owned browser session; no submit action occurred. CLI-created snapshots and console log from this session were removed after use. No BDD scenario, preflight, or catalog sync was run.

### E55 - revised smoke-only scope decision - 2026-12-14

- User decision: use every `@smoke` scenario from the existing Case Management / Cases source; reuse the source CTS unchanged. Entity is the actual tenant option `Sky Cable`; SKY is the Organization context. Do not derive a new CTS assertion from the spreadsheets.
- Source inventory: 31 smoke scenarios. Carry forward 24 smoke scenarios whose channel/data prerequisites are supported by the current SKY scope:
  - Assignment/routing: `TEN_CAS_ASN_E2E_001`, `TEN_CAS_ASN_E2E_002`, `TEN_CAS_UNA_E2E_001`, `TEN_CAS_TRA_E2E_003`, `TEN_CAS_AAS_E2E_001`, `TEN_CAS_SUB_E2E_001`.
  - Case collaboration: `TEN_CAS_REL_E2E_003`, `TEN_CAS_WAT_E2E_001`, `TEN_CAS_WAT_E2E_002`, `TEN_CAS_MRG_E2E_001`, `TEN_CAS_HND_E2E_001`.
  - Create/edit: `TEN_CAS_CRT_E2E_001`, `TEN_CAS_EDT_E2E_001`, `TEN_CAS_ECT_E2E_002`, `TEN_CAS_CCT_E2E_002`.
  - Integrations: `TEN_CAS_WFM_E2E_004`, `TEN_CAS_MSI_E2E_001`.
  - Lifecycle: `TEN_CAS_STT_E2E_001`, `TEN_CAS_PND_E2E_002`, `TEN_CAS_RSL_E2E_002`, `TEN_CAS_CLS_E2E_002`, `TEN_CAS_REO_E2E_001`.
  - Read: `TEN_CAS_LST_E2E_001`, `TEN_CAS_VDT_E2E_001`.
- Defer 7 smoke scenarios: `TEN_CAS_CCH_E2E_002` needs an Enterprise parent with non-E2E ownership; `TEN_CAS_EML_E2E_005` plus `TEN_CAS_INB_E2E_001` and `TEN_CAS_INB_E2E_002` depend on SKY mail channels still pending; `TEN_CAS_LIV_E2E_001` and `TEN_CAS_CAN_E2E_002` need the undefined SKY live-chat integration; `TEN_CAS_IVR_E2E_001` needs the unconfigured SKY IVR integration. These are channel/data prerequisites, not a judgement that the source scenarios are unimportant.
- Keep WFM endorsement in the 24 as a candidate smoke scenario; actual MSP options and safe work-order details remain unverified because the tenant reports Offline / Unavailable. Do not claim runnable until the actual WFM form and authorized test data are checked.
- This decision supersedes the 95-scenario mirror and SKY-specific CTS draft above. The current feature files have not yet been rewritten to this exact 24-scenario batch; the earlier snapshot is not approved. Next: prepare the 24-scenario Gherkin snapshot with source CTS unchanged and exact Entity/Organization handling, then request review before code/preflight/catalog sync.

### E56 - final smoke batch snapshot prepared - 2026-12-14

- Correction to E55 count: the actual staged source-tag extraction yields **25** applicable `@smoke` Cases scenarios (not 24), all with unique `TEN_CSK_*` IDs. No smoke scenario was intentionally omitted from the copied, relevant candidate set. The seven deferred IDs remain as listed in E55.
- Exact candidate batch is now only `case-management-sky/cases.feature`; it contains the 25 IDs enumerated in the file. The inherited feature tag is `@organization-sky`; implementation must scope `e2eEntity()` to actual option `Sky Cable` and MSP to the user-requested SKY context. CTS scenarios retain source CMS behavior; the workbook-specific SKY Statement of Account draft was removed.
- The previous 95-scenario feature snapshot and sibling Survey Template Manager batch were removed from the active feature draft. This current 25-scenario snapshot had not been implemented, preflighted, synced to the catalog, or run when it was presented for review.

#### Exact smoke batch identity

- Feature: `case-management-sky/cases.feature`
- IDs (25): `TEN_CSK_CRT_E2E_001`, `TEN_CSK_LST_E2E_001`, `TEN_CSK_VDT_E2E_001`, `TEN_CSK_ASN_E2E_001`, `TEN_CSK_AAS_E2E_001`, `TEN_CSK_CLS_E2E_001`, `TEN_CSK_WFM_E2E_001`, `TEN_CSK_ASN_E2E_002`, `TEN_CSK_ASN_E2E_003`, `TEN_CSK_UNA_E2E_001`, `TEN_CSK_TRA_E2E_003`, `TEN_CSK_SUB_E2E_001`, `TEN_CSK_REL_E2E_003`, `TEN_CSK_WAT_E2E_001`, `TEN_CSK_WAT_E2E_002`, `TEN_CSK_MRG_E2E_001`, `TEN_CSK_HND_E2E_001`, `TEN_CSK_EDT_E2E_001`, `TEN_CSK_ECT_E2E_002`, `TEN_CSK_CCT_E2E_002`, `TEN_CSK_MSI_E2E_001`, `TEN_CSK_STT_E2E_001`, `TEN_CSK_PND_E2E_002`, `TEN_CSK_RSL_E2E_002`, `TEN_CSK_REO_E2E_001`.
- SHA-256: `501A4FC86E53EBA07FE637679B83A376CBE1D6F6F2E31957922C17544314D3EF`

#### Terminal scenario review

- State: manually accepted for implementation on 2026-12-14; reviewer identity not recorded. The user explicitly replied, “aku setuju, lanjut kerjakan hingga selesai”.
- The complete current feature bytes were rehashed after acceptance on 2026-12-14 and match the reviewed snapshot exactly: `501A4FC86E53EBA07FE637679B83A376CBE1D6F6F2E31957922C17544314D3EF`.
- Scope is limited to these 25 source CMS smoke scenarios, retaining their existing CTS and steps. SKY is the Organization, and `Sky Cable` is the observed Main Entity. This review does not grant live-data execution approval.

### E57 - SKY shared-code implementation and offline preflight - 2026-12-14

- The accepted feature bytes remain unchanged at SHA-256 `501A4FC86E53EBA07FE637679B83A376CBE1D6F6F2E31957922C17544314D3EF`.
- `@organization-sky` now scopes the shared CMS page objects to Main Entity `Sky Cable` and MSP `SKY`. The Hypertest Variables panel exposes a separate SKY username/password fields, with the password masked. The runner requires SKY credentials for SKY selections, default credentials for other selections, and both for mixed selections. Direct full BDD runs use separate authenticated projects and storage-state files.
- Reused the shared CMS bindings and page objects. Offline preflight completed E2E TypeScript checking, BDD generation, and collection for all 25 IDs; each collected exactly once under `bdd-chromium-sky`. No tenant login or BDD scenario was run.
- `TEN_CSK_MSI_E2E_001` is bound but deliberately skips until a Mass Issue template and exact E2E-owned area-wide issue selector are verified. Latest available evidence E31 found only Trouble Case; the issue integration remains unknown.
- `TEN_CSK_REO_E2E_001` is bound but deliberately skips before resolving a case because the controlled customer-feedback sender/reply path for reopening is not verified. No notification or case update is sent by this scenario in its current state.
- WFM endorsement remains conditionally runnable: actual SKY MSP choices and safe work-order inputs are unverified while STT1 reports Offline / Unavailable. Resolution outcome/timestamp/detail and activity success locators are also not live-verified; the approved assertions are draft until STT1 is available.
- The API is not currently running in this checkout. Restart Hypertest to synchronize the new module into its local catalog, then enter the SKY credentials in Variables for this browser tab before running.

### E58 - ready-to-run smoke scope - 2026-12-14

- At the user?s direction, deferred `TEN_CSK_MSI_E2E_001` and `TEN_CSK_REO_E2E_001` because their implementations intentionally stop on unverified prerequisites. The remaining 23 scenarios retain the previously accepted content and IDs.
- Current feature SHA-256: `CFBEA74044F8614C58A6BA2C885F4CEB5CB805417C5A0400FBCAC9BCCFF66363`. This scope reduction supersedes the 25-scenario batch above. WFM and resolution locators remain unverified against the tenant.

### E59 - SKY create failure diagnosis

- The reported create run exposed the exact CTS option without the entity prefix. The shared locator now accepts the exact classification with or without that prefix.
- An isolated retry selected the intended CTS and showed SKY's available outcome `Normal parameters`; the ordinary CMS outcome `Normal parameters but No Browsing` was absent. SKY now selects its observed outcome while preserving the ordinary CMS choice.
- A subsequent isolated retry stopped before CTS selection: the customer lookup request remained pending for 30 seconds and the tenant showed Offline. Neither retry submitted a case. Final E2E typecheck and exact scenario collection passed; the corrected full journey remains unverified pending a responsive customer lookup.
#### Terminal scenario review — Resolve Case success assertion

- Manually accepted 2026-12-15 by user (identity not recorded), for `TEN_CSK_RSL_E2E_002`, `e2e/tests/bdd/features/case-management-sky/cases.feature:148`, SHA-256 `84E2FCCBF7807C1D80914A9044AE0ADDF8DCE0D7F41A0D828BEE69241D`; decision: "pokonya aku setuju, terapkan ya!".
- Requested change replaces the resolved status, selected outcome, timestamp and activity assertions with visibility of the Resolve Case success dialog. The success dialog's exact locator and live result remain unverified. After acceptance, implement its step and run preflight; live execution requires a safe E2E-owned target and notification scope.
# WFM endorsement investigation — 2026-12-15

- STT1, SKY account: a read-only replay on an E2E-owned In Progress case with the specified classification opened Work Orders, observed its empty state, opened the workflow menu, dismissed it with Escape, reopened it and selected `Endorsement To WFM`. The `Endorse to WFM` dialog appeared with the Work Orders drawer still open. Parent MSP and Endorse to MSP offered `SKY`; the work order type menu offered `Broadband Repair`. No endorsement was submitted. The original run's error and exact checkout revision were not available, so this observation does not identify its failure. The next step is to inspect its completed error and matching diagnostics before changing the action.
- Follow-up on STT1: the exact SKY BDD run reproduced a failure waiting for the endorsement dialog after the menu click. A rapid browser replay reproduced it; waiting for `#workflow-actions-dropdown-list` to detach after Escape allowed the dialog to open. The shared permission check now waits for detachment. A subsequent isolated BDD run reached the dialog, but its body did not render the Parent MSP control within 30 seconds; the trace showed the form assets loaded while customer-detail and billing-history requests remained pending. The relationship to the missing form is unconfirmed. No submission or work order was observed in either run. Preflight collected the SKY and regular Cases instances and passed types and bindings; neither full scenario passed against this change.
- Subsequent STT1 browser inspection opened the SKY form and filled the configured MSP choices, Broadband Repair, landmark, dummy Philippine phone and None permits; Submit was enabled. The form was not submitted. A further isolated SKY BDD run timed out navigating to the Cases list before reaching the case or making a submission. Full end-to-end verification remains pending.

### Assignment investigation — 2026-12-15

- Terminal `playwright-cli` on STT1 with the SKY account: the Open pipeline search for `E2E` returned one row whose Case Number, Customer No and E2E-prefixed Subject satisfied the current candidate predicate. Its detail showed Open and no assigned agent. The earlier run's candidate timeout did not reproduce under these current data conditions; its overwritten trace does not establish why the earlier row was rejected.
- On that E2E-owned case, a single Assign to Me confirmation displayed the success dialog identifying the same case. This was a manual CLI exercise of the scenario's business actions, not a Playwright BDD execution or official result; assignment changed the case. The original candidate is no longer in the unassigned state. Exact post-change automated verification remains pending.
- Later read-only recheck on 2026-12-15 using the SKY account in STT1: the Open pipeline search returned one visible row with an E2E-prefixed subject, case number and customer reference. Opening it confirmed matching identity, customer and subject, workflow status Open and an empty Agent. No assignment action was performed in this recheck. The current availability is a point-in-time observation, not a BDD result.

### WFM classification review — 2026-12-16

- Accepted terminal scenario review on 2026-12-16: user explicitly agreed to `TEN_CSK_WFM_E2E_001`, `e2e/tests/bdd/features/case-management-sky/cases.feature`, SHA-256 `90885F3F98356ECC7DD071DDDA644AA8A983C62A8DD20A71D43799AD0D9AF5D1`; the unchanged digest was verified. The change accepts Complaint > Service regardless of subtype; other preconditions and outcomes remain unchanged.
- Read-only STT1 SKY Assigned to Me search returned one E2E-owned In Progress case with a customer reference and Complaint > Service > Browsing Concerns. No WFM action was performed. After review, update the SKY step and selection without changing the regular Cases scenario; verify bindings and safety before any live run.
- Implemented the SKY classification change after acceptance; the regular Cases scenario retains its exact subtype. The focused selection regression passed and preflight collected both WFM scenarios with types and bindings passing. Live verification remains pending: another Playwright test process was active, and the available case's WFM effects and cleanup have not been verified.

### Duplicate warning import review — 2026-12-16

- Pending terminal scenario review: `cases/create.feature`, SHA-256 `C85E0B482FE8A1ECBA40B932FCA0333EFF08B925541142B873FF391F10FE1E03`; IDs `TEN_CSK_DUP_E2E_001` and `TEN_CSK_DUP_E2E_002`. This replaces the missing create.feature portion of the earlier pending expanded snapshot, not an accepted review.
- Mirrors `TEN_CAS_DUP_E2E_001` and `002`: view the exact existing case without creating the attempted subject, or return to the populated form without creation. Residence observations E13/E16 support these branches; SKY behavior is unverified.
- Before implementation, obtain explicit acceptance of these exact bytes. Then adapt and verify the SKY Statement of Account CTS path and shared bindings, run exact preflight, and assess controlled SKY customer data and live mutation safety separately. No live run or catalog sync was performed.

### Create duplicate case review — 2026-12-16

- User clarified the scope: actually create a second case using the same customer and CTS as the create-case scenario. This replaces the preceding pending warning-only draft; its hash and proposed review are superseded. The earlier 001/002 IDs remain reserved for the warning branches.
- Pending review: `cases/create.feature`, `TEN_CSK_DUP_E2E_003`, SHA-256 `862E155E9DB6961B1F228A0F9A2B4C28DDD50549773A4662E7634B98EAEAC837`. The first case uses the create-case classification (`Complaint > Service > No Connection` in the current shared implementation); the second uses the same customer and exact CTS. Assert distinct case identity and Possible Duplicate on the first case.
- Residence merge setup evidence from 2026-12-09 supports creation and Possible Duplicate for a same-customer, same-CTS pair, but used a different CTS; SKY behavior and this specific classification remain unverified. The create helper currently guards against an active case of its CTS, so implementation must safely handle this prerequisite and independently verify both records. Cases persist; notification effects and cleanup are unverified. No BDD execution or preflight was performed.
- Next: obtain acceptance of the exact scenario snapshot, implement shared steps safely for SKY, check exact collection, and separately resolve controlled data and live execution authorization.

#### Terminal scenario review

- Manual acceptance, 2026-12-16; reviewer identity not recorded. The user corrected the requested scope and explicitly requested import of `TEN_CSK_DUP_E2E_001` and `TEN_CSK_DUP_E2E_002`, the two previously presented warning scenarios. Restored complete file `e2e/tests/bdd/features/case-management-sky/cases/create.feature` has the originally presented SHA-256 `C85E0B482FE8A1ECBA40B932FCA0333EFF08B925541142B873FF391F10FE1E03`. The intervening 003 proposal is rejected and not present.
- Implementation gap: shared `prepareDuplicate` hardcodes Residence `Request > Billing & Payments > Billing Documents`, including its outcome. SKY matrix identifies a different Statement of Account path, but tenant CTS and outcome are unverified. Do not claim these steps work in SKY or submit a case on this assumption. Adapt and verify the SKY-specific path before execution.
- Offline preflight deferred: a Playwright test server is active; avoid concurrent BDD generation. No live test or catalog sync performed. Live data and mutation safety remain separate from scenario acceptance.

### Duplicate SKY implementation — 2026-12-16

- The shared duplicate setup selects an active E2E-owned case for the configured SKY customer with `Complaint > Service > No Connection` and reuses that exact classification and observed SKY outcome `Normal parameters` in the create form. Regular Cases retains Billing Documents and Statement of Account. E59 records the SKY form selection and outcome; duplicate warning behavior itself is unverified in SKY.
- Focused classification test passed and E2E TypeScript check passed. Exact BDD preflight and live runs remain pending because a Playwright test-server was active; no concurrent BDD generation was attempted. The root Biome configuration ignores these E2E files.
- Prior Residence observation recorded an actual second case after same-customer/CTS submission, so a live run may create a persistent E2E case and trigger notifications. A separate scoped live-data decision was requested; no live submission was made. A matching active E2E-owned SKY case for the configured customer and classification is a prerequisite; otherwise the existing prerequisite handler skips.
- Continuation: user requested readiness in Hypertest without live execution. Exact preflight passed E2E types and bindings and collected `TEN_CSK_DUP_E2E_001` and `002` once each in `bdd-chromium-sky` from `case-management-sky/cases/create.feature`. Preflight used its dedicated temporary generation directory; no Hypertest BDD run was active. Catalog sync stored 483 scenarios, and the database catalog contains both IDs with their expected source lines. No live BDD was run. An active owned case matching the configured SKY customer and No Connection CTS is required; observed SKY duplicate-warning behavior remains unverified.
- 2026-12-16: At the user's request, moved the unchanged approved duplicate scenarios into the existing `case-management-sky/cases.feature` and removed the separate `cases/create.feature`. Inherited `@organization-sky`, IDs, tags and steps remain unchanged. Current complete feature SHA-256: `17C49053E84C27E597FC38F18E098E2CA18E4088A1BF57FA50B64417F951B709`. Exact preflight passed and collected each ID once in `bdd-chromium-sky` at lines 156 and 165; catalog sync stored 483 scenarios. No live BDD was run.

### Edit CTS investigation — 2026-12-16

- STT1 SKY, `TEN_CSK_ECT_E2E_002`: Hypertest recorded a failure in the Given step. A terminal `playwright-cli` replay on an E2E-owned In Progress case showed that the picker has accessible name `Case Sub-type`; the current value is the button text. The choices are in the `case_sub_type_id options` menu. The first alternative brought up Possible Duplicate Case. Go Back & Edit allowed the next alternative to reach Confirm CTS Changes, Manual Routing and Apply Changes Confirmation without saving.
- The first isolated BDD run after the locator fix reached When and failed before saving because the open modal hid the case tab from accessible locators. The shared automation checks ownership before opening Edit CTS, scopes dropdowns to their menus, moves past alternatives the UI rejects as duplicates, and verifies the exact case number in the URL before the single Save.
- Final isolated STT1 BDD retry passed (`1/1`, `bdd-chromium-sky`), including the three CTS fields on the same case after reload. The classification and routing change persists on the E2E case. Exact preflight passed for SKY and regular Cases (`TEN_CAS_ECT_E2E_002`); only SKY was executed live. The isolated run did not update the Hypertest result or upload evidence.

### SKY merge automation investigation — 2026-12-16

- 2026-12-17: The latest stored Hypertest result for `TEN_CSK_MRG_E2E_001` is skipped; its final screenshot still shows an E2E row with source Correspondent Agent. The result JSON does not preserve the skip reason. The current uncommitted filter-wait implementation and regression test were modified after that run; the focused selection tests passed 2/2. A read-only `playwright-cli` session on STT1 loaded the SKY account and case list, but the cases filter request remained pending during inspection, so current qualifying data and the live fix were not verified. No merge was submitted.

- STT1 `TEN_CSK_MRG_E2E_001`: the first isolated run failed in setup after rejecting five active owned masters because the panel contained case buttons, including Possible Duplicate entries. No merge was submitted. The master selection now permits these entries while retaining the explicit duplicate identity, customer, classification, state and confirmation checks before merge.
- 2026-12-16: the reported SKY run created E2E duplicate `HS-161226-650959` but failed while its external feed was empty; a subsequent read-only CLI inspection showed its system interaction had arrived. An isolated retry reached the merge confirmation for this duplicate and master `HS-141226-643946`; the service rejected it with HTTP 409, reporting an already merged case. After handling that specific prerequisite response, an isolated retry recorded the scenario as skipped. No successful merge was observed in these retries.
- The next run failed before case creation because the E2E search displayed cached results without a new filter response. Owned-case selection now waits for rendered matching rows; focused regression checks cover both setup issues.
- Exact preflight passed after the fixes. The final isolated retry passed the one SKY scenario, including the duplicate's closed/merged state and the master's merged interaction after reload. The merge persists on E2E-owned data; no cleanup, catalog update or evidence upload was performed. The first-attempt result remains failed; the pass is a retry.

### SKY handover verification — 2026-12-16

- Exact preflight collected one `TEN_CSK_HND_E2E_001` instance in `bdd-chromium-sky`. Its first live BDD execution passed on STT1 (9.8 seconds), including the saved handover under the current team on the same E2E-owned case after reload.
- A read-only follow-up with `playwright-cli` reopened the case and found one structured handover in Case Notes. The note remains on the E2E case. The isolated execution left Hypertest's stored result and evidence unchanged.

### SKY change customer investigation — 2026-12-16

- In the reported STT1 Hypertest run of `TEN_CSK_CCT_E2E_002`, Given and When passed. Then verified the replacement account number and customer name after reload before timing out on `Billing Address`. The failure snapshot showed Customer Details, Service Address and Customer Billing Details. A read-only `playwright-cli` follow-up on the same case found Billing Address present in the current state and confirmed one visible, populated Account Number and Customer Name in the Customer Details panel.
- The shared change-customer assertion now checks the exact case and the replacement identity in Customer Details after reloading. Exact preflight collected `TEN_CSK_CCT_E2E_002` and `TEN_CAS_CCT_E2E_002` once each. The live rerun is pending a configured authorized second SKY test customer in the terminal environment. The browser follow-up submitted no changes.

- 2026-12-16, STT1, SKY account: read-only investigation of TEN_CSK_REL_E2E_003 found three rendered In Progress search results matching the configured SKY customer and E2E subject. The first selected case opened, but its case tabs displayed an error and retry did not restore the Related Case drawer; existing relationships could not be checked. No relation was saved and this observation does not identify the historical run's skip reason.

- 2026-12-16, STT1, SKY account: exact Given-selection replay after clearing saved filters, choosing In Progress, and searching E2E rendered 13 E2E-subject rows. Zero matched the configured SKY customer number. selectOwnedCase therefore raises No active E2E-owned case for the configured customer was found. before prepareOwnedPair checks for a second case or opens detail. This explains the observed skip at the list. No case was opened or changed.

- 2026-12-16: Updated TEN_CSK_REL_E2E_003 setup to select any two distinct E2E-subject cases with a non-empty customer reference in In Progress; it no longer reads or matches E2E_SKY_CASE_CUSTOMER_ID. The focused regression with a different configured customer passed, and exact preflight collected one instance in bdd-chromium-sky. The live scenario was not rerun; its When step creates a persistent relation between cases.

### SKY WFM endorsement investigation — 2026-12-16

- Follow-up: user reported the Case Flag changes asynchronously after endorsement. The shared flag assertion now retries the displayed value for up to 60 seconds on the selected case. A local browser regression reproduced an initially absent flag and passed after the change. Exact preflight and live execution remain pending because another BDD runner or generation process was active; no new work order was submitted for this repair.

- The reported run failed while searching for configured `SKY Cable`: the form and its exact option displayed `Sky Cable`, including both already-selected MSP fields. The shared selector now matches the complete configured name without case sensitivity; a local browser regression checks an already-selected value and a menu choice against a longer similarly named option.
- One isolated STT1 retry passed the MSP fields and reached Submit. The WFM endorsement POST returned HTTP 404 `No Record Found`; the success dialog did not appear and no work-order reference was captured. The cause of the service response and the final persisted state remain unverified. No further submission was attempted. The retry did not update Hypertest results or upload evidence; the original failure remains recorded separately.

### Cases parity import review (pending)

- Scope: 96 generated SKY Cases scenarios and the regular Cases merge and pending-reply contract changes. SKY channel, classification-priority and Enterprise child prerequisites remain unverified. The six unimplemented journeys skip in both profiles.
- Source: regular Cases features. Generated SKY IDs and flow tags use the SKY namespace; assignment, close, resolution and WFM IDs are explicitly mapped in the generator. The SKY Enterprise child scenario does not inherit the regular STT1 bypass.
- Full preflight collected 635 tagged instances. No live scenario was run for this snapshot.

#### Terminal scenario review

- Pending manual review of the complete feature changes. Generated feature SHA-256 values follow. No acceptance has been recorded.

- `e2e/tests/bdd/features/case-management-sky/cases/assignment.feature` SHA-256 `BCD3A4E339505B16B11D496EE75AD0B29CDD2CC4F4084942411E8126F57A9355`
- `e2e/tests/bdd/features/case-management-sky/cases/bulk.feature` SHA-256 `5C3018EB551A3C64EC853E4341785C1E34CC6D2D8ABCA720D4C64D14C2B90B67`
- `e2e/tests/bdd/features/case-management-sky/cases/collaboration.feature` SHA-256 `E6FDC5C11C2F3B8464501B56D2F27ABF579597C13BF7D9DF486D9F4E70E48075`
- `e2e/tests/bdd/features/case-management-sky/cases/communications.feature` SHA-256 `BC0B87CD1BB4049C12059E88B4F8BF0BCEE76766131FAC330E7A0D34939A0665`
- `e2e/tests/bdd/features/case-management-sky/cases/create.feature` SHA-256 `7C3D1F850D9E9C117AE4090E8BCB188DFADE14D01634167D43A1034EAC1EAFFB`
- `e2e/tests/bdd/features/case-management-sky/cases/editing.feature` SHA-256 `D51AF68466549778AE77F3F3D32D7C837F3E48291A2AE96914A921B905681CCF`
- `e2e/tests/bdd/features/case-management-sky/cases/integrations.feature` SHA-256 `75D7C564786F073197716AA9800A688F3564540202008FE1FB9684354BFB9B7F`
- `e2e/tests/bdd/features/case-management-sky/cases/lifecycle.feature` SHA-256 `EE1AB3030259B9D1970E76AE8B39E9FA69824D876B5C3F682F1A1BF8F769CC29`
- `e2e/tests/bdd/features/case-management-sky/cases/list-and-detail.feature` SHA-256 `53F5E1520ED37E05C8B222B88284F1962618EB002396EC952FCF692BDC623690`
- `e2e/tests/bdd/features/case-management/cases/collaboration.feature` SHA-256 `D473A7EA701D8262DF9811D412938548489802538A8EFA33FCB086CDDDEF3C35`
- `e2e/tests/bdd/features/case-management/cases/lifecycle.feature` SHA-256 `82C018565475BAA0F7AC5F18FEC8027A647E2BFC37B04AB2CCD7361F0D309197`
