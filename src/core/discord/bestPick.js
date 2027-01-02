// Which of the offered bombs to take: the Mora written under each one in the "Choose a Bomb" picture, and
// how long its modules take against the time it gives.
//
// The seconds below are estimates (2027-01-02), not measured: with the answers coming from this site, what is
// left is opening the module, pressing or typing in Discord, and its stages. Change them here when games show
// otherwise. A wrong one only moves the "best pick" label.
import { canvasBlob } from '../../utils/canvasBlob.js';

const SECONDS = {
  'Astrology': 12, 'Balance': 12, 'Batteries': 0, 'Battleship': 30, 'Blackjack': 15, 'Bluescreen': 5, 'Breaker': 3, 'Chess': 15, 'Circuit': 12,
  'Complex Wires': 15, 'Diagram': 20, 'Echo': 70, 'Hangman': 40, 'Knobs': 8, 'Laundry': 20, 'Limbo': 15, 'Logic': 40, 'Maze': 15, 'Memory': 35,
  'Mines': 40, 'Morse Code': 20, 'Password': 15, 'Piano': 20, 'Pipes': 20, 'Pressure': 10, 'Queens': 45, 'Rubik\'s Cube': 25, 'Search': 25,
  'Simon Says': 40, 'Switches': 12, 'Symbols': 15, 'The Button': 15, 'The Eye': 10, 'Who\'s On First': 30, 'Wire Placement': 12, 'Wire Sequences': 35, 'Wires': 8,
};
// looked up in the manual once per bomb, however many copies there are
const LOOK_UP = 8;
const NO_MANUAL = new Set(['Balance', 'Batteries', 'Blackjack', 'Bluescreen', 'Breaker', 'Chess', 'Mines', 'Password', 'Pressure', 'Queens', 'Rubik\'s Cube', 'Search', 'The Eye', 'Who\'s On First']);

/** About how many seconds these modules take. */
export const workOf = (modules) => modules.reduce((s, n) => s + (SECONDS[n] ?? 15), 0)
  + LOOK_UP * new Set(modules.filter((n) => !NO_MANUAL.has(n))).size;

/** How likely it is to be done in time, 0 … 1: half when the work just fills it. */
export const chanceOf = ({ modules, sec }) => 1 / (1 + Math.exp(7 * (workOf(modules) / sec - 1)));

/** → { best, easiest }: offers, or null. best: the most Mora that is still likely to be earned; only when every
 *  bomb's Mora was read. easiest: the one with the most room in its time. */
export function bestPick(offers) {
  if (offers.length < 2) return { best: null, easiest: null };
  const top = (score) => offers.reduce((a, o) => (score(o) > score(a) ? o : a));
  return { best: offers.every((o) => o.mora) ? top((o) => o.mora * chanceOf(o)) : null, easiest: top(chanceOf) };
}

/** The reading of a Mora line → its number, or null when it isn't clearly one ("1,372 Mora"). */
export function parseMora(text) {
  const m = /^(\d{1,3}(?:,\d{3})+|\d{1,4})\s*M[o0]ra$/.exec(String(text || '').trim());
  return m ? Number(m[1].replace(/,/g, '')) || null : null;
}

/**
 * The words on a bomb's Mora line, without the coin before them: a mask of the gold letters, or null.
 * box: the bomb's panel ({ x0, x1 }, offerBoxes). The line is the lowest thing in the panel.
 */
export function moraInk({ data, width: W, height: H }, { x0, x1 }) {
  const gold = (x, y) => { const i = (y * W + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2]; return r > 150 && g > 115 && r > b + 50 && r > g + 8; };
  const top = Math.round(H * 0.86), end = Math.round(H * 0.95), wide = (x1 - x0) / 540; // 540: the panel's own size
  const filled = [];
  for (let x = x0; x <= x1; x++) { let n = 0; for (let y = top; y < end; y++) if (gold(x, y)) n++; filled.push(n > 0); }
  // pieces with a clear gap between them: the coin, then the words
  const parts = [];
  let from = -1, last = -1;
  filled.forEach((f, x) => {
    if (!f) return;
    if (from < 0 || x - last > 11 * wide) { if (from >= 0) parts.push([from, last]); from = x; }
    last = x;
  });
  if (from >= 0) parts.push([from, last]);
  if (parts.length < 2) return null;
  const a = parts[1][0] + x0, b = parts[parts.length - 1][1] + x0;
  let y0 = end, y1 = top;
  for (let y = top; y < end; y++) for (let x = a; x <= b; x++) if (gold(x, y)) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = b - a + 1, h = y1 - y0 + 1;
  return w > 40 * wide && h > 8 * wide ? { x: a, y: y0, w, h } : null;
}

/** The Mora under one bomb, read twice (two sizes) and only believed when both say the same. → a number or null */
export async function readMora(img, box) {
  const at = moraInk(img, box);
  if (!at) return null;
  const { ensureOCRWorker } = await import('../../modules/search/searchOCR.js');
  const worker = await ensureOCRWorker();
  await worker.setParameters({ tessedit_char_whitelist: '0123456789,Mora ', tessedit_pageseg_mode: '7', user_defined_dpi: '300' });
  // the picture's own brightness, turned around: dark letters on white
  const plain = document.createElement('canvas'), pad = 12;
  plain.width = at.w + pad * 2; plain.height = at.h + pad * 2;
  const ctx = plain.getContext('2d'), out = ctx.createImageData(plain.width, plain.height);
  for (let y = 0; y < plain.height; y++) for (let x = 0; x < plain.width; x++) {
    const sx = at.x - pad + x, sy = at.y - pad + y, o = (y * plain.width + x) * 4, i = (sy * img.width + sx) * 4;
    const inside = x >= pad - 2 && x < pad + at.w + 2 && sy >= 0 && sy < img.height;
    const v = inside ? Math.max(0, Math.min(255, 255 - (img.data[i] - 45) * 1.35)) : 255;
    out.data[o] = out.data[o + 1] = out.data[o + 2] = v; out.data[o + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  const reads = [];
  for (const k of [2, 3]) {
    const c = document.createElement('canvas');
    c.width = plain.width * k; c.height = plain.height * k;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(plain, 0, 0, c.width, c.height);
    reads.push(parseMora((await worker.recognize(document.hidden ? await canvasBlob(c) : c)).data.text));
  }
  return reads[0] === reads[1] ? reads[0] : null;
}
