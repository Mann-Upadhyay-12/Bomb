// Computer vision for Maze walls and Start/Goal dots

import { MAZE_SIZE } from './mazeSolver.js';
import { getWorkCanvas, getWorkContext } from '../../utils/canvas.js';

// RGBA pixels of an image, shrunk so the longer side is at most `maxDim`
export function imageData(img, maxDim = 4000) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const sc = Math.min(1, maxDim / Math.max(iw, ih));
  const W = Math.max(1, Math.round(iw * sc)), H = Math.max(1, Math.round(ih * sc));
  const cv = getWorkCanvas();
  cv.width = W; cv.height = H;
  const ctx = getWorkContext();
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  return { data: ctx.getImageData(0, 0, W, H).data, W, H, canvas: cv };
}

// ── Manual strip (walls) ─────────────────────────────────────────────────────────────────
// The manual is one image for every Maze on the bomb: N maze panels stacked top to bottom
// (or side by side), each the size of a normal 440×440 screenshot. Maze #n of the strip is
// Maze card #n. Any N works: the panels are square, so N = the image's aspect ratio.

/** Cut a W×H manual into square panels, in reading order. One square image = one panel. */
export function mzSplitStrip(W, H) {
  if (!W || !H) return [];
  const tall = H >= W;
  const n = Math.max(1, Math.round(tall ? H / W : W / H));
  const step = (tall ? H : W) / n;
  return Array.from({ length: n }, (_, i) => tall
    ? { x: 0, y: Math.round(i * step), w: W, h: Math.round((i + 1) * step) - Math.round(i * step) }
    : { x: Math.round(i * step), y: 0, w: Math.round((i + 1) * step) - Math.round(i * step), h: H });
}

const blankGrid = (n) => Array.from({ length: n }, () =>
  Array.from({ length: n }, () => ({ u: false, d: false, l: false, r: false })));

/**
 * Squares per side of the maze, measured from the picture: 6 (the game now) or 8 (before 2026-12-31).
 * `cols` / `rows` say how much each pixel column / row of the board looks like a line (walls on the
 * manual, grid lines on the defuser's picture). Each size has lines where the other has none; the one
 * whose own places look most like lines wins. No lines to go by → the game's size now.
 */
function measureSize(cols, rows, minGap) {
  const tol = 0.012;
  const at = (a, f) => {
    let m = -Infinity;
    for (let i = Math.max(0, Math.floor((f - tol) * a.length)); i <= Math.min(a.length - 1, Math.ceil((f + tol) * a.length)); i++) m = Math.max(m, a[i]);
    return m;
  };
  const score = (n) => {
    let s = 0, k = 0;
    for (let i = 1; i < n; i++) if (i * 2 !== n) { s += at(cols, i / n) + at(rows, i / n); k += 2; } // not the middle: both have it
    return s / k;
  };
  const s6 = score(6), s8 = score(8);
  return Math.abs(s6 - s8) < minGap ? MAZE_SIZE : s6 > s8 ? 6 : 8;
}

/**
 * Walls of the maze inside `rect` of an RGBA image (from maze.html, the batch solver that works):
 * finds the light board, then a wall is any line within a few px of a cell edge that is mostly
 * dark along the middle of that edge — so a slightly shifted or rescaled screenshot still reads.
 * @returns {{ grid, geom: {gx,gy,gw,gh} (image px), count, fallback }}
 */
