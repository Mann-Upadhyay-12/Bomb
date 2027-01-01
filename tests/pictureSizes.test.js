// Pictures that aren't the game's own 440 × 440 PNG (2027-01-01): a phone's JPEG, an enlarged or smaller
// copy, a screenshot with some of Discord around the card. Each of these used to be read wrong with nothing
// said, or not at all. The jpeg_* pictures are the fixtures of the same name saved as JPEG (quality 85) and back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { inspectData } from '../src/core/pictureCheck.js';
import { rescale, readBoard } from '../src/core/level/levelVision.js';
import { findCard, cutOut, panelAlone } from '../src/core/level/cardFrame.js';
import { readHangman } from '../src/modules/hangman/hangmanVision.js';
import { readPipes } from '../src/modules/pipes/pipesVision.js';
import { pnAnalyze } from '../src/modules/piano/pianoVision.js';
import { syReadPanels } from '../src/modules/symbols/symbolsVision.js';
import { readWiresPixels } from '../src/modules/wires/wiresVision.js';
import { readWireTable } from '../src/modules/wireplace/wireplaceVision.js';
import { readKnobManual } from '../src/modules/knob/knobManual.js';
import { readDefuser } from '../src/modules/astrology/astrologyVision.js';
import { astroRefs } from '../src/modules/astrology/astrologySolver.js';

const fx = (name) => { const p = readPng(new URL(`./fixtures/${name}.png`, import.meta.url).pathname); return { data: p.data, width: p.width, height: p.height }; };
/** The picture as in a screenshot: px of Discord's dark grey on each side. */
const withMargin = (img, px) => {
  const o = cutOut(img, { x: -px, y: -px, w: img.width + 2 * px, h: img.height + 2 * px });
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
    if (x >= px && y >= px && x < px + img.width && y < px + img.height) continue;
    const i = (y * o.width + x) * 4; o.data[i] = 49; o.data[i + 1] = 51; o.data[i + 2] = 56;
  }
  return o;
};
/** What a module's reader gets for this picture (pictureCheck.js framed). */
const seen = (img) => { const { frame } = inspectData(img); return frame ? cutOut(img, frame) : img; };

// Mines reads from a canvas: a stub that gives the picture's pixels
let shown;
const ctx = { clearRect() {}, drawImage() {}, getImageData: (x, y, w, h) => ({ data: shown.data, width: w, height: h }) };
const canvas = { width: 0, height: 0, getContext: () => ctx };
ctx.canvas = canvas;
globalThis.document = { getElementById: () => canvas, createElement: () => canvas, body: { appendChild() {} } };
const { parseMinesBoardFromImage } = await import('../src/modules/mines/minesVision.js');
const mines = (img) => { shown = img; return parseMinesBoardFromImage({ naturalWidth: img.width, naturalHeight: img.height }).map((r) => r.map((c) => (c.state === '#' ? '.' : c.state)).join('')).join('/'); };

test('a JPEG of the whole bomb: every module, and the timer', () => {
  const r = inspectData(fx('jpeg_level_board_timer'));
  assert.equal(r.kind, 'board');
  assert.deepEqual(r.titles.map((t) => t.name), ['Breaker', 'Mines', 'The Eye', 'Blackjack', 'Pipes', 'Astrology', 'Diagram']);
  assert.equal(r.timer.text, '6:00');
});

test('a small or enlarged picture of the whole bomb: the same modules, their places on the picture', () => {
  for (const name of ['bomb_overview_8', 'level_board_gamma']) {
    const big = fx(name), want = readBoard(big).titles;
    for (const f of [0.5, 0.55, 0.65, 0.8, 1.4]) {
      const t = inspectData(rescale(big, f)).titles;
      assert.deepEqual(t.map((x) => x.name), want.map((x) => x.name), `${name} at ${f}`);
      t.forEach((x, i) => assert.ok(Math.abs(x.box.x0 / f - want[i].box.x0) < 6 && Math.abs(x.box.y0 / f - want[i].box.y0) < 6, `${name}: place ${i} at ${f}`));
    }
  }
});

test('the card is found in a screenshot with a margin, and the game’s own picture is left as it is', () => {
  for (const name of ['mines_five', 'hangman_t3_9', 'piano_fsharp_treble', 'astrology_defuser_11', 'chess_white_1']) {
    const img = fx(name);
    assert.equal(inspectData(img).frame, null, `${name}: nothing to cut`);
    const r = findCard(withMargin(img, 40), inspectData(withMargin(img, 40)).frame && readBoard(withMargin(img, 40)).titles[0]);
    assert.ok(Math.abs(r.x - 40) < 1.5 && Math.abs(r.y - 40) < 1.5 && Math.abs(r.size - 440) < 1.5, `${name}: ${JSON.stringify(r)}`);
  }
  for (const name of ['knob_manual', 'astrology_map', 'batteries_table', 'wireplace_table', 'simon_manual_a']) assert.equal(panelAlone(fx(name)), null, `${name}: its own margin stays`);
});

