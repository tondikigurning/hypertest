import { createBdd } from "playwright-bdd";
import { e2eValue } from "../../utils/e2e-test-data";
import { test } from "../../fixtures/base.fixture";
import { withCasesPrerequisite } from "./prerequisite-steps";

const { Given, When, Then } = createBdd(test);

Given(/^the Cases list is open(?: in an authorized non-production environment)?$/, async ({ casesPage }) => { await casesPage.navigateTo(); });
Given("the configured case customer is available", async ({ casesPage }) => {
    casesPage.requireCreateCustomer();
});
Given("a confirmed E2E-owned area-wide issue and the Mass Issue Case template are available", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareMassIssueCreate());
});
When("the authorized user creates a mass issue case for that issue with valid required details", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.createMassIssueCase());
});
Then("the exact new case shows the Mass Issue Case template", async ({ casesPage }) => { await casesPage.expectCreatedMassIssueCase(); });
When("the user creates a case for that customer with a unique E2E subject and valid required details", async ({ casesPage }) => {
    await withCasesPrerequisite(async () => {
        await casesPage.checkCreateClassification();
        await casesPage.prepareCreate(true);
        await casesPage.submitCreate();
    });
});
Then("the newly created case workspace identifies the new case", async ({ casesPage }) => { await casesPage.expectCreatedCase(); });
Then("the new case shows the E2E subject", async ({ casesPage }) => { await casesPage.expectNewCaseSubject(); });
Given("an active case already exists for the configured customer and selected CTS", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareDuplicate());
});
Given("two identified E2E-owned cases are eligible duplicates with a designated master", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareMergePair());
});
When("the user submits a new case with the same customer and CTS", async ({ casesPage }) => { await casesPage.submitCreate(); });
Then("the duplicate warning identifies the existing case", async ({ casesPage }) => { await casesPage.expectDuplicateWarning(); });
When("the duplicate warning appears", async ({ casesPage }) => { await casesPage.expectDuplicateWarning(); });
When("the user chooses View Existing Case", async ({ casesPage }) => { await casesPage.viewDuplicate(); });
Then("the existing case opens", async ({ casesPage }) => { await casesPage.expectExistingDuplicate(); });
When("the user chooses Go Back & Edit", async ({ casesPage }) => { await casesPage.editDuplicate(); });
Then("the populated form retains the new case subject", async ({ casesPage }) => { await casesPage.expectDuplicateFormRetained(); });
Then("the new case subject is not created", async ({ casesPage }) => { await casesPage.expectAttemptNotCreated(); });

Given(/^an identified E2E(?:-owned)? case is In Progress$/i, async ({ casesPage }) => { await casesPage.selectOwnedCase("In Progress"); });
Given("an identified E2E-owned case is assigned to the signed-in agent", async ({ casesPage }) => { await casesPage.selectOwnedCase(undefined, true); });
Given("an identified E2E-owned case has a unique subject", async ({ casesPage }) => { await casesPage.selectOwnedCase(); });
Given("the Cases list is searched for that case", async ({ casesPage }) => { await casesPage.searchSelectedCase(); });
When("the user searches for that exact subject", async ({ casesPage }) => { await casesPage.searchOwnedSubject(); });
Then(/^the (?:matching case|identified case) appears in the (?:Cases list|results)$/, async ({ casesPage }) => { await casesPage.expectSelectedRow(); });
When(/^the user filters the Cases list by (?:the )?(In Progress|Closed)(?: case status)?$/, async ({ casesPage }, status: string) => { await casesPage.filterStatus(status); });
Then("the identified case is shown with status In Progress", async ({ casesPage }) => { await casesPage.expectSelectedRow("In Progress"); });
Then("the identified case is not shown", async ({ casesPage }) => { await casesPage.expectSelectedRowAbsent(); });
Given("the Cases list has a search query and a filter applied", async ({ casesPage }) => { await casesPage.prepareReset(); });
When("the user resets the Cases list criteria", async ({ casesPage }) => { await casesPage.resetCriteria(); });
Then("the search query is cleared", async ({ casesPage }) => { await casesPage.expectSearchCleared(); });
Then("the applied filters are removed", async ({ casesPage }) => { await casesPage.expectFiltersCleared(); });
Then("the Cases list returns to its unfiltered results", async ({ casesPage }) => { await casesPage.expectUnfilteredResults(); });

