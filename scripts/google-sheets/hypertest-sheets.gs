/**
 * Generic Hypertest Google Sheets integration script.
 * Safe to reuse across any SIT / UAT / Regression workbook.
 */

const HYPERTEST_FEED_BASE_URL = "https://evidence.qahyperscal.my.id";
const HYPERTEST_TAB_NAME = "Hypertest Results";
const HYPERTEST_ENVS = ["stt1", "stt", "dev", "pp"];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Hypertest")
    .addItem("Refresh Hypertest Results", "refreshHypertestResults")
    .addItem("Setup Hypertest Results Tab", "setupHypertestResultsTab")
    .addItem("Match Existing Column Styling", "matchExistingColumnStyling")
    .addItem("Apply RBAC Styling to CMS", "applyRbacStylingToCms")
    .addSeparator()
    .addItem("Enable Auto-Refresh (15 min)", "enableAutoRefresh")
    .addItem("Disable Auto-Refresh", "disableAutoRefresh")
    .addToUi();
}

function onEdit(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== HYPERTEST_TAB_NAME) return;
  if (e.range.getA1Notation() !== "B1") return;
  refreshHypertestResults();
}

function setupHypertestResultsTab() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(HYPERTEST_TAB_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(HYPERTEST_TAB_NAME);
  }

  sheet.getRange("A1").setValue("Environment").setFontWeight("bold");
  const envCell = sheet.getRange("B1");
  const currentEnv = String(envCell.getValue() || "").trim();
  if (!HYPERTEST_ENVS.includes(currentEnv)) {
    envCell.setValue("stt1");
  }
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(HYPERTEST_ENVS, true).build();
  envCell.setDataValidation(rule).setFontWeight("bold").setBackground("#e8f0fe");

  sheet
    .getRange("C1")
    .setValue("Read-only feed synced from Hypertest R2. Change B1 or use Hypertest > Refresh Hypertest Results.")
    .setFontColor("#5f6368");

  sheet.setFrozenRows(3);
  refreshHypertestResults();
}

function refreshHypertestResults() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(HYPERTEST_TAB_NAME);
  if (!sheet) {
    setupHypertestResultsTab();
    return;
  }

  const env = String(sheet.getRange("B1").getValue() || "stt1").trim().toLowerCase() || "stt1";
  const url = `${HYPERTEST_FEED_BASE_URL}/${encodeURIComponent(env)}/latest-results.csv?t=${Date.now()}`;

  try {
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const code = response.getResponseCode();
    if (code < 200 || code >= 300) {
      throw new Error(`HTTP ${code}`);
    }

    const rows = Utilities.parseCsv(response.getContentText());
    if (!rows || rows.length === 0) {
      throw new Error("Empty CSV feed");
    }

    const maxCols = Math.max(...rows.map((r) => r.length));
    const normalized = rows.map((r) => {
      const padded = r.slice();
      while (padded.length < maxCols) padded.push("");
      return padded;
    });

    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow >= 3 && lastCol >= 1) {
      sheet.getRange(3, 1, lastRow - 2, lastCol).clearContent();
    }

    sheet.getRange(3, 1, normalized.length, maxCols).setValues(normalized);
    sheet.getRange(3, 1, 1, maxCols).setFontWeight("bold").setBackground("#f1f3f4");

    const nowText = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), "yyyy-MM-dd HH:mm:ss");
    sheet
      .getRange("D1")
      .setValue(`Last Synced (${env}): ${nowText}`)
      .setFontColor("#137333");
    sheet
      .getRange("E1")
      .setValue(`${Math.max(0, normalized.length - 1)} scenarios`)
      .setFontColor("#5f6368");
  } catch (err) {
    // Fallback to IMPORTDATA if UrlFetchApp fails or is unauthorized
    sheet.getRange("A3").setFormula(`=IMPORTDATA("${HYPERTEST_FEED_BASE_URL}/"&$B$1&"/latest-results.csv?t=${Date.now()}")`);
    sheet
      .getRange("D1")
      .setValue(`Sync fallback (IMPORTDATA): ${err && err.message ? err.message : err}`)
      .setFontColor("#b06000");
  }

  SpreadsheetApp.flush();
}

