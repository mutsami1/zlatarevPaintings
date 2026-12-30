/* The two living paintings, one opening the page and one closing it. No two visits are alike. Visitors can
   paint on them. In the opening the colours slowly fade into the next palette every so often.
   The broad masses are laid in like acrylic, flat and matte. Everything on top is oil: thick, with ridges that
   catch the light.
   Every set of colours comes from one of the paintings: any number of sets, six colours in each. */
const PALETTES = [ // each one is taken from a painting
  ['#2895b3', '#7fccd8', '#ac4f2e', '#e8a05c', '#1b5f78', '#e6dfb8'], // Canoes at the edge of the sea
  ['#e2562a', '#f2b632', '#7d8a2c', '#fadda7', '#8c2f1c', '#f08a3a'], // Two sunflowers
  ['#218475', '#53c7e1', '#e08a3c', '#f0dc6a', '#146245', '#93dfb6'], // Plant with an eye
  ['#e1b3cd', '#4e90af', '#2c4e3e', '#86a5aa', '#c4647e', '#e8e2c0'], // Dreaming
];
const NIGHT = [ // for the dark ground at the foot of the page
  ['#f4c169', '#e28a3d', '#cd5d2a', '#fadda7', '#e4685a', '#f5cc87'], // Ball game in the summer
  ['#37a8d5', '#68cfe8', '#f0d24a', '#e8743c', '#88c891', '#bcd43e'], // Blue fish
  ['#f47a5c', '#f9b08c', '#d8452f', '#f2c14e', '#f6c9b0', '#c9505f'], // Yellow red circles
];
const STROKES = 6, STROKES_CONTACT = 3; // how many strokes the opening and the contact painting make before they stop
const PACE = 1;    // how quickly the painting paints itself: 2 is twice as fast, 0.5 half as fast
const FADE = 9;    // seconds for one palette to turn into the next
const REST = 6;    // seconds of calm between two changes
const KEEP = 40;   // strokes by visitors that are kept; older ones go at the next change of colour
const SHARP = 1.5; // canvas pixels per screen pixel, at most. 2 is sharper and nearly twice the work