When("the user searches for a case number that does not match an accessible case", async ({ casesPage }) => {
    // The value is used only for a read-only search, never as a mutation target.
    await casesPage.searchFor(e2eValue("case search with no match"));
});

Then("the Cases list has no rows", async ({ casesPage }) => {
    await casesPage.expectNoRows();
});

Then("the Cases list shows {string}", async ({ casesPage }, message: string) => {
    await casesPage.expectEmptyMessage(message);
});

When(/^the user selects the (Open|Assigned|In Progress|Assigned to Me) pipeline tab$/, async ({ casesPage }, name: string) => {
    await casesPage.selectPipeline(name);
});

When(/^the user opens the (Closed|Solved) pipeline$/, async ({ casesPage }, name: string) => {
    await casesPage.selectOtherPipeline(name);
});

When("the user opens the Pending Customer Reply pipeline", async ({ casesPage }) => {
    await casesPage.selectOtherPipeline("Pending Customer Reply");
});

Then(/^every displayed case has status (Open|Assigned|In Progress|Closed|Solved|Pending Customer Reply)$/, async ({ casesPage }, status: string) => {
    await casesPage.expectStatuses(status);
});



Given("a Cases pipeline has more results than the current page can display", async ({ casesPage }) => {
    await casesPage.prepareNextPage();
});

When("the user moves to the next page", async ({ casesPage }) => {
    await casesPage.nextPage();
});

Then("a different page of cases is displayed", async ({ casesPage }) => {
    await casesPage.expectDifferentPage();
});




When("the user sorts the Cases list by Updated At", async ({ casesPage }) => { await casesPage.sortByUpdatedAt(); });
Then("cases are ordered by their last updated time", async ({ casesPage }) => { await casesPage.expectUpdatedAtOrder(); });


When("the user opens the Create New Case form", async ({ casesPage }) => {
    await casesPage.openCreate();
});

When("the user cancels the Create New Case form", async ({ casesPage }) => {
    await casesPage.cancelCreate();
});

Then("the Cases list is shown", async ({ casesPage }) => {
    await casesPage.expectList();
});

Then("Create Case is disabled while the required details are missing", async ({ casesPage }) => {
    await casesPage.expectCreateDisabled();
});

When("the user enters a unique E2E subject and cancels the Create New Case form", async ({ casesPage }) => {
    await casesPage.cancelPopulatedCreate();
});

Then("the case form closes", async ({ casesPage }) => {
    await casesPage.expectList();
});

Then("searching for that subject returns no case", async ({ casesPage }) => {
    await casesPage.expectCanceledSubjectAbsent();
});

Then("Entity is preselected as {word}", async ({ casesPage }, entity: string) => {
    if (entity !== "SKY" && entity !== "Converge") throw new Error(`Unsupported entity assertion: ${entity}`);
    await casesPage.expectCreateDefaults();
});

Then("Case Template is preselected as Trouble Case", async ({ casesPage }) => {
    await casesPage.expectCreateDefaults();
});



When("the user selects Request, Billing & Payments, Billing Documents and Statement of Account", async ({ casesPage }) => {
    await casesPage.selectBillingClassification();
});
Then("Priority is populated as Medium", async ({ casesPage }) => {
    await casesPage.expectCreateChoice("Priority", "Medium");
});
Then("Severity is populated as Complex", async ({ casesPage }) => {
    await casesPage.expectCreateChoice("Severity", "Complex");
});

