/* The foot of the page: a second painting on a dark ground, and buttons that copy the phone numbers */

import { isPhone } from './browser.js';
import { livingPainting } from './living-painting/living-painting.js';
import { NIGHT } from './living-painting/palettes.js';

const STROKES = 3;
const DELAY = 1; // seconds between arriving here and the first stroke

function startPainting(contact) {
  const heading = contact.querySelector('h2');
  const canvas = contact.querySelector('canvas');
  const room = ({ height }) => {
    const above = -canvas.offsetTop; // the canvas starts above the section
    const padding = parseFloat(getComputedStyle(heading).paddingTop);
    const letters = heading.offsetHeight - padding;
    const space = { floor: (above + heading.offsetTop + padding + letters * 0.26) / height, menuX: 9, menuY: 0 };
    // on phones: the part that shows once the page is scrolled to its end
    if (isPhone.matches) space.top = (above + Math.max(0, contact.offsetHeight - innerHeight)) / height;
    return space;
  };
  livingPainting(contact, { palettes: NIGHT, strokes: STROKES, room, delay: DELAY });
}

/** The button stands right after the number. The css shows it on phones and tablets only. */
function startCopyButton(button) {
  const number = button.previousSibling;
  const label = button.querySelector('span');
  let timer = 0;
  const say = (text, isDone = false, milliseconds = 0) => {
    clearTimeout(timer);
    label.textContent = text;
    button.classList.toggle('done', isDone);
    if (milliseconds) timer = setTimeout(say, milliseconds, 'Copy');
  };
  const selectInstead = () => {
    getSelection().setBaseAndExtent(number, 0, number, number.length);
    say('Selected', false, 4000);
  };
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(number.textContent.trim());
      say('Copied', true, 2000);
    } catch {
      selectInstead(); // the browser does not allow copying
    }
  });
}

export function startContact() {
  const contact = document.querySelector('.contact');
  startPainting(contact);
  contact.querySelectorAll('.copy').forEach(startCopyButton);
}
