// The bugs found in the check of the whole bomb code (2026-12-31), one test each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { pictureQueue } from '../src/core/usePictureQueue.js';
import { parseWiresManual, solveWires } from '../src/modules/wires/wiresSolver.js';
import { wsParseManual, wsSolveAll, wsCountsBefore, WS_DEFAULT_MANUAL } from '../src/modules/wireseq/wireseqRules.js';
import { sameMinesBoard } from '../src/modules/mines/minesSolver.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

test('pictures pasted quickly: "every" reads each one, in order, one at a time', async () => {
  const log = [], busy = [];
  const q = pictureQueue({ every: true, onBusy: (b) => busy.push(b) });
  const read = (name, ms) => async (wanted) => { log.push(`${name} starts`); await wait(ms); if (wanted()) log.push(`${name} done`); };
  await Promise.all([q.add(read('a', 30)), q.add(read('b', 5)), q.add(read('c', 1))]);
  assert.deepEqual(log, ['a starts', 'a done', 'b starts', 'b done', 'c starts', 'c done']);
  assert.deepEqual(busy, [true, false]);
});

test('pictures pasted quickly: without "every" only the newest counts, however long the first takes', async () => {
  const log = [];
  const q = pictureQueue();
  const read = (name, ms) => async (wanted) => { await wait(ms); if (wanted()) log.push(name); };
  const first = q.add(read('old', 40));
  await wait(5);
  await Promise.all([first, q.add(read('new', 5))]);
  assert.deepEqual(log, ['new']);
});

test('CLEAR drops the pictures being read and waiting; the next one counts again', async () => {
  const log = [];
  const q = pictureQueue({ every: true });
  const read = (name) => async (wanted) => { await wait(10); if (wanted()) log.push(name); };
  const jobs = [q.add(read('a')), q.add(read('b'))];
  await wait(3);
  q.drop();
  jobs.push(q.add(read('c')));
  await Promise.all(jobs);
  assert.deepEqual(log, ['c']);
});

test('a picture that fails to read says so and does not block the next', async () => {
  const q = pictureQueue({ every: true });
  const bad = q.add(async () => { throw new Error('no'); });
  await assert.rejects(bad, /no/);
  assert.equal(await q.add(async () => 'read'), 'read');
});

test('wires: "there is a red wire" is true with two of them; "exactly one" is not', () => {
  const cut = (rule, wires) => solveWires(parseWiresManual(`4 wires:\nIf ${rule}, cut the first wire.\nOtherwise, cut the last wire.`), wires, 'AB1').cut;
  const two = ['red', 'red', 'blue', 'white'], none = ['blue', 'blue', 'blue', 'white'];
  assert.equal(cut('there is a red wire', two), 0);
  assert.equal(cut('there is a red wire', none), 3);
  assert.equal(cut('there is exactly one red wire', two), 3);
  assert.equal(cut('there is one red wire', two), 3);
});

test('wire sequences: a wire whose end is not set yet still counts for the ones after it', () => {
  const none = { c: null, d: null };
  const stages = [[{ c: 'red', d: null }, none, none], [{ c: 'red', d: 'B' }, none, none]];
  const res = wsSolveAll(stages, wsParseManual(WS_DEFAULT_MANUAL));
  assert.equal(res[0][0].state, 'empty');
  assert.equal(res[1][0].n, 2);
  assert.equal(res[1][0].state, 'skip'); // the 2nd red is cut on A only (the 1st also on B)
  assert.equal(wsCountsBefore(stages, 1).red, 1);
});

test('mines: a board played on is the same one, a new bomb\'s is not', () => {
  const board = (open) => Array.from({ length: 8 }, (_, r) => Array.from({ length: 10 }, (_, c) => ({ state: open[`${r},${c}`] ?? '#' })));
  const a = { '0,0': 0, '0,1': 1, '1,0': 1, '1,1': 2, '2,0': 1, '2,1': 1 };
  assert.ok(sameMinesBoard(board(a), board({ ...a, '3,3': 2, '3,4': 1 })));
  assert.ok(sameMinesBoard(board(a), board(Object.fromEntries(Object.entries(a).map(([k, n]) => [k, n + 1])))), 'a strike: every number one higher');
  assert.ok(!sameMinesBoard(board(a), board({ '6,6': 1, '6,7': 1, '7,6': 0 })));
  assert.ok(!sameMinesBoard([], board(a)));
});

test('no module drops a picture without a word while it reads another', () => {
  for (const id of readdirSync('src/modules')) {
    let src = '';
    try { src = readFileSync(`src/modules/${id}/index.jsx`, 'utf8'); } catch (e) { continue; }
    assert.ok(!/if \((?:busy|ocrBusy|loading|reading\.current)\)\s*(?:\{[^}]*)?return/.test(src), id);
    assert.ok(!/setBusy|setOcrBusy/.test(src), `${id}: use core/usePictureQueue.js`);
  }
});
