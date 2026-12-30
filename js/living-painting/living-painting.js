/* A canvas that paints itself, stroke by stroke, and that visitors can paint on.

   There are two layers, one over the other. "live" holds the painting. When the colours change, the same strokes are
   repeated on "bloom" in the next palette, a little at a time while nobody can see it, and then that layer fades in. */

import { prefersCalm, clamp } from '../browser.js';
import { Brush } from './brush.js';

const PACE = 1; // how quickly the painting paints itself: 2 is twice as fast, 0.5 half as fast
const FADE = 9; // seconds for one palette to turn into the next
const REST = 6; // seconds of calm between two changes of colour
const FIRST_REST = 2; // seconds between the last stroke and the first change
const KEEP = 40; // strokes by visitors that are kept; older ones go at the next change of colour
const SHARPNESS = 1.5; // canvas pixels per screen pixel, at most. 2 is sharper and nearly twice the work
const VISITOR_STROKE = [0.04, 0.11]; // thinnest and widest, as part of the height of the canvas
const MIXING_TIME = 4; // milliseconds per frame that repeating the strokes may take
const NEVER = Infinity;

const randomInt = max => Math.floor(Math.random() * max);

/** Seconds a stroke takes. Broader ones are slower, as they would be by hand. */
const durationOf = stroke => (stroke.width > 0.1 ? 2.6 : stroke.width > 0.03 ? 2 : 1.7);

