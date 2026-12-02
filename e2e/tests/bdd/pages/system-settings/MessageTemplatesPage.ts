import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { DataTableComponent } from "../../components/DataTableComponent";
import { e2eValue } from "../../utils/e2e-test-data";

const MESSAGE_TEMPLATES_PATH = "/system-settings/message-templates";
const TEMPLATE_BODY = "Please review the generated report before sharing it with the customer.";

type TemplateContent = { subject: string; body: string };

/** System Settings → Message Templates. Mutations are scoped to unique E2E names. */
export class MessageTemplatesPage {
    readonly table: DataTableComponent;
    selectedTemplateName: string | null = null;
    private lastSearchValue = "";
    private lastFilterValue = "";
    private readonly ownedTemplateNames = new Set<string>();
    private originalTemplateName: string | null = null;
    private originalContent: TemplateContent | null = null;
    private createdSubject = "";
    private createdBody = TEMPLATE_BODY;
    private selectedPageRange = "";
    private defaultTemplateNameBeforeChange: string | null = null;
    private templateNameSortClicks = 0;

    constructor(private readonly page: Page) {
        this.table = new DataTableComponent(page);
    }

    private get searchInput(): Locator {
        return this.page.getByTestId("filter-search-input");
    }

    private get createWizard(): Locator {
        return this.page.getByRole("heading", { name: "Create New Message Template", exact: true });
    }

    private get subjectInput(): Locator {
        return this.page.getByRole("textbox", { name: "Subject input field" });
    }

    private get bodyEditor(): Locator {
        return this.page.locator(".ql-editor[contenteditable='true']").first();
    }

    private get pageRange(): Locator {
        return this.page.getByText(/\d[\d,]*\s*[–-]\s*\d[\d,]*\s+of\s+[\d,]+/).first();
    }

    private rowForTemplate(name: string): Locator {
        return this.table.rows.filter({ has: this.page.getByText(name, { exact: true }) }).first();
    }

    private detailsPanel(): Locator {
        const name = this.selectedTemplateName;
        if (!name) throw new Error("No selected template is available to locate its details panel.");
        return this.page.getByRole("tabpanel", { name: "Details", exact: true });
    }

    private previewPanel(): Locator {
        return this.page.getByRole("tabpanel", { name: "Preview", exact: true });
    }

    private deleteDialog(): Locator {
        return this.page.getByRole("dialog", { name: "Delete Template" });
    }

    private setDefaultDialog(): Locator {
        return this.page.getByRole("dialog").filter({
            has: this.page.getByRole("heading", { name: "Set to Default", exact: true }),
        });
    }

    private async requireSelectedName(): Promise<string> {
        if (!this.selectedTemplateName) throw new Error("No exact Message Template was selected in this scenario.");
        return this.selectedTemplateName;
    }

    async navigateTo(): Promise<void> {
        await this.page.goto(MESSAGE_TEMPLATES_PATH, { waitUntil: "commit", timeout: 60_000 });
        await expect(this.page).not.toHaveURL(/\/login/);
        await expect(this.searchInput).toBeVisible({ timeout: 30_000 });
        await this.table.expectVisible();
    }

    async expectColumnsVisible(): Promise<void> {
        await this.ensureCreatedAtColumnVisible();
        for (const column of ["Template Name", "Communication Type", "Template Type", "Domain Type", "Default", "Created At", "Status"]) {
            await expect(this.table.headers.filter({ hasText: column }).first()).toBeVisible();
        }
    }

    async findFirstE2EOwnedTemplate(): Promise<string | null> {
        await this.resetListCriteriaIfNeeded();
        await this.searchFor("E2E");
        const count = await this.table.rows.count();
        for (let index = 0; index < count; index++) {
            const name = (await this.table.rows.nth(index).locator("td").first().innerText()).trim();
            if (name.startsWith("E2E ")) {
                this.selectedTemplateName = name;
                return name;
            }
        }
        return null;
    }

    async ensureOwnedTemplateAvailable(label = "message template"): Promise<string> {
        const name = await this.uniqueTemplateName(label);
        this.ownedTemplateNames.add(name);
        this.selectedTemplateName = name;
        await this.openCreateWizard();
        await this.fillConfiguration(name);
        await this.nextToContent();
        const content = this.newContent();
        await this.fillContent(content);
        await this.completeWizard();
        await this.expectTemplateCreated();
        this.selectedTemplateName = name;
        return name;
    }

    async ensureOwnedNonDefaultTemplateAvailable(label = "message template"): Promise<string> {
        const name = await this.ensureOwnedTemplateAvailable(label);
        const row = this.rowForTemplate(name);
        await expect(row).toBeVisible({ timeout: 20_000 });
        await expect(row.locator("td").nth(4)).toHaveText(/^(false|no)$/i);
        return name;
    }

    async searchFor(name: string): Promise<void> {
        this.lastSearchValue = name;
        await this.searchInput.fill(name);
        await this.searchInput.press("Enter");
        await this.waitForSearchResult(name);
    }

