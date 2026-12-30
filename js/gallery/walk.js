/* The walk: chosen works, one at a time, on a wall that stands still while the page scrolls by.

   Scrolling only decides which painting is up. A little past halfway to the next one, the change plays by itself, always
   at the same calm pace. Its timing is in css/gallery.css (.work), and so is the length of the walk (.walk). */

import { prefersCalm, byId, clamp, element, jumpTo, onScroll } from '../browser.js';
import {
  works,
  chosenWorks,
  titleOf,
  detailsOf,
  descriptionOf,
  emailAbout,
  setProportions,
  colourWall,
} from './paintings.js';
import { createTrail } from './trail.js';

const SWITCH_AT = 0.55; // of the way to the next painting. More than half, or it could flicker between the two
const GLIDE_IN = 900; // milliseconds to bring the wall into place
const GLIDE_OUT = 1300; // milliseconds down to all paintings
const SPACE_ABOVE_ALL = 28; // pixels left above the heading "All paintings"

const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

function createPanel(index, open) {
  const work = works[index];
  const picture = element('img', { alt: descriptionOf(work), decoding: 'async' });
  if (work.tiny) picture.style.backgroundImage = `url("${work.tiny}")`; // until the sharp one is there
  const frame = element(
    'button',
    {
      type: 'button',
      className: 'hang',
      ariaLabel: `Open ${titleOf(work)} in full view`,
      onclick: () => open(index, picture),
    },
    picture,
  );
  const text = element(
    'div',
    {},
    element('h3', { textContent: titleOf(work) }),
    element('p', { textContent: detailsOf(work) }),
    element('a', { className: 'pill', href: emailAbout(work), textContent: 'Ask about this painting' }),
  );
  const node = element('article', { className: 'work' }, frame, text);
  setProportions(node, work);
  return { node, picture, work };
}

/**
 * @param {object} gallery
 * @param {(index: number, picture: HTMLImageElement) => void} gallery.open shows a painting in full view
 * @param {() => boolean} gallery.isViewerOpen
 * @param {() => void} gallery.onViewChange the walk comes into view, or leaves it
 */
export function createWalk({ open, isViewerOpen, onViewChange }) {
  const walk = byId('walk');
  const panels = chosenWorks.map(index => createPanel(index, open));
  const last = panels.length - 1;

  let current = -1; // the painting that is up
  let held = null; // a painting that stays up while the page is being moved
  let coloured = -1; // the painting that gave the wall its colour
  let isInView = false;
  let isNear = false; // about to come into view: time to load the pictures
  let glideNumber = 0; // a new glide, or the visitor, ends the one before

  /* ---- the pictures are loaded one step ahead ---- */

  const load = (...stops) => {
    for (const stop of stops) {
      const panel = panels[stop];
      if (panel && !panel.picture.src) panel.picture.src = panel.work.image;
    }
  };

  const show = stop => {
    if (stop === current) return;
    current = stop;
    panels.forEach(({ node }, i) => {
      node.classList.toggle('up', i === stop);
      node.classList.toggle('past', i < stop);
    });
    trail.show(stop);
    if (isNear) load(stop, stop + 1, stop - 1);
  };

  /* ---- where things are on the page ---- */

  const stepLength = () => (walk.offsetHeight - wall.offsetHeight) / Math.max(1, last);
  const positionOf = stop => scrollY + walk.getBoundingClientRect().top + stop * stepLength();
  const positionOfAll = () => {
    const heading = document.querySelector('.all-head');
    const padding = parseFloat(getComputedStyle(heading).paddingTop);
    return scrollY + heading.getBoundingClientRect().top + padding - SPACE_ABOVE_ALL;
  };

  /** Looks at how far the page is scrolled, and shows what belongs there. */
  const update = () => {
    const { top, bottom } = walk.getBoundingClientRect();
    const progress = clamp(-top / stepLength(), 0, last);
    if (held !== null) show(held);
    else if (current < 0 || Math.abs(progress - current) > SWITCH_AT) show(Math.round(progress));
    trail.setLeaving(bottom < innerHeight * 0.98);

    const isNowInView = bottom > innerHeight * 0.45;
    if (isNowInView !== isInView) {
      isInView = isNowInView;
      coloured = -1;
      onViewChange();
    }
    if (isInView && current !== coloured && !isViewerOpen()) {
      coloured = current;
      colourWall(panels[current].work);
    }
  };

  /* ---- going somewhere from the trail ---- */

  /** Moves the page gently. Gives false if the visitor started scrolling in the meantime. */
  const glideTo = (target, duration) => {
    const number = ++glideNumber;
    const from = scrollY;
    const startTime = performance.now();
    return new Promise(done => {
      const step = time => {
        if (number !== glideNumber) return done(false);
        const progress = clamp((time - startTime) / duration);
        jumpTo(from + (target - from) * easeInOut(progress));
        if (progress < 1) requestAnimationFrame(step);
        else done(true);
      };
      requestAnimationFrame(step);
    });
  };

  const letGo = () => {
    glideNumber++;
    if (held === null) return;
    held = null;
    update();
  };

  /** While the wall stands still the page can jump: only the change of painting is seen. */
  const visit = async stop => {
    letGo();
    load(stop);
    const isWallInPlace = scrollY > positionOf(0) - 4 && scrollY < positionOf(last) + 4;
    if (!isWallInPlace && !prefersCalm.matches) {
      held = stop;
      update();
      if (!(await glideTo(positionOf(stop), GLIDE_IN))) return;
      held = null;
    }
    jumpTo(positionOf(stop));
    update();
  };

  /** Down to all paintings. The one that is up stays up, and leaves with the wall. */
  const leave = async () => {
    letGo();
    if (prefersCalm.matches) return jumpTo(positionOfAll());
    held = current;
    if (scrollY < positionOf(last)) jumpTo(positionOf(last));
    if (await glideTo(positionOfAll(), GLIDE_OUT)) letGo();
  };

  /* ---- start ---- */

  const trail = createTrail(chosenWorks, { visit, prepare: load, leave });
  const wall = element('div', { className: 'room' }, trail.node, ...panels.map(panel => panel.node));
  walk.style.setProperty('--following', last);
  walk.append(wall);

  addEventListener('wheel', letGo, { passive: true });
  addEventListener('touchmove', letGo, { passive: true });
  addEventListener('keydown', ({ key, target }) => {
    const isPressingButton = key === ' ' && target.closest('button');
    if (/^(Arrow|Page|Home|End| )/.test(key) && !isPressingButton) letGo();
  });
  new IntersectionObserver(
    ([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      isNear = true;
      load(current, current + 1);
    },
    { rootMargin: '80%' },
  ).observe(walk);
  onScroll(update);

  return {
    isInView: () => isInView,
    /** Gives the wall the right colour again after the full view changed it. */
    refresh: () => {
      coloured = -1;
      update();
    },
  };
}
