/* Small helpers used all over the site */

/** The visitor asked their device for less movement. */
export const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)');

/** A phone-sized window. The same width is used in the css files. */
export const isPhone = matchMedia('(max-width: 640px)');

export const byId = id => document.getElementById(id);

export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

/** Creates an element: element('b', { className: 'x' }, 'text', otherElement) */
export function element(tag, properties = {}, ...children) {
  const created = Object.assign(document.createElement(tag), properties);
  created.append(...children);
  return created;
}

/** Moves the page at once, without the smooth scrolling set in css. */
export const jumpTo = top => scrollTo({ top, behavior: 'instant' });

/** Runs `update` now, and once per frame while the page is scrolled or resized. */
export function onScroll(update) {
  let queued = false;
  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      update();
    });
  };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  addEventListener('load', request);
  update();
}
