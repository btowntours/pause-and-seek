// Pause & Seek: Google Apps Script backend.
// Paste this whole file into the Apps Script project, replacing what's there, save, then
// Deploy > Manage deployments > pencil > Version: New version > Deploy (the /exec URL stays the same).
// See docs/BACKEND.md.
//
// This file is public (it's in the site's GitHub repo), so it holds NO secrets. Exact cache spots,
// hint text and the weekly hidden word live only in the Sheet. The script hands a player only what
// they have earned: a hint they paid for, or everything once they've logged a find.
//
// GET  ?tab=state&device=D&page=P  everything a page needs, as JSON: public cache list, this browser's
//                                  points and earned hints, and the hidden word if it's on page P
// GET  ?tab=caches                 public cache list as CSV (secret columns left out)
//                                  (on a cache page, also that cache's logs, newest first)
// GET  ?tab=collect&device=D&id=I  the Completionist game: its caches (words only), what this browser has
//                                  bought and found, and who found cache I (photos only once earned)
// GET  ?tab=scav&device=D&id=I     the Scavenger Hunt: this week's list, what this browser has found, and
//                                  other players' photos of item I (only once this browser has found it)
// GET  ?tab=leaderboard&player=N   the leaderboards (points earned, by week, month, year and so on), and N's own places
// GET  ?tab=fame                   the photo hall of fame (proof photos a reviewer picked to keep)
// GET  ?tab=review&since=ISO       logs and reports since a time, for the daily photo check
// GET  ?tab=photo&id=DRIVE_ID      one proof photo as base64, only if a log links to it (daily photo check)
// POST {form: 'log' | 'hide' | 'report' | 'flag' | 'fame' | 'hint' | 'answer' | 'restore' |
//             'ccoord' | 'cphotos' | 'cfind' | 'scav', device, ...}   (c... is the Completionist game)

// The Pause & Seek Sheet. Opening it by id lets this run as a bound or a standalone script.
const SHEET_ID = '1db-470lJ-rZiomts2mjizsqmLCbrutSIXek7geh77ow';
const book = () => SpreadsheetApp.openById(SHEET_ID);
const PHOTO_FOLDER = 'Pause & Seek photos';

// ---- points (keep in step with js/points.js) ----
const HINTS = [{key: 'region', label: 'Region', cost: 5}, {key: 'town', label: 'Town', cost: 10},
               {key: 'square', label: 'Neighborhood', cost: 20}, {key: 'exact', label: 'Exact', cost: 40}];
const FIND_BASE = 20, FIND_PER_STAR = 10, FTF_POINTS = 25, HIDE_POINTS = 50, WORD_POINTS = 15;
const UNLOCK_FINDS = 2;
// Completionist game: no pictures, a description only. Each step costs points and gets closer.
// Steps with r are a circle (metres) around a point nudged off the real spot; then the 100 m square; then 10 m.
const COORDS = [{label: 'Within a mile', cost: 5, r: 1609}, {label: 'Within a quarter mile', cost: 10, r: 402},
                {label: '330 ft square', cost: 20, sq: 100}, {label: '33 ft address', cost: 40, sq: 10}];
// Scavenger Hunt: points by level. The first SCAV_FIRST finders of each thing get double; the whole list pays SCAV_ALL more.
const SCAV_PTS = {'Gimme': 5, 'Look around': 10, 'Tricky': 20, 'Good luck': 50}, SCAV_FIRST = 100, SCAV_ALL = 50;
const PHOTOS_COST = 15, WORD_FIND = 1; // seeing other players' photos; a find on the player's word alone
// Player names: the first browser to use a name owns it (Players tab). That browser gets a save code
// once ("Sweaty Pelican 42"); the Sheet keeps only a hash of it. Name + save code moves the name to a new
// browser. Lose the code and the name is gone: there's no recovery. Staff names and their secret codes
// live in the Staff tab; a staff member types their code into Settings, and it works from any browser.
const SAVE_TRIES = [10, 3600]; // wrong save codes allowed per name, per hour

// ---- what the public never gets ----
// Photohunt rows: the spot and everything the hint ladder unlocks. Every row: the Mystery answer hash.
const HUNT_SECRET = ['x', 'y', 'radius', 'region', 'town', 'area', 'clue', 'hint', 'note', 'answerHash'];
const ALWAYS_SECRET = ['answerHash'];

// ---- checks ----
const TYPES = ['Photohunt', 'Traditional', 'Multi', 'Mystery', 'Virtual', 'Letterbox', 'Dress Code'];
const LOG_TYPES = ['Found it', "Didn't find it", 'Note'];
const REPORT_REASONS = ['Story spoiler', 'Nudity or hate symbols', "Someone's personal info", "Can't be reached in free roam", 'Spot or hints look wrong', 'Something else'];
const FLAG_REASONS = ['Wrong photo', 'Spoiler', 'Rude', 'Something else'];
const MAX_PHOTO_BYTES = 500 * 1024; // the site shrinks photos to about 300 KB; this leaves room
// Photo policy: proof photos are deleted a year after the log (the log, the find and the points stay
// forever). Photos a reviewer puts in the hall of fame (Logs column "fame") are kept.
const PHOTO_DAYS = 365;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// how many sends one browser gets in a window: [count, seconds]
const RATE = {log: [10, 600], hide: [5, 600], report: [10, 600], flag: [20, 600], fame: [60, 600], hint: [30, 600], answer: [30, 3600], restore: [10, 3600],
  ccoord: [40, 600], cphotos: [30, 600], cfind: [80, 600], scav: [30, 600]};

// ---- hidden word: one row per week in the "Hidden words" tab (word, page, selector, how). ----
// Row 2 is the week starting Monday 2026-12-21 7:41 AM Indianapolis, row 3 the next week, and so on.
// When the list runs out it starts again from the top.
const WORD_START = Date.UTC(2026, 11, 21, 12, 41), WEEK = 7 * 24 * 3600 * 1000;

const AX = -16400, AY = 16400; // Leonida address grid origin (js/geo.js)

// =====================================================================================

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    const ss = book();
    if (p.tab === 'leaderboard') return json(leaderboard(ss, str(p.player, 30)));
    if (p.tab === 'state') {
      const caches = readCaches(ss);
      const out = {caches: caches.map(publicCache)};
      if (okDevice(p.device)) out.me = me(ss, p.device, caches);
      const w = weekWord(ss);
      if (w && p.page && samePage(w.page, p.page)) out.word = {word: w.word, selector: w.selector, how: w.how};
      const onCache = /^cache\.html\?(.*&)?id=([^&]+)/.exec(String(p.page || ''));
      const cid = onCache && decodeURIComponent(onCache[2]);
      if (cid) out.logs = caches.some(c => c.id === cid) ? publicLogs(ss, cid, p.device) : [];
      return json(out);
    }
    if (p.tab === 'collect') return json(collectState(ss, p.device, String(p.id || '')));
    if (p.tab === 'scav') return json(scavState(ss, p.device, String(p.id || '')));
    if (p.tab === 'fame') return json({fame: fame(ss)});
    if (p.tab === 'review') return json(review(ss, p.since));
    if (p.tab === 'photo') return json(photoFor(ss, String(p.id || '')));
    // default: the public cache list as CSV
    const rows = readCaches(ss).map(publicCache);
    const head = [];
    rows.forEach(r => Object.keys(r).forEach(k => { if (!head.includes(k)) head.push(k); }));
    const q = v => { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const csv = [head.join(',')].concat(rows.map(r => head.map(k => q(r[k])).join(','))).join('\n');
    return ContentService.createTextOutput(csv).setMimeType(ContentService.MimeType.CSV);
  } catch (err) {
    return json({ok: false, error: String(err)});
  }
}

