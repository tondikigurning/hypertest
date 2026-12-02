# Message Templates flows

## Flows

| Flow | Outcome | Feature | Status |
| --- | --- | --- | --- |
| `TEN_MTP_LIST_FLOW` | Open the list and find templates through search, filters, sorting and pagination. | `system-settings/message-templates.feature` | written |
| `TEN_MTP_VIEW_DETAIL_FLOW` | Inspect template details and preview. | `system-settings/message-templates.feature` | written |
| `TEN_MTP_TABLE_SETTINGS_FLOW` | Load saved views and adjust table preferences. | `system-settings/message-templates.feature` | written |
| `TEN_MTP_CREATE_FLOW` | Create and verify an E2E-owned template. | `system-settings/message-templates.feature` | written |
| `TEN_MTP_RENAME_FLOW` | Rename and verify an E2E-owned template. | `system-settings/message-templates.feature` | written |
| `TEN_MTP_EDIT_CONTENT_FLOW` | Edit and verify an E2E-owned template's content. | `system-settings/message-templates.feature` | written |
| `TEN_MTP_DEFAULT_FLOW` | Assign a default state and verify it. | `system-settings/message-templates.feature` | written |
| `TEN_MTP_DELETE_FLOW` | Delete and verify an E2E-owned non-default template. | `system-settings/message-templates.feature` | written |

## Gaps

- `PRD_MTP_011, PRD_MTP_013-014`: The user reports that a current default cannot be cleared or deleted, but intended default semantics are unresolved. The user deferred these expectations; no product rule or defect ticket was provided. Keep default clearing and deleting a current default out of scenario assertions until the rule is supplied; default assignment and non-default deletion remain in scope.
- `PRD_MTP_003, PRD_MTP_004, PRD_MTP_006-010, PRD_MTP_012`: Sorting order/direction, Preview output, table preference changes, mutation persistence and exact success outcomes have not been verified by a BDD run. Preflight passed, but it does not execute scenarios.
