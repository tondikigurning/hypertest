# Case Management SKY / Cases flows

## Flows

| Flow ID | Goal | Feature | Status |
| --- | --- | --- | --- |
| TEN_CSK_LIST_FLOW | Find cases through list, pipelines, search, filter, sort and paging | case-management-sky/cases/list-and-detail.feature | pending |
| TEN_CSK_EXPORT_FLOW | Export permitted case list to registered email | case-management-sky/cases/list-and-detail.feature | pending |
| TEN_CSK_BULK_STATUS_FLOW | Resolve or close cases in bulk from a supplied case-ID file | case-management-sky/cases/bulk.feature | pending |
| TEN_CSK_VIEW_DETAIL_FLOW | Inspect case, customer, billing, address, summary and SLA information | case-management-sky/cases/list-and-detail.feature | pending |
| TEN_CSK_CREATE_FLOW | Manually create and route a case; validate input and cancel safely | case-management-sky/cases/create.feature | pending |
| TEN_CSK_DUPLICATE_FLOW | Decide whether to create or view an existing potential duplicate | case-management-sky/cases/create.feature | pending |
| TEN_CSK_INBOUND_CASE_FLOW | Create and enrich a case from an inbound interaction, including unknown sender reply | case-management-sky/cases/integrations.feature | pending |
| TEN_CSK_MASS_ISSUE_FLOW | Link reports to a confirmed mass issue | case-management-sky/cases/integrations.feature | pending |
| TEN_CSK_CHANGE_CUSTOMER_FLOW | Relink a case and refresh customer data | case-management-sky/cases/editing.feature | pending |
| TEN_CSK_VIEW_FEEDS_FLOW | Read external and internal interaction history for the case origin | case-management-sky/cases/communications.feature | pending |
| TEN_CSK_SEND_EMAIL_FLOW | Send customer email and observe the resulting history and audit | case-management-sky/cases/communications.feature | pending |
| TEN_CSK_LIVE_CHAT_FLOW | Receive and handle a live chat and its alerts | case-management-sky/cases/communications.feature | pending |
| TEN_CSK_IVR_CALL_FLOW | Receive an IVR case, handle call and notes, or observe RNA | case-management-sky/cases/communications.feature | pending |
| TEN_CSK_WATCHERS_FLOW | Add or remove watcher without changing ownership or SLA | case-management-sky/cases/collaboration.feature | pending |
| TEN_CSK_ACTIVITY_FLOW | Inspect immutable activity history with actor and timestamp | case-management-sky/cases/collaboration.feature | pending |
| TEN_CSK_CASE_RELATION_FLOW | Add a case relation and see the related case | case-management-sky/cases/collaboration.feature | pending |
| TEN_CSK_MERGE_FLOW | Consolidate duplicate cases and preserve their interaction history | case-management-sky/cases/collaboration.feature | pending |
| TEN_CSK_KNOWLEDGE_FLOW | Find and read CTS-matched knowledge or see an empty state | case-management-sky/cases/collaboration.feature | pending |
| TEN_CSK_HANDOVER_FLOW | Record and read team handover history | case-management-sky/cases/collaboration.feature | pending |
| TEN_CSK_START_TICKET_FLOW | Start assigned work and begin the team OLA | case-management-sky/cases/lifecycle.feature | pending |
| TEN_CSK_ASSIGN_FLOW | Assign an open case to an agent | case-management-sky/cases/assignment.feature | pending |
| TEN_CSK_UNASSIGN_FLOW | Return an assigned case to its team's open queue | case-management-sky/cases/assignment.feature | pending |
| TEN_CSK_TRANSFER_AGENT_FLOW | Transfer an assigned case to another agent | case-management-sky/cases/assignment.feature | pending |
| TEN_CSK_SUBMIT_DEPARTMENT_FLOW | Transfer or advance/return a case through allowed departments | case-management-sky/cases/assignment.feature | pending |
| TEN_CSK_AUTO_ASSIGN_FLOW | Route and assign by profile, availability and capacity, or retain open queue | case-management-sky/cases/assignment.feature | pending |
| TEN_CSK_PENDING_REPLY_FLOW | Request customer information and freeze timers; return to open on reply | case-management-sky/cases/lifecycle.feature | pending |
| TEN_CSK_RESOLVE_FLOW | Resolve with remarks and notify the customer | case-management-sky/cases/lifecycle.feature | pending |
| TEN_CSK_CLOSE_FLOW | Close a resolved case and preserve a read-only final state | case-management-sky/cases/lifecycle.feature | pending |
| TEN_CSK_REOPEN_FLOW | Reopen or re-engage a resolved case | case-management-sky/cases/lifecycle.feature | pending |
| TEN_CSK_CANCEL_FLOW | Cancel an abandoned chat or IVR case | case-management-sky/cases/lifecycle.feature | pending |
| TEN_CSK_EDIT_CASE_FLOW | Update permitted case fields and observe saved values and audit | case-management-sky/cases/editing.feature | pending |
| TEN_CSK_EDIT_CTS_FLOW | Change classification and apply workflow implications | case-management-sky/cases/editing.feature | pending |
| TEN_CSK_CREATE_CHILD_FLOW | Create an independently tracked child linked to its parent | case-management-sky/cases/assignment.feature | pending |
| TEN_CSK_VIEW_WORKFLOW_FLOW | Inspect the current and possible workflow steps | case-management-sky/cases/assignment.feature | pending |
| TEN_CSK_ENDORSE_WFM_FLOW | Endorse an eligible case and see its linked work order | case-management-sky/cases/integrations.feature | pending |
| TEN_CSK_SLA_ESCALATION_FLOW | Track SLA/OLA health and breach escalation | case-management-sky/cases/lifecycle.feature | pending |

## Gaps

- CMS source smoke outcomes are reused with their existing CTS. Organization context is SKY; actual Main Entity observed in the tenant create form is Sky Cable.
- WFM MSP option and safe work-order values remain unverified; STT1 showed Offline / Unavailable.
- Mass Issue Case and the E2E-owned area-wide issue selector remain unverified, so `TEN_CSK_MSI_E2E_001` skips without creating a case.
- The controlled customer-feedback sender and reply path needed to reopen a resolved case remain unverified, so `TEN_CSK_REO_E2E_001` skips before resolving or sending.
- Seven source smoke scenarios remain deferred because SKY channel or required seed-data prerequisites are not established; see the Cases exploration record.
