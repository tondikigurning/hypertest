import { expect, type Locator, type Page } from "@playwright/test";
import { e2eValue } from "../../utils/e2e-test-data";
import { CasesPrerequisiteError, type CasesPage } from "./CasesPage";

/** Case relation previews and guarded changes to identified E2E-owned cases. */
export class CasesRelationPage {
    private reference = "";
    private referenceSubject = "";
    private sourceNumber = "";
    private sourceSubject = "";
    private sourceStatus = "";
    private referenceStatus = "";

    constructor(private readonly page: Page, private readonly cases: CasesPage) {}
    private dialog(): Locator { return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Add Case Relation", exact: true }) }); }
    private async drawer(icon: "i-vector-triangle" | "i-file-stack"): Promise<void> {
        await this.page.locator("button").filter({ has: this.page.locator(`i.${icon}`) }).click();
    }
    async prepareEmpty(): Promise<void> {
        await this.cases.openAccessibleCase();
        await this.drawer("i-vector-triangle");
        if (!(await this.page.getByText("Currently there are no related cases. Add a case from the button above.", { exact: true }).isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("The sampled owned case already has related cases.");
        }
    }
    async prepareReference(): Promise<void> {
        await this.drawer("i-file-stack");
        const history = this.page.getByText("Ticket History", { exact: true }).locator("../../../../..");
        const candidate = history.getByRole("button").filter({ hasText: /E2E\s/i }).filter({ hasNotText: "Current" }).first();
        if (!(await candidate.isVisible().catch(() => false))) throw new CasesPrerequisiteError("No other accessible E2E case is available in ticket history.");
        const text = await candidate.innerText();
        const match = text.match(/HS-\d+-\d+/);
        if (!match) throw new CasesPrerequisiteError("The reference case did not show its identity.");
        this.reference = match[0];
        await this.drawer("i-vector-triangle");
    }
    async searchMissing(): Promise<void> {
        await this.page.getByRole("button", { name: "Add Case Relation", exact: true }).click();
        await this.dialog().getByRole("textbox", { name: "Search Ticket No" }).fill(e2eValue("missing case relation"));
    }
    async expectMissing(message: string): Promise<void> { await expect(this.page.getByText(message, { exact: true })).toBeVisible(); }
    async cancelSearch(): Promise<void> {
        await this.page.keyboard.press("Escape");
        await this.dialog().getByRole("button", { name: "Cancel", exact: true }).click();
    }
    async searchAndSelect(): Promise<void> {
        if (!this.reference) throw new Error("No reference case was captured.");
        await this.page.getByRole("button", { name: "Add Case Relation", exact: true }).click();
        await this.dialog().getByRole("textbox", { name: "Search Ticket No" }).fill(this.reference);
        const option = this.page.getByRole("option").filter({ hasText: this.reference });
        await expect(option).toHaveCount(1);
        const paragraphs = await option.locator("p").allTextContents();
        this.referenceSubject = paragraphs.map((value) => value.trim()).find((value) => /^E2E\s/i.test(value)) ?? "";
        if (!this.referenceSubject) throw new CasesPrerequisiteError("The reference result did not establish its E2E subject.");
        await option.click();
    }
    async expectSelected(): Promise<void> {
        if (!this.reference || !this.referenceSubject) throw new Error("No reference case summary was captured.");
        await expect(this.dialog()).toContainText(this.reference);
        await expect(this.dialog()).toContainText(this.referenceSubject);
    }
    async backAndCancel(): Promise<void> {
        await this.dialog().getByRole("button", { name: "Back", exact: true }).click();
        await this.dialog().getByRole("button", { name: "Cancel", exact: true }).click();
    }
    async expectEmpty(): Promise<void> { await expect(this.page.getByText("Currently there are no related cases. Add a case from the button above.", { exact: true })).toBeVisible(); }

    async prepareOwnedPair(): Promise<void> {
        // This selector waits for the E2E search response and the matching rendered rows.
        await this.cases.navigateTo();
        const pipelineName = "In Progress";
        // A relation may connect E2E cases under different customers.
        await this.cases.selectOwnedCase(undefined, false, undefined, true, false, false, new Set(), false, pipelineName);
        const rows = this.page.getByRole("table").getByRole("rowgroup").last().getByRole("row");
        const candidates: Array<{ number: string; subject: string; status: string }> = [];
        for (let index = 0; index < await rows.count(); index += 1) {
            const cells = rows.nth(index).getByRole("cell");
            const account = (await cells.nth(3).innerText()).trim();
            const subject = (await cells.nth(4).innerText()).trim();
            const status = (await cells.nth(8).innerText()).trim();
            const number = (await cells.first().innerText()).trim();
            if (account && account !== "-" && /^E2E\s/i.test(subject) && number && status
                && status === pipelineName) {
                candidates.push({ number, subject, status });
            }
        }
        const source = candidates[0];
        const references = candidates.filter((candidate) => candidate.number !== source?.number);
        if (!source || references.length === 0) {
            throw new CasesPrerequisiteError(`Two distinct E2E cases are required in the ${pipelineName} pipeline.`);
        }
        this.sourceNumber = source.number;
        this.sourceSubject = source.subject;
        this.sourceStatus = source.status;
        await this.cases.searchSelectedCase();
        await this.cases.openSelectedCase();
        await this.cases.expectSelectedCase();
        await expect(this.page.getByRole("tab", { name: new RegExp(`^${this.sourceNumber}\\s`) })).toBeVisible();
        await this.drawer("i-vector-triangle");
        await expect(this.page.getByRole("button", { name: /Add Case Relation/ })).toBeVisible();
        for (const reference of references) {
            const matches = this.page.getByText(reference.number, { exact: true });
            const visible = (await Promise.all((await matches.all()).map((match) => match.isVisible()))).some(Boolean);
            if (visible) continue;
            this.reference = reference.number;
            this.referenceSubject = reference.subject;
            this.referenceStatus = reference.status;
            return;
        }
        throw new CasesPrerequisiteError("All available E2E reference cases are already related to the selected case.");
    }

    async saveOwnedRelation(): Promise<void> {
        if (!this.sourceNumber || !this.sourceSubject || !this.reference || !this.referenceSubject) throw new Error("An owned case pair is required.");
        await expect(this.page.getByRole("tab", { name: new RegExp(`^${this.sourceNumber}\\s`) })).toBeVisible();
        const subject = this.page.getByRole("term").filter({ has: this.page.getByText("Subject", { exact: true }) }).first().locator("../..").getByRole("definition");
        await expect(subject).toHaveText(this.sourceSubject);
        const expectedReferenceSubject = this.referenceSubject;
        await this.searchAndSelect();
        if (this.referenceSubject !== expectedReferenceSubject) throw new Error("The selected reference case subject changed; refusing to save.");
        await this.expectSelected();
        await this.dialog().getByRole("button", { name: "Save", exact: true }).click();
    }

    async expectOwnedRelationAndStatuses(): Promise<void> {
        if (!this.sourceNumber || !this.reference || !this.sourceStatus || !this.referenceStatus) {
            throw new Error("The original case identities and statuses are required.");
        }
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await expect(this.page.getByRole("tab", { name: new RegExp(`^${this.sourceNumber}\\s`) })).toBeVisible();
        await this.drawer("i-vector-triangle");
        await expect(this.page.getByText(this.reference, { exact: true })).toBeVisible();
        await this.cases.navigateTo();
        for (const [number, status] of [[this.sourceNumber, this.sourceStatus], [this.reference, this.referenceStatus]]) {
            await this.cases.searchFor(number);
            const row = this.page.getByRole("table").getByRole("row").filter({ has: this.page.getByText(number, { exact: true }) });
            await expect(row).toHaveCount(1);
            await expect(row.getByRole("cell").nth(8)).toHaveText(status);
        }
    }
}
