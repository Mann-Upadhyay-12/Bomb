// Computer vision for Maze walls and Start/Goal dots

import { MAZE_SIZE } from './mazeSolver.js';
import { getWorkCanvas, getWorkContext } from '../../utils/canvas.js';

export function detectMazeWalls(img) {
  const MAXDIM = 800;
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
  const imgData = ctx.getImageData(0, 0, w, h).data;

  const gx = 100 * (w / 440), gy = 122 * (h / 440), gw = 240 * (w / 440), gh = 240 * (h / 440);
  const N = MAZE_SIZE, cw = gw / N, ch = gh / N;

  const wallsGrid = Array.from({ length: N }, () =>
    Array.from({ length: N }, () => ({ u: false, d: false, l: false, r: false }))
  );

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (r === 0) wallsGrid[r][c].u = true;
      if (r === N - 1) wallsGrid[r][c].d = true;
      if (c === 0) wallsGrid[r][c].l = true;
      if (c === N - 1) wallsGrid[r][c].r = true;

      if (c < N - 1) {
        const wx = Math.round(gx + (c + 1) * cw);
        const wy1 = Math.round(gy + (r + 0.2) * ch);
        const wy2 = Math.round(gy + (r + 0.8) * ch);
        let sumLum = 0, count = 0;
        for (let py = wy1; py < wy2 && py < h; py++) {
          for (let px = Math.max(0, wx - 2); px <= Math.min(w - 1, wx + 2); px++) {
            const idx = (py * w + px) * 4;
            sumLum += 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
            count++;
          }
        }
        if (count > 0 && sumLum / count < 120) {
          wallsGrid[r][c].r = true;
          wallsGrid[r][c + 1].l = true;
        }
      }

      if (r < N - 1) {
        const wy = Math.round(gy + (r + 1) * ch);
        const wx1 = Math.round(gx + (c + 0.2) * cw);
        const wx2 = Math.round(gx + (c + 0.8) * cw);
        let sumLum = 0, count = 0;
        for (let py = Math.max(0, wy - 2); py <= Math.min(h - 1, wy + 2); py++) {
          for (let px = wx1; px < wx2 && px < w; px++) {
            const idx = (py * w + px) * 4;
            sumLum += 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
            count++;
          }
        }
        if (count > 0 && sumLum / count < 120) {
          wallsGrid[r][c].d = true;
          wallsGrid[r + 1][c].u = true;
        }
      }
    }
  }

  return wallsGrid;
}

export function detectMazeDots(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = canvas.width, h = canvas.height;

  const gx = 100 * (w / 440), gy = 122 * (h / 440), gw = 240 * (w / 440), gh = 240 * (h / 440);
  const N = MAZE_SIZE, cw = gw / N, ch = gh / N;

  let rSX = 0, rSY = 0, rCnt = 0;
  let ySX = 0, ySY = 0, yCnt = 0;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const idx = (py * w + px) * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      if (r > 180 && g < 100 && b < 100) {
        rSX += px; rSY += py; rCnt++;
      } else if (r > 180 && g > 180 && b < 100) {
        ySX += px; ySY += py; yCnt++;
      }
    }
  }

  let startPos = null;
  let goalPos = null;

  if (rCnt > 0) {
    const rx = rSX / rCnt, ry = rSY / rCnt;
    startPos = {
      r: Math.min(N - 1, Math.max(0, Math.floor((ry - gy) / ch))),
      c: Math.min(N - 1, Math.max(0, Math.floor((rx - gx) / cw)))
    };
  }
  if (yCnt > 0) {
    const yx = ySX / yCnt, yy = ySY / yCnt;
    goalPos = {
      r: Math.min(N - 1, Math.max(0, Math.floor((yy - gy) / ch))),
      c: Math.min(N - 1, Math.max(0, Math.floor((yx - gx) / cw)))
    };
  }

  return { startPos, goalPos };
}

export function isDotsImage(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let redCount = 0, yelCount = 0;
  for (let i = 0; i < data.length; i += 16) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r > 180 && g < 100 && b < 100) redCount++;
    if (r > 180 && g > 180 && b < 100) yelCount++;
  }
  return redCount > 10 || yelCount > 10;
}

export function isStrip(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return false;
  const r = h / w;
  return r >= 1.35 || r <= (1 / 1.35);
}

// Detects strip layout for 1x1, 1x2, 1x3 ... up to 1x9 (9 max)
// Each square module has fixed size, so Wx(K*H) or (K*W)xH
export function detectMazeStripLayout(W, H, maxCount = 9) {
  if (!W || !H) return { cols: 1, rows: 1, count: 1, orientation: 'square' };
  const rV = H / W;
  const rH = W / H;
  // Horizontal strip (1 row x K cols, e.g. (2x, y), (3x, y) ...)
  if (rH >= 1.35) {
    const cols = Math.max(1, Math.min(maxCount, Math.round(rH)));
    return { cols, rows: 1, count: cols, orientation: 'horizontal' };
  }
  // Vertical strip (K rows x 1 col, e.g. (x, 2y), (x, 5y), (x, 8y) ...)
  if (rV >= 1.35) {
    const rows = Math.max(1, Math.min(maxCount, Math.round(rV)));
    return { cols: 1, rows, count: rows, orientation: 'vertical' };
  }
  // Single square module (1x1)
  return { cols: 1, rows: 1, count: 1, orientation: 'square' };
}

export function mazeLayout(W, H) {
  return detectMazeStripLayout(W, H);
}

