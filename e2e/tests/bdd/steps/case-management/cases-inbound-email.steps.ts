import { createBdd } from "playwright-bdd";
import { test } from "../../fixtures/base.fixture";
import { withCasesPrerequisite } from "./prerequisite-steps";

const { Given, When, Then } = createBdd(test);

async function prepare(action: () => Promise<void>, timeout = 720_000): Promise<void> {
    test.setTimeout(timeout);
    await withCasesPrerequisite(action);
}

Given("a controlled email channel and an authorized known E2E customer sender are available", async ({ casesInboundEmailPage }) => {
    await prepare(async () => {
        casesInboundEmailPage.customerAccount();
        await casesInboundEmailPage.prepare("known");
    });
});
When("the customer sends a uniquely identifiable inbound email", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.sendInitial();
});
Then("the newly created case identifies that email, Email as origin and System as creator", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectCreatedBySystem();
});
Given("a controlled email channel and an authorized E2E customer with available CRM data", async ({ casesInboundEmailPage }) => {
    await prepare(() => casesInboundEmailPage.prepareCrmCustomer());
});
When("the customer sends a uniquely identifiable inbound email with a recognized customer identifier", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.sendInitial(casesInboundEmailPage.customerAccount());
});
Then("the exact new case shows the matching customer and available service data from CRM", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectCrmCustomer();
});
Then("the exact new case activity records its creation by System", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectSystemCreationActivity();
});
Then("the email feed shows the received message", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectReceivedMessage();
});
Given("a controlled known E2E customer sender and case creation email notification are configured", async ({ casesInboundEmailPage }) => {
    await prepare(() => casesInboundEmailPage.prepareCreationNotification());
});
Then("the exact new case is created", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectKnownCustomer();
});
Then("the configured ticket creation notification for that case appears in Mailpit", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectCreationNotification();
});

Given("a controlled sender is absent from customer data", async ({ casesInboundEmailPage }) => {
    await prepare(() => casesInboundEmailPage.prepare("unknown"));
});
When("the sender submits an inbound email without a customer number or name", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.sendInitial();
});
Then("the exact new case has no customer and shows Pending Customer Reply", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectPendingWithoutCustomer();
});
Then("the account verification request for that case appears in Mailpit with a Reply-To address", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectVerificationEmail();
});

Given("an E2E case without a customer is Pending Customer Reply after an inbound email from a controlled unknown sender", async ({ casesInboundEmailPage }) => {
    await prepare(async () => {
        casesInboundEmailPage.customerAccount();
        await casesInboundEmailPage.prepare("unknown");
        await casesInboundEmailPage.sendInitial();
        await casesInboundEmailPage.expectPendingWithoutCustomer();
    }, 1_320_000);
});
Given("its account verification request is available in Mailpit with a Reply-To address", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectVerificationEmail();
});
When("the sender emails a valid authorized E2E customer account number to that Reply-To address", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.sendVerificationReply();
});
Then("the exact same case becomes Open", async ({ casesInboundEmailPage }) => {
    await casesInboundEmailPage.expectReopened();
});
