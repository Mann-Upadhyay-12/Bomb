import test from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { pageOf, chosenName, liveSeconds, serialIn, moduleIn, offerBoxes, readOffers, alike, matchOffer, liveAt, wholeTime } from '../src/core/discord/bombMessages.js';

const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname;

// the messages of a practice bomb, as sent on 2027-01-02
const LIVE = '💣 Bomb\nThe bomb is live. It detonates in 6 minutes.\n\nDefuser: @Someone picks a module below to inspect and defuse it.\nHelpers: use the manual dropdown to read the defusal instructions.';
const WIRESEQ = '🪢 Wire Sequences #2 Module\nStage 1/5\n\nTell the Helpers the colors of the wires and how they are connected.';

test('discord: what the bot\'s messages say', () => {
  assert.equal(pageOf('Image\nPage 1 / 2'), 1);
  assert.equal(pageOf('Choose a Bomb'), null);
  assert.equal(chosenName('You chose Beta.'), 'Beta');
  assert.equal(chosenName('You chose **Epsilon**.'), 'Epsilon');
  assert.equal(chosenName('Choose a bomb in 39 seconds.'), null);
  assert.equal(liveSeconds(LIVE), 360);
  assert.equal(liveSeconds('It detonates in 1 minute.'), 60);
  assert.equal(liveSeconds('It detonates in a minute.'), 60);
  assert.equal(liveSeconds('It detonates in 4 minutes and 30 seconds.'), 270);
  assert.equal(liveSeconds('Choose a bomb in 39 seconds.'), null);
});

test('discord: the serial, never a word of a rule about it', () => {
  assert.equal(serialIn('8 total. Serial: **LROOXIWG**.\nCheck in 50 seconds.'), 'LROOXIWG');
  assert.equal(serialIn('Serial number: PBT0EF21'), 'PBT0EF21');
  assert.equal(serialIn('If the serial contains a vowel, cut the last wire'), null);
  assert.equal(serialIn('the last digit of the serial number is odd'), null);
});

test('discord: which module a message is about', () => {
  const of = (...t) => { const m = moduleIn(...t); return m && [m.id, m.index]; };
  assert.deepEqual(of('`🪢` Wire Sequences #1 Module'), ['wireseq', 0]);
  assert.deepEqual(of('', WIRESEQ.split('\n')[0]), ['wireseq', 1]);
  assert.deepEqual(of('Wires Module'), ['wires', null]);
  assert.deepEqual(of('Complex Wires Module'), ['complexwires', null]);
  assert.deepEqual(of('🔘 The Button Module'), ['button', null]);
  assert.deepEqual(of('Who’s on First Module'), ['wof', null]);
  assert.deepEqual(of('Rubik’s Cube #2 Module'), ['cube', 1]);
  assert.equal(moduleIn('👁️ The Eye Module').solvable, false);
  assert.equal(moduleIn('Choose a Bomb', 'Defusal Squad Assembled'), null);
});

test('discord: the "Choose a Bomb" picture: three bombs, their modules and timers', async () => {
  const img = readPng(fx('bomb_choices_page2.png'));
  assert.equal(offerBoxes(img).length, 3);
  const offers = await readOffers(img, 2);
  assert.deepEqual(offers.map((o) => [o.name, o.sec]), [['Delta', 240], ['Epsilon', 60], ['Zeta', 360]]);
  assert.deepEqual(offers[0].modules, ['Astrology', 'Wires', 'Pipes', 'Wire Sequences', 'The Button', 'Breaker', 'Morse Code']);
  assert.deepEqual(offers[1].modules, ['Breaker', 'Knobs', 'Password', 'Rubik\'s Cube', 'Pipes', 'Maze']);
  assert.deepEqual(offers[2].modules, ['The Eye', 'Simon Says', 'Queens', 'Mines', 'Memory', 'Who\'s On First', 'Knobs', 'Symbols', 'Echo']);
  // the page isn't known: no names, never wrong ones
  assert.deepEqual((await readOffers(img)).map((o) => o.name), [null, null, null]);
});

test('discord: the live bomb is found among the offers', () => {
  const W2 = ['Wire Sequences', 'Wire Sequences'];
  const offers = [
    { name: 'Alpha', modules: ['Wires', 'Memory', 'Maze'], sec: 240 },
    { name: 'Beta', modules: W2, sec: 360 },
    { name: 'Gamma', modules: ['Wires', 'Maze', 'Memory'], sec: 300 },
  ];
  assert.equal(matchOffer(offers, W2).name, 'Beta'); // a teammate chose: nothing but the picture says so
  assert.equal(matchOffer(offers, ['Maze', 'Memory', 'Wires'], { sec: 300 }).name, 'Gamma'); // same modules
  assert.equal(matchOffer(offers, ['Maze', 'Memory', 'Wires'], { chosen: 'Alpha' }).name, 'Alpha');
  assert.equal(matchOffer(offers, W2, { chosen: 'Alpha' }).name, 'Beta'); // picked on the page, then changed in Discord
  assert.equal(matchOffer(offers, [], { chosen: 'Gamma' }).name, 'Gamma'); // the picture couldn't be read
  assert.equal(matchOffer(offers, ['Chess', 'Limbo']), null); // a bomb from a page nobody opened
  assert.equal(alike(W2, ['Wire Sequences']), 0.5);
});

test('discord: the clock runs from when the bomb was posted', () => {
  assert.equal(liveAt({ posted: 1000, seen: 1700, skew: 600 }), 1000);
  assert.equal(liveAt({ posted: 1000, seen: 91000 }), 1000); // the channel was opened 90 s into the bomb
  assert.equal(liveAt({ posted: 1000, seen: 31700, skew: -30000 }), 31000); // this computer's clock is 30 s fast
  assert.equal(liveAt({ posted: 31000, seen: 1700, skew: 30000 }), 1000);   // … or slow
  assert.equal(liveAt({ posted: 9000, seen: 1700 }), 1700);
});

test('the bomb\'s whole time from a countdown that already ran for a while', () => {
  // what Discord writes with `left` seconds to go
  const said = (left) => (left < 45 ? left : Math.round(left / 60) * 60);
  for (const total of [60, 240, 360, 480]) {
    for (let age = 0; age < total - 5; age += 7) assert.equal(wholeTime(said(total - age), age * 1000), total, `${total} s, ${age} s in`);
  }
});
