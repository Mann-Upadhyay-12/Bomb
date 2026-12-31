import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPng } from './pngDecode.js';
import { SAMPLE_MANUAL, parseWiresManual, solveWires, wiresMissing, compileWireClause } from '../src/modules/wires/wiresSolver.js';
import { readWiresPixels } from '../src/modules/wires/wiresVision.js';

test('wires: the manual — a list per wire count, every rule understood', () => {
  const p = parseWiresManual(SAMPLE_MANUAL);
  assert.deepEqual([3, 4, 5, 6].map(n => p.sections[n].length), [4, 5, 4, 4]);
  assert.deepEqual(p.unclear, []);
  // the guide's example line
  assert.equal(p.sections[3][0].clauses[0].desc, 'no yellow wires');
  assert.equal(p.sections[3][0].cut.desc, 'second wire');
});

test('wires: other wordings — numbered, bold headers, "cut … if …", colons', () => {
  const p = parseWiresManual('**Three Wires**\n1. If there are no yellow wires: cut the second wire\n2. Otherwise cut the last wire\nFour-wire\n- Cut the first wire if the first wire is red\n- otherwise: cut wire 2');
  assert.equal(p.sections[3].length, 2);
  assert.equal(p.sections[4].length, 2);
  assert.deepEqual(p.unclear, []);
  assert.equal(solveWires(p, ['red', 'blue', 'white', 'red'], '').cut, 0);
  assert.equal(solveWires(p, ['blue', 'blue', 'white', 'red'], '').cut, 1);
});

test('wires: the first matching rule wins; a missing serial blocks only when it matters', () => {
  const p = parseWiresManual(SAMPLE_MANUAL);
  assert.equal(solveWires(p, ['red', 'blue', 'red'], '').cut, 1); // no yellow → 2nd
  // 6 wires Y K B R K W: no rule before "otherwise" matches → 4th
  assert.equal(solveWires(p, ['yellow', 'black', 'blue', 'red', 'black', 'white'], 'AB13').cut, 3);
  // 4 wires, two reds: rule 1 needs the serial
  const blocked = solveWires(p, ['red', 'red', 'blue', 'yellow'], '');
  assert.equal(blocked.blocked.n, 1);
  assert.equal(blocked.cut, -1);
  assert.equal(solveWires(p, ['red', 'red', 'blue', 'yellow'], 'X7').cut, 1); // last red
  assert.equal(solveWires(p, ['red', 'red', 'blue', 'yellow'], 'X8').match.n, 3); // exactly one blue → 1st
  // a serial that doesn't matter (the last wire isn't black) doesn't block the 5-wire list
  assert.equal(solveWires(p, ['yellow', 'yellow', 'yellow', 'yellow', 'red'], '').cut, 0);
});

test('wires: clauses', () => {
  const c = (t, wires, serial = '') => compileWireClause(t).eval({ wires, serial });
  assert.equal(c('there is more than one blue wire', ['blue', 'blue', 'red']), true);
  assert.equal(c('there are at least two red wires', ['blue', 'red']), false);
  assert.equal(c('the last wire is white or red', ['blue', 'red']), true);
  assert.equal(c('the first wire is not red', ['blue', 'red']), true);
  assert.equal(c('the last digit of the serial number is odd', ['red'], 'AB3C7'), true);
  assert.equal(c('the last digit of the serial number is odd', ['red'], ''), null);
  assert.ok(compileWireClause('the moon is full').unknown);
});

test('wires: the picture — caps find the wires, colours vote (board crops, PNG)', () => {
  const six = readWiresPixels(readPng(new URL('./fixtures/wires6_boardcrop.png', import.meta.url).pathname));
  assert.deepEqual(six.wires, ['yellow', 'black', 'blue', 'red', 'black', 'white']);
  assert.equal(six.sure, true);
  const five = readWiresPixels(readPng(new URL('./fixtures/wires5_boardcrop.png', import.meta.url).pathname));
  assert.deepEqual(five.wires, ['yellow', 'yellow', 'yellow', 'yellow', 'red']);
  assert.ok(readWiresPixels(readPng(new URL('./fixtures/memory_boardcrop.png', import.meta.url).pathname)).reason);
});

test('wires: "all characters are unique" and the other ways to say it (2026-12-15)', () => {
  const c = (t, serial) => compileWireClause(t).eval({ wires: ['red'], serial });
  for (const t of ['all characters are unique', 'all characters in the serial number are unique', 'every character in the serial is different',
    'the serial number has only unique characters', 'no character appears more than once', 'no two characters are the same',
    'the serial contains no duplicate characters', 'each character appears only once']) {
    assert.equal(c(t, 'AB12CD'), true, t);
    assert.equal(c(t, 'AB12CA'), false, t);
    assert.equal(c(t, ''), null, t); // no serial yet: undecided
  }
  for (const t of ['not all characters are unique', 'a character in the serial repeats', 'the serial number contains duplicate characters']) {
    assert.equal(c(t, 'AB12CA'), true, t);
    assert.equal(c(t, 'AB12CD'), false, t);
  }
  const p = parseWiresManual('3 wires:\nIf all characters are unique, cut the third wire.\nOtherwise, cut the first wire.');
  assert.deepEqual(p.unclear, []);
  assert.equal(solveWires(p, ['red', 'blue', 'red'], 'E1ZQGHV2').cut, 2);
  assert.equal(solveWires(p, ['red', 'blue', 'red'], 'E1ZQGHV1').cut, 0); // 1 twice
  assert.equal(solveWires(p, ['red', 'blue', 'red'], 'E1ZQGHVE').cut, 0); // E twice
});

