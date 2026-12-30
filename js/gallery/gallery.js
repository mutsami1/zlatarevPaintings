/* Puts the gallery together. Its three parts do not know each other; whatever one needs from another passes through here */

import { byId } from '../browser.js';
import { works } from './paintings.js';
import { createColumns } from './columns.js';
import { createViewer } from './viewer.js';
import { createWalk } from './walk.js';

export function startGallery() {
  if (!works.length) {
    byId('paintings').hidden = true;
    return;
  }
  let walk = null;
  const viewer = createViewer({
    onClosed: () => {
      columns.release();
      columns.forgetColour();
      walk.refresh();
      columns.lookUnderMouse();
    },
  });
  const columns = createColumns({
    open: viewer.open,
    isViewerBusy: viewer.isBusy,
    isWalkInView: () => walk?.isInView() ?? false,
  });
  walk = createWalk({
    open: viewer.open,
    isViewerOpen: viewer.isOpen,
    onViewChange: columns.forgetColour,
    onLeave: columns.showAll,
    positionOfAll: columns.position,
  });
}
