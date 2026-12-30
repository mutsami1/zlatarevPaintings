/* Swipes up and down. One swipe is one step, however long or fast it is */

const DISTANCE = 16; // pixels a finger has to move. Less could be a shaky tap

/**
 * @param {HTMLElement} node
 * @param {object} options
 * @param {() => boolean} options.isActive asked at every touch. If not, the page scrolls as usual
 * @param {(direction: 1 | -1) => void} options.onSwipe 1 is on to the next thing, -1 is back
 */
export function listenToSwipes(node, { isActive, onSwipe }) {
  let start = null; // where the finger came down, while this swipe is ours
  let isDone = false;

  node.addEventListener(
    'touchstart',
    ({ touches: [finger, second] }) => {
      start = !second && isActive() ? { x: finger.clientX, y: finger.clientY } : null;
      isDone = false;
    },
    { passive: true },
  );
  node.addEventListener(
    'touchmove',
    event => {
      if (event.touches.length > 1) start = null; // zooming in with two fingers
      if (!start) return;
      if (event.cancelable) event.preventDefault(); // the page itself stays where it is
      const [finger] = event.touches;
      const distance = start.y - finger.clientY;
      const isUpright = Math.abs(distance) > Math.abs(start.x - finger.clientX);
      if (isDone || !isUpright || Math.abs(distance) < DISTANCE) return;
      isDone = true;
      onSwipe(distance > 0 ? 1 : -1);
    },
    { passive: false },
  );
}
