import { expect } from "@playwright/test";
import { test } from "../bdd/fixtures/base.fixture";
import { e2eCaseVariable, e2eCaseVariableName, e2eEntity, e2eMsp } from "../bdd/utils/organization-options";

test("SKY context remains available in the test body @organization-sky", async () => {
    process.env.E2E_SKY_CASE_CUSTOMER_ID = "sky-test-only";
    process.env.E2E_CASE_CUSTOMER_ID = "regular-test-only";
    expect(e2eEntity()).toBe(process.env.E2E_SKY_ENTITY?.trim() || "Sky Cable");
    expect(e2eMsp()).toBe(process.env.E2E_SKY_MSP?.trim() || "SKY");
    expect(e2eCaseVariableName("CUSTOMER_ID")).toBe("E2E_SKY_CASE_CUSTOMER_ID");
    expect(e2eCaseVariable("CUSTOMER_ID")).toBe("sky-test-only");
});

test("regular context is restored after SKY", async () => {
    expect(e2eEntity()).toBe(process.env.E2E_ENTITY?.trim() ?? "Converge");
    expect(e2eCaseVariableName("CUSTOMER_ID")).toBe("E2E_CASE_CUSTOMER_ID");
    expect(e2eCaseVariable("CUSTOMER_ID")).toBe("regular-test-only");
});
