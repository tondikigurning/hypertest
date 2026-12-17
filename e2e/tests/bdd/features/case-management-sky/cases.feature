# Owner PRD: docs/prd/case-management/cases.md
# Reuses the matching CMS Cases smoke scenarios with the SKY organization context.
# The tenant Main Entity label is Sky Cable. CTS and workflow steps remain those
# of the existing CMS Cases source scenarios.

@organization-sky
Feature: Case Management SKY cases

@TEN_CSK_CRT_E2E_001 @smoke @production-restricted @flow:TEN_CSK_CREATE_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS005-TC05 @ref:SKY_UAT.S1960279194.NTF001-TC01
  Scenario: Create a case for the configured SKY customer
    Given the Cases list is open in an authorized non-production environment
    And the configured case customer is available
    When the user creates a case for that customer with a unique E2E subject and valid required details
    Then the newly created case workspace identifies the new case
    And the new case shows the E2E subject

@TEN_CSK_LST_E2E_001 @smoke @flow:TEN_CSK_LIST_FLOW @type:positive @ref:TEN_COM_FSR_E2E_001 @ref:SKY_UAT.S2065752395.CMS004-TC01
  Scenario: Find a SKY case by its case number
    Given a list page with search is open
    When the user searches for the first visible row "case_number"
    Then the search returns matching rows

@TEN_CSK_VDT_E2E_001 @smoke @flow:TEN_CSK_VIEW_DETAIL_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS004-TC01
  Scenario: Open the SKY case identified in the list
    Given the Cases list contains an accessible case
    When the user opens that case by its case number
    Then the case workspace identifies the same case

@TEN_CSK_AAS_E2E_001 @smoke @production-restricted @flow:TEN_CSK_AUTO_ASSIGN_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS007-TC03 @ref:SKY_UAT.S2065752395.CMS005-TC05
  Scenario: A newly created SKY case appears in the current agent's pipeline
    Given the Cases list is open in an authorized non-production environment
    And the configured case customer is available
    And a supported classification has no active duplicate for that customer
    When the user creates a case for that customer with a unique E2E subject and valid required details
    Then the newly created case workspace identifies the new case
    And the new case shows status Assigned
    When the user opens Assigned to Me
    Then the identified new case appears in that pipeline

@TEN_CSK_CLS_E2E_001 @smoke @production-restricted @flow:TEN_CSK_CLOSE_FLOW @type:positive @ref:SKY_UAT.S1960279194.NTF003-TC03
  Scenario: Close a resolved SKY E2E case
    Given an identified E2E-owned Resolved case permits closing
    When the user confirms Close Case
    Then that exact case shows Closed after reloading

@TEN_CSK_WFM_E2E_001 @smoke @production-restricted @flow:TEN_CSK_ENDORSE_WFM_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS016-TC05 @ref:SKY_UAT.S2065752395.CMS016-TC01 @ref:SKY_UAT.S900171006.SLR001-TC01
  Scenario: Endorse a SKY service case and link its new work order
    Given an E2E-owned case with CTS Complaint > Service assigned to the user is In Progress, requires field activity and has no related work order
    And the user has permission to endorse the case to WFM
    When the user endorses that case to WFM with the required work order details
    Then that case has the Endorsed to WFM flag
    And its Work Orders drawer shows the newly created work order reference

@TEN_CSK_ASN_E2E_002 @smoke @production-restricted @flow:TEN_CSK_ASSIGN_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS020-TC14
  Scenario: Assign an E2E Open case to the current agent
    Given an identified E2E-owned Open case is unassigned
    When the current agent chooses Assign to Me and confirms
    Then the Assign to Me success dialog confirms the exact case was assigned to the current agent

@TEN_CSK_ASN_E2E_003 @smoke @production-restricted @flow:TEN_CSK_ASSIGN_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS009-TC07
  Scenario: Assign an E2E Open case to an agent with an available slot
    Given an identified E2E-owned Open case is unassigned
    When the user selects an agent with an available assignment slot from Assign Case and confirms
    Then that exact case shows the selected agent after reloading

@TEN_CSK_UNA_E2E_001 @smoke @production-restricted @flow:TEN_CSK_UNASSIGN_FLOW @type:positive
  Scenario: Unassign an E2E case and clear its assigned agent
    Given an identified E2E-owned case assigned to the current agent
    When the user confirms Unassign Case
    Then the case has no assigned agent

@TEN_CSK_TRA_E2E_003 @smoke @production-restricted @flow:TEN_CSK_TRANSFER_AGENT_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS009-TC07
  Scenario: Transfer an assigned E2E case to another agent
    Given an identified E2E-owned Assigned case permits transfer and another eligible agent in the same team is available
    When the user transfers that case to the other agent and confirms
    Then the transfer success dialog confirms that exact case was reassigned to the selected agent

@TEN_CSK_SUB_E2E_001 @smoke @production-restricted @flow:TEN_CSK_SUBMIT_DEPARTMENT_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS015-TC01
  Scenario: Submit an E2E case to an allowed department
    Given an identified E2E-owned In Progress case permits submission to an allowed destination and mandatory handover fields are complete
    When the user submits that case to the destination department and confirms
    Then the success dialog confirms that case was transferred to the destination department

