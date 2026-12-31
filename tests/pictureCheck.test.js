// The picture check (src/core/pictureCheck.js) and pictures of the whole bomb (src/core/level/boardCards.js,
// boardDrop.js), 2026-12-13.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { readPng } from './pngDecode.js';
import { inspectData, otherModules, ownStrip } from '../src/core/pictureCheck.js';
import { boardCards } from '../src/core/level/boardCards.js';
import { levelFromBoard, levelCovers } from '../src/core/level/boardDrop.js';
import { readKnobLeds } from '../src/modules/knob/knobVision.js';
import { pnAnalyze } from '../src/modules/piano/pianoVision.js';
import { findLetterBoxes } from '../src/modules/password/passwordVision.js';
import { readCircuit } from '../src/modules/circuit/circuitVision.js';

const fx = (name) => readPng(new URL(`./fixtures/${name}`, import.meta.url));
const look = (name) => inspectData(fx(name));

test('a module picture is that module\'s; another module\'s is refused', () => {
  const piano = look('piano_fsharp_treble.png');
  assert.equal(piano.kind, 'module');
  assert.equal(otherModules(piano, 'piano'), null);
  assert.deepEqual(otherModules(piano, 'cube'), ['Piano']);
  const maze = look('maze_helper_walls.png');
  assert.deepEqual(otherModules(maze, 'piano'), ['Maze']);
  assert.equal(otherModules(maze, 'maze'), null);
  // Level 6.4's batch Chess window is Chess
  assert.equal(otherModules(look('chess_white_1.png'), 'chess63'), null);
});

test('pictures without a title (manuals, tables) are read as before', () => {
  for (const f of ['symbols_helper1.png', 'pipes_helper.png', 'laundry_manual.png', 'astrology_map.png', 'batteries_bomb.png', 'simon_manual_a.png']) {
    assert.equal(look(f).kind, 'none', f);
  }
});

test('no test picture of a module is mistaken for another module', () => {
  const dir = new URL('./fixtures/', import.meta.url);
  const prefix = { astrology: 'astrology', balance: 'balance', blackjack: 'blackjack', bluescreen: 'bluescreen', chess: 'chess', echo: 'echo', hangman: 'hangman', knob: 'knob', laundry: 'laundry', logic: 'logic', maze: 'maze', memory: 'memory', mines: 'mines', piano: 'piano', pipes: 'pipes', search: 'search', symbols: 'symbols', wireplace: 'wireplace', wires5: 'wires', wires6: 'wires' };
  let n = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.png'))) {
    const id = prefix[f.split('_')[0]];
    if (!id) continue;
    const info = look(f);
    assert.equal(otherModules(info, id), null, `${f} refused in ${id}`);
    n++;
  }
  assert.ok(n > 60, `checked ${n} pictures`);
});

test('a picture of the whole bomb during the game: a board, no timer', () => {
  const info = look('bomb_overview_9.png');
  assert.equal(info.kind, 'board');
  assert.equal(info.timer, null);
  assert.deepEqual(info.titles.map((t) => t.name), ['The Button', 'Pressure', 'Circuit', 'Knobs', 'Piano', 'Echo', 'Switches', 'Password', 'Password']);
});

test('the selection screen: a board with the timer under it', () => {
  const info = look('level_select_epsilon.png');
  assert.equal(info.kind, 'board');
  assert.equal(info.timer && info.timer.text, '3:00');
  const level = levelFromBoard(info.titles, { red: info.red, timer: info.timer.sec });
  assert.deepEqual(level.modules, ['Search', 'Piano', 'Wire Placement', 'Mines', 'Astrology', 'Circuit', 'Symbols']);
  assert.equal(level.timer, 180);
});

test('a board\'s cards come out at a module picture\'s size, and the modules read them', () => {
  const im = fx('bomb_overview_9.png');
  const info = inspectData(im);
  const cards = boardCards(im, info.titles);
  assert.deepEqual(cards.map((c) => `${c.name}#${c.index}`), ['The Button#0', 'Pressure#0', 'Circuit#0', 'Knobs#0', 'Piano#0', 'Echo#0', 'Switches#0', 'Password#0', 'Password#1']);
  const card = (name, i = 0) => cards.find((c) => c.name === name && c.index === i).image;
  for (const c of cards) assert.equal(c.image.width, 440);
  // each card is its module's picture: its own title is found on it
  const ids = { 'The Button': 'button', Circuit: 'circuit', Knobs: 'knob', Piano: 'piano', Echo: 'echo', Switches: 'switches', Password: 'password' };
  for (const c of cards) if (ids[c.name]) assert.equal(otherModules(inspectData(c.image), ids[c.name]), null, c.name);
  // Knobs: Y Y Y · Y Y / Y Y · · · Y
  assert.deepEqual(readKnobLeds(card('Knobs').data, 440, 440).state, [1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 1]);
  // Piano: B♭4 then D♭4 (treble)
  const p = pnAnalyze(card('Piano').data, 440, 440);
  assert.equal(p.clef, 'treble');
  assert.deepEqual(p.notes.map((n) => [n.pos, n.acc]), [[4, -1], [-1, -1]]);
  // Password: five letters on each
  assert.equal(findLetterBoxes(card('Password', 0)).boxes.length, 5);
  assert.equal(findLetterBoxes(card('Password', 1)).boxes.length, 5);
  // Circuit: four resistors, R3 white and R4 red
  const c = readCircuit(card('Circuit').data, 440, 440);
  assert.equal(c.ok, true);
  assert.equal(c.resistors.length, 4);
  assert.deepEqual(c.resistors.map((r) => r.color).filter((x) => x === 'white' || x === 'red').sort(), ['red', 'white']);
});