Given(/^the Cases list contains an accessible case( with customer details)?$/, async ({ casesPage }, withCustomerDetails?: string) => {
    if (withCustomerDetails) {
        await withCasesPrerequisite(() => casesPage.selectAccessibleCaseWithCustomerDetails());
        return;
    }
    await casesPage.selectFirstAccessibleCase();
});

When("the user opens that case by its case number", async ({ casesPage }) => {
    await casesPage.openSelectedCase();
});

Then("the case workspace identifies the same case", async ({ casesPage }) => {
    await casesPage.expectSelectedCase();
});

Then("Case Information shows its case number, status, classification and subject", async ({ casesPage }) => {
    await casesPage.expectCaseInformation();
});

Then("the case workspace shows the assigned team and agent fields", async ({ casesPage }) => {
    await casesPage.expectTeamFields();
});

Then("Customer Details, Service Address, Billing Address and Customer Billing Details are visible", async ({ casesPage }) => {
    await casesPage.expectCustomerSections();
});

Given("an accessible case offers View Workflow", async ({ casesPage }) => {
    await casesPage.selectFirstAccessibleCase();
    await casesPage.openSelectedCase();
    await casesPage.expectWorkflowAvailable();
});

When("the user opens View Workflow", async ({ casesPage }) => {
    await casesPage.openWorkflow();
});

Then("the workflow dialog shows the case's numbered workflow steps", async ({ casesPage }) => {
    await casesPage.expectNumberedWorkflow();
});

Given("an accessible Correspondent Agent case is open", async ({ casesPage }) => {
    await casesPage.selectCorrespondentCase();
});

When("the user opens More Actions", async ({ casesPage }) => {
    await casesPage.openMoreActions();
});

Then("Cancel Case is disabled", async ({ casesPage }) => {
    await casesPage.expectCancelDisabled();
});

Given("an accessible case offers Edit CTS", async ({ casesPage }) => {
    await casesPage.prepareClassificationEdit();
});
When("the user opens and cancels the classification editor", async ({ casesPage }) => {
    await casesPage.cancelClassificationEdit();
});
Then("the case keeps its previously saved category, type and sub-type", async ({ casesPage }) => {
    await casesPage.expectClassificationUnchanged();
});
Given("an accessible case shows Customer Details", async ({ casesPage }) => {
    await casesPage.prepareCustomerChange();
});
When("the user opens and cancels Change Customer", async ({ casesPage }) => {
    await casesPage.cancelCustomerChange();
});
Then("the case remains linked to its previously selected customer", async ({ casesPage }) => {
    await casesPage.expectCustomerUnchanged();
});
Given("an accessible parent case offers Create Child Case", async ({ casesPage }) => {
    await casesPage.prepareChildForm();
});
When("the user opens the child case form", async ({ casesPage }) => {
    await casesPage.openChildForm();
});
Then("the form is prefilled for the parent case", async ({ casesPage }) => {
    await casesPage.expectChildParent();
});
When("the user cancels the child case form", async ({ casesPage }) => {
    await casesPage.cancelChildForm();
});
Then("no child case is created", async ({ casesPage }) => {
    await casesPage.expectNoChildCreated();
});
Given("an existing Enterprise Case parent permits creating a child", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareExistingEnterpriseParentForChild(), "TEN_CAS_CCH_E2E_002 prerequisite unavailable");
});
When("the user creates a child case with a unique E2E subject and valid required details", async ({ casesPage }) => {
    await casesPage.createChildCaseForExistingEnterpriseParent();
});
Then("the new child identifies that exact parent and appears in its Related Case drawer", async ({ casesPage }) => {
    await casesPage.expectCreatedChildInParentRelatedDrawer();
});

