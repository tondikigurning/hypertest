import { createBdd } from "playwright-bdd";
import { test } from "../../fixtures/base.fixture";

const { Given, When, Then } = createBdd(test);

Given("the user is on the entity Messaging Template Management page", async ({ organizationsPage, entitiesPage, entityDetailPage, messagingTemplateManagementPage }) => {
    await organizationsPage.navigateTo();
    await organizationsPage.openEntitiesForFirstRow();
    await entitiesPage.openFirstEntityDetail();
    await entityDetailPage.expectLoaded();
    await entityDetailPage.clickTab("Messaging Template");
    await messagingTemplateManagementPage.navigateTo();
});

Then("the messaging template list shows the Template Name, Communication Type, Template Type, Domain Type, Default, Status and Created At columns", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectColumns();
});

When("the user searches for a unique value that matches no messaging template", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.searchNoMatch();
});

Then('the list shows "No Data Available"', async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectNoMatch();
});

Then("the empty state explains that there are no items to display at this time", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectNoMatch();
});

Given("a unique no-match search is active", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.searchNoMatch();
});

Then("the messaging template list is restored", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectListRestored();
});

Given("a messaging template is available in the list", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.table.expectHasRows();
});

When("the user opens that messaging template's details", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.openFirstDetails();
});

Then("the details panel shows the template metadata and content", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectDetailsContent();
});

When("the user opens the Preview tab", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.openPreview();
});

Then("the preview shows a rendered subject and body", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectPreviewContent();
});

When("the user creates a messaging template with a unique E2E name and valid configuration", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.prepareCreate();
});

When("the user enters a unique E2E subject and realistic body content", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.enterCreateContent();
});

When("the user submits the completed template wizard", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.submitCreate();
});

Then("the exact E2E-owned template is saved with its configured communication type, domain and template type", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectCreatedMetadata();
});

Then("the exact E2E-owned template shows the submitted subject and body", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectCreatedContent();
});

When("the user starts creating a new messaging template", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.openCreate();
});

Then("the Create New Messaging Template wizard shows Template Configuration, Create Template Content, Preview Template and Completed steps", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectWizardSteps();
});

Then("the configuration form marks Template Name, Communication Type, Domain and Template Type as required", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectRequiredConfiguration();
});

Then("Communication Type is initially Email and Template Type is disabled until a Domain is selected", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectConfigurationDefaults();
});

Then("the Set as Default switch is available", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectDefaultSwitch();
});

When("the user cancels the new messaging template form without saving", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.cancelCreate();
});

Then("the messaging template list is displayed", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectListVisible();
});

Given("an E2E-owned messaging template with a known name is available", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.createOwnedTemplateForRename();
});

When("the user renames that exact template to a unique E2E name and saves", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.renameOwned();
});

Then("the exact E2E-owned template is shown with the new name", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectRenamedTemplate();
});

Then("the template's previous name is no longer shown for that record", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectPreviousNameAbsent();
});

When("the user opens that template's Rename Template dialog", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.openRenameForFirstTemplate();
});

Then("the rename dialog contains a Template Name field and Save and Cancel controls", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectRenameDialog();
});

When("the user cancels the rename dialog without saving", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.cancelRename();
});

Then("the template's existing name remains unchanged", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectRenameCancelled();
});

Given("an E2E-owned messaging template with known saved content is available", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.createOwnedTemplateForContentEdit();
});

When("the user edits that exact template with a unique E2E subject and realistic body text", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.openContentEditorForSelectedTemplate();
    await messagingTemplateManagementPage.updateSelectedContent();
});


Then("the exact E2E-owned template is saved with the updated subject and body", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectUpdatedContent();
});

When("the user opens that template's action menu", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.openActionMenuForFirstTemplate();
});

Then("the action menu offers Edit Content", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectActionMenuItem("Edit Content");
});

Then("the action menu offers Set as Default", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectActionMenuItem("Set as Default");
});

Then("the action menu offers Delete Template", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectActionMenuItem("Delete Template");
});

Given("an E2E-owned non-default messaging template is available", async ({ messagingTemplateManagementPage, $testInfo }) => {
    if ($testInfo.title.includes("Set an E2E-owned messaging template as default")) {
        const canRestore = await messagingTemplateManagementPage.createOwnedNonDefaultTemplateForDefault();
        if (!canRestore) $testInfo.skip(true, "No matching E2E-owned default is available to restore safely.");
    } else {
        await messagingTemplateManagementPage.createOwnedNonDefaultTemplateForDeletion();
    }
});

When("the user sets that exact template as default", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.setOwnedDefault();
});

Then("the exact E2E-owned template is shown as default", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectSelectedDefault();
});

When("the user confirms deletion of that exact template", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.openDeleteConfirmationForSelectedTemplate();
});

Then("deletion completes for the exact E2E-owned template", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectDeletionComplete();
});

Then("the exact template is absent from the list after refresh", async ({ messagingTemplateManagementPage }) => {
    await messagingTemplateManagementPage.expectDeletedAfterRefresh();
});