test('a level covers a board when it has every module (as many copies)', () => {
  const names = ['The Button', 'Password', 'Password'];
  assert.equal(levelCovers({ modules: ['Password', 'The Button', 'Password', 'Knobs'] }, names), true);
  assert.equal(levelCovers({ modules: ['Password', 'The Button'] }, names), false);
  assert.equal(levelCovers(null, names), false);
});

test('a strip of one module\'s pictures (a Maze manual of 3 mazes) stays that module\'s, not a whole bomb', () => {
  const m = fx('maze_strip2.png');
  // three mazes stacked: the 2-maze strip and its first maze again
  const H = m.height + m.width, data = new Uint8ClampedArray(m.width * H * 4);
  data.set(m.data, 0);
  data.set(m.data.subarray(0, m.width * m.width * 4), m.data.length);
  const info = inspectData({ data, width: m.width, height: H });
  assert.equal(info.kind, 'board');
  assert.equal(ownStrip(info, 'maze'), true);
  assert.equal(ownStrip(info, 'piano'), false);
  assert.equal(ownStrip(look('bomb_overview_9.png'), 'password'), false);
});

// Report 2026-12-14: a 2×3 board pasted in air made the level, but Balance, Wires, Astrology and Wire
// Placement weren't given their cards. Each card's crop, read by its module's reader:
test('the 6-card board: its Wires, Wire Placement and Astrology cards read right from the crop', async () => {
  const { boardCards } = await import('../src/core/level/boardCards.js');
  const { BOARD_READS } = await import('../src/core/level/boardDrop.js');
  const { readWiresPixels } = await import('../src/modules/wires/wiresVision.js');
  const { readWireBoard } = await import('../src/modules/wireplace/wireplaceVision.js');
  const { readDefuser } = await import('../src/modules/astrology/astrologyVision.js');
  const { astroRefs } = await import('../src/modules/astrology/astrologySolver.js');
  const info = look('bomb_overview_6.png');
  assert.equal(info.kind, 'board');
  assert.equal(info.timer, null);
  assert.deepEqual(info.titles.map((t) => t.name), ['Pressure', 'Balance', 'Wires', 'The Button', 'Astrology', 'Wire Placement']);
  for (const id of ['balance', 'wires', 'astrology', 'wireplace', 'button']) assert.ok(BOARD_READS.has(id), id);
  const card = Object.fromEntries(boardCards(info.data, info.titles).map((c) => [c.name, c.image]));
  assert.deepEqual(readWiresPixels(card.Wires).wires, ['black', 'black', 'blue', 'red', 'black']);
  const wp = readWireBoard(card['Wire Placement']);
  assert.deepEqual(wp.wires.map((w) => `${w.color} ${w.a}-${w.b}`), [
    'blue A1-B1', 'red C1-D1', 'white A2-B2', 'red C2-D2', 'black A3-B3', 'red C3-C4', 'yellow D3-D4', 'black A4-B4',
  ]);
  const a = card.Astrology, sky = readDefuser(a.data, a.width, a.height, astroRefs());
  assert.equal(sky.stars, 13);
  assert.deepEqual(sky.buttons.map((b) => b && b.name), ['Sagittarius', 'Virgo', 'Orion', 'Hercules']);
});

// Report 2026-12-14 (3 more boards): Complex Wires, Memory, Diagram … got nothing. Read from their crops:
test('more boards: Complex Wires, Maze (goal only), Wires read from their cards; Mines and WoF get none', async () => {
  const { boardCards } = await import('../src/core/level/boardCards.js');
  const { BOARD_READS, BOARD_WHOLE } = await import('../src/core/level/boardDrop.js');
  const { cwReadWires } = await import('../src/modules/complexwires/complexwiresVision.js');
  const { mazeDotsFromData, isDotsData } = await import('../src/modules/maze/mazeVision.js');
  const { readWiresPixels } = await import('../src/modules/wires/wiresVision.js');
  const cards = (f) => { const info = look(f); return Object.fromEntries(boardCards(info.data, info.titles).map((c) => [c.name, c.image])); };
  const a = cards('bomb_overview_9b.png');
  assert.deepEqual(cwReadWires(a['Complex Wires']).map((w) => `${w.color}${w.led ? ' led' : ''}${w.star ? ' star' : ''}`),
    ['blue led', 'white star', 'red', 'red star', 'striped star', 'red led']);
  for (const id of ['complexwires', 'hangman', 'memory', 'maze', 'diagram', 'blackjack', 'bluescreen']) assert.ok(BOARD_READS.has(id), id);
  assert.ok(BOARD_WHOLE.has('bluescreen'));
  // the bomb view shows Mines' opened squares without numbers, and Who's on First blank
  assert.ok(!BOARD_READS.has('mines') && !BOARD_READS.has('wof'));
  const m = cards('bomb_overview_6b.png').Maze;
  assert.ok(isDotsData(m.data, m.width, m.height));
  const d = mazeDotsFromData(m.data, m.width, m.height);
  assert.equal(d.startPos, null); // no red dot on the bomb view
  assert.deepEqual(d.goalPos, { r: 3, c: 5 });
  assert.deepEqual(readWiresPixels(cards('bomb_overview_8.png').Wires).wires, ['black', 'yellow', 'blue', 'black']);
});