function doPost(e) {
  let rec;
  try { rec = JSON.parse(e.postData.contents); } catch (err) { return json({ok: false, error: 'Bad request.'}); }
  const form = rec && rec.form;
  if (form === 'points') return json({ok: false, error: 'This page is out of date. Refresh it and try again.'});
  if (!RATE[form]) return json({ok: false, error: 'Unknown form.'});
  if (!okDevice(rec.device)) return json({ok: false, error: 'Refresh the page and try again.'});
  if (!rateOk(form, rec.device)) return json({ok: false, error: 'Too many tries. Give it a few minutes.'});

  // One send at a time, so two players can't both be first to find, and points can't be spent twice.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return json({ok: false, error: 'The site is busy. Try again in a moment.'});
  try {
    const ss = book();
    const out = ({log: postLog, hide: postHide, report: postReport, flag: postFlag, fame: postFame, hint: postHint, answer: postAnswer, restore: postRestore,
      ccoord: postCoord, cphotos: postPhotos, cfind: postFind, scav: postScav})[form](ss, rec);
    // A new name hands back its save code, once. A save code from another browser hands back that
    // player's browser id, so this browser carries on with their points and hints.
    if (out.ok && rec.newSaveCode) out.saveCode = rec.newSaveCode;
    if (out.ok && rec.adoptDevice) out.adoptDevice = rec.adoptDevice;
    if (out.ok && form !== 'answer') out.me = me(ss, rec.device, readCaches(ss));
    if (out.ok && /^c(coord|photos|find)$/.test(form)) out.collect = collectState(ss, rec.device, String(rec.itemId || ''), true);
    if (out.ok && form === 'scav') out.scav = scavState(ss, rec.device, String(rec.itemId || ''));
    // Once a day, the first send of the day also clears out proof photos older than a year.
    try { if (form === 'log' || form === 'cfind' || form === 'scav' || form === 'report' || form === 'flag') dailyCleanup(ss); } catch (e) {}
    return json(out);
  } catch (err) {
    if (err && err.player) return json({ok: false, error: err.message});
    return json({ok: false, error: 'Something went wrong on our side. Try again in a moment.'});
  } finally {
    lock.releaseLock();
  }
}

// ---- forms ----

function postLog(ss, rec) {
  const caches = readCaches(ss), c = caches.find(k => k.id === rec.cacheId && k.status === 'published');
  if (!c) fail('That cache isn\'t open for logs.');
  const logType = pick(rec.logType, LOG_TYPES, 'log type');
  const player = name(rec.player);
  claim(ss, rec, player);
  const text = str(rec.text, 2000), word = str(rec.hiddenWord, 30).toUpperCase().replace(/[^A-Z]/g, '');
  const logs = table(ss, 'Logs').rows;
  const out = {ok: true, earned: {}};
  let photo = '';
  if (logType === 'Found it') {
    if (!rec.proofPhoto) fail('A proof photo is needed for a find.');
    const mine = logs.some(r => r.cacheId === c.id && r.logType === 'Found it' && (r.device === rec.device || lower(r.player) === lower(player)));
    if (mine) fail('You\'ve already logged a find on this cache.');
  }
  if (rec.proofPhoto) photo = savePhoto(checkPhoto(rec.proofPhoto), player + ' - ' + c.id);
  const now = new Date().toISOString();
  const row = {submittedAt: now, cacheId: c.id, logType, player, hiddenWord: word, text, proofPhoto: photo, firstToFind: false, device: rec.device};
  const pts = table(ss, 'Points');
  if (logType === 'Found it') {
    row.firstToFind = !logs.some(r => r.cacheId === c.id && r.logType === 'Found it' && String(r.approved).toLowerCase() !== 'no');
    const v = findValue(c);
    addPoints(pts, {player, device: rec.device, kind: 'find', ref: c.id, pts: v, note: 'Found ' + c.name});
    out.earned.find = v;
    if (row.firstToFind) {
      addPoints(pts, {player, device: rec.device, kind: 'ftf', ref: c.id, pts: FTF_POINTS, note: 'First to find ' + c.name});
      out.earned.ftf = FTF_POINTS; out.firstToFind = FTF_POINTS;
    }
  }
  // Hidden word: checked here, never in the browser. Once a week per browser and per player name.
  const w = weekWord(ss);
  if (word && w) {
    if (word !== w.word) out.word = 'wrong';
    else if (pts.rows.some(r => r.kind === 'word' && r.ref === w.week && (r.device === rec.device || lower(r.player) === lower(player)))) out.word = 'already';
    else { addPoints(pts, {player, device: rec.device, kind: 'word', ref: w.week, pts: WORD_POINTS, note: 'Found the hidden word (week of ' + w.week + ')'}); out.word = 'ok'; out.earned.word = WORD_POINTS; }
  }
  append(table(ss, 'Logs').sh, row);
  claimPoints(ss, rec.device, player);
  return out;
}

function postHide(ss, rec) {
  const caches = readCaches(ss);
  const hider = name(rec.hider);
  const staff = claim(ss, rec, hider);
  const cacheName = str(rec.name, 60); if (!cacheName) fail('Give the cache a name.');
  const type = pick(rec.type, TYPES, 'cache type');
  const difficulty = stars(rec.difficulty, 'difficulty'), terrain = stars(rec.terrain, 'terrain');
  const x = Number(rec.x), y = Number(rec.y);
  if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 16400 || Math.abs(y) > 16400) fail('Put a pin on the map.');
  let radius = '';
  if (rec.radius != null && rec.radius !== '') { radius = Number(rec.radius); if (!(radius >= 10 && radius <= 1000)) fail('That search circle size isn\'t allowed.'); }
  if (!rec.spotPhoto) fail('A spot photo is needed.');
  if (!(rec.checks && rec.checks.freeRoam && rec.checks.noSpoilers)) fail('Tick the spoiler and free-roam boxes.');
  // Find two of a type before hiding one (types with fewer than two listed caches stay open).
  const listed = caches.filter(c => c.type === type && c.status === 'published').length;
  if (listed >= UNLOCK_FINDS && !staff) {
    const ids = table(ss, 'Points').rows.filter(r => r.kind === 'find' && r.device === rec.device).map(r => r.ref);
    const n = caches.filter(c => c.type === type && ids.includes(c.id)).length;
    if (n < UNLOCK_FINDS) fail('Find ' + (UNLOCK_FINDS - n) + ' more ' + type + ' caches before you hide one.');
  }
  const near = nearest({x, y}, caches);
  const tag = hider + ' - ' + cacheName;
  const row = {
    submittedAt: new Date().toISOString(), name: cacheName, type, difficulty, terrain, x: Math.round(x), y: Math.round(y),
    address: str(rec.address, 60), radius, region: str(rec.region, 60), town: str(rec.town, 60),
    collectible: !!rec.collectible, status: rec.collectible ? 'private' : 'pending review',
    clue: str(rec.clue, 1500), hint: str(rec.hint, 500), logCondition: str(rec.logCondition, 300),
    walkingDirections: str(rec.walkingDirections, 1500), hider,
    spotPhoto: savePhoto(checkPhoto(rec.spotPhoto), tag + ' - spot'),
    pauseMap: rec.pauseMap ? savePhoto(checkPhoto(rec.pauseMap), tag + ' - pause map') : '',
    nearestCache: near ? {id: near.c.id, metres: Math.round(near.d)} : '',
    checks: {freeRoam: true, noSpoilers: true, phoneInPhoto: !!rec.checks.phoneInPhoto}, device: rec.device
  };
  append(table(ss, 'Hides').sh, row);
  const out = {ok: true, earned: {}};
  // Beta: hide points are paid when the form is sent, once per cache name per browser.
  const pts = table(ss, 'Points');
  if (!pts.rows.some(r => r.kind === 'hide' && r.device === rec.device && lower(r.ref) === lower(cacheName))) {
    addPoints(pts, {player: hider, device: rec.device, kind: 'hide', ref: cacheName, pts: HIDE_POINTS, note: 'Hid ' + cacheName});
    out.earned.hide = HIDE_POINTS;
  }
  claimPoints(ss, rec.device, hider);
  return out;
}

function postReport(ss, rec) {
  const c = readCaches(ss).find(k => k.id === rec.cacheId) || readItems(ss).find(k => k.id === rec.cacheId);
  if (!c) fail('Unknown cache.');
  append(table(ss, 'Reports').sh, {submittedAt: new Date().toISOString(), cacheId: c.id, reason: pick(rec.reason, REPORT_REASONS, 'reason'),
    note: str(rec.note, 500), player: str(rec.player, 30), device: rec.device});
  return {ok: true};
}

