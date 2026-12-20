// Coordinates for the Leonida map.
// Game metres: x grows east, y grows north. The map tiles follow the gtadb.org layout:
// the world is 32,768 m across, origin at its centre, 32 m per pixel at zoom 0.
(function () {
  const Z0 = 32;

  // ---- Leonida addresses: a named grid. Each 100 m column going east has an adjective,
  // each 100 m row going south has a Florida noun, and two digits step 10 m east, then 10 m south.
  const cap = w => w[0].toUpperCase() + w.slice(1);
  const AW = window.PS_WORDS[0].map(cap), BW = window.PS_WORDS[1].map(cap);
  const AX = -16400, AY = 16400;

  function address(x, y, digits = true) {
    const c = Math.floor((x - AX) / 100), r = Math.floor((AY - y) / 100);
    if (c < 0 || c >= AW.length || r < 0 || r >= BW.length) return null;
    if (!digits) return `${AW[c]} ${BW[r]}`;
    const e = Math.floor((x - AX - c * 100) / 10), s = Math.floor((AY - y - r * 100) / 10);
    return `${AW[c]} ${BW[r]} ${e}${s}`;
  }

  const NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  // Reads "Knockoff Hitchhiker 85" (or "knockoff hitchhiker eight five"). Returns the centre of that spot.
  function parseAddress(s) {
    const t = String(s).trim().toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
      .map(w => NUMW.includes(w) ? String(NUMW.indexOf(w)) : w);
    if (t.length < 2) return null;
    const c = AW.findIndex(w => w.toLowerCase() === t[0]), r = BW.findIndex(w => w.toLowerCase() === t[1]);
    if (c < 0 || r < 0) return null;
    const d = t.slice(2).join('');
    if (d && !/^\d\d$/.test(d)) return null;
    const fx = d ? +d[0] * 10 + 5 : 50, fy = d ? +d[1] * 10 + 5 : 50;
    return {x: AX + c * 100 + fx, y: AY - r * 100 - fy, full: !!d,
      key: `${AW[c]} ${BW[r]}${d ? ' ' + d : ''}`.toLowerCase()};
  }

  // ---- 1 km lettered grid squares, land area only (A-N west to east, 1-18 north to south).
  const GX = -10000, GY = 9500, GS = 1000, COLS = 14, ROWS = 18, LET = 'ABCDEFGHIJKLMN';
  function grid(x, y) {
    const c = Math.floor((x - GX) / GS), r = Math.floor((GY - y) / GS);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    return `${LET[c]}-${r + 1}`;
  }
  function parseGrid(s) {
    const m = String(s).trim().toUpperCase().match(/^([A-N])\s*-?\s*(\d{1,2})$/);
    if (!m) return null;
    const c = LET.indexOf(m[1]), r = +m[2] - 1;
    if (r < 0 || r >= ROWS) return null;
    return {x: GX + (c + .5) * GS, y: GY - (r + .5) * GS};
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // The search circle is drawn around a point that is nudged away from the real spot,
  // so the centre of the circle never gives the cache away. Same nudge every time for a cache.
  function fuzz(c) {
    if (!c.radius) return {x: c.x, y: c.y};
    let h = 0; for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const ang = (h % 360) * Math.PI / 180, k = .25 + (h % 7) / 20; // 25-55 % of the radius
    return {x: c.x + Math.cos(ang) * c.radius * k, y: c.y + Math.sin(ang) * c.radius * k};
  }

  window.PS_GEO = {Z0, address, parseAddress, grid, parseGrid, dist, fuzz, AW, BW, GX, GY, GS, COLS, ROWS, LET,
    toLL: (x, y) => L.latLng(-(16384 - y) / Z0, (x + 16384) / Z0),
    fromLL: ll => ({x: ll.lng * Z0 - 16384, y: 16384 + ll.lat * Z0})};
})();
