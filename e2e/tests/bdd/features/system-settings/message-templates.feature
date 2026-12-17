# Feature: System Settings — Message Templates
# Scope route: /system-settings/message-templates
# Source of truth: active menu PRD docs/prd/system-settings/message-templates.md, Version 1.
# ID prefix: TEN_MTP_<FLG>_E2E_NNN (NNN restarts per flow section)
# Flow tags: TEN_MTP_LIST_FLOW, TEN_MTP_VIEW_DETAIL_FLOW, TEN_MTP_TABLE_SETTINGS_FLOW,
#   TEN_MTP_CREATE_FLOW, TEN_MTP_RENAME_FLOW, TEN_MTP_EDIT_CONTENT_FLOW,
#   TEN_MTP_DEFAULT_FLOW, TEN_MTP_DELETE_FLOW
#
# Data safety:
# - Every mutation scenario creates a uniquely named E2E template and targets that exact record.
# - Cleanup may delete only the exact E2E-owned record created by that scenario.
# - Before executing default assignment, verify whether it changes another record's default state and
#   establish safe cleanup. Do not mutate any seed template. Default clearing and deleting a current
#   default are deferred until the product rule is supplied.
# - Use an E2E-stamped unique template name and subject; use realistic, unstamped body text.
#
# Evidence and limits: see system-settings/message-templates.exploration.md, evidence MTP-list-01,
# MTP-create-01, MTP-actions-01, MTP-table-01 and MTP-user-01. No fresh authenticated browser
# evidence was collected during this scenario pass. Live outcomes and several locators remain unverified.

