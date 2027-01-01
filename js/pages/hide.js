(async function () {
  const G = PS_GEO, {$, esc, TYPES} = PS, cfg = PS_CONFIG;
  const all = await PS_DATA.getCaches().catch(() => []);

  if (!$('f-hider').value) $('f-hider').value = PS_DATA.getPlayer();

  // steps
  let step = 0;
  const pinmap = PS.makeMap('pinmap');
  pinmap.fitBounds(L.latLngBounds(G.toLL(-9800, -8300), G.toLL(3200, 9100)));
  function show(s) {
    step = Math.max(0, Math.min(3, s));
    document.querySelectorAll('.hs').forEach(p => p.hidden = +p.dataset.s !== step);
    document.querySelectorAll('#hsteps button').forEach(b => { const i = +b.dataset.s; i === step ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); b.classList.toggle('done', i < step); });
    $('hprev').disabled = step === 0; $('hnext').hidden = step === 3;
    if (step === 1) setTimeout(() => pinmap.invalidateSize(), 30);
    if (step === 3) summary();
  }
  $('hsteps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.s); });
  $('hprev').addEventListener('click', () => show(step - 1)); $('hnext').addEventListener('click', () => show(step + 1));

  // photos: preview in the page only
  const files = {};
  for (const [inp, img, key] of [['f-spot', 'i-spot', 'spotPhoto'], ['f-pm', 'i-pm', 'pauseMap']]) {
    $(inp).addEventListener('change', () => {
      const f = $(inp).files[0]; if (!f) return; files[key] = f;
      const r = new FileReader(); r.onload = () => { $(img).src = r.result; $(img).hidden = false; }; r.readAsDataURL(f);
    });
  }

  // pin
  let pin = null, mk = null, circ = null, radius = 100, place = {region: '', town: ''};
  function setPin(p) {
    pin = {x: Math.round(p.x), y: Math.round(p.y)};
    const ll = G.toLL(pin.x, pin.y);
    mk ? mk.setLatLng(ll) : mk = L.marker(ll, {icon: PS.pinIcon({type: htype})}).addTo(pinmap);
    circ ? circ.setLatLng(ll).setRadius(radius / G.Z0) : circ = L.circle(ll, {radius: radius / G.Z0, color: '#ff5c4d', weight: 2, fillOpacity: .1, interactive: false}).addTo(pinmap);
    $('pinaddr').textContent = G.address(pin.x, pin.y) || 'Off the map';
    const here = {...pin};
    Promise.all([PS_DATA.nearestRegion(here), PS_DATA.nearestTown(here)]).then(([r, t]) => {
      if (pin.x !== here.x || pin.y !== here.y) return;
      place = {region: r?.name || '', town: t?.name || ''};
      $('pinplace').textContent = place.town ? `Near ${place.town}, ${place.region}. A reviewer double-checks these for the hints.` : '';
    }).catch(() => {});
    $('nearby').innerHTML = 'Close to another cache is fine, as long as your spot is clearly a different place. A reviewer checks this.';
  }
  pinmap.on('click', e => setPin(G.fromLL(e.latlng)));
  function go() { const p = G.parseAddress($('goto').value); if (!p) return; setPin(p); pinmap.flyTo(G.toLL(p.x, p.y), p.full ? 6 : 4); }
  $('gobtn').addEventListener('click', go); $('goto').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  $('circ').querySelectorAll('button').forEach(b => b.textContent = PS.fmtM(+b.dataset.m));
  $('circ').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('circ').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); radius = +b.dataset.m; if (pin) setPin(pin); });

  // details
  let htype = 'Photohunt', hd = 1.5, ht = 1.5;
  const syncType = () => { const h = htype === 'Photohunt'; $('circfield').hidden = h; $('huntnote').hidden = !h; if (circ) circ.setStyle({opacity: h ? 0 : 1, fillOpacity: h ? 0 : .1}); };
  // Hiding rule: find cfg.unlockFinds caches of a type before hiding one. Staff are exempt.
  const plural = (n, t) => n === 1 ? t : t === 'Mystery' ? 'Mysteries' : /x$/.test(t) ? t + 'es' : t + 's';
  const isStaff = () => !!PS_DATA.staffCode(); // the Sheet checks the code when the hide is sent
  // A type with too few listed caches to find stays open, so someone can hide the first ones.
  const listed = t => all.filter(c => c.type === t && c.status === 'published').length;
  const need = t => isStaff() || listed(t) < (cfg.unlockFinds ?? 2) ? 0 : Math.max(0, (cfg.unlockFinds ?? 2) - (PS_POINTS.findsByType(all)[t] || 0));
  function drawTypes() {
    $('types').innerHTML = Object.entries(TYPES).map(([k, v]) => { const n = need(k);
      return `<button type="button" aria-pressed="${k === htype}" data-k="${esc(k)}"${n ? ' class="locked"' : ''}><i class="tdot" style="background:${v.c}"></i><b>${n ? '🔒 ' : ''}${esc(k)}</b><small>${n ? `Find ${n} more ${plural(n, k)} to unlock` : esc(v.d)}</small></button>`; }).join('');
    const n = need(htype);
    $('unlocknote').innerHTML = n ? `<span class="no">You can hide a ${esc(htype)} once you've found ${cfg.unlockFinds ?? 2} of them. Find ${n} more ${plural(n, htype)} to unlock it.</span> <a href="index.html?f=easy">Easy starters</a>` : '';
  }
  drawTypes();
  $('f-hider').addEventListener('input', () => { drawTypes(); summary(); });
  $('types').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; htype = b.dataset.k; $('types').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (mk) mk.setIcon(PS.pinIcon({type: htype})); syncType(); drawTypes(); });
  const half = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  for (const [id, get, set] of [['sd', () => hd, v => hd = v], ['st', () => ht, v => ht = v]]) {
    $(id).innerHTML = half.map(v => `<button type="button" aria-pressed="${v === get()}">${v}</button>`).join('');
    $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set(+b.textContent); $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  }
  const enc = () => $('enc2').textContent = PS.rot13($('f-hint').value) || '…';
  $('f-hint').addEventListener('input', enc);

  function record() {
    return {
      name: $('f-name').value.trim(), type: htype, difficulty: hd, terrain: ht,
      x: pin?.x ?? null, y: pin?.y ?? null, address: pin ? G.address(pin.x, pin.y) : null, radius: htype === 'Photohunt' ? null : radius,
      region: place.region, town: place.town, collectible: $('f-coll').checked, status: $('f-coll').checked ? 'private' : 'pending review',
      clue: $('f-desc').value.trim(), hint: $('f-hint').value.trim(), logCondition: $('f-cond').value.trim(),
      walkingDirections: $('f-walk').value.trim(), hider: $('f-hider').value.trim(),
      spotPhoto: files.spotPhoto || null, pauseMap: files.pauseMap || null,
      checks: {freeRoam: $('ok1').checked, noSpoilers: $('ok2').checked, phoneInPhoto: $('ok3').checked, noMiniMap: $('ok4').checked}
    };
  }
  function missing(r) {
    const m = [];
    if (!r.spotPhoto) m.push('a spot photo (step 1)');
    if (r.x == null) m.push('a pin on the map (step 2)');
    if (!r.name) m.push('a cache name (step 3)');
    if (!r.hider) m.push('your player name (step 3)');
    if (need(r.type)) m.push(`${need(r.type)} more ${plural(need(r.type), r.type)} found first (step 3)`);
    if (!r.checks.freeRoam || !r.checks.noSpoilers) m.push('the two spoiler and free-roam ticks');
    if (!r.checks.noMiniMap) m.push('the no mini map tick');
    return m;
  }
  function summary() { const r = record(), m = missing(r); $('sum').innerHTML = m.length ? 'Still needed: ' + m.map(esc).join(', ') + '.' : `${esc(r.name)} · ${esc(r.type)} · D${r.difficulty}/T${r.terrain} · ${esc(r.address)} · ${r.radius ? PS.fmtM(r.radius) + ' circle' : 'no circle'}`; }
  document.querySelectorAll('.hs[data-s="3"] input').forEach(i => i.addEventListener('change', summary));

  $('submit').addEventListener('click', async () => {
    const r = record(), m = missing(r); summary();
    if (m.length) return;
    $('submit').disabled = true;
    const res = await PS_DATA.submitHide(r);
    $('submit').disabled = false;
    if (!res.preview && !res.ok) { $('sum').innerHTML = esc(res.data?.error || 'Sorry, it didn\'t go through. Check your connection and try again.').replace('Settings page', '<a href="settings.html#player">Settings page</a>'); return; }
    const earned = res.data?.earned?.hide || 0;
    $('out').hidden = false;
    $('out').innerHTML = res.preview
      ? `<p class="banner">Preview only. This is what would go to the review queue. Nothing was sent.</p><pre>${esc(JSON.stringify(res.record, null, 2))}</pre><p class="note">Photos would be uploaded to the site's Google Drive folder; here only their names and sizes are shown.</p>`
      : (res.data?.saveCode ? PS_DATA.saveCard(res.data.saveCode, r.hider) : '') + `<p class="banner">Sent to the review queue. A reviewer will check it, usually within a day.</p>${earned ? `<p class="ok res">+${earned} points for hiding a cache. (Beta pays now; later it's paid when a reviewer publishes it.)</p>` : ''}`;
    $('out').scrollIntoView({behavior: 'smooth'});
  });
  syncType();
  show(0);
})();
