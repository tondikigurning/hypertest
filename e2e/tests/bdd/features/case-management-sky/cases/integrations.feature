# Feature: Case Management — Cases: integration context
# Owner PRD: docs/prd/case-management/cases.md
# Existing inspection scenarios read integration context without submitting an endorsement.

@organization-sky
Feature: Inspect case integration context

  @TEN_CSK_WFM_E2E_002 @regression @flow:TEN_CSK_ENDORSE_WFM_FLOW @type:edge-case
  Scenario: Show the empty Work Orders drawer for a case without work orders
    Given an accessible case has no related work orders
    When the user opens Work Orders
    Then the drawer shows "Currently there are no work orders related to this case."

  @TEN_CSK_WFM_E2E_003 @regression @flow:TEN_CSK_ENDORSE_WFM_FLOW @type:positive
  Scenario: View the work order linked to an endorsed case
    Given an accessible case flagged Endorse to WFM has a related work order
    When the user opens Work Orders
    Then the drawer shows the linked work-order reference
    And its details include status, priority, assignment and scheduling information

  @TEN_CSK_WFM_E2E_004 @regression @flow:TEN_CSK_ENDORSE_WFM_FLOW @type:edge-case
  Scenario: Show an unassigned work order without a technician
    Given an accessible case has a related unassigned work order without a technician
    When the user opens Work Orders
    Then that work order shows status Unassigned
    And its assigned technician is shown as "—"

  @TEN_CSK_WFM_E2E_001 @smoke @flow:TEN_CSK_ENDORSE_WFM_FLOW @type:positive @production-restricted
  Scenario: Endorse a service case and link its new work order
    Given an E2E-owned case with CTS Complaint > Service > No Connection assigned to the user is In Progress, requires field activity and has no related work order
    And the user has permission to endorse the case to WFM
    When the user endorses that case to WFM with the required work order details
    Then that case has the Endorsed to WFM flag
    And its Work Orders drawer shows the newly created work order reference

  @TEN_CSK_INB_E2E_001 @smoke @production-restricted @flow:TEN_CSK_INBOUND_CASE_FLOW @type:positive
  Scenario: Create a case from a known customer inbound email
    Given a controlled email channel and an authorized known E2E customer sender are available
    When the customer sends a uniquely identifiable inbound email
    Then the newly created case identifies that email, Email as origin and System as creator

  @TEN_CSK_INB_E2E_002 @smoke @production-restricted @flow:TEN_CSK_INBOUND_CASE_FLOW @type:positive
  Scenario: Create a pending case from an unidentified sender
    Given a controlled sender is absent from customer data
    When the sender submits an inbound email without a customer number or name
    Then the exact new case has no customer and shows Pending Customer Reply
    And the account verification request for that case appears in Mailpit with a Reply-To address

  @TEN_CSK_MSI_E2E_001 @smoke @production-restricted @flow:TEN_CSK_MASS_ISSUE_FLOW @type:positive
  Scenario: Create a case for a confirmed mass issue
    Given a confirmed E2E-owned area-wide issue and the Mass Issue Case template are available
    When the authorized user creates a mass issue case for that issue with valid required details
    Then the exact new case shows the Mass Issue Case template

  @TEN_CSK_INB_E2E_003 @regression @production-restricted @flow:TEN_CSK_INBOUND_CASE_FLOW @type:positive
  Scenario: Enrich an inbound email case with known customer data
    Given a controlled email channel and an authorized E2E customer with available CRM data
    When the customer sends a uniquely identifiable inbound email with a recognized customer identifier
    Then the exact new case shows the matching customer and available service data from CRM

  @TEN_CSK_INB_E2E_004 @regression @production-restricted @flow:TEN_CSK_INBOUND_CASE_FLOW @type:positive
  Scenario: Route a newly created inbound email case
    Given a controlled email channel and an E2E customer with a known configured routing rule
    When the customer sends a uniquely identifiable inbound email matching that rule
    Then the exact new case is routed to the configured team and is assigned or remains in the Open queue

  @TEN_CSK_INB_E2E_006 @regression @production-restricted @flow:TEN_CSK_INBOUND_CASE_FLOW @type:positive
  Scenario: Record inbound email creation in the case activity
    Given a controlled email channel and an authorized known E2E customer sender are available
    When the customer sends a uniquely identifiable inbound email
    Then the exact new case activity records its creation by System
    And the email feed shows the received message

  @TEN_CSK_INB_E2E_007 @regression @production-restricted @flow:TEN_CSK_INBOUND_CASE_FLOW @type:positive
  Scenario: Notify the customer when inbound email creates a case
    Given a controlled known E2E customer sender and case creation email notification are configured
    When the customer sends a uniquely identifiable inbound email
    Then the exact new case is created
    And the configured ticket creation notification for that case appears in Mailpit
