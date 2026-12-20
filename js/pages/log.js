(async function () {
  const {$, esc} = PS, cfg = PS_CONFIG;
  const all = (await PS_DATA.getCaches().catch(() => [])).filter(c => c.status === 'published');
  const want = new URLSearchParams(location.search).get('id');
  $('l-cache').innerHTML = all.map(c => `<option value="${esc(c.id)}"${c.id === want ? ' selected' : ''}>${esc(c.name)} (${esc(c.id)}, ${esc(c.type)})</option>`).join('');
  const cond = () => { const c = all.find(k => k.id === $('l-cache').value); $('l-cond').innerHTML = c ? 'Proof photo for this cache: <b>' + esc(c.logCondition || 'your character at the spot, holding their phone') + '</b>' : ''; };
  $('l-cache').addEventListener('change', cond); cond();

  let ltype = 'Found it';
  $('ltype').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ltype = b.textContent; $('ltype').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });

  // Hidden word: optional. The right word earns a bonus once a week; a wrong one just earns nothing.
  const wordOk = () => !!PS.hiddenWord() && $('l-word').value.trim().toUpperCase() === PS.hiddenWord();
  $('l-word').addEventListener('input', () => { $('l-wordchk').innerHTML = !$('l-word').value.trim() ? 'Each week a word hides somewhere on this site. Type it here for bonus points.' : wordOk() ? '<span class="ok">✓ That\'s this week\'s word!</span>' : 'Not this week\'s word. Keep looking.'; });

  let photo = null;
  $('l-photo').addEventListener('change', () => { photo = $('l-photo').files[0]; if (!photo) return; const r = new FileReader(); r.onload = () => { $('i-proof').src = r.result; $('i-proof').hidden = false; }; r.readAsDataURL(photo); });

  $('logbtn').addEventListener('click', async () => {
    const m = [];
    if (!$('l-name').value.trim()) m.push('your player name');
    if (ltype === 'Found it' && !photo) m.push('a proof photo');
    $('lmiss').textContent = m.length ? 'Still needed: ' + m.join(', ') + '.' : '';
    if (m.length) return;
    const rec = {cacheId: $('l-cache').value, logType: ltype, player: $('l-name').value.trim(), hiddenWord: $('l-word').value.trim().toUpperCase(),
      text: $('l-text').value.trim(), proofPhoto: photo ? {name: photo.name, sizeKB: Math.round(photo.size / 1024), type: photo.type} : null};
    const res = await PS_DATA.submitLog(rec);
    const c = all.find(k => k.id === rec.cacheId), earned = ltype === 'Found it' && c ? PS_POINTS.recordFind(c) : 0;
    const bonus = wordOk() ? PS_POINTS.recordWord(cfg.hiddenWord.week) : 0;
    $('out').hidden = false;
    const bonusMsg = bonus ? `<p class="ok res">🦩 Hidden word bonus: +${bonus} points!</p>` : wordOk() ? '<p class="meta">You already got this week\'s hidden word bonus.</p>' : '';
    $('out').innerHTML = (res.preview
      ? `<p class="banner">Preview only. This is what would be posted. Nothing was sent.</p><pre>${esc(JSON.stringify(res.record, null, 2))}</pre>${earned ? `<p class="ok res">★ +${earned} points! Your balance is ${PS_POINTS.balance()}.</p>` : ltype === 'Found it' ? '<p class="meta">You already have points for this find.</p>' : ''}`
      : `<p class="banner">Logged! The hider gets your proof photo.</p>`) + bonusMsg;
    $('out').scrollIntoView({behavior: 'smooth'});
  });
})();