// Report 2026-12-28: a board pasted in air left Symbols' keypad empty (its card wasn't handed out).
test('a board\'s Symbols card: the 2×2 keypad reads right from the crop, and is not taken for a helper grid', async () => {
  const { BOARD_READS } = await import('../src/core/level/boardDrop.js');
  const { syReadModule, syReadPanels } = await import('../src/modules/symbols/symbolsVision.js');
  const info = look('bomb_overview_9c.png');
  assert.equal(info.kind, 'board');
  assert.equal(info.timer, null);
  assert.deepEqual(info.titles.map((t) => t.name), ['Knobs', 'Wire Sequences', 'Wire Sequences', 'Bluescreen', 'Symbols', 'Piano', 'Wire Placement', 'Battleship', 'Limbo']);
  assert.ok(BOARD_READS.has('symbols'));
  const card = boardCards(info.data, info.titles).find((c) => c.name === 'Symbols').image;
  assert.equal(otherModules(inspectData(card), 'symbols'), null);
  assert.ok(syReadPanels(card).panels.every((p) => p.cells.filter(Boolean).length < 20));
  assert.deepEqual(syReadModule(card), { buttons: ['OT', 'DOUBLE_CROSS', 'STAR_HOLLOW', 'YAT'], tiles: 4 });
});

// Report 2026-12-31: a board pasted in air gave Search nothing (it wasn't on the list). Its J's were cut
// off too: the cards came out 2-8 % the wrong size, because the size went by the title's 15 px letters.
test('a board\'s Search card: all 25 letters read by shape, J, B and Q included', async () => {
  const { BOARD_READS } = await import('../src/core/level/boardDrop.js');
  const { cellFeature, matchGlyph, SEARCH_GLYPHS } = await import('../src/modules/search/searchGlyphs.js');
  assert.ok(BOARD_READS.has('search'));
  const grids = {
    'bomb_overview_9d.png': 'YJJUA FXDHL MYKWO VSYWS VXKJE',
    'bomb_overview_strikes0.png': 'GGDJU TRIMF JSXCO TNWEJ IVJWZ',
    'level_board_full.png': 'DHGQQ PKQVF ACOVN GIYKR DOUJD',
    'level_board_mines.png': 'HZKWB OALYA MJTZU NJBEL RIEHP',
  };
  for (const [f, want] of Object.entries(grids)) {
    const info = look(f);
    const card = boardCards(info.data, info.titles).find((c) => c.name === 'Search').image;
    const got = [0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => matchGlyph(cellFeature(card.data, 440, 440, r, c), SEARCH_GLYPHS).letter).join('')).join(' ');
    assert.equal(got, want, f);
  }
});

test('a board\'s Password cards: the rows read by shape, without the OCR engine', async () => {
  const { letterShapes } = await import('../src/modules/password/passwordVision.js');
  const rows = (f) => {
    const info = look(f);
    return boardCards(info.data, info.titles).filter((c) => c.name === 'Password').map(({ image }) => {
      const s = letterShapes(image, findLetterBoxes(image).boxes);
      assert.ok(s.every((x) => x.m.sure), `${f}: every letter sure`);
      return s.map((x) => x.m.letter).join('');
    });
  };
  assert.deepEqual(rows('bomb_overview_9d.png'), ['CGUSL']);
  assert.deepEqual(rows('bomb_overview_9.png'), ['CRIPT', 'BTTRR']);
  assert.deepEqual(rows('level_board_full.png'), ['WTISY']);
});

test('a card\'s size goes by the distance between the cards, not only by the title\'s letters', async () => {
  const { boardScale, boardTitleHeight } = await import('../src/core/level/boardCards.js');
  for (const f of ['bomb_overview_6.png', 'bomb_overview_9d.png', 'level_board_mines.png', 'level_board_full.png']) {
    assert.ok(Math.abs(boardScale(look(f).titles) - 1.57) < 0.01, f);
  }
  // the titles' height alone says 1.5 on one of them and 1.6 on the others
  assert.equal(24 / boardTitleHeight(look('level_board_mines.png').titles), 1.5);
});
