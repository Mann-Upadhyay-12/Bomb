import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { SAMPLE_PAIRS, parseEchoPairs, lookupEcho, echoStage } from '../src/modules/echo/echoSolver.js';
import { locateEchoWord } from '../src/modules/echo/echoVision.js';

test('echo: the list in any separator', () => {
  const p = parseEchoPairs('**COYLY** → **CHACE**, HABIT -> PLONK; FJORD: MIRTH\n1. ALPHA = BRAVO\nDELTA\tECHO\nfoo to bar | baz - qux');
  assert.deepEqual(p.pairs.map(x => `${x.from}>${x.to}`), ['COYLY>CHACE', 'HABIT>PLONK', 'FJORD>MIRTH', 'ALPHA>BRAVO', 'DELTA>ECHO', 'FOO>BAR', 'BAZ>QUX']);
});

test('echo: only the left side is looked up; a misread word is taken only when clearly closest', () => {
  const p = parseEchoPairs(SAMPLE_PAIRS);
  assert.equal(lookupEcho(p, 'coyly').to, 'CHACE'); // the guide's example
  assert.equal(lookupEcho(p, 'HABIT').to, 'PLONK');
  assert.equal(lookupEcho(p, 'PLONK').to, 'TAWNY'); // a right-hand word that is also a left-hand one
  const off = lookupEcho(p, 'CONCA');
  assert.deepEqual([off.to, off.exact], ['BRISK', false]);
  const right = lookupEcho(p, 'CHACE'); // only ever on the right
  assert.equal(right.to, undefined);
  assert.equal(right.onRight, 'COYLY');
  assert.equal(lookupEcho(p, 'ZZZZZ').to, undefined);
});

test('echo: the picture — the word box (board crop)', () => {
  const r = locateEchoWord(readPng(new URL('./fixtures/echo_boardcrop.png', import.meta.url).pathname));
  assert.equal(r.letters, 5); // C O N G A
});

// Two people paste a stage's halves a moment apart; the events below in ms (took: the
// picture was pasted that long before it was read). → what shows after each one
function play(events, start = {}) {
  let pair = null, used = null, at = -Infinity, shot = null, list = '', word = '', typed = false;
  ({ pair = null, used = null, list = '' } = start);
  const lists = { L0: ['CONGA', 'HABIT'], L1: ['CONGA', 'HABIT'], L2: ['CONGA', 'HABIT'], L3: ['CONGA', 'HABIT'] };
  const pasted = {};
  return events.map(([t, kind, id, w, took = 0]) => {
    pasted[id] = pasted[id] ?? t - took;
    if (kind === 'list') list = id; else { shot = id; word = w; typed = kind === 'typed'; }
    const r = echoStage({ pair, used, shot, word, typed, list, found: Boolean(list) && lists[list].includes(word), age: t - at, at: (x) => pasted[x] });
    if (r.pair !== pair) { pair = r.pair; used = pair; at = t; }
    return r.wait || (pair && pair.shot === shot && pair.list === list ? `${pair.word}/${pair.list}` : '-');
  });
}

test('echo: a new picture never answers from the last stage’s list, nor a new list for the last picture', () => {
  // the picture first, the list 1.5 s later
  assert.deepEqual(play([[0, 'pic', 'P1', 'CONGA'], [1500, 'list', 'L1'], [4000, 'pic', 'P2', 'HABIT'], [5500, 'list', 'L2'], [8000, 'pic', 'P3', 'CONGA'], [9500, 'list', 'L3']]),
    ['-', 'CONGA/L1', 'list', 'HABIT/L2', 'list', 'CONGA/L3']);
  // the list first
  assert.deepEqual(play([[0, 'list', 'L1'], [1500, 'pic', 'P1', 'CONGA'], [4000, 'list', 'L2'], [5500, 'pic', 'P2', 'HABIT']]),
    ['-', 'CONGA/L1', 'picture', 'HABIT/L2']);
});

test('echo: the same picture again, a typed word, a leftover list', () => {
  // pasted twice: still that stage
  assert.deepEqual(play([[0, 'list', 'L1'], [100, 'pic', 'P1', 'CONGA'], [3000, 'pic', 'P1b', 'CONGA'], [6000, 'list', 'L2'], [6100, 'pic', 'P2', 'HABIT']]),
    ['-', 'CONGA/L1', 'CONGA/L1', 'picture', 'HABIT/L2']);
  // misread (not on the list), then typed: answers at once; the next picture waits for its list again
  assert.deepEqual(play([[0, 'list', 'L1'], [100, 'pic', 'P1', 'CONCA'], [3000, 'typed', 'T1', 'CONGA'], [7000, 'pic', 'P2', 'HABIT'], [8000, 'list', 'L2']]),
    ['-', '-', 'CONGA/L1', 'list', 'HABIT/L2']);
  // the last bomb's list is still there
  assert.deepEqual(play([[0, 'pic', 'P1', 'CONGA'], [900, 'list', 'L1']], { list: 'L0', used: { shot: 'before', list: 'L0' } }), ['list', 'CONGA/L1']);
  // an old picture took the new list (a stage's list was never pasted): the real picture right after puts it right
  assert.deepEqual(play([[0, 'list', 'L1'], [100, 'pic', 'P1', 'CONGA'], [4000, 'pic', 'P2', 'HABIT'], [8000, 'list', 'L3'], [8300, 'pic', 'P3', 'CONGA']]),
    ['-', 'CONGA/L1', 'list', 'HABIT/L3', 'CONGA/L3']);
  // the same with the picture 1.5 s after its list, and it stays right afterwards
  assert.deepEqual(play([[0, 'list', 'L1'], [100, 'pic', 'P1', 'CONGA'], [4000, 'pic', 'P2', 'HABIT'], [8000, 'list', 'L2'], [9500, 'pic', 'P3', 'CONGA'], [12000, 'list', 'L3'], [13500, 'pic', 'P4', 'HABIT']]),
    ['-', 'CONGA/L1', 'list', 'HABIT/L2', 'CONGA/L2', 'picture', 'HABIT/L3']);
  // the picture took 1.5 s to read, so the next stage's list is there 1 s after the answer: not this stage's
  assert.deepEqual(play([[4000, 'list', 'L1'], [7000, 'pic', 'P1', 'CONGA', 1500], [8000, 'list', 'L2'], [9500, 'pic', 'P2', 'HABIT'], [12000, 'list', 'L3']]),
    ['-', 'CONGA/L1', 'picture', 'HABIT/L2', 'picture']);
});
