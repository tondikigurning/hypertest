# Message Templates exploration

## Scope and sources

- Owner: `system-settings/message-templates`; requested scope: list, search, create, rename, edit content, set default and delete. Read-only table controls found during discovery are also recorded.
- Target: `stt1`, route `/system-settings/message-templates`; authenticated account role unknown.
- References: virtual PRD `docs/prd/system-settings/message-templates.md` had no versions at the start of this pass; unvalidated active Version 1 is now saved pending review. No Message Templates feature or exploration record existed. `S1` is the user's request and report; no separate product specification was supplied.
- Context: the user reports that search, create, rename, content edit, set-default and delete work, except deleting a Default template and clearing its Default state. The intended Default rule and any issue ticket are unknown. No template was created, saved, renamed, edited, defaulted or deleted during this pass.
- Continuation: requested endpoint `/system-settings/message-templates`; PRD discovery is complete and active PRD Version 1 is pending explicit review. Next action after acceptance: `write-e2e-scenarios` for this menu. No flow or scenario IDs have been created.
- Menu code: `MTP` selected for this menu; no `MTP` allocation was found. `TPL` is reserved by the separate Reports / Templates menu, and the existing System Settings / Profanity Settings code is `PRF`.

## Exploration inventory

| Item / branch | Source / PRD IDs | Evidence | Remaining gap / next action |
| --- | --- | --- | --- |
| Navigate from Home through System Settings to Message Templates; inspect the list. | S1; PRD_MTP_001 | MTP-list-01 | The observed authenticated account's role is unknown. No other role was available. |
| Search for a match, no match, and reset the list. | S1; PRD_MTP_002 | MTP-list-01 | Search field scope, case sensitivity and matching rules beyond the observed values are unknown. |
| Apply a Template Name filter. | Discovered in UI; PRD_MTP_003 | MTP-list-01 | Filter combinations and other filter fields were not applied. |
| Inspect and change sort criteria. | Discovered in UI; PRD_MTP_003 | MTP-list-01 | The picker accepted a second criterion, but effective row order and sort direction were not asserted. |
| Open template details and Preview. | Discovered in UI; PRD_MTP_004 | MTP-actions-01 | Details were viewed; Preview was not opened. Copy Link was visible but not used. |
| Load saved views. | Discovered in UI; PRD_MTP_005 | MTP-table-01 | No saved views were available on this account. |
| Inspect table settings. | Discovered in UI; PRD_MTP_006 | MTP-table-01 | Page-size changes, column drag/reorder, hidden-column behavior and persistence were not exercised. |
| Create a template through the wizard. | S1; PRD_MTP_007-008 | MTP-create-01; MTP-user-01 | The wizard was not submitted. User-reported create success lacks saved-state, confirmation-message and refresh evidence. Empty content left the wizard on the content step with no visible validation text; validation intent is unknown. |
| Rename a template. | S1; PRD_MTP_009 | MTP-actions-01; MTP-user-01 | Dialog was cancelled. User reports successful save, but post-save value, message and persistence were not independently checked. |
| Edit saved template content. | S1; PRD_MTP_010 | MTP-actions-01; MTP-user-01 | Dialog was cancelled. User reports successful save, but saved content, preview, message and persistence were not independently checked. |
| Set and clear a template's Default state. | S1; PRD_MTP_011, PRD_MTP_014 | MTP-create-01; MTP-user-01 | Create form exposes a Set as Default switch. The existing Default state was not changed. Product rule for unsetting or replacing a default is pending clarification. |
| Delete a non-default or default template. | S1; PRD_MTP_012-013 | MTP-actions-01; MTP-user-01 | Delete confirmation was cancelled. User reports non-default deletion works and default deletion fails; the confirmed-submit response, exact failure message, resulting state and expected rule remain unknown. |
| Verify template consumers in other menus or platforms. | None supplied | Not attempted | Downstream use/effects were not explored; identify consumer journeys if they belong in this menu's coverage. |

## Evidence

### MTP-user-01 - User-reported outcomes

- Observed: 2026-11-30, user report in the current conversation; not an agent browser observation.
- Context: the user supplied the STT1 Message Templates URL and reported prior exploration of search, create, rename, content edit, set default and delete. Role and exact date of those earlier actions were not supplied.
- Attempt and result: the user reports successful behavior for the listed actions, except they could not delete a Default template and could not set that template's Default state to false. No exact confirmation/error text or post-refresh state was provided.
- Verified locators: none.
- Requests: none supplied.
- Limits / next action: treat these as user-reported actual behavior, not confirmed product intent. Ask what should happen to a current default during delete/unset and request the real ticket if this is a confirmed defect.

### MTP-list-01 - Navigation, list, search, filters and sort

