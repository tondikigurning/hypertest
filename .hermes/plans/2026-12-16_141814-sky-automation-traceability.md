# SKY Case Management automation traceability plan

## Goal
Establish a reviewed, maintainable link between SKY Case Management automation scenarios and genuinely equivalent workbook test cases, without implying that a match is a successful execution.

## Current context and assumptions
- The requested workbook is `https://docs.google.com/spreadsheets/d/1WvEtc3yBaEGN3DvWbGNCXYAOqorZUOMW/edit?gid=1977680237#gid=1977680237`; Drive identifies it as the shared-drive Office file `SKY_CMS_WFM_UAT_Test_Cases_v01.xlsx`, not a native Google Sheet. The Sheets API cannot read it; use the shared-drive Drive API and inspect a downloaded XLSX.
- The URL's `gid` has not been reliably mapped to an Excel worksheet. Do not interpret it as a worksheet index. Ask the user to name the tab if the UI or authoritative metadata cannot establish it. The local snapshot examined during planning contains `CMS Functional (BUR)`, `CTS`, and `Test Scenarios`; this does not establish which is the linked tab.
- In the examined snapshot, `CMS Functional (BUR)` has headers on row 4, including `Test Scenario ID`, `Test Case ID`, `Test Case`, `Pre-condition`, `Test Step`, `Expected Result`, `Actual Result`, `Step Result`, `Test Case Status`, and `Source Reference`. A test case can span multiple step rows. `Test Scenarios` is an aggregate with formulas; it is not the primary granularity for asserting equivalence.
- The current checkout includes untracked `e2e/tests/bdd/features/case-management-sky/cases.feature` with `@TEN_CSK_*` identifiers and Gherkin steps. It is not necessarily present in committed HEAD. Preserve all uncommitted changes; do not assume the QA agent's separate worktree sees them.
- The user asked for a strategy, not permission to modify the workbook, test outcomes, run tests, or introduce application integration. The proposed first deliverable is a reviewable mapping, not automatic synchronization.

## Proposed approach
Use a separate, versioned traceability mapping at test-case-to-automation-scenario granularity, proposed as `docs/automation/sky-case-traceability.csv` only after the user approves its location and format. One row represents one candidate relationship; preserve both IDs and source locators and record whether coverage is equivalent, partial, or unresolved, with the specific evidence and gaps. Do not use title similarity alone, put IDs into feature tags, modify the workbook, or synchronize execution results until the mapping and storage destination are reviewed.

## Step-by-step tasks

1. **Confirm source scope and freshness.** Ask for the exact worksheet name corresponding to `gid=1977680237` if it cannot be independently established; confirm whether other relevant tabs should be included. Run the following read-only commands from the repository root:
   ```sh
   git status --short --branch
   "$LOCALAPPDATA/Python/bin/python" "$LOCALAPPDATA/hermes/skills/productivity/google-workspace/scripts/shared_drive.py" get 1WvEtc3yBaEGN3DvWbGNCXYAOqorZUOMW
   ```
   Expected: identify the current branch, existing changes, Office MIME type, file ID, modified time and shared drive. Stop if access or tab identity cannot be established. Before comparing, download a fresh local snapshot using the documented `shared_drive.py download` workflow and record its modified time; the old Temp snapshot is only preliminary context.

2. **Inventory automation.** Read `e2e/tests/bdd/features/case-management-sky/cases.feature` fully and list every scenario with its literal tag, title, file path, line, preconditions, action and assertions. Check for duplicate or missing scenario IDs; retain file path and line as a locator, not as the sole stable identity. Compare the working tree to `git show HEAD:e2e/tests/bdd/features/case-management-sky/cases.feature` only if that path exists in HEAD; otherwise mark the source as uncommitted. Expected: every SKY scenario accounted for once, without modifying features or generating catalogs.

3. **Inventory workbook cases.** Open the fresh XLSX in read-only mode using `openpyxl` and inspect the confirmed worksheet's header, scenario/test case IDs and all step rows; group by the actual test case identifier rather than assuming fixed block lengths. Include preconditions, persona, action and expected results in the inventory. Record exact tab, IDs, row spans and any missing or duplicated IDs; never silently pick a duplicate. Treat formulas, case rollups and step rows separately. Expected: every in-scope test case counted once, with all its steps accounted for.

