// Hand-made screenshots of a module (any size, any crop), not the game's own 440 × 440 picture.
// Report 2027-01-01: "Wires screenshot can't read it", Queens read next to its board.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { cropScaled, boardCards } from '../src/core/level/boardCards.js';
import { inspectData } from '../src/core/pictureCheck.js';
import { BOARD_READS } from '../src/core/level/boardDrop.js';
import { readWiresPixels } from '../src/modules/wires/wiresVision.js';
import { readQueensPixels } from '../src/modules/queens/queensVision.js';
import { solveQueensPuzzle, queenSquare } from '../src/modules/queens/queensSolver.js';

const fx = (name) => readPng(new URL(`./fixtures/${name}`, import.meta.url));
// square views of a picture: { x, y, size } in its pixels, and how big the view comes out
const VIEWS = (w) => [[0, 0, 1], [-0.06, -0.06, 1.12], [0.03, 0.02, 0.95], [-0.1, 0, 1.1], [0, -0.08, 1.08]]
  .flatMap(([x, y, s]) => [320, 440, 900].map((out) => [{ x: x * w, y: y * w, size: s * w }, out]));
const LETTER = 'OGPYBKTS'; // orange green purple yellow blue pink teal silver
const rows = (r) => r.grid.map((row) => row.map((v) => LETTER[v - 1] || '?').join(''));
const queens = (r) => solveQueensPuzzle(r.grid).map((s) => s.map((c, i) => queenSquare(i, c)).join(' '));

test('wires: a screenshot reads the same however it is cropped and zoomed', () => {
  const m = fx('wires5_screenshot.png');
  const want = ['black', 'blue', 'blue', 'white', 'blue'];
  assert.deepEqual(readWiresPixels(m).wires, want);
  for (const [view, out] of VIEWS(m.width)) {
    const r = readWiresPixels(cropScaled(m, view, out));
    assert.deepEqual(r.wires, want, JSON.stringify([view, out, r.reason]));
    assert.equal(r.sure, true);
  }
});

test('queens: the board is found in a screenshot, however it is cropped and zoomed', () => {
  const m = fx('queens_screenshot.png');
  const want = ['PPOOOGGG', 'BOOOOGGG', 'BOOOGGGG', 'OOOOGGGG', 'OOOOKKGY', 'OOOOKTYY', 'OSOOKTYY', 'OSSOKTTT'];
  assert.deepEqual(rows(readQueensPixels(m)), want);
  assert.deepEqual(queens(readQueensPixels(m)), ['B1 D2 A3 G4 E5 H6 F7 C8']);
  for (const [view, out] of VIEWS(m.width)) assert.deepEqual(rows(readQueensPixels(cropScaled(m, view, out))), want, JSON.stringify([view, out]));
  // the board alone, cut at its edge
  assert.deepEqual(rows(readQueensPixels(cropScaled(m, { x: 103, y: 115, size: 336 }, 336))), want);
});

test('queens: its card on a whole-bomb picture', () => {
  assert.ok(BOARD_READS.has('queens'));
  const card = (f) => { const m = fx(f); return readQueensPixels(boardCards(m, inspectData(m).titles).find((c) => c.name === 'Queens').image); };
  const a = card('level_board_queens.png');
  assert.deepEqual(rows(a), ['OOBBPPBB', 'OOBBBBBY', 'OBBBBYYY', 'KBBGGGYY', 'KBBYYYYY', 'TTTTTYYY', 'TTTTTYYS', 'TTTTTTTS']);
  assert.deepEqual(queens(a), ['E1 B2 D3 F4 A5 G6 C7 H8']);
  assert.deepEqual(rows(card('level_board_gamma.png')), ['OOYYYPPP', 'OOYYYPPB', 'OOYYYBBB', 'OYYYGGKK', 'YYYYYGYK', 'YYYYYYYY', 'TTSYYYYY', 'SSSYYYYY']);
  assert.equal(queens(card('level_board_full.png')).length, 1);
});

test('queens: a picture without the board is refused, not solved', () => {
  for (const f of ['chess_white_1.png', 'wires5_screenshot.png', 'button_yellow_abort.png']) assert.equal(readQueensPixels(fx(f)), null, f);
});
