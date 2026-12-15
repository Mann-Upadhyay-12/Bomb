import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { BLUESCREEN_IGNORED_MODULES, parseCrashMessage, solveBluescreen, countableModules, boardLightsFromTitles, moduleLabel, ordinal, SAMPLE_MESSAGE } from '../src/modules/bluescreen/bluescreenSolver.js';
import { locateErrorNumber } from '../src/modules/bluescreen/bluescreenVision.js';

test('bluescreen: the crash message gives the error number and both counts', () => {
  assert.deepEqual(parseCrashMessage(SAMPLE_MESSAGE), { error: '8136', disarmed: 1, armed: 7, serial: null });
  // other wordings of the same facts
  assert.deepEqual(parseCrashMessage('**Error number:** 4021 — Disarmed: 3, Armed: 2'), { error: '4021', disarmed: 3, armed: 2, serial: null });
  assert.deepEqual(parseCrashMessage('error 0507. 7 armed modules and 4 disarmed modules. Serial: ab3c7'), { error: '0507', disarmed: 4, armed: 7, serial: 'AB3C7' });
});

test('bluescreen: every true rule, top to bottom', () => {
  // 8+1+3+6 = 18; 4 armed (even) +8; vowel +4; last digit 7 odd −2; 5 disarmed > 4 armed +3 → 31
  const r = solveBluescreen({ error: '8136', armed: 4, disarmed: 5, serial: 'AB3C7' });
  assert.equal(r.total, 31);
  assert.equal(r.position, 1); // 31 counted over 5 disarmed: 6 rounds and 1 more
  // 7 armed (odd) → − last digit; no vowel; even last digit; fewer disarmed
  const s = solveBluescreen({ error: '8136', armed: 7, disarmed: 3, serial: 'XYZ8' });
  assert.equal(s.total, 18 - 6);
  assert.equal(s.position, 3); // 12 over 3 → the 3rd
  assert.deepEqual(s.steps.map(x => x.applies), [true, true, false, false, false]);
});

test('bluescreen: a total of 0 or below gets the disarmed count added until it is above 0', () => {
  // 0+0+0+1 = 1; 3 armed → −1 = 0; no vowel; 7 odd → −2 = −2; 4 > 3 → +0 = −2; +4 → 2
  const r = solveBluescreen({ error: '0001', armed: 3, disarmed: 4, serial: 'XYZ7' });
  assert.equal(r.total, -2);
  assert.equal(r.count, 2);
  assert.equal(r.wraps, 1);
  assert.equal(r.position, 2);
  // exactly 0 also wraps
  const z = solveBluescreen({ error: '1001', armed: 2, disarmed: 3, serial: 'XYZ3' }); // 2 + 1 − 2 + 0 = 1 … not 0
  assert.equal(z.total, 1);
  const zero = solveBluescreen({ error: '1010', armed: 3, disarmed: 2, serial: 'XYZ1' }); // 2 − 0 − 2 = 0, 2 ≤ 3
  assert.equal(zero.total, 0);
  assert.equal(zero.count, 2);
  assert.equal(zero.position, 2);
});

test('bluescreen: with one disarmed module the answer needs nothing else (the 8136 sample)', () => {
  const r = solveBluescreen({ error: '8136', armed: 7, disarmed: 1, serial: '' });
  assert.equal(r.ok, true);
  assert.equal(r.position, 1);
  assert.equal(r.onlyOne, true);
  assert.deepEqual(r.missing, ['serial']);
  const none = solveBluescreen({ error: '8136', armed: 7, disarmed: 0, serial: 'AB12' });
  assert.equal(none.ok, false);
  assert.equal(none.noneDisarmed, true);
  assert.equal(solveBluescreen({ error: '81', armed: 2, disarmed: 3, serial: 'AB12' }).ok, false);
});

test('bluescreen: board cards — ignored modules left out, Bluescreen kept, repeated names numbered', () => {
  const cards = countableModules(['Piano', 'Bluescreen', 'Breaker', 'Timer', 'Maze', 'Piano', '']);
  assert.deepEqual(cards.map(moduleLabel), ['Piano #1', 'Bluescreen', 'Maze', 'Piano #2']);
  assert.deepEqual(cards.map(c => c.slot), [1, 2, 5, 6]);
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
});

