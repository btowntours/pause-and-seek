// Data layer. Every page asks this file for caches and hands it submissions,
// so moving from the JSON file to a Google Sheet only changes js/config.js.
//
// A cache is one flat row, the same columns as the Sheet's "Caches" tab:
//   id, name, type, status, difficulty, terrain, x, y, radius, region, town, area,
//   photo, clue, hint, logCondition, tags, note, answerHash, hider, published
// For Photohunts the Sheet leaves out x, y, radius, region, town, area, clue, hint and note
// (they come back one hint at a time through reveal()), and every row leaves out answerHash.
// status: published | needs-location | private (not shown on the site) | archived
(function () {
  const cfg = window.PS_CONFIG;
  const NUM = ['difficulty', 'terrain', 'x', 'y', 'radius'];

  // Small CSV reader (handles quotes, commas and line breaks inside quotes).
  function parseCSV(text) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; }
        else if (ch === '"') q = false;
        else f += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(f); rows.push(row); row = []; f = '';
      } else f += ch;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    const head = (rows.shift() || []).map(h => h.trim());
    return rows.filter(r => r.some(v => v.trim() !== ''))
      .map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
  }

  function clean(c) {
    const o = {...c};
    for (const k of NUM) o[k] = o[k] === '' || o[k] == null ? (k === 'x' || k === 'y' ? null : 0) : Number(o[k]);
    o.tags = Array.isArray(o.tags) ? o.tags : String(o.tags || '').split(';').map(s => s.trim()).filter(Boolean);
    o.status = o.status || 'published';
    return o;
  }

  // This browser's id, so the Sheet can tell which points and hints are whose.
  function device() {
    try { let d = localStorage.getItem('ps-device'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('ps-device', d); } return d; } catch (e) { return ''; }
  }
  // The player name last typed into a Log or Hide form, remembered in this browser.
  const getPlayer = () => { try { return localStorage.getItem('ps-player') || ''; } catch (e) { return ''; } };
  // Reviewers type their staff code into Settings once per browser; the Sheet checks it.
  const staffCode = () => { try { return localStorage.getItem('ps-staff') || ''; } catch (e) { return ''; } };
  const setStaffCode = c => { try { c ? localStorage.setItem('ps-staff', c) : localStorage.removeItem('ps-staff'); } catch (e) {} };
  const setPlayer = n => { try { if (n) localStorage.setItem('ps-player', n); } catch (e) {} };
  // The save code the Sheet handed this browser when its player name was claimed. Shown once, kept here
  // so Settings can show it again. The Sheet keeps only a scrambled copy, so it can't be looked up.
  const saveCode = () => { try { return JSON.parse(localStorage.getItem('ps-save') || 'null'); } catch (e) { return null; } };
  const keepSave = (player, code) => { try { localStorage.setItem('ps-save', JSON.stringify({player, code})); } catch (e) {} };
  // One-time card for a brand-new save code.
  const saveCard = (code, player) => `<div class="card savecard"><h2>Your save code</h2>
    <p class="savecode">${PS.esc(code)}</p>
    <p><b>Screenshot this or write it down.</b> It's the only way to use the name <b>${PS.esc(player)}</b> on another phone or browser, or after you clear this one. Type your name and this code on the <a href="settings.html#player">Settings</a> page there, and your points come with you.</p>
    <p class="note">We keep only a scrambled copy, so we can't look it up or reset it. Lose it, and you'll pick a new name.</p></div>`;

  // One call to the Sheet per page: the public cache list, this browser's points and earned hints,
  // and the hidden word if it's on this page. Exact spots and hint answers never sit in a public file:
  // the Sheet hands out only what this browser has paid for or found.
  //
  // Speed: the Sheet takes a second or two to answer, so each browser keeps a copy of the last answer
  // (the public cache list and its own points and hints, never the hidden word). Pages draw straight away
  // from that copy, and redraw when the fresh answer arrives ('ps-caches' and 'ps-points' events).
  let state = null, reveals = {};
  const SKEY = 'ps-state-v1';
  const here = () => (location.pathname.split('/').pop() || 'index.html') + location.search;
  const kept = (() => { try { const k = JSON.parse(localStorage.getItem(SKEY) || 'null'); return k && Array.isArray(k.caches) && Date.now() - k.t < 7 * 864e5 ? k : null; } catch (e) { return null; } })();
  if (kept) useMe(kept.me, true);
  function loadState() {
    if (state) return state;
    state = (async () => {
      if (cfg.source !== 'sheet' || !cfg.submitUrl) return null;
      try {
        const u = cfg.submitUrl + '?tab=state&device=' + encodeURIComponent(device()) + '&page=' + encodeURIComponent(here());
        const r = await fetch(u, {cache: 'no-store'});
        if (!r.ok) throw new Error(r.status);
        const d = await r.json();
        if (!Array.isArray(d.caches)) throw new Error(d.error || 'no caches');
        useMe(d.me);
        try { localStorage.setItem(SKEY, JSON.stringify({t: Date.now(), caches: d.caches, me: d.me || null})); } catch (e) {}
        if (cache && kept && JSON.stringify(kept.caches) !== JSON.stringify(d.caches)) {
          cache = tidy(d.caches);
          document.dispatchEvent(new CustomEvent('ps-caches'));
        }
        return d;
      } catch (e) { console.warn('Google Sheet not reachable, using data/caches.json', e); return null; }
    })();
    return state;
  }
  // The Sheet's copy of this browser's points is the real one; the browser keeps a copy for the score in the corner.
  function useMe(me, quiet) {
    if (!me) return;
    reveals = me.reveals || {};
    if (!quiet) window.PS_POINTS?.setLedger(me.ledger || []);
  }
  const reveal = id => reveals[id] || null;
  const online = async () => !!(await loadState());

  let cache = null;
  const tidy = rows => rows.map(clean).filter(c => c.id && c.status !== 'archived' && c.status !== 'private');
  // fresh: wait for the Sheet instead of using this browser's copy (a cache page for a brand-new cache).
  async function getCaches(fresh) {
    if (cache && !fresh) return cache;
    if (kept && !fresh) { loadState(); return (cache = tidy(kept.caches)); }
    const st = await loadState();
    let rows = st ? st.caches : null;
    if (!rows) {
      const r = await fetch('data/caches.json', {cache: 'no-cache'});
      if (!r.ok) throw new Error('Could not read data/caches.json (' + r.status + ')');
      rows = await r.json();
    }
    cache = tidy(rows);
    return cache;
  }
  async function getCache(id) { return (await getCaches()).find(c => c.id === id) || (kept ? (await getCaches(true)).find(c => c.id === id) : null) || null; }
  // This cache page's logs (newest first), straight from the Sheet. null if the Sheet can't be reached.
  async function getLogs() { const st = await loadState(); return st ? st.logs || [] : null; }
  async function getFame() {
    if (!cfg.submitUrl) return [];
    const r = await fetch(cfg.submitUrl + '?tab=fame', {cache: 'no-store'});
    const d = await r.json(); if (!Array.isArray(d.fame)) throw new Error(d.error || 'no list');
    return d.fame;
  }
  // The leaderboards, with this player's own places. null if the Sheet can't be reached.
  async function getBoards() {
    if (!cfg.submitUrl) return null;
    try {
      const r = await fetch(cfg.submitUrl + '?tab=leaderboard&player=' + encodeURIComponent(getPlayer()), {cache: 'no-store'});
      const d = await r.json();
      return d && d.boards ? d : null;
    } catch (e) { return null; }
  }
  // The Completionist game: every live collectible (words only), what this browser has bought and found, and who
  // found the one with this id. null if the Sheet can't be reached.
  async function getCollect(id) {
    if (!cfg.submitUrl) return null;
    try {
      const r = await fetch(cfg.submitUrl + '?tab=collect&device=' + encodeURIComponent(device()) + '&id=' + encodeURIComponent(id || ''), {cache: 'no-store'});
      const d = await r.json();
      return Array.isArray(d.items) ? d : null;
    } catch (e) { return null; }
  }
  // The Scavenger Hunt: this week's list, what this browser has found, and other players' photos of one thing
  // (only once this browser has found it). null if the Sheet can't be reached.
  async function getScav(id) {
    if (!cfg.submitUrl) return null;
    try {
      const r = await fetch(cfg.submitUrl + '?tab=scav&device=' + encodeURIComponent(device()) + '&id=' + encodeURIComponent(id || ''), {cache: 'no-store'});
      const d = await r.json();
      return d.ok && 'hunt' in d ? d : null;
    } catch (e) { return null; }
  }
  // The words alone (data/completionist.json), for when the Sheet can't be reached.
  const getCollectWords = () => fetch('data/completionist.json').then(r => r.json()).catch(() => []);
  // A Drive photo's picture link (proof photos are shared as "anyone with the link").
  const photoUrl = (id, w = 800) => 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + w;
  async function hiddenWord() { const st = await loadState(); return st?.word || null; }

  // Photos are shrunk in the browser to about 300 KB (JPEG, at most 1600 px) before they're sent.
  const fileInfo = f => ({name: f.name, sizeKB: Math.round(f.size / 1024), type: f.type});
  const TARGET = 300 * 1024;
  function shrink(f) {
    return new Promise(res => {
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let side = 1600, q = .82, data = '';
        for (let i = 0; i < 8; i++) {
          const k = Math.min(1, side / Math.max(img.width, img.height)), cv = document.createElement('canvas');
          cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          data = cv.toDataURL('image/jpeg', q).split(',')[1];
          if (data.length * .75 <= TARGET) break;
          if (q > .6) q -= .1; else side = Math.round(side * .8);
        }
        res({name: f.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', data, sizeKB: Math.round(data.length * .75 / 1024)});
      };
      img.onerror = () => { URL.revokeObjectURL(url); res({error: 'not an image', ...fileInfo(f)}); };
      img.src = url;
    });
  }

  // Sends a form to the Sheet. With no submitUrl the site is in preview mode: nothing leaves the browser.
  // Photo fields can be File objects; they're shrunk and uploaded (or, in preview, listed by name and size).
  async function submit(kind, payload) {
    const record = {form: kind, ...payload, device: device()};
    const sc = staffCode(); if (sc) record.staffCode = sc;
    if (record.player || record.hider) setPlayer(record.player || record.hider);
    if (!record.player && kind !== 'hide') record.player = getPlayer();
    const live = !!cfg.submitUrl;
    for (const k of Object.keys(record)) if (record[k] instanceof File) record[k] = live ? await shrink(record[k]) : fileInfo(record[k]);
    if (!live) return {preview: true, record};
    try {
      // Apps Script web apps accept a plain-text POST without a CORS preflight.
      const r = await fetch(cfg.submitUrl, {method: 'POST', body: JSON.stringify(record)});
      const text = await r.text();
      let data = {}; try { data = JSON.parse(text); } catch (e) {}
      // Right save code from a new browser: carry on as that player's browser.
      if (data.adoptDevice) { try { localStorage.setItem('ps-device', data.adoptDevice); } catch (e) {} }
      if (data.saveCode) keepSave(record.player || record.hider, data.saveCode);
      if (data.me) useMe(data.me);
      return {preview: false, record, ok: r.ok && data.ok === true, data};
    } catch (e) {
      return {preview: false, record, ok: false, data: {error: 'No connection. Try again in a moment.'}};
    }
  }
  loadState();

  // Place names from the in-game map (gtadb.org place labels): [name, kind, x, y, minZoom]
  let places = null;
  async function getPlaces() {
    if (!places) places = (await (await fetch('data/places.json')).json()).map(([name, kind, x, y, minZoom]) => ({name, kind, x, y, minZoom}));
    return places;
  }
  const TOWN_KINDS = ['municipality', 'locality', 'district', 'neighborhood', 'area'];
  async function nearestTown(p) {
    let best = null;
    for (const l of await getPlaces()) if (TOWN_KINDS.includes(l.kind)) { const d = Math.hypot(l.x - p.x, l.y - p.y); if (!best || d < best.d) best = {name: l.name, d}; }
    return best;
  }
  async function nearestRegion(p) {
    let best = null;
    for (const l of await getPlaces()) if (l.kind === 'county' || l.kind === 'major natural') { const d = Math.hypot(l.x - p.x, l.y - p.y); if (!best || d < best.d) best = {name: l.name, d}; }
    return best;
  }

  window.PS_DATA = {getCollect, getCollectWords, buyCoord: (itemId, step) => submit('ccoord', {itemId, step}), buyPhotos: itemId => submit('cphotos', {itemId}),
    collectFind: p => submit('cfind', p), getScav, scavFind: p => submit('scav', p), getCaches, getCache, getLogs, getFame, getBoards, photoUrl,
    flagLog: (logId, reason) => submit('flag', {logId, reason}), fameLog: (logId, on) => submit('fame', {logId, on}), getPlaces, nearestTown, nearestRegion, getPlayer, parseCSV, staffCode, setStaffCode, saveCode, saveCard, reveal, online, hiddenWord, loadState,
    submitHide: p => submit('hide', p), submitLog: p => submit('log', p), submitReport: p => submit('report', p),
    buyHint: id => submit('hint', {cacheId: id}),
    restore: async (player, code) => { const r = await submit('restore', {player, saveCode: code}); if (r.ok) { setPlayer(r.data.player); keepSave(r.data.player, code); } return r; }, checkAnswer: (id, key) => submit('answer', {cacheId: id, key})};
})();