Given("an identified E2E-owned case permits adding an eligible agent who is not already a watcher", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedWatcher());
});
When("the user adds that agent as a watcher", async ({ casesPage }) => { await casesPage.addOwnedWatcher(); });
Then("that exact case lists the selected agent as a watcher after reloading and retains its assigned agent", async ({ casesPage }) => { await casesPage.expectOwnedWatcher(); });
Given("an identified E2E-owned case has an independently prepared watcher and permits removal", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedWatcherForRemoval());
});
When("the user removes that watcher", async ({ casesPage }) => { await casesPage.removeOwnedWatcher(); });
Then("that exact case no longer lists the watcher after reloading and retains its assigned agent", async ({ casesPage }) => { await casesPage.expectOwnedWatcherRemoved(); });
Given("an identified E2E-owned case permits the current team to write a handover", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedHandover());
});
When("the user submits a handover with investigation findings, actions taken and next steps", async ({ casesPage }) => { await casesPage.submitOwnedHandover(); });
Then("that exact case shows the saved handover under the current team after reloading", async ({ casesPage }) => { await casesPage.expectOwnedHandover(); });
Given("an identified E2E-owned In Progress case permits submission to an allowed destination and mandatory handover fields are complete", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedTeamSubmission(), "Skipping Submit to Team");
});
When("the user submits that case to the destination department and confirms", async ({ casesPage }) => { await casesPage.submitOwnedCaseToTeam(); });
Then("the success dialog confirms that case was transferred to the destination department", async ({ casesPage }) => { await casesPage.expectSubmitTeamSuccess(); });

Given("an identified E2E-owned In Progress case is assigned to the current agent and offers Previous", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedPreviousAction());
});
When("the user selects Previous from that case's workflow actions", async ({ casesPage }) => { await casesPage.selectPreviousAction(); });
Then("that exact case remains assigned to the current agent and In Progress after reloading", async ({ casesPage }) => { await casesPage.expectPreviousActionApplied(); });