// ---- logs on cache pages, flags and the hall of fame ----
// A log's id: stable, made from when it was sent, the cache and the player (the Logs tab has no id column).
const logId = r => sha256(String(r.submittedAt) + '|' + r.cacheId + '|' + lower(r.player)).slice(0, 12);
const driveId = url => (/\/d\/([\w-]{20,})/.exec(String(url || '')) || [])[1] || '';
const voided = r => String(r.approved).toLowerCase() === 'no';
// What a cache page shows for each log. No browser ids, no hidden words.
function publicLogs(ss, cacheId, device) {
  const flags = table(ss, 'Reports').rows.filter(r => r.logId);
  return table(ss, 'Logs').rows.filter(r => r.cacheId === cacheId && !voided(r))
    .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))
    .map(r => { const id = logId(r); return {id, t: r.submittedAt, type: r.logType, player: r.player, text: r.text,
      photo: driveId(r.proofPhoto), ftf: String(r.firstToFind).toUpperCase() === 'TRUE', fame: r.fame || '',
      flagged: !!device && flags.some(f => f.logId === id && f.device === device)}; });
}
// Flag a log that breaks the house rules. One flag per browser (and per player name) per log.
function postFlag(ss, rec) {
  const id = str(rec.logId, 20), log = table(ss, 'Logs').rows.find(r => logId(r) === id);
  if (!log) fail('That log isn\'t there any more.');
  const reason = pick(rec.reason, FLAG_REASONS, 'reason'), player = str(rec.player, 30);
  const t = table(ss, 'Reports');
  if (t.rows.some(r => r.logId === id && (r.device === rec.device || (player && lower(r.player) === lower(player))))) return {ok: true, already: true};
  append(t.sh, {submittedAt: new Date().toISOString(), cacheId: log.cacheId, reason, note: str(rec.note, 500), player, device: rec.device,
    logId: id, logPlayer: log.player, logPhoto: log.proofPhoto});
  return {ok: true};
}
// Staff only: put a log's proof photo in the hall of fame (kept forever), or take it out.
function postFame(ss, rec) {
  if (!isStaff(ss, rec)) fail('Only reviewers can do that. Enter your staff code in Settings.');
  const id = str(rec.logId, 20), t = table(ss, 'Logs'), log = t.rows.find(r => logId(r) === id);
  if (!log) fail('That log isn\'t there any more.');
  if (!driveId(log.proofPhoto)) fail('That log has no photo to keep.');
  // The hall of fame is public, and Completionist photos have to be earned.
  if (!readCaches(ss).some(c => c.id === log.cacheId)) fail('Only photos of caches can go in the hall of fame.');
  const v = rec.on ? Utilities.formatDate(new Date(), 'America/Indiana/Indianapolis', 'yyyy-MM') : '';
  setCell(t.sh, log._row, 'fame', v);
  return {ok: true, fame: v};
}
function isStaff(ss, rec) {
  const st = table(ss, ensureTab(ss, 'Staff', ['player', 'code'])).rows;
  return !!rec.staffCode && st.some(r => r.code && String(r.code) === String(rec.staffCode));
}
function fame(ss) {
  const byId = {}; readCaches(ss).forEach(c => byId[c.id] = c);
  return table(ss, 'Logs').rows.filter(r => r.fame && byId[r.cacheId] && driveId(r.proofPhoto) && !voided(r))
    .sort((a, b) => String(b.fame).localeCompare(String(a.fame)) || String(b.submittedAt).localeCompare(String(a.submittedAt)))
    .map(r => ({id: logId(r), month: r.fame, player: r.player, cacheId: r.cacheId, cacheName: byId[r.cacheId] ? byId[r.cacheId].name : '',
      photo: driveId(r.proofPhoto), text: r.text}));
}
// For the daily photo check: new logs (with the hider's photo to compare) and new reports.
function review(ss, since) {
  const t = since && !isNaN(Date.parse(since)) ? new Date(since).toISOString() : new Date(Date.now() - 2 * 864e5).toISOString();
  const byId = {}; table(ss, 'Caches').rows.forEach(c => byId[c.id] = c);
  // Completionist finds have no hider's photo: compare the proof with the name and the description instead.
  readItems(ss).forEach(c => byId[c.id] = {name: c.name, logCondition: 'Completionist game (no hider photo). The photo should show: ' + c.name + '. ' + c.description});
  // Scavenger Hunt: any example counts, so there's no photo to compare with either.
  readHunts(ss).forEach(h => h.items.forEach(i => byId[scavRef(h, i)] = {name: i.name, logCondition: 'Scavenger Hunt (no hider photo, any example counts). The photo should show: ' + i.name + '. ' + i.counts + ' The player\'s character should be in the shot.'}));
  const logs = table(ss, 'Logs').rows.filter(r => String(r.submittedAt) > t).map(r => ({id: logId(r), t: r.submittedAt, cacheId: r.cacheId,
    cacheName: (byId[r.cacheId] || {}).name || '', cachePhoto: (byId[r.cacheId] || {}).photo || '', logCondition: (byId[r.cacheId] || {}).logCondition || '',
    type: r.logType, player: r.player, text: r.text, photo: driveId(r.proofPhoto), approved: r.approved || ''}));
  const reports = table(ss, 'Reports').rows.filter(r => String(r.submittedAt) > t).map(r => ({t: r.submittedAt, cacheId: r.cacheId,
    logId: r.logId || '', logPlayer: r.logPlayer || '', reason: r.reason, note: r.note}));
  return {since: t, logs, reports};
}
// One proof photo, only if a log links to it.
function photoFor(ss, id) {
  if (!/^[\w-]{20,}$/.test(id) || !table(ss, 'Logs').rows.some(r => driveId(r.proofPhoto) === id)) return {ok: false, error: 'No such photo.'};
  const b = DriveApp.getFileById(id).getBlob();
  return {ok: true, type: b.getContentType(), data: Utilities.base64Encode(b.getBytes())};
}
// Proof photos older than a year go to the Drive trash (hall-of-fame photos stay). The log keeps a note.
function dailyCleanup(ss) {
  const props = PropertiesService.getScriptProperties(), today = new Date().toISOString().slice(0, 10);
  if (props.getProperty('cleanupDay') === today) return;
  props.setProperty('cleanupDay', today);
  const cut = new Date(Date.now() - PHOTO_DAYS * 864e5).toISOString(), t = table(ss, 'Logs');
  let n = 0;
  for (const r of t.rows) {
    if (n >= 50 || r.fame || !driveId(r.proofPhoto) || !(String(r.submittedAt) < cut)) continue;
    try { DriveApp.getFileById(driveId(r.proofPhoto)).setTrashed(true); } catch (e) {}
    setCell(t.sh, r._row, 'proofPhoto', '');
    setCell(t.sh, r._row, 'photoRemoved', today);
    n++;
  }
}

// Buy the next Photohunt hint. The price and the balance are both worked out here, from the Points tab.
function postHint(ss, rec) {
  const caches = readCaches(ss), c = caches.find(k => k.id === rec.cacheId);
  if (!c || c.type !== 'Photohunt' || c.status !== 'published') fail('Hints aren\'t open for this cache.');
  const pts = table(ss, 'Points'), mine = pts.rows.filter(r => r.device === rec.device);
  const bought = mine.filter(r => r.kind === 'hint' && r.ref === c.id).length;
  if (bought >= maxHints(c)) fail('No more hints for this cache.');
  if (mine.some(r => r.kind === 'find' && r.ref === c.id)) fail('You found this one, so every hint is already open.');
  const h = HINTS[bought], bal = mine.reduce((a, r) => a + (Number(r.pts) || 0), 0);
  if (bal < h.cost) fail('You need ' + h.cost + ' points for this hint and have ' + bal + '. Find an easy cache to earn hint points.');
  addPoints(pts, {player: str(rec.player, 30), device: rec.device, kind: 'hint', ref: c.id, pts: -h.cost, note: h.label + ' hint: ' + c.name});
  return {ok: true, step: bought + 1};
}

// Check a Mystery answer (a Leonida address the page has already turned into "word word 00").
function postAnswer(ss, rec) {
  const c = readCaches(ss).find(k => k.id === rec.cacheId && k.type === 'Mystery');
  if (!c || !c.answerHash) fail('No puzzle to check here.');
  const key = str(rec.key, 60).toLowerCase();
  return {ok: true, correct: !!key && sha256(key) === String(c.answerHash).toLowerCase()};
}

