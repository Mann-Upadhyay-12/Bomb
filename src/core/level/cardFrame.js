// A module picture that isn't exactly the game's (440 × 440): a screenshot with some of Discord around the
// card, one cut too tight, an enlarged or a phone's smaller copy. Most readers look for things at their
// place on a 440 px card, so Mines read a wrong board from nearly every such picture, and nothing said so
// (2027-01-01). Here the card itself is found: its title says about where it is, its light border says
// exactly, and the readers get just the card. At its own size: resizing it cost Chess a piece or two.
//
// Plain image data in and out, so it runs in the tests as it does in the app.
import { CARD_SIZE } from './boardCards.js';

const CAP = 24, TITLE_TOP = 33;       // the title on a module picture: cap height, its top
const EDGE = 9.5, SPAN = 420;         // the border line: this far from the picture's edge, this far apart
export const EDGE_RGB = [19, 21, 26];
const DEEP = /[JQ]/i;                 // letters that hang below the line: the title's box is 1.25× as high

/**
 * Where the card with this title (readBoard's) is: { x, y, size } in the picture's pixels, or null when its
 * border isn't there (cut off, or not a module card).
 */
export function findCard({ data, width: W, height: H }, title) {
  const b = title.box;
  const s0 = (b.y1 - b.y0 + 1) / (CAP * (DEEP.test(title.name || '') ? 1.25 : 1));
  const cx = (b.x0 + b.x1 + 1) / 2;
  const lum = (x, y) => { const i = (y * W + x) * 4; return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; };
  // how much a whole column (or row) stands out as a thin light line: brighter than both its sides
  const k = Math.max(2, Math.round(4 * s0));
  const line = (at, across, from, to) => {
    const n = across ? W : H, m = across ? H : W;
    if (at - k < 0 || at + k >= n) return 0;
    const a = Math.max(0, Math.round(from)), z = Math.min(m - 1, Math.round(to)), step = Math.max(1, Math.round(2 * s0));
    let mid = 0, one = 0, two = 0, c = 0;
    for (let t = a; t <= z; t += step) {
      const p = (v) => (across ? lum(v, t) : lum(t, v));
      mid += p(at); one += p(at - k); two += p(at + k); c++;
    }
    return c ? Math.min(mid - one, mid - two) / c : 0;
  };
  // the line's exact place within ±r of where it should be (the middle of its bright pixels)
  const seek = (want, r, across, from, to) => {
    let best = 0, at = null;
    for (let v = Math.round(want - r); v <= Math.round(want + r); v++) { const q = line(v, across, from, to); if (q > best) { best = q; at = v; } }
    if (at === null || best < 6) return null;
    let sum = 0, w = 0;
    for (let v = at - 2; v <= at + 2; v++) { const q = Math.max(0, line(v, across, from, to) - best * 0.5); sum += v * q; w += q; }
    return sum / w + 0.5;
  };
  const midY = b.y0 + (440 / 2 - TITLE_TOP) * s0, half = SPAN / 2 * s0;
  let left = seek(cx - half, half * 0.11, true, midY - half * 0.55, midY + half * 0.55);
  let right = seek(cx + half, half * 0.11, true, midY - half * 0.55, midY + half * 0.55);
  if (left === null && right === null) return null;
  // one side cut off: the title is in the card's middle
  if (left === null && cx - half < 0.03 * W) left = 2 * cx - right;
  if (right === null && cx + half > 0.97 * W) right = 2 * cx - left;
  if (left === null || right === null) return null;
  const s = (right - left) / SPAN;
  // the title is in the card's middle: two lines that don't agree with it aren't its border
  if (Math.abs((left + right) / 2 - cx) > 6 * s || Math.abs(Math.log(s / s0)) > 0.12) return null;
  const top = seek(b.y0 - (TITLE_TOP - EDGE) * s, 8 * s, false, cx - half * 0.55, cx + half * 0.55);
  const y = top === null ? b.y0 - TITLE_TOP * s : top - EDGE * s;
  return { x: left - EDGE * s, y, size: CARD_SIZE * s };
}

