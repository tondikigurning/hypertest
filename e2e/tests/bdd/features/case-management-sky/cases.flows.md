# Case Management SKY / Cases flows

## Flows

| Flow ID | Goal | Feature | Status |
| --- | --- | --- | --- |
| TEN_CSK_ASSIGN_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_AUTO_ASSIGN_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_CASE_RELATION_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_CHANGE_CUSTOMER_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_CLOSE_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_CREATE_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_EDIT_CASE_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_EDIT_CTS_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_ENDORSE_WFM_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_HANDOVER_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_LIST_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_MASS_ISSUE_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_MERGE_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_PENDING_REPLY_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_REOPEN_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_RESOLVE_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_START_TICKET_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_SUBMIT_DEPARTMENT_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_TRANSFER_AGENT_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_UNASSIGN_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_VIEW_DETAIL_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |
| TEN_CSK_WATCHERS_FLOW | CMS smoke flow under Organization SKY / Entity Sky Cable | case-management-sky/cases.feature | pending |

## Gaps

- CMS source smoke outcomes are reused with their existing CTS. Organization context is SKY; actual Main Entity observed in the tenant create form is Sky Cable.
- WFM MSP option and safe work-order values remain unverified; STT1 showed Offline / Unavailable.
- Mass Issue Case and the E2E-owned area-wide issue selector remain unverified, so `TEN_CSK_MSI_E2E_001` skips without creating a case.
- The controlled customer-feedback sender and reply path needed to reopen a resolved case remain unverified, so `TEN_CSK_REO_E2E_001` skips before resolving or sending.
- Seven source smoke scenarios remain deferred because SKY channel or required seed-data prerequisites are not established; see the Cases exploration record.
