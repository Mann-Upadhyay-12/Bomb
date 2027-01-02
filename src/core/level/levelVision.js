// Reads a bomb-board screenshot (grid of module cards with orange titles) and returns the
// modules in board order (left → right, top → bottom). Empty slots have no title and are skipped.
import { TITLE_REFS } from './levelTitleRefs.js';

const FP_W = 48, FP_H = 12;

// orange title ink, e.g. rgb(250, 203, 130) — excludes the yellow lamps (blue ≈ 0) and red LEDs
export function isTitleInk(r, g, b) {
  return r > 190 && g > 140 && g < 225 && b > 80 && b < 170 && r - b > 70 && r - g > 25;
}

export function imageToData(img, maxDim = 2400) {
  const sc = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.round(img.naturalWidth * sc), H = Math.round(img.naturalHeight * sc);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  return g.getImageData(0, 0, W, H);
}

// connected components of title ink (letters), 8-connected
export function letterBoxes(mask, W, H) {
  const seen = new Uint8Array(W * H), stack = new Int32Array(W * H), boxes = [];
  for (let p0 = 0; p0 < W * H; p0++) {
    if (!mask[p0] || seen[p0]) continue;
    let sp = 0, n = 0;
    stack[sp++] = p0; seen[p0] = 1;
    let x0 = W, x1 = -1, y0 = H, y1 = -1;
    while (sp) {
      const p = stack[--sp], x = p % W, y = (p - x) / W;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const q = ny * W + nx;
        if (mask[q] && !seen[q]) { seen[q] = 1; stack[sp++] = q; }
      }
    }
    if (n >= 6) boxes.push({ x0, x1, y0, y1, n });
  }
  return boxes;
}

// merge letters that sit on the same text line and are close together into words / titles
export function mergeLines(boxes) {
  const items = boxes.map(b => ({ ...b }));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        const h = Math.max(a.y1 - a.y0, b.y1 - b.y0) + 1;
        const vOverlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
        if (vOverlap > h * 0.35 && gap < h * 0.9) {
          a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1);
          a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1);
          a.n += b.n;
          items.splice(j, 1);
          changed = true;
          j--;
        }
      }
    }
  }
  return items;
}

function fingerprint(mask, W, box) {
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

const encodeFp = fp => Array.from(fp.v, x => Math.round(x * 9)).join('');
const decodeFp = s => Float32Array.from(s, d => Number(d) / 9);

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

// light 3×3 blur so 1px edge differences between screenshot sizes don't dominate the match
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

/** Title references ready to compare (a different list can be passed for tests). */
export const prepareRefs = (list) => list.map(r => ({ name: r.name, aspect: r.aspect, v: soften(decodeFp(r.fp)) }));
const REFS = prepareRefs(TITLE_REFS);

function classify(fp, refs) {
  fp.soft = fp.soft || soften(fp.v);
  // a name can have several references: the margin is to the best *other* name
  const byName = new Map();
  for (const r of refs) {
    const s = corr(fp.soft, r.v) - 0.6 * Math.abs(Math.log(fp.aspect / r.aspect));
    if (!byName.has(r.name) || s > byName.get(r.name)) byName.set(r.name, s);
  }
  let best = null, bs = -Infinity, second = -Infinity;
  for (const [name, s] of byName) {
    if (s > bs) { second = bs; bs = s; best = name; }
    else if (s > second) second = s;
  }
  return { name: best, score: bs, margin: bs - second };
}

/** One line of letters in the titles' font (the name under the open Eye) → { name, score, margin }, compared
 *  with every title: the caller decides whether a name it can't be is a misreading. */
export const nameOfLine = (mask, W, box) => classify(fingerprint(mask, W, box), REFS);

/**
 * @returns {{ titles: Array<{ name: string|null, score: number, unsure: boolean, box: object, fp: string }> }}
 */
const REF_TITLE_H = 15; // title cap height (px) in the reference screenshots

/** The picture at f times its size (bilinear; each pixel averaged over its area when it gets smaller). */
export function rescale({ data, width: w, height: h }, f) {
  const W = Math.max(1, Math.round(w * f)), H = Math.max(1, Math.round(h * f));
  // per output pixel: the source pixels it covers and how much of each
  const spread = (n, N) => Array.from({ length: N }, (_, i) => {
    const c = (i + 0.5) * n / N - 0.5, r = Math.max(1, n / N), at = [];
    let sum = 0;
    for (let k = Math.ceil(c - r); k <= Math.floor(c + r); k++) {
      const v = 1 - Math.abs(k - c) / r;
      if (v > 0) { at.push([Math.min(n - 1, Math.max(0, k)), v]); sum += v; }
    }
    return at.map(([k, v]) => [k, v / sum]);
  });
  const xs = spread(w, W), ys = spread(h, H);
  const mid = new Float32Array(W * h * 3), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    for (const [k, v] of xs[x]) { const i = (y * w + k) * 4; mid[o] += data[i] * v; mid[o + 1] += data[i + 1] * v; mid[o + 2] += data[i + 2] * v; }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (const [k, v] of ys[y]) { const i = (k * W + x) * 3; r += mid[i] * v; g += mid[i + 1] * v; b += mid[i + 2] * v; }
    const o = (y * W + x) * 4;
    out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
  }
  return { data: out, width: W, height: H };
}

