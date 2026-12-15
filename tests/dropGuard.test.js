// A picture or link dropped where nothing takes it must never be opened by the browser in place of the
// app (src/core/dropGuard.js); every drop handler answers a drag with an effect its source allows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropEffectFor, INTERNAL_DRAG_TYPE } from '../src/utils/image.js';
import { installDropGuard } from '../src/core/dropGuard.js';

test('dropEffectFor: copy unless the source allows only a link or a move', () => {
  const dt = (effectAllowed) => ({ effectAllowed });
  for (const a of ['all', 'uninitialized', 'copy', 'copyLink', 'copyMove', 'none', '', undefined]) assert.equal(dropEffectFor(dt(a)), 'copy', String(a));
  assert.equal(dropEffectFor(dt('link')), 'link');
  assert.equal(dropEffectFor(dt('linkMove')), 'link');
  assert.equal(dropEffectFor(dt('move')), 'move');
  assert.equal(dropEffectFor(null), 'copy');
});

// a stand-in window: an EventTarget, with drag events carrying a dataTransfer
function dragEvent(type, types, effectAllowed = 'all') {
  const e = new Event(type, { cancelable: true });
  Object.defineProperty(e, 'dataTransfer', { value: { types, effectAllowed, dropEffect: 'none' } });
  return e;
}

test('the guard: a drop nothing took is cancelled; one a picture box took is left to it', () => {
  const win = new EventTarget();
  installDropGuard(win);
  // a picture box that only takes files, added after the guard (as boxes mount after the page starts)
  let took = 0;
  win.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  win.addEventListener('drop', (e) => { if (e.defaultPrevented) return; if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); took++; } });

  // a file: the box takes it (the guard, moved to the end at dragenter, sees that and does nothing)
  win.dispatchEvent(dragEvent('dragenter', ['Files']));
  const over = dragEvent('dragover', ['Files']);
  win.dispatchEvent(over);
  assert.equal(over.defaultPrevented, true);
  assert.equal(over.dataTransfer.dropEffect, 'copy');
  const drop = dragEvent('drop', ['Files']);
  win.dispatchEvent(drop);
  assert.equal(took, 1, 'the box got it');

  // a link the box doesn't take: accepted (so the drop comes to the page) and then cancelled
  win.dispatchEvent(dragEvent('dragenter', ['text/uri-list']));
  const over2 = dragEvent('dragover', ['text/uri-list'], 'link');
  win.dispatchEvent(over2);
  assert.equal(over2.defaultPrevented, true);
  assert.equal(over2.dataTransfer.dropEffect, 'link');
  const drop2 = dragEvent('drop', ['text/uri-list']);
  win.dispatchEvent(drop2);
  assert.equal(drop2.defaultPrevented, true, 'the browser opens nothing');
  assert.equal(took, 1);

  // a picture dragged from the page itself: "no drop"
  win.dispatchEvent(dragEvent('dragenter', [INTERNAL_DRAG_TYPE, 'text/uri-list']));
  const over3 = dragEvent('dragover', [INTERNAL_DRAG_TYPE, 'text/uri-list']);
  win.dispatchEvent(over3);
  assert.equal(over3.defaultPrevented, true);
  assert.equal(over3.dataTransfer.dropEffect, 'none');

  // installing twice adds nothing
  installDropGuard(win);
});
