// Shared helpers used by every mode: country data, answer matching, progress tracking, badges and UI bits.
const Geo = (() => {
  const $ = id => document.getElementById(id);

  // ---------------------------------------------------------------- data
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/\bsaint\b/g, 'st')
    .replace(/[^a-z0-9]/g, '').replace(/^the(?=.{4})/, '');
  const prep = list => [...new Set(list.map(norm))];
  const items = COUNTRIES.map(([code, name, alts, capital, capAlts, region]) => ({
    code, name, capital, region, answers: prep([name, ...alts]), capAnswers: prep([capital, ...capAlts]),
    facts: FACTS[code]
  }));
  const byCode = new Map(items.map(it => [it.code, it]));
  const names = new Set(items.flatMap(it => it.answers));
  const REGIONS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
  const inRegion = (it, region) => !region || region === 'World' || it.region === region;

  // ---------------------------------------------------------------- answers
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

  // ---------------------------------------------------------------- small utils
  function shuffle(a, rand = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // deterministic random numbers from a seed (used for the daily challenge)
  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const shake = el => { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const flagImg = (code, cls = 'flag') => `<img class="${cls}" src="flags/${code}.svg" alt="">`;
  const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayNum = s => Math.round(new Date(s + 'T12:00:00').getTime() / 864e5);

  // ---------------------------------------------------------------- storage
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // Progress per country and skill: f = flag, c = capital, m = map.
  // h: recent results ('1' right, '0' wrong, newest last), b: spaced-repetition box, d: day number when due.
  const SKILLS = { f: 'Flags', c: 'Capitals', m: 'Map' };
  const INTERVALS = [0, 1, 3, 7, 14, 30];   // days until the next review, per box
  let stats = load('geo:stats', null) || { c: {}, days: [], n: 0, right: 0, cards: 0, badges: {}, bestStreak: 0 };

  const entry = (code, skill) => ((stats.c[code] = stats.c[code] || {})[skill] = stats.c[code][skill] || { h: '', b: 0, d: 0 });
  const peek = (code, skill) => (stats.c[code] && stats.c[code][skill]) || null;

  // 0 unseen, 1 struggling, 2 learning, 3 mastered (last three answers right)
  function level(code, skill) {
    const e = peek(code, skill);
    if (!e || !e.h) return 0;
    if (e.h.length >= 3 && e.h.endsWith('111')) return 3;
    const ones = [...e.h].filter(x => x === '1').length;
    return ones / e.h.length >= 0.5 ? 2 : 1;
  }

  let saveT = 0;
  function record(code, skill, right) {
    const e = entry(code, skill), now = dayNum(today());
    e.h = (e.h + (right ? '1' : '0')).slice(-8);
    e.b = right ? Math.min(INTERVALS.length - 1, e.b + 1) : 0;
    e.d = now + INTERVALS[e.b];
    stats.n++;
    if (right) stats.right++;
    const t = today();
    if (stats.days[stats.days.length - 1] !== t) stats.days = [...stats.days, t].slice(-400);
    clearTimeout(saveT);
    saveT = setTimeout(() => { save('geo:stats', stats); checkBadges(); }, 300);
  }
  function flush() { clearTimeout(saveT); save('geo:stats', stats); checkBadges(); }

  // a card is due when it has been seen and its review day has come
  const isDue = (code, skill) => { const e = peek(code, skill); return !!e && !!e.h && e.d <= dayNum(today()); };

  function dayStreak() {
    const days = new Set(stats.days);
    let d = new Date(), n = 0;
    if (!days.has(today(d))) d.setDate(d.getDate() - 1);   // today not played yet: streak still alive from yesterday
    while (days.has(today(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const masteredCount = (skill, region) => items.filter(it => inRegion(it, region) && level(it.code, skill) === 3).length;

  function resetStats() {
    stats = { c: {}, days: [], n: 0, right: 0, cards: 0, badges: {}, bestStreak: 0 };
    save('geo:stats', stats);
    Object.keys(localStorage).filter(k => k.startsWith('best:') || k.startsWith('geo:')).forEach(k => localStorage.removeItem(k));
  }

  // ---------------------------------------------------------------- badges
  const BADGES = [
    ['first', '🎯', 'First steps', 'Finish any quiz'],
    ['perfect', '💯', 'Flawless', 'Get a perfect score on a type-in or map quiz'],
    ['continent', '🗺️', 'Continental', 'Perfect map quiz of a whole region'],
    ['world', '🌍', 'Globetrotter', 'Perfect map quiz of the whole world'],
    ['streak10', '🔥', 'On fire', '10 right in a row in Quick fire'],
    ['streak25', '⚡', 'Unstoppable', '25 right in a row in Quick fire'],
    ['daily', '📅', 'Daily habit', 'Complete a daily challenge'],
    ['dailyperfect', '🌟', 'Daily star', 'Get 10 / 10 on a daily challenge'],
    ['days3', '🌱', 'Getting started', 'Practise 3 days in a row'],
    ['days7', '🏆', 'Week warrior', 'Practise 7 days in a row'],
    ['eagle', '🦅', 'Eagle eye', 'Ace a lookalike-flags test'],
    ['cards100', '📚', 'Studious', 'Review 100 flashcards'],
    ['f50', '🚩', 'Flag fan', 'Master 50 flags'],
    ['f197', '👑', 'Vexillologist', 'Master all 197 flags'],
    ['c50', '🏛️', 'Capital idea', 'Master 50 capitals'],
    ['c197', '🎓', 'Capital genius', 'Master all 197 capitals'],
    ['m50', '🧭', 'Cartographer', 'Master 50 countries on the map'],
    ['m197', '🛰️', 'Satellite view', 'Master all 197 countries on the map'],
  ];
  function award(id) {
    if (stats.badges[id]) return;
    stats.badges[id] = Date.now();
    save('geo:stats', stats);
    const b = BADGES.find(x => x[0] === id);
    toast(`${b[1]} Badge earned: <b>${b[2]}</b>`);
  }
  function checkBadges() {
    const s = dayStreak();
    if (s >= 3) award('days3');
    if (s >= 7) award('days7');
    if (stats.cards >= 100) award('cards100');
    for (const k of ['f', 'c', 'm']) {
      const n = masteredCount(k);
      if (n >= 50) award(k + '50');
      if (n >= 197) award(k + '197');
    }
  }

  // ---------------------------------------------------------------- toast + confetti
  let toastT = 0;
  function toast(html) {
    let t = $('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.append(t); }
    t.innerHTML = html;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 3200);
  }

  function confetti(n = 140) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas');
    c.className = 'confetti';
    document.body.append(c);
    const ctx = c.getContext('2d'), dpr = devicePixelRatio || 1;
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const cols = ['#4f8cff', '#2fbf71', '#ffd76a', '#ef5d5d', '#c77dff', '#fff'];
    const bits = Array.from({ length: n }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.3, y: innerHeight * 0.35,
      vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3,
      w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, col: cols[Math.floor(Math.random() * cols.length)]
    }));
    const t0 = performance.now();
    (function frame(now) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const b of bits) {
        b.vy += 0.35; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.col;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
      }
      if (now - t0 < 3000) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }

  // ---------------------------------------------------------------- mini maps
  const NS = 'http://www.w3.org/2000/svg';
  let worldD = null;
  const world = () => worldD || (worldD = MAP.other + Object.values(MAP.shapes).join(''));
  const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  // Small map showing where a country is, zoomed in with some surroundings.
  function locator(svg, code) {
    if (!svg._base) {
      svg.classList.add('locator');
      svg._base = svgEl('path', { class: 'land', d: world() });
      svg._hi = svgEl('path', { class: 'hi' });
      svg._dot = svgEl('circle', { class: 'hi' });
      svg.append(svg._base, svg._hi, svg._dot);
    }
    const [x, y, w, h] = MAP.focus[code];
    const W0 = Math.max(w * 3, 260), H0 = Math.max(h * 3, 160);
    const ratio = 1.6;   // svg is styled at 16:10
    const W = Math.max(W0, H0 * ratio), H = W / ratio;
    svg.setAttribute('viewBox', `${x + w / 2 - W / 2} ${y + h / 2 - H / 2} ${W} ${H}`);
    svg._hi.setAttribute('d', MAP.shapes[code] || '');
    const dot = MAP.dots[code] || (!MAP.shapes[code] && [x, y]);
    svg._dot.style.display = dot ? '' : 'none';
    if (dot) { svg._dot.setAttribute('cx', dot[0]); svg._dot.setAttribute('cy', dot[1]); svg._dot.setAttribute('r', W / 70); }
  }

  // The country's outline on its own, filling the frame.
  const hasShape = code => !!MAP.shapes[code] && !MAP.dots[code];
  function silhouette(svg, code) {
    svg.innerHTML = '';
    svg.classList.add('silhouette');
    const p = svgEl('path', { d: MAP.shapes[code] });
    svg.append(p);
    requestAnimationFrame(() => {
      const b = p.getBBox(), pad = Math.max(b.width, b.height) * 0.08;
      svg.setAttribute('viewBox', `${b.x - pad} ${b.y - pad} ${b.width + pad * 2} ${b.height + pad * 2}`);
    });
  }

  // Fact sheet used on flashcards, quick-fire feedback and the explore map.
  function factSheet(it, { map = true } = {}) {
    const f = it.facts;
    const nb = f.nb.length ? f.nb.map(c => byCode.get(c).name).join(', ') : (f.ll ? '—' : 'None (no land borders)');
    return `<div class="facts">
      <div class="facts-head">${flagImg(it.code)}<div><h3>${esc(it.name)}</h3><p>Capital: <b>${esc(it.capital)}</b></p></div></div>
      ${map ? '<svg class="facts-map" data-code="' + it.code + '"></svg>' : ''}
      <dl>
        <dt>Region</dt><dd>${esc(f.sub || it.region)}</dd>
        <dt>Languages</dt><dd>${esc(f.lang.join(', ') || '—')}</dd>
        <dt>Currency</dt><dd>${esc(f.cur.join(', ') || '—')}</dd>
        <dt>Area</dt><dd>${f.area.toLocaleString()} km²${f.ll ? ' · landlocked' : ''}</dd>
        <dt>Neighbours</dt><dd>${esc(nb)}</dd>
        ${f.dem ? `<dt>People</dt><dd>${esc(f.dem)}</dd>` : ''}
      </dl></div>`;
  }
  // fill in any locator maps inside an element after inserting a fact sheet
  const drawMaps = root => root.querySelectorAll('svg.facts-map').forEach(s => locator(s, s.dataset.code));

  // ---------------------------------------------------------------- navigation
  const views = {};
  function view(name, mod) { views[name] = mod; }
  let current = null;
  function go(name) {
    for (const k in views) if (views[k].leave) views[k].leave();
    document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== 'view-' + name; });
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === name));
    document.body.classList.remove('mapmode');
    current = name;
    if (views[name] && views[name].enter) views[name].enter();
    window.scrollTo(0, 0);
  }

  return {
    $, items, byCode, REGIONS, inRegion, norm, judge, within1, shuffle, seeded, fmt, shake, esc, flagImg, today, dayNum,
    load, save, SKILLS, record, flush, level, isDue, dayStreak, masteredCount, resetStats, get stats() { return stats; },
    BADGES, award, checkBadges, toast, confetti, locator, silhouette, hasShape, factSheet, drawMaps, view, go,
    get current() { return current; }
  };
})();
