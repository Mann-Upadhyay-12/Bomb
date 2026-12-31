// Reads the 8×8 Queens board from a picture: a module picture (440 × 440), a card cut from a bomb
// picture, or a hand-made screenshot of any size and crop. The board is looked for (until 2027-01-01 its
// place was fixed, so a screenshot's cells were read next to the board: the panel became a "colour").
import { getWorkCanvas, getWorkContext } from '../../utils/canvas.js';
import { QUEENS_PALETTE } from './queensConstants.js';

const PALETTE = QUEENS_PALETTE.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
// one region's cells differ by up to 10 (blur, a cursor's shadow), the two closest region colours by 32
const SAME_COLOUR = 16;

/** Bright square patches, biggest first: pixels brighter than the panel, joined over the dark lines
 *  between cells (gaps of up to `gap` px). → [{ x0, y0, x1, y1 }] */
function squares(bright, W, H, gap) {
  const m = bright.slice();
  for (let y = 0; y < H; y++) for (let x = 0, last = -1e9; x < W; x++) {
    if (!bright[y * W + x]) continue;
    if (x - last > 1 && x - last <= gap + 1) m.fill(1, y * W + last + 1, y * W + x);
    last = x;
  }
  const rows = m.slice();
  for (let x = 0; x < W; x++) for (let y = 0, last = -1e9; y < H; y++) {
    if (!rows[y * W + x]) continue;
    if (y - last > 1 && y - last <= gap + 1) for (let k = last + 1; k < y; k++) m[k * W + x] = 1;
    last = y;
  }
  const out = [], stack = [];
  for (let s = 0; s < W * H; s++) {
    if (!m[s]) continue;
    let x0 = W, x1 = 0, y0 = H, y1 = 0, n = 0;
    m[s] = 0; stack.push(s);
    while (stack.length) {
      const k = stack.pop(), x = k % W, y = (k - x) / W;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && m[k - 1]) { m[k - 1] = 0; stack.push(k - 1); }
      if (x < W - 1 && m[k + 1]) { m[k + 1] = 0; stack.push(k + 1); }
      if (y > 0 && m[k - W]) { m[k - W] = 0; stack.push(k - W); }
      if (y < H - 1 && m[k + W]) { m[k + W] = 0; stack.push(k + W); }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (Math.min(w, h) >= 64 && w / h > 0.94 && w / h < 1.06 && n > w * h * 0.9) out.push({ x0, y0, x1, y1 });
  }
  return out.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
}

/** A cell's colour: the median of a ring inside its edges, so a queen or the pointer on it doesn't count. */
function cellColour(px, b, r, c) {
  const cw = (b.x1 - b.x0 + 1) / 8, ch = (b.y1 - b.y0 + 1) / 8;
  const R = [], G = [], B = [];
  const N = 14;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u = 0.18 + (0.64 * i) / (N - 1), v = 0.18 + (0.64 * j) / (N - 1);
    if (Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) < 0.24) continue;
    const p = px(Math.floor(b.x0 + (c + u) * cw), Math.floor(b.y0 + (r + v) * ch));
    R.push(p[0]); G.push(p[1]); B.push(p[2]);
  }
  return [median(R), median(G), median(B)];
}

/** The 64 cell colours → groups: the two closest groups are joined until none are alike. */
function groupColours(cells) {
  const groups = [];
  for (const rgb of cells) {
    const g = groups.find((x) => dist(x.rgb, rgb) < 3);
    if (g) g.n++; else groups.push({ rgb, n: 1 });
  }
  for (;;) {
    let best = null;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const d = dist(groups[i].rgb, groups[j].rgb);
      if (d < SAME_COLOUR && (!best || d < best.d)) best = { d, i, j };
    }
    if (!best) return groups;
    const a = groups[best.i], b = groups[best.j], n = a.n + b.n;
    a.rgb = a.rgb.map((v, k) => (v * a.n + b.rgb[k] * b.n) / n);
    a.n = n;
    groups.splice(best.j, 1);
  }
}

/**
 * { data (RGBA), width, height } → { grid (8×8 region numbers), regions, box } or null (no board found).
 * A region's number is its colour's place in QUEENS_PALETTE + 1, so the board is drawn in its own colours.
 */
export function readQueensPixels({ data, width: W, height: H }) {
  const px = (x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const bright = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) bright[k] = Math.max(data[k * 4], data[k * 4 + 1], data[k * 4 + 2]) > 120 ? 1 : 0;
  let found = null;
  const most = Math.ceil(Math.min(W, H) * 0.02) + 1; // the lines between regions: about 1.2 % of the board
  for (let gap = 2; ; gap = Math.min(most, Math.ceil(gap * 1.6))) {
    for (const box of squares(bright, W, H, gap)) {
      const cells = [];
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) cells.push(cellColour(px, box, r, c));
      const groups = groupColours(cells);
      if (groups.length < 4 || groups.length > 16) continue; // a chess board, a white key …
      if (!found || Math.abs(groups.length - 8) < Math.abs(found.groups.length - 8)) found = { box, cells, groups };
    }
    if ((found && found.groups.length === 8) || gap >= most) break;
  }
  if (!found) return null;
  const { box, cells, groups } = found;
  // each group its palette colour, the closest pairs first
  const pairs = groups.flatMap((g, i) => PALETTE.map((p, j) => ({ i, j, d: dist(g.rgb, p) }))).sort((a, b) => a.d - b.d);
  const id = {}, used = new Set();
  for (const { i, j } of pairs) if (!(i in id) && !used.has(j)) { id[i] = j + 1; used.add(j); }
  groups.forEach((_, i) => { if (!(i in id)) id[i] = 9 + i; }); // more than 8 colours: misread, said so
  const nearest = (rgb) => groups.reduce((b, g, i) => (dist(g.rgb, rgb) < dist(groups[b].rgb, rgb) ? i : b), 0);
  const flat = cells.map((rgb) => id[nearest(rgb)]);
  return { grid: Array.from({ length: 8 }, (_, r) => flat.slice(r * 8, r * 8 + 8)), regions: groups.length, box };
}

/** An <img> → readQueensPixels' result */
export function readQueensImage(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const scale = Math.min(1, 1200 / Math.max(iw, ih));
  const w = Math.round(iw * scale), h = Math.round(ih * scale);
  const cv = getWorkCanvas();
  cv.width = w; cv.height = h;
  const ctx = getWorkContext();
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return readQueensPixels(ctx.getImageData(0, 0, w, h));
}
