import { createBdd } from "playwright-bdd";
import { test } from "../../fixtures/base.fixture";

const { Given, When, Then } = createBdd(test);

Given("the user is on the Message Templates page", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.navigateTo();
});

Then("the Message Templates list shows the Template Name, Communication Type, Template Type, Domain Type, Default, Created At and Status columns", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectColumnsVisible();
});

Given("an E2E-owned template with a known name is available", async ({ messageTemplatesPage, $testInfo }) => {
    const name = await messageTemplatesPage.findFirstE2EOwnedTemplate();
    if (!name) $testInfo.skip(true, "No E2E-owned Message Template is available for this read-only search scenario.");
});

When("the user searches for that template name", async ({ messageTemplatesPage }) => {
    if (!messageTemplatesPage.selectedTemplateName) throw new Error("No E2E-owned Message Template was selected before search.");
    await messageTemplatesPage.searchFor(messageTemplatesPage.selectedTemplateName);
});

Then("the list shows the exact E2E-owned template", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectExactTemplateInResults();
});

Then("every displayed template matches the search", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectAllResultsMatchSearch();
});

When("the user searches for a unique value that matches no template", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.searchForUniqueNoMatch();
});

Then("the list shows the no-data empty state", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectNoDataAvailable();
});

Given("the template list is filtered by a search value", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.searchForFirstVisibleTemplate();
});

When("the user resets the list criteria", async ({ messageTemplatesPage, messagingTemplateManagementPage, page }) => {
    if (page.url().includes("/messaging-template-management")) {
        await messagingTemplateManagementPage.resetCriteria();
        return;
    }
    await messageTemplatesPage.resetSearch();
});

Then("the search is cleared", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectSearchCleared();
});

Then("the unfiltered template list is restored", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectSearchClearedAndListRestored();
});

When("the user applies the Template Name filter using Contains All and part of that name", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.applyTemplateNameFilter();
});

Then("the filtered list includes the exact E2E-owned template", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectSelectedTemplatePassesFilter();
});

Then("every displayed template matches the applied name filter", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectEveryTemplateNameMatchesFilter();
});

When("the user adds Template Name as a sort criterion", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.addTemplateNameSort();
});

Then("the list shows two sort criteria applied", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectTwoSortsApplied();
});

When("the user resets the sort criteria", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.resetSortCriteria();
});

Then("the sort selection returns to Created At", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectCreatedAtIsTheSortCriterion();
});

Given("two E2E-owned templates with distinct names are available", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.prepareTwoOwnedTemplates();
});

When("the user sorts the Template Name column in ascending order", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.sortTemplateNames("ascending");
});

Then("the E2E-owned templates appear in ascending name order", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectOwnedTemplatesInNameOrder("ascending");
});

When("the user sorts the Template Name column in descending order", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.sortTemplateNames("descending");
});

Then("the E2E-owned templates appear in descending name order", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectOwnedTemplatesInNameOrder("descending");
});

Given("more than 20 templates are available", async ({ messageTemplatesPage, $testInfo }) => {
    const hasMore = await messageTemplatesPage.prepareFirstListPage();
    if (!hasMore) $testInfo.skip(true, "The account has no second 20-template page to verify.");
});

When("the user selects a page size of 20", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.selectPageSize(20);
});

When("the user opens the next template list page", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectNextListPage();
});

Then("the next page of templates is displayed", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectListPageChanged();
});

When("the user returns to the previous template list page", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectPreviousListPage();
});

Then("the first template list page is displayed", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectFirstListPage();
});

Given("an E2E-owned template with saved content is available", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.setUpOwnedTemplateForMutation("message template details");
});

When("the user opens that template's details", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openDetailsForSelectedTemplate();
});

Then("the details panel shows the template name and metadata", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectDetailsMetadata();
});

Then("the details panel shows the saved subject and body", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectDetailsContent();
});

Given("an E2E-owned template with a known subject and body is available", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.setUpOwnedTemplateForMutation("message template preview");
});

When("the user opens that template's Preview", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openPreviewForSelectedTemplate();
});

Then("the preview shows the template's saved subject and body", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectPreviewContent();
});

Given("no saved views are available to the account", async ({ messageTemplatesPage, $testInfo }) => {
    const isEmpty = await messageTemplatesPage.verifyNoSavedViewsAvailable();
    if (!isEmpty) $testInfo.skip(true, "Saved Views are available to this account; the empty-state scenario does not apply.");
});

When("the user opens Saved Views", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openSavedViews();
});

Then("the dialog says no available saved views were found", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectNoSavedViewsMessage();
});

When("the user opens Table settings", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openTableSettings();
});

Then("the available page sizes include 20, 50, 100 and 200", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectSupportedPageSizes();
});