Feature: System Settings — Message Templates

  # ── TEN_MTP_LIST_FLOW ─────────────────────────────────────────────────────

  @TEN_MTP_LST_E2E_001 @smoke @flow:TEN_MTP_LIST_FLOW @type:positive
  Scenario: Message Templates list shows its identifying columns
    Given the user is on the Message Templates page
    Then the Message Templates list shows the Template Name, Communication Type, Template Type, Domain Type, Default, Created At and Status columns

  @TEN_MTP_LST_E2E_002 @smoke @flow:TEN_MTP_LIST_FLOW @type:positive @ref:TEN_COM_FSR_E2E_001
  Scenario: Search finds an E2E-owned template by its exact name
    Given the user is on the Message Templates page
    And an E2E-owned template with a known name is available
    When the user searches for that template name
    Then the list shows the exact E2E-owned template
    And every displayed template matches the search

  @TEN_MTP_LST_E2E_003 @regression @flow:TEN_MTP_LIST_FLOW @type:negative
  Scenario: Search with no matching template shows the empty state
    Given the user is on the Message Templates page
    When the user searches for a unique value that matches no template
    Then the list shows the no-data empty state

  @TEN_MTP_LST_E2E_004 @regression @flow:TEN_MTP_LIST_FLOW @type:ui-interaction
  Scenario: Reset restores the unfiltered template list after a search
    Given the user is on the Message Templates page
    And the template list is filtered by a search value
    When the user resets the list criteria
    Then the search is cleared
    And the unfiltered template list is restored

  @TEN_MTP_LST_E2E_005 @regression @flow:TEN_MTP_LIST_FLOW @type:ui-interaction
  Scenario: Filter templates by a partial name using Contains All
    Given the user is on the Message Templates page
    And an E2E-owned template with a known name is available
    When the user applies the Template Name filter using Contains All and part of that name
    Then the filtered list includes the exact E2E-owned template
    And every displayed template matches the applied name filter

  @TEN_MTP_LST_E2E_006 @regression @flow:TEN_MTP_LIST_FLOW @type:ui-interaction
  Scenario: Add a template-name sort and reset the sort criteria
    Given the user is on the Message Templates page
    When the user adds Template Name as a sort criterion
    Then the list shows two sort criteria applied
    When the user resets the sort criteria
    Then the sort selection returns to Created At

  @TEN_MTP_LST_E2E_007 @regression @flow:TEN_MTP_LIST_FLOW @type:ui-interaction
  Scenario: Sort E2E-owned templates by name in both directions
    Given the user is on the Message Templates page
    And two E2E-owned templates with distinct names are available
    When the user sorts the Template Name column in ascending order
    Then the E2E-owned templates appear in ascending name order
    When the user sorts the Template Name column in descending order
    Then the E2E-owned templates appear in descending name order

  @TEN_MTP_LST_E2E_008 @regression @flow:TEN_MTP_LIST_FLOW @type:ui-interaction
  Scenario: Navigate between template list pages
    Given the user is on the Message Templates page
    And more than 20 templates are available
    When the user selects a page size of 20
    And the user opens the next template list page
    Then the next page of templates is displayed
    When the user returns to the previous template list page
    Then the first template list page is displayed

  # ── TEN_MTP_VIEW_DETAIL_FLOW ───────────────────────────────────────────────

  @TEN_MTP_VDT_E2E_001 @smoke @flow:TEN_MTP_VIEW_DETAIL_FLOW @type:positive
  Scenario: Open an E2E-owned template's details
    Given the user is on the Message Templates page
    And an E2E-owned template with saved content is available
    When the user opens that template's details
    Then the details panel shows the template name and metadata
    And the details panel shows the saved subject and body

  @TEN_MTP_VDT_E2E_002 @regression @flow:TEN_MTP_VIEW_DETAIL_FLOW @type:positive
  Scenario: Preview shows the saved content of an E2E-owned template
    Given the user is on the Message Templates page
    And an E2E-owned template with a known subject and body is available
    When the user opens that template's Preview
    Then the preview shows the template's saved subject and body

  # ── TEN_MTP_TABLE_SETTINGS_FLOW ────────────────────────────────────────────

  @TEN_MTP_TST_E2E_001 @regression @flow:TEN_MTP_TABLE_SETTINGS_FLOW @type:edge-case
  Scenario: Saved Views explains when no views are available
    Given the user is on the Message Templates page
    And no saved views are available to the account
    When the user opens Saved Views
    Then the dialog says no available saved views were found

  @TEN_MTP_TST_E2E_002 @regression @flow:TEN_MTP_TABLE_SETTINGS_FLOW @type:ui-interaction
  Scenario: Choose a supported page size in table settings
    Given the user is on the Message Templates page
    When the user opens Table settings
    Then the available page sizes include 20, 50, 100 and 200
    When the user selects a page size of 20
    Then Table settings shows 20 as the selected page size

  @TEN_MTP_TST_E2E_003 @regression @flow:TEN_MTP_TABLE_SETTINGS_FLOW @type:ui-interaction
  Scenario: Hide and restore a template list column
    Given the user is on the Message Templates page
    And the Created At column is visible
    When the user hides the Created At column in Table settings
    Then the Created At column is no longer shown in the list
    When the user restores the Created At column in Table settings
    Then the Created At column is shown in the list

  # ── TEN_MTP_CREATE_FLOW ────────────────────────────────────────────────────

  @TEN_MTP_CRT_E2E_001 @smoke @flow:TEN_MTP_CREATE_FLOW @type:positive
  Scenario: Create a template with saved content
    Given the user is on the Message Templates page
    When the user creates an Email template for the Report domain and Report Shared type
    And the user enters a unique E2E template name and subject with realistic body content
    And the user completes the template wizard
    Then the template creation completes successfully
    And the exact E2E-owned template appears in the list with its saved subject and body

  @TEN_MTP_CRT_E2E_002 @regression @flow:TEN_MTP_CREATE_FLOW @type:ui-interaction
  Scenario: Cancel template creation without adding a template
    Given the user is on the Message Templates page
    When the user starts creating a template with a unique E2E name
    And the user cancels the template wizard before saving
    Then the template wizard closes
    And no template with that E2E name appears in the list

  # ── TEN_MTP_RENAME_FLOW ────────────────────────────────────────────────────

  @TEN_MTP_REN_E2E_001 @smoke @flow:TEN_MTP_RENAME_FLOW @type:positive
  Scenario: Rename an E2E-owned template
    Given the user is on the Message Templates page
    And an E2E-owned template is available
    When the user renames that template to a unique E2E name
    Then the exact E2E-owned template appears with the new name
    And the previous name is no longer associated with that template

  @TEN_MTP_REN_E2E_002 @regression @flow:TEN_MTP_RENAME_FLOW @type:ui-interaction
  Scenario: Cancel a template rename without changing its name
    Given the user is on the Message Templates page
    And an E2E-owned template is available
    When the user changes its name in the Rename Template dialog
    And the user cancels the rename
    Then the exact E2E-owned template retains its original name

  # ── TEN_MTP_EDIT_CONTENT_FLOW ──────────────────────────────────────────────

  @TEN_MTP_EDT_E2E_001 @smoke @flow:TEN_MTP_EDIT_CONTENT_FLOW @type:positive
  Scenario: Save edited content on an E2E-owned template
    Given the user is on the Message Templates page
    And an E2E-owned template with known saved content is available
    When the user updates its subject to a unique E2E value and its body to realistic text
    And the user saves the content changes
    Then the exact E2E-owned template shows the updated subject and body

  @TEN_MTP_EDT_E2E_002 @regression @flow:TEN_MTP_EDIT_CONTENT_FLOW @type:ui-interaction
  Scenario: Cancel template content edits without changing saved content
    Given the user is on the Message Templates page
    And an E2E-owned template with known saved content is available
    When the user changes its subject and body in the content editor
    And the user cancels the content changes
    Then the exact E2E-owned template retains its original subject and body

  # ── TEN_MTP_DEFAULT_FLOW ───────────────────────────────────────────────────

  @TEN_MTP_DFL_E2E_001 @smoke @flow:TEN_MTP_DEFAULT_FLOW @type:positive
  Scenario: Set an E2E-owned template as the default
    Given the user is on the Message Templates page
    And an E2E-owned non-default template is available
    When the user sets that template as default
    Then the exact E2E-owned template is shown as the default

  # ── TEN_MTP_DELETE_FLOW ────────────────────────────────────────────────────

  @TEN_MTP_DEL_E2E_002 @smoke @flow:TEN_MTP_DELETE_FLOW @type:positive
  Scenario: Delete an E2E-owned non-default template
    Given the user is on the Message Templates page
    And an E2E-owned non-default template is available
    When the user confirms deletion of that template
    Then the deletion completes successfully
    And the exact E2E-owned template is no longer in the list after refresh

  @TEN_MTP_DEL_E2E_001 @regression @flow:TEN_MTP_DELETE_FLOW @type:ui-interaction
  Scenario: Cancel deletion and keep the E2E-owned template
    Given the user is on the Message Templates page
    And an E2E-owned non-default template is available
    When the user opens the Delete Template confirmation for that template
    And the user cancels the deletion
    Then the confirmation closes
    And the exact E2E-owned template remains in the list