@TEN_CSK_REL_E2E_003 @smoke @production-restricted @flow:TEN_CSK_CASE_RELATION_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS021-TC05
  Scenario: Save a relation between two E2E cases
    Given two distinct identified E2E-owned cases are eligible for a relation
    When the user adds the second case by its ticket number to the first case and saves
    Then the first case Related Case list shows the exact second case after reloading and both retain their prior statuses

@TEN_CSK_WAT_E2E_001 @smoke @production-restricted @flow:TEN_CSK_WATCHERS_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS017-TC01
  Scenario: Add a watcher to an E2E case
    Given an identified E2E-owned case permits adding an eligible agent who is not already a watcher
    When the user adds that agent as a watcher
    Then that exact case lists the selected agent as a watcher after reloading and retains its assigned agent

@TEN_CSK_WAT_E2E_002 @smoke @production-restricted @flow:TEN_CSK_WATCHERS_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS017-TC01
  Scenario: Remove a watcher from an E2E case
    Given an identified E2E-owned case has an independently prepared watcher and permits removal
    When the user removes that watcher
    Then that exact case no longer lists the watcher after reloading and retains its assigned agent

@TEN_CSK_MRG_E2E_001 @smoke @production-restricted @flow:TEN_CSK_MERGE_FLOW @type:positive
  Scenario: Merge duplicate email cases and retain the older case
    Given two identified E2E-owned Open email cases have the same customer and CTS
    When the user opens one case and confirms Merge from the duplicate case card in Related Case
    Then the newer case is Closed and the older case remains the surviving case

@TEN_CSK_HND_E2E_001 @smoke @production-restricted @flow:TEN_CSK_HANDOVER_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS018-TC03
  Scenario: Save a team handover on an E2E case
    Given an identified E2E-owned case permits the current team to write a handover
    When the user submits a handover with investigation findings, actions taken and next steps
    Then that exact case shows the saved handover under the current team after reloading

@TEN_CSK_EDT_E2E_001 @smoke @production-restricted @flow:TEN_CSK_EDIT_CASE_FLOW @type:positive
  Scenario: Save an updated subject on an E2E case
    Given an identified E2E-owned case offers Edit Case
    When the user changes its E2E subject and saves the case
    Then that case shows the updated subject
    And the updated subject remains visible after reloading the case

@TEN_CSK_ECT_E2E_002 @smoke @production-restricted @flow:TEN_CSK_EDIT_CTS_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS014-TC04 @ref:SKY_UAT.S2065752395.CMS014-TC02
  Scenario: Save a new classification on an E2E case
    Given an identified E2E-owned case permits editing its classification and a different active classification and routing choices are available
    When the user selects that classification and department and confirms the change
    Then that exact case shows the selected category, type and sub-type after reloading

@TEN_CSK_CCT_E2E_002 @smoke @production-restricted @flow:TEN_CSK_CHANGE_CUSTOMER_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS010-TC24
  Scenario: Change the customer linked to an E2E case
    Given an identified E2E-owned case permits changing its linked customer and a different authorized test customer is available
    When the user selects that customer and confirms the change
    Then that exact case shows the selected customer and refreshed customer details after reloading



@TEN_CSK_STT_E2E_001 @smoke @production-restricted @flow:TEN_CSK_START_TICKET_FLOW @type:positive @ref:SKY_UAT.S1960279194.NTF001-TC02
  Scenario: Start an assigned E2E case
    Given an identified E2E-owned case is Assigned and offers Start Case
    When the user confirms Start Case for that case
    Then that case shows status In Progress

@TEN_CSK_PND_E2E_002 @smoke @production-restricted @flow:TEN_CSK_PENDING_REPLY_FLOW @type:positive @ref:SKY_UAT.S1960279194.NTF004-TC01
  Scenario: Put an E2E case into pending customer reply
    Given an identified E2E-owned In Progress case assigned to the current agent offers Pending to Customer Reply
    When the user confirms Pending to Customer Reply
    Then that exact case shows Pending Customer Reply after reloading and appears in the Pending Customer Reply pipeline

@TEN_CSK_RSL_E2E_002 @smoke @production-restricted @flow:TEN_CSK_RESOLVE_FLOW @type:positive @ref:SKY_UAT.S1960279194.NTF002-TC01
  Scenario: Resolve an E2E case with remarks
    Given an identified E2E-owned In Progress case is ready for resolution after customer communication
    When the user resolves that case with remarks and a Case Outcome offered by the form
    Then the Resolve Case success dialog is displayed



  @TEN_CSK_DUP_E2E_001 @regression @production-restricted @flow:TEN_CSK_DUPLICATE_FLOW @type:positive @ref:SKY_UAT.S2065752395.CMS005-TC11 @ref:SKY_UAT.S2065752395.CMS021-TC07
  Scenario: View the existing case from the duplicate warning
    Given an active case already exists for the configured customer and selected CTS
    When the user submits a new case with the same customer and CTS
    Then the duplicate warning identifies the existing case
    When the user chooses View Existing Case
    Then the existing case opens
    And the new case subject is not created

  @TEN_CSK_DUP_E2E_002 @regression @production-restricted @flow:TEN_CSK_DUPLICATE_FLOW @type:ui-interaction @ref:SKY_UAT.S2065752395.CMS005-TC11
  Scenario: Return to the populated form from the duplicate warning
    Given an active case already exists for the configured customer and selected CTS
    When the user submits a new case with the same customer and CTS
    And the duplicate warning appears
    And the user chooses Go Back & Edit
    Then the populated form retains the new case subject
    And the new case subject is not created
