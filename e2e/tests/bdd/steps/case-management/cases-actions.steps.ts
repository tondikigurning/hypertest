import { createBdd } from "playwright-bdd";
import { test } from "../../fixtures/base.fixture";
import { withCasesPrerequisite } from "./prerequisite-steps";

const { Given, When, Then } = createBdd(test);


Given("an accessible Open case has no assigned agent", async ({ casesActionPage }) => { await withCasesPrerequisite(() => casesActionPage.prepareOpenUnassigned()); });
Given("an accessible In Progress case has no assigned agent", async ({ casesActionPage }) => { await withCasesPrerequisite(() => casesActionPage.prepareInProgressUnassigned()); });
Given("an accessible In Progress case assigned to the current agent offers Transfer Case", async ({ casesActionPage }) => { await withCasesPrerequisite(() => casesActionPage.prepareTransfer(false)); });
When("the user opens Transfer Case without selecting an agent", async ({ casesActionPage }) => { await casesActionPage.openTransfer(); });
Then(/^Next is disabled (?:in the Reassign Agent dialog|until an agent is selected again)$/, async ({ casesActionPage }) => { await casesActionPage.expectTransferNextDisabled(); });
When(/^the user cancels the transfer(?: without confirming it)?$/, async ({ casesActionPage }) => { await casesActionPage.cancelTransfer(); });
Then(/^that case still shows (In Progress|Solved)$/, async ({ casesActionPage }, status: string) => { await casesActionPage.expectSameCaseStatus(status); });
Then("Assign Case is offered", async ({ casesActionPage }) => { await casesActionPage.expectMenuAction("Assign Case", true); });
Then("Transfer Case is not offered", async ({ casesActionPage }) => { await casesActionPage.expectMenuAction("Transfer Case", false); });
Given("an accessible case is Solved and offers Close Case", async ({ casesActionPage }) => { await withCasesPrerequisite(() => casesActionPage.prepareSolved()); });
When("the user opens Close Case", async ({ casesActionPage }) => { await casesActionPage.openClose(); });
Then("the confirmation warns that closing the case cannot be undone", async ({ casesActionPage }) => { await casesActionPage.expectCloseWarning(); });
When("the user cancels the close confirmation", async ({ casesActionPage }) => { await casesActionPage.cancelClose(); });
Given("a supported classification has no active duplicate for that customer", async ({ casesPage }) => { await withCasesPrerequisite(() => casesPage.checkCreateClassification()); });
Then("the new case shows status Assigned", async ({ casesActionPage }) => { await casesActionPage.expectNewAssigned(); });
When("the user opens Assigned to Me", async ({ casesActionPage }) => { await casesActionPage.searchCreatedAssigned(); });
Then("the identified new case appears in that pipeline", async ({ casesActionPage }) => { await casesActionPage.expectCreatedInPipeline(); });
Given("an identified E2E-owned Assigned case permits transfer and another eligible agent in the same team is available", async ({ casesActionPage }) => { await withCasesPrerequisite(() => casesActionPage.prepareOwnedTransfer()); });
When("the user transfers that case to the other agent and confirms", async ({ casesActionPage }) => { await casesActionPage.transferOwnedCase(); });
Then("the transfer success dialog confirms that exact case was reassigned to the selected agent", async ({ casesActionPage }) => { await casesActionPage.expectOwnedTransferSuccess(); });
When("the user selects an agent with an available assignment slot from Assign Case and confirms", async ({ casesActionPage }) => { await casesActionPage.assignOpenCaseToAvailableAgent(); });
Then("that exact case shows the selected agent after reloading", async ({ casesActionPage }) => { await casesActionPage.expectOwnedAssignmentAfterReload(); });
