type OrganizationOptions = { entity: string; msp: string; sky?: boolean };
// Playwright executes one test at a time in each worker process. Its fixture
// `use` boundary does not preserve AsyncLocalStorage in the test body.
let organizationContext: OrganizationOptions | undefined;

export function setOrganizationOptions(options?: OrganizationOptions): void {
    organizationContext = options;
}

export function e2eEntity(): string {
    return organizationContext?.entity ?? process.env.E2E_ENTITY?.trim() ?? "Converge";
}

export function e2eMsp(): string {
    const value = organizationContext?.msp ?? process.env.E2E_MSP?.trim();
    if (!value) throw new Error("Set E2E_MSP to the exact MSP name before selecting an MSP.");
    return value;
}

export function e2eCaseVariableName(name: "CUSTOMER_ID" | "SECOND_CUSTOMER_ID"): string {
    return (organizationContext?.sky ? "E2E_SKY_CASE_" : "E2E_CASE_") + name;
}

export function e2eCaseVariable(name: "CUSTOMER_ID" | "SECOND_CUSTOMER_ID"): string | undefined {
    return process.env[e2eCaseVariableName(name)]?.trim();
}
