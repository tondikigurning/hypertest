import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: ".",
    testMatch: "organization-context.spec.ts",
    workers: 1,
    reporter: "list",
    use: { baseURL: "http://localhost" },
});
