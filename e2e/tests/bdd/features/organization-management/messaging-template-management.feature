# Feature: Organization Management — Messaging Template Management
# Scope route: /organization-management/{orgId}/entities/{entityId}/messaging-template-management
# Source of truth: docs/prd/organization-management/messaging-template-management.md
# ID prefix: TEN_MTM_<FLG>_E2E_NNN (NNN restarts per flow section)
# Confirmed flow inventory: messaging-template-management.flows.md
# Evidence: messaging-template-management.exploration.md, MTM-live-01, MTM-live-02
# Data safety: successful mutation scenarios must create and mutate only uniquely identified E2E-owned
# templates; cleanup is unverified and must never target shared seed templates. No live mutation was submitted.
# Live UI evidence is from STT1 with an authenticated account of unknown role; mutation success assertions
# are PRD-supported scenario expectations, not observed outcomes.

Feature: Organization Management — Messaging Template Management

  # ── TEN_MTM_LIST_FLOW ────────────────────────────────────────────────────

  # Evidence MTM-live-01: settled list column headings.
  @TEN_MTM_LST_E2E_001 @smoke @flow:TEN_MTM_LIST_FLOW @type:positive
  Scenario: Entity messaging template list displays its identifying columns
    Given the user is on the entity Messaging Template Management page
    Then the messaging template list shows the Template Name, Communication Type, Template Type, Domain Type, Default, Status and Created At columns

  # Evidence MTM-live-02: unique no-match search reached settled empty state.
  @TEN_MTM_LST_E2E_002 @regression @flow:TEN_MTM_LIST_FLOW @type:negative
  Scenario: Search with no matching template shows the empty state
    Given the user is on the entity Messaging Template Management page
    When the user searches for a unique value that matches no messaging template
    Then the list shows "No Data Available"
    And the empty state explains that there are no items to display at this time

  # Evidence MTM-live-02: Reset cleared the no-match term and restored the settled list.
  @TEN_MTM_LST_E2E_003 @regression @flow:TEN_MTM_LIST_FLOW @type:ui-interaction
  Scenario: Reset restores the template list after a no-match search
    Given the user is on the entity Messaging Template Management page
    And a unique no-match search is active
    When the user resets the list criteria
    Then the search is cleared
    And the messaging template list is restored

  # ── TEN_MTM_VIEW_DETAIL_FLOW ─────────────────────────────────────────────

  # Evidence MTM-live-01: detail and Preview panels observed read-only.
  @TEN_MTM_VDT_E2E_001 @smoke @flow:TEN_MTM_VIEW_DETAIL_FLOW @type:positive
  Scenario: Open a template's details and preview
    Given the user is on the entity Messaging Template Management page
    And a messaging template is available in the list
    When the user opens that messaging template's details
    Then the details panel shows the template metadata and content
    When the user opens the Preview tab
    Then the preview shows a rendered subject and body

  # ── TEN_MTM_CREATE_FLOW ──────────────────────────────────────────────────

  # PRD_MTM_003 provides the creation form; successful save/persistence is unobserved and needs implementation verification.
  @TEN_MTM_CRT_E2E_002 @smoke @flow:TEN_MTM_CREATE_FLOW @type:positive
  Scenario: Create a messaging template and verify the exact E2E-owned template
    Given the user is on the entity Messaging Template Management page
    When the user creates a messaging template with a unique E2E name and valid configuration
    And the user enters a unique E2E subject and realistic body content
    And the user submits the completed template wizard
    Then the exact E2E-owned template is saved with its configured communication type, domain and template type
    And the exact E2E-owned template shows the submitted subject and body

  # Evidence MTM-live-01: form configuration opened and cancelled; no mutation submitted.
  @TEN_MTM_CRT_E2E_001 @regression @flow:TEN_MTM_CREATE_FLOW @type:ui-interaction
  Scenario: Open and cancel the new messaging template form
    Given the user is on the entity Messaging Template Management page
    When the user starts creating a new messaging template
    Then the Create New Messaging Template wizard shows Template Configuration, Create Template Content, Preview Template and Completed steps
    And the configuration form marks Template Name, Communication Type, Domain and Template Type as required
    And Communication Type is initially Email and Template Type is disabled until a Domain is selected
    And the Set as Default switch is available
    When the user cancels the new messaging template form without saving
    Then the messaging template list is displayed

  # ── TEN_MTM_RENAME_FLOW ──────────────────────────────────────────────────

  # Evidence MTM-live-01: rename dialog opened and cancelled without saving.
  @TEN_MTM_REN_E2E_001 @regression @flow:TEN_MTM_RENAME_FLOW @type:ui-interaction
  Scenario: Cancel a template rename without changing the template
    Given the user is on the entity Messaging Template Management page
    And a messaging template is available in the list
    When the user opens that template's Rename Template dialog
    Then the rename dialog contains a Template Name field and Save and Cancel controls
    When the user cancels the rename dialog without saving
    Then the template's existing name remains unchanged

  @TEN_MTM_REN_E2E_002 @smoke @flow:TEN_MTM_RENAME_FLOW @type:positive
  Scenario: Rename an E2E-owned messaging template and verify the updated name
    Given an E2E-owned messaging template with a known name is available
    When the user renames that exact template to a unique E2E name and saves
    Then the exact E2E-owned template is shown with the new name
    And the template's previous name is no longer shown for that record

  # ── TEN_MTM_EDIT_CONTENT_FLOW ────────────────────────────────────────────

  # Evidence MTM-live-01: menu exposes Edit Content. MTM-live-02 click to open it failed at browser tool.
  @TEN_MTM_EDT_E2E_001 @regression @flow:TEN_MTM_EDIT_CONTENT_FLOW @type:ui-interaction
  Scenario: The template action menu offers content editing
    Given the user is on the entity Messaging Template Management page
    And a messaging template is available in the list
    When the user opens that template's action menu
    Then the action menu offers Edit Content

  @TEN_MTM_EDT_E2E_002 @smoke @flow:TEN_MTM_EDIT_CONTENT_FLOW @type:positive
  Scenario: Save edited content on an E2E-owned messaging template
    Given an E2E-owned messaging template with known saved content is available
    When the user edits that exact template with a unique E2E subject and realistic body text
    And the user saves the content changes
    Then the exact E2E-owned template is saved with the updated subject and body

  # ── TEN_MTM_DEFAULT_FLOW ─────────────────────────────────────────────────

  # Evidence MTM-live-01: Set as Default was listed; business rules/state transition unverified.
  @TEN_MTM_DFL_E2E_001 @regression @flow:TEN_MTM_DEFAULT_FLOW @type:ui-interaction
  Scenario: The template action menu offers default assignment
    Given the user is on the entity Messaging Template Management page
    And a messaging template is available in the list
    When the user opens that template's action menu
    Then the action menu offers Set as Default

  @TEN_MTM_DFL_E2E_002 @smoke @flow:TEN_MTM_DEFAULT_FLOW @type:positive
  Scenario: Set an E2E-owned messaging template as default
    Given an E2E-owned non-default messaging template is available
    When the user sets that exact template as default
    Then the exact E2E-owned template is shown as default

  # ── TEN_MTM_DELETE_FLOW ──────────────────────────────────────────────────

  # Evidence MTM-live-01: Delete Template was listed; delete confirmation/outcome unverified.
  @TEN_MTM_DEL_E2E_001 @regression @flow:TEN_MTM_DELETE_FLOW @type:ui-interaction
  Scenario: The template action menu offers deletion
    Given the user is on the entity Messaging Template Management page
    And a messaging template is available in the list
    When the user opens that template's action menu
    Then the action menu offers Delete Template

  @TEN_MTM_DEL_E2E_002 @smoke @flow:TEN_MTM_DELETE_FLOW @type:positive
  Scenario: Delete an E2E-owned non-default messaging template
    Given an E2E-owned non-default messaging template is available
    When the user confirms deletion of that exact template
    Then deletion completes for the exact E2E-owned template
    And the exact template is absent from the list after refresh
