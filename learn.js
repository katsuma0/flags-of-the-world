// Flashcards with spaced repetition, and a guide to flags that are easy to mix up.
(() => {
  const { $, items, byCode, esc, flagImg, shuffle } = Geo;

  // ---------------------------------------------------------------- lookalike flags
  Geo.LOOKALIKES = [
    { title: 'Blue, yellow, red', codes: ['td', 'ro', 'ad', 'md'],
      tip: "Chad and Romania are almost identical vertical tricolours — Chad's blue is a darker indigo. Andorra and Moldova add a coat of arms in the middle: Moldova's is a brown eagle holding a shield, Andorra's a shield with cows and bishops' mitres (and its yellow band is a little wider)." },
    { title: 'Red over white', codes: ['id', 'mc', 'pl'],
      tip: 'Indonesia and Monaco are both plain red over white — Monaco is just squarer. Poland flips it: white on top, red below.' },
    { title: 'Green, white, orange or red', codes: ['ie', 'ci', 'it', 'mx'],
      tip: 'Ireland is green–white–orange (green at the flagpole). Ivory Coast reverses it: orange–white–green. Italy is green–white–red, and Mexico is the same colours plus an eagle on a cactus in the centre.' },
    { title: 'Red, white, blue stripes', codes: ['nl', 'lu', 'py', 'hr'],
      tip: "The Netherlands and Luxembourg are both red–white–blue; Luxembourg's blue is a lighter sky blue. Paraguay adds a round emblem in the middle; Croatia adds its red-and-white checkerboard shield." },
    { title: 'Union Jack and stars', codes: ['au', 'nz'],
      tip: 'Australia has white stars, including a big seven-pointed star under the Union Jack. New Zealand has just four red stars with white edges (the Southern Cross).' },
    { title: 'Green, yellow, red verticals', codes: ['ml', 'sn', 'cm', 'gn'],
      tip: 'Mali is plain green–yellow–red. Senegal is the same with a green star in the middle. Cameroon is green–red–yellow with a yellow star on the red. Guinea is reversed: red–yellow–green, no star.' },
    { title: 'White, blue, red', codes: ['ru', 'sk', 'si', 'rs'],
      tip: "Russia is plain white–blue–red. Slovakia adds a shield with a white double cross on three blue hills. Slovenia's smaller shield sits top-left and shows Mount Triglav under three gold stars. Serbia flips the order: red–blue–white." },
    { title: 'Nordic crosses', codes: ['no', 'is', 'dk', 'fi', 'se'],
      tip: 'Norway: red with a white-edged blue cross. Iceland: blue with a white-edged red cross. Denmark: red with a plain white cross. Finland: white with a blue cross. Sweden: blue with a yellow cross.' },
    { title: 'Yellow, blue, red', codes: ['co', 'ec', 've'],
      tip: "Colombia's yellow band fills the top half. Ecuador uses the same layout plus a coat of arms with a condor. Venezuela has three equal bands and an arc of eight white stars." },
    { title: 'Blue–white–blue', codes: ['hn', 'ni', 'sv', 'gt', 'ar'],
      tip: "Honduras has five blue stars in the centre. Nicaragua and El Salvador both show a triangle of volcanoes — El Salvador's is wrapped in a green laurel wreath, Nicaragua's in a ring of gold lettering. Guatemala's stripes run vertically, with a quetzal bird. Argentina's light blue stripes carry a golden sun." },
    { title: 'Blue over red', codes: ['ht', 'li'],
      tip: "Haiti has its coat of arms in a white panel in the centre. Liechtenstein has a gold crown in the top-left corner." },
    { title: 'Serrated white edge', codes: ['qa', 'bh'],
      tip: 'Qatar is maroon with nine white points and a longer flag. Bahrain is brighter red with five points.' },
    { title: 'Black, white, green and red', codes: ['ps', 'jo', 'sd', 'kw', 'ae'],
      tip: "Palestine: black–white–green stripes with a red triangle. Jordan: the same plus a small white star in the triangle. Sudan puts red on top and a green triangle. Kuwait has a black trapezoid at the flagpole. The UAE has a vertical red band at the flagpole." },
    { title: 'Red, white, black', codes: ['eg', 'iq', 'ye'],
      tip: 'Yemen is plain red–white–black. Egypt adds a golden eagle in the centre; Iraq adds green Arabic writing ("God is great").' },
    { title: 'Red, yellow, green stripes', codes: ['bo', 'gh', 'et', 'lt'],
      tip: "Bolivia: red–yellow–green (often with its coat of arms). Ghana: red–yellow–green with a black star. Ethiopia: green–yellow–red with a blue disc and star. Lithuania: yellow–green–red." },
    { title: 'Red and white stripes', codes: ['at', 'lv', 'lb'],
      tip: "Austria is red–white–red in equal stripes. Latvia's red is darker (carmine) and its white stripe is narrow. Lebanon has a green cedar tree on a wide white band." },
    { title: 'Crescent and star on red', codes: ['tr', 'tn'],
      tip: "Turkey's white crescent and star sit directly on the red, towards the flagpole. Tunisia's are red, inside a white disc in the centre." },
    { title: 'Black, red, yellow', codes: ['de', 'be'],
      tip: 'Germany is black–red–gold in horizontal stripes. Belgium is black–yellow–red in vertical stripes.' },
  ];

  function looksEnter() {
    const box = $('looks-list');
    if (box.childElementCount) return;
    box.innerHTML = Geo.LOOKALIKES.map((g, i) => `<article class="look">
      <h3>${esc(g.title)}</h3>
      <div class="look-flags">${g.codes.map(c => `<figure>${flagImg(c)}<figcaption>${esc(byCode.get(c).name)}</figcaption></figure>`).join('')}</div>
      <p>${esc(g.tip)}</p>
      <button data-i="${i}">Test me</button></article>`).join('');
    box.addEventListener('click', e => {
      const b = e.target.closest('button[data-i]');
      if (b) Geo.practice(Geo.LOOKALIKES[b.dataset.i].codes, ['flag', 'rflag'], { lookalike: true });
    });
    $('looks-all').onclick = () => {
      const codes = [...new Set(Geo.LOOKALIKES.flatMap(g => g.codes))];
      Geo.practice(codes, ['flag', 'rflag'], { lookalike: true });
    };
  }
  Geo.view('looks', { enter: looksEnter });

  // ---------------------------------------------------------------- flashcards
  const NEW_PER_SESSION = 10, MAX_SESSION = 25;
  const FRONT = {
    f: it => `${flagImg(it.code, 'flag big')}<p class="ask">Which country is this?</p>`,
    c: it => `${flagImg(it.code, 'flag mid')}<p class="ask">What is the capital of <b>${esc(it.name)}</b>?</p>`,
    m: it => `<svg class="fc-map" data-code="${it.code}"></svg><p class="ask">Which country is highlighted?</p>`,
  };
  let deck = null;

  const radio = name => document.querySelector(`#fc-setup input[name=${name}]:checked`).value;
  function counts(skill, region) {
    const pool = items.filter(it => Geo.inRegion(it, region));
    const due = pool.filter(it => Geo.isDue(it.code, skill));
    const fresh = pool.filter(it => Geo.level(it.code, skill) === 0);
    return { pool, due, fresh, mastered: pool.filter(it => Geo.level(it.code, skill) === 3).length };
  }
  function syncSetup() {
    const c = counts(radio('fc-skill'), radio('fc-region'));
    $('fc-counts').innerHTML = `<span><b>${c.due.length}</b> due for review</span><span><b>${c.fresh.length}</b> not seen yet</span>
      <span><b>${c.mastered}</b> / ${c.pool.length} mastered</span>`;
    $('fc-start').disabled = !c.due.length && !c.fresh.length;
    $('fc-start').textContent = !c.due.length && !c.fresh.length ? 'All caught up — come back later' : 'Start studying';
  }

  function startDeck() {
    const skill = radio('fc-skill'), region = radio('fc-region');
    const c = counts(skill, region);
    // reviews first (most overdue first), then a few new cards
    const due = c.due.sort((a, b) => Geo.stats.c[a.code][skill].d - Geo.stats.c[b.code][skill].d).slice(0, MAX_SESSION);
    const fresh = shuffle(c.fresh).slice(0, Math.max(0, Math.min(NEW_PER_SESSION, MAX_SESSION - due.length)));
    deck = { skill, region, queue: shuffle([...due, ...fresh]), done: 0, knew: 0, again: 0, size: due.length + fresh.length };
    $('fc-setup').hidden = $('fc-end').hidden = true;
    $('fc-card').hidden = false;
    show();
  }

  function show() {
    const it = deck.queue[0];
    if (!it) return endDeck();
    deck.flipped = false;
    $('fc-progress').style.width = `${(deck.done / deck.size) * 100}%`;
    $('fc-count').textContent = `${deck.done} / ${deck.size} done`;
    $('fc-front').innerHTML = FRONT[deck.skill](it);
    $('fc-front').querySelectorAll('svg.fc-map').forEach(s => Geo.locator(s, s.dataset.code));
    $('fc-back').hidden = true;
    $('fc-back').innerHTML = '';
    $('fc-flip').hidden = false;
    $('fc-grade').hidden = true;
    $('fc-flip').focus();
  }

  function flip() {
    if (!deck || deck.flipped) return;
    deck.flipped = true;
    const it = deck.queue[0];
    $('fc-back').innerHTML = Geo.factSheet(it);
    Geo.drawMaps($('fc-back'));
    $('fc-back').hidden = false;
    $('fc-flip').hidden = true;
    $('fc-grade').hidden = false;
  }

  function grade(knew) {
    if (!deck || !deck.flipped) return;
    const it = deck.queue.shift();
    Geo.record(it.code, deck.skill, knew);
    Geo.stats.cards = (Geo.stats.cards || 0) + 1;
    if (knew) { deck.done++; deck.knew++; }
    else { deck.again++; deck.queue.splice(Math.min(3, deck.queue.length), 0, it); }   // see it again in a moment
    show();
  }

  function endDeck() {
    Geo.flush();
    $('fc-card').hidden = true;
    $('fc-end').hidden = false;
    const left = deck.queue.length;
    $('fc-end-text').textContent = `${deck.done} card${deck.done === 1 ? '' : 's'} learned` +
      (deck.again ? ` · ${deck.again} needed another look` : '') + (left ? ` · ${left} left for next time` : '') + '. ' +
      'Cards you knew come back after 1, 3, 7, 14 then 30 days; misses come back sooner.';
    if (!deck.again && !left && deck.done) Geo.confetti(80);
  }

  function showSetup() {
    deck = null;
    $('fc-card').hidden = $('fc-end').hidden = true;
    $('fc-setup').hidden = false;
    syncSetup();
  }

  $('fc-setup').addEventListener('change', syncSetup);
  $('fc-start').onclick = startDeck;
  $('fc-flip').onclick = flip;
  $('fc-again').onclick = () => grade(false);
  $('fc-knew').onclick = () => grade(true);
  $('fc-more').onclick = showSetup;
  $('fc-stop').onclick = () => { if (deck) endDeck(); };
  document.addEventListener('keydown', e => {
    if ($('view-learn').hidden || $('fc-card').hidden || e.target.tagName === 'INPUT') return;
    if ((e.key === ' ' || e.key === 'Enter') && !deck.flipped) { e.preventDefault(); flip(); }
    else if (deck.flipped && (e.key === '1' || e.key === 'ArrowLeft')) { e.preventDefault(); grade(false); }
    else if (deck.flipped && (e.key === '2' || e.key === 'ArrowRight' || e.key === ' ')) { e.preventDefault(); grade(true); }
  });

  Geo.view('learn', { enter: () => { if (!deck) showSetup(); }, leave: () => { if (deck && !$('fc-card').hidden) Geo.flush(); } });
})();
