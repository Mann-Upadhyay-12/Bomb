// The needy modules on real pictures of the bomb, and the lines at the bottom of the screen (core/needyAlerts.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { readBoard } from '../src/core/level/levelVision.js';
import { cardImage } from '../src/core/level/boardCards.js';
import { readEye } from '../src/core/level/eyeVision.js';
import { locateErrorNumber } from '../src/modules/bluescreen/bluescreenVision.js';
import { crashTarget } from '../src/modules/bluescreen/bluescreenSolver.js';
import { needyAlerts, needyNow } from '../src/core/needyAlerts.js';
import { markSolved, solvedNow, setSolvedFrom, setEye, setCrash, setBreaker, endBomb } from '../src/core/bombProgress.js';
import { bombOver, saysDisarmed, saysCycled, cycleSeconds } from '../src/core/discord/bombMessages.js';
import { pnParseCodes, PN_DEFAULT_CODES } from '../src/modules/piano/pianoSolver.js';
import { parseLimboTable } from '../src/modules/limbo/limboSolver.js';

const board = (f) => { const img = readPng(new URL(`./fixtures/${f}.png`, import.meta.url).pathname); return { img, titles: readBoard(img).titles }; };

test('the Eye: open with the one module that may be answered, closed, or open without a name', () => {
  const eye = (f) => { const { img, titles } = board(f); return readEye(cardImage(img, titles, 'The Eye')); };
  for (const [f, name] of [['bomb_eye_open', 'Blackjack'], ['bomb_overview_8', 'Circuit']]) {
    const e = eye(f);
    assert.deepEqual([e.open, e.name], [true, name], f);
  }
  assert.equal(eye('bomb_bluescreen_crashed').open, false);
  assert.equal(eye('level_board_full').open, false); // the picture before the bomb: an eye, no name
  const { img, titles } = board('bomb_breaker_off');
  assert.equal(cardImage(img, titles, 'The Eye'), null);
});

test('Bluescreen crashed on a picture of the bomb: found on its card; not when it runs', () => {
  const blue = (f) => { const { img, titles } = board(f); return locateErrorNumber(cardImage(img, titles, 'Bluescreen')); };
  assert.equal(blue('bomb_bluescreen_crashed').glyphs.length, 4);
  for (const f of ['bomb_overview_9b', 'bomb_overview_9c', 'level_board_full']) assert.ok(!blue(f).glyphs && !blue(f).blue, f);
});

test('which module to power cycle, from the lights at the crash', () => {
  const { titles } = board('bomb_bluescreen_crashed'), names = titles.map((t) => t.name), green = titles.flatMap((t, i) => (t.led === 'green' ? [i + 1] : []));
  assert.deepEqual(green, [3]);
  // one disarmed module: that one, whatever else isn't known
  assert.deepEqual(crashTarget({ error: '8335', serial: '', names, green }), { target: 'Astrology', need: '' });
  // two: the serial decides; 5 armed or 3 without the needy ones, both odd: 19 − 5 = 14 → the 2nd
  assert.equal(crashTarget({ error: '8335', serial: '', names, green: [2, 3] }).need, 'serial');
  assert.deepEqual(crashTarget({ error: '8335', serial: '4P0RCR2Z', names, green: [2, 3] }), { target: 'Astrology', need: '' });
  // without the Eye it is 4 or 3: the two ways name different modules, so neither is said …
  const less = names.slice(1);
  assert.deepEqual(crashTarget({ error: '8335', serial: '4P0RCR2Z', names: less, green: [1, 2] }), { target: '', need: 'counts' });
  // … until the bot's own message gives the counts
  assert.equal(crashTarget({ error: '8335', serial: '4P0RCR2Z', names: less, green: [1, 2], counts: { disarmed: 2, armed: 3 } }).target, 'Astrology');
  assert.equal(crashTarget({ error: '8335', serial: '4P0RCR2Z', names: less, green: [1, 2], counts: { disarmed: 2, armed: 4 } }).target, 'Memory');
  // the message counts one more than the lights that are known: no name, but which one
  assert.equal(crashTarget({ error: '8335', serial: '4P0RCR2Z', names: less, green: [1], counts: { disarmed: 2, armed: 3 } }).target, 'the 2nd disarmed module');
  // a light that wasn't read, or nothing disarmed
  assert.equal(crashTarget({ error: '8335', serial: '4P0RCR2Z', names, green, unread: true }).need, 'counts');
  assert.equal(crashTarget({ error: '8335', serial: '4P0RCR2Z', names, green: [] }).need, 'disarmed');
  // the Breaker's green light is no disarmed module
  assert.equal(crashTarget({ error: '8335', serial: '', names: ['Breaker', 'Maze', 'Maze', 'Bluescreen'], green: [1, 3] }).target, 'Maze #2');
});

