const ROTA_DATA_TAB = "MyRota Data";
const ROTA_SECRET_PROPERTY = "MYROTA_API_SECRET";
const ROTA_SHIFT_CODES = new Set(["A", "B", "C", "PL", "RH", "CH", "HD", "WS", "W"]);

function doPost(event) {
  try {
    const payload = JSON.parse(event.postData.contents || "{}");
    const expectedSecret = PropertiesService.getScriptProperties().getProperty(ROTA_SECRET_PROPERTY);
    if (!expectedSecret || payload.secret !== expectedSecret) return json_({ ok: false, error: "Unauthorized." });

    if (payload.action === "read") return json_({ ok: true, assignments: readAssignments_() });
    if (payload.action === "initialize") return json_({ ok: true, assignments: initialize_(payload) });
    if (payload.action === "set") return json_({ ok: true, assignments: setAssignment_(payload) });
    if (payload.action === "batch") return json_({ ok: true, assignments: setAssignments_(payload) });
    return json_({ ok: false, error: "Unknown action." });
  } catch (error) {
    return json_({ ok: false, error: String(error && error.message ? error.message : error) });
  }
}

function doGet() {
  return json_({ ok: false, error: "POST required." });
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function dataSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(ROTA_DATA_TAB);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(ROTA_DATA_TAB);
    sheet.getRange(1, 1, 1, 5).setValues([["Date", "Employee ID", "Team Member", "Team", "Shift"]]);
    sheet.setFrozenRows(1);
  }
  sheet.getRange("A:A").setNumberFormat("@");
  return sheet;
}

function readRows_() {
  const sheet = dataSheet_();
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getDisplayValues();
}

function rowKey_(row) {
  const date = String(row[0]).trim();
  const employeeId = Number(row[1]);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && employeeId >= 1 && employeeId <= 21 ? `${date}_${employeeId}` : "";
}

function readAssignments_() {
  const assignments = {};
  readRows_().forEach(function (row) {
    const key = rowKey_(row);
    const code = String(row[4]).trim();
    if (key && ROTA_SHIFT_CODES.has(code)) assignments[key] = code;
  });
  return assignments;
}

function initialize_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const existing = readAssignments_();
    if (Object.keys(existing).length) return existing;

    const assignments = payload.assignments;
    if (!assignments || typeof assignments !== "object" || Array.isArray(assignments)) throw new Error("Invalid initial rota data.");
    const people = {};
    (Array.isArray(payload.people) ? payload.people : []).forEach(function (person) {
      if (person && Number.isInteger(person.id)) people[person.id] = person;
    });

    const rows = [];
    Object.keys(assignments).forEach(function (key) {
      const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,2})$/.exec(key);
      const code = assignments[key];
      if (!match || Number(match[2]) < 1 || Number(match[2]) > 21 || !ROTA_SHIFT_CODES.has(code)) return;
      const person = people[Number(match[2])] || {};
      rows.push([match[1], Number(match[2]), person.name || "", person.team || "", code]);
    });
    if (rows.length) dataSheet_().getRange(2, 1, rows.length, 5).setValues(rows);
    return readAssignments_();
  } finally {
    lock.releaseLock();
  }
}

function setAssignment_(payload) {
  const key = String(payload.key || "");
  const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,2})$/.exec(key);
  const code = String(payload.shiftCode || "");
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 21 || !ROTA_SHIFT_CODES.has(code)) throw new Error("Invalid shift update.");

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = dataSheet_();
    const rows = readRows_();
    const index = rows.findIndex(function (row) { return rowKey_(row) === key; });
    const personId = Number(match[2]);
    const row = [match[1], personId, String(payload.name || "").slice(0, 80), payload.team === "Support" || payload.team === "Development" ? payload.team : "", code];
    if (index >= 0) sheet.getRange(index + 2, 1, 1, 5).setValues([row]);
    else sheet.appendRow(row);
    return readAssignments_();
  } finally {
    lock.releaseLock();
  }
}

function setAssignments_(payload) {
  const assignments = payload.assignments;
  if (!assignments || typeof assignments !== "object" || Array.isArray(assignments)) throw new Error("Invalid bulk rota data.");

  const people = {};
  (Array.isArray(payload.people) ? payload.people : []).forEach(function (person) {
    if (person && Number.isInteger(person.id)) people[person.id] = person;
  });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = dataSheet_();
    const rows = readRows_().map(function (row) { return row.slice(); });
    const rowIndexes = {};
    rows.forEach(function (row, index) {
      const key = rowKey_(row);
      if (key) rowIndexes[key] = index;
    });

    Object.keys(assignments).forEach(function (key) {
      const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,2})$/.exec(key);
      const code = assignments[key];
      const personId = match ? Number(match[2]) : 0;
      if (!match || personId < 1 || personId > 21 || !ROTA_SHIFT_CODES.has(code)) throw new Error("Invalid bulk rota entry.");

      const person = people[personId] || {};
      const existingIndex = rowIndexes[key];
      const existing = existingIndex === undefined ? null : rows[existingIndex];
      const row = [
        match[1],
        personId,
        String(person.name || (existing && existing[2]) || "").slice(0, 80),
        person.team === "Support" || person.team === "Development" ? person.team : (existing && existing[3]) || "",
        code,
      ];

      if (existingIndex === undefined) {
        rowIndexes[key] = rows.length;
        rows.push(row);
      } else {
        rows[existingIndex] = row;
      }
    });

    if (rows.length) sheet.getRange(2, 1, rows.length, 5).setValues(rows);
    return readAssignments_();
  } finally {
    lock.releaseLock();
  }
}
