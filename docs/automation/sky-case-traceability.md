# SKY Case Management workbook references

- `SKY_UAT` identifies the live [SKY CMS/WFM SIT & UAT workbook](https://docs.google.com/spreadsheets/d/1Ht2Yjw-C57ZOdhBFEHdnidrEoUyBwQLXFmfiKKdbnpA/edit?gid=1977680237#gid=1977680237) (`SKY_CMS_WFM_UAT_Test_Cases_v01`), which supersedes the earlier working copy (`1Z4nU_-mNgIU2JkAljjCqV11yOGpbyph9McrC2IKXJUE`).
- `S2065752395` identifies [CMS Functional (BUR)](https://docs.google.com/spreadsheets/d/1Ht2Yjw-C57ZOdhBFEHdnidrEoUyBwQLXFmfiKKdbnpA/edit#gid=2065752395).
- `S900171006` identifies [WFM SLR](https://docs.google.com/spreadsheets/d/1Ht2Yjw-C57ZOdhBFEHdnidrEoUyBwQLXFmfiKKdbnpA/edit#gid=900171006), `S1106471467` identifies [RBAC](https://docs.google.com/spreadsheets/d/1Ht2Yjw-C57ZOdhBFEHdnidrEoUyBwQLXFmfiKKdbnpA/edit#gid=1106471467), and `S1960279194` identifies [Notifications](https://docs.google.com/spreadsheets/d/1Ht2Yjw-C57ZOdhBFEHdnidrEoUyBwQLXFmfiKKdbnpA/edit#gid=1960279194).
- Linking in the Google Sheet uses the single added `X: Automation ID` column together with existing columns (`Q: Test Case Status`, `R: Date Executed`, `S: Tester`, `U: Remarks`, `W: Evidence` / `Evidence (Drive)`), fed by the `Hypertest Results` tab (`https://evidence.qahyperscal.my.id/<env>/latest-results.csv`), as documented in [google-sheets.md](../integrations/google-sheets.md).
- `Pass-counting` rows (unexecuted rows whose linked Hypertest `TEN_CSK_*` scenario(s) verify the core requirement) drive `Test Case Status` (`Q`), `Date Executed` (`R`), `Tester` (`S`), and `Evidence` (`W`) automatically — counting as `Passed` only when **all** linked IDs in `X` pass (`Failed` if any fails, `Not Run` if any is not run or skipped).
- `Partial` rows display live `[Hypertest Partial]` status in `U` (when blank) and evidence links in `W` (when blank) without driving `Q`/`R`/`S`.
- Manually executed rows keep their manual `Q`, `R`, `S`, `U`, and `W` untouched; `X` holds traceability IDs only.

| Workbook scenario | Test case | Hypertest automation | Link mode | Coverage notes / boundaries |
| --- | --- | --- | --- | --- |
| CMS002 | CMS002-TC03 | `TEN_CSK_INB_E2E_001`, `TEN_CSK_INB_E2E_006`, `TEN_CSK_FED_E2E_001` | Manual (`X` only) | Already manually `Passed`. Verifies known-customer inbound email creates case (`Email` source, `System` activity, external `All` email feed); does not verify PDF attachment. |
| CMS002 | CMS002-TC05 | `TEN_CSK_INB_E2E_002`, `TEN_CSK_INB_E2E_003` | Manual (`X` only) | Already manually `Blocked`. Covers unregistered pending case and registered CRM enrichment; requires controlled Gmail test sender setup. |
| CMS003 | CMS003-TC04 | `TEN_CSK_IVR_E2E_001` | Manual (`X` only) | Already manually `Blocked`. Unimplemented (`test.skip`); IVR intake not available on test environment. |
| CMS005 | CMS005-TC01 | `TEN_CSK_LIV_E2E_001` | Partial | Unimplemented (`test.skip`); covers live chat intake rather than manual case creation from live chat. |
| CMS005 | CMS005-TC04 | `TEN_CSK_CRT_E2E_002`, `TEN_CSK_CRT_E2E_001` | **Pass-counting** | `CRT_E2E_002` verifies `Create Case` disabled while required fields (including CTS) are missing; `CRT_E2E_001` verifies saving once valid CTS and required details are filled. Counts `Passed` once both pass. |
| CMS005 | CMS005-TC05 | `TEN_CSK_CRT_E2E_001` | **Pass-counting** | Opens manual Create Case form, fills SKY customer, CTS, and required fields, saves, and verifies the created case number and subject. |
| CMS005 | CMS005-TC11 | `TEN_CSK_DUP_E2E_001`, `TEN_CSK_DUP_E2E_002`, `TEN_CSK_AAS_E2E_001` | **Pass-counting** | `DUP_E2E_001` and `DUP_E2E_002` verify same-customer/same-CTS duplicate warning, link to existing case, and no duplicate saved; `AAS_E2E_001` verifies creating a case with a non-duplicate CTS succeeds without warning. |
| CMS005 | CMS005-TC15 | `TEN_CSK_INB_E2E_004` | Partial | Unimplemented (`test.skip`); does not test multiple SKY mailboxes. |
| CMS007 | CMS007-TC03 | `TEN_CSK_AAS_E2E_001` | Partial | Verifies auto-assignment on creation into `Assigned to Me`; does not configure trigger timing or test AUX-to-Available. |
| CMS009 | CMS009-TC07 | `TEN_CSK_ASN_E2E_003`, `TEN_CSK_TRA_E2E_003` | **Pass-counting** | Runs as SKY supervisor account; `ASN_E2E_003` assigns an Open case to an eligible agent and persists after reload; `TRA_E2E_003` reassigns an assigned case to another eligible agent. |
| CMS009 | CMS009-TC09 | `TEN_CSK_ASN_E2E_003` | **Pass-counting** | Manually assigns a general E2E Open case without setting a Case Owner and verifies the assignment persists after reload. |
| CMS009 | CMS009-TC12 | `TEN_CSK_ASN_E2E_002`, `TEN_CSK_LST_E2E_011` | **Pass-counting** | `ASN_E2E_002` takes an Open case via `Assign to Me`; `LST_E2E_011` verifies the assigned case appears in `Assigned to Me`. Counts `Passed` once both pass. |
| CMS010 | CMS010-TC04 | `TEN_CSK_LST_E2E_003`, `TEN_CSK_LST_E2E_013`, `TEN_CSK_LST_E2E_014`, `TEN_CSK_LST_E2E_001`, `TEN_CSK_LST_E2E_012` | Partial | Covers Status filter (include/exclude), Reset, and search by case number or subject. Does not combine Case Source and Priority filters. |
| CMS010 | CMS010-TC17 | `TEN_CSK_EML_E2E_005` | Partial | Sends outbound customer email and checks email feed/activity; does not isolate RU Tier 2 role or verify customer inbox receipt. |
| CMS010 | CMS010-TC19 | `TEN_CSK_SLA_E2E_001` | **Pass-counting** | Opens SLA Usage History on an active case and verifies total SLA, percentage used, used time, remaining time, and team usage details. |
| CMS010 | CMS010-TC22 | `TEN_CSK_LST_E2E_003`, `TEN_CSK_LST_E2E_014` | Partial | Covers Status = In Progress filter and Reset. Does not combine Priority = High or isolate RU queue. |
| CMS010 | CMS010-TC24 | `TEN_CSK_CRT_E2E_001`, `TEN_CSK_CCT_E2E_002` | **Pass-counting** | `CRT_E2E_001` creates a SKY ticket for the configured customer; `CCT_E2E_002` verifies the linked SKY customer profile and refreshed customer details after reload. |
| CMS012 | CMS012-TC09 | `TEN_CSK_INB_E2E_005` | Partial | Verifies Pending Customer Reply returns to `Open` after unidentified-sender verification reply, not `In Progress` for a known customer. |
| CMS013 | CMS013-TC01 | `TEN_CSK_VDT_E2E_002` | Partial | Verifies Customer Details, Service Address, Billing Address, and Customer Billing Details sections. Does not separately verify Plan & Device sections. |
| CMS014 | CMS014-TC02 | `TEN_CSK_ECT_E2E_002` | Partial | Verifies updated CTS persists after reloading; does not verify before/after summary fields. |
| CMS014 | CMS014-TC04 | `TEN_CSK_ECT_E2E_002` | **Pass-counting** | Reclassifies an E2E case via Edit CTS, completes routing confirmation, reloads, and verifies the new Category, Type, and Sub-Type persist (SLA target recalculation not separately asserted). |
| CMS015 | CMS015-TC01 | `TEN_CSK_SUB_E2E_001` | **Pass-counting** | Submits an In Progress case to an allowed destination team/queue with reason/notes and verifies the transfer confirmation naming the case and destination team. |
| CMS016 | CMS016-TC01 | `TEN_CSK_WFM_E2E_001` | Partial | Checks endorsement and creation of the work order in CMS. Does not verify data carried over in WFM Web. |
| CMS016 | CMS016-TC05 | `TEN_CSK_WFM_E2E_001`, `TEN_CSK_WFM_E2E_003` | **Pass-counting** | Endorses a case (`WFM_E2E_001`) and opens the Work Orders drawer (`WFM_E2E_003`) to verify linked WO reference, status, priority, assignment, and schedule. Counts `Passed` once both pass. |
| CMS017 | CMS017-TC01 | `TEN_CSK_WAT_E2E_001`, `TEN_CSK_WAT_E2E_002` | **Pass-counting** | Adds another eligible agent as watcher (`WAT_E2E_001`), reloads, verifies watcher is listed while assigned owner remains unchanged, and verifies removal (`WAT_E2E_002`). |
| CMS017 | CMS017-TC04 | `TEN_CSK_EML_E2E_005` | Partial | Sends outbound customer email from an E2E case and checks email feed/activity; does not isolate RU Tier 2 role. |
| CMS017 | CMS017-TC06 | `TEN_CSK_SLA_E2E_004` | **Pass-counting** | Opens SLA Usage History on a multi-team case and verifies total/used/remaining SLA plus a separate usage entry for each recorded team. |
| CMS018 | CMS018-TC03 | `TEN_CSK_HND_E2E_001` | **Pass-counting** | Submits a team handover case note, reloads, and verifies the saved note persists under the current team. |
| CMS020 | CMS020-TC13 | `TEN_CSK_EML_E2E_005` | **Pass-counting** | Runs as SKY supervisor account; sends an outbound customer email from an E2E case and verifies the sent message in the email feed and outbound activity log. |
| CMS020 | CMS020-TC14 | `TEN_CSK_ASN_E2E_002`, `TEN_CSK_LST_E2E_011` | **Pass-counting** | Runs as SKY supervisor account; `ASN_E2E_002` assigns an Open case via `Assign to Me` and `LST_E2E_011` verifies it appears in `Assigned to Me`. Counts `Passed` once both pass. |
| CMS021 | CMS021-TC01 | `TEN_CSK_VDT_E2E_003` | **Pass-counting** | Opens a case, views the customer's existing tickets in Ticket History (case number, classification, subject, status, date), and opens another ticket in a separate tab. |
| CMS021 | CMS021-TC03 | `TEN_CSK_CCH_E2E_001`, `TEN_CSK_CCH_E2E_002` | **Pass-counting** | Verifies child case form prefill for parent (`CCH_E2E_001`) and creates a child of an Enterprise parent verifying parent link and Related Case drawer (`CCH_E2E_002`). Counts `Passed` once both pass. |
| CMS021 | CMS021-TC05 | `TEN_CSK_REL_E2E_003` | **Pass-counting** | Links two distinct E2E cases by ticket number, reloads, verifies the relation in Related Case drawer, and confirms both retain their prior statuses. |
| CMS021 | CMS021-TC07 | `TEN_CSK_DUP_E2E_001` | Partial | Covers the duplicate-alert branch on creation. Does not verify the outage-alert branch. |
| CMS022 | CMS022-TC01 | `TEN_CSK_RSL_E2E_002` | Partial | Covers picking Case Outcome and resolving to `Resolved` with timestamp & activity. Does not assert blocking when Resolution Code is empty. |
| CMS022 | CMS022-TC05 | `TEN_CSK_REO_E2E_001` | Partial | Reopens resolved case via customer feedback and verifies `Open` + `Re-Open` flag (currently skips without a controlled SKY feedback channel); does not verify reopening notification email. |
| CMS023 | CMS023-TC01 | `TEN_CSK_RSL_E2E_002`, `TEN_CSK_CLS_E2E_001` | **Pass-counting** | `RSL_E2E_002` resolves a case to `Resolved` (distinct from `Closed`); `CLS_E2E_001` closes a resolved case and confirms status transitions to `Closed`. |
| CMS023 | CMS023-TC02 | `TEN_CSK_CLS_E2E_001` | **Pass-counting** | Closes a resolved case, reloads, verifies `Closed` status, closure timestamp, `Edit Case` absent, no visible `[contenteditable="true"]` inputs, and closure activity. |
| CMS023 | CMS023-TC05 | `TEN_CSK_BUL_E2E_004`, `TEN_CSK_BUL_E2E_005` | Partial | Covers Bulk Close CSV upload validation and action switching, stopping before final submission. |
| CMS024 | CMS024-TC01 | `TEN_CSK_MSI_E2E_001` | Partial | Covers manual Mass Issue Case creation. Does not cover automatic NIAP outage creation. |
| CMS027 | CMS027-TC01 | `TEN_CSK_SLA_E2E_003`, `TEN_CSK_SLA_E2E_005` | **Pass-counting** | Finds an escalated case in the Escalated pipeline (`SLA_E2E_003`) and verifies a breached escalated case shows >100% SLA used and overdue duration (`SLA_E2E_005`). Counts `Passed` once both pass. |
| CMS027 | CMS027-TC08 | `TEN_CSK_SLA_E2E_005` | Partial | Covers Breached SLA Status filter. Does not cover about-to-breach filter. |
| CMS031 | CMS031-TC01 | `TEN_CSK_ACT_E2E_005` | Manual (`X` only) | Already manually `Passed`. Covers filtering Activities by event type (`ViewedByAgent`) and resetting. |
| CMS031 | CMS031-TC04 | `TEN_CSK_ACT_E2E_001` | Manual (`X` only) | Manually executed steps (`Passed`); opens a case, opens Activities, and verifies the view entry shows the actor and action time. |
| CMS031 | CMS031-TC07 | `TEN_CSK_ACT_E2E_003`, `TEN_CSK_RSL_E2E_002` | Manual (`X` only) | Already manually `Passed`. Verifies status change and resolution events with actor/time in Activities. |
| SLR001 | SLR001-TC01 | `TEN_CSK_WFM_E2E_001` | Partial | Checks endorsement flag and work order reference in CMS. Does not verify the work order in WFM Web. |
| RBAC006 | RBAC006-TC01 | `TEN_CSK_INB_E2E_004` | Manual (`X` only) | Already manually `Blocked`. Unimplemented (`test.skip`). |
| RBAC006 | RBAC006-TC02 | `TEN_CSK_IVR_E2E_001` | Manual (`X` only) | Already manually `Blocked`. Unimplemented (`test.skip`). |
| RBAC006 | RBAC006-TC13 | `TEN_CSK_ASN_E2E_003` | Manual (`X` only) | Already manually `Passed`. Assigns Open case to eligible agent & verifies persistence. |
| RBAC006 | RBAC006-TC22 | `TEN_CSK_AAS_E2E_001` | Manual (`X` only) | Already manually `Passed`. Manually creates a SKY case and verifies `Assigned` status and `Assigned to Me` visibility. |
| RBAC007 | RBAC007-TC10 | `TEN_CSK_SUB_E2E_001` | Manual (`X` only) | Already manually `Passed`. Verifies Submit to allowed department confirmation dialog. |
| RBAC007 | RBAC007-TC11 | `TEN_CSK_PRS_E2E_001` | Manual (`X` only) | Already manually `Passed`. Exercises `Previous` workflow action on assigned In Progress case. |
| RBAC011 | RBAC011-TC01 | `TEN_CSK_ASN_E2E_002`, `TEN_CSK_LST_E2E_011` | Partial | Verifies `Assign to Me` and `Assigned to Me` visibility for current SKY user; does not specifically test outside-CTS RU grab. |
| RBAC011 | RBAC011-TC02 | `TEN_CSK_STT_E2E_001`, `TEN_CSK_HND_E2E_001` | Partial | Covers starting the case (`In Progress`) and saving a case note; does not isolate grab history entry. |
| NTF001 | NTF001-TC01 | `TEN_CSK_INB_E2E_007` | Partial | Verifies acknowledgement email appears in Mailpit on inbound email case creation; does not assert exact template text, `noreply@mysky.com.ph` sender, or SMS. |

## Reviewed without a defensible match

| Hypertest automation | Reason |
| --- | --- |
| `TEN_CSK_UNA_E2E_001` | No manual agent-unassignment equivalent found; automatic queue changes during breaks and work-order unassignment are different. |
| `TEN_CSK_MRG_E2E_001` | Case linking and merging work orders do not exercise merging two CMS cases and retaining interactions on the master. |
| `TEN_CSK_EDT_E2E_001`, `TEN_CSK_EDT_E2E_002` | CTS-derived subjects and history requirements do not verify editing and persisting/cancelling the case subject. |
| `TEN_CSK_VWF_E2E_001` | `RBAC007` workflow tests are already manually executed and cover specific multi-tier escalation/return rules rather than generic numbered workflow display. |
| `TEN_CSK_PND_E2E_001`, `TEN_CSK_PND_E2E_002` | `NTF004-TC01` requires verifying SKY email template/sender/SMS notifications on `Pending Customer Reply`, not just the UI status transition. |