/** Part of a picture, pixel for pixel; outside the picture: the card's dark edge. */
export function cutOut({ data, width: W, height: H }, { x: x0, y: y0, w, h }) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, sx = x0 + x, sy = y0 + y;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) { out[o] = EDGE_RGB[0]; out[o + 1] = EDGE_RGB[1]; out[o + 2] = EDGE_RGB[2]; } else {
      const i = (sy * W + sx) * 4;
      out[o] = data[i]; out[o + 1] = data[i + 1]; out[o + 2] = data[i + 2];
    }
    out[o + 3] = 255;
  }
  return { data: out, width: w, height: h };
}

/**
 * Where the card alone is, { x, y, w, h } in whole pixels, or null: no change needed (it is the picture
 * already), or the picture isn't just this card (two titles; a manual with the card below it, as in a
 * phone's long screenshot).
 */
export function cardAlone(img, titles) { // titles: the sure ones
  if (!titles || titles.length !== 1) return null;
  const r = findCard(img, titles[0]);
  if (!r) return null;
  const { width: W, height: H } = img;
  const near = 0.012 * r.size;
  if (Math.abs(r.x) < near && Math.abs(r.y) < near && Math.abs(r.size - W) < 2 * near && Math.abs(r.size - H) < 2 * near) return null;
  const inside = Math.max(0, Math.min(W, r.x + r.size) - Math.max(0, r.x)) * Math.max(0, Math.min(H, r.y + r.size) - Math.max(0, r.y));
  if (inside < 0.45 * W * H) return null;
  const size = Math.round(r.size);
  return { x: Math.round(r.x), y: Math.round(r.y), w: size, h: size };
}

// the page every manual and table of the game is drawn on (the test pictures: one of these two, or white)
const GAME_PAGES = [[31, 34, 40], [21, 23, 28]];

/**
 * A manual's picture with a margin of Discord around it: where the panel is, or null when there's no such
 * margin. Only when it can't be anything else: one even colour all around that isn't the game's own page,
 * and inside it a box whose own edge is another even colour. The Wire Placement table with a margin had its
 * gaps read as black columns (2027-01-01).
 */
export function panelAlone({ data, width: W, height: H }) {
  const at = (x, y) => (y * W + x) * 4;
  const common = (spots) => { // the commonest colour of these pixels, and how many of them are it
    const n = new Map();
    let best = null, most = 0;
    for (const [x, y] of spots) { const i = at(x, y), k = (data[i] >> 2) << 12 | (data[i + 1] >> 2) << 6 | (data[i + 2] >> 2), c = (n.get(k) || 0) + 1; n.set(k, c); if (c > most) { most = c; best = i; } }
    if (best === null) return null;
    const c = [data[best], data[best + 1], data[best + 2]];
    return { c, share: spots.filter(([x, y]) => off(x, y, c) <= 9).length / spots.length };
  };
  const off = (x, y, c) => { const i = at(x, y); return Math.max(Math.abs(data[i] - c[0]), Math.abs(data[i + 1] - c[1]), Math.abs(data[i + 2] - c[2])); };
  const ring = (x0, y0, x1, y1) => {
    const p = [];
    for (let x = x0; x <= x1; x += 2) p.push([x, y0], [x, y1]);
    for (let y = y0; y <= y1; y += 2) p.push([x0, y], [x1, y]);
    return p;
  };
  const page = common(ring(0, 0, W - 1, H - 1));
  if (!page || page.share < 0.97) return null;
  if (GAME_PAGES.some((g) => g.every((v, k) => Math.abs(v - page.c[k]) <= 3))) return null;
  const colHas = (x) => { let n = 0; for (let y = 0; y < H; y += 2) if (off(x, y, page.c) > 9) n++; return n > H * 0.25; };
  const rowHas = (y) => { let n = 0; for (let x = 0; x < W; x += 2) if (off(x, y, page.c) > 9) n++; return n > W * 0.25; };
  let x0 = 0, x1 = W - 1, y0 = 0, y1 = H - 1;
  while (x0 < x1 && !colHas(x0)) x0++;
  while (x1 > x0 && !colHas(x1)) x1--;
  while (y0 < y1 && !rowHas(y0)) y0++;
  while (y1 > y0 && !rowHas(y1)) y1--;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w < 120 || h < 120 || w * h < 0.3 * W * H || (w > W - 8 && h > H - 8)) return null;
  const edge = common(ring(x0 + 3, y0 + 3, x1 - 3, y1 - 3));
  if (!edge || edge.share < 0.85) return null;
  return { x: x0, y: y0, w, h };
}
