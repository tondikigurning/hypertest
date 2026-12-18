# Feature: Case Management — Cases: feeds
# Owner PRD: docs/prd/case-management/cases.md
# Feed assertions cover recorded UI entries only; they do not establish delivery to customers.
# Email draft scenarios never submit or send a customer message.

@organization-sky
Feature: Case communication feeds

  @TEN_CSK_FED_E2E_001 @regression @flow:TEN_CSK_VIEW_FEEDS_FLOW @type:positive
  Scenario: The external All feed shows recorded email entries for a case
    Given an accessible case has system email entries in its external feed
    When the user opens the case's All feed
    Then the external feed shows the recorded email entries

  @TEN_CSK_EML_E2E_001 @regression @flow:TEN_CSK_SEND_EMAIL_FLOW @type:ui-interaction
  Scenario: Discard an unsent customer email draft
    Given an accessible case offers the Email composer
    When the user enters a unique E2E subject and a draft email body
    And the user discards the draft without sending it
    Then the email subject and body are cleared
    And Preview & Send is disabled
    And the draft subject is not shown in the visible email feed

  @TEN_CSK_EML_E2E_002 @regression @flow:TEN_CSK_SEND_EMAIL_FLOW @type:negative
  Scenario: An email draft requires both a subject and a body
    Given an accessible case offers a cleared Email composer
    When the user enters an email subject and leaves the body empty
    Then Preview & Send is disabled
    When the user enters an email subject and body
    Then Preview & Send is enabled
    When the user clears the subject while retaining the body
    Then Preview & Send is disabled
    When the user discards the draft without sending it
    Then the email subject and body are cleared

  @TEN_CSK_EML_E2E_003 @regression @flow:TEN_CSK_SEND_EMAIL_FLOW @type:negative
  Scenario: Email is unavailable on an unassigned Open case for the current user
    Given an accessible Open case has no assigned agent
    When the user opens the Email composer
    Then the subject, body and Preview & Send controls are disabled
    And the composer shows "*Sending emails is not allowed for the current case status."

  @TEN_CSK_EML_E2E_004 @regression @flow:TEN_CSK_SEND_EMAIL_FLOW @type:negative
  Scenario: Email is unavailable to the current user on an unassigned In Progress case
    Given an accessible In Progress case has no assigned agent
    When the user opens the Email composer
    Then the subject, body and Preview & Send controls are disabled
    And the composer shows "*You do not have permission to send emails. Only the assigned agent can send emails."

  @TEN_CSK_EML_E2E_005 @smoke @production-restricted @flow:TEN_CSK_SEND_EMAIL_FLOW @type:positive
  Scenario: Send a customer email from an E2E case
    Given an identified E2E-owned case permits outbound email to its customer
    When the user sends a uniquely identifiable test email from that case
    Then that exact case email feed shows the sent message and its activity records the outbound email

  @TEN_CSK_LIV_E2E_001 @smoke @production-restricted @flow:TEN_CSK_LIVE_CHAT_FLOW @type:positive
  Scenario: Create and handle a live chat case
    Given a controlled live chat channel and an available eligible test agent are configured
    When the test customer starts a uniquely identifiable chat and the assigned agent sends a reply
    Then the exact new case identifies the chat source and shows the customer message and agent reply in its external feed

  @TEN_CSK_IVR_E2E_001 @smoke @production-restricted @flow:TEN_CSK_IVR_CALL_FLOW @type:positive
  Scenario: Create an IVR case for a caller requesting an agent
    Given a controlled IVR test caller and an available eligible test agent are configured
    When the caller selects Talk to Agent
    Then the exact new case shows IVR origin and is assigned to the eligible agent

