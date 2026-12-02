const ROTA_DATA_TAB = "MyRota Data";
const TEAM_DATA_TAB = "MyRota Team";
const DEVELOPMENT_TEAM_DATA_TAB = "MyRota Team_DEVELOPMENT";
const SCREEN_SHARE_DATA_TAB = "MyRota ScreenShare";
const ROTA_SECRET_PROPERTY = "MYROTA_API_SECRET";
const TEAM_SPLIT_PROPERTY = "MYROTA_TEAM_SPLIT_V1";
const SCREEN_SHARE_SEEDED_PROPERTY = "MYROTA_SCREEN_SHARE_SEEDED";
const MAX_EMPLOYEE_ID = 999;
const ROTA_SHIFT_CODES = new Set(["A", "B", "C", "PL", "RH", "CH", "HD", "WS", "W"]);
const SCREEN_SHARE_ROTATION = ["Prasanna", "Srinivas Raju", "Vishnu Priya", "Arun", "Akash", "Siddharth", "Shantanu", "Mukul", "Riya", "Chandra", "Ashutosh", "Komali", "Arif", "Tasavvur", "Deep Shikha", "Piyush", "Sourav Singh", "Deepthi", "Atul", "Ashraf"];

function doPost(event) {
  try {
    const payload = JSON.parse(event.postData.contents || "{}");
    const expectedSecret = PropertiesService.getScriptProperties().getProperty(ROTA_SECRET_PROPERTY);
    if (!expectedSecret || payload.secret !== expectedSecret) return json_({ ok: false, error: "Unauthorized." });

    if (payload.action === "read") return json_({ ok: true, assignments: readAssignments_(), screenShares: readScreenShareAssignments_() });
    if (payload.action === "initialize") return json_({ ok: true, assignments: initialize_(payload) });
    if (payload.action === "set") {
      setAssignment_(payload);
      return json_({ ok: true });
    }
    if (payload.action === "batch") {
      setAssignments_(payload);
      return json_({ ok: true });
    }
    if (payload.action === "clear") {
      clearAssignments_(payload);
      return json_({ ok: true });
    }
    if (payload.action === "team-read") return json_({ ok: true, ...readTeamStateAction_() });
    if (payload.action === "team-initialize") return json_({ ok: true, ...initializeTeam_(payload) });
    if (payload.action === "team-save") return json_({ ok: true, ...saveTeam_(payload) });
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

function teamSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(TEAM_DATA_TAB);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(TEAM_DATA_TAB);
    sheet.getRange(1, 1, 1, 5).setValues([["Employee ID", "Team Member", "Team", "Initialized", "Next Employee ID"]]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function developmentTeamSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(DEVELOPMENT_TEAM_DATA_TAB);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(DEVELOPMENT_TEAM_DATA_TAB);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 3).setValues([["Employee ID", "Team Member", "Team"]]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function screenShareSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(SCREEN_SHARE_DATA_TAB);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(SCREEN_SHARE_DATA_TAB);
    sheet.getRange(1, 1, 1, 2).setValues([["Date", "Presenter"]]);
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
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && employeeId >= 1 && employeeId <= MAX_EMPLOYEE_ID ? `${date}_${employeeId}` : "";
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

function readScreenShareAssignments_() {
  const sheet = screenShareSheet_();
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty(SCREEN_SHARE_SEEDED_PROPERTY) !== "true") {
    if (sheet.getLastRow() < 2) {
      const rotation = SCREEN_SHARE_ROTATION;
      const startIndex = rotation.indexOf("Arif");
      const start = new Date(Date.UTC(2026, 11, 1));
      const end = new Date(Date.UTC(2027, 11, 31));
      const rows = [];
      let weekdayOffset = 0;
      for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
        const weekday = date.getUTCDay();
        if (weekday === 0 || weekday === 6) continue;
        const presenterIndex = (startIndex + weekdayOffset) % rotation.length;
        rows.push([Utilities.formatDate(date, "UTC", "yyyy-MM-dd"), rotation[presenterIndex]]);
        weekdayOffset += 1;
      }
      if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);
    }
    properties.setProperty(SCREEN_SHARE_SEEDED_PROPERTY, "true");
  }

  const lastRow = sheet.getLastRow();
  const screenShares = {};
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues().forEach(function (row) {
      const date = String(row[0] || "").trim();
      const presenter = String(row[1] || "").trim().slice(0, 80);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && presenter) screenShares[date] = presenter;
    });
  }
  return screenShares;
}

