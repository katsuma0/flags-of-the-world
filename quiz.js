(() => {
  const $ = id => document.getElementById(id);
  const grid = $('grid');

  // --- answer matching -------------------------------------------------
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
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

  const items = COUNTRIES.map(([code, name, alts]) =>
    ({ code, name, answers: [...new Set([name, ...alts].map(norm))] }));
  const owner = new Map();           // normalized answer -> country code
  items.forEach(it => it.answers.forEach(a => owner.set(a, it.code)));

  function check(it, raw, fuzzy) {
    const v = norm(raw);
    if (!v) return false;
    if (it.answers.includes(v)) return true;
    if (!fuzzy || owner.has(v)) return false;   // exact name of a different country
    return it.answers.some(a => a.length >= 4 && within1(v, a));
  }

  // --- game state ------------------------------------------------------
  let correct = 0, running = false, limit = 0, elapsed = 0, lastTick = 0, ticker = null;

  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function drawClock() {
    const clock = $('clock');
    if (limit) {
      const left = Math.max(0, limit - elapsed);
      clock.textContent = fmt(Math.ceil(left));
      clock.classList.toggle('low', left <= 60);
    } else {
      clock.textContent = fmt(elapsed);
      clock.classList.remove('low');
    }
  }

  function tick() {
    const now = performance.now();
    elapsed += (now - lastTick) / 1000;
    lastTick = now;
    drawClock();
    if (limit && elapsed >= limit) finish(false);
  }

  function runClock(on) {
    clearInterval(ticker);
    if (on) { lastTick = performance.now(); ticker = setInterval(tick, 250); }
  }

  function start() {
    limit = Number(document.querySelector('input[name=timer]:checked').value) * 60;
    correct = 0; elapsed = 0; running = true;
    grid.innerHTML = '';
    for (const it of shuffle([...items])) {
      const li = document.createElement('li');
      const img = new Image();
      img.className = 'flag'; img.src = `flags/${it.code}.svg`; img.alt = 'Flag'; img.loading = 'lazy';
      const input = document.createElement('input');
      Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next' });
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('autocorrect', 'off');
      // Safari offers contact AutoFill for anything that looks like an address field ("country", "name"),
      // so label it neutrally and give it a search-style name, which Safari leaves alone.
      input.setAttribute('aria-label', 'Flag answer');
      input.name = 'search-flag-' + grid.children.length;
      input.setAttribute('data-1p-ignore', '');
      input.setAttribute('data-lpignore', 'true');
      let idle;
      input.addEventListener('input', () => {
        clearTimeout(idle);
        const v = norm(input.value);
        if (input.readOnly || !check(it, input.value, true)) return;
        // Lock in right away on an exact answer, or a near miss already as long as the answer.
        // A near miss that is still one letter short waits for a pause, in case more is coming.
        if (it.answers.some(x => x === v || (x.length >= 4 && x.length <= v.length && within1(v, x)))) accept(li, input, it);
        else idle = setTimeout(() => { if (running && check(it, input.value, true)) accept(li, input, it); }, 700);
      });
      input.addEventListener('keydown', e => {
        if (e.key.startsWith('Arrow')) { arrow(e, li, input); return; }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (input.readOnly) focusNext(input);
        else if (check(it, input.value, true)) accept(li, input, it);
        else if (input.value.trim()) { li.classList.remove('shake'); void li.offsetWidth; li.classList.add('shake'); }
        else focusNext(input);
      });
      input.addEventListener('blur', () => {
        if (running && !input.readOnly && check(it, input.value, true)) accept(li, input, it);
      });
      li.append(img, input);
      li._item = it;
      grid.append(li);
    }
    $('start').hidden = $('result').hidden = $('paused').hidden = true;
    grid.hidden = false; $('hud').hidden = false;
    $('pause').hidden = $('giveup').hidden = false;
    $('score').textContent = `0 / ${items.length}`;
    drawClock(); runClock(true);
    window.scrollTo(0, 0);
    grid.querySelector('input').focus();
  }

  function focusNext(from) {
    const open = [...grid.querySelectorAll('input:not([readonly])')];
    if (!open.length) return;
    const all = [...grid.querySelectorAll('input')];
    const at = all.indexOf(from);
    (open.find(i => all.indexOf(i) > at) || open[0]).focus();
  }

  // Arrow keys: up/down jump a row, left/right step sideways (once the caret is at the edge of the text).
  function arrow(e, li, input) {
    const open = [...grid.children].filter(x => x === li || !x.querySelector('input').readOnly);
    const at = open.indexOf(li);
    let to;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const fwd = e.key === 'ArrowRight';
      if (!input.readOnly && (input.selectionStart !== input.selectionEnd || input.selectionStart !== (fwd ? input.value.length : 0))) return;
      to = open[at + (fwd ? 1 : -1)];
    } else {
      const down = e.key === 'ArrowDown';
      const rows = open.filter(x => down ? x.offsetTop > li.offsetTop : x.offsetTop < li.offsetTop);
      if (!rows.length) return;
      const top = (down ? Math.min : Math.max)(...rows.filter(x => x.offsetLeft === li.offsetLeft).map(x => x.offsetTop));
      to = rows.find(x => x.offsetLeft === li.offsetLeft && x.offsetTop === top);
      if (!to) {   // nothing open in this column: take the closest flag in the nearest row
        const near = (down ? Math.min : Math.max)(...rows.map(x => x.offsetTop));
        to = rows.filter(x => x.offsetTop === near)
          .sort((p, q) => Math.abs(p.offsetLeft - li.offsetLeft) - Math.abs(q.offsetLeft - li.offsetLeft))[0];
      }
    }
    if (!to) return;
    e.preventDefault();
    to.querySelector('input').focus();
  }

  function accept(li, input, it) {
    if (input.readOnly) return;
    input.value = it.name;
    input.readOnly = true;
    li.classList.add('ok');
    correct++;
    $('score').textContent = `${correct} / ${items.length}`;
    input.tabIndex = -1;
    if (correct === items.length) finish(true);
  }

  function finish(won) {
    if (!running) return;
    running = false; runClock(false);
    for (const li of grid.children) {
      const input = li.querySelector('input');
      if (!input.readOnly) { input.value = li._item.name; li.classList.add('miss'); }
      input.readOnly = true; input.tabIndex = -1;
    }
    grid.hidden = false; $('paused').hidden = true;
    $('pause').hidden = $('giveup').hidden = true;
    const pct = Math.round(correct / items.length * 100);
    $('result-title').textContent = won ? 'Perfect score!' : `You got ${correct} of ${items.length} (${pct}%)`;
    $('result-text').textContent = won
      ? `All ${items.length} flags in ${fmt(elapsed)}.`
      : `Time used: ${fmt(Math.min(elapsed, limit || elapsed))}. Missed flags are marked in red below.`;
    $('result').hidden = false;
    window.scrollTo(0, 0);
  }

  function setPaused(p) {
    if (!running) return;
    runClock(!p);
    grid.hidden = p; $('paused').hidden = !p;
    $('pause').textContent = p ? 'Resume' : 'Pause';
    if (!p) focusNext(null);
  }

  $('play').onclick = $('again').onclick = start;
  $('restart').onclick = () => { running = false; runClock(false); start(); };
  $('giveup').onclick = () => { if (confirm('Give up and reveal all answers?')) finish(false); };
  $('pause').onclick = () => setPaused($('paused').hidden);
  $('resume').onclick = () => setPaused(false);
})();
