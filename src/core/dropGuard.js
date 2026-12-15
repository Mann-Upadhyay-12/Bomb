// Stray drops (2026-12-14). A picture, file or link dropped where nothing on the page takes it is opened
// by the browser itself, in place of the app: the bomb's pictures and answers are gone (a room keeps
// them, nothing else does). It happened "sometimes": a drop where no picture box is on screen
// (Battleship, About, a screen between two), a picture or link dragged from the page itself (a
// thumbnail), or a drag whose source only allows a link (the box answered "copy" and the browser
// refused it, then opened it).
//
// For the whole page (both games), after every picture box's own handlers:
// - a drag over the page is accepted, with an effect its source allows, so the drop comes to the page;
// - a drop nothing took is cancelled: the browser opens nothing;
// - a drag that started on this page shows "no drop" and does nothing;
// - text dragged into a text box still goes in as text (the browser's own).
import { isInternalDrag, dropEffectFor } from '../utils/image.js';

const hasFiles = (dt) => Array.from((dt && dt.types) || []).includes('Files');
const editable = (t) => Boolean(t && t.closest
  && t.closest('input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=button]), textarea, [contenteditable]:not([contenteditable="false"])'));
// text (not a file) into a text box: left to the browser, which types it in
const textIntoBox = (e) => editable(e.target) && !hasFiles(e.dataTransfer);

function lastOver(e) {
  const dt = e.dataTransfer;
  if (!dt || e.defaultPrevented || textIntoBox(e)) return; // a picture box answered already, or text
  e.preventDefault();
  dt.dropEffect = isInternalDrag(dt) ? 'none' : dropEffectFor(dt);
}

function lastDrop(e) {
  if (e.defaultPrevented || textIntoBox(e)) return; // a picture box took it, or text into a text box
  e.preventDefault(); // nothing took it: the browser must not open it in place of the app
}

/** Once, when the page starts (main.jsx). */
export function installDropGuard(win = typeof window !== 'undefined' ? window : null) {
  if (!win || win.__bbDropGuard) return;
  win.__bbDropGuard = true;
  // Listeners run in the order they were added: these two are moved to the end at the start of every
  // drag, so they run after every picture box's own (each added its listeners when it mounted) and
  // see whether one of them took the drag.
  const toEnd = () => {
    win.removeEventListener('dragover', lastOver);
    win.addEventListener('dragover', lastOver);
    win.removeEventListener('drop', lastDrop);
    win.addEventListener('drop', lastDrop);
  };
  toEnd();
  win.addEventListener('dragenter', toEnd, true);
}