- Observed: 2026-11-30 in the terminal-owned `playwright-cli` session.
- Context: STT1; opened System Settings from Home, then selected Message Templates in its sidebar. The authenticated account role is unknown. The list initially showed 25 rows (1-25 of 25, page size 50) and columns Template Name, Communication Type, Template Type, Domain Type, Default, Created At and Status. Visible row data is intentionally not retained.
- Attempt and result: entering `E2E` in Search returned one E2E-labeled row. Searching `E2E-no-match-qa` showed `No Data Available` and `There are no items to display at this time.` Reset restored the 25-row list. The Add Filters picker offered Communication Type, Created At, Default, Domain Type, Template Name and Template Type. Applying Template Name / Contains All / `E2E` returned one matching row. Sort started at Created At; adding Template Name showed `2 Sorts Applied`; Reset returned the control to `Sort by: Created At`. Load Views displayed `No available saved views found.` Table settings offered page sizes 20, 50, 100 and 200 and showed seven visible columns with no hidden columns.
- Verified locators: `page.getByTestId('system-settings-message-templates-menu-item')` navigated to the menu; `page.getByTestId('filter-search-input')` produced the observed match/no-match results; `page.getByTestId('btn-add-filter')` opened filter selection; `page.getByTestId('filter-option-name')` selected Template Name; `page.getByTestId('btn-add-sort')` and `page.getByTestId('sort-option-name')` added the Template Name sort criterion. These were verified in the current STT1 UI.
- Requests: no request body, response body or API contract was retained.
- Limits / next action: only one search value and one filter value were applied. Sort direction/effective row order, filter combinations, pagination past page one and table-setting persistence were not verified. No screenshot or trace was retained; raw CLI snapshots and console logs from this session were removed after use.

### MTP-create-01 - Create wizard and content step

- Observed: 2026-11-30 in the same terminal-owned browser session.
- Context: opened New Template from the Message Templates list. No existing record was changed. A synthetic E2E name was typed into the unsaved form, Email and Report were selected, and the Report Shared type was selected; the form was cancelled before save.
- Attempt and result: the wizard showed Template Configuration, Create Template Content, Preview Template and Completed steps. Configuration included required Template Name, Communication Type, Domain and Template Type fields and a Set as Default switch. Communication choices shown were Email, Internal, Notes and Notification; domains shown were Authentication, Report and User. Under Report, the picker showed Report Shared, Report History Shared, Report History Shared Manually, Report Generation In Progress, Report Generation Error and Report Generation Completed. Next advanced to Create Template Content. The content step exposed a subject input, rich-text body controls and merge-field buttons Shared By, Template Name, Template Link and Report Template Identifier. Clicking Next with blank subject/body left the wizard on that step and displayed no visible validation text. Cancel returned to the list.
- Verified locators: `page.getByRole('button', { name: 'New Template' })`, `page.getByRole('textbox', { name: 'Enter template name' })`, `page.getByTestId('dropdown-domain')`, `page.getByTestId('dropdown-templateType')`, `page.getByRole('button', { name: 'Next' })` and `page.getByTestId('btn_cancelCreateMessageTemplate')` were verified in this form. The generated body-editor locator was not unique enough to reuse.
- Requests: no mutation request was sent or retained.
- Limits / next action: no template was submitted; successful create, preview, completion and persisted result rely only on MTP-user-01. Empty-content validation wording and intended behavior remain unknown.

### MTP-actions-01 - Details and action dialogs

- Observed: 2026-11-30 in the same terminal-owned browser session.
- Context: opened details and action controls for an E2E-labeled row that displayed Active and Default=True. Record ownership was not verified; all interactions remained read-only.
- Attempt and result: the Details panel showed template metadata and Subject/Body content and offered Details and Preview tabs. The row menu offered Rename Template, Edit Content and Delete Template. Rename opened a Template Name field with Save and Cancel; Edit Content opened subject/body fields with formatting and merge-field controls plus Save Changes and Cancel. Delete opened a dialog titled `Delete Template`, body `Are you sure you want to delete this template?`, and Delete/Cancel buttons. Rename, edit and delete dialogs were cancelled; the row remained in the list. The delete confirmation was not submitted.
- Verified locators: the row menu exposed `getByRole('menuitem', { name: 'Rename Template' })`, `getByRole('menuitem', { name: 'Edit Content' })` and `getByRole('menuitem', { name: 'Delete Template' })`; dialogs exposed their named Cancel/Save controls. A reusable row identity locator was not established; future mutations must identify an E2E-owned row rather than selecting the first visible row.
- Requests: no request body, response body or API contract was retained.
- Limits / next action: no save or delete-confirm action was submitted. The failed deletion and inability to unset Default remain user-reported only. Preview was not opened. No customer content, record identifiers, screenshots or traces were retained.

### MTP-table-01 - Saved views and table settings

- Observed: 2026-11-30 in the same terminal-owned browser session.
- Context: read-only list controls on the STT1 Message Templates page.
- Attempt and result: Load Views opened Saved Views with `No available saved views found.` Table settings displayed page-size choices 20, 50, 100 and 200; seven columns were in Visible columns and zero in Hidden columns. The UI said `Drag columns between sections to show or hide them.` No drag, page-size change or saved-view load was performed.
- Verified locators: `page.getByTestId('btn-load-saved-views')` opened the empty Saved Views dialog; `page.getByTestId('table-settings-trigger')` opened Table settings.
- Requests: none retained.
- Limits / next action: saved-view creation/loading, page-size changes, column visibility/reordering and persistence were not tested.

## Flow confirmation provenance

None yet.

## Scenario handoffs

None yet.
