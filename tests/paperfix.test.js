// The game's "Paperfix" patch (2026-12-31): src/core/gameRules.js and what follows from it.
// The 6×6 mazes and the 4×4 pipes are drawn here (no real pictures of them yet), in the colours and
// proportions of the real 8×8 and 5×5 ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import * as rules from '../src/core/gameRules.js';
import { mzReadManual, mazeDotsFromData, isDotsData } from '../src/modules/maze/mazeVision.js';
import { solveMazeBFS } from '../src/modules/maze/mazeSolver.js';
import { readPipes } from '../src/modules/pipes/pipesVision.js';
import { solvePipes } from '../src/modules/pipes/pipesSolver.js';
import { solveWordSearch } from '../src/modules/search/searchSolver.js';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { shownModules, startingModule, SETTINGS } = await import('../src/core/settings.js');
const { MODULE_REGISTRY } = await import('../src/core/moduleRegistry.js');
const { KNOWN_MODULE_NAMES, SECTIONS_RAW } = await import('../src/core/sectionsData.js');
const { addStrike, undoStrike, nextStrike, strikesOf, bombSecondsLeft, bombStartedAt } = await import('../src/core/bombClock.js');

function canvas(W, H, bg) {
  const data = new Uint8ClampedArray(W * H * 4);
  const rect = (x0, y0, x1, y1, [r, g, b]) => {
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y1)); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x1)); x++) {
      const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  };
  rect(0, 0, W, H, bg);
  return { data, W, H, rect };
}
function rng(seed) { let s = seed; return () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }

// a perfect maze of n×n squares (depth-first), as { r, d } walls
function makeMaze(n, seed) {
  const rand = rng(seed), seen = new Set(['0_0']), st = [[0, 0]];
  const g = Array.from({ length: n }, () => Array.from({ length: n }, () => ({ r: true, d: true })));
  while (st.length) {
    const [r, c] = st[st.length - 1];
    const nb = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => [r + a, c + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen.has(`${a}_${b}`));
    if (!nb.length) { st.pop(); continue; }
    const [a, b] = nb[Math.floor(rand() * nb.length)];
    if (a > r) g[r][c].d = false; else if (a < r) g[a][b].d = false; else if (b > c) g[r][c].r = false; else g[a][b].r = false;
    seen.add(`${a}_${b}`); st.push([a, b]);
  }
  return g;
}
// the manual's card: light board, black walls 5 px thick (at 440 px), `board` px wide
function drawManual(maze, W, board) {
  const n = maze.length, k = W / 440, B = board * k, x0 = (W - B) / 2, y0 = 242 * k - B / 2, cw = B / n, t = 2.5 * k;
  const c = canvas(W, W, [31, 34, 40]);
  c.rect(x0, y0, x0 + B, y0 + B, [10, 11, 14]);
  c.rect(x0 + 3 * k, y0 + 3 * k, x0 + B - 3 * k, y0 + B - 3 * k, [212, 216, 224]);
  maze.forEach((row, r) => row.forEach((w, i) => {
    const X = x0 + (i + 1) * cw, Y = y0 + (r + 1) * cw;
    if (w.r && i < n - 1) c.rect(X - t, Y - cw - t, X + t, Y + t, [10, 11, 14]);
    if (w.d && r < n - 1) c.rect(X - cw - t, Y - t, X + t, Y + t, [10, 11, 14]);
  }));
  return c;
}
// the defuser's card: dark squares, thin lighter lines, two dots
function drawDots(n, W, board, start, goal) {
  const k = W / 440, B = Math.round(board * k), x0 = Math.round((W - B) / 2), y0 = Math.round(242 * k - B / 2), cw = B / n;
  const c = canvas(W, W, [31, 34, 40]);
  c.rect(x0, y0, x0 + B, y0 + B, [42, 47, 56]);
  for (let i = 0; i <= n; i++) {
    const p = Math.min(B - 1, i * cw);
    c.rect(x0 + p, y0, x0 + p + 1, y0 + B, [66, 71, 82]);
    c.rect(x0, y0 + p, x0 + B, y0 + p + 1, [66, 71, 82]);
  }
  const dot = ({ r, c: q }, col) => { const X = x0 + (q + 0.5) * cw, Y = y0 + (r + 0.5) * cw; c.rect(X - 5 * k, Y - 5 * k, X + 5 * k, Y + 5 * k, col); };
  dot(start, [235, 64, 64]); dot(goal, [250, 204, 21]);
  return c;
}

test('maze: 6×6 manuals are read as 6×6 and 8×8 ones still as 8×8, at several sizes', () => {
  assert.equal(rules.MAZE_SIZE, 6);
  for (const n of [6, 8]) for (const W of [300, 373, 440, 600]) for (const board of [180, 240]) for (let seed = 1; seed <= 12; seed++) {
    const maze = makeMaze(n, seed * 7919), im = drawManual(maze, W, board);
    const [m] = mzReadManual(im.data, im.W, im.H);
    const what = `${n}×${n}, ${W} px, board ${board}, seed ${seed}`;
    assert.equal(m.fallback, false, what);
    assert.equal(m.grid.length, n, what);
    maze.forEach((row, r) => row.forEach((w, c) => {
      assert.equal(m.grid[r][c].r, w.r || c === n - 1, `${what}: right of ${r},${c}`);
      assert.equal(m.grid[r][c].d, w.d || r === n - 1, `${what}: under ${r},${c}`);
    }));
  }
});