    async searchForUniqueNoMatch(): Promise<void> {
        await this.searchFor(e2eValue("message template unmatched"));
    }

    async searchForFirstVisibleTemplate(): Promise<void> {
        await this.resetListCriteriaIfNeeded();
        await this.table.expectHasRows();
        const name = (await this.table.rows.first().locator("td").first().innerText()).trim();
        if (!name) throw new Error("The first template row has no visible Template Name.");
        await this.searchFor(name);
    }

    async expectExactTemplateInResults(): Promise<void> {
        await expect(this.rowForTemplate(await this.requireSelectedName())).toBeVisible({ timeout: 20_000 });
    }

    async expectAllResultsMatchSearch(): Promise<void> {
        await expect.poll(async () => {
            const names = await this.visibleTemplateNames();
            return names.length > 0 && names.every((name) => name.toLowerCase().includes(this.lastSearchValue.toLowerCase()));
        }, { timeout: 20_000 }).toBe(true);
    }

    async expectNoDataAvailable(): Promise<void> {
        await expect(this.page.getByRole("heading", { name: "No Data Available", exact: true })).toBeVisible({ timeout: 20_000 });
        await expect(this.page.getByText("There are no items to display at this time.", { exact: true })).toBeVisible();
    }

    async resetSearch(): Promise<void> {
        await this.page.getByTestId("btn-clear-filters").click();
        await expect(this.searchInput).toBeEmpty();
        await expect.poll(() => this.table.rows.count(), { timeout: 20_000 }).toBeGreaterThan(0);
        this.lastSearchValue = "";
    }

    async expectSearchClearedAndListRestored(): Promise<void> {
        await expect(this.searchInput).toBeEmpty();
        await expect(this.table.rows.first()).toBeVisible({ timeout: 20_000 });
    }

    async expectSearchCleared(): Promise<void> { await expect(this.searchInput).toBeEmpty(); }

    async applyTemplateNameFilter(): Promise<void> {
        const name = await this.requireSelectedName();
        this.lastFilterValue = name.split(/\s+/).slice(0, 2).join(" ");
        await this.page.getByTestId("btn-add-filter").click();
        await this.page.getByTestId("filter-option-name").click();
        const filter = this.page.locator('[data-testid="dropdown-advanced-filter"][data-state="open"]');
        await expect(filter).toBeVisible({ timeout: 10_000 });
        await expect(filter.getByText("Contains All", { exact: true })).toBeVisible();
        await filter.getByTestId("input-filter-value").fill(this.lastFilterValue);
        await filter.getByTestId("btn-builder-add-filter").or(filter.getByRole("button", { name: "Add Filter", exact: true })).click();
        await expect.poll(async () => {
            const names = await this.visibleTemplateNames();
            return names.length > 0 && names.every((templateName) => templateName.toLowerCase().includes(this.lastFilterValue.toLowerCase()));
        }, { timeout: 20_000 }).toBe(true);
    }

    async expectSelectedTemplatePassesFilter(): Promise<void> {
        await expect(this.rowForTemplate(await this.requireSelectedName())).toBeVisible({ timeout: 20_000 });
    }

    async expectEveryTemplateNameMatchesFilter(): Promise<void> {
        const names = await this.visibleTemplateNames();
        expect(names.length).toBeGreaterThan(0);
        for (const name of names) expect(name.toLowerCase()).toContain(this.lastFilterValue.toLowerCase());
    }

    async addTemplateNameSort(): Promise<void> {
        await this.page.getByTestId("btn-add-sort").click();
        await this.page.getByTestId("sort-option-name").click();
    }

    async expectTwoSortsApplied(): Promise<void> { await expect(this.page.getByRole("button", { name: /2 Sorts Applied/i })).toBeVisible({ timeout: 10_000 }); }
    async resetSortCriteria(): Promise<void> { await this.page.getByTestId("btn-clear-filters").click(); }
    async expectCreatedAtIsTheSortCriterion(): Promise<void> { await expect(this.page.getByRole("button", { name: /Sort by: Created At/i })).toBeVisible({ timeout: 10_000 }); }

    async prepareTwoOwnedTemplates(): Promise<[string, string]> {
        const first = await this.ensureOwnedTemplateAvailable("message template sorting first");
        const second = await this.ensureOwnedTemplateAvailable("message template sorting second");
        if (first === second) throw new Error("Unique E2E template names unexpectedly collided.");
        await this.searchFor("E2E message template sorting");
        await expect(this.rowForTemplate(first)).toBeVisible();
        await expect(this.rowForTemplate(second)).toBeVisible();
        return [first, second];
    }

    async sortTemplateNames(direction: "ascending" | "descending"): Promise<void> {
        const header = this.table.headers.filter({ has: this.page.getByRole("button", { name: "Template Name", exact: true }) }).first();
        await header.getByRole("button", { name: "Template Name", exact: true }).click();
        this.templateNameSortClicks += 1;
        if ((direction === "ascending" && this.templateNameSortClicks > 1) || (direction === "descending" && this.templateNameSortClicks < 2)) {
            await header.getByRole("button", { name: "Template Name", exact: true }).click();
            this.templateNameSortClicks += 1;
        }
        await expect.poll(() => this.visibleE2EOwnedNames(), { timeout: 10_000 }).not.toEqual([]);
    }

