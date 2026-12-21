(function () {
  const G = PS_GEO, cfg = PS_CONFIG;
  document.getElementById('vernow').textContent = 'v' + cfg.version + (cfg.beta ? ' B' : '');
  const seg = document.getElementById('units');
  const show = () => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.u === G.units())));
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; G.setUnits(b.dataset.u); show(); });
  show();
  // Player name and save code
  const $ = id => document.getElementById(id);
  const showPlayer = () => {
    const n = PS_DATA.getPlayer(), s = PS_DATA.saveCode();
    $('pnow').innerHTML = n ? 'This browser plays as <b>' + PS.esc(n) + '</b>.' : 'No player name yet. The first time you log a find or hide a cache, the name you type becomes yours.';
    $('pcode').hidden = !(s && s.code && n && s.player && s.player.toLowerCase() === n.toLowerCase());
    $('pcodeval').hidden = true; $('pshow').textContent = 'Show my save code';
    if (s) $('pcodeval').textContent = s.code;
  };
  $('pshow').addEventListener('click', () => { const h = !$('pcodeval').hidden; $('pcodeval').hidden = h; $('pshow').textContent = h ? 'Show my save code' : 'Hide it'; });
  $('rgo').addEventListener('click', async () => {
    const n = $('rname').value.trim(), c = $('rcode').value.trim();
    if (!n || !c) { $('rmsg').textContent = 'Type your player name and your save code.'; return; }
    if (!PS_CONFIG.submitUrl) { $('rmsg').textContent = 'Preview mode: nothing is sent.'; return; }
    $('rgo').disabled = true; $('rmsg').textContent = 'Checking…';
    const r = await PS_DATA.restore(n, c);
    $('rgo').disabled = false;
    if (!r.ok) { $('rmsg').textContent = r.data?.error || 'That didn\'t go through. Try again.'; return; }
    $('rcode').value = ''; $('rmsg').textContent = 'Done. This browser is now ' + r.data.player + '. Your balance is ' + PS_POINTS.balance() + ' points.';
    showPlayer();
  });
  showPlayer();
  const sc = document.getElementById('staffcode'), sm = document.getElementById('staffmsg');
  sm.textContent = PS_DATA.staffCode() ? 'A staff code is saved in this browser.' : '';
  document.getElementById('staffsave').addEventListener('click', () => {
    PS_DATA.setStaffCode(sc.value.trim()); sc.value = '';
    sm.textContent = PS_DATA.staffCode() ? 'Saved. The Sheet checks it each time you send something.' : 'Staff code removed from this browser.';
  });
})();
