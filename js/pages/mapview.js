(async function () {
  const G = PS_GEO, {$, esc, typeOf} = PS, P = PS_POINTS;
  const map = PS.makeMap('map');
  map.fitBounds(L.latLngBounds(G.toLL(-9800, -8300), G.toLL(3200, 9100)));

  // scale bar, in the player's units (game metres underneath)
  const FT = 0.3048, MI = 1609.344;
  const STEPS = G.units() === 'metric'
    ? [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map(n => [n, n >= 1000 ? n / 1000 + ' km' : n + ' m'])
    : [[20 * FT, '20 ft'], [50 * FT, '50 ft'], [100 * FT, '100 ft'], [200 * FT, '200 ft'], [500 * FT, '500 ft'], [1000 * FT, '1000 ft'],
       [.5 * MI, '½ mi'], [1 * MI, '1 mi'], [2 * MI, '2 mi'], [5 * MI, '5 mi']];
  const Scale = L.Control.extend({options: {position: 'bottomright'}, onAdd() { this._d = L.DomUtil.create('div', 'scalebar'); map.on('zoomend', () => this._u()); this._u(); return this._d; },
    _u() { const ppm = 2 ** map.getZoom() / G.Z0, want = 110 / ppm, [m, txt] = STEPS.find(([n]) => n >= want) || STEPS[STEPS.length - 1];
      this._d.style.width = Math.round(m * ppm) + 'px'; this._d.textContent = txt; }});
  new Scale().addTo(map);
  $('unitsbtn').textContent = G.units() === 'metric' ? 'Units: metric' : 'Units: miles/feet';

  // ---- place names from the in-game map. Bigger places show first; smaller ones as you zoom in. ----
  const nameLayer = L.layerGroup().addTo(map);
  const places = await PS_DATA.getPlaces().catch(() => []);
  const BIG = ['county', 'ocean', 'major natural', 'major water'], WATER = ['ocean', 'major water'];
  function drawNames() {
    nameLayer.clearLayers();
    if (!$('namesbtn') || $('namesbtn').getAttribute('aria-pressed') !== 'true') return;
    const z = map.getZoom(), b = map.getBounds().pad(.1);
    for (const p of places) {
      // gtadb's label zoom runs about one step ahead of this map's zoom
      if (p.minZoom - 1 > z) continue;
      if (BIG.includes(p.kind) && z > 3.5) continue; // counties fade out when you're close in
      const ll = G.toLL(p.x, p.y); if (!b.contains(ll)) continue;
      const cls = 'plabel' + (BIG.includes(p.kind) ? ' big' : '') + (WATER.includes(p.kind) ? ' water' : '');
      L.marker(ll, {interactive: false, keyboard: false, icon: L.divIcon({className: '', iconSize: null, html: `<div class="${cls}">${esc(p.name)}</div>`})}).addTo(nameLayer);
    }
  }

  // ---- address grid: 100 m lines when zoomed in close, 10 m lines closer still, words on the edges ----
  const gridLayer = L.layerGroup().addTo(map);
  let gridOn = false;
  function drawGrid() {
    gridLayer.clearLayers();
    $('gridnote').hidden = !gridOn;
    if (!gridOn || map.getZoom() < 4) return;
    const fine = map.getZoom() >= 7, b = map.getBounds(), sw = G.fromLL(b.getSouthWest()), ne = G.fromLL(b.getNorthEast());
    const step = 100, x0 = Math.ceil((sw.x - G.AX) / step) * step + G.AX, y0 = G.AY - Math.ceil((G.AY - ne.y) / step) * step;
    const st = {color: '#fff', weight: 1.2, opacity: .55, interactive: false}, st10 = {color: '#fff', weight: 1, opacity: .2, dashArray: '2 4', interactive: false};
    for (let x = x0; x <= ne.x; x += step) L.polyline([G.toLL(x, sw.y), G.toLL(x, ne.y)], st).addTo(gridLayer);
    for (let y = y0; y >= sw.y; y -= step) L.polyline([G.toLL(sw.x, y), G.toLL(ne.x, y)], st).addTo(gridLayer);
    if (fine) {
      for (let x = x0 - step; x <= ne.x; x += 10) if ((x - G.AX) % step) L.polyline([G.toLL(x, sw.y), G.toLL(x, ne.y)], st10).addTo(gridLayer);
      for (let y = y0 + step; y >= sw.y; y -= 10) if ((G.AY - y) % step) L.polyline([G.toLL(sw.x, y), G.toLL(ne.x, y)], st10).addTo(gridLayer);
    }
    // words: each column's adjective along the top edge, each row's noun down the left edge
    const top = ne.y - 12 / (2 ** map.getZoom() / G.Z0), left = sw.x + 6 / (2 ** map.getZoom() / G.Z0);
    for (let x = x0 - step; x <= ne.x; x += step) {
      const cx = Math.max(x + step / 2, sw.x), w = (G.address(cx, ne.y - 1, false) || '').split(' ')[0];
      if (w) L.marker(G.toLL(x + step / 2, top), {interactive: false, keyboard: false, icon: L.divIcon({className: '', iconSize: null, html: `<div class="gword col">${esc(w)}</div>`})}).addTo(gridLayer);
    }
    for (let y = y0; y > sw.y - step; y -= step) {
      const w = (G.address(sw.x + 1, y - step / 2, false) || '').split(' ')[1];
      if (w) L.marker(G.toLL(left, y - step / 2), {interactive: false, keyboard: false, icon: L.divIcon({className: '', iconSize: null, html: `<div class="gword row">${esc(w)}</div>`})}).addTo(gridLayer);
    }
  }
  map.on('moveend zoomend', () => { drawNames(); drawGrid(); });
  $('namesbtn').addEventListener('click', e => { const b = e.currentTarget; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); drawNames(); });
  $('gridbtn').addEventListener('click', e => { gridOn = !gridOn; e.currentTarget.setAttribute('aria-pressed', String(gridOn)); if (gridOn && map.getZoom() < 4) map.setZoom(4.5); drawGrid(); });
  drawNames();

  // ---- caches ----
  let caches = [];
  try { caches = await PS_DATA.getCaches(); }
  catch (e) { $('clist').innerHTML = `<p class="no">${esc(e.message)}</p>`; return; }

  // Photohunts stay off the map until this player has bought the 100 m hint (step 3) or found it.
  // Their spot comes from the Sheet, which sends it only to a browser that has paid for it.
  const onMap = c => c.type !== 'Photohunt' || !!PS_DATA.reveal(c.id)?.square;
  const used = [...new Set(caches.filter(onMap).map(c => c.type))];
  $('legend').innerHTML = used.map(t => `<span><i class="tdot" style="background:${typeOf(t).c}"></i>${esc(t)}</span>`).join('') || '<span>No pins yet</span>';
  const on = Object.fromEntries(used.map(t => [t, true]));
  $('tfil').innerHTML = used.map(t => `<button class="chip" aria-pressed="true" data-t="${esc(t)}"><i class="tdot" style="background:${typeOf(t).c}"></i>${esc(t)}</button>`).join('');

  const layers = {};
  const popup = c => `<div class="pop"><h3>${esc(c.name)}</h3><div class="meta">${esc(c.id)} · ${esc(c.type)} · D${c.difficulty} / T${c.terrain}</div>
    ${c.photo ? `<img src="${esc(c.photo)}" alt="Photo for ${esc(c.name)}">` : ''}
    ${c.type === 'Mystery' ? '<p class="meta">Posted point. The cache is somewhere else.</p>' : ''}
    <p><a class="btn" style="min-height:38px" href="cache.html?id=${encodeURIComponent(c.id)}">Open cache page</a></p></div>`;
  function draw() {
    Object.values(layers).forEach(l => l.remove());
    const vis = caches.filter(c => onMap(c) && on[c.type]);
    for (const c of vis) {
      const g = L.layerGroup().addTo(map);
      let p;
      if (c.type === 'Photohunt') {
        const rv = PS_DATA.reveal(c.id), exact = rv.x != null;
        const sq = G.parseAddress(G.address(rv.square.x, rv.square.y, false));
        // 100 m square from hint 3; the 10 m spot from hint 4 or once found
        const ax = sq.x - 50, ay = sq.y + 50;
        L.rectangle([G.toLL(ax, ay), G.toLL(ax + 100, ay - 100)], {color: typeOf(c.type).c, weight: 2, fillOpacity: .12, interactive: false}).addTo(g);
        p = exact ? {x: rv.x, y: rv.y} : sq;
      } else { PS.circleFor(c, g); p = PS.shown(c); }
      L.marker(G.toLL(p.x, p.y), {icon: PS.pinIcon(c, P.hasFound(c.id) ? '★' : undefined), title: c.name}).bindPopup(popup(c), {maxWidth: 290}).addTo(g);
      layers[c.id] = {g, p};
    }
    for (const c of vis) { const s = localStorage.getItem('solved-' + c.id); if (s && c.type === 'Mystery') { const a = G.parseAddress(s); if (a) L.marker(G.toLL(a.x, a.y), {icon: PS.pinIcon(c, '★'), title: c.name + ' (solved)'}).addTo(layers[c.id].g); } }
    $('clist').innerHTML = vis.map(c => `<button class="ci" data-id="${esc(c.id)}">${c.photo ? `<img src="${esc(c.photo)}" alt="">` : `<span class="ph" style="background:${typeOf(c.type).c}">${typeOf(c.type).k}</span>`}
      <span><b>${esc(c.name)}</b><span class="meta">${esc(c.type)} · D${c.difficulty}/T${c.terrain}${P.hasFound(c.id) ? ' · ★ found' : ''}</span></span></button>`).join('') || '<p class="meta">No pins match these filters.</p>';
  }
  draw();
  $('tfil').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; on[b.dataset.t] = !on[b.dataset.t]; b.setAttribute('aria-pressed', on[b.dataset.t]); draw(); });
  $('clist').addEventListener('click', e => {
    const b = e.target.closest('.ci'); if (!b) return; const l = layers[b.dataset.id]; if (!l) return;
    map.flyTo(G.toLL(l.p.x, l.p.y), 5, {duration: .7});
    map.once('moveend', () => l.g.eachLayer(x => x.getPopup?.() && x.openPopup()));
  });

  // address readout, drop a point, copy, go-to box
  const rc = $('rc'), msg = $('msg'); let last = null, drop = null, sqBox = null;
  const show = ll => { const p = G.fromLL(ll); rc.textContent = G.address(p.x, p.y) || 'Off the map'; return p; };
  map.on('mousemove', e => { if (!drop) show(e.latlng); });
  function place(ll) { drop ? drop.setLatLng(ll) : drop = L.circleMarker(ll, {radius: 7, color: '#fff', weight: 3, fillColor: '#ff5c4d', fillOpacity: 1, interactive: false}).addTo(map); }
  map.on('click', e => { last = show(e.latlng); place(e.latlng); msg.textContent = 'Point dropped. Copy grabs its address.'; });
  $('copybtn').addEventListener('click', async () => {
    const t = last ? G.address(last.x, last.y) : rc.textContent;
    try { await navigator.clipboard.writeText(t); msg.textContent = 'Copied: ' + t; } catch { msg.textContent = 'Copy is blocked here. The address is: ' + t; }
  });
  function go() {
    const p = G.parseAddress($('goto').value);
    if (!p) { msg.textContent = 'Try an address like Knockoff Hitchhiker 85, or just Knockoff Hitchhiker for the ' + G.len(100) + ' square.'; return; }
    const ll = G.toLL(p.x, p.y); last = p; show(ll); place(ll);
    // a word pair alone is a 100 m square: outline it and turn the grid on, so you can see its edges
    if (sqBox) { sqBox.remove(); sqBox = null; }
    if (!p.full) {
      const name = G.address(p.x, p.y, false);
      sqBox = L.layerGroup([
        L.rectangle([G.toLL(p.x - 50, p.y + 50), G.toLL(p.x + 50, p.y - 50)], {color: '#ffb020', weight: 3, fillColor: '#ffb020', fillOpacity: .1, interactive: false}),
        L.marker(G.toLL(p.x, p.y + 50), {interactive: false, keyboard: false, icon: L.divIcon({className: '', iconSize: null, html: `<div class="gword sq">${esc(name)}</div>`})})
      ]).addTo(map);
      if (!gridOn) { gridOn = true; $('gridbtn').setAttribute('aria-pressed', 'true'); }
    }
    map.flyTo(ll, p.full ? 7 : 6, {duration: .8});
    msg.textContent = p.full ? 'Jumped to ' + G.address(p.x, p.y) : 'Jumped to the ' + G.address(p.x, p.y, false) + ' square (' + G.len(100) + ' on each side). It\'s outlined in orange.';
  }
  $('gobtn').addEventListener('click', go);
  $('goto').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  const q = new URLSearchParams(location.search).get('go'); if (q) { $('goto').value = q; go(); }
})();
