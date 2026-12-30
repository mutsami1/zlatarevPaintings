/* The walk: chosen works, one at a time, on a wall that stands still while the page scrolls by.

   One movement is one painting, however long or strong it is: a swipe on a touch screen or touchpad, or a turn of the
   mouse wheel. With the keyboard or the scrollbar, the position of the page decides, and the painting changes a little past
   halfway to the next one. The change always plays by itself, at the same calm pace.

   The timing of the change is in css/gallery.css (.work), and so is the length of the walk (.walk). */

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
import { listenToSwipes } from './swipe.js';
import { createTrail } from './trail.js';
import { createWheelReader } from './wheel.js';

const SWITCH_AT = 0.55; // of the way to the next painting. More than half, or it could flicker between the two
const GLIDE_IN = 900; // milliseconds to bring the wall into place
const GLIDE_OUT = 1300; // milliseconds down to all paintings
const GLIDE_ON = 800; // milliseconds to what comes before or after the walk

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
    { className: 'label' },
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
 * @param {() => void} gallery.onLeave the visitor wants to see all paintings
 * @param {() => number} gallery.positionOfAll how far to scroll to get there
 */
export function createWalk({ open, isViewerOpen, onViewChange, onLeave, positionOfAll }) {
  const walk = byId('walk');
  const panels = chosenWorks.map(index => createPanel(index, open));
  const last = panels.length - 1;

  let current = -1; // the painting that is up
  let held = null; // a painting that stays up while the page is being moved
  let coloured = -1; // the painting that gave the wall its colour
  let isInView = false;
  let isNear = false; // about to come into view: time to load the pictures
  let glideNumber = 0; // a new glide, or the visitor, ends the one before

  let input = ''; // what moved the page last: 'touch', 'wheel', or '' for anything else
  let isFingerDown = false;
  let isRolling = false; // the page is moving because of a finger or the wheel, or still rolling on after it
  let rollingTimer = 0;
  let handledEvent = null; // the last wheel event that has been dealt with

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

  /** The wall fills the screen and stands still. */
  const isInPlace = () => {
    const { top, bottom } = walk.getBoundingClientRect();
    return top <= 1 && bottom >= wall.offsetHeight - 1;
  };

  const showByScrolling = top => {
    const progress = clamp(-top / stepLength(), 0, last);
    if (held !== null) show(held);
    else if (input && current >= 0) {
      // only steps change the painting. Coming from above it is the first one, from below the last
      if (!isInPlace()) show(top > 0 ? 0 : last);
    } else if (current < 0 || Math.abs(progress - current) > SWITCH_AT) show(Math.round(progress));
  };

  /** Looks at how far the page is scrolled, and shows what belongs there. */
  const update = () => {
    const { top, bottom } = walk.getBoundingClientRect();
    showByScrolling(top);
    wall.classList.toggle('in-place', isInPlace());
    stopRolling();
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

  /* ---- one movement, one painting ---- */

  /** A page that rolls on after a movement stops at the wall, or it would roll past the paintings. */
  const stopRolling = () => {
    if (!isRolling || isFingerDown || isViewerOpen()) return;
    clearTimeout(rollingTimer);
    rollingTimer = setTimeout(() => {
      isRolling = false;
    }, 200);
    if (held !== null || !isInPlace()) return;
    const target = positionOf(current);
    if (Math.abs(target - scrollY) > 1) jumpTo(target);
    if (input === 'touch') endTouchRolling(target);
  };

  /** Phones keep rolling whatever the page does, unless there is nothing to scroll for a moment. */
  const endTouchRolling = target => {
    isRolling = false;
    const page = document.documentElement;
    page.style.overflow = 'hidden';
    jumpTo(target);
    setTimeout(() => {
      page.style.overflow = '';
    }, 80);
  };

  const listenToFingers = () => {
    const count = ({ touches }) => {
      isFingerDown = touches.length > 0;
      update();
    };
    addEventListener(
      'touchstart',
      () => {
        input = 'touch';
        isFingerDown = true;
        isRolling = false;
      },
      { passive: true },
    );
    addEventListener(
      'touchmove',
      event => {
        if (event.defaultPrevented) return; // a swipe on the wall
        letGo();
        isRolling = true;
      },
      { passive: true },
    );
    addEventListener('touchend', count, { passive: true });
    addEventListener('touchcancel', count, { passive: true });
    listenToSwipes(wall, { isActive: isInPlace, onSwipe: step });
  };

  const wheel = createWheelReader();

  /** The step out of the walk: the rest of the movement must not carry the page on, past the place it glides to. */
  const ignoreRest = event => {
    handledEvent = event;
    if (!wheel.pass(event)) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    removeEventListener('wheel', ignoreRest, { capture: true });
    letGo();
  };

  const listenToWheel = () => {
    const isSideways = ({ deltaX, deltaY }) => Math.abs(deltaX) > Math.abs(deltaY);
    walk.addEventListener(
      'wheel',
      event => {
        // with ctrl it is zooming, also when two fingers do it on a touchpad
        if (event === handledEvent || event.ctrlKey || isSideways(event) || isViewerOpen() || !isInPlace()) return;
        if (event.cancelable) event.preventDefault(); // if not, the page moves, and stopRolling brings it back
        handledEvent = event;
        input = 'wheel';
        const direction = wheel.step(event);
        if (direction) step(direction);
      },
      { passive: false },
    );
    addEventListener(
      'wheel',
      event => {
        if (event.ctrlKey || isSideways(event)) return;
        input = 'wheel';
        isRolling = true;
        if (event !== handledEvent && wheel.pass(event)) letGo();
      },
      { passive: true },
    );
  };

  /** Everything else that moves the page: the position decides again. */
  const listenToOthers = () => {
    addEventListener('keydown', ({ key, target }) => {
      const isPressingButton = key === ' ' && target.closest('button');
      if (!/^(Arrow|Page|Home|End| )/.test(key) || isPressingButton) return;
      input = '';
      isRolling = false;
      letGo();
    });
    addEventListener('pointerdown', ({ pointerType, clientX }) => {
      if (pointerType !== 'mouse') return;
      isRolling = false;
      if (clientX >= document.documentElement.clientWidth) input = ''; // the scrollbar
    });
  };

  /** One painting on or back. Before the first and after the last, the page moves on. */
  const step = async direction => {
    letGo();
    const stop = current + direction;
    if (stop >= 0 && stop <= last) {
      jumpTo(positionOf(stop));
      show(stop);
      return update();
    }
    jumpTo(positionOf(current)); // the very start or end of the walk: from here the wall moves with the page
    const target = stop < 0 ? scrollY + byId('paintings').getBoundingClientRect().top : positionOfAll();
    if (prefersCalm.matches) return jumpTo(target);
    held = current;
    if (input === 'wheel') addEventListener('wheel', ignoreRest, { passive: false, capture: true });
    if (await glideTo(target, GLIDE_ON)) letGo();
  };

  /* ---- going somewhere from the trail ---- */

  /** Moves the page gently. Gives false if the visitor started scrolling in the meantime. */
  const glideTo = (target, duration) => {
    const number = ++glideNumber;
    const from = scrollY;
    const startTime = performance.now();
    return new Promise(done => {
      const frame = time => {
        if (number !== glideNumber) return done(false);
        const progress = clamp((time - startTime) / duration);
        jumpTo(from + (target - from) * easeInOut(progress));
        if (progress < 1) requestAnimationFrame(frame);
        else done(true);
      };
      requestAnimationFrame(frame);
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
    show(stop);
    update();
  };

  /** Down to all paintings. The one that is up stays up, and leaves with the wall. */
  const leave = async () => {
    letGo();
    onLeave();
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

  listenToFingers();
  listenToWheel();
  listenToOthers();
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
