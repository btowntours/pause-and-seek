(function () {
  const G = PS_GEO, cfg = PS_CONFIG;
  document.getElementById('vernow').textContent = 'v' + cfg.version + (cfg.beta ? ' B' : '');
  const seg = document.getElementById('units');
  const show = () => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.u === G.units())));
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; G.setUnits(b.dataset.u); show(); });
  show();
})();
