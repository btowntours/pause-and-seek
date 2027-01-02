(async function () {
  const {$, esc} = PS;
  const all = (await PS_DATA.getCaches().catch(() => [])).filter(c => c.status === 'published');
  if (!$('l-name').value) $('l-name').value = PS_DATA.getPlayer();
  const qs = new URLSearchParams(location.search), sharedIn = qs.has('shared') || qs.has('paste');
  // No cache in the link? Pick the last cache this player looked at, so a shared photo is one tap from posted.
  let last = ''; try { last = localStorage.getItem('ps-last-cache') || ''; } catch {}
  const want = qs.get('id') || (all.some(c => c.id === last) ? last : '');
  $('l-cache').innerHTML = all.map(c => `<option value="${esc(c.id)}"${c.id === want ? ' selected' : ''}>${esc(c.name)} (${esc(c.id)}, ${esc(c.type)})</option>`).join('');
  const cond = () => { const c = all.find(k => k.id === $('l-cache').value); $('l-cond').innerHTML = c ? 'Proof photo for this cache: <b>' + esc(c.logCondition || 'your character at the spot, holding their phone') + '</b>' : ''; };
  $('l-cache').addEventListener('change', cond); cond();

  let ltype = 'Found it';
  $('ltype').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ltype = b.textContent; $('ltype').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });

  // Hidden word: optional. The Sheet checks it when the log is posted; the right word earns a bonus once a week.
  $('l-word').addEventListener('input', () => { $('l-wordchk').innerHTML = !$('l-word').value.trim() ? 'Each week a word hides somewhere on this site. Type it here for bonus points.' : 'We\'ll check it when you post your log.'; });

  let photo = null;
  const setPhoto = f => { photo = f; if (!f) return; const r = new FileReader(); r.onload = () => { $('i-proof').src = r.result; $('i-proof').hidden = false; }; r.readAsDataURL(f); };
  $('l-photo').addEventListener('change', () => setPhoto($('l-photo').files[0]));
  const asFile = (blob, name) => new File([blob], name || 'screenshot.' + ((blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')), {type: blob.type || 'image/jpeg'});
  const sharedNote = msg => {
    const c = all.find(k => k.id === $('l-cache').value);
    $('sharednote').innerHTML = msg + (c ? ` Logging <b>${esc(c.name)}</b>, the last cache you looked at. Wrong one? Pick another below.` : ' Pick the cache below.');
    $('sharednote').hidden = false;
  };

  // Android: a screenshot shared to the installed app arrives through sw.js, which parks it for this page.
  if (qs.has('shared') && 'caches' in window) {
    try {
      const box = await caches.open('ps-shared-photo'), r = await box.match('shared');
      if (r) { setPhoto(asFile(await r.blob(), decodeURIComponent(r.headers.get('X-Name') || ''))); await box.delete('shared'); sharedNote('📸 Got your screenshot.'); }
    } catch {}
  }

  // A shared screenshot can go on to the Scavenger Hunt: park it again, and that page picks it up.
  $('toscav').addEventListener('click', async e => {
    if (!photo || !('caches' in window)) return;
    e.preventDefault();
    try { await (await caches.open('ps-shared-photo')).put('shared', new Response(photo, {headers: {'Content-Type': photo.type || 'image/jpeg'}})); } catch {}
    location.href = 'scavenger.html?shared=1';
  });

  // iPhone (and anywhere): paste a copied screenshot. The Apple Shortcut copies it and opens this page with ?paste=1.
  $('pastebtn').addEventListener('click', async () => {
    try {
      for (const item of await navigator.clipboard.read()) {
        const t = item.types.find(x => x.startsWith('image/'));
        if (t) { setPhoto(asFile(await item.getType(t))); if (sharedIn) sharedNote('📸 Got your screenshot.'); return; }
      }
      $('lmiss').textContent = 'No picture on your clipboard. Copy a screenshot first, then tap Paste photo.';
    } catch { $('lmiss').textContent = 'This browser won\'t let us read the clipboard. Tap the photo box to choose the picture instead.'; }
  });
  document.addEventListener('paste', e => {
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); setPhoto(f); }
  });
  if (qs.has('paste') && !photo) sharedNote('Tap <b>📋 Paste photo</b> to bring in your screenshot.');

  $('logbtn').addEventListener('click', async () => {
    const m = [];
    if (!$('l-name').value.trim()) m.push('your player name');
    if (ltype === 'Found it' && !photo) m.push('a proof photo');
    $('lmiss').textContent = m.length ? 'Still needed: ' + m.join(', ') + '.' : '';
    if (m.length) return;
    const rec = {cacheId: $('l-cache').value, logType: ltype, player: $('l-name').value.trim(), hiddenWord: $('l-word').value.trim().toUpperCase(),
      text: $('l-text').value.trim(), proofPhoto: photo || null};
    $('logbtn').disabled = true; $('logbtn').textContent = 'Posting…';
    $('lmiss').className = 'res meta'; $('lmiss').textContent = rec.proofPhoto ? 'Shrinking and sending your photo. This takes a few seconds.' : 'Working…';
    const res = await PS_DATA.submitLog(rec);
    $('logbtn').disabled = false; $('logbtn').textContent = 'Post log'; $('lmiss').className = 'res no'; $('lmiss').textContent = '';
    if (!res.preview && !res.ok) { $('lmiss').innerHTML = PS.esc(res.data?.error || 'Sorry, the log didn\'t go through. Check your connection and try again.').replace('Settings page', '<a href="settings.html#player">Settings page</a>'); return; }
    const e = res.data?.earned || {}, w = res.data?.word;
    $('out').hidden = false;
    const bonusMsg = w === 'ok' ? `<p class="ok res">🦩 Hidden word bonus: +${e.word} points!</p>` : w === 'already' ? '<p class="meta">You already got this week\'s hidden word bonus.</p>' : w === 'wrong' ? '<p class="meta">That\'s not this week\'s hidden word. Keep looking!</p>' : '';
    $('out').innerHTML = (res.preview
      ? `<p class="banner">Preview only. This is what would be posted. Nothing was sent.</p><pre>${esc(JSON.stringify(res.record, null, 2))}</pre>`
      : (res.data?.saveCode ? PS_DATA.saveCard(res.data.saveCode, rec.player) : '') + `<p class="banner">Logged! It's on the <a style="color:#fff" href="cache.html?id=${encodeURIComponent(rec.cacheId)}">cache page</a> now.</p>${e.find ? `<p class="ok res">★ +${e.find} points! Your balance is ${PS_POINTS.balance()}.</p>` : ''}${e.ftf ? `<p class="ok res">🥇 First to find! +${e.ftf} bonus points.</p>` : ''}`) + bonusMsg;
    $('out').scrollIntoView({behavior: 'smooth'});
  });
})();