function validAssignments_(assignments) {
  if (!assignments || typeof assignments !== "object" || Array.isArray(assignments)) throw new Error("Invalid rota assignments.");
  Object.keys(assignments).forEach(function (key) {
    const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/.exec(key);
    const employeeId = match ? Number(match[2]) : 0;
    if (!match || employeeId < 1 || employeeId > MAX_EMPLOYEE_ID || !ROTA_SHIFT_CODES.has(assignments[key])) throw new Error("Invalid rota entry.");
  });
  return assignments;
}

function peopleById_(people) {
  const result = {};
  (Array.isArray(people) ? people : []).forEach(function (person) {
    if (person && Number.isInteger(person.id) && person.id >= 1 && person.id <= MAX_EMPLOYEE_ID) result[person.id] = person;
  });
  return result;
}

function initialize_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const existing = readAssignments_();
    if (Object.keys(existing).length) return existing;

    const assignments = validAssignments_(payload.assignments);
    const people = peopleById_(payload.people);
    const rows = [];
    Object.keys(assignments).forEach(function (key) {
      const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/.exec(key);
      const person = people[Number(match[2])] || {};
      rows.push([match[1], Number(match[2]), person.name || "", person.team || "", assignments[key]]);
    });
    if (rows.length) dataSheet_().getRange(2, 1, rows.length, 5).setValues(rows);
    return readAssignments_();
  } finally {
    lock.releaseLock();
  }
}

function setAssignment_(payload) {
  const key = String(payload.key || "");
  const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/.exec(key);
  const code = String(payload.shiftCode || "");
  if (!match || Number(match[2]) < 1 || Number(match[2]) > MAX_EMPLOYEE_ID || !ROTA_SHIFT_CODES.has(code)) throw new Error("Invalid shift update.");

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = dataSheet_();
    const lastRow = sheet.getLastRow();
    const personId = Number(match[2]);
    const row = [match[1], personId, String(payload.name || "").slice(0, 80), payload.team === "Support" || payload.team === "Development" ? payload.team : "", code];
    let targetRow = 0;
    if (lastRow >= 2) {
      const existingRows = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
      existingRows.forEach(function (existing, index) {
        if (String(existing[0]).trim() === match[1] && Number(existing[1]) === personId) targetRow = index + 2;
      });
    }
    if (targetRow) sheet.getRange(targetRow, 1, 1, 5).setValues([row]);
    else sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}

function setAssignmentsLocked_(payload) {
  const assignments = validAssignments_(payload.assignments);
  const people = peopleById_(payload.people);
  const sheet = dataSheet_();
  const rows = readRows_().map(function (row) { return row.slice(); });
  const rowIndexes = {};
  rows.forEach(function (row, index) {
    const key = rowKey_(row);
    if (key) rowIndexes[key] = index;
  });

  Object.keys(assignments).forEach(function (key) {
    const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/.exec(key);
    const personId = Number(match[2]);
    const person = people[personId] || {};
    const existingIndex = rowIndexes[key];
    const existing = existingIndex === undefined ? null : rows[existingIndex];
    const row = [
      match[1],
      personId,
      String(person.name || (existing && existing[2]) || "").slice(0, 80),
      person.team === "Support" || person.team === "Development" ? person.team : (existing && existing[3]) || "",
      assignments[key],
    ];

    if (existingIndex === undefined) {
      rowIndexes[key] = rows.length;
      rows.push(row);
    } else {
      rows[existingIndex] = row;
    }
  });

  if (rows.length) sheet.getRange(2, 1, rows.length, 5).setValues(rows);
}

function setAssignments_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    setAssignmentsLocked_(payload);
  } finally {
    lock.releaseLock();
  }
}

