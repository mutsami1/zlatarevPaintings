/* A canvas that paints itself, stroke by stroke, and then rests. Visitors can paint on it at any time, with a mouse or a pen. */

import { prefersCalm, clamp } from '../browser.js';
import { Brush } from './brush.js';

const PACE = 1; // how quickly the painting paints itself: 2 is twice as fast, 0.5 half as fast
const KEEP = 40; // strokes by visitors that are remembered, to paint them again at a new size
const SHARPNESS = 1.5; // canvas pixels per screen pixel, at most. 2 is sharper and nearly twice the work
const VISITOR_STROKE = [0.04, 0.11]; // thinnest and widest, as part of the height of the canvas
const NEVER = Infinity;

const randomInt = max => Math.floor(Math.random() * max);

/** Seconds a stroke takes. Broader ones are slower, as they would be by hand. */
const durationOf = stroke => (stroke.width > 0.1 ? 2.6 : stroke.width > 0.03 ? 2 : 1.7);

/** Turns time into distance (both 0 to 1), so that a stroke sets off and lands softly. */
const gently = t => t - (Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 0.85;

/**
 * @param {HTMLElement} root holds the canvas
 * @param {object} options
 * @param {string[][]} options.palettes one of them is chosen each time
 * @param {number} options.strokes how many strokes it makes before it stops
 * @param {(size: {width: number, height: number}) => object} options.room where the paint may go, see Brush.misfit
 * @param {number} [options.delay] seconds between half of it being on screen and the first stroke
 * @returns {{ restart: () => void }}
 */
export function livingPainting(root, { palettes, strokes, room, delay = 0 }) {
  const canvas = root.querySelector('canvas');
  const context = canvas.getContext('2d');
  const isStill = prefersCalm.matches;

  let brush = null;
  let isOnScreen = false;
  let frameRequest = 0;
  let lastFrame = 0;

  // the painting
  let waiting = []; // strokes still to be painted; the first one is being painted
  let pointsPainted = 0; // of that first one
  let secondsSpent = 0;

  // the visitor
  let visitorStroke = null; // while the mouse button is down
  let visitorColour = 0;

  const measure = () => {
    brush.width = canvas.clientWidth;
    brush.height = canvas.clientHeight;
    const density = Math.min(devicePixelRatio || 1, SHARPNESS);
    canvas.width = brush.width * density;
    canvas.height = brush.height * density;
    context.setTransform(density, 0, 0, density, 0, 0);
    context.lineCap = context.lineJoin = 'round';
  };

  const drawWhole = stroke => brush.draw(context, stroke, 1, NEVER);

  /* ---- painting by itself ---- */

  const paint = seconds => {
    const stroke = waiting[0];
    if (!pointsPainted) {
      pointsPainted = 1;
      secondsSpent = 0;
      brush.strokes.push(stroke);
    }
    secondsSpent += seconds * PACE;
    const progress = clamp(secondsSpent / durationOf(stroke));
    const to = Math.max(pointsPainted, Math.ceil(gently(progress) * stroke.points.length));
    if (to > pointsPainted) {
      brush.draw(context, stroke, pointsPainted, to);
      pointsPainted = to;
    }
    if (progress === 1) {
      waiting.shift();
      pointsPainted = 0;
    }
  };

  /** Leaves the stroke that is being painted as it is. */
  const cutShort = () => {
    if (!pointsPainted) return;
    const stroke = waiting.shift();
    stroke.fullLength = stroke.points.length; // so that its hairs still run dry in the same places
    stroke.points = stroke.points.slice(0, pointsPainted);
    pointsPainted = 0;
  };

  const start = () => {
    brush = new Brush(palettes[randomInt(palettes.length)], Math.random() * 2 ** 32);
    measure();
    pointsPainted = 0;
    visitorStroke = null;
    waiting = brush.compose(room(brush), strokes);
    visitorColour = brush.randomColour();
    if (isStill) {
      brush.strokes = waiting;
      waiting = [];
      brush.strokes.forEach(drawWhole);
    }
    wake();
  };

  /* ---- time: frames are only asked for while something is being painted ---- */

  const frame = time => {
    frameRequest = 0;
    const seconds = Math.min(0.05, (time - lastFrame) / 1000);
    lastFrame = time;
    if (!isOnScreen) return;
    if (waiting.length) paint(seconds);
    if (waiting.length) frameRequest = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (frameRequest) return;
    lastFrame = performance.now();
    frameRequest = requestAnimationFrame(frame);
  };

  /* ---- what happens around it ---- */

  /** Out of sight nothing runs. */
  const watchVisibility = () => {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === isOnScreen) return;
      isOnScreen = entry.isIntersecting;
      canvas.style.visibility = isOnScreen ? 'visible' : 'hidden';
      if (!isOnScreen) return;
      if (brush) wake();
      else if (!delay) start();
    }).observe(root);
    if (delay) startAfterDelay();
  };

  /** Counts from when half of it is on screen. Scrolling away again starts the count over. */
  const startAfterDelay = () => {
    let count = 0;
    const arrival = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(count);
        if (!entry.isIntersecting) return;
        count = setTimeout(() => {
          arrival.disconnect();
          start();
        }, delay * 1000);
      },
      { threshold: 0.5 },
    );
    arrival.observe(root);
  };

  /** Paints everything again at the new size. Phones resize while scrolling: only a new width counts. */
  const watchSize = () => {
    let width = canvas.clientWidth;
    addEventListener('resize', () => {
      if (canvas.clientWidth === width) return;
      width = canvas.clientWidth;
      if (!brush) return;
      cutShort();
      brush.strokes.push(...waiting);
      waiting = [];
      measure();
      brush.strokes.forEach(drawWhole);
    });
  };

  const letVisitorsPaint = () => {
    const pointAt = event => {
      const box = canvas.getBoundingClientRect();
      return [(event.clientX - box.left) / brush.width, (event.clientY - box.top) / brush.height];
    };
    canvas.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch') return; // a finger scrolls the page
      if (event.button || !brush) return;
      const secondColour = (visitorColour + 1 + randomInt(5)) % 6;
      visitorStroke = brush.load(brush.between(...VISITOR_STROKE), visitorColour, secondColour, true);
      visitorStroke.isByVisitor = true;
      visitorStroke.hairs.forEach(hair => {
        hair.start = 0;
      });
      visitorStroke.points.push(pointAt(event));
      brush.strokes.push(visitorStroke);
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // the pointer is already gone; the stroke simply ends at the edge of the canvas
      }
    });
    canvas.addEventListener('pointermove', event => {
      if (!visitorStroke) return;
      const { points } = visitorStroke;
      const [x, y] = pointAt(event);
      const [lastX, lastY] = points.at(-1);
      if (Math.hypot((x - lastX) * brush.width, (y - lastY) * brush.height) < 5) return;
      points.push([x, y]);
      brush.draw(context, visitorStroke, points.length - 1, points.length);
    });
    const finish = () => {
      if (!visitorStroke) return;
      visitorStroke = null;
      visitorColour = brush.randomColour();
      // what is painted stays on the canvas; only the list behind it is kept short
      const byVisitors = brush.strokes.filter(stroke => stroke.isByVisitor);
      if (byVisitors.length > KEEP) brush.strokes.splice(brush.strokes.indexOf(byVisitors[0]), 1);
    };
    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
  };

  // the letters decide how much room there is, so wait for the fonts, but not for long
  Promise.race([document.fonts.ready, new Promise(done => setTimeout(done, 900))]).then(() => {
    watchVisibility();
    watchSize();
    letVisitorsPaint();
  });

  return { restart: start };
}
