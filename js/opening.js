/* The top of the page: the name arrives letter by letter under a painting that paints itself */

import { byId, element } from './browser.js';
import { livingPainting } from './living-painting/living-painting.js';
import { DAY } from './living-painting/palettes.js';

const STROKES = 6;

/** Every letter gets its own box with its number, so that css can let them rise one after the other. */
function splitIntoLetters(title) {
  let number = 0;
  const words = title.textContent.split(' ').map(word => {
    const letters = [...word].map(letter => {
      const box = element('span', { textContent: letter });
      box.style.setProperty('--i', number++);
      return box;
    });
    return element('span', { ariaHidden: 'true' }, ...letters);
  });
  title.replaceChildren(...words.flatMap((word, i) => (i ? [' ', word] : [word])));
}

export function startOpening() {
  const hero = document.querySelector('.hero');
  const menu = hero.querySelector('nav');
  const title = byId('title');
  splitIntoLetters(title);

  // the paint may just touch the tops of the letters, and leaves the menu clear
  const room = ({ width, height }) => ({
    floor: (title.offsetTop + title.offsetHeight * 0.24) / height,
    menuX: (menu.offsetLeft - 10) / width,
    menuY: menu.offsetHeight / height,
  });
  const painting = livingPainting(hero, { palettes: DAY, strokes: STROKES, room, changesColour: true });
  byId('again').addEventListener('click', painting.restart);
}