test('the lines: what each needy module wants, and when they go', () => {
  const now = 1e12, crash = { error: '8335', read: true, until: now + 40000, names: ['The Eye', 'Memory', 'Astrology', 'Bluescreen'], green: [3], unread: false, counts: null, done: false };
  const text = (x) => needyAlerts({ now, serial: '', ...x }).map((a) => a.text);
  assert.deepEqual(text({}), []);
  assert.deepEqual(text({ crash, breaker: 'off', eye: { name: 'Blackjack' } }), ['BLUESCREEN 8335: power cycle ASTROLOGY', 'BREAKER IS OFF: flip it ON before you answer anything', 'THE EYE IS OPEN: answer only BLACKJACK']);
  assert.equal(needyAlerts({ now, crash })[0].until, now + 40000);
  assert.match(text({ eye: { name: '' } })[0], /only the module it names/);
  assert.match(text({ crash: { ...crash, error: '', read: false } })[0], /reading its error number/);
  assert.match(text({ crash: { ...crash, green: [2, 3] } })[0], /needs the serial/);
  assert.deepEqual(text({ crash: { ...crash, done: true } }), []);
  assert.deepEqual(text({ crash: { ...crash, until: now - 2000 } }), []);
  setBreaker('off'); setEye({ name: 'Maze' }); setCrash({ ...crash, until: Date.now() + 9000 });
  assert.equal(needyNow().length, 3);
  endBomb('defused');
  assert.equal(needyNow().length, 0);
});

test('the bot’s real words (log of 2027-01-02): a module disarmed, the bomb defused', () => {
  for (const t of ['🔌 Wires Module\nWire 3 cut. This module is disarmed.', 'Correct frequency. This module is disarmed.', 'All 10 stages cleared. This module is disarmed.', 'Move L solved the cube. This module is disarmed.']) assert.ok(saysDisarmed(t), t);
  for (const t of ['Turn the cube until every face has one solid color.', 'At the crash: 1 disarmed and 7 armed modules', 'Use the number of disarmed modules.']) assert.ok(!saysDisarmed(t), t);
  for (const t of ['🛡️ Bomb Defused\n@A Player disarmed every module. The bomb is safe.\n\nThis was a practice run, so no rewards were awarded.', '@A Player disarmed every module. The bomb is safe.\nRewards (:mora: 1,485 Mora split among 2 players):']) assert.equal(bombOver(t).how, 'defused');
  assert.equal(bombOver('💣 Bomb\nThe bomb is live. It detonates in 9 minutes.'), null);
  assert.ok(saysCycled('Astrology was power cycled. The screen is back.'));
  assert.ok(!saysCycled('The module must be power cycled within 60 seconds.'));
  assert.equal(cycleSeconds('Open the module the Helpers name and press Power Cycle in 43 seconds, or the bomb detonates.'), 43);
  assert.equal(cycleSeconds('press Power Cycle a minute ago'), null);
  setSolvedFrom([{ name: 'Maze', led: 'green' }, { name: 'Maze', led: 'red' }], { fresh: true });
  markSolved('maze:1'); markSolved('maze:1');
  assert.deepEqual(solvedNow(), ['maze:0', 'maze:1']);
});

test('Limbo: two real manuals', () => {
  const real = 'On the subject of Limbo\nThe Defuser will tell you a color. Give them the corresponding frequency as shown below:\n\nRed: 3.519\nOrange: 3.591\nYellow: 3.584\nGreen: 3.579\nBlue: 3.596\nPurple: 3.507\n\nStrikes: Add 0.001 to the frequency for each strike.\nLook up module instructions';
  assert.deepEqual(parseLimboTable(real), { red: '3.519', orange: '3.591', yellow: '3.584', green: '3.579', blue: '3.596', purple: '3.507' });
  assert.deepEqual(parseLimboTable('Red: 3.566\nOrange: 3.503\nYellow: 3.596\nGreen: 3.544\nBlue: 3.584\nPurple: 3.537'), { red: '3.566', orange: '3.503', yellow: '3.596', green: '3.544', blue: '3.584', purple: '3.537' });
});

test('Piano: its table in Limbo’s form ("Minor 2nd: 5.68") reads the same as without colons', () => {
  const lines = PN_DEFAULT_CODES.split(/ {2,}/);
  assert.equal(lines.length, 12);
  assert.equal(Object.keys(pnParseCodes(lines.join('\n'))).length, 12);
  for (const sep of [': ', ' = ', ' → ', ' - ']) assert.deepEqual(pnParseCodes(lines.map((l) => l.replace(/ ([\d.]+)$/, `${sep}$1`)).join('\n')), pnParseCodes(PN_DEFAULT_CODES), sep);
  assert.equal(pnParseCodes('Tritone: 8.69.').tritone, '8.69');
});
