import { expect } from "@playwright/test";
import { test as base } from "playwright-bdd";
import { defineNetworkFixture, type NetworkFixture } from "@msw/playwright";
import type { AnyHandler } from "msw";
import { AccessRolesPage } from "../pages/iam/AccessRolesPage";
import { PermissionSetsPage } from "../pages/iam/PermissionSetsPage";
import { CaseDashboardPage } from "../pages/case-management/CaseDashboardPage";
import { CasesPage } from "../pages/case-management/CasesPage";
import { CasesBulkPage } from "../pages/case-management/CasesBulkPage";
import { CasesActivityPage } from "../pages/case-management/CasesActivityPage";
import { CasesEvidencePage } from "../pages/case-management/CasesEvidencePage";
import { CasesActionPage } from "../pages/case-management/CasesActionPage";
import { CasesEmailPage } from "../pages/case-management/CasesEmailPage";
import { CasesInboundEmailPage } from "../pages/case-management/CasesInboundEmailPage";
import { CasesRelationPage } from "../pages/case-management/CasesRelationPage";
import { SurveyTemplateManagerPage } from "../pages/case-management/SurveyTemplateManagerPage";
import { LoginPage } from "../pages/auth/LoginPage";
import { UserGroupsPage } from "../pages/user-management/UserGroupsPage";
import { UsersCreatePage } from "../pages/user-management/UsersCreatePage";
import { UsersPage } from "../pages/user-management/UsersPage";
import { WorkOrdersCreatePage } from "../pages/workforce-management/WorkOrdersCreatePage";
import { WorkOrdersPage } from "../pages/workforce-management/WorkOrdersPage";
import { OrganizationsPage } from "../pages/organization-management/OrganizationsPage";
import { EntitiesPage } from "../pages/organization-management/EntitiesPage";
import { EntityDetailPage } from "../pages/organization-management/EntityDetailPage";
import { ProfanityPage } from "../pages/system-settings/ProfanityPage";
import { MessageTemplatesPage } from "../pages/system-settings/MessageTemplatesPage";
import { ReportTemplatesPage } from "../pages/reports/ReportTemplatesPage";
import { KnowledgeManagementPage } from "../pages/knowledge-management/KnowledgeManagementPage";
import type { ActivePage, PageContext } from "./page-context";
import { startLivePreview } from "./live-preview";
import { setOrganizationOptions } from "../utils/organization-options";

type BddFixtures = {
    livePreview: void;
    loginPage: LoginPage;
    usersPage: UsersPage;
    usersCreatePage: UsersCreatePage;
    userGroupsPage: UserGroupsPage;
    accessRolesPage: AccessRolesPage;
    permissionSetsPage: PermissionSetsPage;
    surveyTemplateManagerPage: SurveyTemplateManagerPage;
    caseDashboardPage: CaseDashboardPage;
    casesPage: CasesPage;
    casesBulkPage: CasesBulkPage;
    casesActivityPage: CasesActivityPage;
    casesEvidencePage: CasesEvidencePage;
    casesActionPage: CasesActionPage;
    casesEmailPage: CasesEmailPage;
    casesInboundEmailPage: CasesInboundEmailPage;
    casesRelationPage: CasesRelationPage;
    workOrdersPage: WorkOrdersPage;
    workOrdersCreatePage: WorkOrdersCreatePage;
    organizationsPage: OrganizationsPage;
    entitiesPage: EntitiesPage;
    entityDetailPage: EntityDetailPage;
    profanityPage: ProfanityPage;
    messageTemplatesPage: MessageTemplatesPage;
    reportTemplatesPage: ReportTemplatesPage;
    knowledgeManagementPage: KnowledgeManagementPage;
    pageContext: PageContext;
    /** Base MSW request handlers. Defaults to empty; @mock step definitions call network.use(). */
    handlers: AnyHandler[];
    /**
     * MSW network interception fixture — tag-driven activation.
     *
     * Runs for every scenario (auto: true) but only calls network.enable() when
     * the Gherkin tag `@mock` is present on the scenario (playwright-bdd maps
     * Gherkin tags to testInfo.tags with the leading `@` included).
     *
     * Rules enforced here:
     *  • @smoke scenarios never carry @mock → always reach the real backend.
     *  • @regression @mock scenarios: MSW intercepts once step definitions call
     *    network.use() before navigation.
     *  • All other scenarios: network object is available but enable() is never
     *    called → every request passes through naturally.
     */
    network: NetworkFixture;
};