// Extract walls from one maze slice (from public/maze.html)
export function extractWallsFromCanvas(cv) {
  const w = cv.width, h = cv.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const d = ctx.getImageData(0, 0, w, h).data;
  const lum = new Uint8Array(w * h), lt = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    lt[i] = (r > 150 && g > 150 && b > 150 && lum[i] > 165) ? 1 : 0;
  }

  const x0 = Math.floor(w * 0.08), x1 = Math.floor(w * 0.92);
  const y0 = Math.floor(h * 0.18), y1 = Math.floor(h * 0.96);
  const rc = new Int32Array(h), cc = new Int32Array(w);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (lt[y * w + x]) { rc[y]++; cc[x]++; }
    }
  }

  const span = (a, lo, hi) => {
    let m = 0;
    for (let i = lo; i < hi; i++) m = Math.max(m, a[i]);
    let s = -1, e = -1;
    for (let i = lo; i < hi; i++) {
      if (m > 0 && a[i] >= m * 0.45) {
        if (s < 0) s = i;
        e = i;
      }
    }
    return [s, e];
  };

  const [ty, by] = span(rc, y0, y1);
  const [lx, rx] = span(cc, x0, x1);
  const bw = rx - lx + 1, bh = by - ty + 1;
  let gx, gy, gw, gh, fallback = false;

  if (lx >= 0 && ty >= 0 && bw > w * 0.3 && Math.abs(bw - bh) < 0.12 * Math.max(bw, bh)) {
    const s = bw / 234;
    gx = lx - 3 * s;
    gy = ty - 3 * s;
    gw = bw + 6 * s;
    gh = bh + 6 * s;
  } else {
    fallback = true;
    gx = 100 * w / 440;
    gy = 122 * h / 440;
    gw = 240 * w / 440;
    gh = 240 * h / 440;
  }

  const N = 8;
  const cw = gw / N, ch = gh / N;
  const TOL = Math.max(2, Math.round(0.17 * cw));
  const DARK = 140, NEED = 0.7;
  const grid = Array.from({ length: N }, () =>
    Array.from({ length: N }, () => ({ u: false, d: false, l: false, r: false }))
  );
  let count = 0;

  const vWall = (r, c) => {
    const xl = Math.round(gx + (c + 1) * cw);
    const ya = Math.round(gy + (r + 0.28) * ch);
    const yb = Math.round(gy + (r + 0.72) * ch);
    let best = 0;
    for (let dx = -TOL; dx <= TOL; dx++) {
      const x = xl + dx;
      if (x < 0 || x >= w) continue;
      let n = 0, t = 0;
      for (let y = ya; y <= yb; y++) {
        if (y < 0 || y >= h) continue;
        t++;
        if (lum[y * w + x] < DARK) n++;
      }
      if (t) best = Math.max(best, n / t);
    }
    return best >= NEED;
  };

  const hWall = (r, c) => {
    const yl = Math.round(gy + (r + 1) * ch);
    const xa = Math.round(gx + (c + 0.28) * cw);
    const xb = Math.round(gx + (c + 0.72) * cw);
    let best = 0;
    for (let dy = -TOL; dy <= TOL; dy++) {
      const y = yl + dy;
      if (y < 0 || y >= h) continue;
      let n = 0, t = 0;
      for (let x = xa; x <= xb; x++) {
        if (x < 0 || x >= w) continue;
        t++;
        if (lum[y * w + x] < DARK) n++;
      }
      if (t) best = Math.max(best, n / t);
    }
    return best >= NEED;
  };

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (r === 0) grid[r][c].u = true;
      if (r === N - 1) grid[r][c].d = true;
      if (c === 0) grid[r][c].l = true;
      if (c === N - 1) grid[r][c].r = true;
      if (c < N - 1 && vWall(r, c)) { grid[r][c].r = true; grid[r][c + 1].l = true; count++; }
      if (r < N - 1 && hWall(r, c)) { grid[r][c].d = true; grid[r + 1][c].u = true; count++; }
    }
  }

  return { grid, g: { gx, gy, gw, gh }, count, fallback, cv };
}

// Slices manual strip dynamically into K parts based on image dimensions and extracts walls
export function processMazeManual(img) {
  const W = img.naturalWidth || img.width;
  const H = img.naturalHeight || img.height;
  const L = detectMazeStripLayout(W, H);
  const sw = W / L.cols, sh = H / L.rows;
  const res = [];

  for (let i = 0; i < L.count; i++) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(sw);
    cv.height = Math.round(sh);
    const ctx = cv.getContext('2d');
    const sx = (i % L.cols) * sw;
    const sy = Math.floor(i / L.cols) * sh;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    res.push(extractWallsFromCanvas(cv));
  }

  return { res, layout: L, count: L.count };
}

// Checks if an image is a defuser strip (e.g. 2 or 3 stacked bomb modules, H/W between 1.6 and 2.9)
export function isDefuserStrip(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return false;
  const r = h / w;
  return r >= 1.6 && r < 3.0;
}

// Slices a defuser strip into individual bomb module canvases
export function sliceDefuserStrip(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const k = Math.max(2, Math.round(h / w));
  const sh = h / k;
  const slices = [];
  for (let i = 0; i < k; i++) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = Math.round(sh);
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, Math.round(i * sh), w, Math.round(sh), 0, 0, w, Math.round(sh));
    slices.push(cv);
  }
  return slices;
}

