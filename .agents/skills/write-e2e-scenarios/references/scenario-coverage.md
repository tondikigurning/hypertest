# Scenario coverage and review

## Discover flows

A flow has a business goal and observable outcome. Group related controls or branches under that goal. Reconcile the scoped PRD, shared rules, existing features and observed actions once. For flow confirmation, list each candidate's stable ID, goal, feature path, source or PRD IDs and relevant gaps. Include journeys supported only by PRD and those planned for later groups. Keep gaps for unavailable roles, integrations and states. Record PRD/actual mismatches in the registry and route requirement changes through write-prd.

## Choose a batch

Start with the primary outcome and a consequential branch that shares setup or a transition. Size the review group by risk, evidence and effort. For each selected flow, compare actual preconditions and assertions with relevant outcomes: success, business validation, cancellation, permissions, lifecycle transitions, recovery, and list or integration behavior that affects the business goal. Author additional scenarios where the outcome or conditions materially differ. Record lower-level variations, exclusions and unresolved branches with a reason and next action. Include meaningful regression in a full pass. Keep partially authored flows pending and retain later groups in the same session plan. Follow the shared contract for when each host can implement.

## Successful mutations

For each supported state change, submit the operation and assert its resulting business state on the exact record. A toast or cancellation alone does not cover success. Re-read the exact record when persistence is part of the outcome. Use independent [E2E-owned setup and cleanup](data-safety.md) or an explicitly approved scoped exception. An active PRD can support drafting success before live submission or provisioning is available. Mark live behavior and prerequisites unverified and apply data safety before execution.

## Review a batch

Use one mapping in the [batch handoff](flow-registry.md#implementation-handoff). Identify the affected requirement or branch, exact scenario instance, asserted outcome or gap, and next action. Group callers of an unverified shared setup or transition with its evidence and a candidate scenario that can exercise it early. Include relevant role, data, locator, cleanup, mock or execution limits in that mapping. A tag or shared reference counts only when the scenario exercises its assertion.

For review, summarize the changed outcomes and gaps, show the exact feature changes, and identify the scope, snapshot and next action. Use the shared contract's approval gate. In terminal, record its actual decision against the same bytes. Q-Rex uses show_diff and the native review. Reuse the mapping and diff instead of pasting Gherkin or repeating the inventory in chat.
