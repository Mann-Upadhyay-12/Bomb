// Level generator: module titles on a bomb-board screenshot, in board order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { readBoard, prepareRefs } from '../src/core/level/levelVision.js';
import { TITLE_REFS } from '../src/core/level/levelTitleRefs.js';

const board = readPng(new URL('./fixtures/level_board_queens.png', import.meta.url));

test('level: 3×3 board with Queens and Laundry (8 modules + an empty slot)', () => {
  const r = readBoard({ data: board.data, width: board.width, height: board.height });
  assert.deepEqual(r.titles.map(t => t.name), ['Circuit', 'Logic', 'Laundry', 'Wire Sequences', 'Pressure', 'Queens', 'Symbols', 'Circuit']);
  assert.ok(r.titles.every(t => !t.unsure), 'all sure');
});

test('level: a title with no reference stays in the list as "?" instead of vanishing', () => {
  // the board as it was read before Queens and Laundry had references
  const refs = prepareRefs(TITLE_REFS.filter(r => r.name !== 'Queens' && r.name !== 'Laundry'));
  const r = readBoard({ data: board.data, width: board.width, height: board.height }, { refs });
  assert.deepEqual(r.titles.map(t => t.name), ['Circuit', 'Logic', null, 'Wire Sequences', 'Pressure', null, 'Symbols', 'Circuit']);
  assert.ok(r.titles.filter(t => !t.name).every(t => t.unsure && t.unknown));
});

test('level: the Blackjack title (from the module picture, scaled to board size) is recognised', async () => {
  const { readPng: rp } = await import('./pngDecode.js');
  // module picture title cap height 26 px → board size 15 px, J's tail included like Queens' Q
  const img = rp(new URL('./fixtures/blackjack_defuser_6.png', import.meta.url));
  // nearest-neighbour shrink to 15/26 (the app rescales a real board itself)
  const f = 15 / 26, W = Math.round(img.width * f), H = Math.round(img.height * f);
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.min(img.width - 1, Math.floor((x + 0.5) / f)), sy = Math.min(img.height - 1, Math.floor((y + 0.5) / f));
    for (let k = 0; k < 4; k++) data[(y * W + x) * 4 + k] = img.data[(sy * img.width + sx) * 4 + k];
  }
  const r = readBoard({ data, width: W, height: H }, { pass: 1 });
  assert.deepEqual(r.titles.map(t => t.name), ['Blackjack']);
});

test('level: 2×3 "Gamma" board (Laundry, Queens, Hangman, Simon Says; two empty slots)', () => {
  const img = readPng(new URL('./fixtures/level_board_gamma.png', import.meta.url));
  const names = ['Laundry', 'Queens', 'Hangman', 'Simon Says'];
  // read as pasted (pass 1 skips the canvas rescale, which needs a browser)
  const r = readBoard({ data: img.data, width: img.width, height: img.height }, { pass: 1 });
  assert.deepEqual(r.titles.map(t => t.name), names);
  assert.ok(r.titles.every(t => !t.unsure), 'all sure');
  // the Queens puzzle's peach cells are title-coloured: they must not turn into a module
  assert.equal(r.titles.length, 4);
});

test('level: MINES is its own module, not WIRES (board with both)', () => {
  const img = readPng(new URL('./fixtures/level_board_mines.png', import.meta.url));
  const r = readBoard({ data: img.data, width: img.width, height: img.height });
  assert.deepEqual(r.titles.map(t => t.name),
    ['Search', 'Symbols', 'Morse Code', 'Wire Sequences', 'Switches', 'Switches', 'Mines', 'Wires', 'The Button']);
  assert.ok(r.titles.every(t => !t.unsure), 'all sure');
});

test('level: the full 36-module board (23 Nov) — every title, in board order', () => {
  const img = readPng(new URL('./fixtures/level_board_full.png', import.meta.url));
  const r = readBoard({ data: img.data, width: img.width, height: img.height });
  assert.deepEqual(r.titles.map(t => t.name), [
    'Astrology', 'Blackjack', 'Breaker', 'Complex Wires', 'Logic', 'Hangman',
    'Echo', 'Laundry', 'Limbo', 'Battleship', 'Memory', 'Chess',
    'The Eye', 'Search', 'Wire Placement', 'The Button', 'Symbols', 'Mines',
    'Balance', 'Diagram', 'Queens', 'Simon Says', 'Wires', 'Bluescreen',
    "Who's On First", 'Pipes', 'Wire Sequences', 'Switches', 'Knobs', 'Morse Code',
    'Piano', 'Circuit', "Rubik's Cube", 'Pressure', 'Password', 'Maze'
  ]);
  assert.deepEqual(r.titles.filter(t => t.unsure).map(t => t.name), []);
  // Breaker and Bluescreen have green lights from the start; the 34 other modules have red lights
  assert.deepEqual(r.titles.filter(t => t.led === 'green').map(t => t.name), ['Breaker', 'Bluescreen']);
  assert.equal(r.titles.filter(t => t.led === 'red').length, 34);
});

