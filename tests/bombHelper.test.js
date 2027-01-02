// The bomb helper (2027-01-02): what the bot's real messages are taken for, what counts as missing, which
// modules are solved and how the bomb ended. The texts are the game's own, as pasted by the player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subjectIn, manualPicture, manualText, bombOver, moduleIn, serialIn } from '../src/core/discord/bombMessages.js';
import { parseMorseWords, nearMorseWord } from '../src/modules/morse/morseDecoder.js';
import { cwRuleFor } from '../src/modules/complexwires/complexwiresConstants.js';
import { wsNeeds, wsBlankStage } from '../src/modules/wireseq/wireseqRules.js';
import { thingsToGet } from '../src/core/missing.js';
import { solvedCards, solvedCount, endBomb, setSolvedFrom, solvedNow, END_KEY, SOLVED_KEY } from '../src/core/bombProgress.js';
import { peekSharedState, setSharedState } from '../src/core/sharedSetting.js';
import { BOMB_CLOCK_KEY, bombStartedAt, bombSecondsLeft } from '../src/core/bombClock.js';

const PIPES = `On the subject of Pipes
The Defuser sees the pipes without colors. Each color button turns every pipe of that color a quarter turn. Both your view and the Defuser's update after every press. Solve it by making all pipes one connected network with no loops and no open ends.
Strikes: At 1 strike, the pipes turn the other way. At 2 strikes, back to normal.
Look up module instructions`;
const MORSE = `On the subject of Morse Code
The defuser has an image that displays a word in Morse code. Match the word to its corresponding frequency in the list below and tell the defuser.
Boxes 3.522
Brick 3.575
Flame 3.558
Flick 3.535
Frost 3.528
Ghost 3.598
Lemon 3.595
Slick 3.518
Spike 3.525
Thorn 3.555
Strikes: Add 0.001 to the frequency for each strike.`;

test('a manual says what it is about, in its title or its picture’s name', () => {
  assert.equal(subjectIn(PIPES), 'Pipes');
  assert.equal(subjectIn('📘 **On the subject of Wire Sequences**'), 'Wire Sequences');
  assert.equal(moduleIn(subjectIn(MORSE)).id, 'morse');
  assert.equal(subjectIn('Pipes Module\nTurn the pipes'), '');
  assert.equal(moduleIn(manualPicture('wire-sequences-manual.webp')).id, 'wireseq');
  assert.equal(moduleIn(manualPicture('pipes-manual.webp')).id, 'pipes');
  assert.equal(moduleIn(manualPicture('whos-on-first-manual.webp')).name, 'Who\'s On First');
  for (const n of ['module.webp', 'bomb.webp', 'manual.webp', 'bomb-choices.webp']) assert.equal(manualPicture(n), '', n);
});

test('the strike line and the menu aren’t part of a manual', () => {
  const t = manualText(MORSE);
  assert.ok(!/Strikes|0\.001/.test(t) && /Thorn 3\.555/.test(t));
  assert.ok(!/Look up module/.test(manualText(PIPES)));
});

test('the serial in the Bomb Info message', () => {
  assert.equal(serialIn('ℹ️ Bomb Info\nSerial Number: 4P0RCR2Z'), '4P0RCR2Z');
  assert.equal(moduleIn('ℹ️ Bomb Info').id, 'batteries');
});

test('the bomb detonated: said, and why', () => {
  const end = bombOver('@A Player || Nick moved past a panel while the blue wire connected to A still needed to be cut. The bomb detonated.');
  assert.equal(end.how, 'boom');
  assert.match(end.why, /moved past a panel while the blue wire connected to A still needed to be cut\.$/);
  assert.equal(bombOver('The bomb has been defused!').how, 'defused');
  for (const t of ['The bomb is live. It detonates in 10 minutes.', 'If the timer runs out, the bomb detonated.', 'Once the bomb is defused, everyone is paid.',
    'You have to press Ready before the bomb is defused.', 'Choose a bomb in 39 seconds.', PIPES, MORSE]) assert.equal(bombOver(t), null, t.slice(0, 40));
});

test('Morse Code: this game’s own frequencies, from the manual only', () => {
  const table = parseMorseWords(manualText(MORSE));
  assert.equal(Object.keys(table).length, 10);
  assert.equal(Number(table.FLICK), 3.535);
  assert.deepEqual(parseMorseWords(PIPES), {});
  assert.equal(nearMorseWord('FLICC', table), 'FLICK');
});

