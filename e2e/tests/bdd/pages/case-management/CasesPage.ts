import { expect, test, type Locator, type Page, type Response } from "@playwright/test";
import { dismissTencentWorkbenchIfPresent } from "../../utils/tencent-workbench-utils";
import { e2eValue } from "../../utils/e2e-test-data";
import { e2eCaseVariable, e2eCaseVariableName, e2eEntity, e2eMsp } from "../../utils/organization-options";
import { PipelineComponent } from "../../components/PipelineComponent";

const environment = (globalThis as typeof globalThis & {
    process?: { env?: Record<string, string | undefined> };
}).process?.env;

export class CasesPrerequisiteError extends Error {}

export function isAlreadyMergedConflict(path: string, status: number, reason: string): boolean {
    return /\/cases\/merge\/?$/i.test(path) && status === 409 && /cannot merge already merged case/i.test(reason);
}

const CREATE_CLASSIFICATION = "Complaint > Service > No Connection";
const WFM_DUMMY_PHONE = "9171234567";

export type InboundMergeCandidate = { number: string; subject: string; customer: string; cts: string; status: string; source: string };

export function findInboundMergePair(rows: InboundMergeCandidate[]): [InboundMergeCandidate, InboundMergeCandidate] | null {
    const eligible = rows.filter((row) => row.number && /^E2E\s/i.test(row.subject) && row.customer && row.customer !== "-"
        && row.cts.split(/\s*>\s*/).filter(Boolean).length === 3 && row.status === "Open" && row.source === "Email");
    for (let i = 0; i < eligible.length; i += 1) {
        const match = eligible.slice(i + 1).find((row) => row.number !== eligible[i].number
            && row.customer === eligible[i].customer && row.cts === eligible[i].cts);
        if (match) return [eligible[i], match];
    }
    return null;
}

