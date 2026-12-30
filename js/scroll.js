/* What happens as you move from one section to the next */
{
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const clamp = v => Math.max(0, Math.min(1, v)), $$ = q => [...document.querySelectorAll(q)];

  if (!calm) document.documentElement.classList.add('moves');

  /* ---- section edges: a broad, soft-ended sweep of paint. Two colours from the opening painting go ahead,
          the colour of the section follows and covers them ---- */
  const NS = 'http://www.w3.org/2000/svg';
  const AHEAD = { paintings: ['#f2b632', '#2895b3'], statement: ['#2895b3', '#e2562a'], about: ['#e1b3cd', '#f08a3a'], contact: ['#e2562a', '#f2b632'] };
  const edges = calm ? [] : $$('.wall,.statement,.about,.contact').map((section, i) => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'edge'); svg.setAttribute('aria-hidden', 'true'); if (i % 2) svg.style.transform = 'scaleX(-1)'; // there and back
    const weave = `weave-${i}`; // the last sweep belongs to the section, so it carries the same canvas weave
    svg.innerHTML = `<pattern id="${weave}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1"/><rect width="1" height="4"/></pattern>`;
    const paths = [...AHEAD[section.id || 'statement'], null, `url(#${weave})`].map(c => {
      const path = document.createElementNS(NS, 'path'); if (c) path.style.fill = c; svg.append(path); return path;
    });
    section.prepend(svg); return { svg, section, paths, pattern: svg.firstChild, flip: i % 2, was: '' };
  });
  const soft = t => t * t * (3 - 2 * t), n = v => v.toFixed(1);
  const front = (k, p, W, H) => { // the leading edge of sweep k: where it starts, and its two curves
    const h = H * [.6, .8, 1][k], y = H - h, nose = h * 1.05, foot = h * .75; // rounded over the top, easing into the section at the foot
    const x = soft(p) * (W * 1.5 + H * 2) - W * [0, .2, .42][k] - H * 1.9;
    return [[x, y], [x + nose * .62, y, x + nose * .92, y + h * .26, x + nose, y + h * .55], [x + nose * 1.07, y + h * .82, x + nose + foot * .4, H, x + nose + foot, H]];
  };
  const canvases = $$('.contact canvas');
  const trim = (e, p, W, H) => { // the closing painting is only seen where its own colour has already been laid
    let clip = 'none';
    if (p < 1) {
      const [s, c1, c2] = front(2, p, W, H), X = v => n(e.flip ? W - v : v), pts = c => c.map((v, i) => i % 2 ? n(v) : X(v)).join(' '), end = H + e.section.offsetHeight;
      clip = p ? `path("M${X(-3 * W)} ${n(s[1])}L${pts(s)}C${pts(c1)}C${pts(c2)}L${X(4 * W)} ${n(H)}L${X(4 * W)} ${end}L${X(-3 * W)} ${end}z")` : `inset(${n(H)}px 0 0 0)`;
    }
    for (const c of canvases) c.style.clipPath = clip;
  };
  const brush = (e, p) => {
    const W = e.svg.clientWidth, H = e.svg.clientHeight, key = p.toFixed(4) + W + H; if (key === e.was) return; e.was = key;
    // threads meet those of the section: counted from its top edge, which the sweep overlaps by one pixel
    e.pattern.setAttribute('patternTransform', `translate(${e.flip ? W - 1 : 0} ${e.svg.getBoundingClientRect().height - 1})`);
    if (e.section.id === 'contact') trim(e, p, W, H);
    e.paths.forEach((path, k) => {
      if (!p) return path.setAttribute('d', '');
      if (k === 3) return path.setAttribute('d', e.paths[2].getAttribute('d'));
      const [s, c1, c2] = front(k, p, W, H), l = c => c.map(n).join(' ');
      path.setAttribute('d', `M${n(-3 * W)} ${n(H)}V${n(s[1])}H${n(s[0])}C${l(c1)}C${l(c2)}z`);
    });
  };

  /* ---- the statement is spoken word by word as you scroll ---- */
  const lines = calm ? [] : $$('.statement p').map(p => {
    const words = p.textContent.trim().split(/\s+/).map(t => Object.assign(document.createElement('span'), { textContent: t }));
    p.replaceChildren(...words.flatMap((w, i) => i ? [' ', w] : [w])); return { p, words };
  });

  /* ---- arrivals ---- */
  if (!calm) {
    $$('.about > div:first-of-type > *, .about h3, .contact h2, .reach').forEach(x => x.classList.add('fade'));
    $$('.places').forEach(list => {
      [...list.children].forEach((li, i) => { li.style.setProperty('--i', i); li.style.setProperty('--side', i % 2 ? 1 : -1); });
      const reached = new IntersectionObserver(([e]) => { if (e.isIntersecting) { list.classList.add('arrive'); reached.disconnect(); } }, { rootMargin: '0px 0px -35% 0px' });
      reached.observe(list); // once, when its top is a third of the way up the screen
    });
    const arrive = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); arrive.unobserve(e.target); } }), { rootMargin: '0px 0px -22% 0px' });
    $$('.about > div, .wall, .contact').forEach(x => arrive.observe(x));
  }

  /* ---- everything tied to the scroll position ---- */
  const title = document.querySelector('.wall h2'), hero = document.querySelector('.hero'), down = document.getElementById('down');
  let queued = false;
  const update = () => {
    queued = false; const H = innerHeight, hint = clamp(1 - scrollY / (H * .14));
    down.style.opacity = hint; down.style.visibility = hint ? '' : 'hidden';
    const left = document.documentElement.scrollHeight - H - scrollY;
    for (const e of edges) { // the last section may stop lower on the screen, so its stroke finishes sooner
      const top = e.section.getBoundingClientRect().top; brush(e, clamp((H - top) / Math.min(H * .68, H - top + left)));
    }
    if (!calm && scrollY < H) hero.style.translate = `0 ${(scrollY * .3).toFixed(1)}px`; // the opening stays behind a little
    for (const { p, words } of lines) {
      const r = p.getBoundingClientRect(); if (r.top > H * 1.2 || r.bottom < -H) continue;
      const k = clamp((H * .86 - r.top) / (r.height + H * .16)) * (words.length + 4);
      words.forEach((w, i) => { w.style.opacity = (.16 + .84 * clamp((k - i) / 4)).toFixed(2); });
    }
    if (!calm) { const p = clamp((H - title.getBoundingClientRect().top) / H); title.style.translate = `${((1 - p) * 14).toFixed(2)}vw 0`; }
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); addEventListener('load', ask);
  update();
}