function enableAutoRefresh() {
  disableAutoRefresh();
  ScriptApp.newTrigger("refreshHypertestResults").timeBased().everyMinutes(15).create();
  SpreadsheetApp.getActiveSpreadsheet().toast("Hypertest auto-refresh enabled (every 15 minutes).", "Hypertest", 5);
}

function disableAutoRefresh() {
  const triggers = ScriptApp.getProjectTriggers();
  for (const trigger of triggers) {
    if (trigger.getHandlerFunction() === "refreshHypertestResults") {
      ScriptApp.deleteTrigger(trigger);
    }
  }
}

/**
 * Copies the exact formatting (header, borders, font, wrap, alignment) from
 * existing columns onto Hypertest-added columns (e.g. X: Automation ID, or
 * WFM SLR!W: Evidence) without altering any existing columns.
 */
function matchExistingColumnStyling() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  for (const sheet of ss.getSheets()) {
    const lastCol = sheet.getLastColumn();
    const lastRow = sheet.getLastRow();
    if (lastCol < 24 || lastRow < 5) continue;

    const headerX = String(sheet.getRange(4, 24).getValue() || "").trim();
    if (headerX !== "Automation ID") continue;

    const sourceCol = String(sheet.getRange(4, 23).getValue() || "").trim() ? 23 : 22;
    sheet.getRange(1, sourceCol, lastRow, 1).copyTo(
      sheet.getRange(1, 24, lastRow, 1),
      SpreadsheetApp.CopyPasteType.PASTE_FORMAT,
      false,
    );

    if (sheet.getName() === "WFM SLR") {
      sheet.getRange(1, 22, lastRow, 1).copyTo(
        sheet.getRange(1, 23, lastRow, 1),
        SpreadsheetApp.CopyPasteType.PASTE_FORMAT,
        false,
      );
    }
  }
  SpreadsheetApp.flush();
  ss.toast("Matched Automation ID / Evidence styling to existing columns.", "Hypertest", 5);
}

/**
 * Copies the exact formatting and column widths from RBAC (A:X) onto
 * CMS Functional (BUR) without modifying any cell values or formulas.
 */
function applyRbacStylingToCms() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rbac = ss.getSheetByName("RBAC");
  const cms = ss.getSheetByName("CMS Functional (BUR)");
  if (!rbac || !cms) {
    throw new Error("RBAC or CMS Functional (BUR) tab not found.");
  }

  const cols = Math.min(24, rbac.getLastColumn(), cms.getLastColumn());
  const cmsLastRow = cms.getLastRow();

  // First ensure RBAC!X matches RBAC!W formatting
  if (cols >= 24) {
    rbac.getRange(1, 23, rbac.getLastRow(), 1).copyTo(
      rbac.getRange(1, 24, rbac.getLastRow(), 1),
      SpreadsheetApp.CopyPasteType.PASTE_FORMAT,
      false,
    );
  }

  // Copy rows 1-4 (banner, subtitle, note, header) from RBAC to CMS
  rbac.getRange(1, 1, 4, cols).copyTo(
    cms.getRange(1, 1, 4, cols),
    SpreadsheetApp.CopyPasteType.PASTE_FORMAT,
    false,
  );
  for (let r = 1; r <= 4; r++) {
    cms.setRowHeight(r, rbac.getRowHeight(r));
  }

  // Copy data row formatting (row 5 template) to all CMS data rows
  if (cmsLastRow >= 5) {
    rbac.getRange(5, 1, 1, cols).copyTo(
      cms.getRange(5, 1, cmsLastRow - 4, cols),
      SpreadsheetApp.CopyPasteType.PASTE_FORMAT,
      false,
    );
  }

  // Match column widths A:X from RBAC
  for (let c = 1; c <= cols; c++) {
    cms.setColumnWidth(c, rbac.getColumnWidth(c));
  }

  SpreadsheetApp.flush();
  ss.toast("Applied RBAC styling to CMS Functional (BUR).", "Hypertest", 5);
}