test('Complex Wires: no cut or don’t-cut without the serial or the diagram', () => {
  const none = { even: null, needy: null, gte5: null };
  for (const letter of ['S', 'P', 'B', '', undefined]) { const r = cwRuleFor(letter, none); assert.equal(r.cut, null); assert.ok(r.need, letter); }
  assert.equal(cwRuleFor('C', none).cut, true);
  assert.equal(cwRuleFor('D', none).cut, false);
  assert.equal(cwRuleFor('S', { ...none, even: false }).cut, false);
});

test('Wire Sequences asks for the manual first', () => {
  assert.match(String(wsNeeds([wsBlankStage()], {}, 0, [])), /manual/i);
});

test('what is still needed: the serial first, one line per manual, the copy only when one of several lacks it', () => {
  const names = { maze: 'Maze', wires: 'Wires', morse: 'Morse Code' };
  const list = thingsToGet([
    { module: 'maze', card: 1, items: ['manual'] }, { module: 'wires', card: 0, items: ['manual', 'serial'] }, { module: 'morse', card: 0, items: ['manual'] },
  ], names, { maze: 2, wires: 1, morse: 1 });
  assert.equal(list[0].what, 'serial');
  assert.deepEqual(list.map((l) => l.what).slice(1).sort(), ['Maze #2 manual', 'Morse Code manual', 'Wires manual']);
});

test('green lights: solved, a needy module never, no light read: as it was', () => {
  const board = (leds) => [['Maze', leds[0]], ['Wires', leds[1]], ['Maze', leds[2]], ['Knobs', leds[3]]].map(([name, led]) => ({ name, led }));
  assert.deepEqual(solvedCards(board(['red', 'green', 'green', 'green'])), ['wires:0', 'maze:1']);
  assert.deepEqual(solvedCards(board([null, null, 'red', null]), ['wires:0', 'maze:1']), ['wires:0']);
  setSolvedFrom(board(['green', 'red', 'red', null]), { fresh: true });
  assert.deepEqual(solvedNow(), ['maze:0']);
  assert.deepEqual(solvedCount({ modules: ['Maze', 'Wires', 'Maze', 'Knobs', 'Batteries'] }, new Set(['maze:0'])), { done: 1, total: 3 });
  setSharedState(SOLVED_KEY, null);
});

test('the end stops the timer and keeps the strikes; an earlier bomb’s end doesn’t', () => {
  const now = Date.now();
  setSharedState(BOMB_CLOCK_KEY, { at: now - 60000, sec: 600, strikes: 1 });
  assert.equal(endBomb('boom', { at: now - 120000 }), false);
  assert.ok(peekSharedState(BOMB_CLOCK_KEY).at);
  assert.equal(endBomb('boom', { at: now, why: 'x' }), true);
  assert.deepEqual(peekSharedState(BOMB_CLOCK_KEY), { strikes: 1 });
  assert.equal(peekSharedState(END_KEY).how, 'boom');
  assert.ok(Math.abs(peekSharedState(END_KEY).left - 540) <= 1);
  setSharedState(END_KEY, null); setSharedState(BOMB_CLOCK_KEY, null);
});

test('a 10-minute bomb: the needy cycles count from its start, not from 8:00 still to come', () => {
  const at = Date.now(), clock = { at, sec: 600 };
  assert.ok(bombStartedAt(clock) <= at);
  assert.equal((at - bombStartedAt(clock)) % 30000, 0);
  assert.equal(Math.round(bombSecondsLeft(clock, at)), 600);
});

test('the Mora line: found under each bomb of the real picture, without the coin; only a clear number counts', async () => {
  const { readPng } = await import('./pngDecode.js');
  const { offerBoxes } = await import('../src/core/discord/bombMessages.js');
  const { moraInk, parseMora } = await import('../src/core/discord/bestPick.js');
  const img = readPng(new URL('./fixtures/bomb_choices_page2.png', import.meta.url).pathname);
  const at = offerBoxes(img).map((b) => ({ b, ink: moraInk(img, b) }));
  assert.equal(at.length, 3);
  for (const { b, ink } of at) { assert.ok(ink.x - b.x0 > 70 && ink.x - b.x0 < 90, `starts after the coin: ${ink.x - b.x0}`); assert.ok(ink.w > 130 && ink.w < 175 && ink.h > 15 && ink.h < 34, `${ink.w}×${ink.h}`); }
  assert.equal(parseMora('1,372 Mora\n'), 1372);
  assert.equal(parseMora('2,025Mora'), 2025);
  for (const t of ['1,37 Mora', '1372,Mora', 'Mora', '', '3,510', 'o,372 Mora']) assert.equal(parseMora(t), null, t);
});

