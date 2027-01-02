// Reads the error number from a Bluescreen crash picture: the big white digits at the bottom of the
// blue screen, right of the square code. Locating is plain pixel work (testable in node); the digits
// are read with the shared Tesseract pool.

const isBlue = (r, g, b) => b > 140 && b - r > 90 && b - g > 50;

function findDigitsInPanel(px, { x0, y0, x1, y1, pw, ph }) {
  // white ink inside the screen (text #f3f6fc, soft edges up to the blue)
  const mask = new Uint8Array(pw * ph);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const [r, g, b] = px(x0 + x, y0 + y); if (Math.min(r, g, b) > 175) mask[y * pw + x] = 1; }

  // connected pieces of ink (8-connected)
  const seen = new Uint8Array(pw * ph), stack = new Int32Array(pw * ph), parts = [];
  for (let s = 0; s < pw * ph; s++) {
    if (!mask[s] || seen[s]) continue;
    let n = 0, top = 0, bx0 = pw, by0 = ph, bx1 = -1, by1 = -1;
    stack[top++] = s; seen[s] = 1;
    while (top) {
      const p = stack[--top], x = p % pw, y = (p - x) / pw; n++;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= pw || ny >= ph) continue;
        const q = ny * pw + nx;
        if (mask[q] && !seen[q]) { seen[q] = 1; stack[top++] = q; }
      }
    }
    parts.push({ x0: bx0, y0: by0, x1: bx1, y1: by1, n, w: bx1 - bx0 + 1, h: by1 - by0 + 1 });
  }
  // digits: tall (the number is the biggest text), in the lower half, not the solid squares of the code
  const digits = parts.filter(p => p.h >= ph * 0.08 && p.h <= ph * 0.3 && (p.y0 + p.y1) / 2 > ph * 0.5
    && p.w <= p.h * 1.1 && p.n / (p.w * p.h) < 0.8);
  if (!digits.length) return null;
  // the row with the most digits of one height
  let best = null;
  for (const d of digits) {
    const row = digits.filter(o => Math.min(o.y1, d.y1) - Math.max(o.y0, d.y0) >= Math.min(o.h, d.h) * 0.6 && Math.abs(o.h - d.h) <= d.h * 0.25);
    if (!best || row.length > best.length) best = row;
  }
  best.sort((a, b) => a.x0 - b.x0);
  if (best.length > 4) {
    // A piece of the square code on the left can pass the fill check; split on wide gaps and keep the rightmost 4-digit run
    const runs = [[best[0]]];
    for (let i = 1; i < best.length; i++) {
      const prev = best[i - 1], cur = best[i];
      if (cur.x0 - prev.x1 <= Math.max(prev.h, cur.h) * 0.45) runs[runs.length - 1].push(cur);
      else runs.push([cur]);
    }
    const fourRuns = runs.filter(r => r.length >= 4);
    best = fourRuns.length ? fourRuns[fourRuns.length - 1] : runs.reduce((a, b) => (b.length >= a.length ? b : a));
  }
  const glyphs = best.map(p => [x0 + p.x0, y0 + p.y0, x0 + p.x1, y0 + p.y1]);
  const box = [Math.min(...glyphs.map(g => g[0])), Math.min(...glyphs.map(g => g[1])), Math.max(...glyphs.map(g => g[2])), Math.max(...glyphs.map(g => g[3]))];
  return { panel: [x0, y0, x1, y1], glyphs, box };
}

/**
 * { data, width, height } (ImageData-like) → { panel, glyphs, box } or { reason, blue: there is a blue screen }.
 * panel: the blue screen [x0, y0, x1, y1]; glyphs: each digit's box, left to right; box: all of them.
 */
