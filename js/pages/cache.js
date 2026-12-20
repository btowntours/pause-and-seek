(async function () {
  const G = PS_GEO, {$, esc, typeOf} = PS;
  const id = new URLSearchParams(location.search).get('id');
  let c, all;
  try { all = await PS_DATA.getCaches(); c = all.find(k => k.id === id); }
  catch (e) { $('page').innerHTML = `<p class="no">${esc(e.message)}</p>`; return; }
  if (!c) { $('page').innerHTML = `<h1>Cache not found</h1><p>No cache has the code ${esc(id || '(none)')}. <a href="index.html">Back to the map</a></p>`; return; }
  document.title = `${c.name} (${c.id}) · Pause & Seek`;

  const t = typeOf(c.type), mystery = c.type === 'Mystery', letterbox = c.type === 'Letterbox';
  const square = G.address(c.x, c.y, false), exact = G.address(c.x, c.y), grid = G.grid(c.x, c.y);
  const near = PS.nearest(c, all, c.id);

  $('page').innerHTML = `
  <p class="crumbs note"><a href="index.html">Map</a> › ${esc(c.area)} › ${esc(c.id)}</p>
  ${c.status === 'needs-location' ? `<p class="banner info" style="margin-bottom:16px">Not ready to hunt yet: the hider still needs to send a pause-map screenshot so we can place the search circle.</p>` : ''}
  <div class="chead">
   <div class="hero">${c.photo ? `<img src="${esc(c.photo)}" alt="Photo clue for ${esc(c.name)}" id="heroimg"><p class="note">Photo clue from the hider. Stand where this was taken. Tap to enlarge.</p>`
     : `<div class="ph" style="background:${t.c}">${t.k}</div><p class="note">Puzzle cache: no photo until you solve it.</p>`}</div>
   <div>
    <span class="pill"><i class="tdot" style="background:${t.c}"></i>${esc(c.type)}</span>
    <h1 style="margin-top:8px">${esc(c.name)}</h1>
    <p class="meta">${esc(c.id)} · hidden by <b>${esc(c.hider)}</b>${c.published ? ' · ' + esc(new Date(c.published + 'T12:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'})) : ''} · GTA VI</p>
    <div class="dt">
     <div>Difficulty<b>${c.difficulty}</b>${PS.dots(c.difficulty)}</div>
     <div>Terrain<b>${c.terrain}</b>${PS.dots(c.terrain)}</div>
     <div>${c.radius ? 'Search circle' : 'Final'}<b>${c.radius ? c.radius + ' m' : 'Solve it'}</b></div>
    </div>
    <div class="card">
     ${mystery ? `<div class="meta">Posted address (the cache is not here)</div><div class="addr">${esc(exact)}</div>`
       : `<div class="meta">${letterbox ? 'Start point' : 'Listed address'} (100 m square, fuzzy on purpose)</div><div class="addr">${esc(square)}</div>`}
     <div class="meta">${grid ? 'Grid square ' + grid + ' · ' : ''}${esc(c.area)}</div>
     <div class="row" style="flex-wrap:wrap;margin-top:10px"><a class="btn" href="log.html?id=${encodeURIComponent(c.id)}">Log a find</a>
      ${mystery ? '' : '<button class="btn ghost" id="exactbtn">Reveal exact address</button>'}
      <a class="btn ghost" href="index.html?go=${encodeURIComponent(mystery ? exact : square)}">Show on big map</a></div>
     <p class="note" id="exactout" aria-live="polite" style="margin:8px 0 0"></p>
    </div>
    <div class="tags">${c.tags.map(x => `<span class="pill">${esc(x)}</span>`).join('')}</div>
   </div>
  </div>
  <div class="two" style="margin-top:28px">
   <div>
    <h2>${mystery ? 'The puzzle' : letterbox ? 'Walking directions' : 'The hide'}</h2>
    <p style="font-size:17px">${esc(c.clue)}</p>
    ${mystery ? `<div class="card"><label for="ans">Your answer (a Leonida address)</label><div class="row"><input type="text" id="ans" placeholder="Adjective Noun 00" autocomplete="off"><button class="btn" id="chk">Check</button></div><p class="res" id="res" aria-live="polite"></p></div>` : ''}
    <h3 style="margin-top:22px">Hint</h3>
    ${c.hint ? `<div class="enc" id="hint">${esc(PS.rot13(c.hint))}</div><button class="btn ghost" id="dec" style="margin-top:8px">Decode hint</button><p class="note">Hints are ROT13, like on geocaching.com, so you can't read them by accident.</p>` : '<p class="meta">No hint for this one.</p>'}
    <p class="note">${esc(c.note)}</p>
    <h3 style="margin-top:22px">Where it is</h3>
    <div class="mini" id="mini" aria-label="Map with the search circle"></div>
    <p class="note">${near ? `Nearest other cache: ${esc(near.c.name)}, ${PS.fmtM(near.d)} away.` : ''}</p>
   </div>
   <div>
    <div class="cond">
     <h3>To log this cache</h3>
     <ol class="walk">
      <li>Proof photo: <b>${esc(c.logCondition || 'your character at the spot, holding their phone')}</b></li>
      <li>This week's log word, typed in with your log.</li>
      <li>No story spoilers in your photo or your words.</li>
     </ol>
    </div>
    <h2 style="margin:24px 0 12px">Logs</h2>
    <p class="meta">No logs yet. Finds will show here once logging opens. Be the first to find!</p>
   </div>
  </div>`;

  // mini map
  const mini = PS.makeMap('mini', {zoomControl: true, attributionControl: true});
  const p = PS.shown(c);
  PS.circleFor(c, mini);
  L.marker(G.toLL(p.x, p.y), {icon: PS.pinIcon(c), interactive: false}).addTo(mini);
  mini.setView(G.toLL(p.x, p.y), c.radius ? Math.max(2, Math.min(7, Math.log2(90 * G.Z0 / c.radius))) : 3);

  $('exactbtn')?.addEventListener('click', e => { $('exactout').innerHTML = `Exact: <b>${esc(exact)}</b> (a 10 m spot). Using this is fine; it just takes some of the hunt away.`; e.currentTarget.disabled = true; });
  $('dec')?.addEventListener('click', e => { const h = $('hint'); h.textContent = PS.rot13(h.textContent); e.currentTarget.textContent = e.currentTarget.textContent === 'Decode hint' ? 'Hide hint' : 'Decode hint'; });

  if (mystery) {
    let finalMk = null;
    async function check(remembered) {
      const v = remembered || $('ans').value, r = await PS.checkAnswer(c, v);
      $('res').className = 'res ' + (r.ok ? 'ok' : 'no'); $('res').textContent = r.msg;
      if (!r.ok) return;
      if (remembered) $('ans').value = remembered;
      try { localStorage.setItem('solved-' + c.id, v); } catch {}
      if (!finalMk) {
        finalMk = L.marker(G.toLL(r.x, r.y), {icon: PS.pinIcon(c, '★')}).addTo(mini);
        L.circle(G.toLL(r.x, r.y), {radius: 50 / G.Z0, color: t.c, weight: 2, fillOpacity: .12}).addTo(mini);
        L.polyline([G.toLL(c.x, c.y), G.toLL(r.x, r.y)], {color: t.c, weight: 2, dashArray: '4 6'}).addTo(mini);
        mini.fitBounds(L.latLngBounds([G.toLL(c.x, c.y), G.toLL(r.x, r.y)]).pad(.3));
      }
    }
    $('chk').addEventListener('click', () => check());
    $('ans').addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
    const s = localStorage.getItem('solved-' + c.id); if (s) check(s);
  }

  const lb = $('lightbox');
  $('heroimg')?.addEventListener('click', () => { lb.querySelector('img').src = c.photo; lb.classList.add('on'); });
  lb.addEventListener('click', () => lb.classList.remove('on'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('on'); });
})();
