(async function () {
  const G = PS_GEO, {$, esc, typeOf, TYPES} = PS;
  const map = PS.makeMap('map');
  map.fitBounds(L.latLngBounds(G.toLL(-9800, -8300), G.toLL(3200, 9100)));

  // scale bar in game metres
  const Scale = L.Control.extend({options: {position: 'bottomright'}, onAdd() { this._d = L.DomUtil.create('div', 'scalebar'); map.on('zoomend', () => this._u()); this._u(); return this._d; },
    _u() { const ppm = 2 ** map.getZoom() / G.Z0, want = 110 / ppm, nice = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(n => n >= want) || 5000;
      this._d.style.width = Math.round(nice * ppm) + 'px'; this._d.textContent = nice >= 1000 ? nice / 1000 + ' km' : nice + ' m'; }});
  new Scale().addTo(map);

  let caches = [];
  try { caches = await PS_DATA.getCaches(); }
  catch (e) { $('clist').innerHTML = `<p class="no">${esc(e.message)}</p>`; return; }

  const used = [...new Set(caches.map(c => c.type))];
  $('legend').innerHTML = used.map(t => `<span><i class="tdot" style="background:${typeOf(t).c}"></i>${esc(t)}</span>`).join('') + '<span><i class="tdot" style="background:#8a8f93"></i>Location needed</span>';
  const on = Object.fromEntries(used.map(t => [t, true]));
  $('tfil').innerHTML = used.map(t => `<button class="chip" aria-pressed="true" data-t="${esc(t)}"><i class="tdot" style="background:${typeOf(t).c}"></i>${esc(t)}</button>`).join('');

  const layers = {};
  const popup = c => `<div class="pop"><h3>${esc(c.name)}</h3><div class="meta">${esc(c.id)} · ${esc(c.type)} · D${c.difficulty} / T${c.terrain}</div>
    ${c.photo ? `<img src="${esc(c.photo)}" alt="Photo clue for ${esc(c.name)}">` : ''}
    <p>${esc(c.area)}</p>${c.radius ? `<p class="meta">Search circle ${c.radius} m</p>` : '<p class="meta">Posted point. The cache is somewhere else.</p>'}
    <p><a class="btn" style="min-height:38px" href="cache.html?id=${encodeURIComponent(c.id)}">Open cache page</a></p></div>`;
  function draw() {
    Object.values(layers).forEach(l => l.remove());
    const vis = caches.filter(c => on[c.type]);
    for (const c of vis) {
      const g = L.layerGroup().addTo(map); PS.circleFor(c, g);
      const p = PS.shown(c);
      L.marker(G.toLL(p.x, p.y), {icon: PS.pinIcon(c), title: c.name}).bindPopup(popup(c), {maxWidth: 290}).addTo(g);
      layers[c.id] = g;
    }
    $('clist').innerHTML = vis.map(c => `<button class="ci" data-id="${esc(c.id)}">${c.photo ? `<img src="${esc(c.photo)}" alt="">` : `<span class="ph" style="background:${typeOf(c.type).c}">${typeOf(c.type).k}</span>`}
      <span><b>${esc(c.name)}</b><span class="meta">${esc(c.type)} · D${c.difficulty}/T${c.terrain} · ${esc(c.area)}</span>
      ${c.status === 'needs-location' ? '<br><span class="pill warn">Location needed</span>' : c.tags.map(t => ` <span class="pill">${esc(t)}</span>`).join('')}</span></button>`).join('') || '<p class="meta">No caches match these filters.</p>';
    // keep solved Mystery finals on the map
    for (const c of vis) { const s = localStorage.getItem('solved-' + c.id); if (s && c.type === 'Mystery') { const a = G.parseAddress(s); if (a) L.marker(G.toLL(a.x, a.y), {icon: PS.pinIcon(c, '★'), title: c.name + ' (solved)'}).addTo(layers[c.id]); } }
  }
  draw();
  $('tfil').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; on[b.dataset.t] = !on[b.dataset.t]; b.setAttribute('aria-pressed', on[b.dataset.t]); draw(); });
  $('clist').addEventListener('click', e => {
    const b = e.target.closest('.ci'); if (!b) return; const c = caches.find(k => k.id === b.dataset.id), p = PS.shown(c);
    map.flyTo(G.toLL(p.x, p.y), 4, {duration: .7});
    map.once('moveend', () => layers[c.id]?.eachLayer(l => l.getPopup?.() && l.openPopup()));
  });

  // address readout, drop a point, copy, go-to box
  const rc = $('rc'), msg = $('msg'); let last = null, drop = null;
  const show = ll => { const p = G.fromLL(ll); rc.textContent = G.address(p.x, p.y) || 'Off the map'; return p; };
  map.on('mousemove', e => { if (!drop) show(e.latlng); });
  function place(ll) { drop ? drop.setLatLng(ll) : drop = L.circleMarker(ll, {radius: 7, color: '#fff', weight: 3, fillColor: '#ff5c4d', fillOpacity: 1, interactive: false}).addTo(map); }
  map.on('click', e => { last = show(e.latlng); place(e.latlng); msg.textContent = 'Point dropped. Copy grabs its address.'; });
  $('copybtn').addEventListener('click', async () => {
    const t = last ? G.address(last.x, last.y) : rc.textContent;
    try { await navigator.clipboard.writeText(t); msg.textContent = 'Copied: ' + t; } catch { msg.textContent = 'Copy is blocked here. The address is: ' + t; }
  });
  function go() {
    const v = $('goto').value, p = G.parseAddress(v) || G.parseGrid(v);
    if (!p) { msg.textContent = 'Try an address like Knockoff Hitchhiker 85, or a grid square like I-2.'; return; }
    const ll = G.toLL(p.x, p.y); last = p; show(ll); place(ll);
    map.flyTo(ll, p.full ? 7 : 5, {duration: .8}); msg.textContent = 'Jumped to ' + G.address(p.x, p.y, !!p.full);
  }
  $('gobtn').addEventListener('click', go);
  $('goto').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  const q = new URLSearchParams(location.search).get('go'); if (q) { $('goto').value = q; go(); }

  // ---- Spoiler layer: loaded only after the player opts in; never remembered ----
  const SP = {Cards: '#e0408a', WAiNK: '#f2a516', 'Cocaine Flamingos': '#ff6fb5'};
  const spLayers = {}; let spLoaded = false;
  const spbtn = $('spbtn'), spwall = $('spwall'), spctl = $('spctl');
  spbtn.addEventListener('click', () => {
    if (spLoaded) { const vis = !spctl.hidden; Object.values(spLayers).forEach(l => vis ? l.remove() : l.addTo(map)); spctl.hidden = vis;
      spbtn.textContent = vis ? 'Show the spoiler layer' : 'Hide the spoiler layer'; spbtn.setAttribute('aria-expanded', String(!vis)); return; }
    spwall.hidden = !spwall.hidden; spbtn.setAttribute('aria-expanded', String(!spwall.hidden));
  });
  $('spno').addEventListener('click', () => { spwall.hidden = true; spbtn.setAttribute('aria-expanded', 'false'); });
  $('spyes').addEventListener('click', async () => {
    const note = $('spnote'); spwall.hidden = true; spctl.hidden = false; note.textContent = 'Loading…';
    let rows; try { rows = await (await fetch('data/spoilers.json')).json(); } catch { note.textContent = 'Could not load the spoiler data.'; return; }
    const rend = L.canvas({padding: .3}), counts = {};
    for (const [g, set, name, area, x, y, ok, desc, chk] of rows) {
      const l = spLayers[g] || (spLayers[g] = L.layerGroup().addTo(map)); counts[g] = (counts[g] || 0) + 1;
      const doubt = chk.startsWith('doubt');
      L.circleMarker(G.toLL(x, y), {renderer: rend, radius: 5, color: doubt ? '#222' : '#fff', dashArray: doubt ? '2 2' : null, weight: 1.5, fillColor: SP[g] || '#999', fillOpacity: .95})
        .bindPopup(() => `<div class="pop"><h3>${esc(name)}</h3><div class="meta">${esc(set)}${area ? ' · ' + esc(area) : ''}${ok ? '' : ' · community pin, unconfirmed'}</div>
          ${chk ? `<p class="res ${chk.startsWith('field') ? 'ok' : 'no'}">${esc(chk)}</p>` : ''}<p><b>${esc(G.address(x, y))}</b></p>${desc ? `<p>${esc(desc)}</p>` : ''}</div>`, {maxWidth: 290}).addTo(l);
    }
    spLoaded = true; spbtn.textContent = 'Hide the spoiler layer'; spbtn.setAttribute('aria-expanded', 'true');
    note.textContent = `${rows.length} pins. Tap one for its address. Data pins can be off by tens of metres.`;
    spctl.querySelector('.chips').innerHTML = Object.keys(spLayers).map(g => `<button type="button" aria-pressed="true" data-g="${esc(g)}" style="--c:${SP[g] || '#999'}">${esc(g)} ${counts[g]}</button>`).join('');
  });
  spctl.addEventListener('click', e => { const b = e.target.closest('button[data-g]'); if (!b) return; const l = spLayers[b.dataset.g], vis = map.hasLayer(l); vis ? l.remove() : l.addTo(map); b.setAttribute('aria-pressed', String(!vis)); });
})();