class Brush {
  constructor(palettes, seed) { this.palettes = palettes.map(p => p.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))); this.seed = seed >>> 0; this.strokes = []; }
  rnd() { // small repeatable random generator
    let t = this.seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  between(a, b) { return a + this.rnd() * (b - a); }
  color() { return Math.floor(this.rnd() * 6); }

  // Points and width are fractions of the canvas, so strokes survive a resize
  load(width, one, two, oil) {
    const n = 64, hairs = [];
    for (let i = 0; i < n; i++) {
      const o = i / (n - 1) - .5, edge = Math.abs(o) * 2;
      hairs.push({ o: o + this.between(-.006, .006), t: this.between(.8, 2.1), l: oil ? this.between(-30, 16) : this.between(-13, 11), lit: oil && this.rnd() < .34,
        mix: Math.min(1, Math.max(0, (o + .5) * 1.5 - .5 + this.between(-.3, .3))),
        end: edge > .8 ? this.between(.45, 1) : this.between(.74, 1.08), start: this.between(0, .03) });
    }
    return { width, one, two, oil, hairs, pts: [], tints: {} };
  }
  tint(s, p) { // the same stroke in another palette
    const a = this.palettes[p][s.one], b = this.palettes[p][s.two];
    const mix = (h, up) => `rgb(${a.map((v, k) => { v = v + (b[k] - v) * h.mix + h.l; return Math.max(0, Math.min(255, v + (255 - v) * up)) | 0; })})`;
    return s.tints[p] ||= s.hairs.map(h => [mix(h, 0), h.lit ? mix(h, .42) : '']);
  }

  curve(cx, cy, len, ang, bend, wob) { // a gesture of the arm
    const n = 200, ratio = this.w / this.h, raw = [[0, 0]];
    let a = ang - bend / 2, px = 0, py = 0;
    for (let i = 1; i <= n; i++) {
      a += bend / n + Math.sin(i / n * 7 + wob * 9) * wob * .05;
      px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; raw.push([px, py]);
    }
    const m = raw[n >> 1];
    return raw.map(([x, y]) => [cx + (x - m[0]) / Math.max(ratio, 1), cy + (y - m[1]) * Math.min(ratio, 1)]);
  }
  // room: where the paint may go, so that the menu and the name stay readable. With room.top (phones) the strokes
  // also keep to the middle of the part that is on screen, instead of leaving over its edges
  compose(room, count) {
    const out = [], b = (x, y) => this.between(x, y), ratio = this.w / this.h, k = Math.min(1, ratio * .85), broad = Math.ceil(count / 2), thin = Math.max(count > 3 ? 1 : 0, Math.floor(count / 6));
    const over = (w, pts) => pts.reduce((most, [x, y]) => x < -.05 || x > 1.05 ? most
      : Math.max(most, y + w / 2 - room.floor, x > room.menuX ? room.menuY - (y - w / 2) : 0), 0)
      + (room.top === undefined ? 0 : Math.max(0, .8 - pts.filter(([x, y]) => x > 0 && x < 1 && y > room.top).length / pts.length));
    const add = (w, make, oil) => { // try gestures until one fits
      let best, least = 1e9;
      for (let i = 0; i < 60 && least > 0; i++) { const pts = make(), o = over(w, pts); if (o < least) { least = o; best = pts; } }
      const s = this.load(w, this.color(), this.color(), oil); s.pts = best; out.push(s);
    };
    const top = room.top || 0, y = (lo, hi) => top + (room.floor - top) * b(lo, hi);
    const order = [...Array(broad).keys()].sort(() => this.rnd() - .5);
    for (const i of order)                       // broad, unhurried masses
      add(b(.15, .27) * k, () => this.curve((i + b(.1, .9)) / broad, y(.2, .8), b(.75, 1.5), b(-.7, .7), b(-2, 2), b(0, 1)));
    for (let i = broad + thin; i < count; i++) // answers
      add(b(.05, .11) * k, () => this.curve(b(.05, .95), y(.15, .85), b(.6, 1.3), b(-3.1, 3.1), b(-2.6, 2.6), b(0, 1)), true);
    for (let i = 0; i < thin; i++)               // long thin lines
      add(b(.006, .018) * k, () => this.curve(b(.05, .95), y(.15, .85), b(.8, 1.8), b(-3.1, 3.1), b(-3.6, 3.6), b(0, 1)), true);
    return out;
  }

  // draw stroke s in palette p between point indexes a and b. Every hair is one continuous line
  draw(x, s, p, a, b) {
    const W = this.w, H = this.h, P = s.pts, n = s.live ? 1e9 : s.n || P.length, half = s.width * H, tint = this.tint(s, p);
    const run = []; a = Math.max(1, a); b = Math.min(b, P.length); // [how far along, x, y, sideways x, sideways y]
    const side = i => { const u = P[i - 1], v = P[i]; if (!u || !v) return null;
      const dx = (v[0] - u[0]) * W, dy = (v[1] - u[1]) * H, d = Math.hypot(dx, dy); return d ? [-dy / d, dx / d] : null; };
    let last = side(a - 1) || side(a); if (!last || a >= b) return;
    run.push([a / n, P[a - 1][0] * W, P[a - 1][1] * H, ...last]);
    for (let i = a; i < b; i++) { last = side(i) || last; run.push([i / n, P[i][0] * W, P[i][1] * H, ...last]); }
    const line = (o, dx, dy, from, to) => {
      x.beginPath(); let on = false;
      for (const [f, px, py, sx, sy] of run) {
        if (f < from) continue; if (f > to) break;
        const X = px + sx * o + dx, Y = py + sy * o + dy; on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true;
      }
      if (on) x.stroke();
    };
    s.hairs.forEach((h, k) => {
      const o = h.o * half, thick = Math.max(.7, h.t * half / 64 * 1.25);
      x.strokeStyle = tint[k][0]; x.lineWidth = thick; line(o, 0, 0, h.start, h.end);
      if (!h.lit) return;                                // light from the upper left, on the ridge of the paint
      x.strokeStyle = tint[k][1]; x.lineWidth = thick * .4; line(o, -thick * .18, -thick * .3, h.start, h.end);
    });
  }
}