// ---- the Completionist game ----
// The game's own collectibles, one row each in the Collectibles tab:
//   id, set, name, series, status, difficulty, terrain, description, x, y, salt, source
// Players see the words for free. The spot (x, y) and the salt never leave the Sheet; a browser gets only the
// steps it paid for, or all of them after a photo find. A find without a photo opens nothing, so that
// claiming one isn't a cheap look.
const WORD_LOG = 'Found, no photo';
const readItems = ss => ss.getSheetByName('Collectibles') ? table(ss, 'Collectibles').rows.filter(c => c.id && c.status === 'published') : [];
const publicItem = c => ({id: c.id, set: c.set, name: c.name, series: c.series, difficulty: Number(c.difficulty), terrain: Number(c.terrain), description: c.description});

// One step's answer. The rough circles are nudged by an amount worked out from the row's secret salt, then
// snapped to a 100 m square, so neither the middle of a circle nor this public code gives the spot away.
function coordStep(c, i) {
  const x = Number(c.x), y = Number(c.y), st = COORDS[i];
  if (st.sq === 100) return Object.assign(cellCentre(x, y), {sq: 100});
  if (st.sq) return {x: AX + Math.floor((x - AX) / 10) * 10 + 5, y: AY - Math.floor((AY - y) / 10) * 10 - 5, sq: 10};
  if (!c.salt) fail('This one isn\'t ready yet. Try another.');
  const h = sha256(c.salt + '|' + c.id + '|' + i), a = parseInt(h.slice(0, 8), 16) / 0xffffffff * 2 * Math.PI, k = st.r * (.3 + .4 * parseInt(h.slice(8, 16), 16) / 0xffffffff);
  return Object.assign(cellCentre(x + Math.cos(a) * k, y + Math.sin(a) * k), {r: st.r});
}
// Where one browser stands with one collectible, from its Points rows (oldest first).
function standing(rows, id) {
  const s = {steps: 0, got: '', photos: false};
  for (const r of rows) {
    if (r.ref !== id) continue;
    if (r.kind === 'coord') s.steps++;
    else if (r.kind === 'photos') s.photos = true;
    else if (r.kind === 'find') s.got = 'photo';
    else if (s.got !== 'photo' && r.kind === 'claim') s.got = 'word';
    else if (s.got !== 'photo' && r.kind === 'had') s.got = 'had';
    else if (s.got !== 'photo' && r.kind === 'undo') s.got = '';
  }
  return s;
}
// mineOnly: skip the full list (the page already has it) and send just this browser's side.
function collectState(ss, device, id, mineOnly) {
  const items = readItems(ss), out = {ok: true, mine: {}};
  if (!mineOnly) out.items = items.map(publicItem);
  const rows = okDevice(device) ? table(ss, 'Points').rows.filter(r => r.device === device) : [];
  const refs = {}; rows.forEach(r => refs[r.ref] = 1);
  for (const c of items) {
    if (!refs[c.id]) continue;
    const s = standing(rows, c.id), n = s.got === 'photo' ? COORDS.length : Math.min(s.steps, COORDS.length);
    if (s.steps || s.got || s.photos) out.mine[c.id] = {steps: s.steps, got: s.got, photos: s.photos, coords: Array.from({length: n}, (_, i) => coordStep(c, i))};
  }
  if (id && items.some(c => c.id === id)) out.finds = itemFinds(ss, id, device, out.mine[id]);
  return out;
}
// Who found it. Photo links only for a browser that paid for them or posted its own.
function itemFinds(ss, id, device, mine) {
  const open = !!mine && (mine.photos || mine.got === 'photo');
  const logs = table(ss, 'Logs').rows.filter(r => r.cacheId === id && (r.logType === 'Found it' || r.logType === WORD_LOG) && !voided(r))
    .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  const flags = open ? table(ss, 'Reports').rows.filter(r => r.logId && r.device === device).map(r => r.logId) : [];
  return {id, open, photoCount: logs.filter(r => driveId(r.proofPhoto)).length, list: logs.slice(0, 60).map(r => {
    const o = {t: r.submittedAt, player: r.player, photo: !!driveId(r.proofPhoto)};
    if (open && o.photo) { o.pic = driveId(r.proofPhoto); o.logId = logId(r); o.flagged = flags.includes(o.logId); }
    return o; })};
}
const item = (ss, id) => readItems(ss).find(k => k.id === id) || fail('That one isn\'t open yet.');
const balanceOf = rows => rows.reduce((a, r) => a + (Number(r.pts) || 0), 0);

function postCoord(ss, rec) {
  const c = item(ss, rec.itemId), pts = table(ss, 'Points'), mine = pts.rows.filter(r => r.device === rec.device), s = standing(mine, c.id);
  if (s.got === 'photo') fail('You proved this one, so every coordinate is already open.');
  if (s.steps >= COORDS.length) fail('That\'s as close as we get you.');
  // The page says which step it's buying, so a double click or a stale tab can't buy two.
  if (rec.step !== s.steps) return {ok: true, already: true};
  const h = COORDS[s.steps], bal = balanceOf(mine);
  if (bal < h.cost) fail('This costs ' + h.cost + ' points and you have ' + bal + '.');
  coordStep(c, s.steps); // stops here, before any points go, if the row isn't ready
  addPoints(pts, {player: str(rec.player, 30), device: rec.device, kind: 'coord', ref: c.id, pts: -h.cost, note: h.label + ': ' + c.name});
  return {ok: true};
}

function postPhotos(ss, rec) {
  const c = item(ss, rec.itemId), pts = table(ss, 'Points'), mine = pts.rows.filter(r => r.device === rec.device), s = standing(mine, c.id);
  if (s.photos || s.got === 'photo') return {ok: true, already: true};
  if (!itemFinds(ss, c.id, rec.device).photoCount) fail('No player photos yet.');
  const bal = balanceOf(mine);
  if (bal < PHOTOS_COST) fail('This costs ' + PHOTOS_COST + ' points and you have ' + bal + '.');
  addPoints(pts, {player: str(rec.player, 30), device: rec.device, kind: 'photos', ref: c.id, pts: -PHOTOS_COST, note: 'Player photos: ' + c.name});
  return {ok: true};
}

// how: 'photo' (full points), 'word' (1 point, a photo can be added later for the rest),
// 'had' (found before this site: ticked off, no points), 'undo' (takes back a 'word' or a 'had').
function postFind(ss, rec) {
  const c = item(ss, rec.itemId), how = pick(rec.how, ['photo', 'word', 'had', 'undo'], 'find');
  let player = '';
  if (how === 'photo' || how === 'word') { player = name(rec.player); claim(ss, rec, player); }
  const pts = table(ss, 'Points'), mine = pts.rows.filter(r => r.device === rec.device), s = standing(mine, c.id);
  if (s.got === 'photo') fail('You already proved this one.');
  const logs = table(ss, 'Logs');
  const own = r => r.cacheId === c.id && (r.device === rec.device || (player && lower(r.player) === lower(player)));
  const wordLogs = logs.rows.filter(r => own(r) && r.logType === WORD_LOG);
  const now = new Date().toISOString(), out = {ok: true, earned: 0};
  const pay = (kind, n, note) => { addPoints(pts, {player: player || str(rec.player, 30), device: rec.device, kind, ref: c.id, pts: n, note}); out.earned = n; };
  if (how === 'had') {
    if (s.got) fail('This one is already ticked off.');
    pay('had', 0, 'Already had ' + c.name);
  } else if (how === 'undo') {
    if (!s.got) return {ok: true, already: true};
    pay('undo', s.got === 'word' ? -WORD_FIND : 0, 'Took back ' + c.name);
    logs.rows.filter(r => r.cacheId === c.id && r.device === rec.device && r.logType === WORD_LOG).forEach(r => setCell(logs.sh, r._row, 'logType', 'Undone'));
  } else if (how === 'word') {
    if (s.got === 'word' || wordLogs.length || logs.rows.some(r => own(r) && r.logType === 'Found it')) fail('You already logged this one.');
    append(logs.sh, {submittedAt: now, cacheId: c.id, logType: WORD_LOG, player, hiddenWord: '', text: '', proofPhoto: '', firstToFind: false, device: rec.device});
    pay('claim', WORD_FIND, 'Found, no photo: ' + c.name);
  } else {
    if (!rec.proofPhoto) fail('Pick your photo first.');
    if (logs.rows.some(r => own(r) && r.logType === 'Found it')) fail('You already logged this one.');
    const photo = savePhoto(checkPhoto(rec.proofPhoto), player + ' - ' + c.id);
    append(logs.sh, {submittedAt: now, cacheId: c.id, logType: 'Found it', player, hiddenWord: '', text: '', proofPhoto: photo, firstToFind: false, device: rec.device});
    wordLogs.forEach(r => setCell(logs.sh, r._row, 'logType', 'Photo added'));
    pay('find', findValue(c) - (wordLogs.length ? WORD_FIND : 0), 'Found ' + c.name);
  }
  if (player) claimPoints(ss, rec.device, player);
  return out;
}