export const test = base.extend<BddFixtures>({
    livePreview: [async ({ context }, use) => {
        const stop = await startLivePreview(context);
        try { await use(); } finally { await stop(); }
    }, { auto: true }],
    // Empty baseline — individual @mock step definitions push their own handlers.
    handlers: [[], { option: true }],

    network: [
        async ({ context, handlers, baseURL }, use, testInfo) => {
            const isMocked = testInfo.tags.includes("@mock");
            const skyPrerequisiteMissing = testInfo.tags.includes("@organization-sky") && testInfo.tags.some((tag) =>
                /^@TEN_CSK_(?:FED|EML|INB)_E2E_/.test(tag) ||
                tag === "@TEN_CSK_CRT_E2E_004" || tag === "@TEN_CSK_CCH_E2E_002");
            testInfo.skip(skyPrerequisiteMissing, "SKY channel, classification priority or Enterprise child prerequisites are unverified.");
            if (testInfo.tags.includes("@bypass-e2e-data-safety")) {
                const target = process.env.RUN_TARGET || baseURL;
                const host = target ? new URL(target).hostname.toLowerCase() : "";
                testInfo.skip(host !== "converge.stt1.hyperscal.com", `The E2E data-safety bypass is limited to STT1; received host "${host || "unknown"}".`);
            }
            if (testInfo.tags.includes("@production-restricted")) {
                const target = process.env.RUN_TARGET || baseURL;
                const host = target ? new URL(target).hostname.toLowerCase() : "";
                const allowed = /^converge\.(?:dev|stt\d*|pp|qa\d*|uat\d*|staging)\.hyperscal\.com$/.test(host);
                testInfo.skip(!allowed, `Case customer-data mutations require a recognized non-production target; received host "${host || "unknown"}".`);
            }
            const isQuarantined = testInfo.tags.includes("@quarantine");
            const runQuarantined = process.env.RUN_QUARANTINE === "1";

            if (isQuarantined && !runQuarantined) {
                testInfo.skip(true, "Scenario is quarantined due to known app instability.");
            }

            const network = defineNetworkFixture({ context, handlers });

            if (isMocked) {
                await network.enable();
            }

            if (testInfo.tags.includes("@organization-sky")) {
                setOrganizationOptions({ entity: process.env.E2E_SKY_ENTITY?.trim() || "Sky Cable", msp: process.env.E2E_SKY_MSP?.trim() || "SKY", sky: true });
            }
            try {
                await use(network);
            } finally {
                setOrganizationOptions();
                if (isMocked) await network.disable();
            }
        },
        { auto: true },
    ],

    loginPage: async ({ page }, use) => {
        await use(new LoginPage(page));
    },
    usersPage: async ({ page }, use) => {
        await use(new UsersPage(page));
    },
    usersCreatePage: async ({ page }, use) => {
        await use(new UsersCreatePage(page));
    },
    userGroupsPage: async ({ page }, use) => {
        await use(new UserGroupsPage(page));
    },
    surveyTemplateManagerPage: async ({ page }, use) => {
        const surveyTemplateManagerPage = new SurveyTemplateManagerPage(page);
        try {
            await use(surveyTemplateManagerPage);
        } finally {
            await surveyTemplateManagerPage.cleanupOwnedTemplates();
        }
    },
    caseDashboardPage: async ({ page }, use) => {
        await use(new CaseDashboardPage(page));
    },
    casesPage: async ({ page }, use) => {
        const casesPage = new CasesPage(page);
        try { await use(casesPage); } finally { await casesPage.cleanupOwnedEdits(); }
    },
    casesBulkPage: async ({ page, casesPage }, use) => {
        await use(new CasesBulkPage(page, casesPage));
    },
    casesActivityPage: async ({ page, casesPage }, use) => {
        await use(new CasesActivityPage(page, casesPage));
    },
    casesEvidencePage: async ({ page, casesPage }, use) => {
        await use(new CasesEvidencePage(page, casesPage));
    },
    casesActionPage: async ({ page, casesPage }, use, testInfo) => {
        const actions = new CasesActionPage(page, casesPage);
        try { await use(actions); } finally {
            if (!testInfo.tags.includes("@TEN_CSK_TRA_E2E_003") && !testInfo.tags.includes("@TEN_CAS_TRA_E2E_003")) {
                await actions.cleanupOwnedTransfer();
            }
        }
    },
    casesEmailPage: async ({ page, casesPage }, use) => {
        const composer = new CasesEmailPage(page, casesPage);
        try { await use(composer); } finally { await composer.cleanup(); }
    },
    casesInboundEmailPage: async ({ page, casesPage }, use, testInfo) => {
        await use(new CasesInboundEmailPage(page, casesPage, testInfo));
    },
    casesRelationPage: async ({ page, casesPage }, use) => {
        await use(new CasesRelationPage(page, casesPage));
    },
    accessRolesPage: async ({ page }, use) => {
        await use(new AccessRolesPage(page));
    },
    permissionSetsPage: async ({ page }, use) => {
        await use(new PermissionSetsPage(page));
    },
    workOrdersPage: async ({ page }, use) => {
        await use(new WorkOrdersPage(page));
    },
    workOrdersCreatePage: async ({ page }, use) => {
        await use(new WorkOrdersCreatePage(page));
    },
    organizationsPage: async ({ page }, use) => {
        await use(new OrganizationsPage(page));
    },
    entitiesPage: async ({ page }, use) => {
        await use(new EntitiesPage(page));
    },
    entityDetailPage: async ({ page }, use) => {
        await use(new EntityDetailPage(page));
    },
    reportTemplatesPage: async ({ page }, use) => {
        await use(new ReportTemplatesPage(page));
    },
    profanityPage: async ({ page, network }, use, testInfo) => {
        const profanityPage = new ProfanityPage(page);
        await use(profanityPage);

        // Tear down MSW overrides before cleanup so mocked mutation failures cannot
        // block removal of records created by this scenario.
        if (testInfo.tags.includes("@mock")) {
            await network.disable();
        }
        await profanityPage.cleanupAfterScenario();
    },
    messageTemplatesPage: async ({ page }, use) => {
        const messageTemplatesPage = new MessageTemplatesPage(page);
        try {
            await use(messageTemplatesPage);
        } finally {
            await messageTemplatesPage.cleanupOwnedTemplates();
        }
    },
    knowledgeManagementPage: async ({ page }, use) => {
        const knowledgeManagementPage = new KnowledgeManagementPage(page);
        try {
            await use(knowledgeManagementPage);
        } finally {
            await knowledgeManagementPage.cleanupOwnedArticles();
        }
    },
    pageContext: async ({ }, use) => {
        const state: PageContext = {
            currentPage: "users",
            listSurface: "list",
            setCurrentPage(nextPage: ActivePage) {
                state.currentPage = nextPage;
            },
            setListSurface(surface) {
                state.listSurface = surface;
            },
        };
        await use(state);
    },
});

export { expect };