export function mzWallsFromData(data, W, H, rect = { x: 0, y: 0, w: W, h: H }) {
  const { x: ox, y: oy, w, h } = rect;
  const lum = new Uint8Array(w * h), lt = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = ((oy + y) * W + ox + x) * 4, r = data[j], g = data[j + 1], b = data[j + 2];
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[y * w + x] = L;
    lt[y * w + x] = r > 150 && g > 150 && b > 150 && L > 165 ? 1 : 0;
  }
  // the light board, searched in the middle window (skips the title and the screws)
  const x0 = Math.floor(w * 0.08), x1 = Math.floor(w * 0.92), y0 = Math.floor(h * 0.18), y1 = Math.floor(h * 0.96);
  const rc = new Int32Array(h), cc = new Int32Array(w);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (lt[y * w + x]) { rc[y]++; cc[x]++; }
  const span = (a, lo, hi) => {
    let m = 0; for (let i = lo; i < hi; i++) m = Math.max(m, a[i]);
    let s = -1, e = -1;
    for (let i = lo; i < hi; i++) if (m > 0 && a[i] >= m * 0.45) { if (s < 0) s = i; e = i; }
    return [s, e];
  };
  const [ty, by] = span(rc, y0, y1), [lx, rx] = span(cc, x0, x1), bw = rx - lx + 1, bh = by - ty + 1;
  let gx, gy, gw, gh, fallback = false;
  if (lx >= 0 && ty >= 0 && bw > w * 0.3 && Math.abs(bw - bh) < 0.12 * Math.max(bw, bh)) {
    const s = bw / 234; // the light area is the grid minus its 3 px black frame (at 440 px)
    gx = lx - 3 * s; gy = ty - 3 * s; gw = bw + 6 * s; gh = bh + 6 * s;
  } else {
    fallback = true; // the fixed spot of a 440×440 screenshot
    gx = 100 * w / 440; gy = 122 * h / 440; gw = 240 * w / 440; gh = 240 * h / 440;
  }
  const DARK = 140, NEED = 0.7;
  const dark = (x, y) => lum[y * w + x] < DARK;
  // how dark each column / row of the board is: walls sit on the cell edges
  const bx = Math.round(gx), by0 = Math.round(gy), pw = Math.max(1, Math.round(gw)), ph = Math.max(1, Math.round(gh));
  const colDark = new Float64Array(pw), rowDark = new Float64Array(ph);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const X = bx + x, Y = by0 + y;
    if (X >= 0 && Y >= 0 && X < w && Y < h && dark(X, Y)) { colDark[x] += 1 / ph; rowDark[y] += 1 / pw; }
  }
  const N = measureSize(colDark, rowDark, 0.03);
  const cw = gw / N, ch = gh / N, TOL = Math.max(2, Math.round(0.17 * cw));
  const vWall = (r, c) => {
    const xl = Math.round(gx + (c + 1) * cw), ya = Math.round(gy + (r + 0.28) * ch), yb = Math.round(gy + (r + 0.72) * ch);
    let best = 0;
    for (let dx = -TOL; dx <= TOL; dx++) {
      const x = xl + dx; if (x < 0 || x >= w) continue;
      let n = 0, t = 0;
      for (let y = ya; y <= yb; y++) { if (y < 0 || y >= h) continue; t++; if (dark(x, y)) n++; }
      if (t) best = Math.max(best, n / t);
    }
    return best >= NEED;
  };
  const hWall = (r, c) => {
    const yl = Math.round(gy + (r + 1) * ch), xa = Math.round(gx + (c + 0.28) * cw), xb = Math.round(gx + (c + 0.72) * cw);
    let best = 0;
    for (let dy = -TOL; dy <= TOL; dy++) {
      const y = yl + dy; if (y < 0 || y >= h) continue;
      let n = 0, t = 0;
      for (let x = xa; x <= xb; x++) { if (x < 0 || x >= w) continue; t++; if (dark(x, y)) n++; }
      if (t) best = Math.max(best, n / t);
    }
    return best >= NEED;
  };
  const grid = blankGrid(N);
  let count = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (r === 0) grid[r][c].u = true;
    if (r === N - 1) grid[r][c].d = true;
    if (c === 0) grid[r][c].l = true;
    if (c === N - 1) grid[r][c].r = true;
    if (c < N - 1 && vWall(r, c)) { grid[r][c].r = true; grid[r][c + 1].l = true; count++; }
    if (r < N - 1 && hWall(r, c)) { grid[r][c].d = true; grid[r + 1][c].u = true; count++; }
  }
  return { grid, geom: { gx: gx + ox, gy: gy + oy, gw, gh }, count, fallback };
}

/** Every maze in a manual image (one panel or a strip of any length). */
export function mzReadManual(data, W, H) {
  return mzSplitStrip(W, H).map(rect => ({ rect, ...mzWallsFromData(data, W, H, rect) }));
}

/** Walls of a single maze screenshot (kept for callers that pass one image). */
export function detectMazeWalls(img) {
  const { data, W, H } = imageData(img);
  return mzWallsFromData(data, W, H).grid;
}

// ── The defuser's picture (the dark grid with the red and yellow dots) ─────────────────────
// Found where it is (2026-12-13): before, the grid was taken at the fixed spot of a 440×440 picture,
// so a screenshot of another size or crop put the dots in the wrong cells.

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const isRedDot = (r, g, b) => r > 180 && g < 100 && b < 100;
const isYellowDot = (r, g, b) => r > 180 && g > 180 && b < 100;

/**
 * The dark grid's box (image px), or null when there's none (a manual's light board, or no maze).
 * The grid's cells are the same grey as the card's frame, but the grid sits in the card's darker inner
 * panel: across the middle rows (and columns), the grid starts where that dark panel ends.
 */
