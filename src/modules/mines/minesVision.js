// Computer vision for 8x10 Minesweeper boards

import { MINES_ROWS, MINES_COLS } from './minesSolver.js';
import { getWorkCanvas, getWorkContext } from '../../utils/canvas.js';
import { cropScaled, CARD_SIZE } from '../../core/level/boardCards.js';

/** Hue in degrees (0–359) of an RGB colour; 0 for a grey. */
function hueOf(r, g, b) {
  const maxC = Math.max(r, g, b), minC = Math.min(r, g, b), delta = maxC - minC;
  if (!delta) return 0;
  let hue;
  if (maxC === r) hue = ((g - b) / delta) % 6;
  else if (maxC === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue = Math.round(hue * 60);
  return hue < 0 ? hue + 360 : hue;
}

/** The game's 3 is a flat brick red, #B03E39 (176, 62, 57), and its 5 a flat dark red, #863D38
 *  (134, 61, 56): the same hue, only darker (both measured on real boards, tests/fixtures/mines_guide.png
 *  and mines_five.png). A red stroke counts as a 5 when it is darker than halfway between the two, and
 *  any orange / amber / brown (hue 18° and up) too, in case a theme or another game draws it that way.
 *  `strong`: the digit's saturated pixels (the stroke itself); `fallback` when there are too few. */
export const MINES_THREE_RED = [176, 62, 57];
export const MINES_FIVE_RED = [134, 61, 56];
const FIVE_BELOW_RED = (MINES_THREE_RED[0] + MINES_FIVE_RED[0]) / 2; // 155
export function warmDigit(strong, fallback) {
  if (!strong || strong.length < 6) return fallback;
  const byLight = strong.slice().sort((a, b) => (a.pr + a.pg + a.pb) - (b.pr + b.pg + b.pb));
  const core = byLight[Math.floor(byLight.length / 2)];
  const hue = hueOf(core.pr, core.pg, core.pb);
  if (hue >= 18 && hue <= 65) return 5;
  if ((hue >= 340 || hue < 18) && core.pr < FIVE_BELOW_RED) return 5; // the 5's dark red
  if (hue >= 340 || hue < 18) return 3;
  return fallback;
}

export function parseMinesBoardFromImage(img) {
  const MAXDIM = 1200;
  let w = img.naturalWidth, h = img.naturalHeight;
  const scale = Math.min(1, MAXDIM / Math.max(w, h));
  w = Math.round(w * scale);
  h = Math.round(h * scale);

  const workCanvas = getWorkCanvas();
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = getWorkContext();
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  let data = ctx.getImageData(0, 0, w, h).data;
  // the numbers' sizes below are for the game's 440 px: an enlarged or a phone's smaller picture is read at
  // that size (a board at 1.5× came out a row off, full of 1s, 2027-01-01)
  if (w !== CARD_SIZE && Math.abs(w - h) < 0.04 * w) {
    data = cropScaled({ data, width: w, height: h }, { x: 0, y: 0, size: (w + h) / 2 }).data;
    w = h = CARD_SIZE;
  }

  let minX = 33 * (w / 440), maxX = 409 * (w / 440), minY = 73 * (h / 440), maxY = 409 * (h / 440);
  if (w !== h || w > 600) {
    minX = w * 0.05; maxX = w * 0.95; minY = h * 0.08; maxY = h * 0.95;
  }

  // Adaptive boundary snapping to outer dark grid lines
  function snapEdgeX(xEst) {
    let bestX = Math.round(xEst), minV = 999;
    const startX = Math.max(0, Math.floor(xEst - 15)), endX = Math.min(w - 1, Math.ceil(xEst + 15));
    const startY = Math.floor(minY + 10), endY = Math.floor(maxY - 10);
    for (let x = startX; x <= endX; x++) {
      let sum = 0, count = 0;
      for (let y = startY; y < endY; y += 2) {
        const idx = (y * w + x) * 4;
        sum += (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
        count++;
      }
      const avg = count ? sum / count : 999;
      if (avg < minV) { minV = avg; bestX = x; }
    }
    return minV < 90 ? bestX : Math.round(xEst);
  }

  function snapEdgeY(yEst) {
    let bestY = Math.round(yEst), minV = 999;
    const startY = Math.max(0, Math.floor(yEst - 15)), endY = Math.min(h - 1, Math.ceil(yEst + 15));
    const startX = Math.floor(minX + 10), endX = Math.floor(maxX - 10);
    for (let y = startY; y <= endY; y++) {
      let sum = 0, count = 0;
      for (let x = startX; x < endX; x += 2) {
        const idx = (y * w + x) * 4;
        sum += (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
        count++;
      }
      const avg = count ? sum / count : 999;
      if (avg < minV) { minV = avg; bestY = y; }
    }
    return minV < 90 ? bestY : Math.round(yEst);
  }

  minX = snapEdgeX(minX);
  maxX = snapEdgeX(maxX);
  minY = snapEdgeY(minY);
  maxY = snapEdgeY(maxY);

  const cellW = (maxX - minX) / MINES_COLS;
  const cellH = (maxY - minY) / MINES_ROWS;

  function classifyMinesCell(cx0, cy0, cx1, cy1) {
    let rSum = 0, gSum = 0, bSum = 0, count = 0;
    let flagPx = 0;
    const cellPixels = [];

    for (let py = cy0; py < cy1 && py < h; py++) {
      for (let px = cx0; px < cx1 && px < w; px++) {
        const idx = (py * w + px) * 4;
        const pr = data[idx], pg = data[idx + 1], pb = data[idx + 2];
        rSum += pr; gSum += pg; bSum += pb; count++;
        if (pr > 160 && pg < 70 && pb < 70) flagPx++;
        cellPixels.push({ px, py, pr, pg, pb });
      }
    }
    if (!count) return '#';
    const avgBright = (rSum + gSum + bSum) / (3 * count);
    if (avgBright < 135) {
      return flagPx > count * 0.04 ? 'F' : '#';
    }

    // Revealed cell: locate text / digit stroke pixels
    const textPixels = [];
    let minPX = 9999, maxPX = -1, minPY = 9999, maxPY = -1;
    for (const p of cellPixels) {
      const bright = (p.pr + p.pg + p.pb) / 3;
      const colorSpread = Math.max(p.pr, p.pg, p.pb) - Math.min(p.pr, p.pg, p.pb);
      if (bright < 205 || colorSpread > 30) {
        textPixels.push(p);
        if (p.px < minPX) minPX = p.px;
        if (p.px > maxPX) maxPX = p.px;
        if (p.py < minPY) minPY = p.py;
        if (p.py > maxPY) maxPY = p.py;
      }
    }

    if (textPixels.length < 12) return 0; // Empty revealed tile

    const charW = maxPX - minPX + 1;
    const charH = maxPY - minPY + 1;
    const aspect = charW / (charH || 1);
    const targetY = Math.round(minPY + 0.65 * charH);
    let crossW = 0;
    for (const p of textPixels) {
      if (p.py === targetY) crossW++;
    }

    let bluePx = 0, greenPx = 0, redPx = 0, purplePx = 0, amberPx = 0, tealPx = 0;
    const strong = []; // the stroke's own colour (not its anti-aliased edge): for telling 3 from 5
    for (const p of textPixels) {
      const { pr, pg, pb } = p;
      const maxC = Math.max(pr, pg, pb), minC = Math.min(pr, pg, pb), delta = maxC - minC;
      const hue = hueOf(pr, pg, pb);
      const sat = maxC > 0 ? delta / maxC : 0;
      if (sat > 0.4) strong.push(p);

      // By hue first. The RGB rules below only catch pale edge pixels whose hue is unreliable; they used
      // to come first, and "R well above G and B" took every orange / amber / brown pixel for red, so a
      // 5 always read as a 3.
      if (sat > 0.16 && hue >= 245 && hue <= 305) purplePx++;
      else if (sat > 0.16 && hue >= 185 && hue < 245) bluePx++;
      else if (sat > 0.16 && hue >= 165 && hue < 185) tealPx++;
      else if (sat > 0.16 && hue >= 85 && hue < 165) greenPx++;
      else if (sat > 0.25 && hue >= 18 && hue <= 65) amberPx++;
      else if (sat > 0.20 && (hue >= 340 || hue < 18)) redPx++;
      else if (pb > pg + 15 && pr > pg + 10) purplePx++;
      else if (pb > pr + 20 && pg >= pr - 8 && pb > pg + 8) bluePx++;
      else if (pg > pr + 15 && pb > pr + 15) tealPx++;
      else if (pg > pr + 15 && pg > pb + 5) greenPx++;
      else if (pr > pg + 15 && pg > pb + 15) amberPx++;
      else if (pr > pg + 25 && pr > pb + 25) redPx++;
    }

    const votes = { 1: bluePx, 2: greenPx, 3: redPx, 4: purplePx, 5: amberPx, 6: tealPx };

    if ((aspect >= 0.62 || crossW >= 8) && (purplePx > 4 || bluePx > 4)) {
      votes[4] += 50;
    } else if ((aspect < 0.52 && crossW <= 6) && (bluePx > 4 || purplePx > 4)) {
      votes[1] += 50;
    }

    let winner = 1, maxV = -1;
    for (const [k, v] of Object.entries(votes)) {
      if (v > maxV) { maxV = v; winner = parseInt(k, 10); }
    }
    if (maxV < 8) return 0;
    if (winner === 3 || winner === 5) {
      // the game draws a digit in one flat colour, which tells them apart. A JPEG smears it, and darkens the
      // 3's red to the 5's: then by shape, in the digit's upper part a 5's stroke is on the left, a 3's right
      const mid = strong.slice().sort((p, q) => (p.pr + p.pg + p.pb) - (q.pr + q.pg + q.pb))[strong.length >> 1];
      const flat = mid ? strong.filter(p => Math.abs(p.pr - mid.pr) + Math.abs(p.pg - mid.pg) + Math.abs(p.pb - mid.pb) <= 6).length : 0;
      if (flat >= strong.length * 0.5) return warmDigit(strong, winner);
      let l = 0, rt = 0;
      for (const p of strong) {
        const fy = (p.py - minPY) / charH, fx = (p.px - minPX) / charW;
        if (fy > 0.2 && fy < 0.45) { if (fx < 0.36) l++; else if (fx > 0.64) rt++; }
      }
      if (Math.max(l, rt) >= 4 && Math.max(l, rt) > 2 * Math.min(l, rt)) return l > rt ? 5 : 3;
      return warmDigit(strong, winner);
    }
    return winner;
  }

  const gridData = [];
  for (let r = 0; r < MINES_ROWS; r++) {
    const row = [];
    for (let c = 0; c < MINES_COLS; c++) {
      const x0 = Math.round(minX + c * cellW), x1 = Math.round(minX + (c + 1) * cellW);
      const y0 = Math.round(minY + r * cellH), y1 = Math.round(minY + (r + 1) * cellH);
      const mx = Math.round((x1 - x0) * 0.15), my = Math.round((y1 - y0) * 0.15);
      const cx0 = x0 + mx, cx1 = x1 - mx, cy0 = y0 + my, cy1 = y1 - my;
      const state = classifyMinesCell(cx0, cy0, cx1, cy1);
      row.push({ r, c, name: String.fromCharCode(65 + c) + (r + 1), state, isSafe: false, isMine: false });
    }
    gridData.push(row);
  }

  return gridData;
}
