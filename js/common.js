// Shared pieces for every page: header, footer, cache types, map setup, small helpers.
(function () {
  const G = window.PS_GEO;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const rot13 = s => s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 13) % 26 + b); });

  const TYPES = {
    Photohunt: {c: '#e0603a', k: '📷', d: 'Just the photo. Work out where it was taken. Hints cost points: region, town, neighborhood, exact.'},
    Traditional: {c: '#2e9e5b', k: 'T', d: 'One spot, one photo clue. Go there and match the photo.'},
    Multi: {c: '#f08a24', k: 'M', d: 'Several stages. Each spot gives you the clue to the next.'},
    Mystery: {c: '#2f6fd6', k: '?', d: 'Solve a puzzle from signs, stores or radio to get the real spot.'},
    Virtual: {c: '#0f8f8f', k: 'V', d: 'A landmark worth seeing. Answer a question only someone there would know.'},
    Letterbox: {c: '#9a6b2f', k: 'L', d: 'Start at a landmark and follow walking directions to the spot.'},
    'Dress Code': {c: '#d43f8d', k: 'D', d: 'Find a certain in-game outfit first, then take your photo at the spot wearing it.'}
  };
  const typeOf = t => TYPES[t] || {c: '#8a8f93', k: '•', d: ''};

  // ---- header and footer ----
  // [page, full label, short label for phones]
  const NAV = [['index.html', 'Games', 'Games'], ['map.html', 'Map', 'Map'], ['hide.html', 'Hide a cache', 'Hide'], ['log.html', 'Log a find', 'Log'], ['leaderboard.html', 'Leaders', 'Ranks'], ['help.html', 'Help', 'Help']];
  const GAMES = [['hunt', 'index.html', 'Photohunts', 'Just a photo. Hidden by players and by us.'],
    ['collect', 'completionist.html', 'Completionist', 'The game\'s own collectibles. Words only.'],
    ['puzzle', '', 'Puzzle Hunts', 'Coming soon.']];
  const CREDIT = 'Map art by the fan site <a href="https://gtadb.org">gtadb.org</a>, shared freely under a <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons</a> license. Not made by us or Rockstar.';
  function chrome() {
    const here = location.pathname.split('/').pop() || 'index.html';
    const top = document.createElement('div');
    top.innerHTML = `<div class="beta">Private beta. <a class="ver" href="settings.html#changes" title="Site version: see what changed">v${esc(String(window.PS_CONFIG?.version || '?'))}${window.PS_CONFIG?.beta ? ' B' : ''}</a></div>
<header class="top"><a class="logo" href="index.html"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="none" stroke="#ff5c4d" stroke-width="3" stroke-dasharray="5 4"/><path d="M17 7c-4 0-7 3-7 7 0 5 7 12 7 12s7-7 7-12c0-4-3-7-7-7z" fill="#f2dcae"/><circle cx="17" cy="14" r="3" fill="#0f3a42"/></svg><span>Pause &amp; Seek<small>Caching Leonida Style</small></span></a>
<nav aria-label="Main">${NAV.map(([h, t, s]) => `<a href="${h}"${h === here || (h === 'index.html' && ['cache.html', 'completionist.html'].includes(here)) ? ' aria-current="page"' : ''}><span class="nl">${t}</span><span class="ns">${s}</span></a>`).join('')}<a href="points.html" class="score"${here === 'points.html' ? ' aria-current="page"' : ''} title="Your points"><span aria-hidden="true">★</span> <b id="ps-score">${PS_POINTS.balance()}</b><span class="nl"> pts</span></a></nav></header>`;
    // The three games, on the front page of each one.
    const game = document.body.dataset.game;
    if (game) {
      const g = document.createElement('div');
      g.className = 'games'; g.setAttribute('role', 'navigation'); g.setAttribute('aria-label', 'Games');
      g.innerHTML = GAMES.map(([k, h, t, d]) => h ? `<a href="${h}"${k === game ? ' aria-current="page"' : ''}><b>${t}</b><span>${d}</span></a>` : `<div><b>${t}</b><span>${d}</span></div>`).join('');
      top.append(g);
    }
    document.body.prepend(...top.children);
    document.addEventListener('ps-points', () => { const b = document.getElementById('ps-score'); if (b) b.textContent = PS_POINTS.balance(); });
    if (!document.body.classList.contains('full')) {
      const f = document.createElement('footer');
      f.className = 'foot';
      f.innerHTML = `${CREDIT} Fan project, not affiliated with Rockstar Games. <a href="help.html#rules">18+</a>. <a href="about.html">About</a> · <a href="privacy.html">Privacy</a> · <a href="credits.html">Credits</a> · <a href="help.html">Help</a> · <a href="fame.html">Hall of fame</a> · <a href="points.html">Points</a> · <a href="leaderboard.html">Leaderboards</a> · <a href="review.html">Reviewers</a> · <a href="settings.html">Settings</a>`;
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

  // ---- Mystery answers: the Sheet checks them; the page never holds the answer ----
  async function checkAnswer(c, text) {
    const a = G.parseAddress(text);
    if (!a || !a.full) return {ok: false, msg: 'Type a full address, like Sweaty Gator 47.'};
    const r = await PS_DATA.checkAnswer(c.id, a.key);
    if (r.preview || (!r.ok && !r.data)) return {ok: false, msg: 'Answers are checked by the Google Sheet, and it can\'t be reached right now.'};
    if (!r.ok) return {ok: false, msg: r.data.error || 'That didn\'t go through. Try again in a moment.'};
    return r.data.correct ? {ok: true, x: a.x, y: a.y, msg: 'Correct! The final spot is now on the map.'} : {ok: false, msg: 'Not quite. Check your digits and try again.'};
  }

  // nearest other cache (real spots), for the nearby-caches check. A Mystery's posted point isn't a real spot, so it's skipped.
  function nearest(p, caches, skipId) {
    let best = null;
    for (const c of caches) { if (c.id === skipId || c.type === 'Mystery' || c.status === 'needs-location' || c.x == null) continue; const d = G.dist(p, c); if (!best || d < best.d) best = {c, d}; }
    return best;
  }

  // ---- hidden word game: the week's word sits somewhere on the site, small and findable ----
  // The word and its spot live in the Google Sheet, which sends the word only to the page it's hidden on.
  async function placeWord() {
    const h = await window.PS_DATA?.hiddenWord().catch(() => null);
    if (!h || !h.word || !h.selector) return;
    let tries = 0;
    (function put() { // some spots are drawn after data loads, so try for a few seconds
      const el = document.querySelector(h.selector);
      if (el) { if (!document.querySelector('.hw')) el.insertAdjacentHTML(h.how || 'beforeend', `<span class="hw" title="You found this week's hidden word!">${esc(h.word)}</span>`); }
      else if (tries++ < 20) setTimeout(put, 250);
    })();
  }
  document.addEventListener('DOMContentLoaded', placeWord);

  window.PS = {CREDIT, $, esc, rot13, TYPES, typeOf, chrome, makeMap, pinIcon, circleFor, shown, dots, checkAnswer, nearest,
    fmtM: G.len};
  // units switch in the footer: saved for this player, page reloads so every distance redraws
  document.addEventListener('click', e => { if (e.target.id === 'unitsbtn') { G.setUnits(G.units() === 'metric' ? 'imperial' : 'metric'); location.reload(); } });
  document.addEventListener('DOMContentLoaded', chrome);

  // ---- installable app: the service worker (sw.js) lets Android phones share screenshots straight to Log a find ----
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Chrome offers an install prompt; Help's "Share from your phone" section shows an Install button when it's available.
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); const b = document.getElementById('installbtn'); if (!b) return;
    b.hidden = false; b.onclick = () => { e.prompt(); b.hidden = true; };
  });
})();
