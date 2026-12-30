/* Tells one movement of a mouse wheel or touchpad from the next.

   A touchpad goes on sending events for a second or more after the fingers have left it, each weaker than the last.
   A mouse wheel sends one for every notch. In both cases, all of it together is one movement, and one step. */

const PAUSE = 200; // milliseconds without an event: what comes after is a new movement
const MIN_BETWEEN_STEPS = 450; // milliseconds
const KEEP_ROLLING = 1000; // milliseconds of rolling on just as strongly: the next step
const ENOUGH = 8; // pixels, so that a hand resting on the touchpad does nothing
const LINE = 40; // pixels, for browsers that count in lines

const strengthOf = event => Math.abs(event.deltaY) * (event.deltaMode ? LINE : 1);

export function createWheelReader() {
  let lastTime = -Infinity;
  let stepTime = -Infinity;
  let direction = 0;
  let total = 0; // pixels in this movement so far
  let peak = 0; // the strongest event of this movement
  let low = 0; // the weakest one since then
  let isUsed = false; // this movement has already made its step

  /** Has a new movement begun with this event, while the last one may still be fading out? */
  const isNewMovement = (time, strength, newDirection) => {
    if (time - lastTime > PAUSE || newDirection !== direction) return true;
    if (time - stepTime < MIN_BETWEEN_STEPS) return false;
    const isStrongerAgain = strength > low * 2.5 + 10;
    const isRollingOn = time - stepTime > KEEP_ROLLING && strength > peak * 0.7 && strength > 30;
    return isStrongerAgain || isRollingOn;
  };

  const follow = event => {
    const time = event.timeStamp;
    const strength = strengthOf(event);
    const newDirection = Math.sign(event.deltaY);
    const isNew = isNewMovement(time, strength, newDirection);
    if (isNew) {
      total = peak = 0;
      isUsed = false;
      direction = newDirection;
    }
    if (strength >= peak) peak = low = strength;
    else low = Math.min(low, strength);
    total += strength;
    lastTime = time;
    return isNew;
  };

  const use = time => {
    isUsed = true;
    stepTime = time;
  };

  return {
    /** For events that scroll the page as usual. Whatever is left of the movement will not make a step. */
    pass(event) {
      const isNew = follow(event);
      use(event.timeStamp);
      return isNew;
    },
    /** Gives the direction of the step this event makes, 1 or -1, or else 0. */
    step(event) {
      follow(event);
      const isTooSoon = event.timeStamp - stepTime < MIN_BETWEEN_STEPS;
      if (isUsed || isTooSoon || total < ENOUGH) return 0;
      use(event.timeStamp);
      return direction;
    },
  };
}