test('level: dimmed (power-cycled) card title and dimmed green LED are still recovered', () => {
  const src = readPng(new URL('./fixtures/level_board_mines.png', import.meta.url));
  const data = new Uint8ClampedArray(src.data);
  // Darken slot 0 (Search, x=0..305, y=0..305) to ~24% and give its top-right LED a dimmed green glow
  for (let y = 0; y < 305; y++) {
    for (let x = 0; x < 305; x++) {
      const i = (y * src.width + x) * 4;
      data[i] = Math.round(data[i] * 0.22 + 12);
      data[i + 1] = Math.round(data[i + 1] * 0.22 + 13);
      data[i + 2] = Math.round(data[i + 2] * 0.22 + 16);
    }
  }
  for (let y = 38; y <= 54; y++) {
    for (let x = 282; x <= 296; x++) {
      const i = (y * src.width + x) * 4;
      data[i] = 22; data[i + 1] = 55; data[i + 2] = 36;
    }
  }
  const r = readBoard({ data, width: src.width, height: src.height }, { pass: 1 });
  assert.equal(r.titles.length, 9);
  assert.equal(r.titles[0].name, 'Search');
  assert.equal(r.titles[0].led, 'green');
  assert.equal(r.titles[0].dimmed, true);
});

test('level: a red board means batteries; grey boards do not', async () => {
  const { boardIsRed } = await import('../src/core/level/levelVision.js');
  const red = readPng(new URL('./fixtures/level_board_full.png', import.meta.url));
  assert.equal(boardIsRed(red).red, true);
  assert.equal(boardIsRed(red).frameSides, 4);
  // cropped inside the frame: the dark red gaps between the cards still tell
  const x0 = 360, y0 = 360, x1 = 1260, y1 = 1080, w = x1 - x0, h = y1 - y0;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) data.set(red.data.subarray(((y0 + y) * red.width + x0) * 4, ((y0 + y) * red.width + x1) * 4), y * w * 4);
  assert.equal(boardIsRed({ data, width: w, height: h }).red, true);
  for (const f of ['level_board_gamma.png', 'level_board_mines.png', 'level_board_queens.png']) {
    assert.equal(boardIsRed(readPng(new URL(`./fixtures/${f}`, import.meta.url))).red, false, f);
  }
});

test('level: the board\'s timer is read (06:00 under Epsilon, 02:00 under Gamma, 08:00 serif under Retrograde)', async () => {
  const { readTimer } = await import('../src/core/level/timerVision.js');
  const { boardIsRed } = await import('../src/core/level/levelVision.js');
  const eps = readPng(new URL('./fixtures/level_board_timer.png', import.meta.url));
  const t = readTimer(eps);
  assert.equal(t && t.sec, 360);
  assert.equal(t.text, '6:00');
  assert.equal(t.unsure, false);
  const gamma = readTimer(readPng(new URL('./fixtures/level_board_gamma.png', import.meta.url)));
  assert.equal(gamma && gamma.sec, 120);
  assert.equal(gamma.unsure, false);
  // the board above it still reads, in order (the red LEDs aren't a timer)
  const r = readBoard({ data: eps.data, width: eps.width, height: eps.height }, { pass: 1 });
  assert.deepEqual(r.titles.map(x => x.name), ['Breaker', 'Mines', 'The Eye', 'Blackjack', 'Pipes', 'Astrology', 'Diagram']);

  // Newer boards render the timer in DejaVu Serif Bold (same font as the title/Mora line)
  const retro = readPng(new URL('./fixtures/level_board_timer_serif.png', import.meta.url));
  const tr = readTimer(retro);
  assert.equal(tr && tr.sec, 480);
  assert.equal(tr.text, '8:00');
  assert.equal(tr.unsure, false);
  assert.equal(boardIsRed(retro).red, true);
  const rr = readBoard({ data: retro.data, width: retro.width, height: retro.height }, { pass: 1 });
  assert.deepEqual(rr.titles.map(x => x.name), ['Search', 'Piano', 'Echo', 'The Eye', 'Battleship', 'Bluescreen', 'Hangman']);
});

test('level: boards cropped above the timer (and a red board) have none', async () => {
  const { readTimer } = await import('../src/core/level/timerVision.js');
  for (const f of ['level_board_full', 'level_board_mines', 'level_board_queens']) {
    assert.equal(readTimer(readPng(new URL(`./fixtures/${f}.png`, import.meta.url))), null, f);
  }
});

test('level: START LEVEL\'s clock waits 3 s at the board\'s time, then counts down', async () => {
  const { bombSecondsLeft, bombStartsIn } = await import('../src/core/bombClock.js');
  const clock = { at: 10000, sec: 360 }; // pressed at 7000 with a 3 s delay
  assert.equal(bombStartsIn(clock, 7000), 3);
  assert.equal(bombSecondsLeft(clock, 7000), 360); // holds 6:00, not 6:03
  assert.equal(bombStartsIn(clock, 9999), 1);
  assert.equal(bombStartsIn(clock, 10000), 0);
  assert.equal(bombSecondsLeft(clock, 11000), 359);
});

test('timer boxes: digits alone work (a phone\'s number keypad has no ":")', async () => {
  const { parseClock, typeClock } = await import('../src/core/bombClock.js');
  assert.deepEqual(['642', '0642', '6:42', '6.42', '1200', '42', '6', '670', '6:4', ''].map(parseClock),
    [402, 402, 402, 402, 720, 42, null, null, null, null]);
  // key by key, each key added to what the box shows
  const type = (keys) => [...keys].reduce((shown, k) => typeClock(shown + k), '');
  assert.equal(type('642'), '6:42');
  assert.equal(type('1200'), '12:00');
  assert.equal(type('12005'), '12:00');
  assert.equal(type('6:42'), '6:42'); // ":" typed by hand
  assert.equal(typeClock('6:4'), '6:4'); // backspace, then the right digit
  assert.equal(typeClock('6:4' + '5'), '6:45');
  assert.equal(typeClock(''), '');
});
