/* Each section is brushed over the last one in broad, soft-ended sweeps of paint: two colours go ahead, and the colour of
   the section follows and covers them */

import { clamp, onScroll } from '../browser.js';

const SVG = 'http://www.w3.org/2000/svg';

/** The two colours that go ahead of each section. */
const COLOURS_AHEAD = {
  paintings: ['#f2b632', '#2895b3'],
  statement: ['#2895b3', '#e2562a'],
  about: ['#e1b3cd', '#f08a3a'],
  contact: ['#e2562a', '#f2b632'],
};

/** For each of the three sweeps: its height, and how far it stays behind the first. */
const HEIGHTS = [0.6, 0.8, 1];
const DELAYS = [0, 0.2, 0.42];
const SECTION_SWEEP = 2; // the last one, in the colour of the section itself

const soften = t => t * t * (3 - 2 * t);
const round = value => value.toFixed(1);

function createSvg(tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/** The front of a sweep: where it starts, and its two curves, rounded over the top and easing out at the foot. */
function frontOf(sweep, progress, width, height) {
  const h = height * HEIGHTS[sweep];
  const y = height - h;
  const nose = h * 1.05;
  const foot = h * 0.75;
  const x = soften(progress) * (width * 1.5 + height * 2) - width * DELAYS[sweep] - height * 1.9;
  return {
    start: [x, y],
    over: [x + nose * 0.62, y, x + nose * 0.92, y + h * 0.26, x + nose, y + h * 0.55],
    under: [x + nose * 1.07, y + h * 0.82, x + nose + foot * 0.4, height, x + nose + foot, height],
  };
}

function createSweep(section, number) {
  const svg = createSvg('svg', { class: 'edge', 'aria-hidden': 'true' });
  const isMirrored = number % 2 === 1; // there and back
  if (isMirrored) svg.style.transform = 'scaleX(-1)';

  // the weave of the canvas, for sections that have it: css/base.css gives it a colour
  const pattern = createSvg('pattern', { id: `weave-${number}`, width: 4, height: 4, patternUnits: 'userSpaceOnUse' });
  pattern.append(createSvg('rect', { width: 4, height: 1 }), createSvg('rect', { width: 1, height: 4 }));

  const paths = COLOURS_AHEAD[section.id].map(colour => createSvg('path', { fill: colour }));
  const ownPath = createSvg('path', {}); // coloured in the css of the section
  const weavePath = createSvg('path', { fill: `url(#${pattern.id})` });
  paths.push(ownPath);
  svg.append(pattern, ...paths, weavePath);
  section.prepend(svg);

  const canvases = section.querySelectorAll('canvas');
  let drawn = '';

  /** A painting in the section is only seen where the colour of the section has already been laid. */
  const trimCanvases = (progress, width, height) => {
    let clip = 'none';
    if (progress === 0) clip = `inset(${round(height)}px 0 0 0)`;
    else if (progress < 1) {
      const { start, over, under } = frontOf(SECTION_SWEEP, progress, width, height);
      const mirror = x => round(isMirrored ? width - x : x);
      const points = list => list.map((value, i) => (i % 2 ? round(value) : mirror(value))).join(' ');
      const left = mirror(-3 * width);
      const right = mirror(4 * width);
      const bottom = height + section.offsetHeight;
      clip =
        `path("M${left} ${round(start[1])}L${points(start)}C${points(over)}C${points(under)}` +
        `L${right} ${round(height)}L${right} ${bottom}L${left} ${bottom}z")`;
    }
    for (const canvas of canvases) canvas.style.clipPath = clip;
  };

  const draw = progress => {
    const width = svg.clientWidth;
    const height = svg.clientHeight;
    const state = `${progress.toFixed(4)} ${width} ${height}`;
    if (state === drawn) return;
    drawn = state;

    // the threads meet those of the section: counted from its top edge, which the sweep overlaps by one pixel
    const threadsY = svg.getBoundingClientRect().height - 1;
    pattern.setAttribute('patternTransform', `translate(${isMirrored ? width - 1 : 0} ${threadsY})`);
    if (canvases.length) trimCanvases(progress, width, height);

    paths.forEach((path, sweep) => {
      if (!progress) return path.setAttribute('d', '');
      const { start, over, under } = frontOf(sweep, progress, width, height);
      const points = list => list.map(round).join(' ');
      path.setAttribute(
        'd',
        `M${round(-3 * width)} ${round(height)}V${round(start[1])}H${round(start[0])}C${points(over)}C${points(under)}z`,
      );
    });
    weavePath.setAttribute('d', ownPath.getAttribute('d'));
  };

  return { section, draw };
}

export function startSweeps() {
  const sections = document.querySelectorAll('.wall, .statement, .about, .contact');
  const sweeps = [...sections].map(createSweep);
  onScroll(() => {
    const leftToScroll = document.documentElement.scrollHeight - innerHeight - scrollY;
    for (const { section, draw } of sweeps) {
      const { top } = section.getBoundingClientRect();
      // the last section may stop lower on the screen, so its sweep has to finish sooner
      const distance = Math.min(innerHeight * 0.68, innerHeight - top + leftToScroll);
      draw(clamp((innerHeight - top) / distance));
    }
  });
}