    async expectOwnedTemplatesInNameOrder(direction: "ascending" | "descending"): Promise<void> {
        const names = [...this.ownedTemplateNames];
        if (names.length < 2) throw new Error("Two scenario-owned templates are required for name sorting.");
        await expect.poll(async () => {
            const visibleNames = await this.visibleE2EOwnedNames();
            const filtered = visibleNames.filter((name) => names.includes(name));
            const expected = [...names].sort((a, b) => a.localeCompare(b));
            if (direction === "descending") expected.reverse();
            return filtered.length === expected.length && filtered.every((name, index) => name === expected[index]);
        }, { timeout: 20_000 }).toBe(true);
    }

    async prepareFirstListPage(): Promise<boolean> {
        await this.resetListCriteriaIfNeeded();
        const size = await this.page.getByRole("button", { name: /rows per page|page size/i }).first().textContent().catch(() => "");
        if (!/20/.test(size ?? "")) await this.setPageSize(20);
        await this.table.expectHasRows();
        const range = (await this.pageRange.textContent())?.trim() ?? "";
        const parsed = this.parseRange(range);
        if (!parsed) throw new Error("Message Templates pagination range is unavailable.");
        this.selectedPageRange = range;
        return parsed.end < parsed.total;
    }

    async requireMoreThanTwentyTemplates(): Promise<void> {
        const hasMore = await this.prepareFirstListPage();
        if (!hasMore) throw new Error("This scenario requires more than 20 templates to verify list pagination.");
    }

    async selectPageSize(size: number): Promise<void> { await this.setPageSize(size); }

    async expectNextListPage(): Promise<void> {
        const next = this.page.getByRole("button", { name: "Next Page" }).or(this.page.getByRole("button", { name: "Next", exact: true }));
        await expect(next).toBeEnabled({ timeout: 10_000 });
        await next.click();
        await expect.poll(async () => (await this.pageRange.textContent())?.trim() ?? "", { timeout: 20_000 }).not.toBe(this.selectedPageRange);
    }

    async expectPreviousListPage(): Promise<void> {
        const previous = this.page.getByRole("button", { name: "Previous Page" }).or(this.page.getByRole("button", { name: "Prev", exact: true }));
        await expect(previous).toBeEnabled();
        await previous.click();
        const expectedFirst = this.parseRange(this.selectedPageRange)?.start;
        await expect.poll(async () => this.parseRange((await this.pageRange.textContent())?.trim() ?? "")?.start ?? 0, { timeout: 20_000 }).toBeLessThan(expectedFirst ?? 2);
    }

    async expectListPageChanged(): Promise<void> {
        const current = (await this.pageRange.textContent())?.trim() ?? "";
        expect(current).not.toBe(this.selectedPageRange);
        this.selectedPageRange = current;
    }
    async expectFirstListPage(): Promise<void> { await expect(this.pageRange).toContainText(/^1\s*[–-]/, { timeout: 20_000 }); }
    async expectMoreThanTwentyTemplates(): Promise<boolean> {
        await this.table.expectHasRows();
        const range = this.parseRange((await this.pageRange.textContent())?.trim() ?? "");
        return !!range && range.total > 20;
    }

    async openDetailsForSelectedTemplate(): Promise<void> {
        const row = this.rowForTemplate(await this.requireSelectedName());
        await expect(row).toBeVisible({ timeout: 20_000 });
        await row.locator("td").first().click();
        await expect(this.detailsPanel()).toBeVisible({ timeout: 15_000 });
    }

    async expectDetailsMetadata(): Promise<void> {
        const name = await this.requireSelectedName();
        const panel = this.detailsPanel();
        await expect(panel).toContainText(name);
        await expect(panel).toContainText(/Communication Type/i);
        await expect(panel).toContainText(/Template Type/i);
        await expect(panel).toContainText(/Domain/i);
    }

    async expectDetailsContent(): Promise<void> {
        const panel = this.detailsPanel();
        await expect(panel).toContainText(this.createdSubject || this.originalContent?.subject || /Subject/i);
        await expect(panel).toContainText(this.createdBody || this.originalContent?.body || /Body/i);
    }

    async openPreviewForSelectedTemplate(): Promise<void> {
        await this.openDetailsForSelectedTemplate();
        const previewTab = this.page.getByRole("tab", { name: "Preview", exact: true });
        await previewTab.click();
        await expect(previewTab).toHaveAttribute("aria-selected", "true");
        await expect(this.previewPanel()).toBeVisible();
    }

    async expectPreviewContent(): Promise<void> {
        const panel = this.previewPanel();
        const subject = this.createdSubject || this.originalContent?.subject;
        const body = this.createdBody || this.originalContent?.body;
        if (!subject || !body) throw new Error("Expected subject and body were not recorded for this preview scenario.");
        await expect(panel).toContainText(subject);
        await expect(panel).toContainText(body);
    }