// wait: seconds between the painting coming into view and its first stroke
// changes: once the last stroke has been painted, the colours start to fade from palette to palette
function easel(root, PAL, room, wait = 0, changes = false, strokes = STROKES) {
  const live = root.querySelector('.live'), bloom = root.querySelector('.bloom');
  const A = live.getContext('2d'), B = bloom.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, any = n => Math.floor(Math.random() * n);
  let art, now = 0, next = 1;            // palette on the canvas, palette arriving
  let queue = [], at = 0, spent = 0;     // strokes still to be painted, points painted of the first one, seconds spent on it
  // a change of colour: 'rest' -> 'mix' (the painting is repeated, unseen, on a second layer) -> 'fade' (that layer appears)
  let phase = 'rest', ready = 0, step = 0, timer = 0, dropped = false;
  let seen = false, mine = null, wet = 0, raf = 0, last = 0;

  const wipe = x => x.clearRect(0, 0, art.w, art.h);
  const fit = (c, x) => {
    const d = Math.min(devicePixelRatio || 1, SHARP); c.width = art.w * d; c.height = art.h * d;
    x.setTransform(d, 0, 0, d, 0, 0); x.lineCap = x.lineJoin = 'round';
  };
  const both = (s, a, b) => { art.draw(A, s, now, a, b); if (phase === 'fade') art.draw(B, s, next, a, b); };

  const dot = () => { // the pointer is simply a drop of the colour it will paint
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26"><circle cx="13" cy="13" r="10" fill="${PAL[phase === 'fade' ? next : now][wet]}" stroke="#fff" stroke-width="2.5"/></svg>`;
    live.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 13 13, crosshair`;
  };
  const dip = () => { wet = art.color(); dot(); };

  /* ---- colour changes. The fade itself is a plain change of opacity, which costs next to nothing ---- */
  const show = (c, opacity, seconds) => { c.style.transition = seconds ? `opacity ${seconds}s ease-in-out` : 'none'; c.style.opacity = opacity; };
  const calm = (rest = REST) => { // back to one layer, and give the memory of the second one back
    clearTimeout(timer); timer = 0; phase = 'rest'; ready = step = 0; dropped = false;
    show(bloom, 0); show(live, 1); bloom.width = bloom.height = 0;
    if (changes && seen && !still && !queue.length) timer = setTimeout(() => { phase = 'mix'; wake(); }, rest * 1000);
  };
  const settle = () => { // the new colours become the painting
    if (phase === 'fade') { wipe(A); A.drawImage(bloom, 0, 0, art.w, art.h); now = next; next = (next + 1) % PAL.length; }
    calm(); dot();
  };
  const mix = () => {
    if (!ready && !step) {
      const old = art.strokes.filter(s => s.live).slice(0, -KEEP);
      if (old.length) { art.strokes = art.strokes.filter(s => !old.includes(s)); dropped = true; }
      fit(bloom, B);
    }
    const until = performance.now() + 4;
    for (;;) {
      const s = art.strokes[ready]; if (!s) break;
      const half = s === queue[0] && at, end = half ? at : s.pts.length; if (!step) step = 1;
      if (step >= end) { if (half) break; ready++; step = 0; continue; }
      if (performance.now() > until) return;
      const to = Math.min(end, step + 25); art.draw(B, s, next, step, to); step = to;
    }
    phase = 'fade'; dot(); bloom.offsetWidth; show(bloom, 1, FADE);
    timer = setTimeout(() => { if (!dropped) return settle(); show(live, 0, 1.5); timer = setTimeout(settle, 1600); }, FADE * 1000 + 100);
  };

  const paint = dt => {
    const s = queue[0]; if (!at) { at = 1; spent = 0; art.strokes.push(s); }
    spent += dt * PACE;
    const long = s.width > .1 ? 2.6 : s.width > .03 ? 2 : 1.7, p = Math.min(1, spent / long);
    const to = Math.max(at, Math.ceil((p - Math.sin(2 * Math.PI * p) / (2 * Math.PI) * .85) * s.pts.length)); // sets off and lands softly
    if (to > at) { both(s, at, to); at = to; }
    if (p === 1) { queue.shift(); at = 0; }
  };
  const frame = t => { // runs only while something is being painted or mixed
    raf = 0; const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (mine || !seen) return;
    if (queue.length) paint(dt);
    if (changes && seen && !still && !queue.length && phase === 'rest' && !timer) calm(2); // the painting has just been finished
    if (phase === 'mix') mix();
    if (queue.length || phase === 'mix') raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const cutShort = () => { if (at) { const s = queue.shift(); s.n = s.pts.length; s.pts = s.pts.slice(0, at); at = 0; } };

  const begin = () => {
    art = new Brush(PAL, Math.random() * 2 ** 32); now = any(PAL.length); next = (now + 1) % PAL.length;
    art.w = live.clientWidth; art.h = live.clientHeight; fit(live, A); at = 0; mine = null; queue = art.compose(room(art), strokes); calm(); dip();
    if (still) { art.strokes = queue; queue = []; for (const s of art.strokes) art.draw(A, s, now, 1, 1e9); }
    wake();
  };

  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]).then(() => {
    root.querySelector('#again')?.addEventListener('click', begin);
    new IntersectionObserver(([e]) => { // out of sight: nothing runs, nothing is composited, and the second layer is gone
      if (e.isIntersecting === seen) return;
      seen = e.isIntersecting; live.style.visibility = bloom.style.visibility = seen ? 'visible' : 'hidden';
      if (art) { settle(); if (seen) wake(); } else if (seen && !wait) begin();
    }).observe(root);
    if (wait) { // count from when half of it is on screen; scrolling away again starts the count over
      let count = 0; const arrival = new IntersectionObserver(([e]) => {
        clearTimeout(count); if (e.isIntersecting) count = setTimeout(() => { arrival.disconnect(); begin(); }, wait * 1000);
      }, { threshold: .5 }); arrival.observe(root);
    }
    let w0 = live.clientWidth;
    addEventListener('resize', () => { // phones fire this while scrolling: only react to width
      if (live.clientWidth === w0) return;
      w0 = live.clientWidth; if (!art) return;
      if (phase === 'fade') { now = next; next = (next + 1) % PAL.length; phase = 'rest'; }
      cutShort(); art.strokes.push(...queue); queue = [];
      art.w = live.clientWidth; art.h = live.clientHeight; fit(live, A); calm(); for (const s of art.strokes) art.draw(A, s, now, 1, 1e9);
    });
    const part = e => { const r = live.getBoundingClientRect(); return [(e.clientX - r.left) / art.w, (e.clientY - r.top) / art.h]; };
    live.addEventListener('pointerdown', e => {
      if (e.button || !art) return;
      cutShort(); ready = step = 0;                      // the painting is changing: a mix under way starts again
      mine = art.load(art.between(.04, .11), wet, (wet + 1 + any(5)) % 6, true); mine.live = true;
      mine.hairs.forEach(h => { h.start = 0; });
      mine.pts.push(part(e)); art.strokes.push(mine);
      try { live.setPointerCapture(e.pointerId); } catch {}
    });
    live.addEventListener('pointermove', e => {
      if (!mine) return;
      const p = part(e), q = mine.pts.at(-1);
      if (Math.hypot((p[0] - q[0]) * art.w, (p[1] - q[1]) * art.h) < 5) return;
      mine.pts.push(p); both(mine, mine.pts.length - 1, mine.pts.length);
    });
    for (const t of ['pointerup', 'pointercancel']) live.addEventListener(t, () => { if (!mine) return;
      mine = null; dip(); wake();
      const theirs = art.strokes.filter(s => s.live); // what is painted stays; only the list behind it is kept short
      if (!changes && theirs.length > KEEP) art.strokes.splice(art.strokes.indexOf(theirs[0]), 1);
    });
  });
}

{
  // the name arrives letter by letter
  const title = document.getElementById('title'), nav = document.querySelector('.hero nav'), foot = document.querySelector('.contact'), end = foot.querySelector('h2');
  let i = 0;
  title.replaceChildren(...title.textContent.split(' ').flatMap((word, k) => {
    const w = document.createElement('span'); w.ariaHidden = 'true';
    for (const l of word) { const c = document.createElement('span'); c.textContent = l; c.style.setProperty('--i', i++); w.append(c); }
    return k ? [' ', w] : [w];
  }));
  // how far down the paint may reach: just over the tops of the letters. In the opening it also leaves the menu clear
  easel(document.querySelector('.hero'), PALETTES, art => ({ floor: (title.offsetTop + title.offsetHeight * .24) / art.h, menuX: (nav.offsetLeft - 10) / art.w, menuY: nav.offsetHeight / art.h }), 0, true);
  easel(foot, NIGHT, art => {
    const pad = parseFloat(getComputedStyle(end).paddingTop), above = -foot.querySelector('.live').offsetTop; // the canvas starts above the section
    const room = { floor: (end.offsetTop + above + pad + (end.offsetHeight - pad) * .26) / art.h, menuX: 9, menuY: 0 };
    if (matchMedia('(max-width:640px)').matches) room.top = (above + Math.max(0, foot.offsetHeight - innerHeight)) / art.h; // what shows once scrolled to the end
    return room;
  }, 1, false, STROKES_CONTACT);
}
