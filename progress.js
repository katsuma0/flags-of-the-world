// Progress page: mastery map, stats, weak spots and badges.
(() => {
  const { $, items, byCode, esc, flagImg, REGIONS } = Geo;
  const LEVELS = ['Not seen', 'Struggling', 'Learning', 'Mastered'];
  const TYPE_FOR = { f: 'flag', c: 'capital', m: 'locate' };
  let skill = 'all', built = false;

  function lvl(code) {
    if (skill !== 'all') return Geo.level(code, skill);
    const l = ['f', 'c', 'm'].map(k => Geo.level(code, k));
    if (l.every(x => x === 0)) return 0;
    if (l.every(x => x === 3)) return 3;
    return l.includes(1) ? 1 : 2;   // struggling with any part, otherwise still learning
  }

  function buildMap() {
    if (built) return;
    built = true;
    const svg = $('pg-map');
    svg.setAttribute('viewBox', `0 0 ${MAP.w} ${MAP.h}`);
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    svg.append(el('path', { class: 'other', d: MAP.other }));
    for (const it of [...items].sort((a, b) => !!MAP.dots[a.code] - !!MAP.dots[b.code])) {
      const g = el('g', { 'data-code': it.code });
      const t = el('title', {});
      g.append(t);
      if (MAP.shapes[it.code]) g.append(el('path', { d: MAP.shapes[it.code] }));
      if (MAP.dots[it.code]) g.append(el('circle', { cx: MAP.dots[it.code][0], cy: MAP.dots[it.code][1], r: 5 }));
      svg.append(g);
    }
    svg.addEventListener('click', e => {
      const g = e.target.closest('g[data-code]');
      if (!g) return;
      const it = byCode.get(g.dataset.code);
      $('pg-detail').innerHTML = Geo.factSheet(it) + `<p class="levels">${['f', 'c', 'm'].map(k =>
        `<span class="lv lv${Geo.level(it.code, k)}">${Geo.SKILLS[k]}: ${LEVELS[Geo.level(it.code, k)]}</span>`).join('')}</p>`;
      Geo.drawMaps($('pg-detail'));
    });
  }

  function render() {
    buildMap();
    const st = Geo.stats;
    const acc = st.n ? Math.round(st.right / st.n * 100) : 0;
    $('pg-stats').innerHTML = [
      ['🔥', Geo.dayStreak(), 'day streak'],
      ['✅', st.n.toLocaleString(), 'answers'],
      ['🎯', acc + '%', 'accuracy'],
      ['📚', (st.cards || 0).toLocaleString(), 'flashcards'],
      ['🏅', Object.keys(st.badges).length + ' / ' + Geo.BADGES.length, 'badges'],
    ].map(([i, v, l]) => `<div class="stat"><span>${i}</span><b>${v}</b><small>${l}</small></div>`).join('');

    document.querySelectorAll('#pg-skill button').forEach(b => b.classList.toggle('on', b.dataset.skill === skill));
    for (const g of $('pg-map').querySelectorAll('g[data-code]')) {
      const c = g.dataset.code, l = lvl(c);
      g.setAttribute('class', 'lv' + l);
      g.firstChild.textContent = `${byCode.get(c).name} — ${LEVELS[l]}`;
    }

    const skills = skill === 'all' ? ['f', 'c', 'm'] : [skill];
    $('pg-regions').innerHTML = REGIONS.map(r => {
      const pool = items.filter(it => it.region === r);
      const n = pool.filter(it => lvl(it.code) === 3).length;
      return `<div class="bar"><span>${r}</span><div><i style="width:${n / pool.length * 100}%"></i></div><b>${n} / ${pool.length}</b></div>`;
    }).join('') + `<p class="muted">${skills.map(k => `${Geo.SKILLS[k]}: <b>${Geo.masteredCount(k)}</b> / 197 mastered`).join(' · ')}</p>`;

    // countries with the most recent misses in the chosen skill(s)
    const weak = [];
    for (const it of items) for (const k of skills) {
      const e = Geo.stats.c[it.code] && Geo.stats.c[it.code][k];
      if (!e || !e.h || Geo.level(it.code, k) === 3) continue;
      const misses = [...e.h].filter(x => x === '0').length;
      if (misses) weak.push({ it, k, misses, last: e.h.endsWith('0') });
    }
    weak.sort((a, b) => b.last - a.last || b.misses - a.misses);
    const top = weak.slice(0, 16);
    $('pg-weak').innerHTML = top.length ? top.map(w => `<li>${flagImg(w.it.code)}<span>${esc(w.it.name)}<small>${Geo.SKILLS[w.k]}${
      w.k === 'c' ? ': ' + esc(w.it.capital) : ''}</small></span></li>`).join('')
      : '<p class="muted">Nothing yet — play some quizzes and the countries you miss will show up here.</p>';
    $('pg-weak-go').hidden = !top.length;
    $('pg-weak-go').onclick = () => {
      const codes = [...new Set(top.map(w => w.it.code))];
      const types = [...new Set(top.map(w => TYPE_FOR[w.k]))];
      Geo.practice(codes, types);
    };

    $('pg-badges').innerHTML = Geo.BADGES.map(([id, icon, name, how]) => {
      const t = st.badges[id];
      return `<div class="badge${t ? ' got' : ''}" title="${esc(how)}"><span>${icon}</span><b>${esc(name)}</b><small>${
        t ? 'Earned ' + new Date(t).toLocaleDateString() : esc(how)}</small></div>`;
    }).join('');
  }

  $('pg-skill').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { skill = b.dataset.skill; render(); } });
  $('pg-reset').onclick = () => {
    if (!confirm('Reset all progress, high scores, badges and daily results? This cannot be undone.')) return;
    Geo.resetStats();
    location.reload();
  };
  Geo.view('progress', { enter: () => { Geo.checkBadges(); render(); } });
})();