export function findDotsGrid(data, W, H) {
  const L = (x, y) => { const i = (y * W + x) * 4; return lumOf(data[i], data[i + 1], data[i + 2]); };
  // a manual: its light board with the walls
  let light = 0, tot = 0;
  for (let y = Math.floor(H * 0.25); y < H * 0.9; y += 2) for (let x = Math.floor(W * 0.2); x < W * 0.8; x += 2) {
    tot++;
    const i = (y * W + x) * 4;
    if (lumOf(data[i], data[i + 1], data[i + 2]) > 165 && data[i] > 150 && data[i + 1] > 150 && data[i + 2] > 150) light++;
  }
  if (light > tot * 0.12) return null;
  const panel = (v) => v >= 24 && v < 40.5;
  const cellish = (v) => v >= 41;
  // from the middle outward: the grid's last pixel before a run of the dark panel. (Scanning in from
  // the picture's side broke on a card cut from a whole-bomb picture: the board's dark background above
  // the card looks like the panel, so the grid's top was put on the card's frame.)
  const edge = (len, at, step) => {
    let run = 0;
    for (let k = len >> 1; k >= 0 && k < len; k += step) {
      if (panel(at(k))) { if (++run >= 4) return k - 4 * step; }
      else run = 0;
    }
    return -1;
  };
  const med = (a) => { const b = a.filter((v) => v >= 0).sort((x, y) => x - y); return b.length >= 5 ? b[b.length >> 1] : -1; };
  const lefts = [], rights = [], tops = [], bottoms = [];
  for (let y = Math.floor(H * 0.35); y < H * 0.75; y += 3) {
    lefts.push(edge(W, (x) => L(x, y), -1));
    rights.push(edge(W, (x) => L(x, y), 1));
  }
  for (let x = Math.floor(W * 0.3); x < W * 0.7; x += 3) {
    tops.push(edge(H, (y) => L(x, y), -1));
    bottoms.push(edge(H, (y) => L(x, y), 1));
  }
  const gx = med(lefts), rx = med(rights), gy = med(tops), by = med(bottoms);
  if (gx < 0 || rx < 0 || gy < 0 || by < 0) return null;
  const gw = rx - gx + 1, gh = by - gy + 1;
  if (gw < W * 0.25 || Math.abs(gw - gh) > 0.12 * Math.max(gw, gh)) return null;
  return { gx, gy, gw, gh };
}

/** Squares per side of the defuser's grid, from its thin lines (a shade lighter than the squares). */
function dotsGridSize(data, W, H, { gx, gy, gw, gh }) {
  const cols = new Float64Array(gw), rows = new Float64Array(gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = ((gy + y) * W + gx + x) * 4, v = lumOf(data[i], data[i + 1], data[i + 2]);
    if (v > 110) continue; // a dot
    cols[x] += v / gh; rows[y] += v / gw;
  }
  return measureSize(cols, rows, 1.5);
}

/** Plain image data → { startPos, goalPos, grid, size } (red = start, yellow = goal; null when not seen). */
export function mazeDotsFromData(data, W, H) {
  const found = findDotsGrid(data, W, H);
  // no grid found: the fixed spot of a 440×440 picture, as before
  const grid = found || { gx: 100 * (W / 440), gy: 122 * (H / 440), gw: 240 * (W / 440), gh: 240 * (H / 440) };
  const { gx, gy, gw, gh } = grid;
  const N = found ? dotsGridSize(data, W, H, found) : MAZE_SIZE, cw = gw / N, ch = gh / N;
  // only inside the grid (a red icon elsewhere on a screenshot isn't a dot)
  const xa = Math.max(0, Math.floor(gx - 2)), xb = Math.min(W, Math.ceil(gx + gw + 2));
  const ya = Math.max(0, Math.floor(gy - 2)), yb = Math.min(H, Math.ceil(gy + gh + 2));
  let rSX = 0, rSY = 0, rCnt = 0, ySX = 0, ySY = 0, yCnt = 0;
  for (let py = ya; py < yb; py++) for (let px = xa; px < xb; px++) {
    const i = (py * W + px) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    if (isRedDot(r, g, b)) { rSX += px; rSY += py; rCnt++; }
    else if (isYellowDot(r, g, b)) { ySX += px; ySY += py; yCnt++; }
  }
  const cell = (sx, sy, n) => (n < 6 ? null : {
    r: Math.min(N - 1, Math.max(0, Math.floor((sy / n - gy) / ch))),
    c: Math.min(N - 1, Math.max(0, Math.floor((sx / n - gx) / cw))),
  });
  return { startPos: cell(rSX, rSY, rCnt), goalPos: cell(ySX, ySY, yCnt), grid: found, size: N };
}

/** Is it the defuser's picture: a dark grid with a red or yellow dot in it? */
export function isDotsData(data, W, H) {
  const grid = findDotsGrid(data, W, H);
  if (!grid) return false;
  const d = mazeDotsFromData(data, W, H);
  return Boolean(d.startPos || d.goalPos);
}

export function detectMazeDots(img) {
  const { data, W, H } = imageData(img);
  return mazeDotsFromData(data, W, H);
}

export function isDotsImage(img) {
  const { data, W, H } = imageData(img);
  return isDotsData(data, W, H);
}
