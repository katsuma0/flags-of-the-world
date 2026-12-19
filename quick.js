// Quick fire: fast multiple-choice rounds (survival, 60-second sprint, practice) plus the daily challenge.
(() => {
  const { $, items, byCode, shuffle, esc, flagImg, record } = Geo;

  const TYPES = {
    flag: { label: 'Flag → country', skill: 'f' },
    rflag: { label: 'Country → flag', skill: 'f' },
    capital: { label: 'Country → capital', skill: 'c' },
    rcap: { label: 'Capital → country', skill: 'c' },
    shape: { label: 'Outline → country', skill: 'm' },
    locate: { label: 'Map → country', skill: 'm' },
  };
  const SPRINT = 60;

  let q = null;          // current round
  let timer = 0, nextT = 0;

  // ---------------------------------------------------------------- choosing questions
  // Lookalike groups (from learn.js) make the best distractors for flag questions.
  const groupOf = code => (Geo.LOOKALIKES || []).filter(g => g.codes.includes(code)).flatMap(g => g.codes);

  function distractors(it, type, pool, n, rand) {
    const used = new Set([it.code]);
    const tiers = [
      type === 'flag' || type === 'rflag' ? groupOf(it.code).map(c => byCode.get(c)) : [],
      it.facts.nb.map(c => byCode.get(c)),
      pool.filter(x => x.facts.sub === it.facts.sub),
      pool.filter(x => x.region === it.region),
      pool
    ];
    const inPool = new Set(pool.map(x => x.code));
    const out = [];
    for (const tier of tiers) {
      for (const x of shuffle(tier.filter(x => x && inPool.has(x.code)), rand)) {
        if (out.length >= n) return out;
        if (!x || used.has(x.code)) continue;
        if (type === 'shape' && !Geo.hasShape(x.code)) continue;
        used.add(x.code);
        out.push(x);
      }
    }
    return out;
  }

  // Favour countries you haven't seen or keep missing, and avoid repeating recent ones.
  const WEIGHT = [3, 5, 2, 1];
  function pickCountry(type) {
    const skill = TYPES[type].skill;
    const recent = new Set(q.recent);
    const cands = q.pool.filter(it => !recent.has(it.code) && (type !== 'shape' || Geo.hasShape(it.code)));
    const list = cands.length ? cands : q.pool;
    let total = 0;
    const w = list.map(it => (total += WEIGHT[Geo.level(it.code, skill)]));
    const r = Math.random() * total;
    return list[w.findIndex(x => x > r)] || list[0];
  }

  function nextQuestion() {
    const rand = q.rand || Math.random;
    let it, type;
    if (q.queue) {
      if (!q.queue.length) return end();
      ({ it, type } = q.queue.shift());
    } else {
      type = q.types[Math.floor(Math.random() * q.types.length)];
      it = pickCountry(type);
    }
    if (type === 'shape' && !Geo.hasShape(it.code)) type = 'locate';
    q.recent = [...q.recent, it.code].slice(-Math.min(20, Math.floor(q.pool.length / 2)));
    const n = Math.min(4, q.choicePool.length);
    const opts = shuffle([it, ...distractors(it, type, q.choicePool, n - 1, rand)], rand);
    q.cur = { it, type, opts, answered: false, t0: performance.now() };
    render();
  }

  // ---------------------------------------------------------------- rendering
  function render() {
    const { it, type, opts } = q.cur;
    const p = $('qf-prompt');
    const ask = {
      flag: `${flagImg(it.code, 'flag big')}<p>Which country is this?</p>`,
      rflag: `<p class="ask">Which is the flag of <b>${esc(it.name)}</b>?</p>`,
      capital: `${flagImg(it.code, 'flag mid')}<p class="ask">What is the capital of <b>${esc(it.name)}</b>?</p>`,
      rcap: `<p class="ask"><b>${esc(it.capital)}</b> is the capital of…</p>`,
      shape: `<svg id="qf-shape"></svg><p>Which country has this outline?</p>`,
      locate: `<svg id="qf-loc"></svg><p>Which country is highlighted?</p>`,
    }[type];
    p.innerHTML = ask;
    if (type === 'shape') Geo.silhouette($('qf-shape'), it.code);
    if (type === 'locate') Geo.locator($('qf-loc'), it.code);
    const c = $('qf-choices');
    c.className = type === 'rflag' ? 'flags' : '';
    c.innerHTML = opts.map((o, i) => `<button data-code="${o.code}"><kbd>${i + 1}</kbd>${type === 'rflag' ? flagImg(o.code) :
      `<span>${esc(type === 'capital' ? o.capital : o.name)}</span>`}</button>`).join('');
    $('qf-feedback').innerHTML = '';
    drawHud();
  }

  function drawHud() {
    $('qf-lives').textContent = q.mode === 'survival' ? '❤️'.repeat(q.lives) + '🖤'.repeat(3 - q.lives) : '';
    $('qf-lives').hidden = q.mode !== 'survival';
    $('qf-score').textContent = q.mode === 'daily' || q.mode === 'practice'
      ? `${q.right} / ${q.total}` : `${q.points} pts`;
    const mult = multiplier();
    $('qf-combo').textContent = q.combo >= 3 ? `🔥 ${q.combo}${mult > 1 ? ` · x${mult}` : ''}` : '';
    $('qf-time').hidden = q.mode !== 'sprint';
    $('qf-time').textContent = Geo.fmt(Math.max(0, Math.ceil(q.left)));
    $('qf-time').classList.toggle('low', q.left <= 10);
  }
  const multiplier = () => Math.min(5, 1 + Math.floor(q.combo / 5));

  // ---------------------------------------------------------------- answering
  function answer(code) {
    const cur = q.cur;
    if (!cur || cur.answered) return;
    cur.answered = true;
    const right = code === cur.it.code;
    record(cur.it.code, TYPES[cur.type].skill, right);
    q.results.push(right);
    for (const b of $('qf-choices').children) {
      if (b.dataset.code === cur.it.code) b.classList.add('ok');
      else if (b.dataset.code === code) b.classList.add('bad');
      b.disabled = true;
    }
    const fb = $('qf-feedback');
    if (right) {
      q.right++; q.combo++;
      q.bestCombo = Math.max(q.bestCombo, q.combo);
      const fast = (performance.now() - cur.t0) < 3000 ? 5 : 0;
      const gain = (10 + fast) * multiplier();
      q.points += gain;
      if (q.combo >= 10) Geo.award('streak10');
      if (q.combo >= 25) Geo.award('streak25');
      fb.innerHTML = `<p class="good">✓ Correct${q.mode === 'survival' || q.mode === 'sprint' ? ` +${gain}` : ''}${fast ? ' ⚡' : ''}</p>`;
      if (q.combo > 0 && q.combo % 10 === 0) Geo.toast(`🔥 ${q.combo} in a row!`);
    } else {
      q.combo = 0;
      if (q.mode === 'survival') q.lives--;
      q.missed.push(cur.it.code);
      if (q.queue && q.mode === 'practice') q.queue.push({ it: cur.it, type: cur.type });   // try it again later
      q.firstTry = false;
      fb.innerHTML = `<p class="bad">✗ That was <b>${esc(cur.it.name)}</b> — capital ${esc(cur.it.capital)}</p>` +
        `<div class="mini">${flagImg(cur.it.code)}<svg class="mini-map"></svg></div>`;
      Geo.locator(fb.querySelector('svg'), cur.it.code);
    }
    q.total++;
    drawHud();
    const over = (q.mode === 'survival' && q.lives <= 0);
    // after a mistake, give time to take in the answer (Enter / Next to continue) except in a sprint
    if (right || q.mode === 'sprint') nextT = setTimeout(over ? end : nextQuestion, right ? 650 : 1400);
    else {
      fb.insertAdjacentHTML('beforeend', `<button id="qf-next" class="primary">${over ? 'See results' : 'Next'} <kbd>Enter</kbd></button>`);
      $('qf-next').onclick = over ? end : nextQuestion;
      $('qf-next').focus();
    }
  }

  // ---------------------------------------------------------------- round lifecycle
  function start(opts) {
    stop();
    const pool = opts.pool || items.filter(it => Geo.inRegion(it, opts.region));
    q = { mode: 'survival', types: ['flag'], region: 'World', lives: 3, points: 0, right: 0, total: 0, combo: 0, bestCombo: 0,
      missed: [], results: [], recent: [], left: SPRINT, firstTry: true, ...opts, pool, choicePool: opts.choicePool || pool };
    $('qf-setup').hidden = $('qf-over').hidden = true;
    $('qf-game').hidden = false;
    if (q.mode === 'sprint') {
      let last = performance.now();
      timer = setInterval(() => {
        const now = performance.now();
        q.left -= (now - last) / 1000; last = now;
        drawHud();
        if (q.left <= 0) end();
      }, 200);
    }
    nextQuestion();
  }

  function stop() {
    clearInterval(timer); clearTimeout(nextT);
    if (q) q.cur = null;
  }

  const bestKey = () => `geo:qf:${q.mode}:${[...q.types].sort().join('+')}:${q.region}`;

  function end() {
    if (!q || q.ended) return;
    stop();
    q.ended = true;
    Geo.award('first');
    Geo.flush();
    $('qf-game').hidden = true;
    const o = $('qf-over');
    o.hidden = false;
    const missed = [...new Set(q.missed)];
    const list = missed.length ? `<h3>Review these</h3><ul class="review">${missed.map(c => { const it = byCode.get(c);
      return `<li>${flagImg(c)}<span>${esc(it.name)}<small>${esc(it.capital)}</small></span></li>`; }).join('')}</ul>` : '';
    let head = '';
    if (q.mode === 'daily') { head = dailyResult(); }
    else if (q.mode === 'practice') {
      head = `<h2>${q.firstTry ? 'Perfect run!' : 'Practice complete'}</h2><p>${q.right} right out of ${q.total} answers.</p>`;
      if (q.firstTry && q.total) { Geo.confetti(); if (q.lookalike) Geo.award('eagle'); }
    } else {
      const old = Geo.load(bestKey(), 0), isBest = q.points > old;
      if (isBest) Geo.save(bestKey(), q.points);
      head = `<h2>${q.mode === 'sprint' ? "Time's up!" : 'Out of lives!'}</h2>
        <p class="bigscore">${q.points} pts</p>
        <p>${q.right} right of ${q.total} · best streak ${q.bestCombo}</p>
        <p>${isBest ? (old ? '🎉 New high score!' : 'First score set!') : `High score: ${old} pts`}</p>`;
      if (isBest && old) Geo.confetti();
    }
    o.innerHTML = head + `<div class="row">
      ${q.mode === 'daily' ? '' : '<button id="qf-again" class="primary">Play again</button>'}
      ${missed.length ? `<button id="qf-practice">Practise missed (${missed.length})</button>` : ''}
      <button id="qf-menu">${q.mode === 'daily' ? 'Back' : 'Change settings'}</button></div>` + list;
    const again = $('qf-again');
    if (again) again.onclick = () => start({ mode: q.mode, types: q.types, region: q.region, pool: q.fixedPool ? q.pool : null,
      choicePool: q.fixedPool ? q.choicePool : null, queue: q.fixedPool ? makeQueue(q.pool, q.types) : null, fixedPool: q.fixedPool,
      lookalike: q.lookalike });
    if (missed.length) $('qf-practice').onclick = () => practice(missed, q.types);
    $('qf-menu').onclick = () => (q.mode === 'daily' ? Geo.go('daily') : showSetup());
    const sh = $('qf-share');
    if (sh) sh.onclick = share;
  }

  const makeQueue = (pool, types) => shuffle(pool.map(it => ({ it, type: types[Math.floor(Math.random() * types.length)] })));

  // Go through a set of countries once, repeating any you miss until you get them right.
  function practice(codes, types = ['flag'], extra = {}) {
    Geo.go('quick');
    const pool = codes.map(c => byCode.get(c));
    start({ mode: 'practice', types, pool, queue: makeQueue(pool, types), fixedPool: true, ...extra });
  }
  Geo.practice = practice;

  // ---------------------------------------------------------------- setup screen
  const checked = name => [...document.querySelectorAll(`#qf-setup input[name=${name}]:checked`)].map(x => x.value);
  function readSetup() {
    const types = checked('qf-type');
    return { mode: checked('qf-mode')[0], types: types.length ? types : ['flag'], region: checked('qf-region')[0] };
  }
  function syncSetup() {
    const s = readSetup();
    q = { ...s };
    const best = Geo.load(bestKey(), 0);
    $('qf-best').textContent = best ? `High score here: ${best} pts` : '';
  }
  function showSetup() {
    stop();
    $('qf-game').hidden = $('qf-over').hidden = true;
    $('qf-setup').hidden = false;
    syncSetup();
  }
  $('qf-setup').addEventListener('change', syncSetup);
  $('qf-start').onclick = () => start(readSetup());
  $('qf-quit').onclick = () => { if (q && q.mode === 'daily') { stop(); Geo.go('daily'); } else end(); };
  $('qf-choices').addEventListener('click', e => { const b = e.target.closest('button'); if (b) answer(b.dataset.code); });
  document.addEventListener('keydown', e => {
    if ($('qf-game').hidden || $('view-quick').hidden || e.target.tagName === 'INPUT') return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4 && q.cur && !q.cur.answered) {
      const b = $('qf-choices').children[n - 1];
      if (b) { e.preventDefault(); answer(b.dataset.code); }
    }
  });

  Geo.view('quick', { enter: () => { if ($('qf-game').hidden) showSetup(); }, leave: () => { stop(); } });

  // ---------------------------------------------------------------- daily challenge
  const DAILY_N = 10;
  function dailyQueue(date) {
    const rand = Geo.seeded(Geo.dayNum(date) * 7919);
    const types = Object.keys(TYPES);
    const pool = shuffle([...items], rand).slice(0, DAILY_N);
    return { rand, queue: pool.map((it, i) => ({ it, type: types[(i + Math.floor(rand() * 6)) % types.length] })) };
  }
  function dailyStreak(log) {
    let d = new Date(), n = 0;
    if (!log[Geo.today(d)]) d.setDate(d.getDate() - 1);
    while (log[Geo.today(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function dailyResult() {
    const date = q.date, log = Geo.load('geo:daily', {});
    log[date] = { right: q.right, grid: q.results.map(r => (r ? 1 : 0)).join('') };
    Geo.save('geo:daily', log);
    Geo.award('daily');
    if (q.right === DAILY_N) { Geo.award('dailyperfect'); Geo.confetti(); }
    return dailyCard(date, log);
  }
  function dailyCard(date, log) {
    const r = log[date];
    return `<h2>Daily challenge · ${date}</h2><p class="bigscore">${r.right} / ${DAILY_N}</p>
      <p class="grid-emoji">${[...r.grid].map(x => (x === '1' ? '🟩' : '🟥')).join('')}</p>
      <p>Daily streak: <b>${dailyStreak(log)}</b> 🔥 · A new challenge starts at midnight.</p>
      <button id="qf-share">Copy result</button>`;
  }
  function share() {
    const log = Geo.load('geo:daily', {}), d = Geo.today(), r = log[d];
    if (!r) return;
    const text = `🌍 Flags of the World daily ${d}: ${r.right}/${DAILY_N}\n${[...r.grid].map(x => (x === '1' ? '🟩' : '🟥')).join('')}\n${location.href.split('#')[0]}`;
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
      () => Geo.toast('Result copied — paste it anywhere'), () => prompt('Copy your result:', text));
  }

  function dailyEnter() {
    const d = Geo.today(), log = Geo.load('geo:daily', {});
    const box = $('daily-box');
    if (log[d]) {
      box.innerHTML = dailyCard(d, log) + `<p class="muted">Come back tomorrow for a new set — or keep practising in Quick fire.</p>`;
      $('qf-share').onclick = share;
    } else {
      box.innerHTML = `<h2>Daily challenge</h2>
        <p>Ten mixed questions — flags, capitals, outlines and map spots. Everyone gets the same set today, and you get one try.</p>
        <p>Daily streak: <b>${dailyStreak(log)}</b> 🔥</p>
        <button id="daily-go" class="primary">Start today's challenge</button>`;
      $('daily-go').onclick = () => {
        const { rand, queue } = dailyQueue(d);
        Geo.go('quick');
        document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === 'daily'));
        start({ mode: 'daily', types: Object.keys(TYPES), pool: items, queue, rand, date: d });
      };
    }
  }
  Geo.view('daily', { enter: dailyEnter });

  // keyboard: Enter moves past a mistake
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && $('qf-next') && !$('qf-game').hidden && document.activeElement !== $('qf-next')) $('qf-next').click();
  });
})();
