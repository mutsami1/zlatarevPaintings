/* The full view: one painting over the whole screen. It grows from its place on the wall and goes back there. */

import { prefersCalm, byId, element, jumpTo } from '../browser.js';
import { works, titleOf, detailsOf, descriptionOf, emailAbout, setProportions, colourWall } from './paintings.js';

/** @param {{ onClosed: () => void }} gallery */
export function createViewer({ onClosed }) {
  const page = document.documentElement;
  const dialog = byId('viewer');
  const stage = byId('viewer-stage');
  const picture = byId('viewer-picture');

  let current = 0; // the painting that is shown
  let origin = null; // the picture on the wall that was opened
  let originIndex = -1;
  let scrollPosition = 0;
  let isClosing = false;

  const show = index => {
    current = (index + works.length) % works.length;
    const work = works[current];
    stage.classList.remove('close-up');
    setProportions(picture, work);
    picture.src = work.small; // is there at once; the sharp one follows
    picture.alt = descriptionOf(work);
    const sharp = element('img', { src: work.image });
    const shown = current;
    sharp.decode().then(
      () => {
        if (current === shown) picture.src = work.image;
      },
      () => {}, // the small one stays
    );
    byId('viewer-caption').replaceChildren(element('b', { textContent: titleOf(work) }), detailsOf(work));
    byId('viewer-ask').href = emailAbout(work);
    colourWall(work);
  };

  /** One picture on the screen turns into another, where the browser can do that. */
  const morph = (from, to, change) => {
    if (!document.startViewTransition || prefersCalm.matches || !from) return change();
    from.style.viewTransitionName = 'painting';
    const transition = document.startViewTransition(() => {
      from.style.viewTransitionName = '';
      change();
      to.style.viewTransitionName = 'painting';
    });
    transition.finished.finally(() => {
      to.style.viewTransitionName = '';
    });
  };

  const open = (index, pictureOnWall) => {
    origin = pictureOnWall;
    originIndex = index;
    morph(origin, picture, () => {
      show(index);
      scrollPosition = scrollY;
      page.classList.add('looking'); // the page behind stands still
      dialog.showModal();
    });
  };

  /** Back exactly where they were. */
  const putPageBack = () => {
    if (!page.classList.contains('looking')) return;
    page.classList.remove('looking');
    jumpTo(scrollPosition);
    onClosed();
    setTimeout(() => {
      isClosing = false;
    });
  };

  const close = () => {
    if (!dialog.open) return;
    isClosing = true;
    const canGoBack = origin.isConnected && originIndex === current;
    morph(canGoBack ? picture : null, origin, () => {
      dialog.close();
      putPageBack();
    });
  };

  /** Steps close to the canvas, at the spot that was clicked, or back again. */
  const toggleCloseUp = event => {
    const box = picture.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    if (!stage.classList.toggle('close-up')) return;
    stage.scrollTo({
      left: picture.offsetWidth * x - stage.clientWidth / 2,
      top: picture.offsetHeight * y - stage.clientHeight / 2,
      behavior: 'instant',
    });
  };

  picture.onclick = toggleCloseUp;
  byId('viewer-previous').onclick = () => show(current - 1);
  byId('viewer-next').onclick = () => show(current + 1);
  byId('viewer-close').onclick = close;
  dialog.addEventListener('cancel', event => {
    event.preventDefault(); // the Esc key: close it our way
    close();
  });
  dialog.addEventListener('close', putPageBack);
  dialog.addEventListener('keydown', event => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    show(current + step);
  });

  return {
    open,
    isOpen: () => dialog.open,
    isBusy: () => dialog.open || isClosing,
  };
}
