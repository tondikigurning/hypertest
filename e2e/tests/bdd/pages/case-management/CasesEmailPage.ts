import { expect, type Locator, type Page } from "@playwright/test";
import { e2eValue } from "../../utils/e2e-test-data";
import { CasesPrerequisiteError, type CasesPage } from "./CasesPage";

/** Email drafts and sending to the selected case customer. */
export class CasesEmailPage {
    private draftSubject = "";
    private hasDraft = false;
    private testRecipient = "";
    private priorEmailActivities = 0;

    constructor(private readonly page: Page, private readonly cases: CasesPage) {}
    private get composer(): Locator { return this.page.getByTestId("case-composer"); }
    private get subject(): Locator { return this.composer.getByRole("textbox", { name: "Subject", exact: true }); }
    private get body(): Locator { return this.composer.getByRole("textbox", { name: "Email body", exact: true }); }
    private get send(): Locator { return this.composer.getByRole("button", { name: "Preview & Send", exact: true }); }

    async open(): Promise<void> {
        const external = this.page.getByRole("button", { name: "Switch to External", exact: true });
        if (await external.isVisible().catch(() => false)) await external.click();
        await this.page.getByRole("tab", { name: /Email$/ }).click();
        await expect(this.composer).toBeVisible();
        if (!(await this.subject.isVisible().catch(() => false))) await this.composer.getByRole("button").first().click();
        await expect(this.subject).toBeVisible();
    }
    async prepareEditable(clear: boolean): Promise<void> {
        await this.cases.openOwnedCase("In Progress", true);
        await this.open();
        if (!(await this.subject.isEnabled())) throw new CasesPrerequisiteError("The sampled owned case does not permit email drafting.");
        if (clear) {
            await this.composer.getByRole("button", { name: "Discard", exact: true }).click();
            await expect(this.send).toBeDisabled();
        }
    }
    async enterSubject(label = "unsent email draft"): Promise<void> {
        for (const candidate of [label, `${label} retry`]) {
            const value = e2eValue(candidate);
            if (!(await this.page.getByText(value, { exact: true }).isVisible().catch(() => false))) {
                this.draftSubject = value;
                this.hasDraft = true;
                await this.subject.fill(value);
                return;
            }
        }
        throw new CasesPrerequisiteError("No collision-free draft subject was available.");
    }
    async enterBody(): Promise<void> { this.hasDraft = true; await this.body.fill("Please provide an update on this request."); }
    async clearSubject(): Promise<void> { this.hasDraft = true; await this.subject.fill(""); }
    async discard(): Promise<void> {
        await this.composer.getByRole("button", { name: "Discard", exact: true }).click();
        this.hasDraft = false;
    }
    async cleanup(): Promise<void> {
        if (!this.hasDraft) return;
        const preview = this.page.getByRole("dialog").filter({ has: this.page.getByRole("button", { name: "Back to edit", exact: true }) });
        if (await preview.isVisible().catch(() => false)) await preview.getByRole("button", { name: "Back to edit", exact: true }).click();
        if (await this.composer.isVisible().catch(() => false)) await this.discard();
    }
    async expectCleared(): Promise<void> { await expect(this.subject).toHaveText(""); await expect(this.body).toHaveText(""); }
    async expectSendEnabled(enabled: boolean): Promise<void> { if (enabled) await expect(this.send).toBeEnabled(); else await expect(this.send).toBeDisabled(); }
    async expectDraftAbsent(): Promise<void> {
        if (!this.draftSubject) throw new Error("No draft subject was captured.");
        await expect(this.page.getByText(this.draftSubject, { exact: true })).toHaveCount(0);
    }
    async expectBlockedFields(): Promise<void> { await expect(this.subject).toBeDisabled(); await expect(this.body).toBeDisabled(); await expect(this.send).toBeDisabled(); }
    async expectMessage(message: string): Promise<void> { await expect(this.composer.getByText(message, { exact: true })).toBeVisible(); }

    async prepareCustomerSend(): Promise<void> {
        await this.prepareEditable(false);
        this.cases.assertNonProduction();
        await this.cases.assertOwnedCase();
        const emailField = this.page.getByRole("term").filter({ has: this.page.getByText("Email", { exact: true }) }).first().locator("../..").getByRole("definition");
        await expect(emailField).toBeVisible({ timeout: 30_000 });
        const recipient = (await emailField.innerText()).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
            throw new CasesPrerequisiteError("The selected E2E case has no valid customer email address.");
        }
        if ((await this.subject.innerText()).trim() || (await this.body.innerText()).trim()) {
            throw new CasesPrerequisiteError("The selected case already has an email draft; refusing to replace it.");
        }
        await this.page.locator("button").filter({ has: this.page.locator("i.i-timeline-event-text") }).click();
        const activity = this.page.getByText("Activities", { exact: true }).locator("../..");
        await expect(activity.locator("p:has(+ div span)").first()).toBeVisible();
        this.priorEmailActivities = await activity.getByText(/(?:sent|send).*email|email.*(?:sent|send)/i).count();
        await this.page.locator("button").filter({ has: this.page.locator("i.i-timeline-event-text") }).click();
        this.testRecipient = recipient;
    }

    async sendCustomerEmail(): Promise<void> {
        if (!this.testRecipient) throw new Error("No case customer email was prepared.");
        this.cases.assertNonProduction();
        await this.cases.assertOwnedCase();
        await this.enterSubject("customer test email");
        await this.enterBody();
        await this.send.click();
        const preview = this.page.getByRole("dialog").filter({ has: this.page.getByRole("button", { name: "Send email", exact: true }) });
        await expect(preview).toContainText(this.draftSubject);
        await expect(preview).toContainText(this.testRecipient);
        const addresses = (await preview.innerText()).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
        if (addresses.length !== 1 || addresses[0].toLowerCase() !== this.testRecipient.toLowerCase()) {
            throw new Error("Email preview contains unexpected recipients; refusing to send.");
        }
        // Do not retry an uncertain send or discard a draft after submission began.
        this.hasDraft = false;
        await preview.getByRole("button", { name: "Send email", exact: true }).click();
    }

    async expectSentEmailAndActivity(): Promise<void> {
        if (!this.draftSubject) throw new Error("No sent email subject was recorded.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.cases.assertOwnedCase();
        await expect(this.page.getByText(this.draftSubject, { exact: true })).toBeVisible({ timeout: 30_000 });
        await this.page.locator("button").filter({ has: this.page.locator("i.i-timeline-event-text") }).click();
        const activity = this.page.getByText("Activities", { exact: true }).locator("../..");
        await expect.poll(() => activity.getByText(/(?:sent|send).*email|email.*(?:sent|send)/i).count(), { timeout: 30_000 }).toBeGreaterThan(this.priorEmailActivities);
    }
}