Then("Table settings shows 20 as the selected page size", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectPageSizeSelected(20);
});

Given("the Created At column is visible", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.ensureCreatedAtColumnVisible();
});

When("the user hides the Created At column in Table settings", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.hideCreatedAtColumn();
});

Then("the Created At column is no longer shown in the list", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectCreatedAtColumnHidden();
});

When("the user restores the Created At column in Table settings", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.restoreCreatedAtColumn();
});

Then("the Created At column is shown in the list", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectCreatedAtColumnVisible();
});

When("the user creates an Email template for the Report domain and Report Shared type", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.beginCreateTemplate("message template creation");
});

When("the user enters a unique E2E template name and subject with realistic body content", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.enterUniqueTemplateContent();
});

When("the user completes the template wizard", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.completeTemplateWizard();
});

Then("the template creation completes successfully", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectTemplateCreated();
});

Then("the exact E2E-owned template appears in the list with its saved subject and body", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectTemplateCreated();
});

When("the user starts creating a template with a unique E2E name", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.beginCreateTemplate("message template cancelled creation");
});

When("the user cancels the template wizard before saving", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.cancelCreateWizard();
});

Then("the template wizard closes", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectWizardClosed();
});

Then("no template with that E2E name appears in the list", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectTemplateNameAbsent();
});

Given("an E2E-owned template is available", async ({ messageTemplatesPage, $testInfo }) => {
    const label = $testInfo.title.includes("Cancel a template rename") ? "message template rename cancellation" : "message template rename";
    await messageTemplatesPage.setUpOwnedTemplateForMutation(label);
});

When("the user renames that template to a unique E2E name", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.renameSelectedTemplate();
});

Then("the exact E2E-owned template appears with the new name", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectRenamedTemplate();
});

Then("the previous name is no longer associated with that template", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectRenamedTemplate();
});

When("the user changes its name in the Rename Template dialog", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openRenameDialogForSelectedTemplate();
});

When("the user cancels the rename", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.cancelRename();
});

Then("the exact E2E-owned template retains its original name", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectRenameCancelled();
});

Given("an E2E-owned template with known saved content is available", async ({ messageTemplatesPage, $testInfo }) => {
    const label = $testInfo.title.includes("Cancel template content edits") ? "message template content edit cancellation" : "message template content edit";
    await messageTemplatesPage.setUpOwnedTemplateForMutation(label);
});

When("the user updates its subject to a unique E2E value and its body to realistic text", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openContentEditorForSelectedTemplate();
    await messageTemplatesPage.updateSelectedContent();
});

When("the user saves the content changes", async ({ messageTemplatesPage, messagingTemplateManagementPage, page }) => {
    if (page.url().includes("/messaging-template-management")) {
        await messagingTemplateManagementPage.saveContentChanges();
        return;
    }
    await messageTemplatesPage.saveContentChanges();
});

Then("the exact E2E-owned template shows the updated subject and body", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectContentChangesSaved();
});

When("the user changes its subject and body in the content editor", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openContentEditorForSelectedTemplate();
    await messageTemplatesPage.editSelectedContentWithoutSaving();
});

When("the user cancels the content changes", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.cancelContentChanges();
});

Then("the exact E2E-owned template retains its original subject and body", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectOriginalContentRetained();
});

Given("an E2E-owned non-default template is available", async ({ messageTemplatesPage, $testInfo }) => {
    if ($testInfo.title.includes("Set an E2E-owned template as the default")) {
        const canRestore = await messageTemplatesPage.prepareDefaultScenario();
        if (!canRestore) $testInfo.skip(true, "No matching E2E-owned current default is available to restore safely.");
        return;
    }
    const label = $testInfo.title.includes("Cancel deletion") ? "message template deletion cancellation" : "message template deletion";
    await messageTemplatesPage.setUpOwnedNonDefaultTemplateForMutation(label);
});

When("the user sets that template as default", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.setSelectedTemplateAsDefault();
});

Then("the exact E2E-owned template is shown as the default", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectSelectedTemplateDefault();
});

When("the user opens the Delete Template confirmation for that template", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.openDeleteConfirmationForSelectedTemplate();
});

When("the user cancels the deletion", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.cancelDelete();
});

Then("the confirmation closes", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectDeleteConfirmationClosed();
});

Then("the exact E2E-owned template remains in the list", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectSelectedTemplateStillVisible();
});

When("the user confirms deletion of that template", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.confirmDeleteAction();
});

Then("the deletion completes successfully", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectDeletionCompleted();
});

Then("the exact E2E-owned template is no longer in the list after refresh", async ({ messageTemplatesPage }) => {
    await messageTemplatesPage.expectSelectedTemplateAbsentAfterRefresh();
});
