# Case Management SKY / Survey Template Manager exploration

## Scope and sources

- Requested endpoint: add the existing Survey Template Manager cases to the Case Management SKY module, reusing shared steps and fixing the scenario organization context to Entity SKY and MSP SKY.
- Current phase: proposed scenarios staged for exact review. Next: accept the feature snapshot, then run E2E preflight and synchronize the catalog.
- Owner PRD: `docs/prd/case-management/survey-template-manager.md`, the existing Survey Template Manager menu PRD. No duplicate PRD was created.
- Source: `e2e/tests/bdd/features/case-management/survey-template-manager.feature`; the four user-supplied spreadsheets were reviewed for survey and SKY context. They describe survey language, branding, questions and frequency, but do not verify current tenant settings.

## Exploration inventory

- Proposed mirror: 9 inherited scenarios across survey template list, create, edit, delete and reports/export. Existing shared steps and `SurveyTemplateManagerPage` are reused; no new survey steps or POM are drafted.
- This is a separate menu beneath Case Management SKY, following the source test organization.

## Evidence

- The source `Survey` tab specifies English and Tagalog, a maximum of one survey per three tickets weekly, and a post-chat survey. The template-manager scenarios do not establish those delivery/configuration rules.
- No live SKY tenant visit or survey mutation was performed in this expansion.

## Flow confirmation provenance

- The user requested broad parity with the existing Case Management scenarios under SKY. The exact nine-scenario mirror and feature digest below are pending explicit review; no scenario approval is recorded.

## Scenario handoffs

- Proposed feature: `case-management-sky/survey-template-manager.feature`; SHA-256: `B6A76E4DAF0AE3EC432C0F00553DEC147076BF0383FECF80ABCB5C14F838E891`.
- Proposed IDs: `TEN_CSK_STM_LST_E2E_001, TEN_CSK_STM_LST_E2E_002, TEN_CSK_STM_LST_E2E_003, TEN_CSK_STM_LST_E2E_004, TEN_CSK_STM_LST_E2E_005, TEN_CSK_STM_CRT_E2E_001, TEN_CSK_STM_EDT_E2E_001, TEN_CSK_STM_DEL_E2E_001, TEN_CSK_STM_RPT_E2E_001`.
- Flow registry: `case-management-sky/survey-template-manager.flows.md`; every flow remains pending until the exact snapshot is accepted.
- No BDD scenario was executed. After review: verify unchanged feature bytes, record acceptance, run exact preflight and sync the local Hypertest catalog. Actual SKY survey behavior remains unverified.
