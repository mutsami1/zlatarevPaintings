/* The list of paintings from works.js, and what every part of the gallery wants to know about them */

import { works } from '../../works.js';

export { works };

/** The places in the list of the works chosen for the walk: "featured": 1, 2, 3 ... or else the first three. */
export const chosenWorks = (() => {
  const featured = works
    .map((work, index) => ({ index, order: work.featured }))
    .filter(({ order }) => order)
    .sort((a, b) => a.order - b.order)
    .map(({ index }) => index);
  return featured.length ? featured : [...works.slice(0, 3).keys()];
})();

export const titleOf = work => work.title || 'Untitled';

/** For example: Oil on canvas, 70 × 100 cm, 2005 */
export const detailsOf = work =>
  [work.medium, work.size, work.year]
    .filter(Boolean)
    .join(', ')
    .replace(/^./, first => first.toUpperCase());

/** What the picture shows, for people who cannot see it. */
export const descriptionOf = work => work.alt || `${titleOf(work)}, painting by Ivaylo Zlatarev`;

/** Opens an email about this painting, to the address in the contact section. */
export function emailAbout(work) {
  const address = document.querySelector('.mail').href;
  const size = work.size ? ` (${work.size})` : '';
  const subject = encodeURIComponent(`Painting: ${titleOf(work)}`);
  const body = encodeURIComponent(`Hello,\n\nI would like to ask about "${titleOf(work)}"${size}.\n\n`);
  return `${address}?subject=${subject}&body=${body}`;
}

/** Tells the css the shape of a picture, and how wide it may get before it blurs. */
export function setProportions(target, work) {
  target.style.setProperty('--ratio', work.w / work.h);
  target.style.setProperty('--max-width', `${work.w * 1.4}px`);
}

/** The wall takes the colour of the painting in front of the visitor. */
export const colourWall = work => document.documentElement.style.setProperty('--wall', work.wall);
