(async function () {
  const G = PS_GEO, {$, esc, typeOf} = PS, P = PS_POINTS;
  const id = new URLSearchParams(location.search).get('id');
  let c, all;
  try { all = await PS_DATA.getCaches(); c = all.find(k => k.id === id) || await PS_DATA.getCache(id); }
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
    <span class="pill"><i class="tdot" style="background:${t.c}"></i>${esc(c.type)}</span>${c.tags.includes('Maybe a spoiler') ? ' <span class="pill warn">⚠ Maybe a spoiler</span>' : ''}
    <h1 style="margin-top:8px">${esc(c.name)}</h1>
    <p class="meta">${esc(c.id)} · hidden by <b>${esc(c.hider)}</b>${c.published ? ' · ' + esc(new Date(c.published + 'T12:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'})) : ''} · GTA VI</p>
    <div class="dt">
     <div>Difficulty<b>${c.difficulty}</b>${PS.dots(c.difficulty)}</div>
     <div>Terrain<b>${c.terrain}</b>${PS.dots(c.terrain)}</div>
     <div><a class="dtq" href="help.html#dt" title="What do difficulty and terrain mean?" aria-label="What do difficulty and terrain mean?">?</a></div>
     <div>Worth<b>${P.findValue(c)} pts</b></div>
    </div>
    <div id="where"></div>
    <div class="tags">${c.tags.filter(x => x !== 'Maybe a spoiler').map(x => `<span class="pill">${esc(x)}</span>`).join('')}</div>
   </div>
  </div>
  <div class="two" style="margin-top:28px">
   <div id="left"></div>
   <div>
    <div class="cond">
     <h3>To log this cache</h3>
     <ol class="walk">
      <li>Proof photo: <b>${esc(c.logCondition || 'your character at the spot, holding their phone')}</b> <a class="note" href="help.html#controls">How?</a></li>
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
    <div id="logs" class="logs"><p class="meta">Loading logs…</p></div>
   </div>
  </div>`;

  let mini = null;
  // The small map starts fully zoomed out, and each hint zooms it in: region, town, neighborhood, exact.
  const placeAt = async (name, kinds) => {
    if (!name) return null;
    const n = name.toLowerCase(), all = await PS_DATA.getPlaces().catch(() => []);
    return all.find(l => l.name.toLowerCase() === n && (!kinds || kinds.includes(l.kind))) || all.find(l => l.name.toLowerCase() === n) || null;
  };
  async function miniMap(shown) {
    mini = PS.makeMap('mini');
    const sq = square ? G.parseAddress(square) : null;
    if (shown >= 3 && sq) {
      const ax = sq.x - 50, ay = sq.y + 50;
      L.rectangle([G.toLL(ax, ay), G.toLL(ax + 100, ay - 100)], {color: t.c, weight: 2, fillOpacity: .12, interactive: false}).addTo(mini);
      const p = shown >= 4 && rv.x != null ? {x: rv.x, y: rv.y} : sq;
      L.marker(G.toLL(p.x, p.y), {icon: PS.pinIcon(c), interactive: false}).addTo(mini);
      mini.setView(G.toLL(p.x, p.y), shown >= 4 ? 6.5 : 5);
      return;
    }
    mini.fitBounds(L.latLngBounds(G.toLL(-16384, -16384), G.toLL(16384, 16384)));
    const m = mini;
    const pl = shown >= 2 ? await placeAt(rv.town, ['municipality', 'locality', 'district', 'neighborhood', 'area']) || await placeAt(rv.region, ['county', 'major natural'])
      : shown >= 1 ? await placeAt(rv.region, ['county', 'major natural']) : null;
    if (!pl || m !== mini) return;
    m.setView(G.toLL(pl.x, pl.y), shown >= 2 && pl.name.toLowerCase() === String(rv.town).toLowerCase() ? 3 : 1);
    L.marker(G.toLL(pl.x, pl.y), {interactive: false, icon: L.divIcon({className: '', iconSize: null, html: `<div class="plabel big">${esc(pl.name)}</div>`})}).addTo(m);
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
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Working…'; $('buymsg').className = 'res meta'; $('buymsg').textContent = 'Opening your hint. This takes a second or two.';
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
      <div id="minibox"><h3 style="margin-top:22px">On the map</h3><div class="mini" id="mini" aria-label="Map"></div>
      <p class="note">${shown >= 3 && square ? `<a href="map.html?go=${encodeURIComponent(shown >= 4 && exact ? exact : square)}">Open on the big map</a>` : shown ? 'Each hint you open zooms this map in closer.' : 'All of Leonida, for now. Each hint you buy zooms this map in.'}</p></div>`;
    miniMap(Math.min(shown, maxHints));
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

  // ---- logs: newest first, each with a small flag for posts that break the house rules ----
  const FLAGS = ['Wrong photo', 'Spoiler', 'Rude', 'Something else'];
  const staff = !!PS_DATA.staffCode();
  const when = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'}); };
  const icon = {'Found it': '★', "Didn't find it": '☹', 'Note': '✎'};
  let logs = [];
  function drawLogs() {
    $('logs').innerHTML = !logs.length ? '<p class="meta">No logs yet. Be the first to find!</p>' : logs.map(l => `<article class="log card" data-id="${esc(l.id)}">
      <div class="loghead"><span class="ltype${l.type === 'Found it' ? ' ok' : ''}" aria-hidden="true">${icon[l.type] || '•'}</span>
       <span><b>${esc(l.player)}</b> <span class="meta">${esc(l.type)} · ${esc(when(l.t))}</span>${l.ftf ? ' <span class="pill">🥇 First to find</span>' : ''}${l.fame ? ' <span class="pill">🏆 Hall of fame</span>' : ''}</span>
       <span class="logmore"><button type="button" class="flagbtn${l.flagged ? ' on' : ''}" aria-expanded="false" title="${l.flagged ? 'You flagged this log' : 'Flag this log'}" aria-label="${l.flagged ? 'You flagged this log' : 'Flag this log'}">⚑</button>
        <span class="flagmenu" hidden>${l.flagged ? '<span class="meta">Thanks, you flagged this one. A reviewer will look.</span>' : `<span class="meta">What's wrong with this log?</span>${FLAGS.map(f => `<button type="button" data-r="${esc(f)}">${esc(f)}</button>`).join('')}`}
        ${staff && l.photo ? `<button type="button" class="famebtn" data-on="${l.fame ? '' : '1'}">${l.fame ? 'Take out of hall of fame' : '🏆 Add photo to hall of fame'}</button>` : ''}<span class="res" aria-live="polite"></span></span></span></div>
      ${l.text ? `<p>${esc(l.text)}</p>` : ''}
      ${l.photo ? `<img class="logphoto" src="${esc(PS_DATA.photoUrl(l.photo, 600))}" data-big="${esc(PS_DATA.photoUrl(l.photo, 1600))}" alt="Proof photo from ${esc(l.player)}" loading="lazy">` : ''}
    </article>`).join('');
  }
  PS_DATA.getLogs().then(l => { if (l === null) { $('logs').innerHTML = '<p class="meta">Logs can\'t be loaded right now. Try again in a moment.</p>'; return; } logs = l; drawLogs(); });
  $('logs').addEventListener('click', async e => {
    const art = e.target.closest('.log'); if (!art) return;
    const menu = art.querySelector('.flagmenu'), out = art.querySelector('.flagmenu .res');
    if (e.target.closest('.flagbtn')) { menu.hidden = !menu.hidden; e.target.closest('.flagbtn').setAttribute('aria-expanded', String(!menu.hidden)); return; }
    const img = e.target.closest('.logphoto');
    if (img) { lb.querySelector('img').src = img.dataset.big; lb.classList.add('on'); return; }
    const r = e.target.closest('[data-r]'), fm = e.target.closest('.famebtn');
    if (!r && !fm) return;
    const b = r || fm; b.disabled = true; out.className = 'res meta'; out.textContent = 'Working…';
    const res = r ? await PS_DATA.flagLog(art.dataset.id, r.dataset.r) : await PS_DATA.fameLog(art.dataset.id, !!fm.dataset.on);
    if (!res.ok) { b.disabled = false; out.className = 'res no'; out.textContent = res.data?.error || 'That didn\'t go through. Try again in a moment.'; return; }
    const l = logs.find(x => x.id === art.dataset.id);
    if (r) l.flagged = true; else l.fame = res.data.fame;
    drawLogs();
    const again = $('logs').querySelector(`.log[data-id="${CSS.escape(l.id)}"]`);
    if (r && again) { again.querySelector('.flagmenu').hidden = false; }
  });

  const lb = $('lightbox');
  $('heroimg')?.addEventListener('click', () => { lb.querySelector('img').src = c.photo; lb.classList.add('on'); });
  lb.addEventListener('click', () => lb.classList.remove('on'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('on'); });
})();