test('bluescreen: boardLightsFromTitles maps 0/1 lights to disarmed modules in reading order', () => {
  // Breaker ignored even if green; crashed Bluescreen (red) counts as armed
  const titles = [
    { name: 'The Eye', led: 'red' },
    { name: 'Password', led: 'red' },
    { name: 'Hangman', led: 'green' },
    { name: 'Search', led: 'red' },
    { name: 'Password', led: 'green' },
    { name: 'Chess', led: 'green' },
    { name: 'Astrology', led: 'red' },
    { name: 'Bluescreen', led: 'red' },
    { name: 'Breaker', led: 'green' }
  ];
  const parsed = boardLightsFromTitles(titles);
  assert.equal(parsed.disarmedCount, 3);
  assert.equal(parsed.armedCount, 5);
  assert.deepEqual(parsed.greenSlots, [3, 5, 6]);
  const tickedCards = parsed.cards.filter(c => parsed.greenSlots.includes(c.slot));
  assert.equal(moduleLabel(tickedCards[1]), 'Password #2');
});

test('bluescreen: BLUESCREEN_IGNORED_MODULES ignores Timer and Breaker even when green, counts Bluescreen as armed, and is editable', () => {
  assert.deepEqual([...BLUESCREEN_IGNORED_MODULES].sort(), ['Breaker', 'Timer']);
  const titles = [
    { name: 'Timer', led: 'green' },
    { name: 'Breaker', led: 'green' },
    { name: 'Bluescreen', led: 'red' },
    { name: 'Maze', led: 'green' },
    { name: 'Wires', led: 'red' }
  ];
  const parsed = boardLightsFromTitles(titles);
  assert.deepEqual(parsed.cards.map(c => c.name), ['Bluescreen', 'Maze', 'Wires']);
  assert.equal(parsed.disarmedCount, 1);
  assert.equal(parsed.armedCount, 2);
  assert.deepEqual(parsed.greenSlots, [4]);

  // Adding another module name to BLUESCREEN_IGNORED_MODULES ignores it (case-insensitively) too
  BLUESCREEN_IGNORED_MODULES.push('pressure');
  try {
    const updated = boardLightsFromTitles([...titles, { name: 'Pressure', led: 'green' }]);
    assert.deepEqual(updated.cards.map(c => c.name), ['Bluescreen', 'Maze', 'Wires']);
    assert.equal(updated.disarmedCount, 1);
    assert.equal(updated.armedCount, 2);
  } finally {
    BLUESCREEN_IGNORED_MODULES.pop();
  }
});

test('bluescreen: the crash picture — four digits found right of the square code', () => {
  const r = locateErrorNumber(readPng(new URL('./fixtures/bluescreen_8136.png', import.meta.url).pathname));
  assert.deepEqual(r.panel, [30, 74, 409, 409]);
  assert.equal(r.glyphs.length, 4);
  assert.ok(r.box[0] > 150, 'starts right of the square code');
  // a picture with no blue screen says so
  const grey = { data: new Uint8ClampedArray(100 * 100 * 4).fill(60), width: 100, height: 100 };
  assert.ok(locateErrorNumber(grey).reason);
});

test('bluescreen: locateErrorNumber ignores another blue module (e.g. a blue Button) on the board', () => {
  const bs = readPng(new URL('./fixtures/bluescreen_8136.png', import.meta.url).pathname);
  const W = 900, H = 900;
  const data = new Uint8ClampedArray(W * H * 4);
  // Dark board background
  for (let i = 0; i < data.length; i += 4) { data[i] = 30; data[i + 1] = 33; data[i + 2] = 38; data[i + 3] = 255; }
  // Place Bluescreen at top-right (x=460..899, y=0..439)
  for (let y = 0; y < bs.height; y++) {
    for (let x = 0; x < bs.width; x++) {
      const si = (y * bs.width + x) * 4;
      const di = (y * W + (460 + x)) * 4;
      data[di] = bs.data[si]; data[di + 1] = bs.data[si + 1]; data[di + 2] = bs.data[si + 2]; data[di + 3] = 255;
    }
  }
  // Place a blue Button in bottom-left (x=80..260, y=680..770) and white shapes in between
  for (let y = 680; y <= 770; y++) {
    for (let x = 80; x <= 260; x++) {
      const di = (y * W + x) * 4;
      data[di] = 26; data[di + 1] = 92; data[di + 2] = 200;
    }
  }
  const r = locateErrorNumber({ data, width: W, height: H });
  assert.deepEqual(r.panel, [490, 74, 869, 409]);
  assert.equal(r.glyphs.length, 4);
  assert.ok(r.box[0] > 610, 'digits isolated inside the Bluescreen panel');
});
