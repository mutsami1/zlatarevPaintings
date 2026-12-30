/* The trail beside the walk: a small picture of every chosen painting, and the way out to all of them, on a line that
   fills in along the way. On phones the css turns it into a row of dashes. */

import { element } from '../browser.js';
import { works, titleOf, setProportions } from './paintings.js';

/**
 * @param {number[]} chosen places in the list of paintings
 * @param {object} actions
 * @param {(stop: number) => void} actions.visit goes to one of the chosen paintings
 * @param {(stop: number) => void} actions.prepare the visitor may be about to go there
 * @param {() => void} actions.leave goes to all paintings
 */
export function createTrail(chosen, { visit, prepare, leave }) {
  const stops = chosen.map((index, stop) => {
    const work = works[index];
    const button = element(
      'button',
      { type: 'button', ariaLabel: `Go to ${titleOf(work)}` },
      element('img', { src: work.tiny || work.small, alt: '', decoding: 'async' }),
      element('span', { textContent: titleOf(work) }),
    );
    setProportions(button, work);
    button.onclick = () => visit(stop);
    button.onpointerenter = button.onfocus = () => prepare(stop);
    return button;
  });

  const wayOut = element('button', {
    type: 'button',
    className: 'out',
    textContent: `All ${works.length}`,
    ariaLabel: `Go to all ${works.length} paintings`,
    onclick: leave,
  });

  return {
    node: element('nav', { className: 'trail', ariaLabel: 'Chosen paintings' }, ...stops, wayOut),
    show(current) {
      stops.forEach((button, stop) => {
        button.classList.toggle('reached', stop <= current);
        if (stop === current) button.ariaCurrent = 'true';
        else button.removeAttribute('aria-current');
      });
    },
    setLeaving: isLeaving => wayOut.classList.toggle('reached', isLeaving),
  };
}