test('the best pick: the most Mora that can still be done in time; without the Mora only the easiest', async () => {
  const { bestPick, workOf } = await import('../src/core/discord/bestPick.js');
  const short = { name: 'Epsilon', sec: 60, mora: 9000, modules: ['Breaker', 'Knobs', 'Password', 'Rubik\'s Cube', 'Pipes', 'Maze'] };
  const easy = { name: 'Delta', sec: 240, mora: 1372, modules: ['Astrology', 'Wires', 'Pipes'] };
  const good = { name: 'Zeta', sec: 360, mora: 3510, modules: ['Simon Says', 'Memory', 'Knobs', 'Symbols'] };
  assert.deepEqual(Object.values(bestPick([short, easy, good])).map((o) => o.name), ['Zeta', 'Delta']);
  assert.equal(bestPick([short, { ...easy, mora: null }, good]).best, null);
  assert.equal(bestPick([easy]).best, null);
  assert.equal(workOf(['Maze', 'Maze']) - workOf(['Maze']), 15); // the manual is looked up once
});

test('the Breaker: OFF on the real bomb picture (2 strikes), ON on others; its own picture too', async () => {
  const { readPng } = await import('./pngDecode.js');
  const { readBoard } = await import('../src/core/level/levelVision.js');
  const { readStrikes } = await import('../src/core/level/strikeVision.js');
  const { setBreakerFrom, setBreaker, breakerOff, breakerState } = await import('../src/core/bombProgress.js');
  const px = (f) => readPng(new URL(`./fixtures/${f}.png`, import.meta.url).pathname);
  const off = px('bomb_breaker_off'), { titles } = readBoard(off);
  assert.equal(readStrikes(off, titles), 2);
  setBreaker('on');
  setBreakerFrom(titles);
  assert.equal(breakerOff(), true);
  setBreakerFrom([{ name: 'Breaker', led: null }]); // not read: as it was
  assert.equal(breakerOff(), true);
  setBreakerFrom([{ name: 'Wires', led: 'green' }]); // no Breaker in it: nothing known
  assert.equal(breakerOff(), true);
  const on = px('level_board_full'), onTitles = readBoard(on).titles;
  setBreakerFrom(onTitles);
  assert.equal(breakerOff(), false);
  // the card alone, below its title and light, as its own message shows it
  const body = (img, t) => {
    const x0 = Math.round((t.box.x0 + t.box.x1) / 2) - 120, y0 = t.box.y1 + 12, w = 240, h = 210, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) data.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + w) * 4), y * w * 4);
    return { data, width: w, height: h };
  };
  assert.equal(breakerState(body(off, titles.find((t) => t.name === 'Breaker'))), 'off');
  assert.equal(breakerState(body(on, onTitles.find((t) => t.name === 'Breaker'))), 'on');
  assert.equal(breakerState(body(off, titles.find((t) => t.name === 'Balance'))), null);
  setBreaker('on');
});

test('Limbo: this game’s colour → frequency table, and whose text it is', async () => {
  const { parseLimboTable } = await import('../src/modules/limbo/limboSolver.js');
  const text = 'On the subject of Limbo\nFollow the key that lights up.\nRed 3.526\nOrange 3.545\nYellow 3.562\nGreen 3.507\nBlue 3.581\nPurple 3.514\nStrikes: Add 0.001 to the frequency for each strike.';
  assert.deepEqual(parseLimboTable(text), { red: '3.526', orange: '3.545', yellow: '3.562', green: '3.507', blue: '3.581', purple: '3.514' });
  assert.equal(parseLimboTable('**Red**: 3.526\n**Orange** → 3.545\nYellow = 3.562\nGreen | 3.507').green, '3.507');
  assert.deepEqual(parseLimboTable(MORSE), {});
  assert.deepEqual(parseLimboTable('red = 4, orange = 7, yellow = 2, green = 9, blue = 1'), {}); // Circuit's ohms
  assert.deepEqual(parseMorseWords(text), {}); // and Morse doesn't take it
});