/** Turns time into distance (both 0 to 1), so that a stroke sets off and lands softly. */
const gently = t => t - (Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 0.85;

/**
 * @param {HTMLElement} root holds the two canvases, .live and .bloom
 * @param {object} options
 * @param {string[][]} options.palettes
 * @param {number} options.strokes how many strokes it makes before it stops
 * @param {(size: {width: number, height: number}) => object} options.room where the paint may go, see Brush.misfit
 * @param {number} [options.delay] seconds between half of it being on screen and the first stroke
 * @param {boolean} [options.changesColour] whether the colours start to change once it is finished
 * @returns {{ restart: () => void }}
 */
export function livingPainting(root, { palettes, strokes, room, delay = 0, changesColour = false }) {
  const live = root.querySelector('.live');
  const bloom = root.querySelector('.bloom');
  const liveContext = live.getContext('2d');
  const bloomContext = bloom.getContext('2d');
  const isStill = prefersCalm.matches;

  let brush = null;
  let isOnScreen = false;
  let frameRequest = 0;
  let lastFrame = 0;

  // the painting
  let palette = 0;
  let nextPalette = 1;
  let waiting = []; // strokes still to be painted; the first one is being painted
  let pointsPainted = 0; // of that first one
  let secondsSpent = 0;

  // a change of colour goes through three phases: 'rest', 'mix' (repeating the strokes) and 'fade'
  let phase = 'rest';
  let timer = 0;
  let strokesMixed = 0;
  let pointsMixed = 0; // of the next stroke
  let hasDroppedStrokes = false; // old strokes were left out, so the old layer has to fade out as well

  // the visitor
  let visitorStroke = null; // while the mouse button is down
  let visitorColour = 0;

  /* ---- the canvases ---- */

  const clear = context => context.clearRect(0, 0, brush.width, brush.height);

  const fit = (canvas, context) => {
    const density = Math.min(devicePixelRatio || 1, SHARPNESS);
    canvas.width = brush.width * density;
    canvas.height = brush.height * density;
    context.setTransform(density, 0, 0, density, 0, 0);
    context.lineCap = context.lineJoin = 'round';
  };

  const measure = () => {
    brush.width = live.clientWidth;
    brush.height = live.clientHeight;
    fit(live, liveContext);
  };

  const setOpacity = (canvas, opacity, seconds = 0) => {
    canvas.style.transition = seconds ? `opacity ${seconds}s ease-in-out` : 'none';
    canvas.style.opacity = opacity;
  };

  /** Draws on the painting, and on the layer that is fading in, so that the two stay the same. */
  const draw = (stroke, from, to) => {
    brush.draw(liveContext, stroke, palette, from, to);
    if (phase === 'fade') brush.draw(bloomContext, stroke, nextPalette, from, to);
  };

  const drawWhole = stroke => brush.draw(liveContext, stroke, palette, 1, NEVER);

  /* ---- changing colour ---- */

  const usePalette = next => {
    palette = next;
    nextPalette = (next + 1) % palettes.length;
  };

  /** Back to one layer, giving back the memory of the second one. The next change follows after `seconds`. */
  const rest = (seconds = REST) => {
    clearTimeout(timer);
    timer = 0;
    phase = 'rest';
    strokesMixed = pointsMixed = 0;
    hasDroppedStrokes = false;
    setOpacity(bloom, 0);
    setOpacity(live, 1);
    bloom.width = bloom.height = 0;
    if (!changesColour || !isOnScreen || isStill || waiting.length) return;
    timer = setTimeout(() => {
      phase = 'mix';
      wake();
    }, seconds * 1000);
  };

  /** The layer that faded in becomes the painting. */
  const settle = () => {
    if (phase === 'fade') {
      clear(liveContext);
      liveContext.drawImage(bloom, 0, 0, brush.width, brush.height);
      usePalette(nextPalette);
    }
    rest();
  };

  const forgetOldStrokes = () => {
    const old = brush.strokes.filter(stroke => stroke.isByVisitor).slice(0, -KEEP);
    if (!old.length) return;
    brush.strokes = brush.strokes.filter(stroke => !old.includes(stroke));
    hasDroppedStrokes = true;
  };

  const fadeIn = () => {
    phase = 'fade';
    bloom.offsetWidth; // makes the browser notice the starting point of the fade
    setOpacity(bloom, 1, FADE);
    timer = setTimeout(
      () => {
        if (!hasDroppedStrokes) return settle();
        setOpacity(live, 0, 1.5);
        timer = setTimeout(settle, 1600);
      },
      FADE * 1000 + 100,
    );
  };

  /** Repeats some more of the strokes in the next palette, for as long as one frame allows. */
  const mix = () => {
    if (!strokesMixed && !pointsMixed) {
      forgetOldStrokes();
      fit(bloom, bloomContext);
    }
    const deadline = performance.now() + MIXING_TIME;
    while (strokesMixed < brush.strokes.length) {
      const stroke = brush.strokes[strokesMixed];
      const isUnfinished = stroke === waiting[0] && pointsPainted > 0;
      const end = isUnfinished ? pointsPainted : stroke.points.length;
      if (!pointsMixed) pointsMixed = 1;
      if (pointsMixed >= end) {
        if (isUnfinished) break;
        strokesMixed++;
        pointsMixed = 0;
        continue;
      }
      if (performance.now() > deadline) return;
      const to = Math.min(end, pointsMixed + 25);
      brush.draw(bloomContext, stroke, nextPalette, pointsMixed, to);
      pointsMixed = to;
    }
    fadeIn();
  };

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
      draw(stroke, pointsPainted, to);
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
    brush = new Brush(palettes, Math.random() * 2 ** 32);
    usePalette(randomInt(palettes.length));
    measure();
    pointsPainted = 0;
    visitorStroke = null;
    waiting = brush.compose(room(brush), strokes);
    rest();
    visitorColour = brush.randomColour();
    if (isStill) {
      brush.strokes = waiting;
      waiting = [];
      brush.strokes.forEach(drawWhole);
    }
    wake();
  };

  /* ---- time: frames are only asked for while something is being painted or mixed ---- */

  const frame = time => {
    frameRequest = 0;
    const seconds = Math.min(0.05, (time - lastFrame) / 1000);
    lastFrame = time;
    if (visitorStroke || !isOnScreen) return;
    if (waiting.length) paint(seconds);
    const hasJustFinished = !waiting.length && phase === 'rest' && !timer;
    if (hasJustFinished && changesColour && !isStill) rest(FIRST_REST);
    if (phase === 'mix') mix();
    if (waiting.length || phase === 'mix') frameRequest = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (frameRequest) return;
    lastFrame = performance.now();
    frameRequest = requestAnimationFrame(frame);
  };

  /* ---- what happens around it ---- */

  /** Out of sight nothing runs, and the second layer is gone. */
  const watchVisibility = () => {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === isOnScreen) return;
      isOnScreen = entry.isIntersecting;
      live.style.visibility = bloom.style.visibility = isOnScreen ? 'visible' : 'hidden';
      if (brush) {
        settle();
        if (isOnScreen) wake();
      } else if (isOnScreen && !delay) start();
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
    let width = live.clientWidth;
    addEventListener('resize', () => {
      if (live.clientWidth === width) return;
      width = live.clientWidth;
      if (!brush) return;
      if (phase === 'fade') usePalette(nextPalette);
      cutShort();
      brush.strokes.push(...waiting);
      waiting = [];
      measure();
      rest();
      brush.strokes.forEach(drawWhole);
    });
  };

  const letVisitorsPaint = () => {
    const pointAt = event => {
      const box = live.getBoundingClientRect();
      return [(event.clientX - box.left) / brush.width, (event.clientY - box.top) / brush.height];
    };
    live.addEventListener('pointerdown', event => {
      if (event.button || !brush) return;
      cutShort();
      strokesMixed = pointsMixed = 0; // the painting is changing: a mix under way starts again
      const secondColour = (visitorColour + 1 + randomInt(5)) % 6;
      visitorStroke = brush.load(brush.between(...VISITOR_STROKE), visitorColour, secondColour, true);
      visitorStroke.isByVisitor = true;
      visitorStroke.hairs.forEach(hair => {
        hair.start = 0;
      });
      visitorStroke.points.push(pointAt(event));
      brush.strokes.push(visitorStroke);
      try {
        live.setPointerCapture(event.pointerId);
      } catch {
        // the pointer is already gone; the stroke simply ends at the edge of the canvas
      }
    });
    live.addEventListener('pointermove', event => {
      if (!visitorStroke) return;
      const { points } = visitorStroke;
      const [x, y] = pointAt(event);
      const [lastX, lastY] = points.at(-1);
      if (Math.hypot((x - lastX) * brush.width, (y - lastY) * brush.height) < 5) return;
      points.push([x, y]);
      draw(visitorStroke, points.length - 1, points.length);
    });
    const finish = () => {
      if (!visitorStroke) return;
      visitorStroke = null;
      visitorColour = brush.randomColour();
      wake();
      if (changesColour) return; // there, old strokes go at the next change of colour
      // what is painted stays on the canvas; only the list behind it is kept short
      const byVisitors = brush.strokes.filter(stroke => stroke.isByVisitor);
      if (byVisitors.length > KEEP) brush.strokes.splice(brush.strokes.indexOf(byVisitors[0]), 1);
    };
    live.addEventListener('pointerup', finish);
    live.addEventListener('pointercancel', finish);
  };

  // the letters decide how much room there is, so wait for the fonts, but not for long
  Promise.race([document.fonts.ready, new Promise(done => setTimeout(done, 900))]).then(() => {
    watchVisibility();
    watchSize();
    letVisitorsPaint();
  });

  return { restart: start };
}
