# Feature: Case Management — Cases: collaboration and contextual drawers
# Owner PRD: docs/prd/case-management/cases.md
# Dialog checks use read-only records and cancel without saving a relation or watcher.

@organization-sky
Feature: Case collaboration and contextual drawers

  @TEN_CSK_ACT_E2E_001 @regression @flow:TEN_CSK_ACTIVITY_FLOW @type:positive
  Scenario: View the activity recorded when opening a case
    Given an accessible case is opened by the signed-in user
    When the user opens Activities
    Then Activities shows an entry for viewing that case
    And the entry shows the user who viewed it and the action time

  @TEN_CSK_ACT_E2E_002 @regression @flow:TEN_CSK_ACTIVITY_FLOW @type:edge-case
  Scenario: Reset an activity search that has no matches
    Given an accessible case has activity entries
    When the user searches Activities for a value that matches no entries
    Then Activities shows "No records match your criteria."
    When the user resets the activity search
    Then the search is cleared and activity entries are shown again

  @TEN_CSK_ACT_E2E_003 @regression @flow:TEN_CSK_ACTIVITY_FLOW @type:positive
  Scenario: View a recorded case status change in Activities
    Given an accessible case has a recorded status change in Activities
    When the user opens Activities
    Then the status-change entry identifies the previous and new status
    And the entry shows the actor and action time

  @TEN_CSK_ACT_E2E_004 @regression @flow:TEN_CSK_ACTIVITY_FLOW @type:ui-interaction
  Scenario: Navigate between pages of case activity
    Given an accessible case has more activity entries than fit on one page
    When the user moves to the next Activities page
    Then a different page of that case's activities is displayed
    When the user returns to the previous Activities page
    Then the original page of that case's activities is displayed

  @TEN_CSK_ACT_E2E_005 @regression @flow:TEN_CSK_ACTIVITY_FLOW @type:positive
  Scenario: Filter case activities to agent views and reset
    Given an accessible case has recorded agent-view activities
    When the user filters Activities by event type ViewedByAgent
    Then the displayed activities describe agents viewing the case
    When the user resets the activity filters
    Then the unfiltered case activities are displayed

  @TEN_CSK_REL_E2E_001 @regression @flow:TEN_CSK_CASE_RELATION_FLOW @type:negative
  Scenario: Search for a case relation that does not exist
    Given an accessible case has no related cases and offers Add Case Relation
    When the user searches for a ticket number that does not match a case
    Then the case search shows "No items match your search."
    When the user closes the search and cancels Add Case Relation
    Then the related case list remains empty

  @TEN_CSK_REL_E2E_002 @regression @flow:TEN_CSK_CASE_RELATION_FLOW @type:ui-interaction
  Scenario: Review a related-case candidate and cancel without linking it
    Given an accessible case has no related cases and offers Add Case Relation
    And another accessible E2E case is available as a reference
    When the user searches for and selects that case by ticket number
    Then the dialog shows the selected case number and summary
    When the user returns to ticket search and cancels Add Case Relation
    Then the related case list remains empty

  @TEN_CSK_REL_E2E_003 @smoke @production-restricted @flow:TEN_CSK_CASE_RELATION_FLOW @type:positive
  Scenario: Save a relation between two E2E cases
    Given two distinct identified E2E-owned cases are eligible for a relation
    When the user adds the second case by its ticket number to the first case and saves
    Then the first case Related Case list shows the exact second case after reloading and both retain their prior statuses

  @TEN_CSK_WAT_E2E_001 @smoke @production-restricted @flow:TEN_CSK_WATCHERS_FLOW @type:positive
  Scenario: Add a watcher to an E2E case
    Given an identified E2E-owned case permits adding an eligible agent who is not already a watcher
    When the user adds that agent as a watcher
    Then that exact case lists the selected agent as a watcher after reloading and retains its assigned agent

  @TEN_CSK_WAT_E2E_002 @smoke @production-restricted @flow:TEN_CSK_WATCHERS_FLOW @type:positive
  Scenario: Remove a watcher from an E2E case
    Given an identified E2E-owned case has an independently prepared watcher and permits removal
    When the user removes that watcher
    Then that exact case no longer lists the watcher after reloading and retains its assigned agent

  @TEN_CSK_MRG_E2E_001 @smoke @production-restricted @flow:TEN_CSK_MERGE_FLOW @type:positive
  Scenario: Merge duplicate email cases and retain the older case
    Given two identified E2E-owned Open email cases have the same customer and CTS
    When the user opens one case and confirms Merge from the duplicate case card in Related Case
    Then the newer case is Closed and the older case remains the surviving case

  @TEN_CSK_HND_E2E_001 @smoke @production-restricted @flow:TEN_CSK_HANDOVER_FLOW @type:positive
  Scenario: Save a team handover on an E2E case
    Given an identified E2E-owned case permits the current team to write a handover
    When the user submits a handover with investigation findings, actions taken and next steps
    Then that exact case shows the saved handover under the current team after reloading