// ---- the Scavenger Hunt ----
// Everyday things to photograph, no set spot. One row per thing in the Scavenger tab:
//   start, title, line, id, name, level, counts, art
// Rows with the same start date are one hunt. It opens at midnight (Indianapolis) on that day and runs until the
// next hunt's start; with no later hunt in the tab, it stays open. Later hunts are never sent to the site early.
// A find is a Logs row with cacheId "SH-<start>-<id>". Don't delete old hunts: the leaderboards read them.
const scavRef = (h, i) => 'SH-' + h.start + '-' + i.id;
function readHunts(ss) {
  if (!ss.getSheetByName('Scavenger')) return [];
  const by = {};
  for (const r of table(ss, 'Scavenger').rows) {
    const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(r.start), two = n => String(n).padStart(2, '0');
    const start = us ? us[3] + '-' + two(us[1]) + '-' + two(us[2]) : r.start;
    if (!/^\d{4}-\d\d-\d\d$/.test(start) || !r.id || !r.name || !SCAV_PTS[r.level]) continue;
    const h = by[start] = by[start] || {start, title: '', line: '', items: []};
    h.title = h.title || r.title || ''; h.line = h.line || r.line || '';
    h.items.push({id: r.id, name: r.name, level: r.level, counts: r.counts || '', art: r.art || ''});
  }
  return Object.keys(by).sort().map(k => by[k]);
}
function huntNow(ss) {
  const today = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd'), all = readHunts(ss), i = all.filter(h => h.start <= today).length - 1;
  return i < 0 ? null : Object.assign({end: i + 1 < all.length ? all[i + 1].start : ''}, all[i]);
}
// Finds of one thing that still stand, oldest first.
const scavLogs = (logs, ref) => logs.filter(r => r.cacheId === ref && r.logType === 'Found it' && !voided(r));
// Reviewers don't use up the double-point places.
const scavTaken = (logs, staff) => logs.filter(r => !staff.includes(lower(r.player))).length;

function scavState(ss, device, id) {
  const h = huntNow(ss);
  if (!h) return {ok: true, hunt: null, mine: {}};
  const logs = table(ss, 'Logs').rows, staff = staffNames(ss), dev = okDevice(device), out = {ok: true, mine: {}};
  const paid = dev ? table(ss, 'Points').rows.filter(r => r.device === device) : [];
  const got = (kind, ref) => paid.filter(r => r.kind === kind && r.ref === ref).reduce((a, r) => a + Number(r.pts), 0);
  out.hunt = {start: h.start, end: h.end, title: h.title, line: h.line, first: SCAV_FIRST, items: h.items.map(i => {
    const l = scavLogs(logs, scavRef(h, i)), n = scavTaken(l, staff), own = dev && l.find(r => r.device === device);
    if (own) out.mine[i.id] = {pts: got('scav', scavRef(h, i)), photo: driveId(own.proofPhoto)};
    return Object.assign({finders: l.length, left: Math.max(0, SCAV_FIRST - n), base: SCAV_PTS[i.level], pays: SCAV_PTS[i.level] * (n < SCAV_FIRST ? 2 : 1)}, i);
  })};
  out.bonus = got('scavall', 'SH-' + h.start);
  // Other players' photos open once you've posted your own, so nobody sends in someone else's.
  const it = out.mine[id] && h.items.find(i => i.id === id);
  if (it) {
    const flags = table(ss, 'Reports').rows.filter(r => r.logId && r.device === device).map(r => r.logId);
    out.finds = {id, list: scavLogs(logs, scavRef(h, it)).filter(r => r.device !== device && driveId(r.proofPhoto)).reverse().slice(0, 24)
      .map(r => ({player: r.player, pic: driveId(r.proofPhoto), logId: logId(r), flagged: flags.includes(logId(r))}))};
  }
  return out;
}

function postScav(ss, rec) {
  const h = huntNow(ss), it = h && h.start === rec.hunt && h.items.find(i => i.id === rec.itemId);
  if (!it) fail('That hunt is over. Refresh the page for the new list.');
  const player = name(rec.player);
  claim(ss, rec, player);
  if (!rec.proofPhoto) fail('Pick your photo first.');
  const ref = scavRef(h, it), t = table(ss, 'Logs'), me = r => r.device === rec.device || lower(r.player) === lower(player);
  const before = scavLogs(t.rows, ref);
  if (before.some(me)) fail('You already found this one.');
  const photo = savePhoto(checkPhoto(rec.proofPhoto), player + ' - ' + ref), pts = table(ss, 'Points'), out = {ok: true, earned: {}};
  const row = {submittedAt: new Date().toISOString(), cacheId: ref, logType: 'Found it', player, hiddenWord: '', text: '', proofPhoto: photo, firstToFind: false, device: rec.device};
  append(t.sh, row); t.rows.push(row);
  // A photo a reviewer turned down can be sent again, but it pays once.
  const pay = (kind, key, n, note) => { if (pts.rows.some(r => r.kind === kind && r.ref === key && me(r))) return 0; addPoints(pts, {player, device: rec.device, kind, ref: key, pts: n, note}); return n; };
  const twice = scavTaken(before, staffNames(ss)) < SCAV_FIRST;
  out.earned.find = pay('scav', ref, SCAV_PTS[it.level] * (twice ? 2 : 1), 'Scavenger Hunt: ' + it.name + (twice ? ' (double)' : ''));
  out.earned.twice = twice;
  if (h.items.every(i => scavLogs(t.rows, scavRef(h, i)).some(me))) out.earned.all = pay('scavall', 'SH-' + h.start, SCAV_ALL, 'Scavenger Hunt: the whole list');
  claimPoints(ss, rec.device, player);
  return out;
}

// ---- what a browser has earned ----

function me(ss, device, caches) {
  const rows = table(ss, 'Points').rows.filter(r => r.device === device);
  const ledger = rows.map(r => ({t: r.submittedAt, kind: r.kind, ref: r.ref, pts: Number(r.pts) || 0, note: r.note}));
  const reveals = {};
  for (const c of caches) {
    if (c.type !== 'Photohunt') continue;
    const steps = rows.filter(r => r.kind === 'hint' && r.ref === c.id).length;
    const found = rows.some(r => r.kind === 'find' && r.ref === c.id);
    if (steps || found) reveals[c.id] = reveal(c, steps, found);
  }
  return {ledger, balance: ledger.reduce((a, e) => a + e.pts, 0), reveals};
}

function reveal(c, steps, found) {
  const max = maxHints(c), s = found ? max : Math.min(steps, max);
  const o = {steps: Math.min(steps, max), found};
  if (s >= 1) o.region = c.region || 'Leonida';
  if (s >= 2) { o.town = c.town || ''; o.clue = c.clue || ''; }
  if (s >= 3) { o.square = cellCentre(Number(c.x), Number(c.y)); o.note = c.note || ''; }
  if (s >= 4) { o.x = Number(c.x); o.y = Number(c.y); o.hint = c.hint || ''; }
  return o;
}

const maxHints = c => tags(c).includes('Collectible') ? 2 : HINTS.length;
const tags = c => String(c.tags || '').split(';').map(s => s.trim()).filter(Boolean);
const findValue = c => FIND_BASE + Math.round(FIND_PER_STAR * (Number(c.difficulty) + Number(c.terrain)));
function cellCentre(x, y) { const col = Math.floor((x - AX) / 100), row = Math.floor((AY - y) / 100); return {x: AX + col * 100 + 50, y: AY - row * 100 - 50}; }

function publicCache(c) {
  const o = Object.assign({}, c);
  (c.type === 'Photohunt' ? HUNT_SECRET : ALWAYS_SECRET).forEach(k => delete o[k]);
  return o;
}

