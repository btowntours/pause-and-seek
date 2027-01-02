// The Scavenger Hunt. The list lives in the Sheet's Scavenger tab; the Sheet also works out every point
// (Code.gs, "the Scavenger Hunt"). Other players' photos of a thing come only after this browser has found it.
(async function () {
  const {$, esc} = PS, D = PS_DATA, R = PS_POINTS.RULES.scav, KEY = 'ps-scav-v1', LEVELS = Object.keys(R.levels);
  const ABOUT = {'Gimme': 'You\'ll trip over one', 'Look around': 'A drive, or some luck', 'Tricky': 'Takes patience or timing', 'Good luck': 'You\'ll earn it'};
  const lv = l => 'l' + (LEVELS.indexOf(l) + 1);
  let hunt = null, mine = {}, bonus = 0, finds = {}, sel = null, photo = null, shared = null, busy = false, note = '', cheer = '', card = '', name = D.getPlayer();
  const fresh = {}; // this visit's own photos, shown while Google gets its copy ready
  const today = () => { const p = {}; new Intl.DateTimeFormat('en-US', {timeZone: 'America/Indiana/Indianapolis', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date()).forEach(x => p[x.type] = x.value); return p.year + '-' + p.month + '-' + p.day; };
  const item = () => hunt && hunt.items.find(i => i.id === sel);

  $('pay').innerHTML = LEVELS.map(l => `<div class="${lv(l)}"><span>${R.levels[l]}</span><b>${esc(l)}</b>${ABOUT[l]}</div>`).join('');

  function take(d) {
    hunt = d.hunt; mine = d.mine || {}; bonus = d.bonus || 0;
    if (d.finds) finds[d.finds.id] = d.finds.list;
    try { localStorage.setItem(KEY, JSON.stringify({hunt, mine, bonus})); } catch (e) {}
  }
  // A find shows the player's own photo; if it's gone (or not ready yet), the drawing comes back.
  function face(i, w) {
    const m = mine[i.id], src = fresh[i.id] || (m && m.photo && D.photoUrl(m.photo, w));
    return PS_SCAV_ART(i) + (m && src ? `<img src="${esc(src)}" alt="Your photo: ${esc(i.name)}" data-own>` : '') + (m ? '<span class="stamp">Found</span>' : '');
  }
  const own = el => el.querySelectorAll('[data-own]').forEach(x => x.addEventListener('error', () => x.remove()));
  function left() {
    if (!hunt.end) return ['Open', 'until the next list'];
    const n = Math.max(1, Math.round((Date.parse(hunt.end) - Date.parse(today())) / 864e5));
    return n === 1 ? ['Last day', 'ends at midnight'] : [n + ' days', 'left to hunt'];
  }
  function draw() {
    if (!hunt) { $('tiles').innerHTML = '<p>The first list is on its way. Check back soon.</p>'; return; }
    const got = hunt.items.filter(i => mine[i.id]), pts = got.reduce((a, i) => a + mine[i.id].pts, 0) + bonus, l = left();
    if (hunt.title) $('stitle').textContent = hunt.title;
    if (hunt.line) $('sline').textContent = hunt.line;
    $('stat').innerHTML = `<div><b>${got.length} of ${hunt.items.length}</b>found</div><div><b>${pts}</b>points so far</div><div><b>${l[0]}</b>${l[1]}</div>`;
    $('tiles').innerHTML = hunt.items.map(i => `<button type="button" class="tl" data-id="${esc(i.id)}"><span class="pic">${face(i, 500)}</span><span class="n">${esc(i.name)}</span><span class="ft"><span class="lv ${lv(i.level)}">${esc(i.level)}</span><b>${mine[i.id] ? '+' + mine[i.id].pts : i.pays} pts</b></span></button>`).join('');
    own($('tiles'));
  }

  // ---- one thing, up close ----
  function form(i) {
    return `${i.left ? `<div><b>${i.left} double-point ${i.left === 1 ? 'place' : 'places'} left</b><div class="meter"><i style="width:${100 - i.left / hunt.first * 100}%"></i></div><p class="meta">Worth ${i.pays} points right now, ${i.base} after that.</p></div>` : `<p><b>The double points are gone.</b> It still pays ${i.base}.</p>`}
      <div><label for="sname">Your player name</label><input type="text" id="sname" maxlength="30" autocomplete="nickname" value="${esc(name)}"></div>
      <label class="drop">${photo ? `<img src="${photo.url}" alt="Your photo">` : '<span>Your character in the shot. No mini map, please.<br><b>Tap to choose a photo</b></span>'}<input type="file" id="sphoto" accept="image/*" aria-label="Your photo"></label>
      <p class="res ${busy ? 'meta' : 'no'}" id="smsg" aria-live="polite">${note}</p>
      <button type="button" class="btn" id="spost" ${busy || !photo ? 'disabled' : ''}>${busy ? 'Sending…' : 'Send it in'}</button>
      <p class="meta"><a href="help.html#controls">How to take the photo</a> · <a href="help.html#minimap">Hide the mini map</a></p>`;
  }
  function foundHtml(i) {
    const f = finds[i.id];
    return `${card}<p class="ok res">${cheer || `Found. ${mine[i.id].pts ? `+${mine[i.id].pts} points.` : ''}`}</p>
      ${!f ? '<p class="meta">Loading what others found…</p>' : f.length ? `<p><b>What others found</b></p><div class="others">${f.map(x => `<button type="button" data-pic="${esc(x.logId)}" aria-label="Photo by ${esc(x.player)}"><img src="${esc(D.photoUrl(x.pic, 300))}" alt="" loading="lazy">${esc(x.player)}</button>`).join('')}</div>` : '<p class="meta">Nobody else has sent one in yet.</p>'}`;
  }
  function show() {
    const i = item(); if (!i) return;
    $('sd').innerHTML = `<button type="button" class="shut" aria-label="Close">×</button><div class="dl"><div class="pic">${face(i, 1000)}</div><div class="db"><span class="lv ${lv(i.level)}">${esc(i.level)}</span><h2 id="sdt">${esc(i.name)}</h2><p>${esc(i.counts)}</p>${mine[i.id] ? foundHtml(i) : form(i)}</div></div>`;
    own($('sd'));
  }
  const dropPhoto = () => { if (photo) URL.revokeObjectURL(photo.url); photo = null; };
  const setPhoto = f => { dropPhoto(); photo = {file: f, url: URL.createObjectURL(f)}; note = ''; };
  function open(id) {
    sel = id; note = ''; cheer = ''; card = ''; dropPhoto();
    if (shared && !mine[id]) setPhoto(shared);
    show(); if (!$('sd').open) $('sd').showModal();
    if (mine[id]) D.getScav(id).then(d => { if (!d || busy) return; take(d); if (sel === id && $('sd').open) { if (!finds[id]) finds[id] = []; show(); } });
  }
  $('tiles').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) open(b.dataset.id); });
  $('sd').addEventListener('cancel', e => { if (lb.classList.contains('on')) { e.preventDefault(); shut(); } else if (busy) e.preventDefault(); });
  $('sd').addEventListener('input', e => { if (e.target.id === 'sname') name = e.target.value; });
  $('sd').addEventListener('change', e => { if (e.target.id === 'sphoto' && e.target.files[0]) { setPhoto(e.target.files[0]); show(); } });
  document.addEventListener('paste', e => {
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
    if (f && $('sd').open && !busy && item() && !mine[sel]) { e.preventDefault(); setPhoto(f); show(); }
  });
  $('sd').addEventListener('click', e => {
    const p = e.target.closest('[data-pic]');
    if (p) return showPic(p.dataset.pic);
    if ((e.target === $('sd') || e.target.closest('.shut')) && !busy) return $('sd').close();
    if (e.target.id === 'spost') post();
  });
  async function post() {
    const i = item(); if (busy || !photo) return;
    if (!name.trim()) { note = 'Type your player name first.'; show(); $('sname').focus(); return; }
    busy = true; note = 'Shrinking and sending your photo. This takes a few seconds.'; show();
    const file = photo.file, r = await D.scavFind({hunt: hunt.start, itemId: i.id, player: name.trim(), proofPhoto: file});
    busy = false;
    if (r.preview || !r.ok) {
      note = r.preview ? 'This copy of the site isn\'t connected to the Google Sheet.' : esc(r.data?.error || 'That didn\'t go through. Try again in a moment.').replace('Settings page', '<a href="settings.html#player">Settings page</a>');
      return show();
    }
    const e = r.data.earned || {};
    fresh[i.id] = URL.createObjectURL(file); if (shared === file) { shared = null; $('snote').hidden = true; }
    dropPhoto(); note = '';
    cheer = (e.find ? `Found! +${e.find} points${e.twice ? ', doubled for being early' : ''}.` : 'Got it. This one already paid you once.') + (e.all ? ` And that's the whole list: +${e.all} more!` : '');
    card = r.data.saveCode ? D.saveCard(r.data.saveCode, name.trim()) : '';
    if (r.data.scav) take(r.data.scav); else mine[i.id] = {pts: e.find || 0, photo: ''};
    draw(); show(); $('sd').scrollTop = 0;
  }

  // ---- another player's photo, large ---- (the picture box sits inside the dialog's layer, so it shows on top)
  const lb = $('lightbox'), shut = () => { lb.classList.remove('on'); document.body.append(lb); };
  function showPic(id) {
    const x = (finds[sel] || []).find(f => f.logId === id); if (!x) return;
    lb.innerHTML = `<figure><img src="${esc(D.photoUrl(x.pic, 1600))}" alt="Photo by ${esc(x.player)}"><figcaption>${esc(x.player)}<br>${x.flagged ? 'You flagged this photo.' : '<button type="button" class="linkbtn" id="flagpic">⚑ Flag: wrong photo</button>'}</figcaption></figure>`;
    $('sd').append(lb); lb.classList.add('on'); lb.focus();
    $('flagpic')?.addEventListener('click', async e => { e.stopPropagation(); e.target.disabled = true; const r = await D.flagLog(id, 'Wrong photo'); if (r.ok) { x.flagged = true; e.target.outerHTML = 'Thanks, a reviewer will look.'; } else { e.target.disabled = false; e.target.textContent = 'That didn\'t go through. Try again.'; } });
  }
  lb.addEventListener('click', e => { e.stopPropagation(); shut(); });

  // ---- a screenshot shared from the phone, passed on by Log a find ----
  if (new URLSearchParams(location.search).has('shared') && 'caches' in window) {
    try {
      const box = await caches.open('ps-shared-photo'), r = await box.match('shared');
      if (r) { const b = await r.blob(); shared = new File([b], 'screenshot.jpg', {type: b.type || 'image/jpeg'}); await box.delete('shared');
        $('snote').textContent = 'Got your screenshot. Tap the thing it shows.'; $('snote').hidden = false; }
    } catch (e) {}
  }

  // ---- start: draw from this browser's copy, then from the Sheet ----
  try { const k = JSON.parse(localStorage.getItem(KEY)); if (k && k.hunt && (!k.hunt.end || k.hunt.end > today())) { hunt = k.hunt; mine = k.mine || {}; bonus = k.bonus || 0; draw(); } } catch (e) {}
  const d = await D.getScav('');
  if (d) { take(d); draw(); if ($('sd').open && !busy && !photo) show(); }
  else if (!hunt) $('tiles').innerHTML = '<p>The list can\'t be reached right now. Try again in a moment.</p>';
  else if (!shared) { $('snote').textContent = 'The Sheet can\'t be reached right now, so this is your last saved copy.'; $('snote').hidden = false; }
})();
