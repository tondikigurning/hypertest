# Feature: Case Management — Cases: lifecycle
# Owner PRD: docs/prd/case-management/cases.md
# Production restriction: this state change uses a case created with the configured
# customer reference and is forbidden in production until a safe treatment is reviewed.
# The target is an identified E2E-owned case; never mutate an arbitrary case.

Feature: Start an assigned case

  @TEN_CAS_STT_E2E_001 @smoke @production-restricted @flow:TEN_CAS_START_TICKET_FLOW @type:positive
  Scenario: Start an assigned E2E case
    Given an identified E2E-owned case is Assigned and offers Start Case
    When the user confirms Start Case for that case
    Then that case shows status In Progress

  @TEN_CAS_PND_E2E_001 @regression @flow:TEN_CAS_PENDING_REPLY_FLOW @type:ui-interaction
  Scenario: Cancel the confirmation to request a customer reply
    Given an identified E2E-owned In Progress case is open
    When the user opens Pending to Customer Reply and cancels the confirmation
    Then the case remains In Progress

  @TEN_CAS_PND_E2E_002 @smoke @production-restricted @flow:TEN_CAS_PENDING_REPLY_FLOW @type:positive
  Scenario: Put an E2E case into pending customer reply
    Given an identified E2E-owned In Progress case permits requesting a customer reply and a safe customer notification destination is available
    When the user confirms Pending to Customer Reply
    Then that exact case shows Pending Customer Reply after reloading and appears in the Pending Customer Reply pipeline

  @TEN_CAS_INB_E2E_005 @regression @production-restricted @flow:TEN_CAS_PENDING_REPLY_FLOW @type:positive
  Scenario: Return an unidentified sender case to Open after customer verification
    Given an E2E case without a customer is Pending Customer Reply after an inbound email from a controlled unknown sender
    And its account verification request is available in Mailpit with a Reply-To address
    When the sender emails a valid authorized E2E customer account number to that Reply-To address
    Then the exact same case becomes Open

  @TEN_CAS_RSL_E2E_001 @regression @flow:TEN_CAS_RESOLVE_FLOW @type:ui-interaction
  Scenario: Cancel resolving a case before submitting it
    Given an identified E2E-owned In Progress case is open
    When the user opens Resolve Case and cancels the resolution form
    Then the case remains In Progress

  @TEN_CAS_RSL_E2E_002 @smoke @production-restricted @flow:TEN_CAS_RESOLVE_FLOW @type:positive
  Scenario: Resolve an E2E case with remarks
    Given an identified E2E-owned In Progress case is ready for resolution after customer communication
    When the user resolves that case with remarks and a Case Outcome offered by the form
    Then that exact case shows status Resolved
    And that exact case shows the selected Case Outcome
    And that exact case shows a resolution timestamp
    And that case's activity records the resolution with an actor and timestamp

  @TEN_CAS_RSL_E2E_003 @regression @flow:TEN_CAS_RESOLVE_FLOW @type:negative
  Scenario: A Manager cannot resolve a case
    Given a Manager can view an identified E2E-owned In Progress case
    When the Manager opens More Actions
    Then Resolve Case is not offered

  @TEN_CAS_RSL_E2E_004 @regression @production-restricted @flow:TEN_CAS_RESOLVE_FLOW @type:positive
  Scenario: A Supervisor can resolve a case without assignment
    Given a Supervisor can view an identified E2E-owned In Progress case with no assigned agent
    When the Supervisor resolves that case with remarks and a Case Outcome offered by the form
    Then that exact case shows status Resolved

  @TEN_CAS_CLS_E2E_001 @regression @flow:TEN_CAS_CLOSE_FLOW @type:ui-interaction
  Scenario: Cancel closing a solved case
    Given an accessible case is Solved and offers Close Case
    When the user opens Close Case
    Then the confirmation warns that closing the case cannot be undone
    When the user cancels the close confirmation
    Then that case still shows Solved

  @TEN_CAS_CLS_E2E_002 @smoke @production-restricted @flow:TEN_CAS_CLOSE_FLOW @type:positive
  Scenario: Close a resolved E2E case
    Given an identified E2E-owned Resolved case permits closing
    When the user confirms Close Case
    Then that exact case shows Closed and a closure timestamp after reloading and is read-only

  @TEN_CAS_CAN_E2E_001 @regression @flow:TEN_CAS_CANCEL_FLOW @type:negative
  Scenario: Cancel Case is unavailable for a Correspondent Agent case
    Given an accessible Correspondent Agent case is open
    When the user opens More Actions
    Then Cancel Case is disabled

  @TEN_CAS_CAN_E2E_002 @smoke @production-restricted @flow:TEN_CAS_CANCEL_FLOW @type:positive
  Scenario: Cancel an abandoned live chat case
    Given an identified E2E-owned Live Chat case was abandoned before intake and permits cancellation
    When the assigned agent confirms Cancel Case with a reason if prompted
    Then that exact case shows Cancelled after reloading and its activity records the cancellation, agent and time

  @TEN_CAS_SLA_E2E_001 @regression @flow:TEN_CAS_SLA_ESCALATION_FLOW @type:positive
  Scenario: View SLA usage for an active case
    Given an accessible active case has recorded SLA usage and team details
    When the user opens SLA Usage History
    Then the drawer shows the total SLA, percentage used, used time and remaining time
    And the drawer shows the team usage details

  @TEN_CAS_SLA_E2E_002 @regression @flow:TEN_CAS_SLA_ESCALATION_FLOW @type:positive
  Scenario: View recorded SLA usage on a closed case
    Given an accessible closed case has recorded SLA usage
    When the user opens SLA Usage History
    Then the drawer shows the total SLA, percentage used, used time and remaining time
    And the drawer shows the team usage details


  @TEN_CAS_SLA_E2E_003 @regression @flow:TEN_CAS_SLA_ESCALATION_FLOW @type:positive
  Scenario: Find an escalated case in the Escalated pipeline
    Given an accessible case displays the Escalated case flag
    When the user opens the Escalated pipeline and searches for that case number
    Then the identified case appears in the pipeline

  @TEN_CAS_SLA_E2E_004 @regression @flow:TEN_CAS_SLA_ESCALATION_FLOW @type:positive
  Scenario: View SLA usage across teams for an escalated case
    Given an accessible escalated case has SLA usage recorded for multiple teams
    When the user opens SLA Usage History
    Then the drawer shows the total SLA, used time and remaining time
    And the drawer shows a separate usage entry for each recorded team

  @TEN_CAS_SLA_E2E_005 @regression @flow:TEN_CAS_SLA_ESCALATION_FLOW @type:edge-case
  Scenario: View overdue usage for an escalated case with a breached SLA
    Given an accessible Escalated case is returned by the Breached SLA Status filter
    When the user opens SLA Usage History
    Then the drawer shows more than 100 percent of the SLA used
    And the drawer shows an overdue duration

  @TEN_CAS_REO_E2E_001 @smoke @production-restricted @flow:TEN_CAS_REOPEN_FLOW @type:positive
  Scenario: Reopen a resolved E2E case through customer feedback
    Given an identified E2E-owned case is Resolved and has a controlled customer channel
    When the customer sends feedback for that exact case
    Then that exact case shows Open and the Re-Open flag after reloading