    async openSavedViews(): Promise<void> { await this.page.getByTestId("btn-load-saved-views").click(); }
    async expectNoSavedViewsMessage(): Promise<void> { await expect(this.page.getByRole("dialog").getByText("No available saved views found.", { exact: true })).toBeVisible({ timeout: 10_000 }); }

    async verifyNoSavedViewsAvailable(): Promise<boolean> {
        await this.openSavedViews();
        const empty = await this.page.getByRole("dialog").getByText("No available saved views found.", { exact: true }).isVisible().catch(() => false);
        await this.page.keyboard.press("Escape");
        return empty;
    }

    async openTableSettings(): Promise<void> { await this.page.getByTestId("table-settings-trigger").click(); }
    async expectSupportedPageSizes(): Promise<void> {
        const settings = this.tableSettingsDialog();
        for (const size of ["20", "50", "100", "200"]) {
            await expect(settings.getByRole("radio", { name: `${size} items`, exact: true })).toBeVisible();
        }
    }
    async expectPageSizeSelected(size: number): Promise<void> {
        if (!(await this.tableSettingsDialog().isVisible().catch(() => false))) await this.openTableSettings();
        await expect(this.tableSettingsDialog().getByRole("radio", { name: `${size} items`, exact: true })).toBeChecked();
    }
    async ensureCreatedAtColumnVisible(): Promise<void> {
        const createdAtHeader = this.table.headers.filter({ hasText: "Created At" }).first();
        if (!(await createdAtHeader.isVisible().catch(() => false))) await this.moveColumn("Created At", "Visible columns");
        await expect(createdAtHeader).toBeVisible();
    }
    async hideCreatedAtColumn(): Promise<void> { await this.moveColumn("Created At", "Hidden columns"); }
    async restoreCreatedAtColumn(): Promise<void> { await this.moveColumn("Created At", "Visible columns"); }
    async expectCreatedAtColumnVisible(): Promise<void> { await expect(this.table.headers.filter({ hasText: "Created At" })).toHaveCount(1); }
    async expectCreatedAtColumnHidden(): Promise<void> { await expect(this.table.headers.filter({ hasText: "Created At" })).toHaveCount(0); }

    async createTemplate(): Promise<void> {
        const name = await this.uniqueTemplateName("message template creation");
        await this.openCreateWizard();
        this.ownedTemplateNames.add(name);
        this.selectedTemplateName = name;
        await this.fillConfiguration(name);
        await this.nextToContent();
        const content = this.newContent();
        await this.fillContent(content);
        await this.completeWizard();
        await this.expectTemplateCreated();
    }

    async beginCreateTemplate(label = "message template cancelled creation"): Promise<void> {
        const name = await this.uniqueTemplateName(label);
        await this.openCreateWizard();
        this.ownedTemplateNames.add(name);
        this.selectedTemplateName = name;
        await this.fillConfiguration(name);
        await this.nextToContent();
    }

    async enterUniqueTemplateContent(): Promise<void> {
        const content = this.newContent();
        await this.fillContent(content);
    }

    async completeTemplateWizard(): Promise<void> {
        await this.completeWizard();
        await this.expectTemplateCreated();
    }

    async cancelCreateWizard(): Promise<void> {
        await this.page.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(this.createWizard).toBeHidden({ timeout: 15_000 });
    }

    async expectWizardClosed(): Promise<void> { await expect(this.createWizard).toBeHidden({ timeout: 15_000 }); }
    async expectTemplateNameAbsent(): Promise<void> { await expect(this.rowForTemplate(await this.requireSelectedName())).toHaveCount(0, { timeout: 15_000 }); }
    async expectTemplateCreated(): Promise<void> {
        if (this.page.url().endsWith("/create")) await this.navigateTo();
        const name = await this.requireSelectedName();
        const row = this.rowForTemplate(name);
        await expect(row).toBeVisible({ timeout: 30_000 });
        if (!(await this.detailsPanel().isVisible().catch(() => false))) {
            await row.getByText(name, { exact: true }).click();
            await expect(this.detailsPanel()).toBeVisible({ timeout: 15_000 });
        }
        await expect(this.detailsPanel()).toContainText(this.createdSubject);
        await expect(this.detailsPanel()).toContainText(this.createdBody);
        await this.page.keyboard.press("Escape");
    }

    async ensureOwnedTemplateForMutation(label: string): Promise<string> {
        const name = await this.ensureOwnedTemplateAvailable(label);
        this.originalTemplateName = name;
        this.originalContent = { subject: this.createdSubject, body: this.createdBody };
        return name;
    }

    async setUpOwnedTemplateForMutation(label: string): Promise<void> {
        await this.ensureOwnedTemplateForMutation(label);
    }

    async setUpOwnedNonDefaultTemplateForMutation(label = "message template"): Promise<void> {
        await this.ensureOwnedNonDefaultTemplateAvailable(label);
    }