function clearAssignments_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = dataSheet_();
    const lastRow = sheet.getLastRow();
    if (payload.confirm === "clear-all") {
      if (payload.keys !== undefined) throw new Error("Clear all does not accept selected keys.");
      if (lastRow >= 2) sheet.getRange(2, 1, lastRow - 1, 5).clearContent();
    return {};
    }

    if (payload.confirm !== "clear-selected" || !Array.isArray(payload.keys) || payload.keys.length > MAX_EMPLOYEE_ID * 31) {
      throw new Error("Invalid clear request.");
    }
    const selectedKeys = {};
    payload.keys.forEach(function (key) {
      const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/.exec(String(key));
      const employeeId = match ? Number(match[2]) : 0;
      if (!match || employeeId < 1 || employeeId > MAX_EMPLOYEE_ID) throw new Error("Invalid rota key.");
      selectedKeys[key] = true;
    });
    if (lastRow >= 2) {
      const rows = readRows_();
      const remainingRows = rows.filter(function (row) { return !selectedKeys[rowKey_(row)]; });
      if (remainingRows.length !== rows.length) {
        sheet.getRange(2, 1, lastRow - 1, 5).clearContent();
        if (remainingRows.length) sheet.getRange(2, 1, remainingRows.length, 5).setValues(remainingRows);
      }
    }
      return {};
  } finally {
    lock.releaseLock();
  }
}

function readTeamMembersFromSheet_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const members = [];
  sheet.getRange(2, 1, lastRow - 1, 3).getDisplayValues().forEach(function (row) {
    const id = Number(row[0]);
    const name = String(row[1] || "").trim().slice(0, 80);
    const team = String(row[2] || "").trim();
    if (Number.isInteger(id) && id >= 1 && id <= MAX_EMPLOYEE_ID && name && (team === "Support" || team === "Development")) members.push({ id: id, name: name, team: team });
  });
  return members;
}

function migrateTeamRosterUnlocked_() {
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty(TEAM_SPLIT_PROPERTY) === "true") return;

  const supportSheet = teamSheet_();
  const developmentSheet = developmentTeamSheet_();
  const existingDevelopmentIds = {};
  readTeamMembersFromSheet_(developmentSheet).forEach(function (member) { existingDevelopmentIds[member.id] = true; });

  const lastRow = supportSheet.getLastRow();
  const currentRows = lastRow >= 2 ? supportSheet.getRange(2, 1, lastRow - 1, 3).getValues() : [];
  const developmentRows = [];
  currentRows.forEach(function (row) {
    const id = Number(row[0]);
    const name = String(row[1] || "").trim();
    const team = String(row[2] || "").trim();
    if (team === "Development" && Number.isInteger(id) && id >= 1 && id <= MAX_EMPLOYEE_ID && name && !existingDevelopmentIds[id]) {
      developmentRows.push([id, name.slice(0, 80), "Development"]);
      existingDevelopmentIds[id] = true;
    }
  });
  if (developmentRows.length) developmentSheet.getRange(developmentSheet.getLastRow() + 1, 1, developmentRows.length, 3).setValues(developmentRows);

  const supportRows = currentRows.filter(function (row) { return String(row[2] || "").trim() !== "Development"; });
  if (supportRows.length !== currentRows.length) {
    supportSheet.getRange(2, 1, lastRow - 1, 3).clearContent();
    if (supportRows.length) supportSheet.getRange(2, 1, supportRows.length, 3).setValues(supportRows);
  }
  properties.setProperty(TEAM_SPLIT_PROPERTY, "true");
}

function readTeamStateAction_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    migrateTeamRosterUnlocked_();
    return readTeamState_();
  } finally {
    lock.releaseLock();
  }
}

function readTeamState_() {
  const sheet = teamSheet_();
  const members = readTeamMembersFromSheet_(sheet).filter(function (member) { return member.team === "Support"; })
    .concat(readTeamMembersFromSheet_(developmentTeamSheet_()).filter(function (member) { return member.team === "Development"; }));
  const storedNextId = Number(sheet.getRange("E2").getValue());
  const largestId = members.reduce(function (largest, member) { return Math.max(largest, member.id); }, 21);
  const nextId = Number.isInteger(storedNextId) && storedNextId >= largestId + 1 && storedNextId <= MAX_EMPLOYEE_ID + 1 ? storedNextId : Math.min(MAX_EMPLOYEE_ID + 1, largestId + 1);
  const initialized = sheet.getRange("D2").getValue() === true || String(sheet.getRange("D2").getValue()).toLowerCase() === "true";
  return { members: members, nextId: nextId, initialized: initialized };
}