export function locateErrorNumber({ data, width: W, height: H }) {
  const px = (x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  // Find connected blue regions rather than projecting over the whole image, so other blue
  // modules on a board screenshot (e.g. a blue Button) don't stretch the Bluescreen panel.
  const blueMask = new Uint8Array(W * H);
  for (let p = 0, i = 0; p < W * H; p++, i += 4) {
    if (isBlue(data[i], data[i + 1], data[i + 2])) blueMask[p] = 1;
  }
  const seen = new Uint8Array(W * H), stack = new Int32Array(W * H), panels = [];
  for (let s = 0; s < W * H; s++) {
    if (!blueMask[s] || seen[s]) continue;
    let n = 0, top = 0, bx0 = W, by0 = H, bx1 = -1, by1 = -1;
    stack[top++] = s; seen[s] = 1;
    while (top) {
      const p = stack[--top], x = p % W, y = (p - x) / W; n++;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      if (x > 0 && blueMask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[top++] = p - 1; }
      if (x + 1 < W && blueMask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[top++] = p + 1; }
      if (y > 0 && blueMask[p - W] && !seen[p - W]) { seen[p - W] = 1; stack[top++] = p - W; }
      if (y + 1 < H && blueMask[p + W] && !seen[p + W]) { seen[p + W] = 1; stack[top++] = p + W; }
    }
    const pw = bx1 - bx0 + 1, ph = by1 - by0 + 1;
    if (pw >= W * 0.1 && ph >= H * 0.1 && n >= pw * ph * 0.35) {
      panels.push({ x0: bx0, y0: by0, x1: bx1, y1: by1, pw, ph, n });
    }
  }
  if (!panels.length) return { reason: 'No blue screen in this picture — is the Bluescreen crashed?' };
  panels.sort((a, b) => b.n - a.n);

  let fallback = null;
  for (const cand of panels.slice(0, 4)) {
    const res = findDigitsInPanel(px, cand);
    if (res && res.glyphs.length === 4) return res;
    if (!fallback && res) fallback = res;
  }
  return fallback || { reason: 'Found the blue screen but no error number on it.', blue: true };
}

// dark ink on white, `h` px tall, for Tesseract
function inkCanvas(img, [bx0, by0, bx1, by1], h = 64) {
  const pad = Math.round((by1 - by0 + 1) * 0.3);
  const sx = Math.max(0, bx0 - pad), sy = Math.max(0, by0 - pad);
  const sw = Math.min(img.width - sx, bx1 - bx0 + 1 + pad * 2), sh = Math.min(img.height - sy, by1 - by0 + 1 + pad * 2);
  const k = h / (by1 - by0 + 1);
  const c = document.createElement('canvas');
  c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img.canvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.min(d.data[i], d.data[i + 1], d.data[i + 2]);
    const ink = v > 175 ? 0 : 255; // white text → black ink
    d.data[i] = d.data[i + 1] = d.data[i + 2] = ink; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/**
 * Picture (img / canvas) → { ok, error, sure } or { ok: false, reason }.
 * sure: false when the line didn't read as 4 digits, or the picture doesn't show 4 digit shapes.
 */
export async function readBluescreenImage(img, onStatus = () => {}) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H);
  const loc = locateErrorNumber(id);
  if (!loc.glyphs) return { ok: false, reason: loc.reason };
  onStatus('Reading the error number…');
  const { ensureOCRWorker } = await import('../search/searchOCR.js');
  const worker = await ensureOCRWorker();
  const src = { canvas: cv, width: W, height: H };
  await worker.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: '7' });
  const line = (await worker.recognize(inkCanvas(src, loc.box))).data.text.replace(/\D/g, '');
  const four = (s) => /^\d{4}$/.test(s);
  // the whole line reads best; digit by digit only when it didn't give four (alone, a bold 0 can read as 1)
  let each = '';
  if (!four(line)) {
    await worker.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: '10' });
    for (const box of loc.glyphs) each += ((await worker.recognize(inkCanvas(src, box))).data.text.replace(/\D/g, '') || '?')[0];
  }
  const error = four(line) ? line : four(each) ? each : (line || each);
  return { ok: four(error), error, sure: four(line) && loc.glyphs.length === 4, line, each, reason: four(error) ? '' : `Read "${error}" — type the 4-digit error number below.` };
}
