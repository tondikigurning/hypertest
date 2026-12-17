import { createBdd } from "playwright-bdd";
import { test } from "../../fixtures/base.fixture";
import { withCasesPrerequisite } from "./prerequisite-steps";

const { Given, When, Then } = createBdd(test);

Given("an accessible case has no related cases and offers Add Case Relation", async ({ casesRelationPage }) => { await withCasesPrerequisite(() => casesRelationPage.prepareEmpty()); });
Given("another accessible E2E case is available as a reference", async ({ casesRelationPage }) => { await withCasesPrerequisite(() => casesRelationPage.prepareReference()); });
When("the user searches for a ticket number that does not match a case", async ({ casesRelationPage }) => { await casesRelationPage.searchMissing(); });
Then("the case search shows {string}", async ({ casesRelationPage }, message: string) => { await casesRelationPage.expectMissing(message); });
When("the user closes the search and cancels Add Case Relation", async ({ casesRelationPage }) => { await casesRelationPage.cancelSearch(); });
When("the user searches for and selects that case by ticket number", async ({ casesRelationPage }) => { await casesRelationPage.searchAndSelect(); });
Then("the dialog shows the selected case number and summary", async ({ casesRelationPage }) => { await casesRelationPage.expectSelected(); });
When("the user returns to ticket search and cancels Add Case Relation", async ({ casesRelationPage }) => { await casesRelationPage.backAndCancel(); });
Then("the related case list remains empty", async ({ casesRelationPage }) => { await casesRelationPage.expectEmpty(); });
Given("two distinct identified E2E-owned cases are eligible for a relation", async ({ casesRelationPage }) => { await withCasesPrerequisite(() => casesRelationPage.prepareOwnedPair()); });
Given("two identified E2E-owned Open email cases have the same customer and CTS", async ({ casesPage }) => { await withCasesPrerequisite(() => casesPage.prepareInboundMergePair()); });
When("the user opens one case and confirms Merge from the duplicate case card in Related Case", async ({ casesPage }) => { await withCasesPrerequisite(async () => { await casesPage.prepareInboundMergeAction(); await casesPage.confirmInboundMerge(); }); });
Then("the newer case is Closed and the older case remains the surviving case", async ({ casesPage }) => { await casesPage.expectInboundMergeOutcome(); });
When("the user adds the second case by its ticket number to the first case and saves", async ({ casesRelationPage }) => { await casesRelationPage.saveOwnedRelation(); });
Then("the first case Related Case list shows the exact second case after reloading and both retain their prior statuses", async ({ casesRelationPage }) => { await casesRelationPage.expectOwnedRelationAndStatuses(); });
When("the user confirms merging the duplicate into the master", async ({ casesPage }) => { await withCasesPrerequisite(() => casesPage.mergeDuplicateIntoMaster()); });
Then("the exact duplicate is no longer an independent active case and the master Merged Cases feed shows its interactions", async ({ casesPage }) => { await casesPage.expectMergedDuplicate(); });