const strictInk = ({ data, width: W, height: H }) => {
  const mask = new Uint8Array(W * H);
  for (let i = 0, p = 0; p < W * H; p++, i += 4) if (isTitleInk(data[i], data[i + 1], data[i + 2])) mask[p] = 1;
  return mask;
};

/**
 * Title ink in a JPEG (a phone's picture). JPEG keeps each pixel's brightness but shares its colour with
 * the pixels around it, so the thin letters come out nearly white next to an orange haze and isTitleInk
 * loses them: a board of 7 came back as 4, with nothing said (2027-01-01). Here a pixel is ink when it
 * is bright and the colour AROUND it is the titles' orange.
 */
function softInk({ data, width: W, height: H }) {
  const R = 3, mask = new Uint8Array(W * H);
  const sums = (f) => { // summed-area table of f(pixel)
    const s = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) { let run = 0; for (let x = 0; x < W; x++) { run += f((y * W + x) * 4); s[(y + 1) * (W + 1) + x + 1] = s[y * (W + 1) + x + 1] + run; } }
    return (x0, y0, x1, y1) => s[y1 * (W + 1) + x1] - s[y0 * (W + 1) + x1] - s[y1 * (W + 1) + x0] + s[y0 * (W + 1) + x0];
  };
  const rb = sums((i) => data[i] - data[i + 2]), rg = sums((i) => data[i] - data[i + 1]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < 128 || data[i] <= data[i + 2]) continue;
    const x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(W, x + R + 1), y1 = Math.min(H, y + R + 1), n = (x1 - x0) * (y1 - y0);
    const b = rb(x0, y0, x1, y1) / n, g = rg(x0, y0, x1, y1) / n;
    if (b > 16 && b < 105 && g > 4 && g < 0.62 * b) mask[y * W + x] = 1;
  }
  return mask;
}

// A bomb with batteries has a red board (red frame, dark red between the cards) instead of a grey one.
const isRedFrame = (r, g, b) => r >= 90 && r > 2 * Math.max(g, b);
const isRedGap = (r, g, b) => r >= 30 && r < 110 && r > 2.2 * Math.max(g, b);
/** Is this a red board (→ the bomb has batteries)? → { red, frameSides, gapShare } */
export function boardIsRed(imgData) {
  const { data, width: W, height: H } = imgData;
  const px = (x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const lumOf = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
  // the frame: walk in from the middle of each edge, past any black margin
  let frameSides = 0;
  const walks = [[0, H >> 1, 1, 0, W], [W - 1, H >> 1, -1, 0, W], [W >> 1, 0, 0, 1, H], [W >> 1, H - 1, 0, -1, H]];
  for (const [x0, y0, dx, dy, n] of walks) {
    for (let k = 0; k < n * 0.15; k++) {
      if (lumOf(px(x0 + dx * k, y0 + dy * k)) < 25) continue;
      const q = px(x0 + dx * (k + 2), y0 + dy * (k + 2)); // past the soft edge
      if (isRedFrame(...q)) frameSides++;
      break;
    }
  }
  // a cropped screenshot has no frame: the dark red gaps between the cards
  let red = 0, tot = 0;
  for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) { tot++; if (isRedGap(...px(x, y))) red++; }
  const gapShare = red / tot;
  return { red: frameSides >= 2 || gapShare > 0.02, frameSides, gapShare };
}

/**
 * Status LED in the top-right corner of a module card (`'green'` disarmed, `'red'` armed, or `null`).
 * Checks bright LEDs first, then dimmed LEDs (e.g. power-cycled cards with a dark overlay) in a
 * tighter horizontal band that avoids the outer card bevel.
 */
