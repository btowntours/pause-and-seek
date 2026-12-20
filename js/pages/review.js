(async function () {
  const G = PS_GEO, {$, esc} = PS, min = PS_CONFIG.spacingMetres;
  document.querySelectorAll('.sp').forEach(s => s.textContent = min);
  const all = (await PS_DATA.getCaches().catch(() => [])).filter(c => c.type !== 'Mystery');
  const link = c => `<a href="cache.html?id=${encodeURIComponent(c.id)}">${esc(c.name)}</a>`;
  const pairs = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const d = G.dist(all[i], all[j]); if (d < min) pairs.push([all[i], all[j], d]);
  }
  $('pairs').innerHTML = pairs.length
    ? `<table><thead><tr><th>Cache</th><th>Cache</th><th>Apart</th></tr></thead><tbody>${pairs.map(([a, b, d]) => `<tr><td>${link(a)}</td><td>${link(b)}</td><td class="no">${Math.round(d)} m</td></tr>`).join('')}</tbody></table>`
    : '<p class="ok">✓ Every listed cache is at least ' + min + ' m from the others.</p>';
  function check() {
    const p = G.parseAddress($('sc').value);
    if (!p || !p.full) { $('scout').innerHTML = '<span class="no">Type a full address with its two digits, like Knockoff Hitchhiker 85.</span>'; return; }
    const close = all.map(c => ({c, d: G.dist(p, c)})).sort((a, b) => a.d - b.d);
    const bad = close.filter(k => k.d < min);
    $('scout').innerHTML = (bad.length ? `<span class="no">✗ Too close to ${bad.map(k => `${link(k.c)} (${Math.round(k.d)} m)`).join(', ')}.</span>` : `<span class="ok">✓ Spacing OK.</span>`)
      + (close[0] ? ` Nearest: ${link(close[0].c)}, ${PS.fmtM(close[0].d)}.` : '');
  }
  $('scbtn').addEventListener('click', check); $('sc').addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
})();
