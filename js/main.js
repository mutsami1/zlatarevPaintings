/* The gallery: the walk past the chosen works, the columns with all of them, and the full view.
   The paintings are listed in works.js; those with "featured": 1, 2, 3 ... make the walk, in that order */
{
  const SPEED = 16; // how fast the columns move, in pixels a second

  const works = window.WORKS || [], n = works.length, $ = id => document.getElementById(id);
  const wall = $('paintings'), box = $('columns'), viewer = $('viewer'), stage = $('stage'), big = $('big');
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), phone = matchMedia('(max-width:640px)');
  const el = (tag, props = {}, ...kids) => { const x = Object.assign(document.createElement(tag), props); x.append(...kids); return x; };
  const details = w => [w.medium, w.size, w.year].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase());
  const alt = w => `${w.title || 'Untitled'}, painting by Ivaylo Zlatarev`;
  const wrap = i => (i + n) % n;
  const colour = w => document.documentElement.style.setProperty('--wall', w.wall || '#e9e4ee');

  /* ---- columns ---- */
  let all = false, walking = false; // all: every painting laid out to scroll through. walking: the walk decides the colour of the wall
  let cols = [], shown = null, raf = 0, last = 0, seen = false, passing = -1; // shown: the painting being pointed at

  const card = (i, extra) => {
    const w = works[i], b = el('button', { type: 'button', ariaLabel: `Open ${w.title || 'painting'} in full view` },
      el('img', { loading: 'lazy', src: w.small, alt: extra ? '' : w.alt || alt(w), decoding: 'async', draggable: false }),
      el('span', {}, el('b', { textContent: w.title || 'Untitled' }), details(w)));
    b.style.setProperty('--r', w.w / w.h); b.dataset.i = i; b.onclick = () => enter(i, b.firstChild);
    if (extra) { b.tabIndex = -1; b.ariaHidden = 'true'; }
    return b;
  };
  const build = () => {
    const count = phone.matches ? 2 : 3;
    box.classList.toggle('all', all);
    if (all) { // still, each painting in the column that is shortest so far
      cols = []; const lanes = Array.from({ length: count }, () => ({ column: el('div', { className: 'column' }), h: 0 }));
      works.forEach((w, i) => { const l = lanes.reduce((a, b) => b.h < a.h ? b : a); l.column.append(card(i)); l.h += w.h / w.w; });
      return box.replaceChildren(...lanes.map(l => l.column));
    }
    cols = Array.from({ length: count }, (_, c) => {
      // plenty of paintings: share them out. Only a few: every column shows them all, each starting elsewhere
      const own = n >= count * 4 ? works.map((_, i) => i).filter(i => i % count === c)
        : works.map((_, i) => wrap(i + Math.round(c * n / count)));
      const first = n >= count * 4 || c === 0, column = el('div', { className: 'column' });
      const width = (box.clientWidth || innerWidth) / count, tall = own.reduce((t, i) => t + width * works[i].h / works[i].w, 0);
      const sets = calm.matches ? 1 : Math.ceil(innerHeight * 1.3 / tall) + 1;
      for (let s = 0; s < sets; s++) own.forEach(i => column.append(card(i, s > 0 || !first)));
      return { column, own: own.length, y: 0, speed: 0, held: false, way: c % 2 ? 1 : -1, lap: 0 };
    });
    box.replaceChildren(...cols.map(c => c.column)); measure();
    cols.forEach((c, k) => { c.y = -c.lap * [.12, .45, .3][k]; }); place();
  };
  const measure = () => cols.forEach(c => { // one lap is the height of one full set of paintings
    const kids = c.column.children, was = c.lap;
    c.lap = kids.length > c.own ? kids[c.own].offsetTop - kids[0].offsetTop : 0;
    if (was) c.y *= c.lap / was;
  });
  const place = () => {
    for (const c of cols) {
      if (c.lap) { while (c.y <= -c.lap) c.y += c.lap; while (c.y > 0) c.y -= c.lap; }
      c.column.style.transform = `translate3d(0,${c.y.toFixed(2)}px,0)`;
    }
    if (shown || walking || !cols.length) return;
    const c = cols[1], mid = box.clientHeight / 2 - c.y; // the painting crossing the middle lends the wall its colour
    const b = [...c.column.children].find(b => b.offsetTop + b.offsetHeight > mid);
    if (b && +b.dataset.i !== passing) { passing = +b.dataset.i; colour(works[passing]); }
  };
  const frame = t => {
    raf = 0; const dt = Math.min(.05, (t - last) / 1000); last = t;
    for (const c of cols) { // each column stops at once under the pointer, and sets off again gently; the others carry on
      const stop = c.held || viewer.open;
      c.speed += ((stop ? 0 : SPEED) - c.speed) * (1 - Math.exp(-dt * (stop ? 16 : 1.6)));
      if (stop && c.speed < .4) c.speed = 0;
      c.y += c.way * c.speed * dt;
    }
    if (cols.length) place();
    if (seen) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf && !calm.matches) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const hold = (column, b) => {
    for (const c of cols) c.held = c.column === column;
    if (b !== shown) { shown = b; passing = -1; if (b) colour(works[b.dataset.i]); }
  };
  let mouse = null; // where the pointer rests
  const look = () => {
    const [x, y] = mouse, b = box.getBoundingClientRect(), inside = y > b.top && y < b.bottom;
    if (all) return hold(null, document.elementFromPoint(x, y)?.closest('.column button') || null);
    const c = inside && cols.find(c => { const r = c.column.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8; });
    hold(c ? c.column : null, c ? document.elementFromPoint(x, y)?.closest('.column button') || shown && c.column.contains(shown) && shown || null : null);
  };

  /* ---- the walk ---- */
  const chosen = works.map((w, i) => [w.featured, i]).filter(([f]) => f).sort((a, b) => a[0] - b[0]).map(([, i]) => i), walk = $('walk');
  if (!chosen.length) chosen.push(...works.slice(0, 3).keys());
  const letter = w => `mailto:zlativo@gmail.com?subject=${encodeURIComponent(`Painting: ${w.title}`)}&body=${encodeURIComponent(`Hello,\n\nI would like to ask about "${w.title}"${w.size ? ` (${w.size})` : ''}.\n\n`)}`;
  const panels = chosen.map(i => {
    const w = works[i], hang = el('button', { type: 'button', className: 'hang', ariaLabel: `Open ${w.title} in full view` }, el('img', { src: w.image, alt: w.alt || alt(w), loading: 'lazy', decoding: 'async' }));
    const text = el('div', {}, el('h3', { textContent: w.title }), el('p', { textContent: details(w) }), el('a', { className: 'pill', href: letter(w), textContent: 'Ask about this painting' }));
    const panel = el('article', { className: 'work' }, hang, text);
    panel.style.setProperty('--r', w.w / w.h); panel.style.setProperty('--cap', w.w * 1.4 + 'px'); panel.style.setProperty('--c', w.wall);
    hang.onclick = () => enter(i, hang.firstChild); return { i, panel, hang, text };
  });
  // the trail beside it: a thumbnail for each of them and the way out to all paintings, on a line that fills in as you go
  const spot = k => scrollY + walk.getBoundingClientRect().top + k * (panels[0].panel.offsetHeight + parseFloat(getComputedStyle(panels[0].panel).marginBottom)); // where painting k hangs
  const go = top => scrollTo({ top, behavior: 'instant' });
  const stops = chosen.map((i, k) => {
    const w = works[i], b = el('button', { type: 'button', ariaLabel: `Go to ${w.title}` }, el('img', { src: w.tiny || w.small, alt: '', decoding: 'async' }), el('span', { textContent: w.title }));
    b.style.setProperty('--r', w.w / w.h); b.onclick = () => visit(k); b.onpointerenter = b.onfocus = () => { panels[k].hang.firstChild.loading = 'eager'; }; return b;
  });
  const out = el('button', { type: 'button', className: 'out', textContent: `All ${n}`, ariaLabel: `Go to all ${n} paintings` });
  out.onclick = () => visit(stops.length);
  const trail = el('nav', { className: 'trail', ariaLabel: 'Chosen paintings' }, el('div', {}, ...stops, out));
  walk.append(trail, ...panels.map(p => p.panel));
  let facing = -1;
  /* choosing one from the trail: the painting on the wall fades back, the wall takes the new colour, and the chosen one comes up.
     The page moves while the wall is empty, so the ones in between never rush past */
  const AWAY = 500, ARRIVE = 1100; // how long that takes, in thousandths of a second
  let aim = null, veil = 1, lift = 0, turn = 0; // aim: where the trail is taking you. veil, lift: how present the painting is, and how far below its place
  const ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, settle = t => 1 - (1 - t) ** 3;
  const over = (ms, step) => { // runs step(0 to 1); false if something else took over
    const mine = turn, t0 = performance.now();
    return new Promise(done => requestAnimationFrame(function tick(t) {
      if (mine !== turn) return done(false);
      const p = Math.max(0, Math.min(1, (t - t0) / ms)); step(p); p < 1 ? requestAnimationFrame(tick) : done(true);
    }));
  };
  const roll = (to, ms) => { const from = scrollY; return over(ms, p => { go(from + (to - from) * ease(p)); stroll(); }); };
  const visit = async k => {
    const head = document.querySelector('.all-head'), gallery = () => scrollY + head.getBoundingClientRect().top + parseFloat(getComputedStyle(head).paddingTop) - 28;
    const last = panels.length - 1, leaves = k > last;
    if (calm.matches) return go(leaves ? gallery() : spot(k));
    turn++; aim = k; trail.classList.add('led'); const down = spot(k) >= scrollY ? 1 : -1;
    if (!leaves) panels[k].hang.firstChild.loading = 'eager';
    const near = Math.max(spot(0), Math.min(spot(last), scrollY)); // only just arriving at the walk, or leaving it: to its nearest end first
    if (Math.abs(near - scrollY) > 4 && !await roll(near, 700)) return;
    if (leaves ? scrollY < spot(last) - 4 : Math.abs(spot(k) - scrollY) > 4) {
      const v = veil, l = lift;
      if (!await over(AWAY * v, p => { veil = v * (1 - ease(p)); lift = l - down * 3 * ease(p); stroll(); })) return;
      go(spot(Math.min(k, last))); stroll();
      if (!leaves) {
        const mine = turn; await Promise.race([panels[k].hang.firstChild.decode().catch(() => {}), new Promise(r => setTimeout(r, 1500))]); // a slow connection
        if (mine !== turn) return;
      }
    }
    if (leaves) { if (!await roll(gallery(), 1500)) return; veil = 1; lift = 0; }
    else { const v = veil; if (!await over(ARRIVE, p => { veil = v + (1 - v) * settle(p); lift = v < 1 ? down * 7 * (1 - settle(p)) * (1 - v) : 0; stroll(); })) return; }
    aim = null; trail.classList.remove('led'); stroll();
  };
  const own = () => { // they scroll by themselves in the middle of it: let them
    if (aim === null) return;
    turn++; aim = null; trail.classList.remove('led'); const v = veil, l = lift; over(350, p => { veil = v + (1 - v) * p; lift = l * (1 - p); stroll(); });
  };
  addEventListener('wheel', own, { passive: true }); addEventListener('touchmove', own, { passive: true });
  addEventListener('keydown', e => { if (/^(Arrow|Page|Home|End)/.test(e.key)) own(); });
  const stroll = () => { // the next painting comes up from below while the one on the wall fades back
    const H = innerHeight, tops = panels.map(p => p.panel.getBoundingClientRect().top), end = walk.getBoundingClientRect().bottom;
    const q = tops.map(t => Math.max(0, Math.min(1, 1 - t / H)));
    if (!calm.matches) panels.forEach(({ panel, hang }, k) => {
      const out = q[k + 1] || 0, here = Math.min(1, Math.max(0, q[k] * 1.7 - .5)) * Math.max(0, 1 - out * 1.7);
      panel.style.opacity = (here * veil).toFixed(3); panel.style.visibility = here * veil ? '' : 'hidden';
      hang.style.transform = `translateY(${(-out * 5 + lift).toFixed(2)}vh) scale(${(.86 + .14 * q[k] - .07 * out - .05 * (1 - veil)).toFixed(4)})`;
    });
    const led = aim !== null; // the trail shows where you are going at once
    stops.forEach((b, k) => b.style.setProperty('--q', led ? +(k <= aim) : q[k].toFixed(3))); out.style.setProperty('--q', led ? +(aim >= stops.length) : Math.max(0, Math.min(1, 1.5 - end / H)).toFixed(3));
    const at = led ? Math.min(aim, stops.length - 1) : Math.max(0, q.findLastIndex(v => v > .5)); stops.forEach((b, k) => { if (k === at) b.ariaCurrent = 'true'; else b.removeAttribute('aria-current'); });
    const on = end > H * .45; if (on !== walking) { walking = on; facing = passing = -1; }
    const k = at; if (on && k !== facing && !viewer.open && !(led && aim >= stops.length)) { facing = k; colour(works[panels[k].i]); }
  };
  let queued = false; const ask = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; stroll(); }); } };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask);

  /* ---- full view ---- */
  let open = 0, place0 = 0, leaving = false, source = null; // place0: where the page stood. source: the picture on the wall that was opened
  const show = i => {
    open = i = wrap(i); const w = works[i];
    stage.classList.remove('close-up'); big.style.setProperty('--r', w.w / w.h); big.style.setProperty('--cap', w.w * 1.4 + 'px');
    big.src = w.small; big.alt = w.alt || alt(w); // the small one is there at once; the sharp one follows
    const full = new Image(); full.src = w.image; full.decode().then(() => { if (open === i) big.src = w.image; }, () => {});
    $('bigcap').replaceChildren(el('b', { textContent: w.title || 'Untitled' }), details(w)); $('ask').href = letter(w);
    colour(w);
    if (!viewer.open) { place0 = scrollY; document.documentElement.classList.add('looking'); viewer.showModal(); } // the page behind stands still
  };
  const morph = (a, b, change) => { // picture a on the page turns into picture b
    if (!document.startViewTransition || calm.matches || !a) return change();
    a.style.viewTransitionName = 'painting';
    document.startViewTransition(() => { a.style.viewTransitionName = ''; change(); b.style.viewTransitionName = 'painting'; }).finished.finally(() => { b.style.viewTransitionName = ''; });
  };
  const enter = (i, img) => { source = img; morph(img, big, () => show(i)); };
  const tidy = () => { // back exactly where they were
    if (!document.documentElement.classList.contains('looking')) return;
    document.documentElement.classList.remove('looking'); scrollTo({ top: place0, behavior: 'instant' });
    hold(null, null); passing = facing = -1; stroll(); if (mouse) look(); setTimeout(() => { leaving = false; });
  };
  const leave = () => {
    if (!viewer.open) return; leaving = true;
    const same = source?.isConnected && source.closest('[data-i],.work') && (source.closest('[data-i]')?.dataset.i ?? panels.find(p => p.hang.contains(source))?.i) == open;
    morph(same ? big : null, source, () => { viewer.close(); tidy(); });
  };
  big.onclick = e => { // step close to the canvas, at the spot that was clicked
    const r = big.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    if (stage.classList.toggle('close-up'))
      stage.scrollTo({ left: big.offsetWidth * fx - stage.clientWidth / 2, top: big.offsetHeight * fy - stage.clientHeight / 2, behavior: 'instant' });
  };

  if (n) {
    build();
    box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse = [e.clientX, e.clientY]; look(); } });
    box.addEventListener('pointerleave', () => { mouse = null; hold(null, null); });
    addEventListener('scroll', () => { if (mouse) look(); }, { passive: true });
    box.addEventListener('focusin', e => { // reached with the keyboard: stop, and bring it into view
      if (all || leaving || viewer.open || !e.target.matches(':focus-visible')) return;
      box.scrollTop = 0; const c = cols.find(c => c.column.contains(e.target)); hold(c.column, e.target);
      c.y = box.clientHeight / 2 - e.target.offsetTop - e.target.offsetHeight / 2; place();
    });
    box.addEventListener('focusout', () => hold(null, null));
    $('vprev').onclick = () => show(open - 1); $('vnext').onclick = () => show(open + 1); $('close').onclick = leave;
    viewer.addEventListener('cancel', e => { e.preventDefault(); leave(); }); // Esc
    viewer.addEventListener('close', tidy);
    viewer.addEventListener('keydown', e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); show(open + s); } });
    let w0 = innerWidth;
    addEventListener('resize', () => { if (innerWidth !== w0) { w0 = innerWidth; if (!all) { measure(); place(); } } });
    phone.addEventListener('change', build);
    const more = $('more'), label = () => { more.textContent = all ? 'Show fewer' : `Show all ${n}`; more.ariaExpanded = all; };
    more.onclick = () => { all = !all; hold(null, null); build(); label(); }; label();
    walk.addEventListener('focusin', e => { // reached with the keyboard: walk up to that painting
      const p = panels.find(p => p.panel.contains(e.target)); if (!p) return;
      if (!leaving && !viewer.open && e.target.matches(':focus-visible')) go(spot(panels.indexOf(p)));
    });
    stroll();
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }, { rootMargin: '100px' }).observe(wall);
  } else wall.hidden = true;
}

/* The copy buttons beside the phone numbers; css shows them on phones and tablets only */
document.querySelectorAll('.copy').forEach(b => {
  const label = b.querySelector('span'); let timer = 0;
  const say = (text, ok, ms) => { clearTimeout(timer); label.textContent = text; b.classList.toggle('done', ok); if (ms) timer = setTimeout(say, ms, 'Copy', false); };
  b.addEventListener('click', () => {
    const failed = () => { getSelection().setBaseAndExtent(b.previousSibling, 0, b.previousSibling, b.previousSibling.length); say('Selected', false, 4000); }; // copying was refused: select it instead
    navigator.clipboard ? navigator.clipboard.writeText(b.dataset.number).then(() => say('Copied', true, 2000), failed) : failed();
  });
});