// ---- player names ----
// Returns true for a staff member with the right code. Throws if the name belongs to someone else.
// May set rec.newSaveCode (a name new to the Sheet) or rec.adoptDevice (right save code from a new browser;
// rec.device then becomes the player's own browser id for the rest of this send).
function claim(ss, rec, player) {
  const key = lower(player);
  const st = table(ss, ensureTab(ss, 'Staff', ['player', 'code'])).rows.find(r => lower(r.player) === key);
  if (st) {
    if (st.code && String(rec.staffCode || '') === String(st.code)) return true;
    fail('That player name is taken. Pick another one.');
  }
  const t = players(ss), row = t.rows.find(r => lower(r.player) === key);
  if (!row) {
    const code = newSaveCode();
    append(t.sh, {player, device: rec.device, claimedAt: new Date().toISOString(), codeHash: saveHash(player, code)});
    rec.newSaveCode = code;
    return false;
  }
  if (row.device === rec.device) {
    // Names claimed before save codes existed get one the next time they send something.
    if (!row.codeHash) { const code = newSaveCode(); setCell(t.sh, row._row, 'codeHash', saveHash(player, code)); rec.newSaveCode = code; }
    return false;
  }
  if (rec.saveCode) {
    checkSave(row, player, rec.saveCode);
    rec.device = rec.adoptDevice = row.device;
    return false;
  }
  fail('That player name is taken. If it\'s yours, enter your save code on the Settings page.');
}
// Moving to a new phone or browser: name + save code. Points, hints and finds come along.
function postRestore(ss, rec) {
  const player = name(rec.player);
  if (!str(rec.saveCode, 60)) fail('Type your save code.');
  if (table(ss, ensureTab(ss, 'Staff', ['player', 'code'])).rows.some(r => lower(r.player) === lower(player))) fail('Reviewers use their staff code instead (it\'s on this page too).');
  const row = players(ss).rows.find(r => lower(r.player) === lower(player));
  if (!row) fail('Nobody has that name yet, so there\'s nothing to move. Just use it the next time you log a find.');
  if (row.device !== rec.device) { checkSave(row, player, rec.saveCode); rec.device = rec.adoptDevice = row.device; }
  return {ok: true, player: row.player};
}
function checkSave(row, player, code) {
  const c = CacheService.getScriptCache(), k = 'save:' + sha256(lower(player)).slice(0, 20), n = Number(c.get(k) || 0);
  if (n >= SAVE_TRIES[0]) fail('Too many wrong save codes for this name. Try again in an hour.');
  if (!row.codeHash || saveHash(player, code) !== row.codeHash) {
    c.put(k, String(n + 1), SAVE_TRIES[1]);
    fail('That save code doesn\'t match this name. Check the words and the number, or pick a new name.');
  }
}
const players = ss => table(ss, ensureTab(ss, 'Players', ['player', 'device', 'claimedAt', 'codeHash']));
// "sweaty pelican 42", "SweatyPelican42" and "Sweaty-Pelican 42" all count as the same code.
const saveHash = (player, code) => sha256('ps-save|' + lower(player) + '|' + String(code || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
// An adjective and a noun from the Leonida address words, plus two digits: about 10 million codes.
const SAVE_ADJ = 'airbrushed alleged alpine amber aqua arctic atomic azure baffled baked ballistic balmy banned barefoot bargain bayou beachbum beachy bedazzled beefy bewildered blazing blinged bluesy bodacious bogus bold bonkers bony bootleg bossy bouncy brassy brawny breezy bright briny bronze bubbly buff bumpy burly busted busy buttery canary candy caramel cheeky chill chilly chipper chrome chromed chubby chunky clammy cloudy coastal cocky confused copper coral cosmic cozy crafty cranky creamy crimson crispy crooked crunchy crusty cuban cuddly cunning curly cushy dapper dashing dazzling derelict dewy dinky discount dizzy dodgy dotty dreamy drowsy dusty eager electric emerald epic expired extreme fancy feisty feral fiery fizzy flaky flashy fleet flimsy floral fluffy flying foggy frantic frazzled frisky frosty frozen fruity funky fuzzy gaudy giant giddy ginger glassy gleaming glitzy glossy glowing gnarly golden goofy grassy greasy green gritty grizzly groovy grumpy gummy gusty haywire hazy helmetless hidden hollow honey hot humid hungover hungry husky icy illegal indigo infamous inflatable inky itchy ivory jacked jade janky jaunty jazzy jolly juicy jumbo jumpy keen khaki knockoff kooky lanky lavish lawless lazy leafy lemon lifted lilac lime lofty loopy loud lowrider lucky lunar lush magenta magic mango mangy marble marine maximum mellow merry messy mighty milky mini minty misty modded molten moody mossy muddy muggy mystic nautical navy neon nimble notorious nutty ocean oily olive opal orange overcooked overdressed overdue panicked pastel peachy pearl peppy perky petite pink plaid playful plucky plump plush polar posh puffy purple quaint questionable quirky rabid radiant radical rainy reckless red rickety roaring rocky rogue rolling rosy rowdy royal ruby rugged runaway rusty salty sandy scaly scrappy sequined shady shifty shiny shirtless shoeless silky silver sketchy sleazy slick slimy sloppy smoky snappy sneaky snowy sockless soggy solar souped spicy sporty startled steamy sticky stinky stolen stormy stunned sugary sunbaked sunbleached sunburnt sunny sunstruck super suspicious swampy sweaty tacky tangy tanned tiny tipsy toasty toothless topaz tropic tubular turbocharged unhinged uninsured unlicensed velvet violet wacky wanted wavy windy witty wonky zesty'.split(' ');
const SAVE_NOUN = 'airboat airhorn airport alibi alligator ant arcade armadillo awning bagel bailbond bait banana bandana bandit banjo banyan barbecue barge barrel baseball bat bay bbgun beach beacon beeper beercan bellyflop bicycle bigfoot biker bikini billboard bingo birdbath blimp boardwalk boat bobber bobblehead bobcat bongo boombox boot bouncer bounty breeze bridge buggy bungalow buoy burrito bus butterfly buzzard cabana cabbie cabin cactus camper canal cannonball canoe captain caravan cardinal carnival carousel cart casino cassette catfish causeway cherry chupacabra cigar citrus clam clipper clunker coaster cocoa coconut conch condo cooler corndog corral cousin cowboy crab crane creek croc crocodile cruiser cypress daiquiri daredevil deputy derby dinghy dock dolphin donut drifter drum dugout dumpster dune eagle egret fannypack ferry fireant firefly fireworks flamingo fleamarket flipflop float fountain frog fugitive funnelcake garage gaspump gator gazebo gecko getaway getawaycar glider gnome golfcart grandpa grifter grill grouper grove guitar gull gumbo hammock harbor hawk headlock heatwave heron hibiscus hillbilly hitchhiker hotdog hottub hoverboard hurricane ibis iguana inlet island jacket jackpot jalopy jeep jetski jetty jorts juggler jukebox karaoke kayak key kingpin kite lagoon landlord lawnchair lawnmower lawsuit leafblower lifeguard lighthouse lightning limo lizard lobster lotto lounge lovebug mailbox mailman mall manatee margarita marina marlin marsh mascot meadow mermaid minivan mixtape monorail monstertruck moped mosquito motel mudflap mugshot mullet muumuu neighbor nunchuck orchid osprey otter outlaw oyster pager palm panther parade parrot pawnshop payphone pelican pickup pier pinata pineapple pirate pizza plaza pompano pool porch possum pretzel pylon python raccoon racetrack radio raft ranch reef retiree roach rocket rodeo rooster sailboat sandal sandspur sawgrass scooter scratcher seashell shark sheriff shrimp sinkhole skateboard skiff skunkape slingshot snapper snorkel snowbird sombrero speedboat speedo sponge spoonbill squid starfish stingray stuntman sunbather sunburn sunscreen sunset suplex surfboard swamp swampboat taco tanline tarpon tattoo taxidermy tiki timeshare tornado tortoise toucan tourist tower tracksuit trailer trolley trophy trucker tugboat turtle ufo ukulele umbrella uncle unicycle visor vulture waffle wahoo warrant waterpark waterslide waterspout wave weedwhacker whale wingnut wrestler yacht yardsale yoyo zebra'.split(' ');
function newSaveCode() {
  const h = Utilities.getUuid().replace(/-/g, ''), n = i => parseInt(h.slice(i, i + 8), 16);
  const cap = w => w[0].toUpperCase() + w.slice(1);
  return cap(SAVE_ADJ[n(0) % SAVE_ADJ.length]) + ' ' + cap(SAVE_NOUN[n(8) % SAVE_NOUN.length]) + ' ' + String(n(16) % 100).padStart(2, '0');
}
function ensureTab(ss, tabName, head) {
  if (!ss.getSheetByName(tabName)) ss.insertSheet(tabName).appendRow(head);
  return tabName;
}

// ---- leaderboards: from the Sheet only, never from what a browser says ----
// Every board counts points EARNED. Buying hints, coordinates or photos never moves anyone down.
// What earns: finds (once per player and cache, unless a reviewer marked the log approved = no), first to
// find, the hidden word (once per week), and caches the player hid that are published.
//   week, month, year   start fresh on Monday, the 1st and January 1 (Indianapolis time)
//   all                 everything since launch
//   hot                 each player's best HOT_FINDS photo finds of the last HOT_DAYS days, finds only
//   fresh               players in their first FRESH_DAYS days
// Everyone in the Staff tab sits the boards out: they know the spots. They keep their points to spend, and a
// first to find they already took stays taken.
// Each board comes four ways: every game, Photohunts and the other caches ('hunt'), Completionist ('collect')
// and the Scavenger Hunt ('scav').
const BOARD_START = ''; // launch day, like '2027-02-01': earlier points stop counting on every board. '' counts everything.
const HOT_FINDS = 10, HOT_DAYS = 30, FRESH_DAYS = 30, BOARD_TOP = 25, DAY = 864e5;
const ZONE = 'America/Indiana/Indianapolis';

// Every earning as {p: player key, t: time, v: points, g: 'hunt' | 'collect' | 'scav' | 'bonus', find: a photo find}, oldest first.
function earnings(ss) {
  const caches = readCaches(ss), byId = {}, items = {}, seen = {}, names = {}, ftf = {}, out = [], words = readWords(ss), staff = staffNames(ss);
  caches.forEach(c => byId[c.id] = c);
  readItems(ss).forEach(c => items[c.id] = c);
  const add = (player, t, v, g, find) => { const p = lower(player); if (!p || isNaN(t) || staff.includes(p)) return; names[p] = names[p] || player; out.push({p, t, v, g, find: !!find}); };
  const scav = {}, taken = {}, done = {};
  readHunts(ss).forEach(h => h.items.forEach(i => scav[scavRef(h, i)] = {h, v: SCAV_PTS[i.level]}));
  const logs = table(ss, 'Logs').rows.filter(r => !voided(r)).sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));
  for (const r of logs) {
    const p = lower(r.player), k = p + '|' + r.cacheId, t = Date.parse(r.submittedAt), c = byId[r.cacheId], it = items[r.cacheId];
    if (!seen[k] && r.logType === 'Found it' && (c || it)) {
      seen[k] = 1;
      add(r.player, t, findValue(c || it), c ? 'hunt' : 'collect', true);
      if (c && !ftf[c.id]) { ftf[c.id] = 1; add(r.player, t, FTF_POINTS, 'hunt'); }
    } else if (!seen[k] && r.logType === 'Found it' && scav[r.cacheId] && p && !staff.includes(p)) {
      seen[k] = 1;
      const s = scav[r.cacheId], n = taken[r.cacheId] = (taken[r.cacheId] || 0) + 1, d = p + '|' + s.h.start;
      add(r.player, t, s.v * (n <= SCAV_FIRST ? 2 : 1), 'scav', true);
      if ((done[d] = (done[d] || 0) + 1) === s.h.items.length) add(r.player, t, SCAV_ALL, 'scav');
    } else if (!seen[k] && r.logType === WORD_LOG && it) { seen[k] = 1; add(r.player, t, WORD_FIND, 'collect'); }
    const w = words.length && r.hiddenWord ? weekWordAt(words, t) : null;
    if (w && String(r.hiddenWord).toUpperCase() === w.word && !seen[p + '|w|' + w.week]) { seen[p + '|w|' + w.week] = 1; add(r.player, t, WORD_POINTS, 'bonus'); }
  }
  // "published" is a plain date: count it from the middle of that day, so it lands on the right day here.
  for (const c of caches) if (c.status === 'published' && c.hider) {
    const d = String(c.published || ''), t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(d) ? d + 'T17:00:00Z' : d);
    add(c.hider, isNaN(t) ? 0 : t, HIDE_POINTS, 'hunt');
  }
  return {names, list: out.sort((a, b) => a.t - b.t)};
}

