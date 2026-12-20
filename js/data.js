// Data layer. Every page asks this file for caches and hands it submissions,
// so moving from the JSON file to a Google Sheet only changes js/config.js.
//
// A cache is one flat row, the same columns as the Sheet's "Caches" tab:
//   id, name, type, status, difficulty, terrain, x, y, radius, region, town, area,
//   photo, clue, hint, logCondition, tags, note, answerHash, hider, published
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
    for (const k of NUM) o[k] = o[k] === '' || o[k] == null ? 0 : Number(o[k]);
    o.tags = Array.isArray(o.tags) ? o.tags : String(o.tags || '').split(';').map(s => s.trim()).filter(Boolean);
    o.status = o.status || 'published';
    return o;
  }

  let cache = null;
  async function getCaches() {
    if (cache) return cache;
    let rows = null;
    // The Sheet's Caches tab, read through the Apps Script web app (or a published CSV link).
    const sheetUrl = cfg.sheetCsvUrl || (cfg.submitUrl ? cfg.submitUrl + '?tab=caches' : '');
    if (cfg.source === 'sheet' && sheetUrl) {
      try {
        const r = await fetch(sheetUrl, {cache: 'no-store'});
        if (!r.ok) throw new Error(r.status);
        rows = parseCSV(await r.text());
        if (!rows.length || !('id' in rows[0])) rows = null;
      } catch (e) { console.warn('Google Sheet not reachable, using data/caches.json', e); rows = null; }
    }
    if (!rows) {
      const r = await fetch('data/caches.json', {cache: 'no-cache'});
      if (!r.ok) throw new Error('Could not read data/caches.json (' + r.status + ')');
      rows = await r.json();
    }
    cache = rows.map(clean).filter(c => c.id && c.status !== 'archived' && c.status !== 'private');
    return cache;
  }
  async function getCache(id) { return (await getCaches()).find(c => c.id === id) || null; }

  // This browser's id, so points bought before a player name is typed can be matched up later.
  function device() {
    try { let d = localStorage.getItem('ps-device'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('ps-device', d); } return d; } catch (e) { return ''; }
  }
  // The player name last typed into a Log or Hide form, remembered in this browser.
  const getPlayer = () => { try { return localStorage.getItem('ps-player') || ''; } catch (e) { return ''; } };
  const setPlayer = n => { try { if (n) localStorage.setItem('ps-player', n); } catch (e) {} };

  // Photos go to the Sheet's Drive folder shrunk to at most 1600 px wide, as JPEG.
  const fileInfo = f => ({name: f.name, sizeKB: Math.round(f.size / 1024), type: f.type});
  function shrink(f) {
    return new Promise(res => {
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        res({name: f.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', data: cv.toDataURL('image/jpeg', 0.85).split(',')[1]});
      };
      img.onerror = () => { URL.revokeObjectURL(url); res(fileInfo(f)); };
      img.src = url;
    });
  }

  // Submissions. With no submitUrl the site is in preview mode:
  // nothing leaves the browser, and the page shows what would have been sent.
  // Photo fields can be File objects; they're uploaded (or, in preview, listed by name and size).
  async function submit(kind, payload) {
    const record = {form: kind, submittedAt: new Date().toISOString(), ...payload, device: device()};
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
      return {preview: false, record, ok: r.ok && data.ok !== false, data};
    } catch (e) {
      return {preview: false, record, ok: false, data: {error: String(e)}};
    }
  }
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

  window.PS_DATA = {getCaches, getCache, getPlaces, nearestTown, nearestRegion, submitHide: p => submit('hide', p), submitLog: p => submit('log', p), submitReport: p => submit('report', p), submitPoints: p => submit('points', p), getPlayer, parseCSV};
})();