    async prepareDefaultScenario(): Promise<boolean> {
        const name = await this.ensureOwnedNonDefaultTemplateAvailable("message template default target");
        const target = this.rowForTemplate(name);
        const targetValues = await Promise.all([1, 2, 3].map(async (column) => (await target.locator("td").nth(column).innerText()).trim()));
        const priorDefaults = await this.readDefaultE2EOwnedTemplateNames(targetValues);
        if (priorDefaults.length !== 1) return false;
        this.defaultTemplateNameBeforeChange = priorDefaults[0];
        return true;
    }

    async renameSelectedTemplate(): Promise<void> {
        const oldName = await this.requireSelectedName();
        this.originalTemplateName = oldName;
        const nextName = await this.uniqueTemplateName("message template renamed");
        this.ownedTemplateNames.add(nextName);
        const row = this.rowForTemplate(oldName);
        await (await this.openRowMenu(row, "Rename Template")).click();
        const dialog = this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Rename Message Template/ }) });
        await dialog.getByRole("textbox").fill(nextName);
        await dialog.getByRole("button", { name: "Save", exact: true }).click();
        await expect(this.rowForTemplate(nextName)).toBeVisible({ timeout: 20_000 });
        this.selectedTemplateName = nextName;
    }

    async openRenameDialogForSelectedTemplate(): Promise<void> {
        const row = this.rowForTemplate(await this.requireSelectedName());
        await (await this.openRowMenu(row, "Rename Template")).click();
        const dialog = this.renameDialog();
        await expect(dialog).toBeVisible();
        this.originalTemplateName = await dialog.getByRole("textbox").inputValue();
        await dialog.getByRole("textbox").fill(e2eValue("message template rename cancelled"));
    }

    async cancelRename(): Promise<void> { await this.renameDialog().getByRole("button", { name: "Cancel", exact: true }).click(); }
    async expectRenameCancelled(): Promise<void> {
        const original = this.originalTemplateName;
        if (!original) throw new Error("No original template name was recorded.");
        await expect(this.renameDialog()).toBeHidden();
        await expect(this.rowForTemplate(original)).toBeVisible();
    }

    async expectRenamedTemplate(): Promise<void> {
        const name = await this.requireSelectedName();
        await expect(this.rowForTemplate(name)).toBeVisible({ timeout: 20_000 });
        if (this.originalTemplateName) await expect(this.rowForTemplate(this.originalTemplateName)).toHaveCount(0);
    }

    async openContentEditorForSelectedTemplate(): Promise<void> {
        const name = await this.requireSelectedName();
        this.originalContent = { subject: this.createdSubject, body: this.createdBody };
        const row = this.rowForTemplate(name);
        await this.page.keyboard.press("Escape");
        await (await this.openRowMenu(row, "Edit Content")).click();
        await expect(this.subjectInput).toBeVisible({ timeout: 15_000 });
    }

    async updateSelectedContent(): Promise<void> {
        const content = this.newContent("edited");
        await this.subjectInput.fill(content.subject);
        await this.bodyEditor.fill(content.body);
        this.createdSubject = content.subject;
        this.createdBody = content.body;
    }

    async editSelectedContentWithoutSaving(): Promise<void> {
        const content = this.newContent("cancelled edit");
        await this.subjectInput.fill(content.subject);
        await this.bodyEditor.fill(content.body);
    }

    async saveContentChanges(): Promise<void> {
        const saveResponse = this.page.waitForResponse((response) =>
            response.request().method() === "PUT"
            && /\/api\/v1\.0\/organization\/tenant\/system\/message-templates\/[^/]+$/.test(response.url()),
        );
        await this.page.getByRole("button", { name: "Save Changes", exact: true }).click();
        const response = await saveResponse;
        if (!response.ok()) throw new Error(`Saving Message Template content failed with status ${response.status()}.`);
        await expect(this.subjectInput).toBeHidden({ timeout: 15_000 });
    }

    async cancelContentChanges(): Promise<void> { await this.page.getByRole("button", { name: "Cancel", exact: true }).click(); }
    async expectContentChangesSaved(): Promise<void> {
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await expect(this.searchInput).toBeVisible({ timeout: 30_000 });
        await this.searchFor(await this.requireSelectedName());
        await this.expectContentOnDetails(this.createdSubject, this.createdBody);
    }
    async expectOriginalContentRetained(): Promise<void> {
        if (!this.originalContent) throw new Error("No original template content was recorded.");
        await this.expectContentOnDetails(this.originalContent.subject, this.originalContent.body);
    }

    async setSelectedTemplateAsDefault(): Promise<void> {
        const name = await this.requireSelectedName();
        await this.resetListCriteriaIfNeeded();
        if (!this.defaultTemplateNameBeforeChange) throw new Error("No E2E-owned current default was recorded for safe restoration.");
        await this.setRowAsDefault(this.rowForTemplate(name));
        await this.searchFor(this.defaultTemplateNameBeforeChange);
        await expect(this.rowForTemplate(this.defaultTemplateNameBeforeChange).locator("td").nth(4)).toHaveText(/^(false|no)$/i, { timeout: 20_000 });
        await this.resetListCriteriaIfNeeded();
    }

    private async setRowAsDefault(row: Locator): Promise<void> {
        await expect(row).toBeVisible({ timeout: 20_000 });
        await expect(row.locator("td").nth(4)).toHaveText(/^(false|no)$/i, { timeout: 10_000 });
        await (await this.openRowMenu(row, /Set as Default/i)).click();

        const dialog = this.setDefaultDialog();
        await expect(dialog).toBeVisible({ timeout: 10_000 });
        await expect(dialog).toContainText("This will override the current default template.");
        await dialog.getByRole("button", { name: "Set to Default", exact: true }).click();
        await expect(dialog).toBeHidden({ timeout: 20_000 });
        await expect(row.locator("td").nth(4)).toHaveText(/^(true|yes)$/i, { timeout: 20_000 });
    }

    async expectSelectedTemplateDefault(): Promise<void> {
        await expect(this.rowForTemplate(await this.requireSelectedName()).locator("td").nth(4)).toHaveText(/^(true|yes)$/i, { timeout: 20_000 });
    }

    async openDeleteConfirmationForSelectedTemplate(): Promise<void> {
        const name = await this.requireSelectedName();
        const row = this.rowForTemplate(name);
        await expect(row).toBeVisible({ timeout: 20_000 });
        await expect(row.locator("td").nth(4)).toHaveText(/^(false|no)$/i, { timeout: 10_000 });
        await (await this.openRowMenu(row, "Delete Template")).click();
        await expect(this.deleteDialog()).toBeVisible({ timeout: 10_000 });
    }

    async cancelDelete(): Promise<void> { await this.deleteDialog().getByRole("button", { name: "Cancel", exact: true }).click(); }
    async expectDeleteConfirmationClosed(): Promise<void> { await expect(this.deleteDialog()).toBeHidden({ timeout: 10_000 }); }
    async expectSelectedTemplateStillVisible(): Promise<void> { await expect(this.rowForTemplate(await this.requireSelectedName())).toBeVisible(); }

    async confirmDeleteSelectedTemplate(): Promise<void> {
        const name = await this.requireSelectedName();
        await this.openDeleteConfirmationForSelectedTemplate();
        await this.deleteDialog().getByRole("button", { name: "Delete", exact: true }).click();
        await expect(this.deleteDialog()).toBeHidden({ timeout: 20_000 });
        await expect(this.rowForTemplate(name)).toHaveCount(0, { timeout: 20_000 });
        this.ownedTemplateNames.delete(name);
    }

    async confirmDeleteAction(): Promise<void> { await this.confirmDeleteSelectedTemplate(); }

    async expectDeletionCompleted(): Promise<void> {
        await expect(this.deleteDialog()).toBeHidden({ timeout: 20_000 });
        if (this.selectedTemplateName) await expect(this.rowForTemplate(this.selectedTemplateName)).toHaveCount(0, { timeout: 20_000 });
    }

    async expectSelectedTemplateAbsentAfterRefresh(): Promise<void> {
        const name = await this.requireSelectedName();
        await this.page.reload({ waitUntil: "domcontentloaded" });
        await expect(this.searchInput).toBeVisible({ timeout: 30_000 });
        await this.searchFor(name);
        await expect(this.rowForTemplate(name)).toHaveCount(0, { timeout: 20_000 });
    }

    async cleanupOwnedTemplates(): Promise<void> {
        if (this.ownedTemplateNames.size === 0 || this.page.isClosed()) return;
        await this.navigateTo();
        if (this.defaultTemplateNameBeforeChange) {
            await this.searchFor(this.defaultTemplateNameBeforeChange);
            const priorDefault = this.rowForTemplate(this.defaultTemplateNameBeforeChange);
            await expect(priorDefault).toBeVisible({ timeout: 20_000 });
            const priorDefaultCell = priorDefault.locator("td").nth(4);
            const isDefault = /^(true|yes)$/i.test((await priorDefaultCell.innerText()).trim());
            if (!isDefault) await this.setRowAsDefault(priorDefault);
            await expect(priorDefaultCell).toHaveText(/^(true|yes)$/i, { timeout: 20_000 });
            this.defaultTemplateNameBeforeChange = null;
        }
        await this.resetListCriteriaIfNeeded();
        for (const name of [...this.ownedTemplateNames]) {
            await this.searchFor(name);
            const row = this.rowForTemplate(name);
            if (!(await row.isVisible().catch(() => false))) continue;
            const isDefault = /^(true|yes)$/i.test((await row.locator("td").nth(4).innerText()).trim());
            if (isDefault) continue;
            await (await this.openRowMenu(row, "Delete Template")).click();
            await expect(this.deleteDialog()).toBeVisible();
            await this.deleteDialog().getByRole("button", { name: "Delete", exact: true }).click();
            await expect(row).toHaveCount(0, { timeout: 20_000 });
            this.ownedTemplateNames.delete(name);
        }
    }

    private async openCreateWizard(): Promise<void> {
        await this.page.getByRole("button", { name: "New Template", exact: true }).click();
        await expect(this.createWizard).toBeVisible({ timeout: 15_000 });
        await expect(this.page.getByRole("textbox", { name: "Enter template name" })).toBeVisible();
    }

    private async fillConfiguration(name: string): Promise<void> {
        await this.page.getByRole("textbox", { name: "Enter template name" }).fill(name);
        await this.selectCommunicationType("Email");
        await this.selectDomain("Report");
        await this.selectTemplateType("Report Shared");
        const setDefault = this.page.getByRole("switch");
        if (await setDefault.getAttribute("aria-checked") === "true") await setDefault.click();
        await expect(setDefault).toHaveAttribute("aria-checked", "false");
    }

    private async selectCommunicationType(value: string): Promise<void> {
        const field = this.page.getByTestId("field-control-root").filter({
            has: this.page.getByText("Communication Type", { exact: true }),
        });
        await field.getByRole("button").click();
        await this.page.getByRole("option", { name: value, exact: true }).or(this.page.getByRole("menuitem", { name: value, exact: true })).click();
    }

    private async selectDomain(value: string): Promise<void> {
        await this.page.getByTestId("dropdown-domain").click();
        await this.page.getByRole("option", { name: value, exact: true }).or(this.page.getByRole("menuitem", { name: value, exact: true })).click();
    }

    private async selectTemplateType(value: string): Promise<void> {
        await this.page.getByTestId("dropdown-templateType").click();
        await this.page.getByRole("option", { name: value, exact: true }).or(this.page.getByRole("menuitem", { name: value, exact: true })).click();
    }

    private async nextToContent(): Promise<void> {
        await this.page.getByRole("button", { name: "Next", exact: true }).click();
        await expect(this.page.getByRole("heading", { name: "Create Template Content", exact: true })).toBeVisible({ timeout: 10_000 });
        await expect(this.subjectInput).toBeVisible();
    }

    private newContent(variant = "created"): TemplateContent {
        const subject = e2eValue(`message template ${variant} subject`);
        this.createdSubject = subject;
        const body = variant === "created" ? TEMPLATE_BODY : `Please review the updated report before sharing it with the customer.`;
        this.createdBody = body;
        return { subject, body };
    }

    private async fillContent(content: TemplateContent): Promise<void> {
        await this.subjectInput.fill(content.subject);
        await this.bodyEditor.fill(content.body);
    }

    private async completeWizard(): Promise<void> {
        await this.page.getByRole("button", { name: "Next", exact: true }).click();
        await expect(this.page.getByRole("heading", { name: "Preview Template", exact: true })).toBeVisible({ timeout: 10_000 });
        await this.page.getByRole("button", { name: "Next", exact: true }).click();
        const name = await this.requireSelectedName();
        await expect(this.page.getByText(`Template ${name} has been successfully created`, { exact: true })).toBeVisible({ timeout: 30_000 });
    }

    private renameDialog(): Locator {
        return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /Rename Message Template/ }) }).first();
    }

    private tableSettingsDialog(): Locator {
        return this.page.getByTestId("table-settings-popover");
    }

    private async setPageSize(size: number): Promise<void> {
        if (!(await this.tableSettingsDialog().isVisible().catch(() => false))) await this.openTableSettings();
        const settings = this.tableSettingsDialog();
        const pageSize = settings.getByRole("radio", { name: `${size} items`, exact: true });
        await pageSize.check();
        await expect(pageSize).toBeChecked();
        if (await settings.isVisible().catch(() => false)) await this.page.keyboard.press("Escape");
    }

    private async moveColumn(name: string, targetLabel: string): Promise<void> {
        await this.openTableSettings();
        const settings = this.tableSettingsDialog();
        const columnId = name.toLowerCase().replaceAll(" ", "_");
        const source = settings.getByTestId(`table-settings-column-${columnId}`);
        const target = targetLabel === "Hidden columns"
            ? settings.getByText("Drag a column here to hide it", { exact: true }).locator("..")
            : settings.getByRole("list").first();
        await expect(source).toBeVisible();
        await source.dragTo(target);
        if (targetLabel === "Hidden columns") {
            await expect(settings.getByText("Drag a column here to hide it", { exact: true })).toHaveCount(0);
        } else {
            await expect(settings.getByTestId(`table-settings-column-${columnId}`)).toBeVisible();
        }
        await this.page.keyboard.press("Escape");
    }

    private async openRowMenu(row: Locator, itemName: string | RegExp): Promise<Locator> {
        const menuItem = this.page.getByRole("menuitem", {
            name: itemName,
            ...(typeof itemName === "string" ? { exact: true } : {}),
        });

        for (let attempt = 0; attempt < 2; attempt++) {
            await this.page.keyboard.press("Escape");
            await expect(row).toBeVisible({ timeout: 20_000 });
            await row.getByRole("button", { name: "Open menu", exact: true }).click();
            try {
                await expect(menuItem).toBeVisible({ timeout: 5_000 });
                return menuItem;
            } catch (error) {
                await this.page.keyboard.press("Escape");
                if (attempt === 1) throw error;
            }
        }

        throw new Error(`The ${String(itemName)} action did not open for the selected Message Template.`);
    }

    private async expectContentOnDetails(subject: string, body: string): Promise<void> {
        const row = this.rowForTemplate(await this.requireSelectedName());
        await expect(row).toBeVisible({ timeout: 20_000 });
        await row.getByText(await this.requireSelectedName(), { exact: true }).click();
        const panel = this.detailsPanel();
        await expect(panel).toBeVisible({ timeout: 10_000 });
        await expect(panel).toContainText(subject);
        await expect(panel).toContainText(body);
    }

    private async readDefaultE2EOwnedTemplateNames(targetValues?: string[]): Promise<string[]> {
        await this.resetListCriteriaIfNeeded();
        await this.searchFor("E2E");
        const names: string[] = [];
        while (true) {
            const count = await this.table.rows.count();
            for (let index = 0; index < count; index++) {
                const row = this.table.rows.nth(index);
                const name = (await row.locator("td").first().innerText()).trim();
                const isDefault = /^(true|yes)$/i.test((await row.locator("td").nth(4).innerText()).trim());
                const values = await Promise.all([1, 2, 3].map(async (column) => (await row.locator("td").nth(column).innerText()).trim()));
                const matchesTarget = !targetValues || values.every((value, valueIndex) => value === targetValues[valueIndex]);
                if (name.startsWith("E2E ") && isDefault && matchesTarget) names.push(name);
            }

            const range = (await this.pageRange.textContent())?.trim() ?? "";
            const parsed = this.parseRange(range);
            if (!parsed) throw new Error("Message Templates pagination range is unavailable while checking E2E defaults.");
            if (parsed.end >= parsed.total) break;

            const next = this.page.getByRole("button", { name: "Next Page" }).or(this.page.getByRole("button", { name: "Next", exact: true }));
            await expect(next).toBeEnabled();
            await next.click();
            await expect.poll(async () => (await this.pageRange.textContent())?.trim() ?? "", { timeout: 20_000 }).not.toBe(range);
        }

        await this.resetListCriteriaIfNeeded();
        return names;
    }

    private async resetListCriteriaIfNeeded(): Promise<void> {
        if ((await this.searchInput.inputValue().catch(() => "")) || await this.page.getByTestId("btn-clear-filters").isVisible().catch(() => false)) {
            await this.page.getByTestId("btn-clear-filters").click();
            await expect(this.searchInput).toBeEmpty();
        }
        await this.table.expectHasRows();
    }

    private async visibleE2EOwnedNames(): Promise<string[]> {
        const names = await this.visibleTemplateNames();
        return names.filter((name) => this.ownedTemplateNames.has(name));
    }

    private async uniqueTemplateName(label: string): Promise<string> {
        await this.resetListCriteriaIfNeeded();
        const firstAttempt = e2eValue(label);
        await this.searchFor(firstAttempt);
        if (!(await this.rowForTemplate(firstAttempt).isVisible().catch(() => false))) {
            await this.resetListCriteriaIfNeeded();
            return firstAttempt;
        }

        const secondAttempt = e2eValue(`${label} second attempt`);
        await this.searchFor(secondAttempt);
        if (await this.rowForTemplate(secondAttempt).isVisible().catch(() => false)) {
            throw new Error(`A unique E2E template name could not be reserved for ${label}.`);
        }
        await this.resetListCriteriaIfNeeded();
        return secondAttempt;
    }

    private parseRange(text: string): { start: number; end: number; total: number } | null {
        const match = text.match(/([\d,]+)\s*[–-]\s*([\d,]+)\s+of\s+([\d,]+)/);
        if (!match) return null;
        return { start: Number(match[1].replaceAll(",", "")), end: Number(match[2].replaceAll(",", "")), total: Number(match[3].replaceAll(",", "")) };
    }

    private async isEmptyStateVisible(): Promise<boolean> {
        return await this.page.getByRole("heading", { name: "No Data Available", exact: true }).isVisible().catch(() => false)
            || await this.page.getByText("No items", { exact: true }).isVisible().catch(() => false);
    }

    private async waitForSearchResult(value: string): Promise<void> {
        await expect.poll(async () => {
            if (await this.isEmptyStateVisible()) return true;
            const names = await this.visibleTemplateNames();
            return names.length > 0 && names.every((name) => name.toLowerCase().includes(value.toLowerCase()));
        }, { timeout: 45_000 }).toBe(true);
    }

    private async rowCountMatchingFilter(): Promise<number> {
        const names = await this.visibleTemplateNames();
        return names.filter((name) => name.toLowerCase().includes(this.lastFilterValue.toLowerCase())).length;
    }

    private async visibleTemplateNames(): Promise<string[]> {
        return (await this.table.rows.locator("td:first-child").allInnerTexts()).map((name) => name.trim());
    }
}
