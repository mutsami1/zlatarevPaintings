/* Starts everything on the page. Each part has its own file:

   opening.js, contact.js   the first and the last screen
   living-painting/         the two canvases that paint themselves
   gallery/                 the walk, the columns and the full view
   scroll-effects/          what happens on the way from one section to the next
   browser.js               small helpers */

import { prefersCalm } from './browser.js';
import { startOpening } from './opening.js';
import { startGallery } from './gallery/gallery.js';
import { startContact } from './contact.js';
import { startSweeps } from './scroll-effects/sweeps.js';
import { startStatement } from './scroll-effects/statement.js';
import { startArrivals, startDrift, startScrollHint } from './scroll-effects/arrivals.js';

const parts = [startOpening, startContact, startGallery, startScrollHint];
if (!prefersCalm.matches) {
  document.documentElement.classList.add('moves'); // the css only hides or moves things when this is there
  parts.push(startSweeps, startStatement, startArrivals, startDrift);
}
for (const start of parts) {
  try {
    start();
  } catch (error) {
    reportError(error); // a problem in one part must not take the others down with it
  }
}