function validateMembers_(value, nextId) {
  if (!Array.isArray(value) || value.length > MAX_EMPLOYEE_ID) throw new Error("Invalid team roster.");
  const ids = {};
  const names = {};
  let largestId = 21;
  value.forEach(function (member) {
    if (!member || !Number.isInteger(member.id) || member.id < 1 || member.id > MAX_EMPLOYEE_ID) throw new Error("Invalid team member ID.");
    const name = String(member.name || "").trim();
    const team = String(member.team || "");
    const normalizedName = name.toLowerCase();
    if (!name || name.length > 80 || (team !== "Support" && team !== "Development") || ids[member.id] || names[normalizedName]) throw new Error("Invalid or duplicate team member.");
    ids[member.id] = true;
    names[normalizedName] = true;
    largestId = Math.max(largestId, member.id);
  });
  if (!Number.isInteger(nextId) || nextId < largestId + 1 || nextId > MAX_EMPLOYEE_ID + 1) throw new Error("Invalid next team member ID.");
  return value.map(function (member) { return { id: member.id, name: String(member.name).trim().slice(0, 80), team: member.team }; });
}

function saveTeamUnlocked_(members, nextId) {
  const sheet = teamSheet_();
  const developmentSheet = developmentTeamSheet_();
  const supportMembers = members.filter(function (member) { return member.team === "Support"; });
  const developmentMembers = members.filter(function (member) { return member.team === "Development"; });
  [sheet, developmentSheet].forEach(function (rosterSheet) {
    const lastRow = rosterSheet.getLastRow();
    if (lastRow >= 2) rosterSheet.getRange(2, 1, lastRow - 1, 3).clearContent();
  });
  if (supportMembers.length) sheet.getRange(2, 1, supportMembers.length, 3).setValues(supportMembers.map(function (member) { return [member.id, member.name, member.team]; }));
  if (developmentMembers.length) developmentSheet.getRange(2, 1, developmentMembers.length, 3).setValues(developmentMembers.map(function (member) { return [member.id, member.name, member.team]; }));
  sheet.getRange("D2:E2").setValues([[true, nextId]]);
  syncAssignmentPeople_(members);
  return { members: members, nextId: nextId, initialized: true };
}

function syncAssignmentPeople_(members) {
  const people = peopleById_(members);
  const rows = readRows_();
  if (!rows.length) return;
  const updatedRows = rows.map(function (row) {
    if (!rowKey_(row)) return row;
    const personId = Number(row[1]);
    const person = people[personId];
    return person ? [row[0], personId, person.name, person.team, row[4]] : row;
  });
  dataSheet_().getRange(2, 1, updatedRows.length, 5).setValues(updatedRows);
}

function initializeTeam_(payload) {
  const members = validateMembers_(payload.members, Number(payload.nextId));
  const assignments = validAssignments_(payload.assignments || {});
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    migrateTeamRosterUnlocked_();
    const existing = readTeamState_();
    if (existing.initialized) return { ...existing, created: false };
    const saved = saveTeamUnlocked_(members, Number(payload.nextId));
    if (Object.keys(assignments).length) setAssignmentsLocked_({ assignments: assignments, people: members });
    return { ...saved, created: true };
  } finally {
    lock.releaseLock();
  }
}

function saveTeam_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    migrateTeamRosterUnlocked_();
    const current = readTeamState_();
    const largestId = Array.isArray(payload.members) ? payload.members.reduce(function (largest, member) { return Math.max(largest, Number(member && member.id) || 0); }, 21) : 21;
    const nextId = Math.max(Number(payload.nextId) || 22, current.nextId, largestId + 1);
    const members = validateMembers_(payload.members, nextId);
    return saveTeamUnlocked_(members, nextId);
  } finally {
    lock.releaseLock();
  }
}
