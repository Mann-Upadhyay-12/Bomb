// Reads the bomb's timer off a board screenshot: the red "06:00" in a black box under the board,
// bottom right. Generate Level keeps it with the level, so ▶ START LEVEL can start the bomb's clock at it.
//
// The digits are DejaVu Sans Bold (older boards) or DejaVu Serif Bold (matching the rest of the
// board text). The references in timerDigitRefs.js are both fonts' digits, made by
// scripts/build-timer-refs.mjs from tests/fixtures/timer_digits_dejavu.png and
// tests/fixtures/timer_digits_dejavu_serif.png.
import { letterBoxes, mergeLines } from './levelVision.js';
import { TIMER_DIGIT_REFS } from './timerDigitRefs.js';

const FP_W = 12, FP_H = 18;

// the timer's red, e.g. rgb(255, 75, 62) on rgb(7, 8, 9); its dim "88:88" behind (58, 18, 18) is not ink
export const isTimerInk = (r, g, b) => r > 150 && r - Math.max(g, b) > 90;
// the timer's black box
const isBlack = (r, g, b) => Math.max(r, g, b) < 30;

export function timerMask({ data, width: W, height: H }) {
  const mask = new Uint8Array(W * H);
  for (let i = 0, p = 0; p < W * H; p++, i += 4) if (isTimerInk(data[i], data[i + 1], data[i + 2])) mask[p] = 1;
  return mask;
}

/** A glyph's ink, sampled into FP_W × FP_H cells (each the share of ink), and its width / height. */
export function glyphFingerprint(mask, W, box) {
  const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1;
  const v = new Float32Array(FP_W * FP_H);
  for (let fy = 0; fy < FP_H; fy++) {
    const y0 = box.y0 + Math.floor(fy * bh / FP_H), y1 = Math.max(y0 + 1, box.y0 + Math.floor((fy + 1) * bh / FP_H));
    for (let fx = 0; fx < FP_W; fx++) {
      const x0 = box.x0 + Math.floor(fx * bw / FP_W), x1 = Math.max(x0 + 1, box.x0 + Math.floor((fx + 1) * bw / FP_W));
      let s = 0, t = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += mask[y * W + x]; t++; }
      v[fy * FP_W + fx] = t ? s / t : 0;
    }
  }
  return { v, aspect: bw / bh };
}

// light 3×3 blur so 1px hinting/size differences (e.g. serif hairlines) don't dominate the match
function soften(v) {
  const o = new Float32Array(v.length);
  for (let y = 0; y < FP_H; y++) for (let x = 0; x < FP_W; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy < 0 || xx < 0 || yy >= FP_H || xx >= FP_W) continue;
      const w = dx === 0 && dy === 0 ? 4 : 1;
      s += v[yy * FP_W + xx] * w; n += w;
    }
    o[y * FP_W + x] = s / n;
  }
  return o;
}

export const encodeFp = fp => Array.from(fp.v, x => Math.round(x * 9)).join('');
const decodeFp = s => Float32Array.from(s, d => Number(d) / 9);
const REFS = TIMER_DIGIT_REFS.map(r => ({ digit: r.digit, aspect: r.aspect, v: soften(decodeFp(r.fp)) }));

function corr(a, b) {
  let ma = 0, mb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
  ma /= a.length; mb /= b.length;
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    d += x * y; na += x * x; nb += y * y;
  }
  return d / Math.sqrt(na * nb + 1e-9);
}

function classifyDigit(fp) {
  const v = soften(fp.v);
  // a digit can have several references (sans and serif): the margin is to the best *other* digit
  const byDigit = new Map();
  for (const r of REFS) {
    const s = corr(v, r.v) - 0.6 * Math.abs(Math.log(fp.aspect / r.aspect));
    if (!byDigit.has(r.digit) || s > byDigit.get(r.digit)) byDigit.set(r.digit, s);
  }
  let best = null, bs = -Infinity, second = -Infinity;
  for (const [digit, s] of byDigit) {
    if (s > bs) { second = bs; bs = s; best = digit; }
    else if (s > second) second = s;
  }
  return { digit: best, score: bs, margin: bs - second };
}

/** The glyphs of a line, left to right: columns of ink, each cut to its own height. */
function lineGlyphs(mask, W, line) {
  const glyphs = [];
  let start = -1;
  for (let x = line.x0; x <= line.x1 + 1; x++) {
    let ink = false;
    if (x <= line.x1) for (let y = line.y0; y <= line.y1 && !ink; y++) ink = mask[y * W + x] === 1;
    if (ink && start < 0) start = x;
    if (!ink && start >= 0) {
      let y0 = line.y1, y1 = line.y0;
      for (let y = line.y0; y <= line.y1; y++) for (let xx = start; xx < x; xx++) {
        if (mask[y * W + xx]) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      glyphs.push({ x0: start, x1: x - 1, y0, y1 });
      start = -1;
    }
  }
  return glyphs;
}

/** Share of the area round a line (outside its ink) that is the timer box's black. */
function blackAround({ data, width: W, height: H }, mask, line) {
  const h = line.y1 - line.y0 + 1, m = Math.round(h * 0.25);
  const x0 = Math.max(0, line.x0 - m), x1 = Math.min(W - 1, line.x1 + m);
  const y0 = Math.max(0, line.y0 - m), y1 = Math.min(H - 1, line.y1 + m);
  let black = 0, tot = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const p = y * W + x;
    if (mask[p]) continue;
    tot++;
    if (isBlack(data[p * 4], data[p * 4 + 1], data[p * 4 + 2])) black++;
  }
  return tot ? black / tot : 0;
}

/**
 * The bomb's timer on a board screenshot.
 * @returns {{ sec: number, text: string, unsure: boolean, box: object } | null} null when there is none
 *   (a board cropped above it) or it can't be read as M:SS / MM:SS.
 */
export function readTimer(imgData) {
  const { width: W, height: H } = imgData;
  const mask = timerMask(imgData);
  const lines = mergeLines(letterBoxes(mask, W, H))
    .filter(l => l.y1 - l.y0 + 1 >= 10 && l.x1 - l.x0 > (l.y1 - l.y0) * 1.5);
  let found = null;
  for (const line of lines) {
    // the timer box: 0.79–0.83 black round the digits (edges and the dim 88:88 are the rest); LEDs and a
    // red board ≤ 0.05
    if (blackAround(imgData, mask, line) < 0.5) continue;
    const glyphs = lineGlyphs(mask, W, line);
    const digitH = Math.max(...glyphs.map(g => g.y1 - g.y0 + 1));
    let text = '', worst = Infinity;
    for (const g of glyphs) {
      const w = g.x1 - g.x0 + 1, h = g.y1 - g.y0 + 1;
      if (w < digitH * 0.4 && h < digitH * 0.9) { text += ':'; continue; } // the colon's two dots
      const c = classifyDigit(glyphFingerprint(mask, W, g));
      if (c.score < 0.75) { text = ''; break; }
      text += c.digit;
      worst = Math.min(worst, c.margin);
    }
    const m = text.match(/^(\d{1,2}):([0-5]\d)$/);
    if (!m) continue;
    const timer = { sec: Number(m[1]) * 60 + Number(m[2]), text: `${Number(m[1])}:${m[2]}`, unsure: worst < 0.15, box: line };
    // more than one (it shouldn't happen): the lowest one on the picture, where the timer sits
    if (!found || line.y0 > found.box.y0) found = timer;
  }
  return found;
}
