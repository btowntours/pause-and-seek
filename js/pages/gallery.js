(async function () {
  const {$, esc} = PS, P = PS_POINTS;
  const all = (await PS_DATA.getCaches().catch(() => [])).filter(c => c.type === 'Photohunt');
  let filter = 'all';
  function draw() {
    $('bal').textContent = P.balance();
    const vis = all.filter(c => filter === 'all' || (filter === 'found') === P.hasFound(c.id));
    $('gallery').innerHTML = vis.map(c => {
      const n = P.hintsBought(c.id), found = P.hasFound(c.id), wait = c.status === 'needs-location';
      return `<a class="shot" href="cache.html?id=${encodeURIComponent(c.id)}">
        <span class="shot-img"><img src="${esc(c.photo)}" alt="Photohunt: ${esc(c.name)}" loading="lazy">${found ? '<span class="badge found">★ Found</span>' : wait ? '<span class="badge wait">Coming soon</span>' : ''}</span>
        <span class="shot-body"><b>${esc(c.name)}</b>
        <span class="meta">D${c.difficulty} / T${c.terrain} · worth ${P.findValue(c)} pts${n ? ` · ${n} hint${n > 1 ? 's' : ''} used` : ''}</span></span></a>`;
    }).join('') || '<p class="meta">Nothing here yet.</p>';
  }
  $('gfil').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; $('gfil').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  document.addEventListener('ps-points', draw);
  draw();
})();
