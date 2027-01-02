(function () {
  const {$, esc} = PS, P = PS_POINTS, R = P.RULES;
  document.querySelectorAll('.r-start').forEach(e => e.textContent = R.start);
  const row = (a, b, later) => `<tr><td>${a}${later ? '<div class="meta">Coming soon</div>' : ''}</td><td style="white-space:nowrap;font-weight:700">${b}</td></tr>`;
  $('rules').innerHTML =
    row('Starting balance', R.start + ' pts') +
    R.hints.map((h, i) => row(`Photohunt hint ${i + 1}: ${esc(h.label)}`, '−' + h.cost)).join('') +
    row(`Find a cache: ${R.findBase} + ${R.findPerStar} per difficulty and terrain star (D1.5/T1.5 = ${R.findBase + R.findPerStar * 3})`, '+' + (R.findBase + R.findPerStar * 2) + ' to +' + (R.findBase + R.findPerStar * 10)) +
    R.coords.map(s => row(`Completionist coordinate: ${esc(s.label.toLowerCase())}`, '−' + s.cost)).join('') +
    row('Completionist: see other players\' photos of one find', '−' + R.photos) +
    row('Completionist find with a photo pays the same as a cache. On your word alone:', '+' + R.wordFind) +
    Object.entries(R.scav.levels).map(([k, v]) => row(`Scavenger Hunt, ${esc(k)}: double for the first ${R.scav.first} finders`, `+${v} or +${v * 2}`)).join('') +
    row('Scavenger Hunt: find everything on the list before it ends', '+' + R.scav.all) +
    row('First to find a cache', '+' + R.firstToFind) +
    row('Hide a cache (paid when it\'s published)', '+' + R.hidePublished) +
    row('Each favorite point your cache gets', '+' + R.favorite, true) +
    row('Spot the week\'s hidden word somewhere on the site and type it into a log (once a week)', '+' + R.hiddenWord);
  function draw() {
    $('bal').textContent = P.balance();
    const L = P.ledger().slice().reverse();
    $('hist').innerHTML = L.length ? `<table><tbody>${L.map(e => `<tr><td>${esc(e.note)}<div class="meta">${new Date(e.t).toLocaleString()}</div></td><td class="${e.pts < 0 ? 'no' : 'ok'}" style="font-weight:700;white-space:nowrap">${e.pts > 0 ? '+' : ''}${e.pts}</td></tr>`).join('')}</tbody></table>`
      : '<p class="meta">Nothing yet. Pick a <a href="index.html">Photohunt</a> and start looking.</p>';
  }
  document.addEventListener('ps-points', draw);
  draw();
})();
