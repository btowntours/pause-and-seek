// The leaderboards. The Sheet works out every place (apps-script/Code.gs, leaderboard()); this page only shows them.
(async function () {
  const {$, esc} = PS, KEY = 'ps-board';
  const fmt = n => Number(n).toLocaleString();
  const BOARDS = {
    week: ['This week', 'Starts from zero every Monday.', 'Last week'],
    month: ['This month', 'Starts from zero on the 1st.', 'Last month'],
    year: ['This year', 'Starts from zero on January 1.', 'Last year'],
    all: ['All time', 'Every point since the start.'],
    hot: ['Hot 10', 'Your ten best photo finds of the last 30 days. Easy finds never drag you down.'],
    fresh: ['New players', 'Only players in their first 30 days.']
  };
  let game = 'any', pick = '', d = null;
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (['any', 'hunt', 'collect', 'scav'].includes(s.game)) game = s.game; if (BOARDS[s.pick]) pick = s.pick; } catch (e) {}
  if (BOARDS[location.hash.slice(1)]) pick = location.hash.slice(1);

  // Your best place: the lowest rank, and the busier board if two are equal.
  function best() {
    let b = null;
    for (const k in BOARDS) { const x = d.boards[game][k], y = x.you; if (y && (!b || y.rank < b.rank || (y.rank === b.rank && x.players > b.players))) b = {k, rank: y.rank, players: x.players}; }
    return b;
  }
  const line = (r, me) => `<tr class="${r.rank <= 3 ? 'p' + r.rank : ''}${me ? ' me' : ''}"><td>${r.rank}</td><td><span class="who">${esc(r.player)}</span>${me ? ' <span class="pill">You</span>' : ''}<div class="meta">${r.finds} photo find${r.finds === 1 ? '' : 's'}</div></td><td>${fmt(r.points)} pts</td></tr>`;

  function draw() {
    const all = d.boards[game], b = all[pick], name = BOARDS[pick][0];
    document.querySelectorAll('#game button').forEach(x => x.setAttribute('aria-pressed', x.dataset.g === game));
    $('boards').innerHTML = Object.keys(BOARDS).map(k => {
      const x = all[k], y = x.you;
      return `<button type="button" data-k="${k}" aria-pressed="${k === pick}"><b>${BOARDS[k][0]}</b>${y ? `<span class="place">#${fmt(y.rank)}</span><small>of ${fmt(x.players)}</small>`
        : `<span class="place none">${x.top.length ? `${fmt(x.top[0].points)} pts leads` : 'Wide open'}</span>`}</button>`;
    }).join('');
    const top = best();
    $('best').innerHTML = d.sitsOut ? '<p class="rated">Reviewers sit the boards out, because they know the spots. Playing under another name counts.</p>' : top ? `<p class="rated">Your best spot right now: <b>#${fmt(top.rank)} on ${BOARDS[top.k][0]}</b>.</p>` : '<p class="rated">You\'re not on a board yet. One find puts you on several. <a href="index.html?f=easy">Start with an easy one</a></p>';
    $('btitle').textContent = name;
    $('babout').textContent = BOARDS[pick][1];
    const y = b.you, isMe = r => y && r.player === y.player, below = y && !b.top.some(isMe);
    $('rows').innerHTML = b.top.length ? `<table class="lb"><tbody>${b.top.map(r => line(r, isMe(r))).join('')}${below ? `<tr class="gap"><td colspan="3">⋯</td></tr>${line(y, true)}` : ''}</tbody></table>
      ${y && y.behind ? `<p class="note">You're ${fmt(y.behind)} point${y.behind === 1 ? '' : 's'} behind the next player up.</p>` : ''}`
      : `<div class="empty"><b>#1 is up for grabs</b><p>Nobody's on this board yet. One find puts your name at the top.</p><a class="btn" href="${{collect: 'completionist.html', scav: 'scavenger.html'}[game] || 'index.html?f=easy'}">${{collect: 'Pick a car to find', scav: 'See the list'}[game] || 'Start with an easy one'}</a></div>`;
    const last = (d.last[game] || {})[pick];
    $('lastbox').hidden = !(last && last.length);
    if (last) {
      $('ltitle').textContent = BOARDS[pick][2] + '\'s top 3';
      $('lrows').innerHTML = last.length ? `<table class="lb"><tbody>${last.map(r => line(r, isMe(r))).join('')}</tbody></table>` : '';
    }
  }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({game, pick})); } catch (e) {} };
  $('boards').addEventListener('click', e => { const b = e.target.closest('button'); if (b && d) { pick = b.dataset.k; keep(); draw(); $('boards').querySelector(`[data-k=${pick}]`).focus(); } });
  $('game').addEventListener('click', e => { const b = e.target.closest('button'); if (b && d) { game = b.dataset.g; keep(); draw(); } });

  d = await PS_DATA.getBoards();
  if (!d) { $('rows').innerHTML = '<p class="meta">The leaderboards can\'t be loaded right now. Try again in a moment.</p>'; return; }
  if (!pick) pick = (best() || {k: 'week'}).k; // first visit: open on the board you're doing best on
  draw();
})();