export function detectCardLed(imgData, box, titleH) {
  const { data, width: W, height: H } = imgData;
  const cx = (box.x0 + box.x1) / 2;
  const xMin = Math.max(0, Math.round(cx + 5.5 * titleH));
  const xMax = Math.min(W - 1, Math.round(cx + 9.5 * titleH));
  const yMin = Math.max(0, Math.round(box.y0 - 1.0 * titleH));
  const yMax = Math.min(H - 1, Math.round(box.y1 + 0.3 * titleH));
  let rCnt = 0, gCnt = 0;
  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const i = (y * W + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 165 && r - Math.max(g, b) > 70) rCnt++;
      else if (g > 165 && g - Math.max(r, b) > 50) gCnt++;
    }
  }
  if (gCnt > rCnt && gCnt >= 6) return 'green';
  if (rCnt > gCnt && rCnt >= 6) return 'red';

  // Dimmed LED fallback (card covered by dark power-cycle overlay)
  const dxMin = Math.max(0, Math.round(cx + 6.4 * titleH));
  const dxMax = Math.min(W - 1, Math.round(cx + 8.5 * titleH));
  let dr = 0, dg = 0;
  for (let y = yMin; y <= yMax; y++) {
    for (let x = dxMin; x <= dxMax; x++) {
      const i = (y * W + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (g > 45 && g - r >= 18 && g - b >= 12) dg++;
      else if (r > 55 && r - g >= 30 && r - b >= 30) dr++;
    }
  }
  if (dg > dr && dg >= 6) return 'green';
  if (dr > dg && dr >= 6) return 'red';
  return null;
}

const isDimTitleInk = (r, g, b) => r > 42 && r - b >= 14 && r > g && g - b >= 8;

function recoverDimmedTitles(imgData, kept, titleH, refs) {
  if (!kept.length || !refs.length) return kept;
  const { data, width: W, height: H } = imgData;

  // Cluster column X centers from detected bright titles
  const colXs = [];
  const sortedCx = kept.map(t => (t.box.x0 + t.box.x1) / 2).sort((a, b) => a - b);
  for (const cx of sortedCx) {
    const col = colXs.find(c => Math.abs(c.sum / c.n - cx) < titleH * 4);
    if (col) { col.sum += cx; col.n++; } else colXs.push({ sum: cx, n: 1 });
  }
  const cols = colXs.map(c => c.sum / c.n);

  // Collect row bands from detected bright titles
  const rowMap = new Map();
  for (const t of kept) {
    if (!rowMap.has(t.row)) rowMap.set(t.row, []);
    rowMap.get(t.row).push(t);
  }
  if (cols.length < 2 && rowMap.size < 2) return kept;

  const extra = [];
  for (const [ri, items] of rowMap) {
    const ry0 = items.reduce((s, t) => s + t.box.y0, 0) / items.length;
    const ry1 = items.reduce((s, t) => s + t.box.y1, 0) / items.length;
    for (const cx of cols) {
      if (items.some(t => Math.abs((t.box.x0 + t.box.x1) / 2 - cx) < titleH * 4)) continue;
      const px0 = Math.max(0, Math.round(cx - 6.5 * titleH));
      const px1 = Math.min(W - 1, Math.round(cx + 6.5 * titleH));
      const py0 = Math.max(0, Math.round(ry0 - 0.45 * titleH));
      const py1 = Math.min(H - 1, Math.round(ry1 + 0.45 * titleH));
      const pw = px1 - px0 + 1, ph = py1 - py0 + 1;
      if (pw <= 0 || ph <= 0) continue;

      // by colour; and for a JPEG, which smears the colour of such thin dim letters (softInk), by
      // brightness: clearly above the card behind them
      const at = (x, y) => ((py0 + y) * W + (px0 + x)) * 4;
      const lum = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const lums = [];
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) lums.push(lum(at(x, y)));
      lums.sort((a, b) => a - b);
      const card = lums[lums.length >> 1], ink = lums[Math.floor(lums.length * 0.98)];
      const tests = [(i) => isDimTitleInk(data[i], data[i + 1], data[i + 2])];
      if (ink - card >= 20 && card < 60) tests.push((i) => lum(i) > card + 0.45 * (ink - card));

      let best = null;
      for (const test of tests) {
        const pmask = new Uint8Array(pw * ph);
        for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (test(at(x, y))) pmask[y * pw + x] = 1;
        const cands = mergeLines(letterBoxes(pmask, pw, ph)).filter(l => {
          const bw = l.x1 - l.x0 + 1, bh = l.y1 - l.y0 + 1;
          return bw > bh * 2.0 && bh > titleH * 0.72 && bh < titleH * 1.5;
        });
        for (const cand of cands) {
          const fp = fingerprint(pmask, pw, cand);
          const c = classify(fp, refs);
          if (!best || c.score > best.c.score) best = { cand, fp, c };
        }
      }
      if (!best || best.c.score < 0.45) continue;

      const box = {
        x0: px0 + best.cand.x0,
        x1: px0 + best.cand.x1,
        y0: py0 + best.cand.y0,
        y1: py0 + best.cand.y1,
        n: best.cand.n
      };
      const led = detectCardLed(imgData, box, titleH);
      extra.push({
        name: best.c.name,
        score: best.c.score,
        unsure: best.c.score < 0.5 || best.c.margin < 0.05,
        box,
        row: ri,
        led,
        dimmed: true,
        fp: encodeFp(best.fp),
        aspect: best.fp.aspect
      });
    }
  }

  if (!extra.length) return kept;
  return [...kept, ...extra].sort((a, b) => a.row - b.row || (a.box.x0 + a.box.x1) - (b.box.x0 + b.box.x1));
}