test('Mines: the same board at any size, with a margin, and as a JPEG (its 3 is no 5)', () => {
  const five = fx('mines_five'), guide = fx('mines_guide');
  const want5 = '........../..21.3.5../..21122.../..200013../..200001../..2011112./..311.101./...111101.';
  const want = '001......./001......./0011223.../11000011../.1000001../.2111212../........../..........';
  for (const f of [0.75, 1.25, 1.5, 2]) { assert.equal(mines(seen(rescale(five, f))), want5, `five at ${f}`); assert.equal(mines(seen(rescale(guide, f))), want, `guide at ${f}`); }
  assert.equal(mines(seen(withMargin(five, 30))), want5);
  assert.equal(mines(seen(rescale(withMargin(five, 80), 1.3))), want5);
  assert.equal(mines(fx('jpeg_mines_guide')), want);
});

test('Hangman: a JPEG has the same number of blanks; a row that can’t be told apart is refused', () => {
  const r = readHangman(...Object.values(fx('jpeg_hangman_t3_9')));
  assert.equal(r.ok && r.slots.map((s) => (s.filled ? s.read : '_')).join(''), '__T______');
  const pad = seen(withMargin(fx('hangman_empty_8'), 30));
  assert.equal(readHangman(pad.data, pad.width, pad.height).length, 8);
  const img = fx('hangman_t3_9'); // one blank painted over
  for (let y = 300; y < 400; y++) for (let x = 200; x < 240; x++) { const i = (y * 440 + x) * 4; img.data[i] = 31; img.data[i + 1] = 34; img.data[i + 2] = 40; }
  assert.equal(readHangman(img.data, 440, 440).ok, false);
});

test('Pipes: a JPEG gives the same pipes', () => {
  const a = fx('pipes_defuser'), b = fx('jpeg_pipes_defuser');
  const masks = (i) => readPipes(i.data, i.width, i.height).cells.map((c) => c.mask);
  assert.equal(masks(a).length, 25);
  assert.deepEqual(masks(b), masks(a));
});

test('Piano: the treble clef stays treble in a small picture', () => {
  for (const [name, clef] of [['piano_fsharp_treble', 'treble'], ['piano_gsharp4_anatural4_aflatmajor', 'treble'], ['piano_bflat2_aflat3_gmajor', 'bass'], ['piano_gflat2_e2_cmajor', 'bass']]) {
    const full = fx(name), want = pnAnalyze(full.data, 440, 440);
    for (const f of [0.6, 0.75, 1.25, 1.5]) {
      const d = rescale(full, f), r = pnAnalyze(d.data, d.width, d.height);
      assert.equal(r.clef, clef, `${name} at ${f}`);
      assert.deepEqual(r.notes.map((n) => [n.pos + 0, n.acc]), want.notes.map((n) => [n.pos + 0, n.acc]), `${name} at ${f}`);
    }
  }
});

test('Symbols: ☆ isn’t counted as ¿ in a grid a little smaller than the game’s', () => {
  for (const name of ['symbols_helper1', 'symbols_helper2', 'symbols_helper3']) {
    const full = fx(name), want = syReadPanels(full).panels[0].cells;
    for (const f of [0.6, 0.85, 0.9, 0.95, 1.05, 1.5]) assert.deepEqual(syReadPanels(rescale(full, f)).panels[0].cells, want, `${name} at ${f}`);
  }
});

test('Wires: black wires in an enlarged picture', () => {
  for (const f of [1.25, 1.5, 2]) {
    const r = readWiresPixels(rescale(fx('wires6_boardcrop'), f));
    assert.deepEqual(r.wires, ['yellow', 'black', 'blue', 'red', 'black', 'white'], `at ${f}`);
    assert.equal(r.sure, true);
  }
});

test('manuals and the defuser’s stars with a margin of Discord around them', () => {
  const t = readWireTable(seen(withMargin(fx('wireplace_table'), 30)));
  assert.deepEqual(t.columns, ['black', 'blue', 'red', 'white', 'yellow']);
  assert.deepEqual(t.rows, readWireTable(fx('wireplace_table')).rows);
  const k = seen(withMargin(fx('knob_manual'), 30));
  assert.deepEqual(readKnobManual(k.data, k.width, k.height).dirs, readKnobManual(...Object.values(fx('knob_manual'))).dirs);
  const a = seen(withMargin(fx('astrology_defuser_11'), 60));
  assert.deepEqual(readDefuser(a.data, a.width, a.height, astroRefs()).buttons.map((b) => b.name), ['Apus', 'Serpens', 'Pegasus', 'Cetus']);
});
