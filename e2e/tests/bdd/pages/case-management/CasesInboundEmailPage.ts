import { randomUUID } from "node:crypto";
import { errors, expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { e2eValue } from "../../utils/e2e-test-data";
import { GmailSender } from "../../utils/gmail";
import { CasesPrerequisiteError, type CasesPage } from "./CasesPage";

const CASE_WAIT = 300_000;
const CASE_POLL_INTERVALS = [5_000, 10_000, 15_000];
const MAILPIT_WAIT = 120_000;
const MAILPIT = "https://mailpit.stt1.hyperscal.com";
const REPLY_ADDRESS = /^converge\.replies\+c_[a-z0-9]+@stt\.inbound\.hyperscal\.io$/i;
const PENDING = /^Pending(?: to)? Customer Reply$/i;

type MailpitSummary = { ID: string; Subject: string };
type MailpitMessage = { Subject: string; ReplyTo?: { Address: string }[] };

/** Exact email, case and Mailpit identities captured inside one scenario. */
export class CasesInboundEmailPage {
    private readonly gmail = new GmailSender();
    private readonly subject = `${e2eValue("inbound email")} ${randomUUID().slice(0, 8)}`;
    private destination = "";
    private caseNumber = "";
    private replyTo = "";
    private verificationSubject = "";
    private expectedProduct = "";
    private notificationSubjectTemplate = "";

    constructor(private readonly page: Page, private readonly cases: CasesPage, private readonly testInfo: TestInfo) {}

    async prepare(sender: "unknown" | "known"): Promise<void> {
        const address = (sender === "unknown" ? process.env.E2E_CASE_INBOUND_UNKNOWN_SENDER_EMAIL
            : process.env.E2E_CASE_INBOUND_KNOWN_SENDER_EMAIL)?.trim();
        const passwordKey = sender === "unknown" ? "E2E_CASE_GMAIL_PASSWORD" : "E2E_CASE_GMAIL_KNOWN_PASSWORD";
        if (!address || !process.env[passwordKey]) {
            throw new CasesPrerequisiteError(`Set E2E_CASE_INBOUND_${sender.toUpperCase()}_SENDER_EMAIL and ${passwordKey} for the controlled ${sender} sender.`);
        }
        if (process.env.E2E_CASE_INBOUND_KNOWN_SENDER_EMAIL?.trim().toLowerCase() ===
            process.env.E2E_CASE_INBOUND_UNKNOWN_SENDER_EMAIL?.trim().toLowerCase()) {
            throw new CasesPrerequisiteError("Known and unknown sender accounts must be distinct.");
        }
        this.destination = process.env.E2E_CASE_INBOUND_DESTINATION_EMAIL?.trim() ?? "";
        if (!/^converge\.[a-z0-9._-]+@stt\.inbound\.hyperscal\.io$/i.test(this.destination)) {
            throw new CasesPrerequisiteError("Set E2E_CASE_INBOUND_DESTINATION_EMAIL to a controlled Converge STT1 inbound address.");
        }
        for (let attempt = 0; ; attempt++) {
            try {
                await this.cases.navigateTo({ waitUntil: "commit", timeout: 45_000 });
                break;
            } catch (error) {
                const transient = error instanceof errors.TimeoutError ||
                    (error instanceof Error && /net::ERR_(?:CONNECTION_TIMED_OUT|CONNECTION_RESET|TIMED_OUT)/.test(error.message));
                if (!transient || attempt >= 2) throw error;
            }
        }
        this.cases.assertNonProduction();
        if (new URL(this.page.url()).origin !== "https://converge.stt1.hyperscal.com") {
            throw new CasesPrerequisiteError("Email-to-case and Mailpit have been configured for Converge STT1 only.");
        }
        await this.cases.searchFor(this.subject);
        await expect(this.caseRow).toHaveCount(0);
        await this.gmail.signIn(address);
    }

    async sendInitial(account?: string): Promise<void> {
        const body = account ? `Account number: ${account}\n\nPlease check my connection.` : "Please check my connection.";
        await this.gmail.send({ recipient: this.destination, subject: this.subject, body }, this.testInfo);
    }

    private get caseRow(): Locator {
        return this.page.getByRole("table").locator("tbody tr").filter({
            has: this.page.getByRole("cell", { name: this.subject, exact: true }),
        });
    }

    private async cell(header: string): Promise<Locator> {
        const headers = await this.page.getByRole("table").getByRole("columnheader").allTextContents();
        const index = headers.findIndex((text) => text.trim() === header);
        if (index < 0) throw new Error(`The Cases table does not expose the ${header} column.`);
        return this.caseRow.getByRole("cell").nth(index);
    }

    private async refreshCases(): Promise<void> {
        // Refresh the data in place while keeping the exact subject filter.
        // In STT1, even a ready Case List can time out on a full page reload.
        const refresh = this.page.getByRole("button", { name: "Refresh", exact: true });
        try {
            await refresh.click({ timeout: 5_000 });
        } catch (error) {
            if (!(error instanceof errors.TimeoutError)) throw error;
        }
    }

    async expectNewCase(): Promise<void> {
        await expect.poll(async () => {
            await this.refreshCases();
            return this.caseRow.count();
        }, { timeout: CASE_WAIT, intervals: CASE_POLL_INTERVALS, message: "Wait for exactly one case with the Gmail message's unique subject" }).toBe(1);
        this.caseNumber = (await (await this.cell("Case Number")).innerText()).trim();
        if (!/^(?:HS-)?\d{6}-\d+$/.test(this.caseNumber)) throw new Error("The exact inbound case did not have a valid case number.");
        await expect(await this.cell("Case Source")).toHaveText("Email");
    }

    async expectPendingWithoutCustomer(): Promise<void> {
        await this.expectNewCase();
        await expect(await this.cell("Status")).toHaveText(PENDING);
        await expect(await this.cell("Customer Name")).toHaveText(/^(?:[-–—]|N\/A)?$/);
        await expect(await this.cell("Customer No")).toHaveText(/^(?:[-–—]|N\/A)?$/);
    }

    async expectKnownCustomer(): Promise<void> {
        await this.expectNewCase();
        const actual = (await (await this.cell("Customer No")).innerText()).trim();
        expect(actual === this.customerAccount(), "The inbound case is linked to the configured customer").toBe(true);
    }

    private async openExactCase(): Promise<void> {
        if (!this.caseNumber) throw new Error("Capture the case number before opening the case detail.");
        await expect(await this.cell("Case Number")).toHaveText(this.caseNumber);
        await this.caseRow.click();
        await this.page.getByRole("button", { name: "View Case Detail", exact: true }).click();
        await this.cases.expectCaseInformationFor(this.caseNumber);
    }

    async expectCreatedBySystem(): Promise<void> {
        await this.expectKnownCustomer();
        await this.openExactCase();
        const field = this.page.getByRole("term").filter({ has: this.page.getByText("Created By", { exact: true }) });
        await expect(field.locator("../..").getByRole("definition")).toHaveText("System");
    }

    async prepareCrmCustomer(): Promise<void> {
        this.expectedProduct = process.env.E2E_CASE_INBOUND_CRM_PRODUCT?.trim() ?? "";
        if (!this.expectedProduct) throw new CasesPrerequisiteError("Set E2E_CASE_INBOUND_CRM_PRODUCT to the exact configured customer's service product.");
        this.customerAccount();
        await this.prepare("known");
    }

    async expectCrmCustomer(): Promise<void> {
        await this.expectKnownCustomer();
        await expect(await this.cell("Customer Product")).toHaveText(this.expectedProduct);
    }

    async expectSystemCreationActivity(): Promise<void> {
        await this.expectKnownCustomer();
        await this.openExactCase();
        await this.page.locator("button").filter({ has: this.page.locator("i.i-timeline-event-text") }).click();
        const activity = this.page.getByText("Activities", { exact: true }).locator("../..");
        const entry = activity.locator("p:has(+ div span)").filter({ hasText: /created (?:the |a |this )?case|case (?:was )?created/i });
        await expect(entry.locator("..").getByText("System", { exact: true })).toBeVisible();
    }

    async expectReceivedMessage(): Promise<void> {
        const external = this.page.getByRole("button", { name: "Switch to External", exact: true });
        if (await external.isVisible()) await external.click();
        const entry = this.page.getByRole("button").filter({ has: this.page.getByText(this.subject, { exact: true }) });
        await expect(entry).toBeVisible();
    }

    private async mailpit<T>(path: string): Promise<T | null> {
        try {
            const response = await fetch(new URL(path, MAILPIT), { redirect: "error", signal: AbortSignal.timeout(12_000) });
            if (response.status >= 500) return null;
            if (!response.ok) throw new Error(`Mailpit returned HTTP ${response.status}.`);
            return await response.json() as T;
        } catch (error) {
            if ((error instanceof DOMException && error.name === "TimeoutError") || error instanceof TypeError) return null;
            throw error;
        }
    }

    private async findMailpitMessage(subject: string, loadDetails = false): Promise<MailpitMessage> {
        const query = new URLSearchParams({ query: `subject:"${subject.replaceAll('"', "")}"` });
        let message: MailpitMessage | null = null;
        let successfulSearches = 0;
        try {
            await expect.poll(async () => {
                const result = await this.mailpit<{ messages: MailpitSummary[] }>(`/api/v1/search?${query}`);
                if (result) successfulSearches++;
                const matches = result?.messages.filter(({ Subject }) => Subject === subject) ?? [];
                if (matches.length > 1) throw new Error("Mailpit contains multiple notifications for the exact case subject.");
                if (!matches.length) return false;
                message = loadDetails
                    ? await this.mailpit<MailpitMessage>(`/api/v1/message/${encodeURIComponent(matches[0].ID)}`)
                    : matches[0];
                return message?.Subject === subject;
            }, { timeout: MAILPIT_WAIT, intervals: [2_000, 4_000, 5_000], message: "Wait for the case-specific notification in Mailpit" }).toBe(true);
        } catch (error) {
            if (error instanceof Error && error.message.includes("Timeout 120000ms exceeded")) {
                throw new Error(successfulSearches
                    ? "The case-specific notification did not become available in Mailpit within two minutes."
                    : "Mailpit could not be reached during the two-minute notification wait.", { cause: error });
            }
            throw error;
        }
        if (!message) throw new Error("The exact case notification was not accessible in Mailpit.");
        return message;
    }

    async expectVerificationEmail(): Promise<void> {
        if (!this.caseNumber) throw new Error("Capture the exact inbound case number before looking up its verification email.");
        this.verificationSubject = `${this.caseNumber.replace(/^HS-/, "")} - Account Verification Required`;
        const message = await this.findMailpitMessage(this.verificationSubject, true);
        const addresses = message.ReplyTo ?? [];
        if (message.Subject !== this.verificationSubject || addresses.length !== 1 || !REPLY_ADDRESS.test(addresses[0].Address)) {
            throw new Error("The case verification request does not have a unique STT1 case Reply-To address.");
        }
        this.replyTo = addresses[0].Address;
    }

    async prepareCreationNotification(): Promise<void> {
        this.notificationSubjectTemplate = process.env.E2E_CASE_INBOUND_NOTIFICATION_SUBJECT?.trim() ?? "";
        if (!this.notificationSubjectTemplate.includes("{caseNumber}")) {
            throw new CasesPrerequisiteError("Set E2E_CASE_INBOUND_NOTIFICATION_SUBJECT to the configured ticket creation subject containing {caseNumber}.");
        }
        this.customerAccount();
        await this.prepare("known");
    }

    async expectCreationNotification(): Promise<void> {
        if (!this.caseNumber) throw new Error("Capture the exact inbound case number before looking up its creation notification.");
        await this.findMailpitMessage(this.notificationSubjectTemplate.replaceAll("{caseNumber}", this.caseNumber.replace(/^HS-/, "")));
    }

    customerAccount(): string {
        const account = process.env.E2E_CASE_CUSTOMER_ID?.trim() ?? "";
        if (!/^\d{13}$/.test(account)) {
            throw new CasesPrerequisiteError("Set E2E_CASE_CUSTOMER_ID to an authorized 13-digit test customer account.");
        }
        return account;
    }

    async sendVerificationReply(): Promise<void> {
        if (!this.replyTo || !this.caseNumber) throw new Error("Find the case's exact Mailpit verification request before replying.");
        await expect(await this.cell("Case Number")).toHaveText(this.caseNumber);
        await expect(await this.cell("Status")).toHaveText(PENDING);
        await this.gmail.send({
            recipient: this.replyTo,
            subject: `Re: ${this.verificationSubject}`,
            body: `Account number: ${this.customerAccount()}`,
        }, this.testInfo);
    }

    async expectReopened(): Promise<void> {
        if (!this.caseNumber) throw new Error("Capture the original case number before checking the reply result.");
        const expectedCustomer = this.customerAccount();
        await expect.poll(async () => {
            await this.refreshCases();
            if (await this.caseRow.count() !== 1) return false;
            const caseNumber = (await (await this.cell("Case Number")).innerText()).trim();
            if (caseNumber !== this.caseNumber) throw new Error("The matching case number changed after customer reply.");
            const status = (await (await this.cell("Status")).innerText()).trim();
            const customer = (await (await this.cell("Customer No")).innerText()).trim();
            return status === "Open" && customer === expectedCustomer;
        }, {
            timeout: CASE_WAIT,
            intervals: CASE_POLL_INTERVALS,
            message: "Wait for the exact case to become Open with the replying customer linked",
        }).toBe(true);
    }
}