/** How well a reading went: each title counts for how clearly it was read. */
const readingWorth = ({ titles }) => titles.reduce((s, t) => s + (t.name ? Math.max(0, t.score - 0.4) * (t.unsure ? 0.5 : 1) : 0), 0);

export function readBoard(imgData, opts = {}) {
  const strict = readWith(imgData, strictInk, opts);
  if (opts.refs && !opts.refs.length) return strict;
  const soft = readWith(imgData, softInk, opts);
  return readingWorth(soft) > readingWorth(strict) + 0.25 ? soft : strict;
}

/** inkOf: strictInk or softInk */
function readWith(imgData, inkOf, { refs = REFS, pass = 0 } = {}, mask = inkOf(imgData)) {
  const { width: W, height: H } = imgData;
  // letters leave gaps in their box (a title fills 37-60 % of it): a full box is a block of colour. Queens'
  // orange squares are the titles' very colour, and rows of them, taller than the titles, set the size a
  // title must have: every real title was then too small (a whole-bomb picture read as "QUEENS / COMPLEX
  // WIRES", 2027-01-01)
  const solid = l => l.n > 0.8 * (l.x1 - l.x0 + 1) * (l.y1 - l.y0 + 1);
  let lines = mergeLines(letterBoxes(mask, W, H)).filter(l => l.x1 - l.x0 > (l.y1 - l.y0) * 2.2 && !solid(l));
  if (!lines.length) return { titles: [] };

  // titles all share one font size; smaller orange text inside cards (e.g. "READY") is dropped
  const hs = lines.map(l => l.y1 - l.y0 + 1).sort((a, b) => a - b);
  const titleH = hs[hs.length - 1 - Math.floor((hs.length - 1) / 3)];
  lines = lines.filter(l => {
    const h = l.y1 - l.y0 + 1;
    // up to 1.45×: J and Q hang below the line (BLACKJACK, QUEENS, WIRE SEQUENCES)
    return h > titleH * 0.78 && h < titleH * 1.45;
  });

  // fingerprints only compare well at the reference size: rescale the screenshot once so titles match it
  if (pass === 0) {
    const f = REF_TITLE_H / titleH;
    if ((f < 0.85 || f > 1.15) && f > 0.3 && f < 3) {
      const r = readWith(rescale(imgData, f), inkOf, { refs, pass: 1 });
      const back = (b) => ({ ...b, x0: Math.round(b.x0 / f), x1: Math.round(b.x1 / f), y0: Math.round(b.y0 / f), y1: Math.round(b.y1 / f) });
      const resized = { titles: r.titles.map(t => ({ ...t, box: back(t.box) })) }; // places on the picture that was given
      const asItIs = readWith(imgData, inkOf, { refs, pass: 1 }, mask);
      return readingWorth(asItIs) > readingWorth(resized) ? asItIs : resized;
    }
  }

  // board order: rows (by title y), then columns
  lines.sort((a, b) => a.y0 - b.y0);
  const rows = [];
  for (const l of lines) {
    const row = rows.find(r => Math.abs(r.y - l.y0) < titleH * 1.5);
    if (row) row.items.push(l); else rows.push({ y: l.y0, items: [l] });
  }
  const ordered = rows.flatMap((r, ri) => r.items.sort((a, b) => (a.x0 + a.x1) - (b.x0 + b.x1)).map(box => ({ box, row: ri })));

  const titles = ordered.map(({ box, row }) => {
    const fp = fingerprint(mask, W, box);
    const c = refs.length ? classify(fp, refs) : { name: null, score: 0, margin: 0 };
    const led = detectCardLed(imgData, box, titleH);
    return { name: c.name, score: c.score, unsure: c.score < 0.5 || c.margin < 0.05, box, row, led, fp: encodeFp(fp), aspect: fp.aspect };
  });
  if (!refs.length) return { titles };
  // Something that looks like no known title is dropped (stray orange art inside a card) — unless it
  // sits in a row of real titles: then it is a module with no reference yet, kept as "?" to pick by
  // hand instead of silently disappearing from the level.
  const titleRows = new Set(titles.filter(t => t.score >= 0.5).map(t => t.row));
  // Outside such a row only a clear match counts (the small orange READY on Morse Code can pass the
  // size check on a resized screenshot and sit in a row of its own).
  const kept = titles
    .filter(t => t.score >= 0.5 || titleRows.has(t.row))
    .map(t => (t.score > 0.25 ? t : { ...t, name: null, unsure: true, unknown: true }));
  return {
    titles: recoverDimmedTitles(imgData, kept, titleH, refs)
  };
}
