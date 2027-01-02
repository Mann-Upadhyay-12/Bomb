// The Eye (needy): while it is open, the card names the one module that may be answered, under the eye; an answer
// to any other then detonates the bomb. Closed, or open with no name under it (the picture before the bomb
// starts), it forbids nothing.
// readEye takes plain image data of its card at a module picture's size (boardCards.js cardImage, or its own message's picture).
import { letterBoxes, mergeLines, nameOfLine } from './levelVision.js';

// where the name's box is, on a 440 px card (read on two real bombs: letters from 340 to 367-375)
const BAND = { x0: 34, x1: 406, y0: 318, y1: 404 };

/** → { open, name, box }. name: as the titles spell it, '' when it can't be read for sure (box: where it is). */
export function readEye({ data, width: W }) {
  const w = BAND.x1 - BAND.x0, h = BAND.y1 - BAND.y0, mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((BAND.y0 + y) * W + BAND.x0 + x) * 4;
      if (Math.min(data[i], data[i + 1], data[i + 2]) > 140) mask[y * w + x] = 1;
    }
  }
  const lines = mergeLines(letterBoxes(mask, w, h)).filter((l) => l.y1 - l.y0 >= 9 && l.x1 - l.x0 >= 24);
  if (!lines.length) return { open: false, name: '', box: null };
  const all = (k, f) => f(...lines.map((l) => l[k]));
  const box = [BAND.x0 + all('x0', Math.min), BAND.y0 + all('y0', Math.min), BAND.x0 + all('x1', Math.max), BAND.y0 + all('y1', Math.max)];
  if (lines.length > 1) return { open: true, name: '', box }; // a name on two lines: read as text (eyeText)
  const c = nameOfLine(mask, w, lines[0]);
  return { open: true, name: c.score >= 0.6 && c.margin >= 0.08 ? c.name : '', box, score: c.score, margin: c.margin };
}

/** The name read as text, for one readEye() isn't sure of ("MAZE #2", two lines). In the page only. */
export async function eyeText({ data, width: W, height: H }, [x0, y0, x1, y1]) {
  const pad = 14, w = x1 - x0 + 1 + pad * 2, h = y1 - y0 + 1 + pad * 2, cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), out = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = Math.min(W - 1, Math.max(0, x0 - pad + x)), sy = Math.min(H - 1, Math.max(0, y0 - pad + y)), i = (sy * W + sx) * 4, o = (y * w + x) * 4;
      out.data[o] = out.data[o + 1] = out.data[o + 2] = 255 - Math.min(data[i], data[i + 1], data[i + 2]); // dark letters on white
      out.data[o + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  const { ensureOCRWorker } = await import('../../modules/search/searchOCR.js'), worker = await ensureOCRWorker();
  await worker.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\'#0123456789 ', tessedit_pageseg_mode: '6' });
  return (await worker.recognize(cv)).data.text.replace(/\s+/g, ' ').trim();
}