const staffNames = ss => table(ss, 'Staff').rows.map(r => lower(r.player)).filter(Boolean);

// The day, week (its Monday), month and year a time falls in, Indianapolis time.
const dayKeys = {};
function periods(t) {
  const h = Math.floor(t / 36e5);
  if (dayKeys[h]) return dayKeys[h];
  const d = Utilities.formatDate(new Date(t), ZONE, 'yyyy-MM-dd'), noon = Date.parse(d + 'T12:00:00Z');
  return dayKeys[h] = {week: new Date(noon - (new Date(noon).getUTCDay() + 6) % 7 * DAY).toISOString().slice(0, 10), month: d.slice(0, 7), year: d.slice(0, 4)};
}

// player: optional, to also send that player's own place when they're below the top BOARD_TOP.
function leaderboard(ss, player, now) {
  now = now || Date.now();
  const e = earnings(ss), start = BOARD_START ? Date.parse(BOARD_START + 'T05:00:00Z') : -Infinity;
  const all = e.list.filter(x => x.t >= start && x.t <= now), you = lower(player), nowP = periods(now);
  const first = {}; all.forEach(x => { if (!(x.p in first)) first[x.p] = x.t; });
  const before = {
    week: new Date(Date.parse(nowP.week) - 7 * DAY).toISOString().slice(0, 10),
    month: new Date(Date.parse(nowP.month + '-01') - DAY).toISOString().slice(0, 7),
    year: String(Number(nowP.year) - 1)
  };
  // Adds up a list into ranked rows. Same points, same place; whoever got there first is listed first.
  const rank = (list, best) => {
    const by = {};
    list.forEach(x => { (by[x.p] = by[x.p] || []).push(x); });
    const rows = Object.keys(by).map(p => {
      const xs = best ? by[p].sort((a, b) => b.v - a.v || a.t - b.t).slice(0, best) : by[p];
      return {p, v: xs.reduce((a, x) => a + x.v, 0), t: xs.reduce((a, x) => Math.max(a, x.t), 0), f: xs.filter(x => x.find).length};
    }).sort((a, b) => b.v - a.v || a.t - b.t);
    rows.forEach((r, i) => { r.r = i && rows[i - 1].v === r.v ? rows[i - 1].r : i + 1; });
    return rows;
  };
  const show = r => ({rank: r.r, player: e.names[r.p], points: r.v, finds: r.f});
  const board = rows => {
    const o = {players: rows.length, top: rows.slice(0, BOARD_TOP).map(show)}, i = you ? rows.findIndex(r => r.p === you) : -1;
    if (i >= 0) {
      o.you = show(rows[i]);
      const up = rows.slice(0, i).filter(r => r.v > rows[i].v).pop();
      if (up) o.you.behind = up.v - rows[i].v;
    }
    return o;
  };
  const cuts = {
    week: x => periods(x.t).week === nowP.week, month: x => periods(x.t).month === nowP.month, year: x => periods(x.t).year === nowP.year,
    all: () => true, hot: x => x.find && x.t > now - HOT_DAYS * DAY, fresh: x => first[x.p] > now - FRESH_DAYS * DAY
  };
  const out = {ok: true, hotFinds: HOT_FINDS, hotDays: HOT_DAYS, freshDays: FRESH_DAYS, sitsOut: !!you && staffNames(ss).includes(you), boards: {}, last: {}};
  for (const g of ['any', 'hunt', 'collect', 'scav']) {
    const mine = g === 'any' ? all : all.filter(x => x.g === g);
    out.boards[g] = {}; out.last[g] = {};
    for (const k in cuts) out.boards[g][k] = board(rank(mine.filter(cuts[k]), k === 'hot' ? HOT_FINDS : 0));
    for (const k in before) out.last[g][k] = rank(mine.filter(x => periods(x.t)[k] === before[k])).filter(r => r.r <= 3).slice(0, 5).map(show);
  }
  return out;
}