Given("an identified E2E-owned In Progress case is open", async ({ casesPage }) => { await casesPage.openOwnedCase("In Progress", false, false); });
When("the user opens Pending to Customer Reply and cancels the confirmation", async ({ casesPage }) => { await casesPage.cancelStatusAction("Pending to customer reply"); });
Given("an identified E2E-owned In Progress case assigned to the current agent offers Pending to Customer Reply", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedPending());
});
When("the user confirms Pending to Customer Reply", async ({ casesPage }) => { await casesPage.pendOwnedCase(); });
Then("that exact case shows Pending Customer Reply after reloading and appears in the Pending Customer Reply pipeline", async ({ casesPage }) => { await casesPage.expectOwnedPending(); });
Given("an identified E2E-owned Resolved case permits closing", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedClose());
});
Given("an identified E2E-owned case is Resolved and has a controlled customer channel", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedResolvedForFeedback());
});
When("the customer sends feedback for that exact case", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.sendCustomerFeedbackForOwnedCase());
});
Then("that exact case shows Open and the Re-Open flag after reloading", async ({ casesPage }) => { await casesPage.expectOwnedReopened(); });
When("the user confirms Close Case", async ({ casesPage }) => { await casesPage.closeOwnedCase(); });
Then("that exact case shows Closed and a closure timestamp after reloading and is read-only", async ({ casesPage }) => { await casesPage.expectOwnedClosed(); });
Then("that exact case shows Closed after reloading", async ({ casesPage }) => { await casesPage.expectOwnedClosedStatus(); });
When("the user opens Resolve Case and cancels the resolution form", async ({ casesPage }) => { await casesPage.cancelStatusAction("Resolve Case"); });
Then("the case remains In Progress", async ({ casesPage }) => { await casesPage.expectStatus("In Progress"); });
Given("an identified E2E-owned In Progress case is ready for resolution after customer communication", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedResolution());
});
When("the user resolves that case with remarks and a Case Outcome offered by the form", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.resolveOwnedCaseAfterCommunication());
});
Then("the Resolve Case success dialog is displayed", async ({ casesPage }) => { await casesPage.expectResolutionSuccess(); });
Then("that exact case shows status Resolved", async ({ casesPage }) => { await casesPage.expectOwnedResolved(); });
Then("that exact case shows the selected Case Outcome", async ({ casesPage }) => { await casesPage.expectSelectedResolutionOutcome(); });
Then("that exact case shows a resolution timestamp", async ({ casesPage }) => { await casesPage.expectResolutionTimestamp(); });
Then("that case's activity records the resolution with an actor and timestamp", async ({ casesActivityPage }) => {
    await casesActivityPage.open();
    await casesActivityPage.expectEntryActorAndTime("resolution");
});
Given("an identified E2E-owned case offers Edit Case", async ({ casesPage }) => { await casesPage.openActiveE2EOwnedCase(); });
When("the user changes its E2E subject and saves the case", async ({ casesPage }) => { await casesPage.editSubject(true); });
When("the user changes its subject and cancels the edit", async ({ casesPage }) => { await casesPage.editSubject(false); });
Then("that case shows the updated subject", async ({ casesPage }) => { await casesPage.expectOwnedSubject(); });
Then("the updated subject remains visible after reloading the case", async ({ casesPage }) => { await casesPage.reloadAndExpectSubject(); });
Then("the case keeps its previously saved subject", async ({ casesPage }) => { await casesPage.expectOwnedSubject(); });
Given("an identified E2E-owned case permits changing its linked customer and a different authorized test customer is available", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedCustomerChange());
});
When("the user selects that customer and confirms the change", async ({ casesPage }) => { await casesPage.changeOwnedCustomer(); });
Then("that exact case shows the selected customer and refreshed customer details after reloading", async ({ casesPage }) => { await casesPage.expectChangedCustomer(); });
Given("an identified E2E-owned case permits editing its classification and a different active classification and routing choices are available", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOwnedClassificationChange());
});
When("the user selects that classification and department and confirms the change", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.changeOwnedClassification());
});
Then("that exact case shows the selected category, type and sub-type after reloading", async ({ casesPage }) => { await casesPage.expectChangedClassification(); });
Given("an identified E2E-owned In Progress case is unassigned", async ({ casesPage }) => { await casesPage.prepareUnassignedOwned(); });
Given("an identified E2E-owned Open case is unassigned", async ({ casesPage, casesActionPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareOpenUnassignedOwned(), "TEN_CAS_ASN_E2E_001/002 prerequisite unavailable");
    await casesActionPage.capturePreparedOpenCase();
});
Given("an identified E2E-owned case assigned to the current agent", async ({ casesPage }) => { await casesPage.openOwnedCase(undefined, true); });
When("the current agent chooses Assign to Me and confirms", async ({ casesPage }) => { await casesPage.assignToMe(true); });
Then("the Assign to Me success dialog confirms the exact case was assigned to the current agent", async ({ casesPage }) => { await casesPage.expectAssignToMeSuccess(); });
Then("the case shows the current agent as its assigned agent", async ({ casesPage }) => { await casesPage.expectAssignedToMe(); });
When("the user confirms Unassign Case", async ({ casesPage }) => { await casesPage.unassignOwned(false); });
Then("the case has no assigned agent", async ({ casesPage }) => { await casesPage.expectUnassigned(); });
Then("the observed case status remains In Progress", async ({ casesPage }) => { await casesPage.expectStatus("In Progress"); });
Given("an identified E2E-owned case is Assigned and offers Start Case", async ({ casesPage }) => {
    await withCasesPrerequisite(() => casesPage.prepareStart());
});
When("the user confirms Start Case for that case", async ({ casesPage }) => { await casesPage.startOwned(); });
Then("that case shows status In Progress", async ({ casesPage }) => { await casesPage.expectStatus("In Progress"); });
Given("an accessible case has system email entries in its external feed", async ({ casesPage }) => { await casesPage.prepareEmailFeed(); });
When("the user opens the case's All feed", async ({ casesPage }) => { await casesPage.openAllFeed(); });
Then("the external feed shows the recorded email entries", async ({ casesPage }) => { await casesPage.expectEmailEntries(); });
