// Pipes vision: find the grid of tiles, then for each tile which of its four sides a pipe reaches
// (that's the piece) and, on the helper's picture, the pipe's colour.
// Tiles are the same dark slate (42,47,56) on both pictures; pipes are grey (defuser) or a bright
// colour (helper) with a dark outline.

import { N, E, S, W } from './pipesSolver.js';

const isTile = (r, g, b) => Math.abs(r - 42) <= 1 && Math.abs(g - 47) <= 1 && Math.abs(b - 56) <= 1;
const isGap = (r, g, b) => Math.abs(r - 31) <= 3 && Math.abs(g - 34) <= 3 && Math.abs(b - 40) <= 3;
// In a JPEG (a phone's picture) every pixel is a few shades off and no tile is exactly its colour: 5 rows
// came back as 7 (2027-01-01). Then: nearer to the gap's colour than to the tile's.
const off = (r, g, b, c) => Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]);
const GAP = [31, 34, 40], TILE = [42, 47, 56];
const nearGap = (r, g, b) => { const d = off(r, g, b, GAP); return d <= 24 && d < off(r, g, b, TILE); };

/** All tiles are one size and evenly spaced: anything else is a misread board. */
function even(spans) {
  const mid = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
  const wide = spans.map(([a, b]) => b - a), step = spans.slice(1).map(([a], i) => a - spans[i][0]);
  const w = mid(wide), s = mid(step);
  return w > 0.8 * s && wide.every((v) => Math.abs(v - w) <= Math.max(2, w * 0.12)) && step.every((v) => Math.abs(v - s) <= Math.max(2, s * 0.08));
}
/** Rows and columns of one board: as even as each other, and square. */
const evenGrid = (xs, ys) => xs.length >= 2 && ys.length >= 2 && even(xs) && even(ys)
  && Math.abs((xs[1][0] - xs[0][0]) - (ys[1][0] - ys[0][0])) <= Math.max(2, (xs[1][0] - xs[0][0]) * 0.08);
const isPipe = (r, g, b) => Math.max(r, g, b) > 100;

/** Saturated RGB → colour name (null for grey / dark). */
export function pipeColorName(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (mx < 90 || d < 60) return null;
  let h;
  if (mx === r) h = ((g - b) / d + 6) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 15 || h >= 335) return 'red';
  if (h < 38) return 'orange';
  if (h < 70) return 'yellow';
  if (h < 165) return 'green';
  if (h < 195) return 'cyan';
  if (h < 250) return 'blue';
  if (h < 290) return 'purple';
  return 'pink';
}

/** Runs of `true` in a boolean profile → [[start, end)] longer than minLen. */
function runs(profile, minLen) {
  const out = [];
  let s = -1;
  for (let i = 0; i <= profile.length; i++) {
    const on = i < profile.length && profile[i];
    if (on && s < 0) s = i;
    if (!on && s >= 0) { if (i - s >= minLen) out.push([s, i]); s = -1; }
  }
  return out;
}

/**
 * Read a Pipes picture (helper's coloured one or the defuser's grey one).
 * Returns { ok, reason?, cols, rows, cells: [{ mask, color, box }], colored }.
 */
export function readPipes(data, Wd, Hd) {
  const exact = findTiles(data, Wd, Hd);
  const grid = evenGrid(exact.xs, exact.ys) ? exact : findTilesSoft(data, Wd, Hd);
  if (!grid) return { ok: false, reason: 'could not find the pipe tiles' };
  return readTiles(data, Wd, Hd, grid.xs, grid.ys);
}

/** Tiles as big and as far apart as `known`, laid where the gaps between them are the most gap-coloured. */
function comb(prof, lo, hi, known, across) {
  const tile = Math.round(known.reduce((s, [a, b]) => s + b - a, 0) / known.length);
  const step = (known[known.length - 1][0] - known[0][0]) / (known.length - 1);
  const mean = (a, b) => { let s = 0, n = 0; for (let i = Math.max(lo, Math.round(a)); i < Math.min(hi, Math.round(b)); i++) { s += prof[i] / across; n++; } return n ? s / n : 1; };
  let best = null;
  for (let o = 0; o < step; o++) {
    const tiles = [];
    for (let a = lo + o; a + tile <= hi; a += step) if (mean(a, a + tile) < 0.5) tiles.push([Math.round(a), Math.round(a) + tile]);
    if (tiles.length < 2) continue;
    let score = 0;
    for (const [a, b] of tiles) score += (mean(a - (step - tile), a) + mean(b, b + (step - tile))) / 2 - mean(a, b);
    score /= tiles.length;
    if (!best || score > best.score) best = { score, tiles };
  }
  return best && best.score > 0.2 ? best.tiles : [];
}

