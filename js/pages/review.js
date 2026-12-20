(async function () {
  // No fixed distance between caches. Reviewers just check that a new hide isn't the same spot as an old one,
  // so this page shows how close the nearest caches are, for information only.
  const G = PS_GEO, {$, esc} = PS;
  const all = (await PS_DATA.getCaches().catch(() => [])).filter(c => c.type !== 'Mystery' && c.status !== 'needs-location');
  const link = c => `<a href="cache.html?id=${encodeURIComponent(c.id)}">${esc(c.name)}</a>`;
  const pairs = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) pairs.push([all[i], all[j], G.dist(all[i], all[j])]);
  pairs.sort((a, b) => a[2] - b[2]);
  $('pairs').innerHTML = pairs.length
    ? `<table><thead><tr><th>Cache</th><th>Cache</th><th>Apart</th></tr></thead><tbody>${pairs.slice(0, 5).map(([a, b, d]) => `<tr><td>${link(a)}</td><td>${link(b)}</td><td>${PS.fmtM(d)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="meta">No caches listed yet.</p>';
  function check() {
    const p = G.parseAddress($('sc').value);
    if (!p || !p.full) { $('scout').innerHTML = '<span class="no">Type a full address with its two digits, like Knockoff Hitchhiker 85.</span>'; return; }
    const close = all.map(c => ({c, d: G.dist(p, c)})).sort((a, b) => a.d - b.d).slice(0, 3);
    $('scout').innerHTML = close.length ? 'Nearest: ' + close.map(k => `${link(k.c)}, ${PS.fmtM(k.d)}`).join(' · ') + '. Make sure it isn\'t the same spot.' : 'No other caches yet.';
  }
  $('scbtn').addEventListener('click', check); $('sc').addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
})();
