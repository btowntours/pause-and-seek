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

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // The search circle is drawn around a point that is nudged away from the real spot,
  // so the centre of the circle never gives the cache away. Same nudge every time for a cache.
  function fuzz(c) {
    if (!c.radius) return {x: c.x, y: c.y};
    let h = 0; for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const ang = (h % 360) * Math.PI / 180, k = .25 + (h % 7) / 20; // 25-55 % of the radius
    return {x: c.x + Math.cos(ang) * c.radius * k, y: c.y + Math.sin(ang) * c.radius * k};
  }

  // ---- units: miles/feet (default, like the game's own map) or metric. Saved per player in this browser. ----
  const UKEY = 'ps-units';
  const units = () => { try { return localStorage.getItem(UKEY) === 'metric' ? 'metric' : 'imperial'; } catch (e) { return 'imperial'; } };
  const setUnits = u => { try { localStorage.setItem(UKEY, u === 'metric' ? 'metric' : 'imperial'); } catch (e) {} };
  // A distance in game metres, written in the player's units.
  function len(m) {
    if (units() === 'metric') return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';
    const ft = m * 3.28084;
    if (ft < 1000) return (ft < 100 ? Math.round(ft) : Math.round(ft / 10) * 10) + ' ft';
    const mi = ft / 5280;
    return mi.toFixed(mi < 10 ? 1 : 0) + ' mi';
  }

  window.PS_GEO = {Z0, address, parseAddress, dist, fuzz, AW, BW, AX, AY, units, setUnits, len,
    toLL: (x, y) => L.latLng(-(16384 - y) / Z0, (x + 16384) / Z0),
    fromLL: ll => ({x: ll.lng * Z0 - 16384, y: 16384 + ll.lat * Z0})};
})();