/** The biggest gap-coloured patch is the board's own floor: inside it, the tiles are what isn't floor. */
function findTilesSoft(data, W, H) {
  const gap = new Uint8Array(W * H), seen = new Uint8Array(W * H), stack = [];
  for (let p = 0, i = 0; p < W * H; p++, i += 4) gap[p] = nearGap(data[i], data[i + 1], data[i + 2]) ? 1 : 0;
  let best = null;
  for (let s = 0; s < W * H; s++) {
    if (!gap[s] || seen[s]) continue;
    const b = { x0: W, x1: 0, y0: H, y1: 0, n: 0 };
    seen[s] = 1; stack.push(s);
    while (stack.length) {
      const p = stack.pop(), x = p % W, y = (p - x) / W;
      b.n++;
      if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && gap[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
    if (!best || b.n > best.n) best = b;
  }
  if (!best || best.x1 - best.x0 < W * 0.2 || best.y1 - best.y0 < H * 0.2) return null;
  const { x0, x1, y0, y1 } = best, col = new Float64Array(W), row = new Float64Array(H);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (gap[y * W + x]) { col[x]++; row[y]++; }
  const minTile = Math.round(Math.min(W, H) * 0.05);
  const xs = runs(Array.from(col.subarray(x0, x1 + 1), v => v < (y1 - y0) * 0.5), minTile).map(([a, b]) => [a + x0, b + x0]);
  const ys = runs(Array.from(row.subarray(y0, y1 + 1), v => v < (x1 - x0) * 0.5), minTile).map(([a, b]) => [a + y0, b + y0]);
  if (evenGrid(xs, ys)) return { xs, ys };
  // some gaps blurred into the tiles one way: the tiles are square, so the other way's say where to look
  const okX = xs.length > 1 && even(xs), okY = ys.length > 1 && even(ys);
  const t = okX ? { xs, ys: comb(row, y0, y1, xs, x1 - x0) } : okY ? { xs: comb(col, x0, x1, ys, y1 - y0), ys } : null;
  return t && evenGrid(t.xs, t.ys) ? t : null;
}

function findTiles(data, Wd, Hd) {
  // Board: where the tile colour is (the board frame around it is a near-identical slate, so be exact)
  const tileCol = new Float64Array(Wd), tileRow = new Float64Array(Hd);
  for (let y = 0; y < Hd; y++) {
    for (let x = 0; x < Wd; x++) {
      const p = (y * Wd + x) * 4;
      if (isTile(data[p], data[p + 1], data[p + 2])) { tileCol[x]++; tileRow[y]++; }
    }
  }
  const span = (prof, len) => {
    const mx = Math.max(...prof);
    let lo = 0, hi = len - 1;
    while (lo < len && prof[lo] < mx * 0.1) lo++;
    while (hi > lo && prof[hi] < mx * 0.1) hi--;
    return [lo, hi + 1];
  };
  const [bx0, bx1] = span(tileCol, Wd), [by0, by1] = span(tileRow, Hd);
  if (bx1 - bx0 < Wd * 0.2 || by1 - by0 < Hd * 0.2) return { xs: [], ys: [] };
  // Tiles: inside the board, the columns / rows that are NOT mostly gap colour
  const gapCol = new Float64Array(Wd), gapRow = new Float64Array(Hd);
  for (let y = by0; y < by1; y++) {
    for (let x = bx0; x < bx1; x++) {
      const p = (y * Wd + x) * 4;
      if (isGap(data[p], data[p + 1], data[p + 2])) { gapCol[x]++; gapRow[y]++; }
    }
  }
  const minTile = Math.round(Math.min(Wd, Hd) * 0.05);
  const xs = runs(Array.from(gapCol.subarray(bx0, bx1), v => v < (by1 - by0) * 0.5), minTile).map(([a0, a1]) => [a0 + bx0, a1 + bx0]);
  const ys = runs(Array.from(gapRow.subarray(by0, by1), v => v < (bx1 - bx0) * 0.5), minTile).map(([a0, a1]) => [a0 + by0, a1 + by0]);
  return { xs, ys };
}

function readTiles(data, Wd, Hd, xs, ys) {
  const cells = [];
  let colored = 0;
  for (const [y0, y1] of ys) {
    for (const [x0, x1] of xs) {
      const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
      const tw = x1 - x0, th = y1 - y0;
      // a side is open when the pipe reaches it: sample a short line just inside the tile edge
      const side = (sx, sy, dx, dy) => {
        let on = 0, n = 0;
        for (let t = -3; t <= 3; t++) {
          const x = sx + dx * t, y = sy + dy * t;
          if (x < 0 || y < 0 || x >= Wd || y >= Hd) continue;
          const p = (y * Wd + x) * 4;
          n++;
          if (isPipe(data[p], data[p + 1], data[p + 2])) on++;
        }
        return n && on / n > 0.5;
      };
      const inset = Math.max(2, Math.round(Math.min(tw, th) * 0.06));
      let mask = 0;
      if (side(cx, y0 + inset, 1, 0)) mask |= N;
      if (side(x1 - 1 - inset, cy, 0, 1)) mask |= E;
      if (side(cx, y1 - 1 - inset, 1, 0)) mask |= S;
      if (side(x0 + inset, cy, 0, 1)) mask |= W;
      // colour: most common pipe colour in the middle of the tile
      const votes = {};
      for (let y = y0 + Math.round(th * 0.2); y < y1 - th * 0.2; y++) {
        for (let x = x0 + Math.round(tw * 0.2); x < x1 - tw * 0.2; x++) {
          const p = (y * Wd + x) * 4;
          const c = pipeColorName(data[p], data[p + 1], data[p + 2]);
          if (c) votes[c] = (votes[c] || 0) + 1;
        }
      }
      const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
      const color = top && top[1] > tw * th * 0.03 ? top[0] : null;
      if (color) colored++;
      cells.push({ mask, color, box: { x0, y0, x1, y1 } });
    }
  }
  return { ok: true, cols: xs.length, rows: ys.length, cells, colored: colored > cells.length / 2 };
}
