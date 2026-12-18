(() => {
  const $ = id => document.getElementById(id);
  const radio = name => document.querySelector(`input[name=${name}]:checked`).value;
  const grid = $('grid');

  // ---------------------------------------------------------------- answers
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/\bsaint\b/g, 'st')
    .replace(/[^a-z0-9]/g, '').replace(/^the(?=.{4})/, '');

  // true when a and b differ by at most one insert/delete/substitute/swap
  function within1(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0;
    while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) {
      if (a.slice(i + 1) === b.slice(i + 1)) return true;
      return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
    }
    return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

  const prep = list => [...new Set(list.map(norm))];
  const items = COUNTRIES.map(([code, name, alts, capital, capAlts, region]) => ({
    code, name, capital, region, answers: prep([name, ...alts]), capAnswers: prep([capital, ...capAlts])
  }));
  const names = new Set(items.flatMap(it => it.answers));

  // 0 = wrong, 1 = near miss that is still a letter short, 2 = right (exact, or a near miss typed in full).
  // With guard on, the exact name of a different country never counts as a near miss.
  function judge(answers, raw, guard) {
    const v = norm(raw);
    if (!v) return 0;
    if (answers.includes(v)) return 2;
    if (guard && names.has(v)) return 0;
    let best = 0;
    for (const a of answers) if (a.length >= 4 && within1(v, a)) best = Math.max(best, a.length <= v.length ? 2 : 1);
    return best;
  }

  // Lock in as soon as the answer is right; a near miss one letter short waits for a pause in typing.
  function wire(input, getAnswers, guard, ok) {
    let idle;
    input.addEventListener('input', () => {
      clearTimeout(idle);
      const a = !input.readOnly && getAnswers();
      if (!a) return;
      const j = judge(a, input.value, guard);
      if (j === 2) ok();
      else if (j === 1) idle = setTimeout(() => {
        if (game.running && !input.readOnly && getAnswers() === a && judge(a, input.value, guard)) ok();
      }, 700);
    });
  }

  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------------------------------------------------------------- game shell
  const game = { running: false, cfg: null, subset: null, mode: null, score: 0, total: 0, elapsed: 0, limit: 0, missed: [] };
  let lastTick = 0, ticker = null;
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function drawClock() {
    const clock = $('clock');
    const left = Math.max(0, game.limit - game.elapsed);
    clock.textContent = game.limit ? fmt(Math.ceil(left)) : fmt(game.elapsed);
    clock.classList.toggle('low', !!game.limit && left <= 60);
  }
  function tick() {
    const now = performance.now();
    game.elapsed += (now - lastTick) / 1000;
    lastTick = now;
    drawClock();
    if (game.limit && game.elapsed >= game.limit) finish(false);
  }
  function runClock(on) {
    clearInterval(ticker);
    if (on) { lastTick = performance.now(); ticker = setInterval(tick, 250); }
  }

  function addScore() {
    $('score').textContent = `${++game.score} / ${game.total}`;
    if (game.score === game.total) finish(true);
  }

  const readCfg = () => ({ quiz: radio('quiz'), style: radio('style'), capitals: $('capitals').checked,
    region: radio('region'), minutes: Number(radio('timer')) });
  const isExplore = c => c.quiz === 'map' && c.style === 'explore';
  const bestKey = c => 'best:' + [c.quiz, c.quiz === 'map' ? c.style : (c.capitals ? 'capitals' : 'flags'), c.region].join(':');
  function getBest(c) { try { return JSON.parse(localStorage.getItem(bestKey(c))); } catch (e) { return null; } }

  function showStage(on) {
    grid.hidden = !on || game.cfg.quiz !== 'flags';
    $('mapwrap').hidden = !on || game.cfg.quiz !== 'map';
  }

  function begin(cfg, subset) {
    if (game.mode) game.mode.stop();
    runClock(false);
    const explore = isExplore(cfg);
    const pool = items.filter(it => cfg.region === 'World' || it.region === cfg.region);
    const list = subset ? pool.filter(it => subset.includes(it.code)) : pool;
    Object.assign(game, { cfg, subset: subset || null, mode: cfg.quiz === 'map' ? mapMode : flagsMode,
      score: 0, elapsed: 0, limit: explore ? 0 : cfg.minutes * 60, running: !explore, missed: [] });
    $('start').hidden = $('result').hidden = $('paused').hidden = true;
    document.body.classList.toggle('mapmode', cfg.quiz === 'map');
    $('hud').hidden = false;
    for (const id of ['score', 'clock', 'pause', 'giveup', 'restart']) $(id).hidden = explore;
    $('pause').textContent = 'Pause';
    showStage(true);
    window.scrollTo(0, 0);
    game.total = game.mode.start(shuffle([...list]), pool, cfg);
    $('score').textContent = `0 / ${game.total}`;
    drawClock();
    runClock(game.running);
  }

  function finish(won) {
    if (!game.running) return;
    game.running = false; runClock(false);
    showStage(true);
    game.missed = game.mode.reveal();
    $('paused').hidden = true;
    $('pause').hidden = $('giveup').hidden = true;
    const pct = Math.round(game.score / game.total * 100);
    const used = fmt(Math.min(game.elapsed, game.limit || game.elapsed));
    $('result-title').textContent = won ? 'Perfect score!' : `You got ${game.score} of ${game.total} (${pct}%)`;
    let text = won ? `Everything right in ${used}.` : `Time used: ${used}. Missed ones are marked in red below.`;
    if (!game.subset) {
      const old = getBest(game.cfg);
      if (!old || game.score > old.score || (game.score === old.score && game.elapsed < old.time)) {
        try { localStorage.setItem(bestKey(game.cfg), JSON.stringify({ score: game.score, total: game.total, time: game.elapsed })); } catch (e) {}
        text += old ? ' New personal best!' : '';
      } else text += ` Personal best: ${old.score} / ${old.total} in ${fmt(old.time)}.`;
    }
    $('result-text').textContent = text;
    $('retry').hidden = !game.missed.length;
    $('retry').textContent = `Practice missed (${game.missed.length})`;
    $('result').hidden = false;
    window.scrollTo(0, 0);
  }

  function setPaused(p) {
    if (!game.running) return;
    runClock(!p);
    showStage(!p); $('paused').hidden = !p;
    $('pause').textContent = p ? 'Resume' : 'Pause';
    if (!p) game.mode.resume();
  }

  function toMenu() {
    if (game.mode) game.mode.stop();
    game.running = false; runClock(false);
    game.mode = null;
    grid.hidden = $('mapwrap').hidden = $('hud').hidden = $('result').hidden = $('paused').hidden = true;
    document.body.classList.remove('mapmode');
    $('start').hidden = false;
    syncOptions();
  }

  function syncOptions() {
    const c = readCfg();
    $('opt-flags').hidden = c.quiz !== 'flags';
    $('opt-map').hidden = c.quiz !== 'map';
    $('opt-timer').hidden = isExplore(c);
    $('play').textContent = isExplore(c) ? 'Open map' : 'Play';
    const b = !isExplore(c) && getBest(c);
    $('best').textContent = b ? `Your best here: ${b.score} / ${b.total} in ${fmt(b.time)}` : '';
  }

  // ---------------------------------------------------------------- flags quiz
  function focusNext(from) {
    const open = [...grid.querySelectorAll('input:not([readonly])')];
    if (!open.length) return;
    const all = [...grid.querySelectorAll('input')];
    const at = all.indexOf(from);
    (open.find(i => all.indexOf(i) > at) || open[0]).focus();
  }

  // Arrow keys: up/down move vertically, left/right step to the neighbouring flag (once the caret is at the edge).
  function arrow(e, input) {
    const open = [...grid.querySelectorAll('input')].filter(x => x === input || !x.readOnly);
    let to;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const fwd = e.key === 'ArrowRight';
      if (!input.readOnly && (input.selectionStart !== input.selectionEnd ||
        input.selectionStart !== (fwd ? input.value.length : 0))) return;
      const same = open.filter(x => x.dataset.kind === input.dataset.kind);
      to = same[same.indexOf(input) + (fwd ? 1 : -1)];
    } else {
      const down = e.key === 'ArrowDown', r = input.getBoundingClientRect();
      const cands = open.filter(x => x !== input).map(x => [x, x.getBoundingClientRect()])
        .filter(([, b]) => down ? b.top > r.top + 1 : b.top < r.top - 1);
      const col = cands.filter(([, b]) => Math.abs(b.left - r.left) < 2);
      const pick = (col.length ? col : cands).sort(([, p], [, q]) =>
        Math.abs(p.top - r.top) - Math.abs(q.top - r.top) || Math.abs(p.left - r.left) - Math.abs(q.left - r.left))[0];
      to = pick && pick[0];
    }
    if (!to) return;
    e.preventDefault();
    to.focus();
  }

  function answerBox(li, it, kind, n) {
    const answers = kind === 'cap' ? it.capAnswers : it.answers;
    const input = document.createElement('input');
    Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next' });
    // Safari offers contact AutoFill for anything that looks like an address field ("country", "name"),
    // so label it neutrally and give it a search-style name, which Safari leaves alone.
    input.name = `search-${kind}-${n}`;
    input.setAttribute('aria-label', kind === 'cap' ? 'Capital answer' : 'Flag answer');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('data-1p-ignore', '');
    input.setAttribute('data-lpignore', 'true');
    input.dataset.kind = kind;
    input._answer = kind === 'cap' ? it.capital : it.name;
    if (kind === 'cap') { input.className = 'cap'; input.placeholder = 'capital'; }
    const ok = () => {
      if (input.readOnly) return;
      input.value = input._answer;
      input.readOnly = true; input.tabIndex = -1;
      input.classList.add('ok');
      if (!li.querySelector('input:not([readonly])')) li.classList.add('ok');
      addScore();
    };
    wire(input, () => answers, kind !== 'cap', ok);
    input.addEventListener('keydown', e => {
      if (e.key.startsWith('Arrow')) return arrow(e, input);
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (input.readOnly) focusNext(input);
      else if (judge(answers, input.value, kind !== 'cap')) ok();
      else if (input.value.trim()) shake(li);
      else focusNext(input);
    });
    input.addEventListener('blur', () => {
      if (game.running && !input.readOnly && judge(answers, input.value, kind !== 'cap')) ok();
    });
    li.append(input);
  }

  const flagsMode = {
    start(list, pool, cfg) {
      grid.innerHTML = '';
      list.forEach((it, n) => {
        const li = document.createElement('li');
        const img = new Image();
        img.className = 'flag'; img.src = `flags/${it.code}.svg`; img.alt = 'Flag'; img.loading = 'lazy';
        li.append(img);
        li._item = it;
        answerBox(li, it, 'name', n);
        if (cfg.capitals) answerBox(li, it, 'cap', n);
        grid.append(li);
      });
      grid.querySelector('input').focus();
      return list.length * (cfg.capitals ? 2 : 1);
    },
    reveal() {
      const missed = [];
      for (const li of grid.children) {
        const inputs = [...li.querySelectorAll('input')];
        for (const input of inputs) {
          if (!input.readOnly) { input.value = input._answer; input.classList.add('miss'); }
          input.readOnly = true; input.tabIndex = -1;
        }
        if (li.querySelector('input.miss')) { li.classList.add('miss'); missed.push(li._item.code); }
        if (inputs.length === 1) {   // show the capital too, for revision
          const note = document.createElement('div');
          note.className = 'capnote'; note.textContent = li._item.capital;
          li.append(note);
        }
      }
      return missed;
    },
    resume() { focusNext(null); },
    stop() { grid.innerHTML = ''; }
  };

  // ---------------------------------------------------------------- map
  const NS = 'http://www.w3.org/2000/svg';
  const svg = $('map'), box = $('mapbox'), tip = $('tip'), mapInput = $('map-input');
  const groups = new Map(), byCode = new Map(items.map(it => [it.code, it]));
  let circles = [], view = null, home = null, anim = 0;
  let style = 'name', order = [], pos = -1, cur = null, tries = 0, done = new Set(), waitT = 0;

  function buildMap() {
    if (groups.size) return;
    const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    svg.append(el('path', { class: 'other', d: MAP.other }));
    // countries with a marker dot go last so the dot is never hidden under a neighbour
    for (const it of [...items].sort((a, b) => !!MAP.dots[a.code] - !!MAP.dots[b.code])) {
      const g = el('g', { class: 'c', 'data-code': it.code });
      if (MAP.shapes[it.code]) g.append(el('path', { d: MAP.shapes[it.code] }));
      if (MAP.dots[it.code]) g.append(el('circle', { cx: MAP.dots[it.code][0], cy: MAP.dots[it.code][1] }));
      svg.append(g);
      groups.set(it.code, g);
    }
    circles = [...svg.querySelectorAll('circle')];
    wireMap();
  }

  // Smallest view with the box's aspect ratio that contains [x, y, w, h].
  function fitBox([x, y, w, h], pad = 1) {
    const r = box.getBoundingClientRect(), a = r.height / r.width;
    let W = w * pad, H = h * pad;
    if (H / W > a) W = H / a; else H = W * a;
    return { x: x + w / 2 - W / 2, y: y + h / 2 - H / 2, w: W, h: H };
  }
  function setView(v) {
    view = v;
    svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    const r = 5 * v.w / box.getBoundingClientRect().width;   // marker dots stay ~5px on screen
    for (const c of circles) c.setAttribute('r', r);
  }
  function animateTo(to, ms = 400) {
    cancelAnimationFrame(anim);
    const from = view, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), k = 1 - Math.pow(1 - t, 3);
      setView({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w: from.w + (to.w - from.w) * k, h: from.h + (to.h - from.h) * k });
      if (t < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  function zoomBy(f, cx, cy) {
    cancelAnimationFrame(anim);
    const max = fitBox([0, 0, MAP.w, MAP.h]).w * 1.05;
    const w = Math.min(max, Math.max(20, view.w * f)), k = w / view.w;
    if (cx == null) { cx = view.x + view.w / 2; cy = view.y + view.h / 2; }
    setView({ x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k, w, h: view.h * k });
  }
  // Zoom to a country with plenty of surrounding context.
  function zoomTo(it) {
    const [x, y, w, h] = MAP.focus[it.code];
    const W = Math.max(w * 2.4, 240), H = Math.max(h * 2.4, 140);
    animateTo(fitBox([x + w / 2 - W / 2, y + h / 2 - H / 2, W, H]));
  }

  function showTip(g, e) {
    const it = g && byCode.get(g.dataset.code);
    const can = it && (!game.running || g.classList.contains('ok') || g.classList.contains('late') || g.classList.contains('miss'));
    tip.hidden = !can;
    if (!can) return;
    if (tip._code !== it.code) {
      tip._code = it.code;
      tip.innerHTML = `<img src="flags/${it.code}.svg" alt=""><span>${it.name}<small>${it.capital}</small></span>`;
    }
    const r = box.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    tip.style.left = Math.min(x + 14, r.width - tip.offsetWidth - 6) + 'px';
    tip.style.top = Math.max(6, y - tip.offsetHeight - 10) + 'px';
  }

  function wireMap() {
    const ptrs = new Map();
    let moved = false, downG = null;
    const dist = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    svg.addEventListener('pointerdown', e => {
      if (!ptrs.size) { moved = false; downG = e.target.closest('.c'); } else moved = true;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
      svg.setPointerCapture(e.pointerId);
      cancelAnimationFrame(anim);
    });
    svg.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId);
      if (!p) { showTip(e.target.closest('.c'), e); return; }
      const r = svg.getBoundingClientRect();
      if (ptrs.size === 1) {
        if (!moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 5) return;
        moved = true; tip.hidden = true; svg.classList.add('drag');
        setView({ ...view, x: view.x - (e.clientX - p.x) * view.w / r.width, y: view.y - (e.clientY - p.y) * view.h / r.height });
        p.x = e.clientX; p.y = e.clientY;
      } else if (ptrs.size === 2) {
        const before = dist();
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...ptrs.values()];
        const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
        zoomBy(before / Math.max(1, dist()), view.x + mx / r.width * view.w, view.y + my / r.height * view.h);
      }
    });
    const up = e => {
      if (!ptrs.delete(e.pointerId)) return;
      svg.classList.remove('drag');
      if (!moved && !ptrs.size && e.type === 'pointerup') pick(downG, e);
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      zoomBy(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)),
        view.x + (e.clientX - r.left) / r.width * view.w, view.y + (e.clientY - r.top) / r.height * view.h);
    }, { passive: false });
    $('zin').onclick = () => zoomBy(0.6);
    $('zout').onclick = () => zoomBy(1 / 0.6);
    $('zfit').onclick = () => animateTo(home);
    window.addEventListener('resize', () => {
      if (!view || !box.getBoundingClientRect().width) return;
      home = fitBox(homeBox(), 1.04);
      setView(fitBox([view.x, view.y, view.w, view.h]));
    });
  }
  const homeBox = () => MAP.views[game.cfg.region] || [0, 0, MAP.w, MAP.h];

  function setTarget(it, zoom) {
    if (cur) groups.get(cur.code).classList.remove('target');
    cur = it; tries = 0;
    pos = order.indexOf(it);
    if (style === 'name') {
      groups.get(it.code).classList.add('target');
      mapInput.value = '';
      mapInput.focus({ preventScroll: true });
      if (zoom) zoomTo(it);
    } else {
      $('prompt-text').innerHTML = `Click on <b>${it.name}</b>`;
      $('prompt-flag').src = `flags/${it.code}.svg`;
    }
  }
  // Move on to the next unanswered country after the current one (wrapping round).
  function advance() {
    if (!game.running) return;
    for (let k = 1; k <= order.length; k++) {
      const it = order[(pos + k) % order.length];
      if (!done.has(it.code)) return setTarget(it, true);
    }
    finish(false);   // nothing left to ask (some were missed along the way)
  }
  function settle(it, cls) {
    const g = groups.get(it.code);
    g.classList.remove('target');
    g.classList.add(cls);
    done.add(it.code);
    if (cls !== 'miss') addScore();
  }

  function pick(g, e) {
    if (!game.running) { showTip(g, e); return; }
    if (!g || !cur) return;
    const code = g.dataset.code;
    if (style === 'name') {
      if (!done.has(code) && order.some(it => it.code === code)) setTarget(byCode.get(code), false);
      else showTip(g, e);
      return;
    }
    if (code === cur.code) { settle(cur, tries ? 'late' : 'ok'); advance(); return; }
    g.classList.add('wrong');
    setTimeout(() => g.classList.remove('wrong'), 500);
    if (++tries < 3) return;
    // three wrong clicks: show where it was, then move on
    const it = cur, tg = groups.get(it.code);
    cur = null;
    settle(it, 'miss');
    tg.classList.add('pulse');
    zoomTo(it);
    $('prompt-text').innerHTML = `<b>${it.name}</b> is here`;
    waitT = setTimeout(() => { tg.classList.remove('pulse'); advance(); }, 1600);
  }

  const mapMode = {
    start(list, pool, cfg) {
      buildMap();
      style = cfg.style; order = list; pos = -1; cur = null; done = new Set();
      const inPool = new Set(pool.map(it => it.code));
      for (const [code, g] of groups) g.setAttribute('class', inPool.has(code) ? 'c' : 'c off');
      svg.classList.add('pick');
      home = fitBox(homeBox(), 1.04);
      cancelAnimationFrame(anim);
      setView(home);
      tip.hidden = true;
      const explore = style === 'explore';
      mapInput.hidden = style !== 'name';
      $('prompt-flag').hidden = style !== 'find';
      $('skip').hidden = explore;
      $('prompt-text').textContent = explore ? 'Hover over or tap a country to see its name, capital and flag.'
        : style === 'name' ? 'Which country is highlighted?' : '';
      if (explore) return 0;
      advance();
      return list.length;
    },
    reveal() {
      clearTimeout(waitT);
      const missed = [];
      for (const it of order) {
        const g = groups.get(it.code);
        g.classList.remove('target', 'pulse');
        if (!done.has(it.code)) g.classList.add('miss');
        if (g.classList.contains('miss') || g.classList.contains('late')) missed.push(it.code);
      }
      cur = null;
      mapInput.hidden = $('skip').hidden = $('prompt-flag').hidden = true;
      $('prompt-text').textContent = 'Hover over or tap any country to review it.';
      animateTo(home);
      return missed;
    },
    resume() { if (style === 'name') mapInput.focus({ preventScroll: true }); },
    stop() { clearTimeout(waitT); cancelAnimationFrame(anim); tip.hidden = true; cur = null; }
  };

  const nameOk = () => { const it = cur; settle(it, 'ok'); advance(); };
  wire(mapInput, () => (game.running && style === 'name' && cur ? cur.answers : null), true, nameOk);
  mapInput.addEventListener('keydown', e => {
    if (!cur || (e.key !== 'Enter' && e.key !== 'Tab')) return;
    e.preventDefault();
    if (e.key === 'Enter' && judge(cur.answers, mapInput.value, true)) nameOk();
    else if (e.key === 'Enter' && mapInput.value.trim()) shake(mapInput);
    else advance();   // empty Enter or Tab skips
  });
  $('skip').onclick = () => { if (cur) advance(); };

  // ---------------------------------------------------------------- wiring
  $('play').onclick = () => begin(readCfg());
  $('again').onclick = $('restart').onclick = () => begin(game.cfg);
  $('retry').onclick = () => begin(game.cfg, game.missed);
  $('menu').onclick = toMenu;
  $('giveup').onclick = () => { if (confirm('Give up and reveal all answers?')) finish(false); };
  $('pause').onclick = () => setPaused($('paused').hidden);
  $('resume').onclick = () => setPaused(false);
  $('start').addEventListener('change', syncOptions);
  syncOptions();
})();