// ---- hidden word ----
function readWords(ss) {
  return table(ss, 'Hidden words').rows.filter(r => r.word)
    .map(r => ({word: String(r.word).toUpperCase().replace(/[^A-Z]/g, ''), page: String(r.page || ''), selector: String(r.selector || ''), how: String(r.how || 'beforeend')}));
}
function weekWordAt(words, t) {
  const i = Math.max(0, Math.floor((t - WORD_START) / WEEK));
  const w = Object.assign({}, words[i % words.length]);
  w.week = Utilities.formatDate(new Date(WORD_START + i * WEEK), 'America/Indiana/Indianapolis', 'yyyy-MM-dd');
  return w;
}
function weekWord(ss) { const words = readWords(ss); return words.length ? weekWordAt(words, Date.now()) : null; }
// page "cache.html?id=PS-05" matches "cache.html?id=PS-05&x=1"; page "credits.html" matches "credits.html"
function samePage(want, have) {
  const [wp, wq] = String(want).split('?'), [hp, hq] = String(have).split('?');
  if ((wp || 'index.html') !== (hp || 'index.html')) return false;
  if (!wq) return true;
  const hv = {}; String(hq || '').split('&').forEach(kv => { const [k, v] = kv.split('='); hv[k] = decodeURIComponent(v || ''); });
  return wq.split('&').every(kv => { const [k, v] = kv.split('='); return hv[k] === decodeURIComponent(v || ''); });
}

// ---- Sheet helpers ----

// Reads a tab by its header names, as text. Columns can move or be added without breaking anything.
function table(ss, tabName) {
  const sh = ss.getSheetByName(tabName);
  if (!sh || !sh.getLastRow()) return {sh, head: [], rows: []};
  const v = sh.getDataRange().getDisplayValues(), head = v[0].map(h => String(h).trim());
  const rows = [];
  v.slice(1).forEach((r, i) => {
    if (!r.some(x => x !== '')) return;
    const o = {}; head.forEach((h, j) => { if (h) o[h] = r[j]; });
    Object.defineProperty(o, '_row', {value: i + 2}); // the row number in the Sheet (not copied anywhere)
    rows.push(o);
  });
  return {sh, head, rows};
}
function readCaches(ss) {
  return table(ss, 'Caches').rows.filter(c => c.id && c.status !== 'private' && c.status !== 'archived');
}
// Adds one row, matching keys to the header. New keys get a new column at the end.
function append(sheet, rec) {
  let head = sheet.getLastColumn() ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : [];
  const extra = Object.keys(rec).filter(k => !head.includes(k));
  if (extra.length) { sheet.getRange(1, head.length + 1, 1, extra.length).setValues([extra]); head = head.concat(extra); }
  sheet.appendRow(head.map(k => {
    const v = rec[k];
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    // Text stays text: no formulas from players, and ids like "0123e456" aren't turned into numbers or dates.
    if (typeof v === 'string') return v === '' ? '' : "'" + v;
    return v;
  }));
}
// Writes one cell by header name, adding the column if it's new. Text stays text.
function setCell(sheet, rowNum, key, value) {
  const head = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
  let col = head.indexOf(key) + 1;
  if (!col) { col = (head.filter(String).length ? sheet.getLastColumn() : 0) + 1; sheet.getRange(1, col).setValue(key); }
  sheet.getRange(rowNum, col).setValue(typeof value === 'string' && value ? "'" + value : value);
}
function addPoints(pts, r) {
  r = Object.assign({submittedAt: new Date().toISOString()}, r);
  append(pts.sh, r);
  pts.rows.push(Object.assign({}, r, {pts: String(r.pts)}));
}
// Points rows sent before the player typed their name carry only the browser id; fill the name in.
function claimPoints(ss, device, player) {
  const sh = ss.getSheetByName('Points'), rows = sh.getDataRange().getValues(), h = rows[0];
  const p = h.indexOf('player'), d = h.indexOf('device');
  for (let i = 1; i < rows.length; i++) if (rows[i][d] === device && !rows[i][p]) sh.getRange(i + 1, p + 1).setValue(player);
}
function nearest(p, caches) {
  let best = null;
  for (const c of caches) {
    if (c.type === 'Mystery' || c.status === 'needs-location' || c.x === '' || c.y === '') continue;
    const d = Math.hypot(Number(c.x) - p.x, Number(c.y) - p.y);
    if (!best || d < best.d) best = {c, d};
  }
  return best;
}

// ---- photos ----
function checkPhoto(ph) {
  if (!ph || typeof ph !== 'object' || typeof ph.data !== 'string') fail('That photo didn\'t come through. Try picking it again.');
  const type = String(ph.type || '').toLowerCase();
  if (!PHOTO_TYPES.includes(type)) fail('Photos need to be JPEG, PNG or WebP.');
  if (ph.data.length > MAX_PHOTO_BYTES * 1.37 + 100) fail('That photo is too big. Try a smaller one.');
  let bytes;
  try { bytes = Utilities.base64Decode(ph.data); } catch (e) { fail('That photo didn\'t come through. Try picking it again.'); }
  if (bytes.length > MAX_PHOTO_BYTES) fail('That photo is too big. Try a smaller one.');
  const b = i => (bytes[i] + 256) % 256;
  const isJpeg = b(0) === 0xFF && b(1) === 0xD8, isPng = b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4E && b(3) === 0x47;
  const isWebp = b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46;
  if (!(isJpeg || isPng || isWebp)) fail('That file doesn\'t look like a photo.');
  return {bytes, type: isJpeg ? 'image/jpeg' : isPng ? 'image/png' : 'image/webp'};
}
function savePhoto(ph, label) {
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
  const ext = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp'}[ph.type];
  const file = folder.createFile(Utilities.newBlob(ph.bytes, ph.type, label.replace(/[^\w .&'-]+/g, '_').slice(0, 120) + ext));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return 'https://drive.google.com/file/d/' + file.getId() + '/view';
}

// ---- small checks ----
function fail(msg) { const e = new Error(msg); e.player = true; throw e; }
const lower = s => String(s || '').trim().toLowerCase();
const okDevice = d => typeof d === 'string' && /^[a-z0-9]{6,16}$/.test(d);
function str(v, max) {
  if (v == null) return '';
  return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
function name(v) {
  const n = str(v, 30);
  if (!n) fail('Type your player name.');
  if (!/^[\p{L}\p{N} ._'-]+$/u.test(n)) fail('Player names can use letters, numbers, spaces and . _ \' -');
  return n;
}
function pick(v, list, what) { if (!list.includes(v)) fail('Unknown ' + what + '.'); return v; }
function stars(v, what) { const n = Number(v); if (!(n >= 1 && n <= 5 && n * 2 === Math.round(n * 2))) fail('Pick a ' + what + ' from 1 to 5.'); return n; }
function rateOk(form, device) {
  const [max, secs] = RATE[form], c = CacheService.getScriptCache(), k = 'rate:' + form + ':' + device;
  const n = Number(c.get(k) || 0);
  if (n >= max) return false;
  c.put(k, String(n + 1), secs);
  return true;
}
function sha256(t) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Run this once from the editor (pick "setup" and press Run) to give the script its Drive and Sheets permissions.
function setup() {
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  if (!it.hasNext()) DriveApp.createFolder(PHOTO_FOLDER);
  makeStaffCodes();
  Logger.log('Ready: ' + book().getName() + '. This week: ' + JSON.stringify(weekWord(book())));
}

// Gives every name in the Staff tab a secret code if it has none yet (Maestro is added if the tab is empty).
// Run it from the editor after adding a reviewer. The codes stay in the Sheet; never put them in the repository.
function makeStaffCodes() {
  const ss = book(), t = table(ss, ensureTab(ss, 'Staff', ['player', 'code']));
  if (!t.rows.length) append(t.sh, {player: 'Maestro', code: ''});
  const rows = t.sh.getDataRange().getValues(), c = rows[0].indexOf('code');
  for (let i = 1; i < rows.length; i++) if (rows[i][0] && !rows[i][c]) t.sh.getRange(i + 1, c + 1).setValue("'" + Utilities.getUuid().replace(/-/g, '').slice(0, 10));
  Logger.log('Staff codes are in the Staff tab.');
}