4. **Compare behavior and draft a small pilot.** Select a few candidate pairs based on business flow, then compare tenant/persona, prerequisites, actions, expected outcome and assertion strength. Example: `TEN_CSK_ASN_E2E_002` asserts a success dialog for Assign to Me; it must not be treated as proving a workbook case requiring a different role or a persisted assignment unless those details match. Do not assert any specific workbook match before inspecting all relevant steps. Classify each pair as `equivalent`, `partial`, or `needs review`; separately list automation scenarios without a workbook match and workbook cases without automation. Support one-to-many and many-to-many relationships with separate rows; keep partial coverage distinct from equivalence.

5. **Review the mapping format with the user before bulk work.** Propose columns in this order: workbook ID, worksheet name, workbook scenario ID, workbook test case ID, source row span, automation ID, feature path, scenario title, relationship, evidence/gap, review decision. Show the pilot and ask the user to choose where the approved mapping lives: a repository CSV, a separate review workbook, or the existing workbook. Do not invent links to individual Excel rows using the unresolved `gid`; preserve the workbook link and tab/ID/row locator instead.

6. **Complete and validate the approved mapping.** After format and pilot approval, compare the remaining cases systematically; record ambiguous or unmatched cases rather than guessing. Validate that each referenced ID resolves uniquely in its own source or is explicitly flagged ambiguous; each pair is unique; all SKY automation scenarios appear in either mapping or unmatched list; and all in-scope workbook test cases appear in mapping or unmatched list. Report counts for equivalent, partial, unresolved and unmatched separately, counting distinct cases and relationships independently. Recheck source file hashes and Drive modified time against the comparison snapshot; if changed, re-read and reconcile before finalizing.

7. **Publish only to the approved destination.** If a repository CSV is selected, add only the agreed file and do not touch generated catalogs; validate by re-reading and recounting it. If an existing or separate workbook is selected, first confirm exact file identity, write access, destination columns and user approval; take a restorable backup and check revision/modified time immediately before a surgical OOXML-preserving change. Never replace a shared XLSX when concurrent changes are detected. Verify the exact target by downloading it again and comparing both intended changes and untouched workbook structures, formulas, values, validations, hyperlinks and styles. If preservation cannot be established, stop and deliver the external mapping instead.

8. **Maintain the mapping.** On a feature or workbook change, recheck the affected IDs and comparison evidence, flag changed or missing entries for human review, and update only after confirmation. A later integration or automation-status synchronization requires a separate design and explicit approval; it must distinguish mapped coverage, execution outcome, environment, run timestamp and evidence availability.

## Tests and validation
- This plan is for traceability research and a mapping artifact, not a code change: do not run BDD scenarios or mutate test data. Use read-only inventory and reconciliation checks described above, and independently recompute all reported counts from the final mapping and source inventories.
- Confirm that an `equivalent` decision is backed by comparable prerequisites and all material expected results; otherwise mark `partial` or `needs review`. Never set a workbook result to Passed solely because an equivalent automation scenario exists.
- If a future approved implementation adds code, first inspect relevant producers, consumers and existing tests, write failing tests, implement the minimum, then run targeted tests plus `pnpm exec biome check src server vite.config.ts drizzle.config.ts`, `pnpm typecheck`, and `pnpm build`. Do not commit unless the user explicitly asks.

## Risks, tradeoffs and open questions
- Which worksheet does `gid=1977680237` represent, and should the scope include cases on other tabs? This remains unverified.
- Where should the reviewed mapping live, and should it be visible inside Hypertest or the workbook? Recommend a separate CSV first to avoid workbook structural risks and premature UI changes.
- Similar titles can hide different roles, test data, outcomes or assertions. A broad automation scenario may only partially cover a detailed manual case; several cases may map to a single automation scenario and vice versa.
- Workbook row numbers can move, IDs may be absent or duplicated, and feature lines can shift; retain locators but revalidate IDs and source context on each update.
- XLSX replacement can damage unsupported Office features or overwrite teammates' changes. Avoid conversion, full openpyxl save, or live updates without explicit approval and preservation checks.
- A mapping does not prove the scenario is implemented, runnable, passed, or has evidence. No execution or status updates are included in this plan.
