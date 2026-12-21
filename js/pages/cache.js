(async function () {
  const G = PS_GEO, {$, esc, typeOf} = PS, P = PS_POINTS;
  const id = new URLSearchParams(location.search).get('id');
  let c, all;
  try { all = await PS_DATA.getCaches(); c = all.find(k => k.id === id); }
  catch (e) { $('page').innerHTML = `<p class="no">${esc(e.message)}</p>`; return; }
  if (!c) { $('page').innerHTML = `<h1>Cache not found</h1><p>No cache has the code ${esc(id || '(none)')}. <a href="index.html">Back to Photohunts</a></p>`; return; }
  document.title = `${c.name} (${c.id}) · Pause & Seek`;
  try { localStorage.setItem('ps-last-cache', c.id); } catch {} // Log a find picks this one when a photo is shared in

  const t = typeOf(c.type), hunt = c.type === 'Photohunt', mystery = c.type === 'Mystery';
  // Classic caches list their spot. A Photohunt's spot comes from the Sheet one paid hint at a time (PS_DATA.reveal).
  let square = c.x != null ? G.address(c.x, c.y, false) : '', exact = c.x != null ? G.address(c.x, c.y) : '';
  const waiting = c.status === 'needs-location';
  // Collectible caches (cards, flamingos and the like) only ever get the two fuzzy hints.
  const maxHints = c.tags.includes('Collectible') ? 2 : P.RULES.hints.length;
  let rv = {};
  const hintValue = k => ({region: rv.region || 'Leonida', town: rv.town || 'Somewhere in ' + (rv.region || 'Leonida'), square, exact}[k]);

  const intro = hunt
    ? `<p class="crumbs note"><a href="index.html">Photohunts</a> › ${esc(c.id)}</p>`
    : `<p class="crumbs note"><a href="map.html">Map</a> › ${esc(c.id)}</p>`;

  $('page').innerHTML = `${intro}
  ${waiting ? `<p class="banner info" style="margin-bottom:16px">Coming soon: the hider still needs to send a pause-map screenshot so the hints point to the right spot.</p>` : ''}
  <div class="chead">
   <div class="hero">${c.photo ? `<img src="${esc(c.photo)}" alt="Photo for ${esc(c.name)}" id="heroimg"><p class="note">${hunt ? 'Where was this taken? Stand in the same spot.' : 'Photo from the hider.'} Tap to enlarge.</p>`
     : `<div class="ph" style="background:${t.c}">${t.k}</div><p class="note">Puzzle cache: no photo until you solve it.</p>`}</div>
   <div>
    <span class="pill"><i class="tdot" style="background:${t.c}"></i>${esc(c.type)}</span>
    <h1 style="margin-top:8px">${esc(c.name)}</h1>
    <p class="meta">${esc(c.id)} · hidden by <b>${esc(c.hider)}</b>${c.published ? ' · ' + esc(new Date(c.published + 'T12:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'})) : ''} · GTA VI</p>
    <div class="dt">
     <div>Difficulty<b>${c.difficulty}</b>${PS.dots(c.difficulty)}</div>
     <div>Terrain<b>${c.terrain}</b>${PS.dots(c.terrain)}</div>
     <div>Worth<b>${P.findValue(c)} pts</b></div>
    </div>
    <div id="where"></div>
    <div class="tags">${c.tags.map(x => `<span class="pill">${esc(x)}</span>`).join('')}</div>
   </div>
  </div>
  <div class="two" style="margin-top:28px">
   <div id="left"></div>
   <div>
    <div class="cond">
     <h3>To log this cache</h3>
     <ol class="walk">
      <li>Proof photo: <b>${esc(c.logCondition || 'your character at the spot, holding their phone')}</b></li>
      <li>No story spoilers in your photo or your words.</li>
     </ol>
     <p style="margin:10px 0 0"><a class="btn" href="log.html?id=${encodeURIComponent(c.id)}">${P.hasFound(c.id) ? '★ You found this' : 'Log a find'}</a></p>
    </div>
    <div style="margin-top:14px"><button class="btn ghost" id="repbtn" aria-expanded="false">⚑ Report this cache</button>
     <div class="card" id="repbox" hidden style="margin-top:8px"><label for="repwhy">What's wrong?</label>
      <select id="repwhy"><option>Story spoiler</option><option>Nudity or hate symbols</option><option>Someone's personal info</option><option>Can't be reached in free roam</option><option>Spot or hints look wrong</option><option>Something else</option></select>
      <div class="field" style="margin-top:8px"><label for="repnote">Anything else? (optional)</label><input type="text" id="repnote" autocomplete="off"></div>
      <button class="btn" id="repsend">Send to a reviewer</button><p class="res" id="repout" aria-live="polite"></p></div></div>
    <h2 style="margin:24px 0 12px">Logs</h2>
    <p class="meta">No logs yet. Finds will show here once logging opens. Be the first to find!</p>
   </div>
  </div>`;

  let mini = null;
  function miniMap(level) { // level: 'square' or 'exact'
    $('minibox').hidden = false;
    mini = PS.makeMap('mini');
    const sq = G.parseAddress(square), ax = sq.x - 50, ay = sq.y + 50;
    L.rectangle([G.toLL(ax, ay), G.toLL(ax + 100, ay - 100)], {color: t.c, weight: 2, fillOpacity: .12, interactive: false}).addTo(mini);
    const p = level === 'exact' ? {x: rv.x, y: rv.y} : sq;
    L.marker(G.toLL(p.x, p.y), {icon: PS.pinIcon(c), interactive: false}).addTo(mini);
    mini.setView(G.toLL(p.x, p.y), level === 'exact' ? 6.5 : 5);
  }

  // ---- Photohunt: the hint ladder ----
  function drawLadder() {
    rv = PS_DATA.reveal(c.id) || {};
    square = rv.square ? G.address(rv.square.x, rv.square.y, false) : '';
    exact = rv.x != null ? G.address(rv.x, rv.y) : '';
    const n = rv.steps ?? P.hintsBought(c.id), found = rv.found || P.hasFound(c.id), shown = found ? maxHints : n;
    const next = P.RULES.hints[n];
    $('where').innerHTML = `<div class="card"><h3>Where is it?</h3>
     <div class="ladder">${P.RULES.hints.slice(0, maxHints).map((h, i) => `<div class="rung ${i < shown ? 'open' : 'locked'}"><span class="num">${i + 1}</span>
       <span><span class="meta">${esc(h.label)}</span><br><span class="val">${i < shown ? esc(hintValue(h.key)) : `Locked · ${h.cost} pts`}</span></span></div>`).join('')}</div>
     ${found ? '<p class="ok res">★ You found it. Every hint is open.</p>'
       : waiting ? '<p class="meta">Hints open once the spot is placed.</p>'
       : n < maxHints && P.balance() < next.cost ? `<button class="btn" id="buy" disabled>🔒 Hint ${n + 1}: ${esc(next.label)} (${next.cost} pts)</button><p class="note">You have ${P.balance()} points. Find an easy cache to earn hint points. <a href="index.html?f=easy">Easy starters</a></p>`
       : n < maxHints ? `<button class="btn" id="buy">Buy hint ${n + 1}: ${esc(next.label)} (−${next.cost} pts)</button><p class="note">You have ${P.balance()} points. Fewer hints, more points left.</p>`
       : '<p class="meta">That\'s every hint for this one.</p>'}
     <p class="res no" id="buymsg" aria-live="polite"></p></div>`;
    $('buy')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true; $('buymsg').className = 'res meta'; $('buymsg').textContent = 'Opening hint…';
      const r = await P.buyHint(c, maxHints);
      if (!r.ok) { $('buymsg').className = 'res no'; $('buymsg').textContent = r.why; if ($('buy')) $('buy').disabled = false; return; }
      drawLadder();
    });
    // what the rungs unlock further down the page
    const desc = shown >= 2;
    if (mini) { mini.remove(); mini = null; }
    $('left').innerHTML = `<h2>The hide</h2>
      ${desc ? `<p style="font-size:17px">${esc(rv.clue)}</p>${rv.hint && shown >= 4 ? `<p><b>Hider's hint:</b> ${esc(rv.hint)}</p>` : ''}${shown >= 3 && rv.note ? `<p class="note">${esc(rv.note)}</p>` : ''}`
        : `<p class="meta">Just the photo for now. The hider's description opens with the Town hint.</p>`}
      <div id="minibox" hidden><h3 style="margin-top:22px">On the map</h3><div class="mini" id="mini" aria-label="Map"></div>
      <p class="note"><a href="map.html?go=${encodeURIComponent(shown >= 4 && exact ? exact : square)}">Open on the big map</a></p></div>`;
    if (shown >= 3 && maxHints >= 3 && square) miniMap(shown >= 4 && exact ? 'exact' : 'square');
  }

  // ---- other cache types (Mystery, Multi, ...) ----
  function drawClassic() {
    $('where').innerHTML = `<div class="card">
     ${mystery ? `<div class="meta">Posted address (the cache is not here)</div><div class="addr">${esc(exact)}</div>`
       : `<div class="meta">Listed address (${PS.fmtM(100)} square, fuzzy on purpose)</div><div class="addr">${esc(square)}</div>`}
     <div class="meta">${esc(c.town ? c.town + ', ' + c.region : c.area)}</div>
     <div class="row" style="flex-wrap:wrap;margin-top:10px">${mystery ? '' : '<button class="btn ghost" id="exactbtn">Reveal exact address</button>'}
      <a class="btn ghost" href="map.html?go=${encodeURIComponent(mystery ? exact : square)}">Show on big map</a></div>
     <p class="note" id="exactout" aria-live="polite" style="margin:8px 0 0"></p></div>`;
    $('left').innerHTML = `<h2>${mystery ? 'The puzzle' : 'The hide'}</h2>
    <p style="font-size:17px">${esc(c.clue)}</p>
    ${mystery ? `<div class="card"><label for="ans">Your answer (a Leonida address)</label><div class="row"><input type="text" id="ans" placeholder="Adjective Noun 00" autocomplete="off"><button class="btn" id="chk">Check</button></div><p class="res" id="res" aria-live="polite"></p></div>` : ''}
    <h3 style="margin-top:22px">Hint</h3>
    ${c.hint ? `<div class="enc" id="hint">${esc(PS.rot13(c.hint))}</div><button class="btn ghost" id="dec" style="margin-top:8px">Decode hint</button><p class="note">Hints are scrambled so you can't read them by accident.</p>` : '<p class="meta">No hint for this one.</p>'}
    <p class="note">${esc(c.note)}</p>
    <h3 style="margin-top:22px">Where it is</h3><div class="mini" id="mini" aria-label="Map"></div>`;
    mini = PS.makeMap('mini');
    const p = PS.shown(c);
    PS.circleFor(c, mini);
    L.marker(G.toLL(p.x, p.y), {icon: PS.pinIcon(c), interactive: false}).addTo(mini);
    mini.setView(G.toLL(p.x, p.y), c.radius ? Math.max(2, Math.min(7, Math.log2(90 * G.Z0 / c.radius))) : 3);
    $('exactbtn')?.addEventListener('click', e => { $('exactout').innerHTML = `Exact: <b>${esc(exact)}</b> (a ${PS.fmtM(10)} spot).`; e.currentTarget.disabled = true; });
    $('dec')?.addEventListener('click', e => { const h = $('hint'); h.textContent = PS.rot13(h.textContent); e.currentTarget.textContent = e.currentTarget.textContent === 'Decode hint' ? 'Hide hint' : 'Decode hint'; });
    if (mystery) {
      let done = false;
      async function check(remembered) {
        const v = remembered || $('ans').value, r = await PS.checkAnswer(c, v);
        $('res').className = 'res ' + (r.ok ? 'ok' : 'no'); $('res').textContent = r.msg;
        if (!r.ok || done) return; done = true;
        if (remembered) $('ans').value = remembered;
        try { localStorage.setItem('solved-' + c.id, v); } catch {}
        L.marker(G.toLL(r.x, r.y), {icon: PS.pinIcon(c, '★')}).addTo(mini);
        L.polyline([G.toLL(c.x, c.y), G.toLL(r.x, r.y)], {color: t.c, weight: 2, dashArray: '4 6'}).addTo(mini);
        mini.fitBounds(L.latLngBounds([G.toLL(c.x, c.y), G.toLL(r.x, r.y)]).pad(.3));
      }
      $('chk').addEventListener('click', () => check());
      $('ans').addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
      const s = localStorage.getItem('solved-' + c.id); if (s) check(s);
    }
  }

  hunt ? drawLadder() : drawClassic();
  if (hunt) document.addEventListener('ps-points', drawLadder);

  $('repbtn').addEventListener('click', e => { const b = $('repbox'); b.hidden = !b.hidden; e.currentTarget.setAttribute('aria-expanded', String(!b.hidden)); });
  $('repsend').addEventListener('click', async () => {
    const res = await PS_DATA.submitReport({cacheId: c.id, reason: $('repwhy').value, note: $('repnote').value.trim()});
    if (!res.preview && !res.ok) { $('repout').className = 'res'; $('repout').textContent = 'Sorry, that didn\'t go through. Try again in a moment.'; return; }
    $('repout').className = 'res ok';
    $('repout').textContent = res.preview ? 'Thanks. (Beta preview: reports are not sent yet. With the Sheet they go to the review queue.)' : 'Thanks. A reviewer will take a look.';
    $('repsend').disabled = true;
  });

  const lb = $('lightbox');
  $('heroimg')?.addEventListener('click', () => { lb.querySelector('img').src = c.photo; lb.classList.add('on'); });
  lb.addEventListener('click', () => lb.classList.remove('on'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('on'); });
})();