export async function selectWfmMsp(page: Page, dialog: Locator, msp: string): Promise<void> {
    const exactName = new RegExp(`^${msp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    for (const label of ["Parent MSP", "Endorse to MSP"]) {
        const control = dialog.getByRole("button", { name: label, exact: true });
        if (!exactName.test((await control.innerText()).trim())) {
            await control.click();
            const menu = page.getByRole("menu");
            await menu.getByRole("textbox", { name: "Search..." }).fill(msp);
            await menu.getByRole("menuitem", { name: exactName }).click();
        }
        await expect(control).toHaveText(exactName);
    }
}

export function duplicateClassification(sky: boolean): { classification: string; outcome: string } {
    return sky
        ? { classification: CREATE_CLASSIFICATION, outcome: "Normal parameters" }
        : { classification: "Request > Billing & Payments > Billing Documents", outcome: "Statement of Account" };
}

/** Cases list and the read-only portions of the create dialog. */
export class CasesPage {
    private readonly pipeline: PipelineComponent;
    private previousCaseNumbers: string[] = [];
    private selectedCaseNumber: string | null = null;
    private searchedCaseNumber: string | null = null;
    private canceledSubject: string | null = null;
    private savedFields: string[] = [];
    private childSubject: string | null = null;
    private childParentCaseNumber: string | null = null;
    private createdChildCaseNumber: string | null = null;
    private ownedSubject: string | null = null;
    private ownedCustomer: string | null = null;
    private newSubject: string | null = null;
    private activeCreateClassifications: Set<string> | null = null;
    private selectedCreateClassification: string | null = null;
    private existingDuplicate: string | null = null;
    private mergeMasterCaseNumber: string | null = null;
    private mergeDuplicateCaseNumber: string | null = null;
    private mergeMasterCts: string[] = [];
    private mergeInteraction: string | null = null;
    private mergeSubmitted = false;
    private inboundMergePair: [InboundMergeCandidate, InboundMergeCandidate] | null = null;
    private editedOriginal: string | null = null;
    private editedSubject: string | null = null;
    private restoreAssignment = false;
    private createSubmitted = false;
    private endorsedWorkOrder: string | null = null;
    private resolutionOutcome = "";
    private watcherCandidate = "";
    private watcherOwner = "";
    private watcherMayNeedCleanup = false;
    private replacementCustomer = "";
    private replacementCustomerName = "";
    private customerChangeMayNeedCleanup = false;
    private classificationAlternatives: string[] = [];
    private newClassification: string[] = [];
    private handoverNote = "";
    private handoverTeam = "";
    private submissionStep = "";
    private submissionTeam = "";
    private caseTeamAtOpen = "";
    private previousActionAgent = "";

    constructor(private readonly page: Page) {
        this.pipeline = new PipelineComponent(page);
    }

    private get search(): Locator {
        return this.page.getByTestId("filter-search-input");
    }

    private get createDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Create New Case/ }) });
    }

    private get rows(): Locator {
        return this.page.getByRole("table").getByRole("rowgroup").last().getByRole("row");
    }

    assertNonProduction(): void {
        const host = new URL(this.page.url()).hostname.toLowerCase();
        if (!/^converge\.(?:dev|stt\d*|pp|qa\d*|uat\d*|staging)\.hyperscal\.com$/.test(host)) {
            throw new Error("Case customer-data mutations require a recognized non-production target.");
        }
    }

    async navigateTo(options?: { timeout?: number; waitUntil?: "commit" | "domcontentloaded" }): Promise<void> {
        await this.page.goto("/case-management/cases", { waitUntil: "domcontentloaded", ...options });
        await dismissTencentWorkbenchIfPresent(this.page);
        await expect(this.search).toBeVisible({ timeout: 60_000 });
        const reset = this.page.getByTestId("btn-clear-filters");
        if (await reset.isVisible().catch(() => false)) {
            await reset.click();
            await expect(this.search).toHaveValue("");
            await expect(this.page.getByRole("button", { name: /Filters Applied/ })).toBeHidden();
        }
    }

    async searchFor(value: string): Promise<void> {
        if (await this.search.inputValue() === value) return;
        const previousUrl = this.page.url();
        await this.search.fill(value);
        await this.search.press("Enter");
        await expect.poll(() => this.page.url(), { timeout: 30_000 }).not.toBe(previousUrl);
    }

    async searchForFirstCaseNumber(): Promise<void> {
        const row = this.rows.first();
        await expect(row).toBeVisible({ timeout: 30_000 });
        const number = (await row.getByRole("cell").first().innerText()).trim();
        if (!number) throw new Error("The first case row has no case number.");
        this.searchedCaseNumber = number;
        await this.searchFor(number);
    }

    async selectOwnedCase(
        status?: string,
        assignedToMe = false,
        classification?: string | RegExp,
        activeOnly = false,
        requireConfiguredCustomer = false,
        preferOldestCase = false,
        excludedCaseNumbers: Set<string> = new Set(),
        unassignedOnly = false,
        pipelineName = assignedToMe ? "Assigned to Me" : "All",
    ): Promise<void> {
        const customer = e2eCaseVariable("CUSTOMER_ID");
        if (requireConfiguredCustomer && !customer) throw new Error(`${e2eCaseVariableName("CUSTOMER_ID")} is required to identify an owned case.`);
        await this.navigateTo();
        await this.pipeline.selectTab(pipelineName);
        await this.pipeline.expectTabActive(pipelineName);
        if ((await this.search.inputValue()).trim().toUpperCase() !== "E2E") await this.searchFor("E2E");
        // A cached search need not issue a network request. Wait for the rendered search
        // result, not the prior table or the completion of an unrelated filter request.
        await expect.poll(async () => {
            const results = await this.rows.evaluateAll((rows) => rows.map((row) => (row.textContent ?? "").trim()));
            return results.length > 0 && results.every((row) => /e2e/i.test(row));
        }, { timeout: 30_000 }).toBe(true);
        const caseNumbers = await this.rows.evaluateAll((rows) => rows.map((row) =>
            (row.querySelector("td")?.textContent ?? "").trim(),
        ));
        if (caseNumbers.some((caseNumber) => !caseNumber)) throw new Error("Case search returned a row without a case number.");
        await expect.poll(() => this.rows.evaluateAll((rows) => rows.map((row) =>
            (row.querySelector("td")?.textContent ?? "").trim())), { timeout: 30_000 }).toEqual(caseNumbers);
        let preferred: { caseNumber: string; subject: string; customer: string } | null = null;
        const rows = await this.rows.evaluateAll((elements) => elements.map((row) =>
            Array.from(row.querySelectorAll("td"), (cell) => (cell.innerText ?? "").trim()),
        ));
        const headers = await this.page.getByRole("columnheader").allTextContents();
        const agentColumn = headers.findIndex((header) => /^(?:Assigned )?Agent$/i.test(header.trim()));
        if (unassignedOnly && agentColumn < 0) throw new CasesPrerequisiteError("The Cases list does not expose an Agent column.");
        for (const cells of rows) {
            const customerValue = cells[3] ?? "";
            const subject = cells[4] ?? "";
            const rowStatus = cells[8] ?? "";
            const caseNumber = cells[0] ?? "";
            if (!customerValue || customerValue === "-" || (requireConfiguredCustomer && customerValue !== customer)
                || !/^E2E\s/i.test(subject) || excludedCaseNumbers.has(caseNumber) || (status && rowStatus !== status)) continue;
            const rowAgent = cells[agentColumn] ?? "";
            if (unassignedOnly && rowAgent && rowAgent !== "—" && rowAgent !== "Unassigned") continue;
            if (activeOnly && ["Closed", "Solved", "Cancelled"].includes(rowStatus)) continue;
            if (classification && (typeof classification === "string"
                ? (cells[10] ?? "") !== classification
                : !classification.test(cells[10] ?? ""))) continue;
            if (preferOldestCase) {
                const sequence = Number(caseNumber.split("-").at(-1));
                const preferredSequence = preferred ? Number(preferred.caseNumber.split("-").at(-1)) : Infinity;
                if (Number.isFinite(sequence) && sequence < preferredSequence) {
                    preferred = { caseNumber, subject, customer: customerValue };
                }
                continue;
            }
            this.selectedCaseNumber = caseNumber;
            this.ownedSubject = subject;
            this.ownedCustomer = customerValue;
            if (!this.selectedCaseNumber) throw new Error("The owned case has no case number.");
            return;
        }
        if (preferred) {
            this.selectedCaseNumber = preferred.caseNumber;
            this.ownedSubject = preferred.subject;
            this.ownedCustomer = preferred.customer;
            return;
        }
        const ownership = requireConfiguredCustomer ? " for the configured customer" : " with a customer reference";
        const activity = activeOnly ? " active" : "";
        throw new CasesPrerequisiteError(`No${activity} E2E-owned case${ownership}${status ? ` in ${status}` : ""} was found.`);
    }

    async searchSelectedCase(pipelineName = "All"): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No owned case was selected.");
        await this.pipeline.selectTab(pipelineName);
        await this.pipeline.expectTabActive(pipelineName);
        await this.searchFor(this.selectedCaseNumber);
    }

    async searchOwnedSubject(): Promise<void> {
        if (!this.ownedSubject) throw new Error("No owned subject was captured.");
        await this.searchFor(this.ownedSubject);
    }

    async expectSelectedRow(status?: string): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No owned case was selected.");
        const row = this.rows.filter({ has: this.page.getByText(this.selectedCaseNumber, { exact: true }) });
        await expect(row).toHaveCount(1);
        if (status) await expect(row.getByRole("cell", { name: status, exact: true })).toBeVisible();
    }

    async expectSelectedRowAbsent(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No owned case was selected.");
        await expect(this.rows.filter({ has: this.page.getByText(this.selectedCaseNumber, { exact: true }) })).toHaveCount(0);
    }

    async filterStatus(status: string): Promise<void> {
        await this.page.getByTestId("btn-add-filter").click();
        await this.page.getByTestId("filter-option-case_status_id").click();
        const search = this.page.getByRole("textbox", { name: "Search for an item" });
        await search.fill(status);
        await this.page.getByRole("option", { name: status, exact: true }).click();
        await this.page.keyboard.press("Escape");
    }

    async filterCaseSource(source: string, waitForResults = false): Promise<void> {
        await this.page.getByTestId("btn-add-filter").click();
        await this.page.getByTestId("filter-option-case_source_id").click();
        const search = this.page.getByRole("textbox", { name: "Search for an item" });
        await search.fill(source);
        const response = waitForResults ? this.page.waitForResponse((result) =>
            new URL(result.url()).pathname === "/api/v1.0/casemgmt/tenant/cases/regular/filter"
                && result.request().method() === "POST", { timeout: 30_000 }) : null;
        await this.page.getByRole("option", { name: source, exact: true }).click();
        await this.page.keyboard.press("Escape");
        if (response) {
            const result = await response;
            if (!result.ok()) throw new Error(`Case source filter failed with HTTP ${result.status()}.`);
            const sourceIndex = (await this.page.getByRole("table").getByRole("columnheader").allTextContents())
                .findIndex((header) => header.trim() === "Case Source");
            if (sourceIndex < 0) throw new Error("The Case Source column is unavailable after filtering.");
            await expect.poll(async () => {
                const sources = await this.rows.evaluateAll((rows, index) => rows.map((row) =>
                    (row.querySelectorAll("td")[index]?.innerText ?? "").trim()), sourceIndex);
                if (sources.length) return sources.every((value) => value === source);
                return this.page.getByRole("heading", { name: "No Data Available", exact: true }).isVisible();
            }, { timeout: 30_000, message: `Waiting for Case Source ${source} results` }).toBe(true);
        }
    }

    async prepareReset(): Promise<void> {
        await this.navigateTo();
        await this.selectPipeline("All");
        const row = this.rows.first();
        await expect(row).toBeVisible();
        const number = (await row.getByRole("cell").first().innerText()).trim();
        const status = (await row.getByRole("cell").nth(8).innerText()).trim();
        if (!number || !status) throw new Error("A case and status are required to prepare reset.");
        await this.searchFor(number);
        await this.filterStatus(status);
    }

    async resetCriteria(): Promise<void> { await this.page.getByTestId("btn-clear-filters").click(); }
    async expectSearchCleared(): Promise<void> { await expect(this.search).toHaveValue(""); }
    async expectFiltersCleared(): Promise<void> { await expect(this.page.getByTestId("btn-add-filter")).toBeVisible(); }
    async expectUnfilteredResults(): Promise<void> { await expect.poll(() => this.rows.count(), { timeout: 30_000 }).toBeGreaterThan(0); }

    async expectMatchingSearchRows(): Promise<void> {
        if (!this.searchedCaseNumber) throw new Error("No case number was captured for the search.");
        await expect.poll(() => this.rows.count(), { timeout: 30_000 }).toBeGreaterThan(0);
        const count = await this.rows.count();
        for (let index = 0; index < count; index += 1) {
            await expect(this.rows.nth(index).getByRole("cell").first()).toContainText(this.searchedCaseNumber);
        }
    }

    async expectNoRows(): Promise<void> {
        await expect(this.rows).toHaveCount(0);
    }

    async expectEmptyMessage(message: string): Promise<void> {
        await expect(this.page.getByRole("heading", { name: message, exact: true })).toBeVisible();
    }

    async selectPipeline(name: string): Promise<void> {
        const tab = this.page.getByRole("tab", { name: new RegExp(`^${name}(?:\\s+[\\d,]+)?$`, "i") });
        await tab.click();
    }

    async selectOtherPipeline(name: string): Promise<void> {
        await this.pipeline.selectTab(name);
    }

    async expectStatuses(status: string): Promise<void> {
        await expect.poll(() => this.rows.count(), { timeout: 30_000 }).toBeGreaterThan(0);
        const count = await this.rows.count();
        for (let index = 0; index < count; index += 1) {
            await expect(this.rows.nth(index).getByRole("cell", { name: status, exact: true })).toBeVisible();
        }
    }

    async sortByUpdatedAt(): Promise<void> {
        await this.page.getByTestId("btn-add-sort").click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByPlaceholder("Type a value or choose options") });
        await dialog.getByRole("button", { name: "Updated At", exact: true }).click();
        const created = dialog.getByRole("listitem").filter({ hasText: "Created At" });
        await created.locator("button").filter({ has: this.page.locator("i.i-x") }).click();
        await expect(dialog.getByRole("listitem").filter({ hasText: "Created At" })).toHaveCount(0);
        await this.page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
    }

    async expectUpdatedAtOrder(): Promise<void> {
        await expect(this.page.locator("table th").filter({ hasText: "Last Updated At" })).toBeVisible({ timeout: 30_000 });
        const headings = await this.page.locator("table th").allTextContents();
        const index = headings.findIndex((heading) => heading.includes("Last Updated At"));
        if (index < 0) throw new Error("Last Updated At column is unavailable.");
        const rows = this.page.locator("table tbody tr");
        await expect.poll(() => rows.count()).toBeGreaterThan(1);
        await expect.poll(async () => {
            const values = await rows.evaluateAll((elements, column) => elements.map((row) =>
                Date.parse((row.querySelectorAll("td")[column]?.textContent ?? "").trim())), index);
            if (values.length < 2 || values.some((value) => !Number.isFinite(value))) return false;
            return values.every((value, i) => i === 0 || values[i - 1] <= value)
                || values.every((value, i) => i === 0 || values[i - 1] >= value);
        }, { timeout: 30_000, message: "Visible cases should be ordered by Updated At" }).toBe(true);
    }

    async prepareNextPage(): Promise<void> {
        await this.navigateTo();
        await this.selectPipeline("All");
        const next = this.page.getByRole("button", { name: "Next", exact: true });
        await expect(next).toBeEnabled();
        this.previousCaseNumbers = await this.caseNumbers();
        expect(this.previousCaseNumbers.length).toBeGreaterThan(0);
    }

    private async caseNumbers(): Promise<string[]> {
        const cells = this.rows.getByRole("cell").filter({ has: this.page.getByRole("button") });
        return (await cells.allTextContents()).map((value) => value.trim()).filter((value) => /^HS-\d/.test(value));
    }

    async nextPage(): Promise<void> {
        await this.page.getByRole("button", { name: "Next", exact: true }).click();
    }

    async expectDifferentPage(): Promise<void> {
        await expect.poll(async () => this.caseNumbers()).not.toEqual(this.previousCaseNumbers);
        expect((await this.caseNumbers()).length).toBeGreaterThan(0);
    }

    async openCreate(): Promise<void> {
        await this.page.getByRole("button", { name: "Create New", exact: true }).click();
        await expect(this.createDialog).toBeVisible({ timeout: 30_000 });
    }

    async cancelCreate(): Promise<void> {
        await this.createDialog.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(this.createDialog).toBeHidden();
    }

    async expectCreateDisabled(): Promise<void> {
        await expect(this.createDialog.getByRole("button", { name: "Create Case", exact: true })).toBeDisabled();
    }

    async expectCreateDefaults(): Promise<void> {
        await expect(this.createDialog.getByRole("button", { name: e2eEntity(), exact: true })).toBeVisible();
        await expect(this.createDialog.getByRole("button", { name: "Trouble Case", exact: true })).toBeVisible();
    }

    private classificationOption(classification: string): Locator {
        return this.page.getByRole("option", { name: classification, exact: true })
            .or(this.page.getByRole("option", { name: `${e2eEntity()} - ${classification}`, exact: true }));
    }

    async selectBillingClassification(sky = false): Promise<void> {
        const { classification, outcome } = duplicateClassification(sky);
        const category = this.createDialog.getByRole("textbox", { name: "Search or select an item..." });
        await category.fill(classification.split(" > ").at(-1)!);
        await this.classificationOption(classification).click();
        await this.createDialog.getByRole("button", { name: "Case Outcome *", exact: true }).click();
        await this.page.getByRole("menuitem", { name: outcome, exact: true }).click();
    }

    private async selectMergeClassification(): Promise<void> {
        const [categoryName, typeName, subTypeName] = this.mergeMasterCts;
        if (!categoryName || !typeName || !subTypeName) {
            throw new CasesPrerequisiteError("The merge master CTS could not be identified for duplicate creation.");
        }
        const category = this.createDialog.getByRole("textbox", { name: "Search or select an item..." });
        await category.fill(subTypeName);
        const option = this.classificationOption(`${categoryName} > ${typeName} > ${subTypeName}`);
        await expect(option).toHaveCount(1, { timeout: 30_000 });
        await option.click();
        await this.createDialog.getByRole("button", { name: /^Case Outcome \*/ }).click();
        const outcomes = this.page.getByRole("menuitem");
        await expect(outcomes.first()).toBeVisible();
        await outcomes.first().click();
    }

    private async selectCreateClassification(): Promise<void> {
        const category = this.createDialog.getByRole("textbox", { name: "Search or select an item..." });
        if (!this.activeCreateClassifications) throw new Error("Check active customer classifications before creating a case.");
        const candidates = [CREATE_CLASSIFICATION, "Complaint > Service > Browsing Concerns", "Complaint > Service > Intermittent Connection", "Complaint > Service > DOCSIS Internet Issue"];
        const available = candidates.find((candidate) => !this.activeCreateClassifications!.has(candidate));
        if (!available) throw new CasesPrerequisiteError("All supported service classifications already have active cases for the configured customer.");
        await category.fill(available.split(" > ").at(-1)!);
        const option = this.classificationOption(available);
        await expect(option).toBeVisible({ timeout: 30_000 });
        await option.click();
        this.selectedCreateClassification = available;
        await this.createDialog.getByRole("button", { name: "Case Outcome *", exact: true }).click();
        if (available === CREATE_CLASSIFICATION) {
            const outcome = e2eCaseVariableName("CUSTOMER_ID").startsWith("E2E_SKY_")
                ? "Normal parameters"
                : "Normal parameters but No Browsing";
            await this.page.getByRole("menuitem", { name: outcome, exact: true }).click();
        } else {
            const outcomes = this.page.getByRole("menuitem").filter({ hasNotText: /cancel/i });
            await expect(outcomes.first()).toBeVisible();
            await outcomes.first().click();
        }
    }

    private async checkedSubject(label: string): Promise<string> {
        for (const name of [label, `${label} retry`]) {
            const candidate = e2eValue(name);
            const searchResponse = this.page.waitForResponse((response) =>
                new URL(response.url()).pathname === "/api/v1.0/casemgmt/tenant/cases/regular/filter"
                    && response.request().method() === "POST",
            { timeout: 30_000 });
            await this.searchFor(candidate);
            const response = await searchResponse;
            if (!response.ok()) throw new Error(`Case subject collision check failed with HTTP ${response.status()}.`);
            const rows: unknown[] = (await response.json().catch(() => null))?.rows ?? [];
            if (rows.length === 0) return candidate;
        }
        throw new Error("No collision-free E2E case subject was available.");
    }

    requireCreateCustomer(): void {
        const customer = e2eCaseVariable("CUSTOMER_ID");
        if (!customer) throw new Error(`${e2eCaseVariableName("CUSTOMER_ID")} is required for case creation.`);
        this.ownedCustomer = customer;
    }

    async checkCreateClassification(): Promise<void> {
        this.requireCreateCustomer();
        const customer = this.ownedCustomer!;
        await this.selectPipeline("All");
        await this.searchFor(customer);
        await expect.poll(async () => (await this.rows.count()) > 0 || await this.page.getByRole("heading", { name: "No Data Available", exact: true }).isVisible(), { timeout: 30_000 }).toBe(true);
        const activeTypes = new Set<string>();
        const next = this.page.getByRole("button", { name: "Next", exact: true });
        for (;;) {
            for (let i = 0; i < await this.rows.count(); i += 1) {
                const cells = this.rows.nth(i).getByRole("cell");
                if ((await cells.nth(3).innerText()).trim() !== customer) continue;
                const status = (await cells.nth(8).innerText()).trim();
                if (!["Closed", "Solved", "Cancelled"].includes(status)) activeTypes.add((await cells.nth(10).innerText()).trim());
            }
            if (!await next.isEnabled().catch(() => false)) break;
            const previous = await this.rows.first().getByRole("cell").first().innerText();
            await next.click();
            await expect.poll(() => this.rows.first().getByRole("cell").first().innerText(), { timeout: 30_000 }).not.toBe(previous);
        }
        this.activeCreateClassifications = activeTypes;
    }

    async prepareCreate(listAlreadyOpen = false): Promise<void> {
        this.requireCreateCustomer();
        const customer = this.ownedCustomer!;
        if (!listAlreadyOpen) await this.navigateTo();
        await this.selectPipeline("All");
        this.newSubject = await this.checkedSubject("case creation");
        await this.page.getByTestId("btn-clear-filters").click();
        await expect(this.search).toHaveValue("");
        await this.expectUnfilteredResults();
        await this.openCreate();
        const entityControl = this.createDialog.getByText("Main Entity", { exact: true }).locator("../..").getByRole("button");
        if ((await entityControl.innerText()).trim() !== e2eEntity()) {
            await entityControl.click();
            await this.page.getByRole("menuitem", { name: e2eEntity(), exact: true }).click();
        }
        await expect(entityControl).toHaveText(e2eEntity());
        const lookup = this.createDialog.getByRole("textbox", { name: "Search Customer Account No/Email" });
        const customerResponse = this.page.waitForResponse((response) =>
            new URL(response.url()).pathname === "/api/v1.0/casemgmt/tenant/cases/customer/information"
                && response.request().method() === "POST", { timeout: 60_000 }).catch(() => null);
        await lookup.fill(customer);
        const response = await customerResponse;
        if (!response) throw new Error("Customer lookup did not respond within 60 seconds; case creation was not submitted.");
        if (!response.ok()) throw new Error(`Customer lookup failed with HTTP ${response.status()}; case creation was not submitted.`);
        const options = this.page.getByRole("option");
        await expect(options).toHaveCount(1, { timeout: 30_000 });
        await options.first().click();
        await expect(this.createDialog.getByText(customer, { exact: true })).toBeVisible();
    }

    async submitCreate(): Promise<void> {
        this.assertNonProduction();
        if (!this.newSubject || !this.ownedCustomer) throw new Error("The case customer and unique subject must be prepared first.");
        if (this.mergeMasterCaseNumber) await this.selectMergeClassification();
        else if (this.existingDuplicate) await this.selectBillingClassification(e2eCaseVariableName("CUSTOMER_ID").startsWith("E2E_SKY_"));
        else await this.selectCreateClassification();
        await this.createDialog.getByRole("textbox", { name: "Case Subject" }).fill(this.newSubject);
        await this.createDialog.getByRole("textbox", { name: "Case Description" }).fill("Testing case creation and handling in a non-production environment.");
        await this.createDialog.getByRole("button", { name: "Case Source", exact: true }).click();
        await this.page.getByRole("menuitem", { name: "Correspondent Agent", exact: true }).click();
        this.createSubmitted = true;
        await this.createDialog.getByRole("button", { name: "Create Case", exact: true }).click();
    }

    async prepareMassIssueCreate(): Promise<void> {
        throw new CasesPrerequisiteError(
            "Mass Issue Case creation is retained in the smoke set, but this tenant has no verified Mass Issue template and E2E-owned area-wide issue selector; no case was created.",
        );
    }

    async createMassIssueCase(): Promise<void> {
        throw new CasesPrerequisiteError(
            "A confirmed E2E-owned area-wide issue and its Mass Issue Case form have not been verified; refusing to submit an unscoped case.",
        );
    }

    async expectCreatedMassIssueCase(): Promise<void> {
        if (!this.selectedCaseNumber) throw new CasesPrerequisiteError("No verified Mass Issue Case was created.");
        await expect(this.field("Case Template")).toHaveText("Mass Issue Case");
    }

    async expectCreatedCase(): Promise<void> {
        if (!this.newSubject) throw new Error("No new case subject was recorded.");
        await expect(this.field("Case Number")).toBeVisible({ timeout: 30_000 });
        const number = (await this.field("Case Number").innerText()).trim();
        if (!number) throw new Error("The created case did not expose its case number.");
        this.selectedCaseNumber = number;
        this.ownedSubject = this.newSubject;
        await expect(this.field("Subject")).toHaveText(this.newSubject);
        await expect(this.field("Account Number", "last")).toContainText(this.ownedCustomer!);
        if (!this.selectedCreateClassification) throw new Error("No case classification was selected for creation.");
        expect(await this.readFields(["Category", "Type", "Sub-Type"])).toEqual(this.selectedCreateClassification.split(" > "));
    }

    async expectNewCaseSubject(): Promise<void> {
        if (!this.newSubject) throw new Error("No new case subject was recorded.");
        await expect(this.field("Subject")).toHaveText(this.newSubject);
    }

    async prepareDuplicate(): Promise<void> {
        const { classification } = duplicateClassification(e2eCaseVariableName("CUSTOMER_ID").startsWith("E2E_SKY_"));
        await this.selectOwnedCase(undefined, false, classification, true, true);
        this.existingDuplicate = this.selectedCaseNumber;
        await this.openSelectedCase();
        expect(await this.readFields(["Category", "Type", "Sub-Type"])).toEqual(classification.split(" > "));
        await this.prepareCreate();
    }

    async prepareInboundMergePair(): Promise<void> {
        await this.navigateTo();
        this.assertNonProduction();
        await this.pipeline.selectTab("Open");
        await this.pipeline.expectTabActive("Open");
        await this.searchFor("E2E");
        await this.filterCaseSource("Email", true);
        const headers = await this.page.getByRole("table").getByRole("columnheader").allTextContents();
        const sourceIndex = headers.findIndex((header) => header.trim() === "Case Source");
        if (sourceIndex < 0) throw new CasesPrerequisiteError("The Case Source column is required to identify inbound email cases.");
        const candidates: InboundMergeCandidate[] = [];
        const next = this.page.getByRole("button", { name: "Next", exact: true });
        for (;;) {
            const rows = await this.rows.evaluateAll((elements) => elements.map((row) =>
                Array.from(row.querySelectorAll("td"), (cell) => (cell.innerText ?? "").trim())));
            for (const cells of rows) candidates.push({ number: cells[0] ?? "", customer: cells[3] ?? "", subject: cells[4] ?? "", status: cells[8] ?? "", cts: cells[10] ?? "", source: cells[sourceIndex] ?? "" });
            if (!await next.isEnabled().catch(() => false)) break;
            const first = rows[0]?.[0];
            await next.click();
            await expect.poll(async () => (await this.rows.first().getByRole("cell").first().innerText()).trim()).not.toBe(first);
        }
        const pair = findInboundMergePair(candidates);
        if (!pair) throw new CasesPrerequisiteError("No two distinct E2E-owned Open email cases share a customer and complete CTS.");
        this.inboundMergePair = pair;
        this.mergeMasterCaseNumber = pair[0].number;
        this.mergeDuplicateCaseNumber = pair[1].number;
        await this.openMergeMaster();
    }

    async prepareInboundMergeAction(): Promise<void> {
        await this.ensureMergePanel();
        await this.expectPossibleDuplicate();
        const card = this.possibleDuplicateCase().locator("xpath=ancestor::div[.//i[contains(concat(' ', normalize-space(@class), ' '), ' i-dots ')]][1]");
        await card.hover();
        const menu = card.getByRole("button").filter({ has: this.page.locator("i.i-dots") });
        await expect(menu).toHaveCount(1);
        await menu.click();
        const merge = this.page.getByRole("menu").getByRole("menuitem", { name: "Merge", exact: true });
        if (!await merge.isVisible().catch(() => false) || !await merge.isEnabled()) throw new CasesPrerequisiteError("Merge action is unavailable for the identified pair.");
    }

    async confirmInboundMerge(): Promise<void> {
        this.assertNonProduction();
        const pair = this.inboundMergePair;
        if (!pair) throw new Error("No inbound email pair was prepared.");
        await this.confirmVerifiedInboundMerge(pair);
    }

    private async confirmVerifiedInboundMerge(pair: [InboundMergeCandidate, InboundMergeCandidate]): Promise<void> {
        await this.page.getByRole("menu").getByRole("menuitem", { name: "Merge", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Merge Cases", exact: true }) });
        await expect(dialog).toBeVisible();
        const text = await dialog.innerText();
        const direction = text.match(/Case\s+(HS-\d{6}-\d+)\s+will be merged into\s+(HS-\d{6}-\d+)/i);
        if (!direction || direction[1] === direction[2] || !pair.some((item) => item.number === direction[1]) || !pair.some((item) => item.number === direction[2])) {
            throw new Error("Merge confirmation does not identify the exact selected pair and direction.");
        }
        this.mergeDuplicateCaseNumber = direction[1];
        this.mergeMasterCaseNumber = direction[2];
        if (!text.includes(`${direction[2]} is the older case and will be kept as the main case.`)) {
            throw new Error("Merge confirmation does not identify the surviving case as the older case.");
        }
        await dialog.getByRole("button", { name: "Merge Cases", exact: true }).click();
        await expect(dialog).toBeHidden({ timeout: 30_000 });
        this.mergeSubmitted = true;
    }

    async expectInboundMergeOutcome(): Promise<void> {
        if (!this.mergeSubmitted || !this.mergeDuplicateCaseNumber || !this.mergeMasterCaseNumber) {
            throw new Error("A confirmed merge and both case identities are required.");
        }
        await this.navigateTo();
        await this.selectPipeline("All");
        this.selectedCaseNumber = this.mergeDuplicateCaseNumber;
        await this.openSelectedCase();
        await expect(this.field("Case Number")).toHaveText(this.mergeDuplicateCaseNumber);
        await expect(this.page.getByRole("button", { name: "Closed", exact: true }).first()).toBeVisible();
        await this.navigateTo();
        await this.selectPipeline("All");
        this.selectedCaseNumber = this.mergeMasterCaseNumber;
        await this.openSelectedCase();
        await expect(this.field("Case Number")).toHaveText(this.mergeMasterCaseNumber);
        await expect(this.field("Case Flag")).not.toHaveText("Case Merge");
        await expect(this.page.getByRole("button", { name: "Closed", exact: true })).toHaveCount(0);
    }

    async prepareMergePair(): Promise<void> {
        const excludedMasters = new Set<string>();
        let eligibleMaster = false;
        for (let attempt = 0; attempt < 20 && !eligibleMaster; attempt += 1) {
            await this.selectOwnedCase(undefined, false, undefined, true, true, true, excludedMasters);
            const candidate = this.selectedCaseNumber!;
            await this.openSelectedCase();
            const statusControl = this.page.getByRole("button", { name: /^(Open|Assigned|In Progress|Escalated)$/ }).first();
            const status = await statusControl.innerText().catch(() => "");
            const caseFlag = (await this.field("Case Flag").innerText()).trim();
            const switchToExternal = this.page.getByRole("button", { name: "Switch to External", exact: true });
            if (await switchToExternal.isVisible().catch(() => false)) await switchToExternal.click();
            const allFeed = this.page.getByRole("tab", { name: "All", exact: true });
            if (await allFeed.isVisible().catch(() => false)) await allFeed.click();
            const hasTransferableInteraction = await this.systemEmailEntries().count() > 0;
            await this.ensureMergePanel();
            if (["Open", "Assigned", "In Progress", "Escalated"].includes(status.trim())
                && caseFlag !== "Case Merge" && hasTransferableInteraction) {
                this.existingDuplicate = candidate;
                this.mergeMasterCaseNumber = candidate;
                this.mergeMasterCts = await this.readFields(["Category", "Type", "Sub-Type"]);
                await this.prepareCreate();
                await this.submitCreate();
                await this.expectCreatedMergeDuplicate();
                const duplicateFlag = (await this.field("Case Flag").innerText()).trim();
                const duplicateStatus = await this.page.getByRole("button", { name: /^(Open|Assigned|In Progress|Escalated|Closed|Solved|Cancelled)$/ }).first().innerText().catch(() => "");
                if (duplicateFlag === "Case Merge" || ["Closed", "Solved", "Cancelled"].includes(duplicateStatus.trim())) {
                    excludedMasters.add(candidate);
                    this.mergeMasterCaseNumber = null;
                    this.mergeDuplicateCaseNumber = null;
                    this.mergeMasterCts = [];
                    await this.navigateTo();
                    continue;
                }
                eligibleMaster = true;
                break;
            }
            excludedMasters.add(candidate);
        }
        if (!eligibleMaster || !this.mergeMasterCaseNumber) {
            throw new CasesPrerequisiteError("No active E2E-owned duplicate pair with transferable interactions and no prior merge was available.");
        }
        await this.openMergeMaster();
        await this.ensureMergePanel();
        await this.expectPossibleDuplicate();
    }

    private async expectCreatedMergeDuplicate(): Promise<void> {
        if (!this.mergeMasterCaseNumber || !this.newSubject || !this.ownedCustomer) {
            throw new Error("The merge master, duplicate subject and configured customer must be prepared first.");
        }
        const duplicateWarning = this.duplicateDialog();
        await expect.poll(async () =>
            await this.field("Case Number").isVisible().catch(() => false)
            || await duplicateWarning.isVisible().catch(() => false),
        { timeout: 30_000 }).toBe(true);
        if (await duplicateWarning.isVisible().catch(() => false)) {
            const caseNumber = (await duplicateWarning.innerText()).match(/\bHS-\d{6}-\d+\b/)?.[0];
            this.mergeDuplicateCaseNumber = caseNumber ?? null;
            if (!this.mergeDuplicateCaseNumber || this.mergeDuplicateCaseNumber === this.mergeMasterCaseNumber) {
                throw new CasesPrerequisiteError("The duplicate warning did not identify a distinct E2E case for merge recovery.");
            }
            await duplicateWarning.getByRole("button", { name: "View Existing Case", exact: true }).click();
            const duplicateTab = this.page.getByRole("tab", { name: new RegExp(`^${this.mergeDuplicateCaseNumber}\\s`) });
            await expect(duplicateTab).toBeVisible({ timeout: 30_000 });
            await duplicateTab.click();
        }
        await expect(this.field("Case Number")).toBeVisible({ timeout: 30_000 });
        const openedNumber = (await this.field("Case Number").innerText()).trim();
        this.mergeDuplicateCaseNumber ??= openedNumber;
        if (openedNumber !== this.mergeDuplicateCaseNumber) {
            await this.page.getByRole("tab", { name: new RegExp(`^${this.mergeDuplicateCaseNumber}\\s`) }).click();
            await expect(this.field("Case Number")).toHaveText(this.mergeDuplicateCaseNumber);
        }
        if (!this.mergeDuplicateCaseNumber || this.mergeDuplicateCaseNumber === this.mergeMasterCaseNumber) {
            throw new Error("The duplicate create flow did not produce a distinct case number.");
        }
        this.selectedCaseNumber = this.mergeDuplicateCaseNumber;
        this.ownedSubject = (await this.field("Subject").innerText()).trim();
        if (!/^E2E\s/i.test(this.ownedSubject)) {
            throw new CasesPrerequisiteError("The identified duplicate case is not E2E-owned.");
        }
        await expect(this.field("Subject")).toHaveText(this.ownedSubject);
        await expect(this.field("Account Number", "last")).toContainText(this.ownedCustomer);
        expect(await this.readFields(["Category", "Type", "Sub-Type"])).toEqual(this.mergeMasterCts);
        this.mergeInteraction = await this.readMergeInteraction();
    }

    private async readMergeInteraction(timeout = 30_000): Promise<string> {
        const entry = this.systemEmailEntries().first();
        try {
            await entry.waitFor({ state: "visible", timeout });
        } catch (error) {
            if (error instanceof Error && error.name === "TimeoutError" && await this.page.getByText("No messages in the External Feed yet.", { exact: true }).isVisible()) {
                throw new CasesPrerequisiteError("The duplicate has no external interaction available to verify after merging.");
            }
            throw error;
        }
        const summary = (await entry.innerText()).match(/Your Case Is Now In Progress|We['’]ve Received Your Request/i)?.[0];
        if (!summary) throw new CasesPrerequisiteError("The duplicate has no supported interaction to verify after merging.");
        return summary;
    }

    private async openMergeMaster(): Promise<void> {
        if (!this.mergeMasterCaseNumber) throw new Error("No E2E merge master was prepared.");
        await this.navigateTo();
        this.selectedCaseNumber = this.mergeMasterCaseNumber;
        await this.searchSelectedCase();
        await this.openSelectedCase();
        await expect(this.field("Case Number")).toHaveText(this.mergeMasterCaseNumber);
    }

    private mergePanel(): Locator {
        return this.page.getByText("RELATION & DUPLICATION CASE", { exact: true }).locator("../../..");
    }

    private async ensureMergePanel(): Promise<void> {
        if (!(await this.mergePanel().isVisible().catch(() => false))) await this.openDrawer("i-vector-triangle");
        await expect(this.mergePanel()).toBeVisible({ timeout: 30_000 });
    }

    private possibleDuplicateHeader(): Locator {
        return this.mergePanel().getByText(/^Possible Duplicate\d+$/);
    }

    private possibleDuplicateCase(): Locator {
        if (!this.mergeDuplicateCaseNumber) throw new Error("No E2E duplicate case was prepared.");
        return this.mergePanel().getByRole("button", { name: this.mergeDuplicateCaseNumber, exact: true });
    }

    private async expectPossibleDuplicate(): Promise<void> {
        await expect(this.possibleDuplicateHeader()).toBeVisible({ timeout: 30_000 });
        await expect(this.possibleDuplicateCase()).toBeVisible();
    }

    async mergeDuplicateIntoMaster(): Promise<void> {
        this.assertNonProduction();
        if (!this.mergeMasterCaseNumber || !this.mergeDuplicateCaseNumber) {
            throw new Error("The E2E master and duplicate must be prepared before merging.");
        }
        await expect(this.field("Case Number")).toHaveText(this.mergeMasterCaseNumber);
        await this.ensureMergePanel();
        await this.expectPossibleDuplicate();
        const card = this.possibleDuplicateCase().locator("xpath=ancestor::div[.//i[contains(concat(' ', normalize-space(@class), ' '), ' i-dots ')]][1]");
        await card.hover();
        const menu = card.getByRole("button").filter({ has: this.page.locator("i.i-dots") });
        await expect(menu).toHaveCount(1);
        await menu.click();
        const actions = this.page.getByRole("menu");
        await expect(actions).toBeVisible();
        await expect(actions.getByRole("menuitem").first()).toBeVisible();
        const merge = actions.getByRole("menuitem", { name: "Merge", exact: true });
        if (await merge.count() === 0 || !(await merge.isEnabled())) {
            throw new CasesPrerequisiteError("Merge action is unavailable for the selected case.");
        }
        await merge.click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Merge Cases", exact: true }) });
        await expect(dialog).toContainText(`Case ${this.mergeDuplicateCaseNumber} will be merged into ${this.mergeMasterCaseNumber}.`);
        await expect(dialog).toContainText(`${this.mergeMasterCaseNumber} is the older case and will be kept as the main case.`);
        const mergeResponses: string[] = [];
        let alreadyMerged = false;
        const captureMergeResponse = async (response: import("@playwright/test").Response): Promise<void> => {
            const request = response.request();
            const url = new URL(response.url());
            if (request.method() === "POST" && /case/i.test(url.pathname)) {
                let reason = "";
                if (response.status() >= 400) {
                    const body = await response.json().catch(() => null);
                    const fields: string[] = [];
                    const collect = (value: unknown, parentKey = ""): void => {
                        if (!value || typeof value !== "object") return;
                        for (const [key, item] of Object.entries(value)) {
                            if (typeof item === "string" && /error|message|reason|code|status/i.test(key)) {
                                fields.push(`${key}=${item}`);
                            } else collect(item, key || parentKey);
                        }
                    };
                    collect(body);
                    if (isAlreadyMergedConflict(url.pathname, response.status(), fields.join("; "))) alreadyMerged = true;
                    if (fields.length) {
                        reason = ` (${fields.join("; ").replace(/HS-\S+/g, "[case]").replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, "[id]").replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]").replace(/\b\d{5,}\b/g, "[reference]")})`;
                    }
                }
                mergeResponses.push(`${url.pathname} returned HTTP ${response.status()}${reason}`);
            }
        };
        this.page.on("response", captureMergeResponse);
        try {
            await dialog.getByRole("button", { name: "Merge Cases", exact: true }).click();
            await expect(dialog).toBeHidden({ timeout: 30_000 });
        } catch (error) {
            if (alreadyMerged) throw new CasesPrerequisiteError("The merge service reports that one of the selected cases has already been merged.");
            throw new Error(`${error instanceof Error ? error.message : String(error)}${mergeResponses.length ? `; case POST responses: ${mergeResponses.join(", ")}` : "; no case POST response was observed after confirmation"}`);
        } finally {
            this.page.off("response", captureMergeResponse);
        }
        this.mergeSubmitted = true;
    }

    async expectMergedDuplicate(): Promise<void> {
        if (!this.mergeSubmitted || !this.mergeDuplicateCaseNumber || !this.mergeInteraction) {
            throw new Error("A confirmed merge and the duplicate interaction are required before asserting the result.");
        }
        const duplicateCaseNumber = this.mergeDuplicateCaseNumber;
        const masterCaseNumber = this.mergeMasterCaseNumber!;
        if (this.inboundMergePair) await this.openMergeMaster();
        else await this.page.reload({ waitUntil: "domcontentloaded" });
        await expect(this.field("Case Number")).toHaveText(masterCaseNumber);
        await this.ensureMergePanel();
        await expect(this.possibleDuplicateCase()).toHaveCount(0);
        await this.navigateTo();
        await this.selectPipeline("All");
        this.selectedCaseNumber = duplicateCaseNumber;
        await this.openSelectedCase();
        await expect(this.field("Case Number")).toHaveText(duplicateCaseNumber);
        await expect(this.field("Case Flag")).toHaveText("Case Merge");
        await expect(this.page.getByRole("button", { name: "Closed", exact: true }).first()).toBeVisible();
        await this.navigateTo();
        await this.selectPipeline("All");
        this.selectedCaseNumber = masterCaseNumber;
        await this.openSelectedCase();
        await expect(this.field("Case Number")).toHaveText(masterCaseNumber);
        const mergedCases = this.page.getByRole("tab", { name: "Merged Cases", exact: true });
        await expect(mergedCases).toBeVisible({ timeout: 30_000 });
        await mergedCases.click();
        const mergedInteraction = this.page.getByRole("button")
            .filter({ hasText: duplicateCaseNumber })
            .filter({ hasText: this.mergeInteraction });
        await expect(mergedInteraction).toHaveCount(1, { timeout: 30_000 });
    }

    private duplicateDialog(): Locator {
        return this.page.getByRole("dialog").filter({ hasText: "active case with the same CTS" });
    }

    async expectDuplicateWarning(): Promise<void> {
        if (!this.existingDuplicate) throw new Error("No existing duplicate case was identified.");
        await expect(this.duplicateDialog()).toContainText(this.existingDuplicate);
    }

    async viewDuplicate(): Promise<void> {
        await this.duplicateDialog().getByRole("button", { name: "View Existing Case", exact: true }).click();
    }

    async expectExistingDuplicate(): Promise<void> {
        if (!this.existingDuplicate) throw new Error("No existing duplicate case was identified.");
        await expect(this.page.getByRole("tab", { name: new RegExp(`^${this.existingDuplicate}\\s`) })).toBeVisible();
    }

    async editDuplicate(): Promise<void> {
        await this.duplicateDialog().getByRole("button", { name: "Go Back & Edit", exact: true }).click();
    }

    async expectDuplicateFormRetained(): Promise<void> {
        if (!this.newSubject) throw new Error("No attempted subject was recorded.");
        await expect(this.createDialog.getByRole("textbox", { name: "Case Subject" })).toHaveValue(this.newSubject);
    }

    async expectAttemptNotCreated(): Promise<void> {
        if (!this.newSubject) throw new Error("No attempted subject was recorded.");
        if (await this.createDialog.isVisible().catch(() => false)) await this.cancelCreate();
        const selectedTab = this.existingDuplicate && this.page.getByRole("tab", { name: new RegExp(`^${this.existingDuplicate}\\s`) });
        if (selectedTab && await selectedTab.isVisible().catch(() => false)) await selectedTab.getByRole("button", { name: "Close tab" }).click();
        await this.searchFor(this.newSubject);
        await this.expectEmptyMessage("No Data Available");
        await this.expectNoRows();
    }

    async openOwnedCase(status?: string, assignedToMe = false, requireConfiguredCustomer = false, unassignedOnly = false, pipelineName = assignedToMe ? "Assigned to Me" : "All"): Promise<void> {
        await this.selectOwnedCase(status, assignedToMe, undefined, false, requireConfiguredCustomer, false, new Set(), unassignedOnly, pipelineName);
        await this.searchSelectedCase(pipelineName);
        await this.openSelectedCase();
        await this.assertOwnedCase();
    }

    async openActiveE2EOwnedCase(): Promise<void> {
        await this.selectOwnedCase(undefined, false, undefined, true, false);
        await this.searchSelectedCase();
        await this.openSelectedCase();
        await this.assertOwnedCase();
        await this.openMoreActions();
        await expect(this.page.getByRole("menuitem", { name: "Edit Case", exact: true })).toBeVisible();
        await this.page.keyboard.press("Escape");
    }

    async assertOwnedCase(): Promise<void> {
        if (!this.ownedCustomer || !this.ownedSubject || !this.selectedCaseNumber || !/^E2E\s/i.test(this.ownedSubject)) {
            throw new Error("An identified E2E case and customer reference are required.");
        }
        await this.expectSelectedCase();
        await expect(this.field("Account Number", "last")).toContainText(this.ownedCustomer, { timeout: 30_000 });
        await expect(this.field("Subject")).toHaveText(this.ownedSubject);
    }

    async cancelStatusAction(action: "Pending to customer reply" | "Resolve Case"): Promise<void> {
        await this.openMoreActions();
        await this.page.getByRole("menuitem", { name: action, exact: true }).click();
        const heading = action === "Resolve Case" ? /Resolve Case/ : /Pending Case/;
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: heading }) });
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(dialog).toBeHidden();
    }

    private resolutionDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Resolve Case/ }) });
    }

    private async prepareResolutionDialogForOwnedCase(): Promise<void> {
        await this.openOwnedCase("In Progress", true);
        this.assertNonProduction();

        await this.openMoreActions();
        const resolveAction = this.page.getByRole("menuitem", { name: "Resolve Case", exact: true });
        if (!(await resolveAction.isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("No E2E-owned In Progress case assigned to the current agent permits resolution.");
        }
        await resolveAction.click();

        const dialog = this.resolutionDialog();
        await expect(dialog).toBeVisible();
        const outcome = dialog.getByRole("button", { name: "Case Outcome *", exact: true });
        const accessError = dialog.getByText("insufficient permissions to access", { exact: true });
        try {
            await expect(outcome).toBeEnabled({ timeout: 30_000 });
        } catch (error) {
            if (await accessError.isVisible()) {
                await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
                throw new CasesPrerequisiteError("The current agent cannot access the Case Outcome required to resolve this case.");
            }
            throw error;
        }

        await outcome.click();
        const outcomes = this.page.getByRole("menuitem");
        await expect(outcomes.first()).toBeVisible({ timeout: 30_000 });
        this.resolutionOutcome = (await outcomes.first().innerText()).trim();
        if (!this.resolutionOutcome) {
            await this.page.keyboard.press("Escape");
            await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
            throw new CasesPrerequisiteError("The available Case Outcome has no selectable label.");
        }
        await outcomes.first().click();
    }

    private async assertSafeResolutionTarget(): Promise<void> {
        if (!this.selectedCaseNumber || !this.ownedCustomer || !this.ownedSubject) {
            throw new Error("An identified E2E-owned case must be prepared before resolution.");
        }
        this.assertNonProduction();
        await this.assertOwnedCase();
    }

    async prepareOwnedResolution(): Promise<void> {
        await this.prepareResolutionDialogForOwnedCase();
    }

    async resolveOwnedCaseAfterCommunication(): Promise<void> {
        if (!this.resolutionOutcome) throw new Error("No Case Outcome was prepared for the owned case.");
        const dialog = this.resolutionDialog();
        await expect(dialog).toBeVisible();
        await dialog.getByRole("textbox", { name: "Reason" }).fill("Resolved after customer communication.");
        this.assertNonProduction();
        await dialog.getByRole("button", { name: "Yes, Resolve", exact: true }).click();
        await expect(dialog).toBeHidden({ timeout: 30_000 });
    }

    async expectResolutionSuccess(): Promise<void> {
        const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Success", exact: true }) });
        await expect(success).toBeVisible({ timeout: 30_000 });
    }

    async expectOwnedResolved(): Promise<void> {
        if (!this.selectedCaseNumber || !this.resolutionOutcome) throw new Error("No resolved E2E case was recorded.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await this.expectStatus("Resolved");
    }

    async expectSelectedResolutionOutcome(): Promise<void> {
        if (!this.resolutionOutcome) throw new Error("No Case Outcome was recorded for the resolution.");
        await expect(this.field("Case Outcome")).toHaveText(this.resolutionOutcome);
    }

    async expectResolutionTimestamp(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No resolved E2E case was recorded.");
        await expect(this.field("Solved At")).toContainText(/\d{1,2}\s+\w+\s+\d{4}.*\d{1,2}:\d{2}/);
    }

    async prepareOwnedResolvedForFeedback(): Promise<void> {
        throw new CasesPrerequisiteError(
            "The customer-feedback reply path that reopens a resolved case is not verified for a controlled SKY test account; no case was resolved.",
        );
    }

    async sendCustomerFeedbackForOwnedCase(): Promise<void> {
        throw new CasesPrerequisiteError(
            "No verified, controlled customer-feedback sender is configured for the Reopen flow; no email or case update was sent.",
        );
    }

    async prepareOwnedPending(): Promise<void> {
        await this.openOwnedCase("In Progress", true);
        this.assertNonProduction();
        await this.openMoreActions();
        const action = this.page.getByRole("menuitem", { name: "Pending to customer reply", exact: true });
        if (!(await action.isVisible().catch(() => false))) throw new CasesPrerequisiteError("The identified owned case does not permit pending customer reply.");
    }

    async pendOwnedCase(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No E2E-owned case was prepared for pending customer reply.");
        this.assertNonProduction();
        await this.page.getByRole("menuitem", { name: "Pending to customer reply", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Pending Case/ }) });
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Yes", exact: true }).click();
    }

    async expectOwnedPending(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No owned case was selected.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await expect(this.page.getByRole("button").filter({ has: this.page.getByText("Pending Customer Reply", { exact: true }) }).first()).toBeVisible({ timeout: 30_000 });
        await this.navigateTo();
        await this.selectOtherPipeline("Pending Customer Reply");
        await this.searchFor(this.selectedCaseNumber);
        await this.expectSelectedRow("Pending Customer Reply");
    }

    async prepareOwnedClose(): Promise<void> {
        await this.openOwnedCase("Solved", false, false, false, "Solved");
        this.assertNonProduction();
        await this.openMoreActions();
        if (!(await this.page.getByRole("menuitem", { name: "Close Case", exact: true }).isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("The identified Solved case does not offer Close Case.");
        }
    }

    async closeOwnedCase(): Promise<void> {
        this.assertNonProduction();
        await this.page.keyboard.press("Escape");
        await this.assertOwnedCase();
        await this.openMoreActions();
        await this.page.getByRole("menuitem", { name: "Close Case", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Close Case", exact: true }) });
        await dialog.getByRole("button", { name: "Yes", exact: true }).click();
    }

    async expectOwnedClosedStatus(): Promise<void> {
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await expect(this.page.getByRole("button").filter({ has: this.page.getByText("Closed", { exact: true }) }).first()).toBeVisible({ timeout: 30_000 });
    }

    async expectOwnedClosed(): Promise<void> {
        await this.expectOwnedClosedStatus();
        const closedAt = this.field("Case Closed Date");
        await expect(closedAt).toContainText(/\d{1,2}\s+\w+\s+\d{4}/, { timeout: 30_000 });
        await this.openMoreActions();
        await expect(this.page.getByRole("menuitem", { name: "Edit Case", exact: true })).toHaveCount(0);
        await this.page.keyboard.press("Escape");
        await expect(this.page.locator('[contenteditable="true"]:visible')).toHaveCount(0);
        await this.page.locator("button").filter({ has: this.page.locator("i.i-timeline-event-text") }).click();
        const activity = this.page.getByText("Activities", { exact: true }).locator("../..");
        const closure = activity.getByText(/closed.*status/i).first();
        await expect(closure).toBeVisible({ timeout: 30_000 });
        await expect(closure.locator("..")).toContainText(/\d{1,2}\s+\w+\s+\d{4}.*\d{1,2}:\d{2}/);
    }

    async expectOwnedReopened(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No resolved E2E case identity was retained for the reopen assertion.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await expect(this.page.getByRole("button").filter({ has: this.page.getByText("Open", { exact: true }) }).first()).toBeVisible({ timeout: 30_000 });
        await expect(this.field("Case Flag")).toHaveText("Re-Open");
    }

    async expectStatus(status: string): Promise<void> { await expect(this.field("Team Status")).toHaveText(status); }

    async prepareWfmEndorsement(anyServiceSubtype = false): Promise<void> {
        const classification = anyServiceSubtype ? /^Complaint > Service > / : CREATE_CLASSIFICATION;
        await this.selectOwnedCase("In Progress", true, classification, false, false);
        this.assertNonProduction();
        await this.searchSelectedCase();
        await this.openSelectedCase();
        await this.assertOwnedCase();
        const status = (await this.field("Team Status").innerText()).trim();
        if (status !== "In Progress") {
            throw new CasesPrerequisiteError(`The selected E2E-owned case is ${status}, not In Progress.`);
        }
        const fields = [["Category", "Complaint"], ["Type", "Service"]];
        if (!anyServiceSubtype) fields.push(["Sub-Type", "No Connection"]);
        for (const [label, value] of fields) {
            const actual = (await this.field(label).innerText()).trim();
            if (actual !== value) {
                throw new CasesPrerequisiteError(`The selected E2E-owned case has ${label} "${actual}", not "${value}".`);
            }
        }
        const workOrdersButton = this.page.locator("button").filter({ has: this.page.locator("i.i-truck-delivery") });
        await workOrdersButton.click();
        const drawer = this.page.getByText("Work Orders", { exact: true }).locator("../..");
        const emptyMessage = drawer.getByText("Currently there are no work orders related to this case.", { exact: true });
        const linkedOrder = drawer.getByText(/\bWO-\d+-\d+\b/).first();
        await expect.poll(async () => {
            if (await emptyMessage.isVisible().catch(() => false)) return "empty";
            if (await linkedOrder.isVisible().catch(() => false)) return "linked";
            return "loading";
        }, { timeout: 30_000, message: "The Work Orders drawer did not show its empty state or a linked order." }).not.toBe("loading");
        if (await linkedOrder.isVisible().catch(() => false)) {
            throw new CasesPrerequisiteError("The selected E2E-owned case already has a related work order.");
        }
    }

    async expectWfmPermission(): Promise<void> {
        await this.assertOwnedCase();
        await this.page.getByTestId("dropdown-workflow-actions").click();
        const endorsementAction = this.page.getByRole("menuitem", { name: "Endorsement To WFM", exact: true });
        if (!(await endorsementAction.isVisible().catch(() => false))) {
            await this.page.keyboard.press("Escape");
            throw new CasesPrerequisiteError("The signed-in user does not have permission to endorse this case to WFM.");
        }
        await this.page.keyboard.press("Escape");
        await this.page.locator("#workflow-actions-dropdown-list").waitFor({ state: "detached" });
    }

    async endorseToWfm(): Promise<void> {
        this.assertNonProduction();
        await this.assertOwnedCase();
        await this.expectStatus("In Progress");
        await this.page.getByTestId("dropdown-workflow-actions").click();
        await this.page.getByRole("menuitem", { name: "Endorsement To WFM", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Endorse to WFM/ }) });
        await expect(dialog).toBeVisible();
        await selectWfmMsp(this.page, dialog, e2eMsp());
        await dialog.getByRole("button", { name: "Work Order Type", exact: true }).click();
        await this.page.getByRole("menuitem", { name: "Broadband Repair", exact: true }).click();
        await dialog.getByRole("textbox", { name: "Landmark" }).fill("Near the main entrance.");
        await dialog.getByRole("button", { name: "Select country" }).click();
        await this.page.getByRole("button", { name: "Philippines +63", exact: true }).click();
        await dialog.getByRole("textbox", { name: "Phone number" }).fill(WFM_DUMMY_PHONE);
        await dialog.getByRole("button", { name: "Permits Required", exact: true }).click();
        await this.page.getByRole("menuitem", { name: "None", exact: true }).click();
        await dialog.getByRole("button", { name: "Submit", exact: true }).click();
        await expect(dialog).toBeHidden();
        const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Success", exact: true }) });
        await expect(success).toBeVisible();
        const message = await success.innerText();
        const reference = message.match(/\bWO-\d+-\d+\b/);
        if (!reference) throw new Error("The success dialog did not identify the created work order.");
        this.endorsedWorkOrder = reference[0];
        await success.getByRole("button", { name: "Close", exact: true }).click();
        await expect(success).toBeHidden();
    }

    async expectWfmFlag(): Promise<void> {
        await this.expectSelectedCase();
        await expect(this.field("Case Flag")).toContainText("Endorse to WFM", { timeout: 60_000 });
    }

    async expectNewWfmOrder(): Promise<void> {
        await this.expectSelectedCase();
        if (!this.endorsedWorkOrder) throw new Error("No newly created work-order reference was captured.");
        const drawer = this.page.getByText("Work Orders", { exact: true }).locator("../..");
        if (!(await drawer.isVisible().catch(() => false))) {
            await this.page.locator("button").filter({ has: this.page.locator("i.i-truck-delivery") }).click();
        }
        await expect(drawer.getByText(this.endorsedWorkOrder, { exact: true })).toBeVisible({ timeout: 30_000 });
    }

    private editDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Edit Case/ }) });
    }

    private async openEdit(): Promise<void> {
        await this.openMoreActions();
        await this.page.getByRole("menuitem", { name: "Edit Case", exact: true }).click();
        await expect(this.editDialog()).toBeVisible();
    }

    async editSubject(save: boolean): Promise<void> {
        if (save) this.assertNonProduction();
        await this.assertOwnedCase();
        if (!this.ownedSubject) throw new Error("No owned subject was recorded.");
        const original = this.ownedSubject;
        if (!this.selectedCaseNumber) throw new Error("No owned case number was recorded.");
        await this.page.getByRole("tab", { name: new RegExp(`^${this.selectedCaseNumber}\\s`) }).getByRole("button", { name: "Close tab" }).click();
        const edited = await this.checkedSubject("case subject edit");
        await this.searchSelectedCase();
        await this.openSelectedCase();
        await this.assertOwnedCase();
        await this.openEdit();
        await this.editDialog().getByRole("textbox", { name: "Case Subject" }).fill(edited);
        if (save) {
            this.editedOriginal = original;
            this.editedSubject = edited;
            await this.editDialog().getByRole("button", { name: "Save", exact: true }).click();
            await expect(this.editDialog()).toBeHidden();
            await this.closeSuccessDialog();
            this.ownedSubject = edited;
        } else {
            await this.editDialog().getByRole("button", { name: "Cancel", exact: true }).click();
            await expect(this.editDialog()).toBeHidden();
        }
    }

    async expectOwnedSubject(): Promise<void> {
        if (!this.ownedSubject) throw new Error("No owned subject was recorded.");
        await expect(this.field("Subject")).toHaveText(this.ownedSubject);
    }

    async reloadAndExpectSubject(): Promise<void> {
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.expectSelectedCase();
        await this.expectOwnedSubject();
    }

    async cleanupOwnedEdits(): Promise<void> {
        if (!this.watcherMayNeedCleanup && !this.customerChangeMayNeedCleanup && !this.restoreAssignment && !this.editedOriginal && !this.createSubmitted) return;
        await this.cleanupOwnedWatcher();
        await this.cleanupCustomerChange();
        if (!this.restoreAssignment && !this.editedOriginal && !this.createSubmitted) return;
        await this.closeSuccessDialog();
        if (this.restoreAssignment) {
            this.assertNonProduction();
            await this.reopenSelectedIfNeeded();
            await this.assertOwnedCase();
            if ((await this.field("Agent").innerText()).trim() === "—") await this.assignToMe();
            this.restoreAssignment = false;
        }
        if (!this.editedOriginal || !this.editedSubject) return;
        this.assertNonProduction();
        await this.reopenSelectedIfNeeded();
        await expect(this.field("Account Number", "last")).toContainText(this.ownedCustomer!);
        const current = (await this.field("Subject").innerText()).trim();
        if (current === this.editedOriginal) return;
        if (current !== this.editedSubject) throw new Error("The owned case subject changed unexpectedly; automatic restoration was stopped.");
        await this.openEdit();
        await this.editDialog().getByRole("textbox", { name: "Case Subject" }).fill(this.editedOriginal);
        await this.editDialog().getByRole("button", { name: "Save", exact: true }).click();
        await expect(this.editDialog()).toBeHidden();
        await this.closeSuccessDialog();
        await expect(this.field("Subject")).toHaveText(this.editedOriginal);
    }

    private async closeSuccessDialog(): Promise<void> {
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Success", exact: true }) });
        if (await dialog.isVisible().catch(() => false)) await dialog.getByRole("button", { name: "Close", exact: true }).click();
    }

    private async reopenSelectedIfNeeded(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No owned case number was recorded for restoration.");
        const tab = this.page.getByRole("tab", { name: new RegExp(`^${this.selectedCaseNumber}\\s`) });
        if (await tab.isVisible().catch(() => false)) return;
        await this.navigateTo();
        await this.searchFor(this.selectedCaseNumber);
        await this.openSelectedCase();
    }

    async prepareUnassignedOwned(): Promise<void> {
        await this.openOwnedCase("In Progress", true);
        await this.unassignOwned();
    }

    async prepareOpenUnassignedOwned(): Promise<void> {
        await this.navigateTo();
        await this.pipeline.selectTab("Open");
        await this.pipeline.expectTabActive("Open");
        await this.searchFor("E2E");

        // Column positions vary with the saved view and its selection checkbox.
        const readCandidate = () => this.rows.evaluateAll((rows) => {
            const table = rows[0]?.closest("table");
            const headers = Array.from(table?.querySelectorAll("thead th") ?? []);
            const column = (name: RegExp) => headers.findIndex((header) => name.test((header.textContent ?? "").trim()));
            const numberIndex = column(/^Case Number$/i);
            const customerIndex = column(/^Customer No(?:\.|umber)?$/i);
            const subjectIndex = column(/^Subject$/i);
            if (numberIndex < 0 || customerIndex < 0 || subjectIndex < 0) return null;
            for (const row of rows) {
                const cells = Array.from(row.children);
                const caseNumber = (cells[numberIndex]?.textContent ?? "").trim();
                const customer = (cells[customerIndex]?.textContent ?? "").trim();
                const subject = (cells[subjectIndex]?.textContent ?? "").trim();
                if (caseNumber && customer && customer !== "-" && /^E2E\s/i.test(subject)) {
                    return { caseNumber, customer, subject };
                }
            }
            return null;
        });
        let candidate: { caseNumber: string; customer: string; subject: string } | null = null;
        await expect.poll(async () => {
            candidate = await readCandidate();
            return candidate !== null;
        }, { timeout: 30_000, message: "An E2E Open case with Case Number, Customer No and Subject should appear in the list" }).toBe(true);
        if (!candidate) throw new Error("The E2E Open case disappeared before it could be selected.");
        const selected: { caseNumber: string; customer: string; subject: string } = candidate;
        this.selectedCaseNumber = selected.caseNumber;
        this.ownedCustomer = selected.customer;
        this.ownedSubject = selected.subject;
        const row = this.rows.filter({ has: this.page.getByText(selected.caseNumber, { exact: true }) });
        await expect(row).toHaveCount(1);
        await row.click();
        await this.page.getByRole("button", { name: "View Case Detail", exact: true }).click();
        await this.assertOwnedCase();
        await this.expectCaseWorkflowStatus("Open");
        await this.expectUnassigned();
    }

    async expectCaseWorkflowStatus(status: string): Promise<void> {
        await expect(this.page.getByTestId("dropdown-workflow-actions")).toHaveText(status, { timeout: 30_000 });
    }

    async unassignOwned(restoreOnCleanup = true): Promise<void> {
        this.assertNonProduction();
        await this.assertOwnedCase();
        this.restoreAssignment = restoreOnCleanup;
        await this.openMoreActions();
        await this.page.getByRole("menuitem", { name: "Unassign Case", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Unassign Case", exact: true }) });
        await expect(dialog).toContainText(this.selectedCaseNumber!);
        await dialog.getByRole("button", { name: "Unassign", exact: true }).click();
        const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Unassign Case Success", exact: true }) });
        await expect(success).toContainText(this.selectedCaseNumber!);
        await success.getByRole("button", { name: "Close", exact: true }).click();
        await this.expectUnassigned();
    }

    async assignToMe(keepSuccessDialogOpen = false): Promise<void> {
        this.assertNonProduction();
        await this.assertOwnedCase();
        await this.openMoreActions();
        await this.page.getByRole("menuitem", { name: "Assign to Me", exact: true }).click();
        const confirm = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Assign Case to Yourself", exact: true }) });
        const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Successfully Assigned this Case to Yourself", exact: true }) });
        const failedAssignmentResponses: string[] = [];
        const responseListener = (response: Response): void => {
            const url = new URL(response.url());
            if (response.status() >= 400 && response.request().method() !== "GET" && url.pathname.includes("/casemgmt/")) {
                failedAssignmentResponses.push(`${response.request().method()} ${url.pathname} returned HTTP ${response.status()}`);
            }
        };
        this.page.on("response", responseListener);
        try {
            await confirm.getByRole("button", { name: "Confirm", exact: true }).click();
            await this.expectAssignToMeSuccess();
            if (!keepSuccessDialogOpen) {
                await success.getByRole("button", { name: "Close", exact: true }).click();
                await this.expectAssignedToMe();
            }
        } catch (error) {
            if (failedAssignmentResponses.length) {
                throw new Error(`Assign to Me failed: ${failedAssignmentResponses.join("; ")}`, { cause: error });
            }
            throw error;
        } finally {
            this.page.off("response", responseListener);
        }
        this.restoreAssignment = false;
    }

    async expectAssignToMeSuccess(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No owned case identity was recorded for the assignment assertion.");
        const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Successfully Assigned this Case to Yourself", exact: true }) });
        await expect(success).toBeVisible({ timeout: 30_000 });
        await expect(success).toContainText(`Case ${this.selectedCaseNumber} has been assigned to you`);
    }

    async expectUnassigned(): Promise<void> { await expect(this.field("Agent")).toHaveText("—"); }

    async expectAssignedToMe(): Promise<void> {
        const greeting = (await this.page.getByText(/^Hi, /).innerText()).trim().replace(/^Hi,\s*/, "");
        if (!greeting) throw new Error("The signed-in agent could not be identified.");
        await expect(this.field("Agent")).toHaveText(greeting);
    }

    async prepareStart(): Promise<void> {
        try {
            await this.openOwnedCase("Assigned", true);
        } catch (error) {
            if (!(error instanceof CasesPrerequisiteError)) throw error;
            this.assertNonProduction();
            await this.navigateTo();
            await this.checkCreateClassification();
            await this.prepareCreate(true);
            await this.submitCreate();
            await this.expectCreatedCase();
            await this.assertOwnedCase();
            await this.expectStatus("Assigned");
            await this.expectAssignedToMe();
        }
        await this.openMoreActions();
        await expect(this.page.getByRole("menuitem", { name: "Start Case", exact: true })).toBeVisible();
        await this.page.keyboard.press("Escape");
    }

    async startOwned(): Promise<void> {
        this.assertNonProduction();
        await this.assertOwnedCase();
        await this.openMoreActions();
        await this.page.getByRole("menuitem", { name: "Start Case", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Start Case/ }) });
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Yes", exact: true }).click();
        const close = this.page.getByRole("dialog").getByRole("button", { name: "Close", exact: true });
        if (await close.isVisible().catch(() => false)) await close.click();
    }

    private systemEmailEntries(): Locator {
        return this.page.getByRole("button", { name: /Your Case Is Now In Progress|We.ve Received Your Request/i });
    }

    async prepareEmailFeed(): Promise<void> {
        await this.openAccessibleCase();
        const external = this.page.getByRole("button", { name: "Switch to External", exact: true });
        if (await external.isVisible().catch(() => false)) await external.click();
        await this.page.getByRole("tab", { name: "All", exact: true }).click();
        await expect.poll(() => this.systemEmailEntries().count()).toBeGreaterThan(0);
    }

    async openAllFeed(): Promise<void> { await this.page.getByRole("tab", { name: "All", exact: true }).click(); }
    async expectEmailEntries(): Promise<void> { await expect.poll(() => this.systemEmailEntries().count()).toBeGreaterThan(0); }

    async expectCreateChoice(label: "Priority" | "Severity", value: string): Promise<void> {
        await expect(this.createDialog.getByRole("button", { name: `Case ${label} *`, exact: true })).toContainText(value);
    }

    async expectList(): Promise<void> {
        await expect(this.search).toBeVisible();
    }

    async cancelPopulatedCreate(): Promise<void> {
        let subject: string | null = null;
        for (const label of ["case cancellation", "case cancellation retry"]) {
            const candidate = e2eValue(label);
            await this.searchFor(candidate);
            const empty = this.page.getByRole("heading", { name: "No Data Available", exact: true });
            if (await empty.isVisible({ timeout: 10_000 }).catch(() => false)) {
                subject = candidate;
                break;
            }
        }
        if (!subject) throw new Error("Could not establish a unique subject for the canceled create form.");
        this.canceledSubject = subject;
        await this.page.getByTestId("btn-clear-filters").click();
        await this.openCreate();
        await this.createDialog.getByRole("textbox", { name: "Case Subject", exact: true }).fill(subject);
        await this.cancelCreate();
    }

    async expectCanceledSubjectAbsent(): Promise<void> {
        if (!this.canceledSubject) throw new Error("No canceled case subject was recorded.");
        await this.searchFor(this.canceledSubject);
        await this.expectEmptyMessage("No Data Available");
        await this.expectNoRows();
    }

    async selectFirstAccessibleCase(): Promise<void> {
        await this.navigateTo();
        const row = this.rows.first();
        await expect(row).toBeVisible({ timeout: 30_000 });
        const number = (await row.getByRole("cell").first().innerText()).trim();
        if (!number) throw new Error("The first case row has no case number.");
        this.selectedCaseNumber = number;
    }

    async openFirstAccessibleCaseFromPipeline(pipelineName: string): Promise<void> {
        await this.navigateTo();
        await this.pipeline.selectTab(pipelineName);
        const row = this.rows.first();
        if (!(await row.isVisible({ timeout: 10_000 }).catch(() => false))) {
            throw new CasesPrerequisiteError(`No accessible case is available in the ${pipelineName} pipeline.`);
        }
        const number = (await row.getByRole("cell").first().innerText()).trim();
        if (!number) throw new Error(`The first ${pipelineName} case row has no case number.`);
        this.selectedCaseNumber = number;
        await this.openSelectedCase();
    }

    async selectAccessibleCaseWithCustomerDetails(): Promise<void> {
        await this.navigateTo();
        await expect(this.rows.first()).toBeVisible({ timeout: 30_000 });
        for (let index = 0; index < await this.rows.count(); index += 1) {
            const cells = this.rows.nth(index).getByRole("cell");
            const customer = (await cells.nth(3).innerText()).trim();
            const number = (await cells.first().innerText()).trim();
            if (number && customer && customer !== "-") {
                this.selectedCaseNumber = number;
                return;
            }
        }
        throw new CasesPrerequisiteError("No visible case has a customer reference.");
    }

    /** Select a visible case for read-only inspection; never use this to authorize a mutation. */
    async openFirstVisibleReadOnlyCase(options: { agentUnassigned?: boolean } = {}): Promise<string> {
        const rows = this.rows;
        if (!(await rows.first().isVisible({ timeout: 10_000 }).catch(() => false))) {
            throw new CasesPrerequisiteError("No case is available in the selected list.");
        }
        const headers = await this.page.getByRole("columnheader").allTextContents();
        const agentColumn = headers.findIndex((header) => /^(?:Assigned )?Agent$/i.test(header.trim()));
        if (options.agentUnassigned && agentColumn < 0) throw new CasesPrerequisiteError("The list does not expose an Agent column.");
        for (let index = 0; index < await rows.count(); index += 1) {
            const row = rows.nth(index);
            if (options.agentUnassigned) {
                const agent = (await row.getByRole("cell").nth(agentColumn).innerText()).trim();
                if (agent && agent !== "—" && agent !== "Unassigned") continue;
            }
            const number = (await row.getByRole("cell").first().innerText()).trim();
            if (!number) continue;
            this.selectedCaseNumber = number;
            await this.searchFor(number);
            const selectedRow = rows.filter({ has: this.page.getByText(number, { exact: true }) });
            if (!(await selectedRow.isVisible({ timeout: 10_000 }).catch(() => false))) {
                throw new CasesPrerequisiteError("The selected read-only case is no longer available in the current list.");
            }
            await selectedRow.click();
            await this.page.getByRole("button", { name: "View Case Detail", exact: true }).click();
            await this.expectSelectedCase();
            return number;
        }
        throw new CasesPrerequisiteError(options.agentUnassigned
            ? "No unassigned case is available in the selected list."
            : "The selected read-only case has no case number.");
    }

    async selectCorrespondentCase(): Promise<void> {
        await this.navigateTo();
        await this.selectPipeline("All");
        await this.filterCaseSource("Correspondent Agent");
        const row = this.rows.filter({ has: this.page.getByRole("cell", { name: "Correspondent Agent", exact: true }) }).first();
        await expect(row).toBeVisible({ timeout: 30_000 });
        const number = (await row.getByRole("cell").first().innerText()).trim();
        if (!number) throw new Error("The Correspondent Agent case has no case number.");
        this.selectedCaseNumber = number;
        await this.openSelectedCase();
    }

    async openSelectedCase(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No case was selected from the list.");
        await this.searchFor(this.selectedCaseNumber);
        await expect(this.rows).toHaveCount(1, { timeout: 30_000 });
        const row = this.rows.filter({ has: this.page.getByText(this.selectedCaseNumber, { exact: true }) });
        await expect(row).toHaveCount(1, { timeout: 30_000 });
        await row.click();
        await this.page.getByRole("button", { name: "View Case Detail", exact: true }).click();
        await this.expectSelectedCase();
    }

    async expectSelectedCase(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No case was selected from the list.");
        await this.expectCaseInformationFor(this.selectedCaseNumber);
    }

    async expectCaseInformationFor(caseNumber: string): Promise<void> {
        await expect(this.page.getByRole("tab", { name: new RegExp(`^${caseNumber}\\s`) })).toBeVisible();
        await expect(this.page.getByText("Case Information", { exact: true }).first()).toBeVisible();
    }

    async expectCaseInformation(): Promise<void> {
        for (const label of ["Case Number", "Category", "Type", "Sub-Type", "Subject", "Team Status"]) {
            const term = this.page.getByRole("term").filter({ has: this.page.getByText(label, { exact: true }) }).first();
            const value = term.locator("../..").getByRole("definition");
            await expect(value).toBeVisible();
            await expect(value).not.toHaveText(/^\s*$/);
        }
        if (!this.selectedCaseNumber) throw new Error("No case was selected from the list.");
        const caseNumber = this.page.getByRole("term").filter({ has: this.page.getByText("Case Number", { exact: true }) }).first().locator("../..").getByRole("definition");
        await expect(caseNumber).toContainText(this.selectedCaseNumber);
    }

    async expectTeamFields(): Promise<void> {
        for (const label of ["Team", "Agent"]) {
            const term = this.page.getByRole("term").filter({ has: this.page.getByText(label, { exact: true }) }).first();
            await expect(term.locator("../..").getByRole("definition")).toBeVisible();
        }
    }

    async expectCustomerSections(): Promise<void> {
        for (const label of ["Customer Details", "Service Address", "Billing Address", "Customer Billing Details"]) {
            await expect(this.page.getByText(label, { exact: true })).toBeVisible();
        }
    }

    async openMoreActions(): Promise<void> {
        await this.page.getByRole("button", { name: "More Actions", exact: true }).click();
    }

    async expectCancelDisabled(): Promise<void> {
        await expect(this.page.getByRole("menuitem", { name: "Cancel Case", exact: true })).toBeDisabled();
    }

    async expectWorkflowAvailable(): Promise<void> {
        await this.openMoreActions();
        await expect(this.page.getByRole("menuitem", { name: "View Workflow", exact: true })).toBeVisible();
    }

    async openWorkflow(): Promise<void> {
        await this.page.getByRole("menuitem", { name: "View Workflow", exact: true }).click();
    }

    async expectNumberedWorkflow(): Promise<void> {
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /View Workflow/ }) });
        await expect(dialog.getByText(/^Step \d+(?:\.\d+)?$/).first()).toBeVisible();
    }

    async prepareOwnedPreviousAction(): Promise<void> {
        await this.openOwnedCase("In Progress", true);
        this.assertNonProduction();
        this.previousActionAgent = (await this.field("Agent").innerText()).trim();
        if (!this.previousActionAgent || this.previousActionAgent === "-") {
            throw new CasesPrerequisiteError("The selected In Progress E2E case has no assigned agent.");
        }
        await this.page.getByTestId("dropdown-workflow-actions").click();
        if (!(await this.page.getByRole("menuitem", { name: "Previous", exact: true }).isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("Previous is not available for the selected In Progress E2E case.");
        }
    }

    async selectPreviousAction(): Promise<void> {
        if (!this.previousActionAgent) throw new Error("An assigned E2E case with Previous available must be prepared first.");
        this.assertNonProduction();
        const previous = this.page.getByRole("menuitem", { name: "Previous", exact: true });
        await expect(previous).toBeVisible();
        await previous.click();
        await expect(previous).toBeHidden();
    }

    async expectPreviousActionApplied(): Promise<void> {
        if (!this.previousActionAgent || !this.selectedCaseNumber || !this.ownedSubject || !this.ownedCustomer) {
            throw new Error("The Previous action target was not recorded.");
        }
        const caseNumber = this.selectedCaseNumber;
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await expect(this.field("Case Number")).toHaveText(caseNumber);
        await expect(this.field("Subject")).toHaveText(this.ownedSubject);
        await expect(this.field("Account Number", "last")).toContainText(this.ownedCustomer!);
        await expect(this.field("Agent")).toHaveText(this.previousActionAgent);
        await this.navigateTo();
        await this.selectPipeline("Assigned to Me");
        await this.searchFor(caseNumber);
        await this.expectSelectedRow("In Progress");
    }

    private field(label: string, position: "first" | "last" = "first", scope: Locator | Page = this.page): Locator {
        const terms = scope.getByRole("term").filter({ has: this.page.getByText(label, { exact: true }) });
        return terms[position]().locator("../..").getByRole("definition");
    }

    private async readFields(labels: string[]): Promise<string[]> {
        const values: string[] = [];
        for (const label of labels) values.push((await this.field(label).innerText()).trim());
        return values;
    }

    async openAccessibleCase(): Promise<void> {
        await this.selectFirstAccessibleCase();
        await this.openSelectedCase();
    }

    async prepareClassificationEdit(): Promise<void> {
        await this.openAccessibleCase();
        this.savedFields = await this.readFields(["Category", "Type", "Sub-Type"]);
        await this.openMoreActions();
        await expect(this.page.getByRole("menuitem", { name: "Edit CTS", exact: true })).toBeVisible();
    }

    async cancelClassificationEdit(): Promise<void> {
        await this.page.getByRole("menuitem", { name: "Edit CTS", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Edit CTS/ }) });
        await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(dialog).toBeHidden();
    }

    async expectClassificationUnchanged(): Promise<void> {
        expect(this.savedFields).toHaveLength(3);
        expect(await this.readFields(["Category", "Type", "Sub-Type"])).toEqual(this.savedFields);
    }

    private editCtsDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Edit CTS/ }) });
    }

    private classificationSubtypeMenu(): Locator {
        return this.page.getByRole("menu", { name: "case_sub_type_id options", exact: true });
    }

    async prepareOwnedClassificationChange(): Promise<void> {
        await this.openOwnedCase("In Progress");
        this.assertNonProduction();
        this.savedFields = await this.readFields(["Category", "Type", "Sub-Type"]);
        if (this.savedFields.length !== 3 || this.savedFields.some((value) => !value)) {
            throw new CasesPrerequisiteError("The selected case needs a complete classification before it can be changed.");
        }
        await this.openMoreActions();
        if (!(await this.page.getByRole("menuitem", { name: "Edit CTS", exact: true }).isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("The identified owned case does not offer Edit CTS.");
        }
        await this.page.getByRole("menuitem", { name: "Edit CTS", exact: true }).click();
        await this.editCtsDialog().getByRole("button", { name: "Case Sub-type", exact: true }).click();
        const options = this.classificationSubtypeMenu().getByRole("menuitem");
        await expect(options.first()).toBeVisible({ timeout: 30_000 });
        this.classificationAlternatives = (await options.allTextContents())
            .map((name) => name.trim())
            .filter((name) => name && name !== this.savedFields[2]);
        if (this.classificationAlternatives.length === 0) {
            throw new CasesPrerequisiteError("The selected case has no alternative sub-type in the Edit CTS options.");
        }
    }

    async changeOwnedClassification(): Promise<void> {
        if (this.classificationAlternatives.length === 0) {
            throw new Error("The classification change must be prepared first.");
        }
        this.assertNonProduction();
        const editor = this.editCtsDialog();
        const subtypePicker = editor.getByRole("button", { name: "Case Sub-type", exact: true });
        const duplicateBack = editor.getByRole("button", { name: "Go Back & Edit", exact: true });
        const preview = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Confirm CTS Changes/ }) });
        for (const subtype of this.classificationAlternatives) {
            const exactChoice = this.classificationSubtypeMenu().getByRole("menuitem", { name: subtype, exact: true });
            await expect(exactChoice).toHaveCount(1, { timeout: 30_000 });
            await exactChoice.click();
            await expect(subtypePicker).toHaveText(subtype);
            await editor.getByRole("button", { name: "Next", exact: true }).click();
            await expect(preview.or(duplicateBack)).toBeVisible({ timeout: 30_000 });
            if (await preview.isVisible()) {
                await expect(preview).toContainText(subtype);
                this.newClassification = [this.savedFields[0], this.savedFields[1], subtype];
                break;
            }
            await duplicateBack.click();
            await subtypePicker.click();
        }
        if (this.newClassification.length === 0) {
            throw new CasesPrerequisiteError("Every alternative sub-type is blocked by an active duplicate case.");
        }
        await preview.getByRole("button", { name: "Next", exact: true }).click();
        const routing = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Manual Routing/ }) });
        await routing.getByRole("button", { name: "Next Workflow Step", exact: true }).click();
        const steps = this.page.getByRole("menu", { name: "next_workflow_step_id options", exact: true }).getByRole("menuitem");
        await expect(steps.first()).toBeVisible({ timeout: 30_000 });
        await steps.first().click();
        await routing.getByRole("button", { name: "Team/Resolver", exact: true }).click();
        const teams = this.page.getByRole("menu", { name: "department_resolver_id options", exact: true }).getByRole("menuitem");
        await expect(teams.first()).toBeVisible({ timeout: 30_000 });
        await teams.first().click();
        await routing.getByPlaceholder("Enter routing notes").fill("Testing classification routing in a non-production environment.");
        await routing.getByRole("button", { name: "Next", exact: true }).click();
        const confirmation = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Apply Changes Confirmation/ }) });
        await expect(confirmation).toBeVisible();
        // The modal hides the case workspace from accessible locators.
        await expect(this.page).toHaveURL((url) =>
            this.selectedCaseNumber !== null && url.searchParams.get("case-number") === this.selectedCaseNumber,
        );
        await confirmation.getByRole("button", { name: "Save", exact: true }).click();
        await expect(confirmation).toBeHidden({ timeout: 30_000 });
    }

    async expectChangedClassification(): Promise<void> {
        if (this.newClassification.length !== 3) throw new Error("No new classification was prepared.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await expect.poll(() => this.readFields(["Category", "Type", "Sub-Type"]), { timeout: 30_000 }).toEqual(this.newClassification);
    }

    async prepareCustomerChange(): Promise<void> {
        await this.openAccessibleCase();
        this.savedFields = [
            (await this.field("Customer Name").innerText()).trim(),
            (await this.field("Account Number", "last").innerText()).trim(),
        ];
        await expect(this.page.getByText("Customer Details", { exact: true })).toBeVisible();
    }

    async cancelCustomerChange(): Promise<void> {
        await this.page.getByRole("button", { name: "Change", exact: true }).click();
        await expect(this.page.getByRole("textbox", { name: "Search Customer Account No/Email" })).toBeVisible();
        await this.page.getByRole("button", { name: "Cancel", exact: true }).click();
    }

    async expectCustomerUnchanged(): Promise<void> {
        expect(this.savedFields).toHaveLength(2);
        await expect(this.field("Customer Name")).toHaveText(this.savedFields[0]);
        await expect(this.field("Account Number", "last")).toHaveText(this.savedFields[1]);
    }

    async prepareOwnedCustomerChange(): Promise<void> {
        const replacement = e2eCaseVariable("SECOND_CUSTOMER_ID");
        if (!replacement) {
            throw new CasesPrerequisiteError(`Configure a different authorized ${e2eCaseVariableName("SECOND_CUSTOMER_ID")} for customer changes.`);
        }
        await this.openOwnedCase("In Progress");
        if (this.ownedCustomer === replacement) {
            throw new CasesPrerequisiteError("The selected case already uses the replacement customer.");
        }
        this.assertNonProduction();
        await expect(this.page.getByRole("button", { name: "Change", exact: true })).toBeVisible();
        this.replacementCustomer = replacement;
    }

    private async selectCustomerForCase(customer: string): Promise<string> {
        await this.page.getByRole("button", { name: "Change", exact: true }).click();
        const search = this.page.getByRole("textbox", { name: "Search Customer Account No/Email" });
        await search.fill(customer);
        const results = this.page.getByRole("option");
        await expect(results).toHaveCount(1, { timeout: 30_000 });
        await expect(results.first().getByText(customer, { exact: true })).toHaveCount(1);
        const customerName = (await results.first().locator("h2").innerText()).replace(customer, "").trim();
        if (!customerName) throw new Error("The selected customer result has no name.");
        await results.first().click();
        await expect(this.page.getByRole("button", { name: "Confirm customer selection", exact: true })).toBeVisible();
        return customerName;
    }

    async changeOwnedCustomer(): Promise<void> {
        if (!this.replacementCustomer) throw new Error("No authorized replacement customer was prepared.");
        this.assertNonProduction();
        await this.assertOwnedCase();
        this.replacementCustomerName = await this.selectCustomerForCase(this.replacementCustomer);
        this.customerChangeMayNeedCleanup = true;
        await this.page.getByRole("button", { name: "Confirm customer selection", exact: true }).click();
    }

    async expectChangedCustomer(): Promise<void> {
        if (!this.replacementCustomer || !this.replacementCustomerName || !this.ownedSubject) throw new Error("No replacement customer was prepared.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.expectSelectedCase();
        await expect(this.field("Subject")).toHaveText(this.ownedSubject);
        const customerDetails = this.page.getByText("Customer Details", { exact: true });
        await expect(customerDetails).toBeVisible();
        const customerPanel = customerDetails.locator("../..");
        await expect(this.field("Account Number", "first", customerPanel)).toHaveText(this.replacementCustomer, { timeout: 30_000 });
        await expect(this.field("Customer Name", "first", customerPanel)).toContainText(this.replacementCustomerName, { ignoreCase: true, timeout: 30_000 });
    }

    private async cleanupCustomerChange(): Promise<void> {
        if (!this.customerChangeMayNeedCleanup || !this.ownedCustomer || !this.replacementCustomer || !this.ownedSubject) return;
        this.assertNonProduction();
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.expectSelectedCase();
        await expect(this.field("Subject")).toHaveText(this.ownedSubject);
        const account = this.field("Account Number", "last");
        await expect(account).not.toHaveText(/^\s*$/, { timeout: 30_000 });
        const current = (await account.innerText()).trim();
        if (current === this.ownedCustomer) {
            this.customerChangeMayNeedCleanup = false;
            return;
        }
        if (current !== this.replacementCustomer) throw new Error("Customer changed unexpectedly; restoration stopped.");
        await this.selectCustomerForCase(this.ownedCustomer);
        await this.page.getByRole("button", { name: "Confirm customer selection", exact: true }).click();
        await expect(account).toHaveText(this.ownedCustomer, { timeout: 30_000 });
        this.customerChangeMayNeedCleanup = false;
    }

    async prepareChildForm(): Promise<void> {
        await this.selectFirstAccessibleCase();
        if (!this.selectedCaseNumber) throw new Error("No parent case was selected.");
        this.childSubject = await this.checkedSubject("child case cancellation");
        await this.openSelectedCase();
        await this.openMoreActions();
        await expect(this.page.getByRole("menuitem", { name: "Create Child Case", exact: true })).toBeVisible();
    }

    async openChildForm(): Promise<void> {
        await this.page.getByRole("menuitem", { name: "Create Child Case", exact: true }).click();
        await expect(this.childDialog()).toBeVisible();
        if (!this.childSubject) throw new Error("No checked child subject was recorded.");
        await this.childDialog().getByRole("textbox", { name: "Case Subject", exact: true }).fill(this.childSubject);
    }

    private childDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Create Child Case/ }) });
    }

    async expectChildParent(): Promise<void> {
        if (!this.selectedCaseNumber) throw new Error("No parent case was selected.");
        await expect(this.childDialog().getByRole("textbox", { name: "Search Ticket No" })).toHaveValue(this.selectedCaseNumber);
    }

    async cancelChildForm(): Promise<void> {
        await this.childDialog().getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(this.childDialog()).toBeHidden();
    }

    async expectNoChildCreated(): Promise<void> {
        if (!this.childSubject) throw new Error("No checked child subject was recorded.");
        if (!this.selectedCaseNumber) throw new Error("No parent case was selected.");
        await this.page.getByRole("tab", { name: new RegExp(`^${this.selectedCaseNumber}\\s`) }).getByRole("button", { name: "Close tab" }).click();
        await this.searchFor(this.childSubject);
        await this.expectEmptyMessage("No Data Available");
        await this.expectNoRows();
    }

    async prepareExistingEnterpriseParentForChild(): Promise<void> {
        await this.navigateTo();
        this.assertStt1ChildDataBypass();
        this.childSubject = await this.checkedSubject("case child");
        await this.navigateTo();
        await this.selectPipeline("All");
        await this.page.getByTestId("btn-add-filter").click();
        await this.page.getByTestId("filter-option-case_template_id").click();
        await this.page.getByRole("textbox", { name: "Search for an item" }).fill("Enterprise Case");
        await this.page.getByRole("option", { name: "Enterprise Case", exact: true }).click();
        const listResponse = this.page.waitForResponse((response) =>
            new URL(response.url()).pathname === "/api/v1.0/casemgmt/tenant/cases/regular/filter"
                && response.request().method() === "POST",
        { timeout: 30_000 });
        await this.page.getByRole("button", { name: "Add Filter", exact: true }).click();
        await this.page.keyboard.press("Escape");
        const filteredResponse = await listResponse;
        if (!filteredResponse.ok()) throw new Error(`Enterprise Case filter failed with HTTP ${filteredResponse.status()}.`);
        const filteredBody = await filteredResponse.json().catch(() => null);
        const filteredRows: unknown[] = filteredBody?.rows ?? [];
        if (!filteredRows.length) throw new CasesPrerequisiteError("STT1 returned no Enterprise Case parents for the selected filter.");
        await expect.poll(() => this.rows.count(), { timeout: 30_000 }).toBeGreaterThan(0);
        const parentRow = this.rows.first();
        this.childParentCaseNumber = (await parentRow.getByRole("cell").first().innerText()).trim();
        if (!this.childParentCaseNumber) throw new Error("The filtered Enterprise Case parent has no case number.");
        this.selectedCaseNumber = this.childParentCaseNumber;
        await this.openSelectedCase();
        const recordType = (await this.field("Case Record Type").innerText()).trim();
        if (recordType !== "Enterprise Case") throw new Error("The filtered parent did not resolve to an Enterprise Case record.");
        await this.openMoreActions();
        const createChild = this.page.getByRole("menuitem", { name: "Create Child Case", exact: true });
        if (!(await createChild.isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("The selected Enterprise Case does not offer Create Child Case to this account.");
        }
    }

    assertStt1ChildDataBypass(): void {
        const host = new URL(this.page.url()).hostname.toLowerCase();
        if (host !== "converge.stt1.hyperscal.com") {
            throw new CasesPrerequisiteError("The existing-case child scenario is authorized for STT1 only.");
        }
    }

    async createChildCaseForExistingEnterpriseParent(): Promise<void> {
        this.assertStt1ChildDataBypass();
        if (!this.childParentCaseNumber || !this.childSubject) throw new Error("An Enterprise Case parent and unique child subject must be prepared.");
        await this.openChildForm();
        await this.expectChildParent();
        const dialog = this.childDialog();
        const category = dialog.getByRole("textbox", { name: "Search or select an item..." });
        await category.click();
        const categoryOption = this.page.getByRole("option").first();
        await expect(categoryOption).toBeVisible();
        await categoryOption.click();
        for (const field of ["Case Outcome *", "Case Priority *", "Case Severity *"]) {
            const control = dialog.getByRole("button", { name: field, exact: true });
            await control.click();
            const choice = this.page.getByRole("menuitem").first();
            await expect(choice).toBeVisible();
            await choice.click();
        }
        await dialog.getByRole("button", { name: "Case Source", exact: true }).click();
        await this.page.getByRole("menuitem", { name: "Correspondent Agent", exact: true }).click();
        const submitButtons = dialog.getByRole("button", { name: /^(Create|Submit)(?: Child Case| Case)?$/ });
        await expect(submitButtons).toHaveCount(1);
        await expect(submitButtons).toBeEnabled();
        await submitButtons.click();
        await expect(dialog).toBeHidden({ timeout: 30_000 });
        await expect(this.field("Case Number")).toBeVisible({ timeout: 30_000 });
        this.createdChildCaseNumber = (await this.field("Case Number").innerText()).trim();
        if (!this.createdChildCaseNumber || this.createdChildCaseNumber === this.childParentCaseNumber) {
            throw new Error("The submitted child did not expose a distinct case number.");
        }
        await expect(this.field("Subject")).toHaveText(this.childSubject);
    }

    async expectCreatedChildInParentRelatedDrawer(): Promise<void> {
        if (!this.childParentCaseNumber || !this.createdChildCaseNumber) throw new Error("The parent and created child identities are required.");
        await this.page.getByRole("tab", { name: new RegExp(`^${this.childParentCaseNumber}\\s`) }).click();
        await expect(this.page.getByRole("tab", { name: new RegExp(`^${this.childParentCaseNumber}\\s`) })).toBeVisible();
        await this.openDrawer("i-vector-triangle");
        await expect(this.page.getByText(this.createdChildCaseNumber, { exact: true })).toBeVisible({ timeout: 30_000 });
    }

    private async openDrawer(icon: "i-book" | "i-address-book" | "i-vector-triangle"): Promise<void> {
        await this.page.locator("button").filter({ has: this.page.locator(`i.${icon}`) }).click();
    }

    private caseNotes(): Locator { return this.page.getByText("Case Notes", { exact: true }).locator("../.."); }

    private async openCaseNotes(): Promise<void> {
        if (!(await this.caseNotes().isVisible().catch(() => false))) {
            await this.page.locator("button").filter({ has: this.page.locator("i.i-clipboard") }).click();
        }
        await expect(this.caseNotes().getByRole("textbox")).toBeVisible({ timeout: 30_000 });
    }

    async prepareOwnedHandover(): Promise<void> {
        await this.openOwnedCase("In Progress", true);
        this.assertNonProduction();
        this.handoverTeam = (await this.field("Team").innerText()).trim();
        if (!this.handoverTeam || this.handoverTeam === "—") throw new CasesPrerequisiteError("The case has no identifiable current team.");
        await this.openCaseNotes();
        const editor = this.caseNotes().getByRole("textbox");
        if ((await editor.innerText()).trim()) throw new CasesPrerequisiteError("The case has an existing unsent note; refusing to replace it.");
        const candidates = [
            "Investigation findings: The connection was interrupted. Actions taken: Reviewed the service status. Next steps: Monitor the connection.",
            "Investigation findings: The connection is unstable. Actions taken: Checked the service status. Next steps: Continue monitoring the connection.",
            "Investigation findings: Service quality is inconsistent. Actions taken: Reviewed the connection status. Next steps: Follow up after monitoring.",
            "Investigation findings: The customer reported an intermittent connection. Actions taken: Checked the service status. Next steps: Follow up after monitoring.",
        ];
        for (const note of candidates) {
            if (await this.caseNotes().getByText(note, { exact: true }).count() === 0) { this.handoverNote = note; return; }
        }
        throw new CasesPrerequisiteError("No distinct handover note was available on this case.");
    }

    async submitOwnedHandover(): Promise<void> {
        if (!this.handoverNote || !this.handoverTeam) throw new Error("No handover was prepared.");
        this.assertNonProduction();
        await this.assertOwnedCase();
        await expect(this.field("Team")).toHaveText(this.handoverTeam);
        await this.caseNotes().getByRole("textbox").fill(this.handoverNote);
        await this.caseNotes().getByRole("button", { name: "Submit", exact: true }).click();
    }

    async expectOwnedHandover(): Promise<void> {
        if (!this.handoverNote || !this.handoverTeam) throw new Error("No handover was prepared.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await this.openCaseNotes();
        const note = this.caseNotes().getByText(this.handoverNote, { exact: true });
        await expect(note).toBeVisible({ timeout: 30_000 });
        const teamGroup = note.locator("xpath=ancestor::dl/../../..");
        await expect(teamGroup).toContainText(this.handoverTeam);
    }

    async prepareOwnedTeamSubmission(): Promise<void> {
        await this.openOwnedCase("In Progress", true);
        this.assertNonProduction();
        const currentTeam = (await this.field("Team").innerText()).trim();
        if (!currentTeam) throw new CasesPrerequisiteError("The current team could not be identified.");
        this.caseTeamAtOpen = currentTeam;
        await this.openCaseNotes();
        const notes = this.caseNotes().getByText(/Investigation findings:.*Actions taken:.*Next steps:/i);
        let hasCurrentTeamHandover = false;
        for (const note of await notes.all()) {
            if ((await note.locator("xpath=ancestor::dl/../../..").innerText()).includes(currentTeam)) {
                hasCurrentTeamHandover = true;
                break;
            }
        }
        if (!hasCurrentTeamHandover) {
            await this.prepareOwnedHandover();
            await this.submitOwnedHandover();
            await this.expectOwnedHandover();
        }
        await this.page.getByTestId("dropdown-workflow-actions").click();
        if (!(await this.page.getByRole("menuitem", { name: "Submit to Team", exact: true }).isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("The identified owned case does not offer Submit to Team.");
        }
    }

    async submitOwnedCaseToTeam(): Promise<void> {
        this.assertNonProduction();
        await this.page.getByRole("menuitem", { name: "Submit to Team", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Submit to Team/ }) });
        await dialog.getByRole("button", { name: "Choose Step", exact: true }).click();
        const destinations = this.page.getByRole("menuitem").filter({ hasText: /.+\s-\s.+/ });
        await expect(destinations.first()).toBeVisible({ timeout: 30_000 });
        const available = await destinations.allInnerTexts();
        const destination = available.find((item) => {
            const [, team] = item.split(/\s-\s/, 2);
            return team?.trim() && team.trim() !== (this.caseTeamAtOpen ?? "");
        });
        if (!destination) throw new CasesPrerequisiteError("No available routing destination differs from the case's current team.");
        const [step, team] = destination.split(/\s-\s/, 2).map((part) => part.trim());
        this.submissionStep = step;
        this.submissionTeam = team;
        await this.page.getByRole("menuitem", { name: destination, exact: true }).click();
        await dialog.getByPlaceholder("Enter text...").fill("Please review the investigation and continue monitoring the connection.");
        await dialog.getByRole("button", { name: "Submit", exact: true }).click();
    }

    async expectSubmitTeamSuccess(): Promise<void> {
        if (!this.submissionTeam || !this.selectedCaseNumber) throw new Error("No submitted case destination was recorded.");
        const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Success", exact: true }) });
        await expect(success).toBeVisible({ timeout: 30_000 });
        await expect(success).toContainText(`Case ${this.selectedCaseNumber} has been transferred to ${this.submissionTeam}`);
    }

    private watcherRegion(): Locator {
        return this.page.getByText("Watchers", { exact: true }).locator("../../..");
    }

    async openWatcher(): Promise<void> {
        await this.page.getByRole("button", { name: "Add Watcher", exact: true }).click();
    }

    private watcherDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Available Agents/ }) });
    }

    async cancelWatcher(): Promise<void> {
        await this.watcherDialog().getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(this.watcherDialog()).toBeHidden();
    }

    async prepareOwnedWatcher(): Promise<void> {
        await this.openOwnedCase("In Progress");
        this.assertNonProduction();
        this.watcherOwner = (await this.field("Agent").innerText()).trim();
        await this.openDrawer("i-address-book");
        await this.openWatcher();
        const rows = this.watcherDialog().getByRole("row");
        await expect(rows.nth(1)).toBeVisible({ timeout: 30_000 });
        for (let index = 1; index < await rows.count(); index += 1) {
            const row = rows.nth(index);
            const checkbox = row.getByRole("checkbox");
            if (await checkbox.count() !== 1 || await checkbox.isDisabled()) continue;
            const name = (await row.getByTestId("user-cell").locator("span.text-neutral-1000").first().innerText()).trim();
            if (!name || name === this.watcherOwner || await this.watcherRegion().getByText(name, { exact: true }).count()) continue;
            const matchingRows = rows.filter({ has: this.page.getByText(name, { exact: true }) });
            if (await matchingRows.count() !== 1) continue;
            this.watcherCandidate = name;
            await this.cancelWatcher();
            return;
        }
        throw new CasesPrerequisiteError("No uniquely identifiable eligible agent is available to add as watcher.");
    }

    async addOwnedWatcher(): Promise<void> {
        if (!this.watcherCandidate) throw new Error("No watcher candidate was prepared.");
        this.assertNonProduction();
        await this.assertOwnedCase();
        await this.openWatcher();
        const row = this.watcherDialog().getByRole("row").filter({ has: this.page.getByText(this.watcherCandidate, { exact: true }) });
        await expect(row).toHaveCount(1, { timeout: 30_000 });
        await row.getByRole("checkbox").check();
        this.watcherMayNeedCleanup = true;
        await this.watcherDialog().getByRole("button", { name: "Add Agents", exact: true }).click();
    }

    async expectOwnedWatcher(): Promise<void> {
        if (!this.watcherCandidate) throw new Error("No watcher candidate was prepared.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await expect(this.field("Agent")).toHaveText(this.watcherOwner);
        await this.openDrawer("i-address-book");
        await expect(this.watcherRegion().getByText(this.watcherCandidate, { exact: true })).toBeVisible();
    }

    async prepareOwnedWatcherForRemoval(): Promise<void> {
        await this.prepareOwnedWatcher();
        await this.addOwnedWatcher();
        await this.expectOwnedWatcher();
    }

    async removeOwnedWatcher(): Promise<void> {
        if (!this.watcherCandidate) throw new Error("No independently prepared watcher was recorded.");
        this.assertNonProduction();
        await this.assertOwnedCase();
        const watcher = this.watcherRegion().getByText(this.watcherCandidate, { exact: true });
        await expect(watcher).toHaveCount(1);
        const row = watcher.locator("xpath=ancestor::div[.//button[.//i[contains(concat(' ', normalize-space(@class), ' '), ' i-dots ')]]][1]");
        const menu = row.locator("button").filter({ has: this.page.locator("i.i-dots") });
        await expect(menu).toHaveCount(1);
        await menu.click();
        await this.page.getByRole("menuitem", { name: "Remove", exact: true }).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Remove Watcher", exact: true }) });
        await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    }

    async expectOwnedWatcherRemoved(): Promise<void> {
        if (!this.watcherCandidate) throw new Error("No watcher candidate was prepared.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await expect(this.field("Agent")).toHaveText(this.watcherOwner);
        await this.openDrawer("i-address-book");
        await expect(this.watcherRegion().getByText(this.watcherCandidate, { exact: true })).toHaveCount(0);
        this.watcherMayNeedCleanup = false;
    }

    private async cleanupOwnedWatcher(): Promise<void> {
        if (!this.watcherMayNeedCleanup || !this.watcherCandidate) return;
        this.assertNonProduction();
        // Reload dismisses any modal and reconciles a submission whose outcome was uncertain.
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.assertOwnedCase();
        await this.openDrawer("i-address-book");
        const watcher = this.watcherRegion().getByText(this.watcherCandidate, { exact: true });
        if (await watcher.count() > 0) {
            await this.removeOwnedWatcher();
            await this.expectOwnedWatcherRemoved();
        } else {
            this.watcherMayNeedCleanup = false;
        }
    }

    private relationRegion(): Locator {
        return this.page.getByRole("button", { name: "Add Case Relation", exact: true }).locator("../..");
    }

    private relationDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Add Case Relation", exact: true }) });
    }

    async cancelRelation(): Promise<void> {
        await this.relationDialog().getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(this.relationDialog()).toBeHidden();
    }
}