test('maze: the defuser\'s 6×6 grid — size and dots, in every square', () => {
  for (const n of [6, 8]) for (const W of [300, 373, 440, 600]) for (const board of [180, 240]) for (let i = 0; i < n * n; i++) {
    const start = { r: Math.floor(i / n), c: i % n }, goal = { r: n - 1 - start.r, c: (start.c + 1) % n };
    const im = drawDots(n, W, board, start, goal), what = `${n}×${n}, ${W} px, board ${board}, square ${i}`;
    assert.equal(isDotsData(im.data, im.W, im.H), true, what);
    const d = mazeDotsFromData(im.data, im.W, im.H);
    assert.equal(d.size, n, what);
    assert.deepEqual([d.startPos, d.goalPos], [start, goal], what);
  }
});

test('maze: the real 8×8 pictures measure as 8×8', () => {
  const px = (f) => readPng(new URL(`./fixtures/${f}`, import.meta.url).pathname);
  const dots = px('maze_defuser_dots.png');
  assert.equal(mazeDotsFromData(dots.data, dots.width, dots.height).size, 8);
  const walls = px('maze_helper_walls.png');
  assert.equal(mzReadManual(walls.data, walls.width, walls.height)[0].grid.length, 8);
});

test('maze: a 6×6 maze solves within its 6 squares', () => {
  const im = drawManual(makeMaze(6, 5), 440, 240);
  const { grid } = mzReadManual(im.data, im.W, im.H)[0];
  const path = solveMazeBFS(grid, { r: 0, c: 0 }, { r: 5, c: 5 });
  assert.ok(path.length >= 10 && path.every((p) => p.r < 6 && p.c < 6));
});

test('pipes: a 4×4 board (cut from the real 5×5 picture) is read as 4×4, colours and shapes', () => {
  const { data, width: W, height: H } = readPng(new URL('./fixtures/pipes_helper.png', import.meta.url));
  const full = readPipes(data, W, H);
  // paint the last row and column over with the gap colour
  const cut = Uint8ClampedArray.from(data), last = full.cells[24].box;
  const first = full.cells[0].box, end = { x: last.x1, y: last.y1 };
  for (let y = first.y0; y < end.y; y++) for (let x = first.x0; x < end.x; x++) {
    if (x < last.x0 && y < last.y0) continue;
    const i = (y * W + x) * 4; cut[i] = 31; cut[i + 1] = 34; cut[i + 2] = 40;
  }
  const r = readPipes(cut, W, H);
  assert.equal(`${r.cols}x${r.rows}`, '4x4');
  const kept = full.cells.filter((_, i) => i % 5 < 4 && i < 20);
  assert.deepEqual(r.cells.map((c) => [c.mask, c.color]), kept.map((c) => [c.mask, c.color]));
});

test('pipes: a 4×4 network that was scrambled by colour is solved', () => {
  const N = 1, E = 2, S = 4, W = 8;
  // a comb: the top row joined, four columns hanging from it
  const done = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    done.push(y ? N | (y < 3 ? S : 0) : S | (x ? W : 0) | (x < 3 ? E : 0));
  }
  const names = ['red', 'green', 'blue', 'yellow', 'purple'];
  const turn = (m, n) => { for (let i = 0; i < n; i++) m = ((m << 1) | (m >> 3)) & 15; return m; };
  const cells = done.map((m, i) => ({ mask: turn(m, (i % 5) % 4), color: names[i % 5] }));
  const { solutions } = solvePipes(cells, 4, 4);
  assert.ok(solutions.some((s) => s.masks.join() === done.join()));
});

test('mines: 10 of them', () => assert.equal(rules.MINES_TOTAL, 10));

test('search: rows and columns both ways, no diagonals', () => {
  const g = ['ABCDE', 'FGHIJ', 'KLMNO', 'PQRST', 'UVWXY'].map((r) => r.split(''));
  assert.deepEqual(solveWordSearch(g, 'ABC CBA AFK KFA AGM MGA EIM MIE').uniqueWords.sort(), ['ABC', 'AFK', 'CBA', 'KFA']);
});

test('laundry: in no regular level and not in the picker, but a custom level can have it', () => {
  store.clear();
  assert.ok(!shownModules('').some((m) => m.id === 'laundry'));
  assert.ok(!SECTIONS_RAW.some((s) => s.missions.some((m) => m.modules.includes('Laundry'))));
  store.set(SETTINGS.lastModule.key, 'laundry');
  assert.equal(startingModule(), 'mines', 'closed on Laundry in a custom level: opens on the first module');
  assert.equal(KNOWN_MODULE_NAMES.Laundry.isImplemented, true); // Generate Level offers every one of these
  assert.ok(MODULE_REGISTRY.some((m) => m.id === 'laundry')); // the level's tab comes from here
});

test('strikes: the 1st takes 1:00 off the timer, the 2nd 2:00, and no more', () => {
  const c0 = { at: 1000, sec: 480 }, now = 31000; // 30 s in: 7:30
  assert.equal(nextStrike(c0), 60);
  const c1 = addStrike(c0);
  assert.equal(bombSecondsLeft(c1, now), 450 - 60);
  assert.equal(nextStrike(c1), 120);
  const c2 = addStrike(c1);
  assert.equal(bombSecondsLeft(c2, now), 450 - 180);
  assert.equal(strikesOf(c2), 2);
  assert.equal(nextStrike(c2), null);
  assert.equal(addStrike(c2), c2);
  assert.deepEqual(undoStrike(undoStrike(c2)), { ...c0, strikes: 0 });
  // the needy reminder's 30-second marks stay where they were
  assert.equal((bombStartedAt(c0) - bombStartedAt(c2)) % 30000, 0);
  assert.equal(bombSecondsLeft({ at: 0, sec: 100 - 120 }, 0), 0); // never below 0:00
});
