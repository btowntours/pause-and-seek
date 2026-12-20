// Pause & Seek: Google Apps Script backend.
// Paste this whole file into an Apps Script project (script.google.com > New project, or the Sheet's
// Extensions > Apps Script), replacing what's there,
// then Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone.
// See docs/BACKEND.md.
//
// GET  ?tab=caches       Caches tab as CSV (private and archived rows left out)
// GET  ?tab=leaderboard  points per player as JSON
// POST {form: 'log' | 'hide' | 'report' | 'points', ...}  adds a row to Logs, Hides, Reports or Points

// The Pause & Seek Sheet. Opening it by id lets this run as a bound or a standalone script.
const SHEET_ID = '1PeFec1d0bRGq3RHRz1xXFgWUootGqqBYo-WK4d4PBsQ';
const book = () => SpreadsheetApp.openById(SHEET_ID);

const TABS = {log: 'Logs', hide: 'Hides', report: 'Reports', points: 'Points'};
const PHOTO_FOLDER = 'Pause & Seek photos';
const FTF_POINTS = 25; // first to find bonus, same as js/points.js

function doGet(e) {
  const tab = (e && e.parameter.tab) || 'caches';
  if (tab === 'leaderboard') return json(leaderboard());
  const rows = book().getSheetByName('Caches').getDataRange().getDisplayValues();
  const head = rows[0], st = head.indexOf('status');
  const keep = rows.filter((r, i) => i === 0 || (r[0] && r[st] !== 'private' && r[st] !== 'archived'));
  const csv = keep.map(r => r.map(v => /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n');
  return ContentService.createTextOutput(csv).setMimeType(ContentService.MimeType.CSV);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rec = JSON.parse(e.postData.contents);
    const name = TABS[rec.form];
    if (!name) return json({ok: false, error: 'unknown form'});
    delete rec.form;
    const ss = book();
    // Photos arrive as {name, type, data: base64}; save them to Drive and keep the link.
    for (const k of Object.keys(rec)) if (rec[k] && typeof rec[k] === 'object' && rec[k].data) rec[k] = savePhoto(rec[k], rec);
    const out = {ok: true};
    if (name === 'Logs' && rec.logType === 'Found it') {
      rec.firstToFind = !alreadyFound(ss, rec.cacheId);
      if (rec.firstToFind) {
        append(ss.getSheetByName('Points'), {submittedAt: rec.submittedAt, player: rec.player, device: rec.device, kind: 'ftf', ref: rec.cacheId, pts: FTF_POINTS, note: 'First to find ' + rec.cacheId});
        out.firstToFind = FTF_POINTS;
      }
    }
    append(ss.getSheetByName(name), rec);
    if (rec.player && rec.device) claimPoints(ss, rec.device, rec.player);
    return json(out);
  } catch (err) {
    return json({ok: false, error: String(err)});
  } finally {
    lock.releaseLock();
  }
}

// Adds one row, matching keys to the header. New keys get a new column.
function append(sheet, rec) {
  let head = sheet.getLastColumn() ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : [];
  const extra = Object.keys(rec).filter(k => !head.includes(k));
  if (extra.length) { sheet.getRange(1, head.length + 1, 1, extra.length).setValues([extra]); head = head.concat(extra); }
  sheet.appendRow(head.map(k => {
    const v = rec[k];
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    if (typeof v === 'string' && /^[=+\-@]/.test(v) && isNaN(Number(v))) return "'" + v; // no formulas from players
    return v;
  }));
}

function alreadyFound(ss, cacheId) {
  const rows = ss.getSheetByName('Logs').getDataRange().getValues(), h = rows[0];
  const c = h.indexOf('cacheId'), t = h.indexOf('logType');
  return rows.slice(1).some(r => r[c] === cacheId && r[t] === 'Found it');
}

// Points rows sent before the player typed their name carry only the device id; fill the name in.
function claimPoints(ss, device, player) {
  const sh = ss.getSheetByName('Points'), rows = sh.getDataRange().getValues(), h = rows[0];
  const p = h.indexOf('player'), d = h.indexOf('device');
  for (let i = 1; i < rows.length; i++) if (rows[i][d] === device && !rows[i][p]) sh.getRange(i + 1, p + 1).setValue(player);
}

function savePhoto(ph, rec) {
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
  const who = rec.player || rec.hider || 'player';
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(ph.data), ph.type || 'image/jpeg', who + ' - ' + (rec.cacheId || rec.name || '') + ' - ' + ph.name));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return 'https://drive.google.com/file/d/' + file.getId() + '/view';
}

function leaderboard() {
  const rows = book().getSheetByName('Points').getDataRange().getValues(), h = rows[0];
  const p = h.indexOf('player'), pts = h.indexOf('pts'), tot = {};
  for (const r of rows.slice(1)) if (r[p]) tot[r[p]] = (tot[r[p]] || 0) + Number(r[pts] || 0);
  return Object.entries(tot).map(([player, points]) => ({player, points})).sort((a, b) => b.points - a.points);
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Run this once from the editor (pick "setup" and press Run) to give the script its Drive and Sheets permissions.
function setup() {
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  if (!it.hasNext()) DriveApp.createFolder(PHOTO_FOLDER);
  Logger.log('Ready: ' + book().getName());
}
