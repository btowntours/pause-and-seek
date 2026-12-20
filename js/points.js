// Points. Every player starts with a balance to spend on hints; finds, hides and favorites earn.
// Beta: the ledger lives in this browser only (localStorage). With the Google Sheet it moves to a
// "Points" tab so scores follow the player and the leaderboard can be shared.
(function () {
  const RULES = {
    start: 0,          // everyone starts at zero and earns hint points on easy caches first
    // Photohunt hint ladder: what each step reveals and what it costs. Steps are bought in order.
    hints: [
      {key: 'region', label: 'Region', cost: 5},
      {key: 'town', label: 'Town', cost: 10},
      {key: 'square', label: PS_GEO.len(100) + ' address', cost: 20},
      {key: 'exact', label: 'Exact address', cost: 40}
    ],
    // A find earns a base amount plus 10 per difficulty and terrain star.
    findBase: 20, findPerStar: 10,
    firstToFind: 25,   // needs the Sheet: only the server knows who was first
    hidePublished: 50, // needs the Sheet: paid when a reviewer publishes the hide
    favorite: 10,      // needs the Sheet: paid to the hider for each favorite point a finder gives
    hiddenWord: 15     // the week's hidden word, typed into a log: once per week
  };
  const KEY = 'ps-points-v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {ledger: []}; } catch { return {ledger: []}; } };
  const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} document.dispatchEvent(new CustomEvent('ps-points')); };

  const ledger = () => load().ledger;
  const balance = () => RULES.start + ledger().reduce((a, e) => a + e.pts, 0);
  const hintsBought = id => ledger().filter(e => e.kind === 'hint' && e.ref === id).length;
  const hasFound = id => ledger().some(e => e.kind === 'find' && e.ref === id);
  const findValue = c => RULES.findBase + Math.round(RULES.findPerStar * (Number(c.difficulty) + Number(c.terrain)));
  // Easy starters: low difficulty and terrain, a good first find for new players.
  const isEasy = c => Number(c.difficulty) <= 1.5 && Number(c.terrain) <= 1.5 && c.status !== 'needs-location';
  // How many caches of each type this player has found (needs the cache list to look up types).
  const findsByType = caches => { const t = {}; for (const e of ledger()) if (e.kind === 'find') { const c = caches.find(k => k.id === e.ref); if (c) t[c.type] = (t[c.type] || 0) + 1; } return t; };
  const nextHintCost = id => RULES.hints[hintsBought(id)]?.cost ?? null;

  // Each entry is also sent to the Sheet's Points tab once the site has its Apps Script (js/data.js).
  function add(kind, ref, pts, note, send = true) {
    const s = load(); s.ledger.push({t: new Date().toISOString(), kind, ref, pts, note}); save(s);
    if (send && window.PS_DATA?.submitPoints) PS_DATA.submitPoints({kind, ref, pts, note});
  }
  // Buy the next hint for a cache. Returns {ok, step} or {ok:false, why}.
  function buyHint(c, maxSteps = RULES.hints.length) {
    const n = hintsBought(c.id);
    if (n >= maxSteps) return {ok: false, why: 'No more hints for this cache.'};
    const h = RULES.hints[n];
    if (balance() < h.cost) return {ok: false, why: `You need ${h.cost} points for this hint and have ${balance()}. Find an easy cache to earn hint points.`};
    add('hint', c.id, -h.cost, `${h.label} hint: ${c.name}`);
    return {ok: true, step: n + 1};
  }
  function recordFind(c) {
    if (hasFound(c.id)) return 0;
    const v = findValue(c); add('find', c.id, v, `Found ${c.name}`); return v;
  }
  // Beta pays hide points when the form is sent; with the Sheet they're paid when a reviewer publishes it.
  function recordHide(name) {
    if (ledger().some(e => e.kind === 'hide' && e.ref === name)) return 0;
    add('hide', name, RULES.hidePublished, `Hid ${name}`); return RULES.hidePublished;
  }
  // Hidden word bonus, once per week (week = the Monday the word started).
  function recordWord(week) {
    if (ledger().some(e => e.kind === 'word' && e.ref === week)) return 0;
    add('word', week, RULES.hiddenWord, 'Found the hidden word (week of ' + week + ')'); return RULES.hiddenWord;
  }
  // First to find: the Sheet decides and already has the points row, so it's only added here.
  function recordFTF(id, pts) {
    if (ledger().some(e => e.kind === 'ftf' && e.ref === id)) return 0;
    add('ftf', id, pts, 'First to find ' + id, false); return pts;
  }
  function reset() { save({ledger: []}); }

  window.PS_POINTS = {RULES, isEasy, findsByType, ledger, balance, hintsBought, hasFound, findValue, nextHintCost, buyHint, recordFind, recordHide, recordWord, recordFTF, reset};
})();
