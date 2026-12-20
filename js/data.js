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
    let rows;
    if (cfg.source === 'sheet' && cfg.sheetCsvUrl) {
      const r = await fetch(cfg.sheetCsvUrl, {cache: 'no-store'});
      if (!r.ok) throw new Error('Could not read the Google Sheet (' + r.status + ')');
      rows = parseCSV(await r.text());
    } else {
      const r = await fetch('data/caches.json', {cache: 'no-cache'});
      if (!r.ok) throw new Error('Could not read data/caches.json (' + r.status + ')');
      rows = await r.json();
    }
    cache = rows.map(clean).filter(c => c.id && c.status !== 'archived' && c.status !== 'private');
    return cache;
  }
  async function getCache(id) { return (await getCaches()).find(c => c.id === id) || null; }

  // Hide and Log submissions. With no submitUrl the site is in preview mode:
  // nothing leaves the browser, and the page shows what would have been sent.
  async function submit(kind, payload) {
    const record = {kind, submittedAt: new Date().toISOString(), ...payload};
    if (!cfg.submitUrl) return {preview: true, record};
    // Apps Script web apps accept a plain-text POST without a CORS preflight.
    const r = await fetch(cfg.submitUrl, {method: 'POST', body: JSON.stringify(record)});
    return {preview: false, record, response: await r.text()};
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

  window.PS_DATA = {getCaches, getCache, getPlaces, nearestTown, nearestRegion, submitHide: p => submit('hide', p), submitLog: p => submit('log', p), submitReport: p => submit('report', p), parseCSV};
})();
