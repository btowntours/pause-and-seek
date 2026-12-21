(function () {
  const G = PS_GEO, cfg = PS_CONFIG;
  document.getElementById('vernow').textContent = 'v' + cfg.version + (cfg.beta ? ' B' : '');
  const seg = document.getElementById('units');
  const show = () => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.u === G.units())));
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; G.setUnits(b.dataset.u); show(); });
  show();
  const sc = document.getElementById('staffcode'), sm = document.getElementById('staffmsg');
  sm.textContent = PS_DATA.staffCode() ? 'A staff code is saved in this browser.' : '';
  document.getElementById('staffsave').addEventListener('click', () => {
    PS_DATA.setStaffCode(sc.value.trim()); sc.value = '';
    sm.textContent = PS_DATA.staffCode() ? 'Saved. The Sheet checks it each time you send something.' : 'Staff code removed from this browser.';
  });
})();
