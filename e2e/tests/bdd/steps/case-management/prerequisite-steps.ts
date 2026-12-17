import { test } from "../../fixtures/base.fixture";
import { CasesPrerequisiteError } from "../../pages/case-management/CasesPage";

export async function withCasesPrerequisite(action: () => Promise<void>, label?: string): Promise<void> {
    try {
        await action();
    } catch (error) {
        if (!(error instanceof CasesPrerequisiteError)) throw error;
        if (label) console.info(`${label}: ${error.message}`);
        test.skip(true, error.message);
    }
}
