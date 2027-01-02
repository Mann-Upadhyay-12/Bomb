// Pictures a module reads with an await in between (OCR, a GIF). A picture that came while another was
// being read used to be dropped without a word, with the new picture shown next to the old answer
// (2026-12-31). Now:
//   - every: true  (each picture adds something: Password's rows, Memory's stages): one after the other;
//   - every: false (a picture replaces the last one: Balance, The Button …): the newest is read, and an
//     older one still being read no longer counts.
import { useRef, useState } from 'react';
import { later } from '../utils/later.js';

export function pictureQueue({ every = false, onBusy = () => {} } = {}) {
  let tail = Promise.resolve(), n = 0, dropped = 0, waiting = 0;
  return {
    /** read(wanted): wanted() turns false once the reading no longer counts; check it after an await. */
    add(read) {
      const me = ++n;
      const wanted = () => me > dropped && (every || me === n);
      if (++waiting === 1) onBusy(true);
      const job = (every ? tail : Promise.resolve()).then(() => (wanted() ? read(wanted) : undefined));
      // (a moment in between: the next reading may go by what this one put on the screen)
      tail = job.catch(() => {}).then(() => new Promise((r) => { later(r, 40); }));
      const over = () => { if (--waiting === 0) onBusy(false); };
      job.then(over, over);
      return job;
    },
    /** CLEAR: whatever is being read or waiting no longer counts. */
    drop() { dropped = n; },
  };
}

/** → { busy, add, drop } for one module card. */
export function usePictureQueue({ every = false } = {}) {
  const [busy, setBusy] = useState(false);
  const q = useRef(null);
  if (!q.current) q.current = pictureQueue({ every, onBusy: setBusy });
  return { busy, add: q.current.add, drop: q.current.drop };
}
