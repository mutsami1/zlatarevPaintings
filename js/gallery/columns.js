/* All paintings, in columns that move slowly past each other: up, down, up. The column under the mouse stands still.
   The big button lays every painting out once instead, to scroll through. */

import { prefersCalm, isPhone, byId, element, jumpTo } from '../browser.js';
import { works, titleOf, detailsOf, descriptionOf, setProportions, colourWall } from './paintings.js';

const SPEED = 16; // of the columns, in pixels a second
const FIRST_POSITIONS = [0.12, 0.45, 0.3]; // where each column starts, as part of its length, so that no rows form
const SPACE_ABOVE = 28; // pixels left above the heading when the page goes there
const FEW = 4; // with fewer paintings per column than this, every column shows all of them

/**
 * @param {object} gallery
 * @param {(index: number, picture: HTMLImageElement) => void} gallery.open shows a painting in full view
 * @param {() => boolean} gallery.isViewerBusy whether the full view is open or closing
 * @param {() => boolean} gallery.isWalkInView whether the walk decides the colour of the wall
 */
export function createColumns({ open, isViewerBusy, isWalkInView }) {
  const box = byId('columns');
  const button = byId('more');

  let columns = []; // the moving ones; empty while everything is shown
  let isShowingAll = false;
  let pointedCard = null;
  let middleWork = -1; // the painting that crosses the middle, which gives the wall its colour
  let mouse = null;
  let isOnScreen = false;
  let frameRequest = 0;
  let lastFrame = 0;

  /* ---- building ---- */

  const createCard = (index, isRepeat = false) => {
    const work = works[index];
    const picture = element('img', {
      loading: 'lazy', // has to come before src
      src: work.small,
      alt: isRepeat ? '' : descriptionOf(work),
      decoding: 'async',
      draggable: false,
    });
    const caption = element('span', {}, element('b', { textContent: titleOf(work) }), detailsOf(work));
    const card = element(
      'button',
      { type: 'button', ariaLabel: `Open ${titleOf(work)} in full view` },
      picture,
      caption,
    );
    setProportions(card, work);
    card.dataset.index = index;
    card.onclick = () => open(index, picture);
    if (isRepeat) {
      card.tabIndex = -1;
      card.ariaHidden = 'true';
    }
    return card;
  };

  const createColumn = () => element('div', { className: 'column' });

  /** Every painting once, each in the column that is shortest so far. */
  const buildAll = count => {
    columns = [];
    const lanes = Array.from({ length: count }, () => ({ column: createColumn(), length: 0 }));
    works.forEach((work, index) => {
      const shortest = lanes.reduce((a, b) => (b.length < a.length ? b : a));
      shortest.column.append(createCard(index));
      shortest.length += work.h / work.w;
    });
    box.replaceChildren(...lanes.map(lane => lane.column));
  };

  /** Columns without an end: the same set of paintings is repeated until it fills more than the screen. */
  const buildMoving = count => {
    const everyIndex = [...works.keys()];
    const isPlenty = works.length >= count * FEW;
    const width = (box.clientWidth || innerWidth) / count;

    columns = Array.from({ length: count }, (_, number) => {
      const own = isPlenty
        ? everyIndex.filter(index => index % count === number)
        : everyIndex.map(index => (index + Math.round((number * works.length) / count)) % works.length);
      const length = own.reduce((sum, index) => sum + (width * works[index].h) / works[index].w, 0);
      const sets = prefersCalm.matches ? 1 : Math.ceil((innerHeight * 1.3) / length) + 1;
      const node = createColumn();
      for (let set = 0; set < sets; set++) {
        const isRepeat = set > 0 || (!isPlenty && number > 0);
        own.forEach(index => node.append(createCard(index, isRepeat)));
      }
      return { node, size: own.length, direction: number % 2 ? 1 : -1, y: 0, speed: 0, isHeld: false, lap: 0 };
    });
    box.replaceChildren(...columns.map(column => column.node));
    measure();
    columns.forEach((column, number) => {
      column.y = -column.lap * FIRST_POSITIONS[number];
    });
    place();
  };

  const build = () => {
    const count = isPhone.matches ? 2 : 3;
    box.classList.toggle('still', isShowingAll);
    if (isShowingAll) buildAll(count);
    else buildMoving(count);
  };

  /* ---- moving ---- */

  /** One lap is the length of one set of paintings. After it, the column looks the same again. */
  const measure = () => {
    for (const column of columns) {
      const cards = column.node.children;
      const before = column.lap;
      column.lap = cards.length > column.size ? cards[column.size].offsetTop - cards[0].offsetTop : 0;
      if (before) column.y *= column.lap / before;
    }
  };

  const colourByMiddle = () => {
    if (pointedCard || isWalkInView() || !columns.length) return;
    const { node, y } = columns[1];
    const middle = box.clientHeight / 2 - y;
    const card = [...node.children].find(each => each.offsetTop + each.offsetHeight > middle);
    if (!card || +card.dataset.index === middleWork) return;
    middleWork = +card.dataset.index;
    colourWall(works[middleWork]);
  };

  const place = () => {
    for (const column of columns) {
      if (column.lap) {
        while (column.y <= -column.lap) column.y += column.lap;
        while (column.y > 0) column.y -= column.lap;
      }
      column.node.style.transform = `translate3d(0,${column.y.toFixed(2)}px,0)`;
    }
    colourByMiddle();
  };

  /** Each column stops at once under the mouse and sets off again gently. The others carry on. */
  const frame = time => {
    frameRequest = 0;
    const seconds = Math.min(0.05, (time - lastFrame) / 1000);
    lastFrame = time;
    for (const column of columns) {
      const shouldStop = column.isHeld || isViewerBusy();
      const target = shouldStop ? 0 : SPEED;
      const quickness = shouldStop ? 16 : 1.6;
      column.speed += (target - column.speed) * (1 - Math.exp(-seconds * quickness));
      if (shouldStop && column.speed < 0.4) column.speed = 0;
      column.y += column.direction * column.speed * seconds;
    }
    if (columns.length) place();
    if (isOnScreen) frameRequest = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (frameRequest || prefersCalm.matches) return;
    lastFrame = performance.now();
    frameRequest = requestAnimationFrame(frame);
  };

  /* ---- pointing at a painting ---- */

  /** Stops a column, and gives the wall the colour of one of its paintings. Without either, all is let go. */
  const hold = (node = null, card = null) => {
    for (const column of columns) column.isHeld = column.node === node;
    if (card === pointedCard) return;
    pointedCard = card;
    middleWork = -1;
    if (card) colourWall(works[card.dataset.index]);
  };

  /** Finds what is under the mouse. The paintings also move without it: with the page, and by themselves. */
  const lookUnderMouse = () => {
    if (!mouse) return;
    const { x, y } = mouse;
    const card = document.elementFromPoint(x, y)?.closest('.column button') || null;
    if (isShowingAll) return hold(null, card);
    const area = box.getBoundingClientRect();
    const isInside = y > area.top && y < area.bottom;
    const column =
      isInside &&
      columns.find(({ node }) => {
        const { left, right } = node.getBoundingClientRect();
        return x >= left - 8 && x <= right + 8;
      });
    if (!column) return hold();
    // in the gap between two paintings, the last one still counts
    hold(column.node, card || (column.node.contains(pointedCard) ? pointedCard : null));
  };

  const listen = () => {
    box.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      mouse = { x: event.clientX, y: event.clientY };
      lookUnderMouse();
    });
    box.addEventListener('pointerleave', () => {
      mouse = null;
      hold();
    });
    addEventListener('scroll', lookUnderMouse, { passive: true });

    // reached with the keyboard: stop the column, and bring the painting to the middle
    box.addEventListener('focusin', ({ target }) => {
      if (isShowingAll || isViewerBusy() || !target.matches(':focus-visible')) return;
      box.scrollTop = 0;
      const column = columns.find(({ node }) => node.contains(target));
      hold(column.node, target);
      column.y = box.clientHeight / 2 - target.offsetTop - target.offsetHeight / 2;
      place();
    });
    box.addEventListener('focusout', () => hold());

    let width = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth === width) return;
      width = innerWidth;
      if (isShowingAll) return;
      measure();
      place();
    });
    isPhone.addEventListener('change', build);
  };

  /* ---- everything, or the moving columns ---- */

  /** Where the page has to be scrolled to for the heading to stand at the top of the screen. */
  const position = () => {
    const heading = document.querySelector('.all-head');
    const padding = parseFloat(getComputedStyle(heading).paddingTop);
    return scrollY + heading.getBoundingClientRect().top + padding - SPACE_ABOVE;
  };

  const showAll = shouldShow => {
    if (shouldShow === isShowingAll) return;
    isShowingAll = shouldShow;
    hold();
    build();
    label();
  };

  const label = () => {
    button.textContent = isShowingAll ? 'Show fewer' : `See all ${works.length} paintings`;
    button.ariaExpanded = isShowingAll;
  };

  button.onclick = () => {
    const change = () => {
      showAll(!isShowingAll);
      jumpTo(position()); // from the first painting on, whichever way it goes
    };
    if (document.startViewTransition && !prefersCalm.matches) document.startViewTransition(change);
    else change();
  };

  build();
  label();
  listen();
  new IntersectionObserver(
    ([entry]) => {
      isOnScreen = entry.isIntersecting;
      if (isOnScreen) wake();
    },
    { rootMargin: '100px' },
  ).observe(byId('paintings'));

  return {
    position,
    showAll: () => showAll(true),
    release: () => hold(),
    lookUnderMouse,
    /** Makes sure the wall gets a colour again, even if the same painting is in the middle. */
    forgetColour: () => {
      middleWork = -1;
    },
  };
}
