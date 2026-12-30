/* Things that move as you reach them. How they move is in the css, next to the thing itself */

import { byId, clamp, onScroll } from '../browser.js';

const FADING = '.about > div:first-of-type > *, .about h3, .contact h2, .reach';

/** Adds a class once, when the top of something is this far up the screen. */
function whenReached(nodes, className, distance) {
  const observer = new IntersectionObserver(
    entries => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.classList.add(className);
        observer.unobserve(target);
      }
    },
    { rootMargin: `0px 0px -${distance} 0px` },
  );
  nodes.forEach(node => observer.observe(node));
}

/** Texts fade in. The countries come in like a staircase, one from the left, the next from the right. */
export function startArrivals() {
  document.querySelectorAll(FADING).forEach(node => node.classList.add('fade'));
  whenReached(document.querySelectorAll('.about > div, .contact'), 'in', '22%');

  const countries = document.querySelector('.places');
  [...countries.children].forEach((country, i) => {
    country.style.setProperty('--i', i);
    country.style.setProperty('--side', i % 2 ? 1 : -1);
  });
  whenReached([countries], 'arrive', '35%');
}

/** The opening stays behind a little while the page moves on, and the word "Paintings" slides in. */
export function startDrift() {
  const hero = document.querySelector('.hero');
  const title = byId('h-paintings');
  onScroll(() => {
    if (scrollY < innerHeight) hero.style.translate = `0 ${(scrollY * 0.3).toFixed(1)}px`;
    const progress = clamp((innerHeight - title.getBoundingClientRect().top) / innerHeight);
    title.style.translate = `${((1 - progress) * 14).toFixed(2)}vw 0`;
  });
}

/** The arrow that points down is gone after the first bit of scrolling. */
export function startScrollHint() {
  const arrow = byId('down');
  onScroll(() => {
    const opacity = clamp(1 - scrollY / (innerHeight * 0.14));
    arrow.style.opacity = opacity;
    arrow.style.visibility = opacity ? '' : 'hidden';
  });
}
