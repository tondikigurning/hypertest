import { expect, type Locator, type Page } from "@playwright/test";
import { CasesPrerequisiteError, type CasesPage } from "./CasesPage";

/** Case action previews and guarded changes to identified E2E cases. */
export class CasesActionPage {
    private targetAgent = "";
    private caseNumber = "";
    private previousAgent = "";
    private transferMayNeedCleanup = false;
    private assignmentAgent = "";

    constructor(private readonly page: Page, private readonly cases: CasesPage) {}

    private field(label: string): Locator {
        return this.page.getByRole("term").filter({ has: this.page.getByText(label, { exact: true }) }).first().locator("../..").getByRole("definition");
    }
    private transferDialog(): Locator { return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Reassign Agent to Case/ }) }); }
    private confirmation(): Locator { return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Reassign Confirmation/ }) }); }
    private closeDialog(): Locator { return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Close Case", exact: true }) }); }
    private assignmentDialog(): Locator { return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Assign Agent to Case/i }) }); }

    async capturePreparedOpenCase(): Promise<void> {
        this.cases.assertNonProduction();
        await this.cases.assertOwnedCase();
        await this.cases.expectCaseWorkflowStatus("Open");
        await expect(this.field("Agent")).toHaveText("—");
        this.caseNumber = (await this.field("Case Number").innerText()).trim();
        if (!this.caseNumber) throw new CasesPrerequisiteError("The selected E2E Open case has no visible case number.");
    }

    async assignOpenCaseToAvailableAgent(): Promise<void> {
        this.cases.assertNonProduction();
        await this.cases.assertOwnedCase();
        await expect(this.field("Case Number")).toHaveText(this.caseNumber);
        await expect(this.field("Agent")).toHaveText("—");
        await this.cases.openMoreActions();
        await this.page.getByRole("menuitem", { name: "Assign Case", exact: true }).click();

        const dialog = this.assignmentDialog();
        await expect(dialog).toBeVisible();
        const rows = dialog.getByRole("row");
        await expect(rows.nth(1).getByRole("cell").first()).toBeVisible({ timeout: 30_000 });
        const headers = await dialog.getByRole("columnheader").allTextContents();
        const slotColumn = headers.findIndex((header) => /load task/i.test(header.trim()));
        if (slotColumn < 0) throw new Error("The Assign Case list does not expose the Load Task column.");

        for (let index = 1; index < await rows.count(); index += 1) {
            const row = rows.nth(index);
            const nameLocator = row.getByTestId("user-cell").locator("span.text-neutral-1000").first();
            const name = (await nameLocator.innerText().catch(() => "")).trim();
            const slotText = (await row.getByRole("cell").nth(slotColumn).innerText()).trim();
            const load = slotText.match(/^(\d+)\s*\/\s*(\d+)$/);
            if (!name || !load || Number(load[1]) >= Number(load[2])) continue;
            if (await row.locator('[title="Available"]').count() === 0) continue;

            const checkbox = row.getByRole("checkbox");
            if (await checkbox.count() === 1 && await checkbox.isEnabled()) {
                this.assignmentAgent = name;
                await checkbox.check();
                break;
            }
            const radio = row.getByRole("radio");
            if (await radio.count() === 1 && await radio.isEnabled()) {
                this.assignmentAgent = name;
                await radio.check();
                break;
            }
        }
        if (!this.assignmentAgent) throw new CasesPrerequisiteError("No agent with an available assignment slot appears in the Assign Case list.");

        await dialog.getByRole("button", { name: "Next", exact: true }).click();
        const confirmation = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Assign Confirmation/ }) });
        await expect(confirmation).toContainText(this.caseNumber);
        const agent = confirmation.getByRole("term").filter({ has: this.page.getByText("Agent", { exact: true }) });
        await expect(agent.locator("../..").getByRole("definition")).toHaveText(this.assignmentAgent);
        const confirm = confirmation.getByRole("button", { name: "Confirm & Assign", exact: true });
        const failedResponses: string[] = [];
        const responseListener = (response: import("@playwright/test").Response): void => {
            const url = new URL(response.url());
            if (response.status() >= 400 && response.request().method() !== "GET" && /\/api\/v\d+(?:\.\d+)?\/casemgmt\//i.test(url.pathname)) {
                failedResponses.push(`${response.request().method()} ${url.pathname} returned HTTP ${response.status()}`);
            }
        };
        this.page.on("response", responseListener);
        try {
            await confirm.click();
            const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Success", exact: true }) });
            await expect(success.getByText(`Case ${this.caseNumber} has been assigned to ${this.assignmentAgent}`, { exact: true })).toBeVisible({ timeout: 30_000 });
            await success.getByRole("button", { name: "Close", exact: true }).click();
        } catch (error) {
            if (failedResponses.length) throw new Error(`Case assignment failed: ${failedResponses.join("; ")}`, { cause: error });
            throw error;
        } finally {
            this.page.off("response", responseListener);
        }
    }

    async expectOwnedAssignmentAfterReload(): Promise<void> {
        if (!this.assignmentAgent || !this.caseNumber) throw new Error("No submitted agent assignment was recorded.");
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.cases.assertOwnedCase();
        await expect(this.field("Case Number")).toHaveText(this.caseNumber);
        await expect(this.field("Agent")).toHaveText(this.assignmentAgent, { timeout: 30_000 });
    }

    async prepareOpenUnassigned(): Promise<void> {
        await this.cases.navigateTo();
        await this.cases.selectPipeline("Open");
        this.caseNumber = await this.cases.openFirstVisibleReadOnlyCase({ agentUnassigned: true });
        if ((await this.field("Agent").innerText()).trim() !== "—") throw new CasesPrerequisiteError("The sampled Open case is not unassigned.");
    }
    async prepareInProgressUnassigned(): Promise<void> {
        await this.cases.navigateTo();
        await this.cases.selectPipeline("In Progress");
        this.caseNumber = await this.cases.openFirstVisibleReadOnlyCase({ agentUnassigned: true });
        if ((await this.field("Agent").innerText()).trim() !== "—") throw new CasesPrerequisiteError("The sampled In Progress case is not unassigned.");
    }
    async prepareTransfer(needsAgent: boolean): Promise<void> {
        await this.cases.navigateTo();
        await this.cases.selectPipeline(needsAgent ? "In Progress" : "Assigned to Me");
        if (!needsAgent) await this.cases.filterStatus("In Progress");
        this.caseNumber = await this.cases.openFirstVisibleReadOnlyCase();
        await this.cases.expectStatus("In Progress");
        await this.cases.openMoreActions();
        const transfer = this.page.getByRole("menuitem", { name: "Transfer Case", exact: true });
        if (!(await transfer.isVisible().catch(() => false))) throw new CasesPrerequisiteError("The sampled case does not offer Transfer Case.");
        if (needsAgent) {
            await transfer.click();
            const available = this.transferDialog().getByRole("checkbox").and(this.page.locator(":not([disabled])"));
            if (await available.count() === 0) throw new CasesPrerequisiteError("No selectable agent is available for the transfer preview.");
        }
    }
    async openTransfer(): Promise<void> { await this.page.getByRole("menuitem", { name: "Transfer Case", exact: true }).click(); }
    async expectTransferNextDisabled(): Promise<void> { await expect(this.transferDialog().getByRole("button", { name: "Next", exact: true })).toBeDisabled(); }
    async cancelTransfer(): Promise<void> { await this.transferDialog().getByRole("button", { name: "Cancel", exact: true }).click(); }
    async expectMenuAction(name: "Assign Case" | "Transfer Case", visible: boolean): Promise<void> {
        const action = this.page.getByRole("menuitem", { name, exact: true });
        if (visible) await expect(action).toBeVisible();
        else await expect(action).toHaveCount(0);
    }
    async prepareSolved(): Promise<void> {
        await this.cases.navigateTo();
        await this.cases.selectPipeline("Solved");
        this.caseNumber = await this.cases.openFirstVisibleReadOnlyCase();
        const status = (await this.field("Status").innerText()).trim();
        if (status !== "Solved") {
            throw new CasesPrerequisiteError(`The case detail status is ${status || "unavailable"}; the Solved list is stale.`);
        }
        await this.cases.openMoreActions();
        if (!(await this.page.getByRole("menuitem", { name: "Close Case", exact: true }).isVisible().catch(() => false))) {
            throw new CasesPrerequisiteError("The sampled Solved case does not offer Close Case.");
        }
    }
    async openClose(): Promise<void> { await this.page.getByRole("menuitem", { name: "Close Case", exact: true }).click(); }
    async expectCloseWarning(): Promise<void> { await expect(this.closeDialog()).toContainText("This action cannot be undone."); }
    async cancelClose(): Promise<void> { await this.closeDialog().getByRole("button", { name: "Cancel", exact: true }).click(); }
    async expectSameCaseStatus(status: string): Promise<void> {
        if (!this.caseNumber) throw new Error("No case identity was captured.");
        await expect(this.field("Case Number")).toContainText(this.caseNumber);
        await expect(this.page.getByRole("button").filter({ has: this.page.getByText(status, { exact: true }) }).first()).toBeVisible();
    }
    async expectNewAssigned(): Promise<void> { await expect(this.page.getByRole("button").filter({ has: this.page.getByText("Assigned", { exact: true }) }).first()).toBeVisible(); }
    async searchCreatedAssigned(): Promise<void> {
        this.caseNumber = (await this.field("Case Number").innerText()).trim();
        if (!this.caseNumber) throw new Error("The newly created case has no visible identity.");
        await this.cases.navigateTo();
        await this.cases.selectPipeline("Assigned to Me");
        await this.cases.searchFor(this.caseNumber);
    }
    async expectCreatedInPipeline(): Promise<void> {
        if (!this.caseNumber) throw new Error("The newly created case identity was not retained.");
        await expect(this.page.getByRole("row").filter({ has: this.page.getByText(this.caseNumber, { exact: true }) })).toHaveCount(1);
    }

    async prepareOwnedTransfer(): Promise<void> {
        await this.cases.openOwnedCase("Assigned", true);
        this.cases.assertNonProduction();
        await this.cases.expectAssignedToMe();
        this.caseNumber = (await this.field("Case Number").innerText()).trim();
        this.previousAgent = (await this.field("Agent").innerText()).trim();
        if (!this.caseNumber || !this.previousAgent) throw new CasesPrerequisiteError("The identified case or its assigned agent is unavailable.");
        await this.cases.openMoreActions();
        const action = this.page.getByRole("menuitem", { name: "Transfer Case", exact: true });
        if (!(await action.isVisible().catch(() => false))) throw new CasesPrerequisiteError("The identified owned case does not permit transfer.");
        await action.click();
        this.targetAgent = await this.selectFirstTransferAgent(this.previousAgent);
        await expect(this.transferDialog().getByRole("button", { name: "Next", exact: true })).toBeEnabled();
    }

    private async selectFirstTransferAgent(excludedName: string): Promise<string> {
        const targetEmail = process.env.E2E_CASE_TRANSFER_AGENT_EMAIL?.trim().toLowerCase();
        if (!targetEmail) throw new Error("Set E2E_CASE_TRANSFER_AGENT_EMAIL to the controlled transfer agent's email.");
        const rows = this.transferDialog().getByRole("row");
        try {
            await expect(rows.nth(1)).toBeVisible({ timeout: 30_000 });
        } catch {
            throw new CasesPrerequisiteError("No eligible agent is available in the transfer list.");
        }
        // Row zero contains the table headers and its select-all checkbox, not an agent.
        for (let index = 1; index < await rows.count(); index++) {
            const row = rows.nth(index);
            const checkbox = row.getByRole("checkbox");
            if (await checkbox.count() !== 1 || !(await checkbox.isEnabled())) continue;
            const rowText = (await row.innerText()).toLowerCase();
            if (!rowText.split(/\s+/).includes(targetEmail)) continue;
            const userCell = row.getByTestId("user-cell");
            const displayName = userCell.getByTestId("user-cell-displayname");
            const nameLocator = await displayName.count() > 0 ? displayName : userCell;
            const agentName = (await nameLocator.innerText()).trim();
            if (!agentName) throw new CasesPrerequisiteError("The first eligible agent in the transfer list has no visible name.");
            if (agentName === excludedName) throw new Error("The configured transfer agent is the case's current assignee.");
            await checkbox.check();
            return agentName;
        }
        throw new CasesPrerequisiteError("The configured transfer agent is not available in the case's transfer list.");
    }

    private async selectTransferAgent(name: string): Promise<void> {
        const search = this.transferDialog().getByRole("textbox", { name: "Search..." });
        await search.fill(name);
        const row = this.transferDialog().getByRole("row").filter({ has: this.page.getByText(name, { exact: true }) });
        await expect(row).toHaveCount(1, { timeout: 30_000 });
        await expect(row.getByRole("checkbox")).toBeEnabled();
        await row.getByRole("checkbox").check();
    }

    private async confirmTransferTo(name: string): Promise<void> {
        await this.cases.assertOwnedCase();
        await this.cases.openMoreActions();
        await this.page.getByRole("menuitem", { name: "Transfer Case", exact: true }).click();
        await this.selectTransferAgent(name);
        await this.transferDialog().getByRole("button", { name: "Next", exact: true }).click();
        await expect(this.confirmation()).toContainText(this.caseNumber);
        const term = this.confirmation().getByRole("term").filter({ has: this.page.getByText("Reassigned to", { exact: true }) });
        await expect(term.locator("../..").getByRole("definition")).toContainText(name);
        await this.confirmation().getByRole("button", { name: "Confirm & Assign", exact: true }).click();
    }

    private async confirmPreparedTransfer(): Promise<void> {
        const dialog = this.transferDialog();
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Next", exact: true })).toBeEnabled();
        await dialog.getByRole("button", { name: "Next", exact: true }).click();
        const confirm = this.page.getByRole("button", { name: "Confirm & Assign", exact: true });
        await expect(confirm).toBeVisible({ timeout: 30_000 });
        this.transferMayNeedCleanup = true;
        await confirm.click();
    }

    async transferOwnedCase(): Promise<void> {
        if (!this.targetAgent || !this.previousAgent) throw new Error("No controlled transfer was prepared.");
        this.cases.assertNonProduction();
        await this.confirmPreparedTransfer();
    }

    async expectOwnedTransferSuccess(): Promise<void> {
        const success = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: "Success", exact: true }) });
        await expect(success).toBeVisible({ timeout: 30_000 });
    }

    private watcherRegion(): Locator { return this.page.getByText("Watchers", { exact: true }).locator("../../.."); }

    private async openWatchers(): Promise<void> {
        if (!(await this.watcherRegion().isVisible().catch(() => false))) {
            await this.page.locator("button").filter({ has: this.page.locator("i.i-address-book") }).click();
        }
        await expect(this.page.getByRole("button", { name: "Add Watcher", exact: true })).toBeVisible();
    }

    async cleanupOwnedTransfer(): Promise<void> {
        if (!this.transferMayNeedCleanup || !this.previousAgent || !this.targetAgent) return;
        this.cases.assertNonProduction();
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await this.cases.assertOwnedCase();
        const agent = (await this.field("Agent").innerText()).trim();
        if (agent !== this.previousAgent) {
            if (agent !== this.targetAgent) throw new Error("The transferred case has an unexpected agent; restoration stopped.");
            await this.confirmTransferTo(this.previousAgent);
            await this.page.reload({ waitUntil: "domcontentloaded" });
            await this.cases.assertOwnedCase();
            await expect(this.field("Agent")).toHaveText(this.previousAgent, { timeout: 30_000 });
        }
        this.transferMayNeedCleanup = false;
    }
}
