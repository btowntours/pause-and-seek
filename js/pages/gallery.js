(async function () {
  const {$, esc} = PS, P = PS_POINTS;
  let all = (await PS_DATA.getCaches().catch(() => [])).filter(c => c.type === 'Photohunt');
  const qs = new URLSearchParams(location.search);
  let filter = qs.get('f') || 'all';
  let sort = (() => { try { return qs.get('sort') || localStorage.getItem('ps-sort') || 'easy'; } catch { return 'easy'; } })();
  const stars = c => Number(c.difficulty) + Number(c.terrain);
  const SORTS = {
    easy: (a, b) => P.isEasy(b) - P.isEasy(a), // easy starters first, so new players see somewhere to begin
    new: (a, b) => String(b.published || '').localeCompare(String(a.published || '')) || b.id.localeCompare(a.id, undefined, {numeric: true}),
    az: (a, b) => a.name.localeCompare(b.name),
    dt: (a, b) => stars(a) - stars(b) || a.name.localeCompare(b.name),
    td: (a, b) => stars(b) - stars(a) || a.name.localeCompare(b.name)
  };
  if (!SORTS[sort]) sort = 'easy';
  $('gsort').value = sort;
  $('gsort').addEventListener('change', () => { sort = $('gsort').value; try { localStorage.setItem('ps-sort', sort); } catch {} draw(); });
  // a fresh cache list from the Sheet (this page first draws from the copy kept in this browser)
  document.addEventListener('ps-caches', async () => { all = (await PS_DATA.getCaches()).filter(c => c.type === 'Photohunt'); draw(); });
  function draw() {
    all.sort(SORTS[sort]);
    $('bal').textContent = P.balance();
    const vis = all.filter(c => filter === 'all' || (filter === 'easy' ? P.isEasy(c) : (filter === 'found') === P.hasFound(c.id)));
    $('gallery').innerHTML = vis.map(c => {
      const n = P.hintsBought(c.id), found = P.hasFound(c.id), wait = c.status === 'needs-location';
      return `<a class="shot" href="cache.html?id=${encodeURIComponent(c.id)}">
        <span class="shot-img"><img src="${esc(c.photo)}" alt="Photohunt: ${esc(c.name)}" loading="lazy">${found ? '<span class="badge found">★ Found</span>' : wait ? '<span class="badge wait">Coming soon</span>' : P.isEasy(c) ? '<span class="badge easy">Easy</span>' : ''}${c.tags.includes('Maybe a spoiler') ? '<span class="badge maybe">⚠ Maybe a spoiler</span>' : ''}</span>
        <span class="shot-body"><b>${esc(c.name)}</b>
        <span class="meta">D${c.difficulty} / T${c.terrain} · worth ${P.findValue(c)} pts${n ? ` · ${n} hint${n > 1 ? 's' : ''} used` : ''}</span></span></a>`;
    }).join('') || '<p class="meta">Nothing here yet.</p>';
  }
  $('gfil').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; $('gfil').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  $('gfil').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.f === filter));
  document.addEventListener('ps-points', draw);
  draw();
})();
