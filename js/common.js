// Shared pieces for every page: header, footer, cache types, map setup, small helpers.
(function () {
  const G = window.PS_GEO;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const rot13 = s => s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 13) % 26 + b); });

  const TYPES = {
    Photohunt: {c: '#e0603a', k: '📷', d: 'Just the photo. Work out where it was taken. Hints cost points: region, town, 100 m address, exact address.'},
    Traditional: {c: '#2e9e5b', k: 'T', d: 'One spot, one photo clue. Go there and match the photo.'},
    Multi: {c: '#f08a24', k: 'M', d: 'Several stages. Each spot gives you the clue to the next.'},
    Mystery: {c: '#2f6fd6', k: '?', d: 'Solve a puzzle from signs, stores or radio to get the real spot.'},
    Virtual: {c: '#0f8f8f', k: 'V', d: 'A landmark worth seeing. Answer a question only someone there would know.'},
    Letterbox: {c: '#9a6b2f', k: 'L', d: 'Start at a landmark and follow walking directions to the spot.'},
    'Dress Code': {c: '#d43f8d', k: 'D', d: 'Find a certain in-game outfit first, then take your photo at the spot wearing it.'}
  };
  const typeOf = t => TYPES[t] || {c: '#8a8f93', k: '•', d: ''};

  // ---- header and footer ----
  const NAV = [['index.html', 'Photohunts'], ['map.html', 'Map'], ['hide.html', 'Hide a cache'], ['log.html', 'Log a find'], ['help.html', 'Help']];
  const CREDIT = 'Map art by the fan site <a href="https://gtadb.org">gtadb.org</a>, shared freely under a <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons</a> license. Not made by us or Rockstar.';
  function chrome() {
    const here = location.pathname.split('/').pop() || 'index.html';
    const top = document.createElement('div');
    top.innerHTML = `<div class="beta">Private beta. Hide and Log forms show what they would send; nothing is saved yet. <a class="ver" href="settings.html#changes" title="Site version: see what changed">v${esc(String(window.PS_CONFIG?.version || '?'))}${window.PS_CONFIG?.beta ? ' B' : ''}</a></div>
<header class="top"><a class="logo" href="index.html"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="none" stroke="#ff5c4d" stroke-width="3" stroke-dasharray="5 4"/><path d="M17 7c-4 0-7 3-7 7 0 5 7 12 7 12s7-7 7-12c0-4-3-7-7-7z" fill="#f2dcae"/><circle cx="17" cy="14" r="3" fill="#0f3a42"/></svg><span>Pause &amp; Seek<small>Caching Leonida Style</small></span></a>
<nav aria-label="Main">${NAV.map(([h, t]) => `<a href="${h}"${h === here || (here === 'cache.html' && h === 'index.html') ? ' aria-current="page"' : ''}>${t}</a>`).join('')}<a href="points.html" class="score"${here === 'points.html' ? ' aria-current="page"' : ''} title="Your points"><span aria-hidden="true">★</span> <b id="ps-score">${PS_POINTS.balance()}</b> pts</a></nav></header>`;
    document.body.prepend(...top.children);
    document.addEventListener('ps-points', () => { const b = document.getElementById('ps-score'); if (b) b.textContent = PS_POINTS.balance(); });
    if (!document.body.classList.contains('full')) {
      const f = document.createElement('footer');
      f.className = 'foot';
      f.innerHTML = `${CREDIT} Fan project, not affiliated with Rockstar Games. <a href="help.html#rules">18+</a>. <a href="credits.html">Credits</a> · <a href="help.html">Help</a> · <a href="points.html">Points</a> · <a href="review.html">Reviewers</a> · <a href="settings.html">Settings</a>`;
      document.body.append(f);
    }
  }

  // ---- maps ----
  function makeMap(el, opts = {}) {
    const map = L.map(el, {crs: L.CRS.Simple, minZoom: -1, maxZoom: 8, zoomSnap: .5, ...opts});
    map.attributionControl?.setPrefix(false);
    L.tileLayer('tiles/{z}/{x}_{y}.jpg', {tileSize: 1024, minZoom: -1, maxZoom: 8, minNativeZoom: 0, maxNativeZoom: 5, noWrap: true,
      errorTileUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQn7ABAAJhAXAiq59lAAAAAElFTkSuQmCC',
      bounds: L.latLngBounds(G.toLL(-16384, -16384), G.toLL(16384, 16384)),
      attribution: CREDIT}).addTo(map);
    return map;
  }
  function pinIcon(c, label) {
    const t = typeOf(c.type), grey = c.status === 'needs-location';
    return L.divIcon({className: '', iconSize: [30, 30], iconAnchor: [15, 38], popupAnchor: [0, -36],
      html: `<div class="pin" style="background:${grey ? '#8a8f93' : t.c}"><span>${esc(label ?? (grey ? '?' : t.k))}</span></div>`});
  }
  function circleFor(c, map) {
    if (!c.radius) return null;
    const f = G.fuzz(c), t = typeOf(c.type), grey = c.status === 'needs-location';
    return L.circle(G.toLL(f.x, f.y), {radius: c.radius / G.Z0, color: grey ? '#8a8f93' : t.c, weight: 2, fillOpacity: .12,
      dashArray: grey || c.tags.includes('Approximate spot') ? '6 6' : null, interactive: false}).addTo(map);
  }
  // Where a pin goes: the circle's centre for caches with a circle, the posted point otherwise.
  const shown = c => c.radius ? G.fuzz(c) : {x: c.x, y: c.y};

  const dots = v => `<span class="dots" aria-hidden="true">${Array.from({length: 5}, (_, i) => `<i class="${v >= i + 1 ? 'f' : v > i ? 'h' : ''}"></i>`).join('')}</span>`;

  // ---- Mystery answers: the page keeps a SHA-256 of the answer, never the answer itself ----
  async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  async function checkAnswer(c, text) {
    const a = G.parseAddress(text);
    if (!a || !a.full) return {ok: false, msg: 'Type a full address, like Sweaty Gator 47.'};
    return (await sha(a.key)) === c.answerHash ? {ok: true, x: a.x, y: a.y, msg: 'Correct! The final spot is now on the map.'} : {ok: false, msg: 'Not quite. Check your digits and try again.'};
  }

  // nearest other cache (real spots), for the nearby-caches check. A Mystery's posted point isn't a real spot, so it's skipped.
  function nearest(p, caches, skipId) {
    let best = null;
    for (const c of caches) { if (c.id === skipId || c.type === 'Mystery' || c.status === 'needs-location') continue; const d = G.dist(p, c); if (!best || d < best.d) best = {c, d}; }
    return best;
  }

  // ---- hidden word game: the week's word sits somewhere on the site, small and findable ----
  function hiddenWord() { const h = window.PS_CONFIG?.hiddenWord; return h && h.code ? rot13(h.code).toUpperCase() : ''; }
  function placeWord() {
    const h = window.PS_CONFIG?.hiddenWord, w = hiddenWord();
    if (!w || !h.spot) return;
    const [page, query] = h.spot.page.split('?'), here = location.pathname.split('/').pop() || 'index.html';
    if (page !== here) return;
    if (query) { const want = new URLSearchParams(query), have = new URLSearchParams(location.search); for (const [k, v] of want) if (have.get(k) !== v) return; }
    let tries = 0;
    (function put() { // some spots are drawn after data loads, so try for a few seconds
      const el = document.querySelector(h.spot.selector);
      if (el) { if (!document.querySelector('.hw')) el.insertAdjacentHTML(h.spot.how || 'beforeend', `<span class="hw" title="You found this week's hidden word!">${esc(w)}</span>`); }
      else if (tries++ < 20) setTimeout(put, 250);
    })();
  }
  document.addEventListener('DOMContentLoaded', placeWord);

  window.PS = {CREDIT, hiddenWord, $, esc, rot13, TYPES, typeOf, chrome, makeMap, pinIcon, circleFor, shown, dots, checkAnswer, nearest,
    fmtM: G.len};
  // units switch in the footer: saved for this player, page reloads so every distance redraws
  document.addEventListener('click', e => { if (e.target.id === 'unitsbtn') { G.setUnits(G.units() === 'metric' ? 'imperial' : 'metric'); location.reload(); } });
  document.addEventListener('DOMContentLoaded', chrome);
})();
