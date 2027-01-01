// The Completionist game. A description is free; coordinates, player photos and finds all go through the Sheet
// (Code.gs, "the Completionist game"), which sends only what this browser has earned.
(async function () {
  const G = PS_GEO, {$, esc} = PS, P = PS_POINTS, R = P.RULES, STEPS = R.coords, D = PS_DATA;
  const KEY = 'ps-collect-v1', still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // every = all live collectibles, items = the ones in the set on screen.
  let every = [], items = [], set = null, mine = {}, finds = {}, sel = null, filter = 'need', logging = false, busy = false, photo = null, note = '', savedCard = '';
  const num = c => Number(c.id.split('-')[1]);
  const my = c => mine[c.id] || {steps: 0, got: '', photos: false, coords: []};
  const todo = () => items.filter(c => !my(c).got);
  const cur = () => items.find(c => c.id === sel) || null;
  const word = p => G.address(p.x, p.y, p.sq === 10);
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({items: every, mine, set: set.key})); } catch (e) {} };

  // ---- sets ----
  const LIVE = PS_SETS.filter(s => s.live), setOf = id => LIVE.find(s => s.key === (every.find(c => c.id === id) || {}).set);
  function useSet(s) {
    set = s; items = every.filter(c => c.set === s.key);
    $('sname').textContent = s.name; $('sline').textContent = s.line; $('wname').textContent = s.yours; $('list').setAttribute('aria-label', s.name);
    const was = $('cseries').value, all = [...new Set(items.map(c => c.series))].sort();
    $('cseries').innerHTML = '<option value="">All series</option>' + all.map(x => `<option>${esc(x)}</option>`).join('');
    $('cseries').value = all.includes(was) ? was : '';
  }
  function drawSets() {
    for (const main of [true, false]) $(main ? 't1' : 't2').innerHTML = PS_SETS.filter(s => s.main === main).sort((a, b) => b.live - a.live).map(s => {
      const art = `<svg viewBox="0 0 100 58" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s.art}</svg>`;
      const l = every.filter(c => c.set === s.key), got = l.filter(c => my(c).got).length;
      return s.live ? `<a class="tile live" href="?set=${s.key}#shead" data-set="${s.key}"${s === set ? ' aria-current="true"' : ''}>${art}<b>${esc(s.name)}</b><small>${l.length ? `${got} of ${l.length}` : 'Open now'}</small><span class="bar"><i style="width:${l.length ? got / l.length * 100 : 0}%"></i></span></a>`
        : `<div class="tile">${art}<b>${esc(s.name)}</b><small>Coming later</small></div>`; }).join('');
    const n = todo().length;
    $('left').textContent = items.length ? n : ''; $('leftt').textContent = items.length ? `to go, ${items.length - n} of ${items.length} done` : '';
  }

  // ---- list and checklist ----
  function shownItems() {
    const q = $('cfind').value.trim().toLowerCase(), s = $('cseries').value;
    return items.filter(c => (filter === 'got') === !!my(c).got && (!s || c.series === s) && (!q || (c.name + ' ' + c.series).toLowerCase().includes(q)));
  }
  function drawList() {
    const l = shownItems();
    $('list').innerHTML = l.map(c => { const m = my(c); return `<button class="it" data-id="${esc(c.id)}" aria-pressed="${c.id === sel}"><b>#${num(c)} ${esc(c.name)}</b><small>${esc(c.series)}. D${c.difficulty}, T${c.terrain}. Pays ${P.findValue(c)}.</small>${
      m.got ? `<small class="on">${{photo: 'Proven', word: 'Found, no photo yet', had: 'Already had it'}[m.got]}</small>` : m.steps ? `<small class="on">${esc(STEPS[m.steps - 1].label)}</small>` : ''}</button>`; }).join('')
      || `<p class="meta" style="padding:8px">${!items.length ? 'Nothing here yet.' : filter === 'got' && !$('cfind').value && !$('cseries').value ? 'Nothing found yet. Pick one from To find.' : 'Nothing matches. Try another name or series.'}</p>`;
    $('sq').innerHTML = items.map(c => `<button data-id="${esc(c.id)}" class="${my(c).got ? 'got' : ''}" title="${esc(c.name)}" aria-label="Number ${num(c)}, ${esc(c.name)}, ${my(c).got ? 'found' : 'still to find'}">${my(c).got ? '✓' : num(c)}</button>`).join('');
  }

  // ---- map ----
  let map = null, marks = null;
  function drawMap(fly) {
    const c = cur(), m = c && my(c), n = m ? m.coords.length : 0;
    $('page').classList.toggle('only', !n);
    $('desc').textContent = c ? c.description : items.length && !todo().length ? 'Every last one, and nobody handed you a pin. Go on, strut.' : '';
    if (!n) return;
    if (!map) { map = PS.makeMap('map', {scrollWheelZoom: false}); map.setView(G.toLL(0, 0), 0); marks = L.layerGroup().addTo(map); }
    map.invalidateSize(); marks.clearLayers();
    const a = m.coords[n - 1], h = a.r || a.sq / 2, st = {color: '#ff5c4d', weight: 3, fillColor: '#ff5c4d', fillOpacity: .16, interactive: false};
    const box = k => L.latLngBounds(G.toLL(a.x - k, a.y - k), G.toLL(a.x + k, a.y + k));
    (a.r ? L.circle(G.toLL(a.x, a.y), {...st, radius: a.r / G.Z0}) : L.rectangle(box(h), st)).addTo(marks);
    const view = box(a.r ? h * 1.15 : h + (a.sq === 10 ? 50 : 90));
    fly && !still ? map.flyToBounds(view, {duration: .9}) : map.fitBounds(view, {animate: false});
    $('say').textContent = m.got === 'photo' ? 'Got it. ' + word(a) : [`Within a mile of ${word(a)}`, `Within a quarter mile of ${word(a)}`, `Somewhere in ${word(a)}`, `${word(a)}. The rest is yours.`][n - 1];
  }

  // ---- side panel ----
  function picsHtml(c, m) {
    const f = finds[c.id];
    if (!f) return '<div class="pics"><p class="meta">Loading player photos…</p></div>';
    const who = f.list.length ? `<p class="meta">Found by ${f.list.slice(0, 6).map(l => esc(l.player)).join(', ')}${f.list.length > 6 ? ` and ${f.list.length - 6} more` : ''}.</p>` : '';
    const pics = f.list.filter(l => l.pic);
    return `<div class="pics">${who}${!f.photoCount ? '<p>No player photos yet. Yours could be the first.</p>'
      : f.open ? `<p class="meta">Players' photos${m.got === 'photo' ? ', free with your proof' : ''}</p><div class="thumbs">${pics.map(l => `<button data-pic="${esc(l.logId)}" aria-label="Photo by ${esc(l.player)}"><img src="${esc(D.photoUrl(l.pic, 300))}" alt="" loading="lazy">${esc(l.player)}</button>`).join('')}</div>`
      : `<button class="btn ghost" data-a="photos" ${P.balance() < R.photos ? 'disabled' : ''}>See ${f.photoCount} player photo${f.photoCount > 1 ? 's' : ''} (${R.photos} points)</button>`}</div>`;
  }
  const report = '<details class="meta"><summary style="cursor:pointer;min-height:32px">Something wrong here?</summary><div class="field" style="margin:6px 0"><label for="rwhy">What\'s wrong?</label><select id="rwhy"><option value="Spot or hints look wrong">It isn\'t there, or the spot looks wrong</option><option value="Can\'t be reached in free roam">Can\'t be reached in free roam</option><option>Story spoiler</option><option>Something else</option></select></div><button class="btn ghost" data-a="report">Send to a reviewer</button></details>';
  const msg = () => `<p class="res ${busy ? 'meta' : 'no'}" id="smsg" aria-live="polite">${note}</p>`;
  function drawSide() {
    const c = cur();
    if (!c) { $('side').innerHTML = items.length ? `<h2>${items.length} of ${items.length}</h2><p>That's the whole set, for now.</p>` : ''; return; }
    const m = my(c), n = m.coords.length, nx = STEPS[n], bal = P.balance(), off = busy ? 'disabled' : '', value = P.findValue(c);
    const head = `<div><div class="meta">#${num(c)} · ${esc(c.series)}</div><h2>${esc(c.name)}</h2><div class="meta">Difficulty ${c.difficulty}, terrain ${c.terrain}. Pays ${value} with a photo, ${R.wordFind} without.</div></div>`;
    if (logging) {
      $('side').innerHTML = `${head}
       <div><label for="cname">Your player name</label><input type="text" id="cname" maxlength="30" autocomplete="nickname" value="${esc(name)}"></div>
       <div class="pickp"><h3>With a photo <span>+${value - (m.got === 'word' ? R.wordFind : 0)} points</span></h3>
        <label class="drop" style="margin:0"><span class="meta">${photo ? '' : 'Tap to pick your screenshot: your character next to it, phone in hand. No mini map, please.'}</span>${photo ? `<img src="${photo.url}" alt="Your photo">` : ''}<input type="file" id="cphoto" accept="image/*" aria-label="Your photo"></label>
        <button class="btn" data-a="post" ${off || (photo ? '' : 'disabled')}>Post my photo</button></div>
       ${m.got === 'word' ? '' : `<div class="pickp"><h3>On your word <span>+${R.wordFind} point</span></h3><p>No photo needed. You can add one later for the rest.</p><button class="btn ghost" data-a="word" ${off}>Just say I found it</button></div>`}
       ${msg()}<div class="acts"><button class="btn ghost" data-a="back" ${off}>Back</button></div>`;
      return;
    }
    $('side').innerHTML = `${savedCard}${head}
     <div class="ladder">${STEPS.map((s, i) => `<div class="rung ${i < n ? 'open' : 'locked'}"><span class="num">${i + 1}</span><span><span class="meta">${esc(s.label)}</span><br><span class="val">${i < n ? esc(word(m.coords[i])) : `${s.cost} points`}</span></span></div>`).join('')}</div>
     ${picsHtml(c, m)}${report}
     <div class="acts">${msg()}${m.got ? `<p class="ok res">${{photo: 'Proven. Nice find.', word: `Found, on your word. ${R.wordFind} point earned.`, had: 'Ticked off. No points, but one less to hunt.'}[m.got]}</p>
       ${m.got === 'photo' ? '' : `<button class="btn dark" data-a="find" ${off}>Add a photo (+${value - (m.got === 'word' ? R.wordFind : 0)})</button>`}<button class="btn" data-a="next" ${off}>Open the next one</button>${m.got === 'photo' ? '' : `<button class="btn ghost" data-a="undo" ${off}>Undo</button>`}`
      : `${nx ? `<button class="btn dark" data-a="coord" ${off || (bal < nx.cost ? 'disabled' : '')}>${bal < nx.cost ? `Costs ${nx.cost} points, you have ${bal}` : n ? `Sharpen it (${nx.cost} points)` : `Rough coordinate (${nx.cost} points)`}</button>${bal < nx.cost && !n ? '<p class="meta">Short on points? Prove a find here, or try an <a href="index.html?f=easy">easy Photohunt</a>.</p>' : ''}` : '<p class="meta" style="text-align:center">That\'s as close as we get you.</p>'}
       <div class="two2"><button class="btn" data-a="find" ${off}>I found it</button><button class="btn ghost" data-a="had" ${off}>Already had it</button></div>`}</div>`;
  }
  let name = D.getPlayer();
  function all(fly) { drawSets(); drawList(); drawSide(); drawMap(fly); }

  // ---- picking one ----
  async function loadFinds(id) {
    const d = await D.getCollect(id);
    if (d) { take(d); if (sel === id && !busy && !logging) { drawSide(); } }
  }
  function take(d) {
    if (d.items) { every = d.items; useSet(set); }
    if (d.mine) mine = d.mine;
    if (d.finds) finds[d.finds.id] = d.finds;
    keep();
  }
  function pick(id, scroll) {
    if (busy) return;
    sel = id; logging = false; note = ''; savedCard = ''; dropPhoto();
    history.replaceState(null, '', id ? '?id=' + encodeURIComponent(id) : '?set=' + set.key);
    all(false); $('side').scrollTop = 0;
    const b = document.querySelector('.it[aria-pressed=true]');
    if (b) { const l = $('list'), q = b.getBoundingClientRect(), w = l.getBoundingClientRect();
      l.scrollBy({left: q.left < w.left || q.right > w.right ? q.left - w.left - 10 : 0, top: q.top < w.top || q.bottom > w.bottom ? q.top - w.top - 10 : 0}); }
    if (scroll) $('hunt').scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'start'});
    if (id && !finds[id]) loadFinds(id);
  }
  for (const t of ['t1', 't2']) $(t).addEventListener('click', e => {
    const a = e.target.closest('[data-set]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); if (busy) return;
    if (a.dataset.set !== set.key) { $('cfind').value = ''; $('cseries').value = ''; useSet(LIVE.find(s => s.key === a.dataset.set)); keep(); pick((todo()[0] || {}).id || null); $('list').scrollTo(0, 0); $(t).querySelector(`[data-set=${set.key}]`)?.focus({preventScroll: true}); }
    $('shead').scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'start'});
  });
  function dropPhoto() { if (photo) URL.revokeObjectURL(photo.url); photo = null; }
  $('list').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) pick(b.dataset.id, innerWidth <= 660); });
  $('sq').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) pick(b.dataset.id, true); });
  $('cfind').addEventListener('input', drawList); $('cseries').addEventListener('change', drawList);
  document.querySelector('.ctools').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f;
    document.querySelectorAll('.ctools [data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); drawList(); });

  // ---- buttons ----
  async function send(job, wait, fly) {
    busy = true; note = wait; drawSide();
    const r = await job();
    busy = false;
    if (r.preview) { note = 'This copy of the site isn\'t connected to the Google Sheet.'; drawSide(); return null; }
    if (!r.ok) { note = esc(r.data?.error || 'That didn\'t go through. Try again in a moment.').replace('Settings page', '<a href="settings.html#player">Settings page</a>'); drawSide(); return null; }
    note = '';
    if (r.data.collect) take(r.data.collect);
    if (r.data.saveCode) savedCard = D.saveCard(r.data.saveCode, name);
    logging = false; dropPhoto(); all(fly); if (savedCard) $('side').scrollTop = 0;
    return r.data;
  }
  $('side').addEventListener('input', e => { if (e.target.id === 'cname') name = e.target.value; });
  $('side').addEventListener('change', e => {
    if (e.target.id !== 'cphoto' || !e.target.files[0]) return;
    dropPhoto(); photo = {file: e.target.files[0], url: URL.createObjectURL(e.target.files[0])}; note = ''; drawSide();
  });
  $('side').addEventListener('click', async e => {
    const c = cur(), t = e.target.closest('[data-pic]');
    if (t) return showPic(c, t.dataset.pic);
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a || busy || !c) return;
    if (a === 'find') { logging = true; note = ''; drawSide(); $('side').scrollTop = 0; }
    if (a === 'back') { logging = false; note = ''; dropPhoto(); drawSide(); }
    if (a === 'next') { const l = todo(), i = l.findIndex(x => num(x) > num(c)); pick((l[i < 0 ? 0 : i] || {}).id || null); }
    if (a === 'coord') { const ok = await send(() => D.buyCoord(c.id, my(c).steps), 'Looking it up. This takes a second or two.', true); if (ok && innerWidth <= 660) $('page').scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'start'}); }
    if (a === 'photos') send(() => D.buyPhotos(c.id), 'Opening the photos.');
    if (a === 'had' || a === 'undo') send(() => D.collectFind({itemId: c.id, how: a}), 'Working…');
    if (a === 'word' || a === 'post') {
      if (!name.trim()) { note = 'Type your player name first.'; drawSide(); $('cname').focus(); return; }
      send(() => D.collectFind({itemId: c.id, how: a === 'post' ? 'photo' : 'word', player: name.trim(), ...(a === 'post' ? {proofPhoto: photo.file} : {})}),
        a === 'post' ? 'Shrinking and sending your photo. This takes a few seconds.' : 'Working…');
    }
    if (a === 'report') {
      const b = e.target.closest('button'), box = b.parentElement; b.disabled = true;
      const r = await D.submitReport({cacheId: c.id, reason: $('rwhy').value, note: ''});
      if (r.ok) box.innerHTML = '<p class="ok res">Thanks. A reviewer will take a look.</p>'; else { b.disabled = false; b.textContent = 'Didn\'t go through. Try again'; }
    }
  });

  // ---- a player's photo, large ----
  const lb = $('lightbox'), shut = () => lb.classList.remove('on');
  function showPic(c, id) {
    const l = finds[c.id].list.find(x => x.logId === id); if (!l) return;
    lb.innerHTML = `<figure><img src="${esc(D.photoUrl(l.pic, 1600))}" alt="Photo by ${esc(l.player)}"><figcaption>${esc(l.player)}, ${esc(c.name)}<br>${l.flagged ? 'You flagged this photo.' : '<button class="linkbtn" id="flagpic">⚑ Flag: wrong photo</button>'}</figcaption></figure>`;
    lb.classList.add('on'); lb.focus();
    $('flagpic')?.addEventListener('click', async e => { e.stopPropagation(); e.target.disabled = true; const r = await D.flagLog(id, 'Wrong photo'); if (r.ok) { l.flagged = true; e.target.outerHTML = 'Thanks, a reviewer will look.'; } else { e.target.disabled = false; e.target.textContent = 'That didn\'t go through. Try again.'; } });
  }
  lb.addEventListener('click', shut); document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
  document.addEventListener('ps-points', () => { if (!busy && !logging) drawSide(); });

  // ---- start: draw from this browser's copy, then from the Sheet ----
  const args = new URLSearchParams(location.search), want = args.get('id');
  useSet(LIVE.find(s => s.key === args.get('set')) || LIVE.find(s => s.key === 'cars'));
  function start() {
    useSet(!sel && setOf(want) || set);
    if (!cur()) sel = (items.find(c => c.id === want) || todo()[0] || {}).id || null;
  }
  try { const k = JSON.parse(localStorage.getItem(KEY)); if (k && Array.isArray(k.items) && k.items.length) { every = k.items; mine = k.mine || {}; if (!args.get('set')) set = LIVE.find(s => s.key === k.set) || set; start(); } } catch (e) {}
  all(false);
  const d = await D.getCollect(sel || want);
  if (d) { take(d); start(); if (!busy && !logging) all(false); if (sel && !finds[sel]) loadFinds(sel); }
  else { if (!every.length) { every = await D.getCollectWords(); start(); all(false); } $('cmsg').innerHTML = '<p class="banner info" style="margin-top:14px">You can read, but coordinates and finds can\'t be reached right now. Try again in a moment.</p>'; }
})();
