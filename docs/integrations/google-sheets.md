# Linking External Google Sheets to Hypertest

Hypertest publishes **one canonical, read-only results feed per environment** to Cloudflare R2 (`https://evidence.qahyperscal.my.id/<env>/latest-results.csv`) alongside a **permanent, run-independent HTML evidence gallery** for every scenario (`https://evidence.qahyperscal.my.id/<env>/<featurePath>/<scenarioId>/index.html`).

Any number of external SIT, UAT, Regression, or release Google Sheets—and copies made for new test cycles—can subscribe to Hypertest with **zero Google Cloud API keys or per-sheet backend configuration**.

---

## 1. Append-only CSV Feed Contract (`v1`)

URL pattern: `https://evidence.qahyperscal.my.id/<env>/latest-results.csv` (`stt1`, `stt`, `dev`, `pp`).

| Col | Header | Description |
| --- | --- | --- |
| `A` | `scenario_id` | Unique Hypertest scenario tag (e.g. `TEN_CSK_CRT_E2E_001`) |
| `B` | `environment` | Environment ID (`stt1`, `stt`, `dev`, `pp`) |
| `C` | `status` | Latest official run outcome (`passed`, `failed`, `skipped`) |
| `D` | `executed_at` | ISO-8601 UTC timestamp |
| `E` | `duration_ms` | Execution duration in milliseconds |
| `F` | `evidence_url` | Permanent `index.html` gallery URL (step screenshots + embedded video) |
| `G` | `video_url` | Direct `.webm` / `.mp4` recording URL when present |
| `H` | `title` | Scenario title from the catalog (blank if ID is ambiguous) |
| `I` | `module` | Module name |
| `J` | `file` | Relative `.feature` path |
| `K` | `run_id` | Latest Hypertest run UUID |
| `L` | `upload_status` | `uploaded`, `unavailable`, or `failed` |

> Future columns will only be **appended** after `L`, so existing `XLOOKUP` formulas referencing `A:L` never break.

---

## 2. Onboarding a New Google Sheet (~2 Minutes)

### Step A — Add the `Hypertest Results` Tab & Refresh Menu
1. Open your Google Sheet and go to **Extensions → Apps Script**.
2. Paste the contents of [hypertest-sheets.gs](../../scripts/google-sheets/hypertest-sheets.gs) and save.
3. Reload the spreadsheet, then click **Hypertest → Setup Hypertest Results Tab**.
   - Creates `Hypertest Results` with an environment selector in `B1` (`stt1` by default) and syncs `<env>/latest-results.csv` into `A3:L`.
   - Use **Hypertest → Refresh Hypertest Results** anytime after a Hypertest run to pull fresh results atomically via `UrlFetchApp` (eliminates `IMPORTDATA` `#N/A` flicker and ~1h cache lag), or enable **Hypertest → Enable Auto-Refresh (15 min)**.
   - Changing `B1` (`stt1` → `stt`, `dev`, `pp`) also triggers an automatic refresh via `onEdit`.

### Step B — Formula Helpers (Standard Formulas or Named Functions)
You can use these formulas directly in cells, or register them once under **Data → Named functions** (`HYPERTEST_STATUS`, `HYPERTEST_DATE`, `HYPERTEST_EVIDENCE`):

- **`HYPERTEST_STATUS(ids_cell)`** — returns `"Passed"` only if **all** comma-separated IDs passed, `"Failed"` if **any** failed, or `"Not Run"` otherwise (uses `SUMPRODUCT` instead of `COUNTIF` so it evaluates cleanly over in-memory `MAP` arrays):
  ```excel
  =IF(TRIM(ids_cell)="","",LET(ids,ARRAYFORMULA(TRIM(SPLIT(ids_cell,","))),st,MAP(ids,LAMBDA(id,IFERROR(XLOOKUP(id,'Hypertest Results'!$A$4:$A,'Hypertest Results'!$C$4:$C,"not_run"),"not_run"))),IF(SUMPRODUCT(st="failed")>0,"Failed",IF(SUMPRODUCT(st="passed")=COUNTA(ids),"Passed","Not Run"))))
  ```
- **`HYPERTEST_DATE(ids_cell)`** — returns the latest execution date as a locale-independent `DATE` serial (compatible with `EOD Report` `<= Report Date` comparisons):
  ```excel
  =IF(TRIM(ids_cell)="","",LET(ids,ARRAYFORMULA(TRIM(SPLIT(ids_cell,","))),dt,MAP(ids,LAMBDA(id,LET(ts,IFERROR(XLOOKUP(id,'Hypertest Results'!$A$4:$A,'Hypertest Results'!$D$4:$D,""),""),IF(LEN(ts)>=10,DATE(VALUE(LEFT(ts,4)),VALUE(MID(ts,6,2)),VALUE(MID(ts,9,2))),"")))),IF(COUNT(dt)>0,MAX(dt),"")))
  ```
- **`HYPERTEST_EVIDENCE(ids_cell, nth)`** — returns a pure clickable `=HYPERLINK(...)` for the `nth` scenario ID (1-based), or a clear `"Pending run"` / `"No evidence"` label:
  ```excel
  =IF(TRIM(ids_cell)="","",LET(id,IFERROR(TRIM(INDEX(SPLIT(ids_cell,","),nth)),""),IF(id="","",LET(url,IFERROR(XLOOKUP(id,'Hypertest Results'!$A$4:$A,'Hypertest Results'!$F$4:$F,""),""),st,IFERROR(XLOOKUP(id,'Hypertest Results'!$A$4:$A,'Hypertest Results'!$C$4:$C,""),""),IF(url<>"",HYPERLINK(url,id&" ("&UPPER(st)&")"),IF(st="","Pending run ("&id&")","No evidence ("&id&" "&UPPER(st)&")"))))))
  ```

### Step C — Non-Destructive Column Convention (`X:AA`) & Coverage Gate
For multi-step test-case sheets (where `Execution Summary`, `Test Scenarios`, and `EOD Report` count `Step # = 1` rows in `Q` / `R`, and manual Drive links live in `W`):
- Add 4 dedicated automation columns in **`X:AA`**:
  - `X`: `Automation Test ID` — comma-separated `TEN_*` IDs on **Step 1 only** (never on a shared scenario-group header row).
  - `Y`: `Automation Coverage` — `Full` or `Partial` (with coverage boundary in `Remarks` / cell note for `Partial`).
  - `Z`: `Automation Status` — live status formula referencing `X` on **Step 1**.
  - `AA`: `Automation Evidence` — pure clickable `=HYPERLINK(...)` for ID #1 on **Step 1**, ID #2 on **Step 2**, ID #3 on **Step 3** (never concatenate `HYPERLINK()` with `&`, which turns links into plain text).
- **Coverage Gate for `Q` (`Test Case Status`) & `R` (`Date Executed`)**:
  - **`Full` coverage rows** (with no prior manual execution): wire `Q` to the live status formula, `R` to the live `DATE(...)` formula formatted `yyyy-mm-dd`, and mirror the clickable evidence link into `W`.
  - **`Partial` coverage rows** and **already manually executed rows**: keep `Q`, `R`, and `W` manual so partial automation never creates false greens in SIT/UAT sign-off, while `Z` and `AA` still show live automation status and evidence.

---

## 3. Manual / Backfill Sync Command

Hypertest automatically republishes `<env>/latest-results.csv` after every official UI or CLI run. To manually backfill `index.html` galleries for existing R2 runs and republish the CSV:

```powershell
pnpm sync:r2-feed --environment stt1 --backfill-galleries
```
