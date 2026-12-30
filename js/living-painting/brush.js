/* The brush: invents strokes and draws them. It knows nothing about time, the mouse or the page.

   Broad strokes are like acrylic, flat and matte. Everything on top is oil: thick, with ridges that catch the light.
   Points and widths are fractions of the canvas (0 to 1), so strokes survive a change of size. */

import { clamp } from '../browser.js';

const COLOURS = 6; // in every palette
const HAIRS = 64; // in every stroke
const CURVE_STEPS = 200; // small steps that make up one movement of the arm
const ATTEMPTS = 60; // movements tried for each stroke before the best one so far is taken

const hexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

export class Brush {
  /**
   * @param {string[][]} palettes sets of six hex colours
   * @param {number} seed the same seed always gives the same painting
   */
  constructor(palettes, seed) {
    this.palettes = palettes.map(palette => palette.map(hexToRgb));
    this.seed = seed >>> 0;
    this.width = 0; // of the canvas, in css pixels
    this.height = 0;
    this.strokes = [];
  }

  /* ---- chance ---- */

  /** A random number from 0 to 1. This is "mulberry32", a well known small generator that can be repeated. */
  random() {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  between(min, max) {
    return min + this.random() * (max - min);
  }

  randomColour() {
    return Math.floor(this.random() * COLOURS);
  }

  /* ---- making strokes ---- */

  /** Loads the brush: a stroke without a path yet, mixed from two colours (their place in the palette). */
  load(width, firstColour, secondColour, isOil) {
    const hairs = Array.from({ length: HAIRS }, (_, i) => {
      const across = i / (HAIRS - 1) - 0.5; // -0.5 is one side of the brush, 0.5 the other
      const isOuter = Math.abs(across) * 2 > 0.8;
      // the order of these lines decides which random number goes where
      return {
        across: across + this.between(-0.006, 0.006),
        thickness: this.between(0.8, 2.1),
        lightness: isOil ? this.between(-30, 16) : this.between(-13, 11),
        catchesLight: isOil && this.random() < 0.34,
        mix: clamp((across + 0.5) * 1.5 - 0.5 + this.between(-0.3, 0.3)), // 0 is the first colour, 1 the second
        end: isOuter ? this.between(0.45, 1) : this.between(0.74, 1.08), // where it runs dry
        start: this.between(0, 0.03),
      };
    });
    return { width, firstColour, secondColour, hairs, points: [], tints: {}, isByVisitor: false };
  }

  /** The path of one movement of the arm: many short steps, each turned a little further than the last. */
  curve(centreX, centreY, length, angle, bend, wobble) {
    const ratio = this.width / this.height;
    const path = [[0, 0]];
    let direction = angle - bend / 2;
    let x = 0;
    let y = 0;
    for (let i = 1; i <= CURVE_STEPS; i++) {
      direction += bend / CURVE_STEPS + Math.sin((i / CURVE_STEPS) * 7 + wobble * 9) * wobble * 0.05;
      x += (Math.cos(direction) * length) / CURVE_STEPS;
      y += (Math.sin(direction) * length) / CURVE_STEPS;
      path.push([x, y]);
    }
    const [middleX, middleY] = path[CURVE_STEPS / 2];
    return path.map(([px, py]) => [
      centreX + (px - middleX) / Math.max(ratio, 1),
      centreY + (py - middleY) * Math.min(ratio, 1),
    ]);
  }

  /**
   * How far a path goes where it should not: 0 is a perfect fit.
   * `room` says where the paint may go, so that the menu and the big word stay readable:
   *   floor         the paint stays above this height
   *   menuX, menuY  the corner that holds the menu
   *   top           (phones) most of the stroke stays below this height, the part that is on screen
   */
  misfit(path, width, room) {
    const half = width / 2;
    let worst = 0;
    for (const [x, y] of path) {
      if (x < -0.05 || x > 1.05) continue;
      const overMenu = x > room.menuX ? room.menuY - (y - half) : 0;
      worst = Math.max(worst, y + half - room.floor, overMenu);
    }
    if (room.top === undefined) return worst;
    const visible = path.filter(([x, y]) => x > 0 && x < 1 && y > room.top).length / path.length;
    return worst + Math.max(0, 0.8 - visible);
  }

  /** Invents a whole painting: half of the strokes broad, then medium ones, then a few long thin lines. */
  compose(room, count) {
    const scale = Math.min(1, (this.width / this.height) * 0.85); // narrower strokes on narrow screens
    const broad = Math.ceil(count / 2);
    const thin = Math.max(count > 3 ? 1 : 0, Math.floor(count / 6));
    const medium = Math.max(0, count - broad - thin);
    const top = room.top || 0;
    const height = (min, max) => top + (room.floor - top) * this.between(min, max);
    const composition = [];

    const add = (width, makePath, isOil) => {
      let best;
      let leastMisfit = Infinity;
      for (let i = 0; i < ATTEMPTS && leastMisfit > 0; i++) {
        const path = makePath();
        const misfit = this.misfit(path, width, room);
        if (misfit < leastMisfit) {
          leastMisfit = misfit;
          best = path;
        }
      }
      const stroke = this.load(width, this.randomColour(), this.randomColour(), isOil);
      stroke.points = best;
      composition.push(stroke);
    };

    // broad ones are spread over the width of the canvas, painted in any order
    const places = [...Array(broad).keys()].sort(() => this.random() - 0.5);
    for (const place of places) {
      const path = () =>
        this.curve(
          (place + this.between(0.1, 0.9)) / broad,
          height(0.2, 0.8),
          this.between(0.75, 1.5),
          this.between(-0.7, 0.7),
          this.between(-2, 2),
          this.between(0, 1),
        );
      add(this.between(0.15, 0.27) * scale, path, false);
    }
    for (let i = 0; i < medium; i++) {
      const path = () =>
        this.curve(
          this.between(0.05, 0.95),
          height(0.15, 0.85),
          this.between(0.6, 1.3),
          this.between(-3.1, 3.1),
          this.between(-2.6, 2.6),
          this.between(0, 1),
        );
      add(this.between(0.05, 0.11) * scale, path, true);
    }
    for (let i = 0; i < thin; i++) {
      const path = () =>
        this.curve(
          this.between(0.05, 0.95),
          height(0.15, 0.85),
          this.between(0.8, 1.8),
          this.between(-3.1, 3.1),
          this.between(-3.6, 3.6),
          this.between(0, 1),
        );
      add(this.between(0.006, 0.018) * scale, path, true);
    }
    return composition;
  }

  /* ---- drawing ---- */

  /** The colours of every hair of a stroke in one palette: its paint, and the light on it. Worked out once. */
  tint(stroke, palette) {
    if (stroke.tints[palette]) return stroke.tints[palette];
    const first = this.palettes[palette][stroke.firstColour];
    const second = this.palettes[palette][stroke.secondColour];
    const colour = (hair, towardsWhite) => {
      const channels = first.map((value, i) => {
        const mixed = value + (second[i] - value) * hair.mix + hair.lightness;
        return clamp(mixed + (255 - mixed) * towardsWhite, 0, 255) | 0;
      });
      return `rgb(${channels})`;
    };
    stroke.tints[palette] = stroke.hairs.map(hair => ({
      paint: colour(hair, 0),
      light: hair.catchesLight ? colour(hair, 0.42) : '',
    }));
    return stroke.tints[palette];
  }

  /** The piece of a stroke between two of its points, in pixels, with the direction that lies across it. */
  section(stroke, from, to) {
    const { points } = stroke;
    // a visitor's stroke has no known end, so its hairs never run dry
    const total = stroke.isByVisitor ? Infinity : stroke.fullLength || points.length;
    const pixels = i => [points[i][0] * this.width, points[i][1] * this.height];
    const acrossAt = i => {
      if (!points[i - 1] || !points[i]) return null;
      const [x0, y0] = pixels(i - 1);
      const [x1, y1] = pixels(i);
      const length = Math.hypot(x1 - x0, y1 - y0);
      return length ? [-(y1 - y0) / length, (x1 - x0) / length] : null;
    };
    let across = acrossAt(from - 1) || acrossAt(from);
    if (!across) return [];
    const spots = [];
    const add = (i, progress) => {
      const [x, y] = pixels(i);
      spots.push({ progress, x, y, acrossX: across[0], acrossY: across[1] });
    };
    add(from - 1, from / total);
    for (let i = from; i < to; i++) {
      across = acrossAt(i) || across;
      add(i, i / total);
    }
    return spots;
  }

  /** Draws a stroke from one point to another. Every hair is one continuous line. */
  draw(context, stroke, palette, from, to) {
    const start = Math.max(1, from);
    const end = Math.min(to, stroke.points.length);
    if (start >= end) return;
    const spots = this.section(stroke, start, end);
    if (!spots.length) return;
    const half = (stroke.width * this.height) / 2;
    const tints = this.tint(stroke, palette);

    const line = (hair, shiftX, shiftY) => {
      const offset = hair.across * half * 2;
      let isDown = false;
      context.beginPath();
      for (const spot of spots) {
        if (spot.progress < hair.start) continue;
        if (spot.progress > hair.end) break;
        const x = spot.x + spot.acrossX * offset + shiftX;
        const y = spot.y + spot.acrossY * offset + shiftY;
        if (isDown) context.lineTo(x, y);
        else context.moveTo(x, y);
        isDown = true;
      }
      if (isDown) context.stroke();
    };

    stroke.hairs.forEach((hair, i) => {
      const thickness = Math.max(0.7, ((hair.thickness * half * 2) / HAIRS) * 1.25);
      context.strokeStyle = tints[i].paint;
      context.lineWidth = thickness;
      line(hair, 0, 0);
      if (!hair.catchesLight) return;
      // the light comes from the upper left and lies on the ridge of the paint
      context.strokeStyle = tints[i].light;
      context.lineWidth = thickness * 0.4;
      line(hair, -thickness * 0.18, -thickness * 0.3);
    });
  }
}
