/* The yellow statement is spoken word by word as you scroll */

import { clamp, element, onScroll } from '../browser.js';

const FAINT = 0.16; // opacity of a word that has not been spoken yet
const AT_ONCE = 4; // words that are appearing at the same time

export function startStatement() {
  const paragraphs = [...document.querySelectorAll('.statement p')].map(paragraph => {
    const words = paragraph.textContent
      .trim()
      .split(/\s+/)
      .map(word => element('span', { textContent: word }));
    paragraph.replaceChildren(...words.flatMap((word, i) => (i ? [' ', word] : [word])));
    return { paragraph, words };
  });

  onScroll(() => {
    for (const { paragraph, words } of paragraphs) {
      const { top, bottom, height } = paragraph.getBoundingClientRect();
      if (top > innerHeight * 1.2 || bottom < -innerHeight) continue;
      const progress = clamp((innerHeight * 0.86 - top) / (height + innerHeight * 0.16));
      const spoken = progress * (words.length + AT_ONCE);
      words.forEach((word, i) => {
        word.style.opacity = (FAINT + (1 - FAINT) * clamp((spoken - i) / AT_ONCE)).toFixed(2);
      });
    }
  });
}
