# Feature: Case Management — Cases: workflow
# Owner PRD: docs/prd/case-management/cases.md
# Viewing a case and its workflow is read-only.
# Assignment changes use only an identified E2E-owned case.
# Production customer-data mutations are forbidden until a safe treatment is reviewed.
# TEN_CAS_CCH_E2E_002 is explicitly exempted from E2E ownership for STT1 only: it adds a child to an existing Enterprise Case parent. The child persists; cleanup is not established.
# seed-data-mutation-approved: 2026-12-10 user; manual — STT1 — TEN_CAS_CCH_E2E_002 — any existing Enterprise Case parent selected by the scenario — create one uniquely named child case — user explicitly authorized bypass of the per-record constraint for this scenario — child may persist; cleanup is not established.

Feature: View a case workflow

  @TEN_CAS_VWF_E2E_001 @regression @flow:TEN_CAS_VIEW_WORKFLOW_FLOW @type:positive
  Scenario: View the workflow of an accessible case
    Given an accessible case offers View Workflow
    When the user opens View Workflow
    Then the workflow dialog shows the case's numbered workflow steps

  @TEN_CAS_ASN_E2E_001 @smoke @production-restricted @flow:TEN_CAS_ASSIGN_FLOW @type:positive
  Scenario: Assign an E2E Open case to the current agent
    Given an identified E2E-owned Open case is unassigned
    When the current agent chooses Assign to Me and confirms
    Then the Assign to Me success dialog confirms the exact case was assigned to the current agent

  @TEN_CAS_ASN_E2E_002 @smoke @production-restricted @flow:TEN_CAS_ASSIGN_FLOW @type:positive
  Scenario: Assign an E2E Open case to an agent with an available slot
    Given an identified E2E-owned Open case is unassigned
    When the user selects an agent with an available assignment slot from Assign Case and confirms
    Then that exact case shows the selected agent after reloading

  @TEN_CAS_UNA_E2E_001 @smoke @production-restricted @flow:TEN_CAS_UNASSIGN_FLOW @type:positive
  Scenario: Unassign an E2E case and clear its assigned agent
    Given an identified E2E-owned case assigned to the current agent
    When the user confirms Unassign Case
    Then the case has no assigned agent

  @TEN_CAS_TRA_E2E_001 @regression @flow:TEN_CAS_TRANSFER_AGENT_FLOW @type:negative
  Scenario: An agent transfer cannot continue without a selection
    Given an accessible In Progress case assigned to the current agent offers Transfer Case
    When the user opens Transfer Case without selecting an agent
    Then Next is disabled in the Reassign Agent dialog
    When the user cancels the transfer
    Then that case still shows In Progress

  @TEN_CAS_TRA_E2E_002 @regression @flow:TEN_CAS_TRANSFER_AGENT_FLOW @type:negative
  Scenario: Transfer Case is not offered on an unassigned Open case
    Given an accessible Open case has no assigned agent
    When the user opens More Actions
    Then Assign Case is offered
    And Transfer Case is not offered

  @TEN_CAS_TRA_E2E_003 @smoke @production-restricted @flow:TEN_CAS_TRANSFER_AGENT_FLOW @type:positive
  Scenario: Transfer an assigned E2E case to another agent
    Given an identified E2E-owned Assigned case permits transfer and another eligible agent in the same team is available
    When the user transfers that case to the other agent and confirms
    Then the transfer success dialog confirms that exact case was reassigned to the selected agent

  @TEN_CAS_AAS_E2E_001 @smoke @production-restricted @flow:TEN_CAS_AUTO_ASSIGN_FLOW @type:positive
  Scenario: A newly created case appears in the current agent's pipeline
    Given the Cases list is open in an authorized non-production environment
    And the configured case customer is available
    And a supported classification has no active duplicate for that customer
    When the user creates a case for that customer with a unique E2E subject and valid required details
    Then the newly created case workspace identifies the new case
    And the new case shows status Assigned
    When the user opens Assigned to Me
    Then the identified new case appears in that pipeline


  @TEN_CAS_CCH_E2E_001 @regression @flow:TEN_CAS_CREATE_CHILD_FLOW @type:ui-interaction
  Scenario: The child case form is prefilled for its parent
    Given an accessible parent case offers Create Child Case
    When the user opens the child case form
    Then the form is prefilled for the parent case
    When the user cancels the child case form
    Then no child case is created

  @TEN_CAS_CCH_E2E_002 @smoke @production-restricted @bypass-e2e-data-safety @flow:TEN_CAS_CREATE_CHILD_FLOW @type:positive
  Scenario: Create a child of an existing Enterprise Case
    Given an existing Enterprise Case parent permits creating a child
    When the user creates a child case with a unique E2E subject and valid required details
    Then the new child identifies that exact parent and appears in its Related Case drawer

  @TEN_CAS_SUB_E2E_001 @smoke @production-restricted @flow:TEN_CAS_SUBMIT_DEPARTMENT_FLOW @type:positive
  Scenario: Submit an E2E case to an allowed department
    Given an identified E2E-owned In Progress case permits submission to an allowed destination and mandatory handover fields are complete
    When the user submits that case to the destination department and confirms
    Then the success dialog confirms that case was transferred to the destination department

  @TEN_CAS_PRS_E2E_001 @regression @production-restricted @flow:TEN_CAS_SUBMIT_DEPARTMENT_FLOW @type:positive
  Scenario: Use Previous on an assigned E2E In Progress case
    Given an identified E2E-owned In Progress case is assigned to the current agent and offers Previous
    When the user selects Previous from that case's workflow actions
    Then that exact case remains assigned to the current agent and In Progress after reloading
