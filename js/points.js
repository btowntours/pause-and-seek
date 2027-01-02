// Points. Every player starts at zero; finds, hides and the hidden word earn, hints cost.
// The Google Sheet's "Points" tab is the real ledger (apps-script/Code.gs works out every amount);
// this browser keeps a copy in localStorage for the score in the corner. Keep RULES in step with Code.gs.
(function () {
  const RULES = {
    start: 0,          // everyone starts at zero and earns hint points on easy caches first
    // Photohunt hint ladder: what each step reveals and what it costs. Steps are bought in order.
    hints: [
      {key: 'region', label: 'Region', cost: 5},
      {key: 'town', label: 'Town', cost: 10},
      {key: 'square', label: 'Neighborhood', cost: 20}, // the 100 m (330 ft) square: two address words
      {key: 'exact', label: 'Exact', cost: 40}          // the full address, to 10 m (33 ft)
    ],
    // A find earns a base amount plus 10 per difficulty and terrain star.
    findBase: 20, findPerStar: 10,
    firstToFind: 25,   // needs the Sheet: only the server knows who was first
    hidePublished: 50, // needs the Sheet: paid when a reviewer publishes the hide
    favorite: 10,      // needs the Sheet: paid to the hider for each favorite point a finder gives
    hiddenWord: 15,    // the week's hidden word, typed into a log: once per week
    // Completionist game: what each closer coordinate costs, other players' photos, and a find without a photo.
    // A find with a photo pays the same as a cache (findBase + findPerStar).
    coords: [{label: 'Within a mile', cost: 5}, {label: 'Within a quarter mile', cost: 10},
             {label: 'Inside one 330 ft square', cost: 20}, {label: 'Inside 33 ft', cost: 40}],
    photos: 15, wordFind: 1,
    // Scavenger Hunt: points by level; the first `first` finders of each thing get double; the whole list pays `all` more.
    scav: {levels: {'Gimme': 5, 'Look around': 10, 'Tricky': 20, 'Good luck': 50}, first: 100, all: 50}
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

  // The Sheet keeps the real ledger and works out every point itself; this browser keeps a copy
  // (refreshed on each page load and after each send) so the score shows straight away.
  function setLedger(rows) {
    const s = {ledger: rows.map(e => ({t: e.t, kind: e.kind, ref: e.ref, pts: Number(e.pts) || 0, note: e.note}))};
    if (JSON.stringify(s) === JSON.stringify(load())) return;
    save(s);
  }
  // Buy the next hint for a cache. The Sheet checks the price and your balance.
  // Returns {ok, step} or {ok:false, why}.
  async function buyHint(c, maxSteps = RULES.hints.length) {
    const n = hintsBought(c.id);
    if (n >= maxSteps) return {ok: false, why: 'No more hints for this cache.'};
    const h = RULES.hints[n];
    if (balance() < h.cost) return {ok: false, why: `You need ${h.cost} points for this hint and have ${balance()}. Find an easy cache to earn hint points.`};
    const r = await PS_DATA.buyHint(c.id);
    if (r.preview) return {ok: false, why: 'Hints need the Google Sheet, and this copy of the site isn\'t connected to it.'};
    if (!r.ok) return {ok: false, why: r.data?.error || 'That didn\'t go through. Try again in a moment.'};
    return {ok: true, step: r.data.step};
  }

  window.PS_POINTS = {RULES, isEasy, findsByType, ledger, balance, hintsBought, hasFound, findValue, nextHintCost, buyHint, setLedger};
})();