test('wires: rules on the number of modules use the open level\'s count (2026-12-15)', async () => {
  const { levelModuleCounts, boardOrder } = await import('../src/core/LevelContext.js');
  const { wiresCountFacts, wiresCounts } = await import('../src/modules/wires/wiresSolver.js');
  const c = (t, counts) => compileWireClause(t).eval({ wires: ['red'], serial: '', counts });
  for (const t of ['there are more than 5 modules', 'there are more than 5 modules on the bomb', 'the bomb has more than 5 modules',
    'the number of modules is greater than 5', 'there are 6 or more modules']) {
    assert.equal(c(t, { total: 6 }), true, t);
    assert.equal(c(t, { total: 5 }), false, t);
    assert.equal(c(t, {}), null, t); // not known: undecided
  }
  assert.equal(c('there is an odd number of modules', { total: 7 }), true);
  assert.equal(c('the bomb has an even number of modules', { total: 7 }), false);
  assert.equal(c('there are no needy modules', { needy: 0 }), true);
  assert.equal(c('the number of non-needy modules is even', { nonNeedy: 4 }), true);

  // the level: every card counts (unsolvable and unrecognised ones too), not Batteries (a red board's,
  // not a card); needy modules are counted apart
  const level = { modules: ['Batteries', 'Wires', 'Memory'], detected: ['Batteries', 'Wires', 'Breaker', null, 'Memory', 'Knobs', 'The Eye'] };
  assert.deepEqual(boardOrder(level), ['Wires', 'Breaker', null, 'Memory', 'Knobs', 'The Eye']);
  assert.deepEqual(levelModuleCounts(level), { total: 6, needy: 3, nonNeedy: 3 });
  assert.deepEqual(levelModuleCounts({ modules: ['Wires', 'Memory', 'Maze'] }), { total: 3, needy: 0, nonNeedy: 3 }); // a built-in level
  assert.equal(levelModuleCounts(null), null);

  const p = parseWiresManual('3 wires:\nIf there are more than 5 modules on the bomb, cut the last wire.\nIf the bomb has no needy modules, cut the second wire.\nOtherwise, cut the first wire.');
  assert.deepEqual(p.unclear, []);
  assert.deepEqual(wiresCountFacts(p), ['total', 'needy']);
  const w = ['red', 'blue', 'white'];
  assert.equal(solveWires(p, w, '', levelModuleCounts(level)).cut, 2);
  assert.equal(solveWires(p, w, '', levelModuleCounts({ modules: ['Wires', 'Maze'] })).cut, 1);
  assert.equal(solveWires(p, w, '', {}).blocked.n, 1); // ALL MODULES, nothing typed: asks for the count
  assert.equal(wiresCounts({ total: '4', needy: '', nonNeedy: '' }, { total: 6, needy: 1, nonNeedy: 5 }).total, 4); // typed wins
  assert.deepEqual(wiresCounts({ total: '', needy: '1', nonNeedy: '3' }, null), { total: 4, needy: 1, nonNeedy: 3 });
  assert.deepEqual(wiresCounts({ total: '', needy: '', nonNeedy: '' }, { total: 6, needy: 1, nonNeedy: 5 }), { total: 6, needy: 1, nonNeedy: 5 });
});

test('wires: says what is still unknown, and an unread wire is never guessed (2027-01-01)', () => {
  const p = parseWiresManual(SAMPLE_MANUAL);
  const need = (wires, serial = '', counts = {}, man = p) => wiresMissing(solveWires(man, wires, serial, counts), wires);
  assert.deepEqual(need(['red', 'red', 'blue', 'yellow']), ['serial']);
  assert.deepEqual(need(['red', 'red', 'blue', 'yellow'], 'X7'), []);
  // "no yellow wires" can't be said while one isn't read (it used to show as true)
  const open = solveWires(p, ['red', '', 'blue'], 'X7');
  assert.equal(open.rows[0].vals[0], null);
  assert.equal(open.match, null);
  assert.deepEqual(need(['red', '', 'blue'], 'X7'), ['colour of wire 2']);
  // decided whatever the unread wire is
  assert.equal(solveWires(p, ['yellow', '', 'blue'], 'X7').rows[0].vals[0], false);
  // nothing read yet: only what doesn't depend on the wires is decided
  const none = solveWires(p, ['', '', '', ''], 'X7');
  assert.deepEqual(none.rows[0].vals, [null, true]);
  assert.equal(none.match, null);
  const q = parseWiresManual('3 wires:\nIf there are at least 2 needy modules, cut the first wire.\nIf the moon is full, cut the second wire.\nOtherwise, cut the last wire.');
  assert.deepEqual(need(['red', 'red', 'red'], '', {}, q), ['number of needy modules']);
  assert.deepEqual(need(['red', 'red', 'red'], '', { needy: 0 }, q), ['rule 2 wording ("the moon is full")']);
});
