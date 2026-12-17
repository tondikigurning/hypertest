# SKY Case Management workbook references

- `SKY_UAT` identifies the user's [working copy of the SKY UAT workbook](https://docs.google.com/spreadsheets/d/1Z4nU_-mNgIU2JkAljjCqV11yOGpbyph9McrC2IKXJUE/edit).
- `S2065752395` identifies [CMS Functional (BUR)](https://docs.google.com/spreadsheets/d/1Z4nU_-mNgIU2JkAljjCqV11yOGpbyph9McrC2IKXJUE/edit#gid=2065752395), the source test-definition tab, not the Test Scenarios rollup.
- `S900171006` identifies [WFM SLR](https://docs.google.com/spreadsheets/d/1Z4nU_-mNgIU2JkAljjCqV11yOGpbyph9McrC2IKXJUE/edit#gid=900171006), and `S1960279194` identifies [Notifications](https://docs.google.com/spreadsheets/d/1Z4nU_-mNgIU2JkAljjCqV11yOGpbyph9McrC2IKXJUE/edit#gid=1960279194). The copy's RBAC test steps and expected results are blank; its previously identified references are withheld until those source definitions are restored or clarified.
- `@ref:SKY_UAT.S<sheet-id>.<test-case-id>` identifies a specific workbook test case. The `Automation Test ID` column is populated only on the first row of the owning scenario. Each partial entry includes the test case ID and is separated from other entries by a semicolon. A worksheet cell note explains the coverage gap. The tag is not currently a clickable workbook URL in Hypertest.

| Workbook scenario | Test case | Hypertest automation | Coverage boundary |
| --- | --- | --- | --- |
| CMS005 | CMS005-TC11 | `TEN_CSK_DUP_E2E_001`, `TEN_CSK_DUP_E2E_002` | Same-customer, same-CTS warning and duplicate not saved. Does not verify successful creation with a different CTS. |
| CMS014 | CMS014-TC04 | `TEN_CSK_ECT_E2E_002` | Saves and rechecks the selected CTS. Does not assert the recalculated SLA target. |
| CMS016 | CMS016-TC05 | `TEN_CSK_WFM_E2E_001` | Opens the Work Orders drawer and checks the newly created reference. Does not assert matching status in WFM. |
| CMS017 | CMS017-TC01 | `TEN_CSK_WAT_E2E_001`, `TEN_CSK_WAT_E2E_002` | Both add and verify a watcher; the removal scenario does so as setup. Neither signs in as the watcher or checks Watched by Me access. |
| CMS021 | CMS021-TC05 | `TEN_CSK_REL_E2E_003` | Confirms the second case is linked on the first case after reload. Does not verify the link from the second case. |
| CMS021 | CMS021-TC07 | `TEN_CSK_DUP_E2E_001` | Covers the duplicate-alert branch. Does not verify the outage-alert branch. |
| CMS005 | CMS005-TC05 | `TEN_CSK_CRT_E2E_001`, `TEN_CSK_AAS_E2E_001` | Each uses the manual create form and verifies the saved case number. Neither independently inventories the template fields. |
| CMS007 | CMS007-TC03 | `TEN_CSK_AAS_E2E_001` | Checks assignment upon creation. Does not configure triggers or test AUX-to-Available behavior. |
| CMS004 | CMS004-TC01 | `TEN_CSK_LST_E2E_001`, `TEN_CSK_VDT_E2E_001` | Separately search for a case by number and open an identified case. Neither creates a GoFiber request or checks GoFiber source and linked customer. |
| CMS009 | CMS009-TC07 | `TEN_CSK_ASN_E2E_003`, `TEN_CSK_TRA_E2E_003` | One verifies assignment to an eligible agent; the other submits reassignment and checks a success dialog. Neither establishes supervisor, L1/L2 routing or Activities logging; transfer does not verify the reassignment persisted. |
| CMS018 | CMS018-TC03 | `TEN_CSK_HND_E2E_001` | Saves and reloads a case note under the current team; does not verify the displayed author or time. |
| CMS010 | CMS010-TC24 | `TEN_CSK_CCT_E2E_002` | Verifies the customer panel links the selected SKY profile after changing the customer, not the initial link at ticket creation. |
| CMS014 | CMS014-TC02 | `TEN_CSK_ECT_E2E_002` | Verifies the updated CTS persists after reopening. Does not verify the before and after summaries. |
| CMS015 | CMS015-TC01 | `TEN_CSK_SUB_E2E_001` | Checks a confirmation naming the case and selected team after Submit to Team. Does not check the receiving queue or Ticket History. |
| CMS016 | CMS016-TC01 | `TEN_CSK_WFM_E2E_001` | Checks endorsement and creation of the work order. Does not pin No Connection or verify data carried over in WFM Web. |
| CMS020 | CMS020-TC14 | `TEN_CSK_ASN_E2E_002` | Checks Assign to Me confirmation for the current agent. Does not establish supervisor role or check the Assigned to Me list. |
| SLR001 | SLR001-TC01 | `TEN_CSK_WFM_E2E_001` | Checks the endorsement flag and work order reference in CMS. Does not establish the specified FTTH/CTS/outcome combination or verify the work order in WFM Web. |
| NTF001 | NTF001-TC01 | `TEN_CSK_CRT_E2E_001` | Checks the case creation trigger only. Does not assert that an acknowledgement email or SMS is sent. |
| NTF001 | NTF001-TC02 | `TEN_CSK_STT_E2E_001` | Checks the transition to In Progress only. Does not assert any email or SMS. |
| NTF002 | NTF002-TC01 | `TEN_CSK_RSL_E2E_002` | Checks resolution submission and its success dialog only. Does not verify a reloaded Resolved status or any email or SMS. |
| NTF003 | NTF003-TC03 | `TEN_CSK_CLS_E2E_001` | Checks the persisted manual closure only. Does not assert closure email or SMS. |
| NTF004 | NTF004-TC01 | `TEN_CSK_PND_E2E_002` | Checks the persisted Pending Customer Reply transition only. Does not assert email or SMS. |

All listed links are partial. They describe the scope of the automation contract, not complete scenario coverage, a test execution, or a pass result.

## Reviewed without a defensible match

| Hypertest automation | Reason |
| --- | --- |
| `TEN_CSK_UNA_E2E_001` | No manual agent-unassignment equivalent found; automatic queue changes during breaks and work-order unassignment are different. |
| `TEN_CSK_MRG_E2E_001` | Case linking and merging work orders do not exercise merging two CMS cases and retaining interactions on the master. |
| `TEN_CSK_EDT_E2E_001` | CTS-derived subjects and history requirements do not verify editing and persisting the case subject. |
