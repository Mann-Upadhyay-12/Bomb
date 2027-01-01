// Heist's Map tab: the picture of the three buildings (mapSelection.js) and which floor a screenshot shows (mapFloors.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasSelectionShape, readSelection, drawOutline, GRID_W, GRID_H } from '../src/heist/mapSelection.js';
import { MAP_W, MAP_H, newTrack, readFrame, findFloor, mergeFrame } from '../src/heist/mapFloors.js';
import { ventOpenings, addDucts } from '../src/heist/ventPath.js';
import { pictureSource, addPicture } from '../src/heist/buildingPictures.js';
import { fakeCanvas, pngCanvas } from './helpers/fakeCanvas.js';

const fixture = name => pngCanvas(new URL(`./fixtures/heist_${name}.png`, import.meta.url).pathname);
const buildings = name => { const c = fixture('buildings_' + name); return readSelection(c, c.width, c.height, fakeCanvas); };
const shot = name => readFrame(fixture('floor_' + name));
const [fairmont, goldhaven, redstone] = [buildings('fairmont')[0], buildings('goldhaven')[0], buildings('redstone')[2]];

// Groups of joined tiles with this value; `edge` = the group touches the side of the grid.
function areas(mask, value) {
  const seen = new Set(), out = [];
  mask.forEach((v, start) => {
    if (v !== value || seen.has(start)) return;
    const todo = [start]; seen.add(start);
    let edge = false;
    for (const k of todo) {
      const x = k % GRID_W, y = (k - x) / GRID_W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy, n = Y * GRID_W + X;
        if (X < 0 || Y < 0 || X >= GRID_W || Y >= GRID_H) edge = true;
        else if (mask[n] === value && !seen.has(n)) { seen.add(n); todo.push(n); }
      }
    }
    out.push({ size: todo.length, edge });
  });
  return out;
}

// A run of screenshots, each put on the floor findFloor names, as the Map tab does.
function run(building, floors = building ? building.floors : 5) {
  const slots = Array.from({ length: floors }, () => ({ canvas: fakeCanvas(MAP_W, MAP_H), track: newTrack() }));
  return {
    slots,
    add(name, open) {
      const frame = shot(name), { floor, how, obs } = findFloor(frame, slots.map(s => s.track), building, open - 1);
      slots[floor].track = mergeFrame(slots[floor].canvas, frame, slots[floor].track, obs);
      return `${floor + 1} ${how}`;
    }
  };
}

test('building picture: names, floors, modifiers, guards, wealth, time, lives', () => {
  const read = name => buildings(name).map(b => [b.name, b.floors, b.guards, b.wealth, b.minutes, b.lives, b.difficulty,
    (b.blackout ? 'B' : '') + (b.concrete ? 'C' : '')].join(' '));
  assert.deepEqual(read('fairmont'), ['Fairmont Bank 4 14 10 9 4 2 C', 'Brighton Bank 3 6 2 15 4 2 ', 'Blackwater Museum 4 21 37 6 2 4 ']);
  assert.deepEqual(read('goldhaven'), ['Goldhaven Museum 4 12 47 9 2 4 C', 'Goldleaf Museum 3 9 21 6 2 4 ', 'Lakeshore Bank 3 6 1 14 4 2 ']);
  assert.deepEqual(read('redstone'), ['Blackwater Bank 3 10 22 8 2 4 ', 'Stonehaven Bank 3 6 1 14 4 2 ', 'Redstone Bank 4 10 50 8 3 3 BC']);
});

test('two building pictures of one message are six buildings, whichever comes first', () => {
  // the ids of 2026-12-27, and of the message before
  const link = (n, id) => `https://cdn.discordapp.com/attachments/1505680772626120914/${id}/heist-maps-${n}.png?ex=1`;
  const pic = (name, source, read = 0) => ({ buildings: buildings(name), ...source, read });
  const first = pic('redstone', pictureSource(['heist-maps-0.png'], '1586798848498470982'));
  const second = pic('fairmont', pictureSource([link(1, '1586798848830087460'), 'Image']));
  assert.deepEqual([first.page, second.page, second.posted - first.posted], [0, 1, 79]);
  const names = ps => ps.flatMap(p => p.buildings.map(b => b.name));
  const six = ['Blackwater Bank', 'Stonehaven Bank', 'Redstone Bank', 'Fairmont Bank', 'Brighton Bank', 'Blackwater Museum'];
  assert.deepEqual(names(addPicture([first], second, true)), six);
  assert.deepEqual(names(addPicture([second], first)), six);
  const both = addPicture([first], second);
  assert.equal(addPicture(both, pic('fairmont', second)), both); // the same picture again keeps the picked building
  const later = pic('goldhaven', pictureSource(['heist-maps-1.png'], '1586806390062583828'));
  assert.deepEqual(addPicture([first], later), [later]);
  assert.deepEqual(addPicture(both, later), [later]);
});

test('building pictures pasted without a link: together within 5 minutes, before the first map screenshot', () => {
  const pic = (name, read, text = 'image.png') => ({ buildings: buildings(name), ...pictureSource([text, undefined]), read });
  const first = pic('redstone', 0), second = pic('fairmont', 60000);
  assert.deepEqual([first.page, first.posted], [null, 0]);
  assert.deepEqual(addPicture([first], second), [first, second]);
  assert.deepEqual(addPicture([first], second, true), [second]);
  assert.equal(addPicture([first], pic('fairmont', 10 * 60000)).length, 1);
  assert.equal(addPicture([pic('redstone', 0, 'heist-maps-0.png')], pic('fairmont', 1000, 'heist-maps-0 (1).png')).length, 1); // two heists
});

test('the page keeps the elements the extension and the userscript find it by', () => {
  const html = readFileSync(new URL('../src/heist/heistMarkup.html', import.meta.url), 'utf8');
  for (const id of ['modeSub', 'rawInput']) assert.ok(html.includes(`id="${id}"`), id);
});

test('one outline per floor, the same tiles as the real floor', () => {
  for (const [b, name, floor] of [[fairmont, 'fairmont_1_1', 0], [goldhaven, 'goldhaven_1_1', 0], [goldhaven, 'goldhaven_2_1', 1]]) {
    assert.equal(b.outlines.length, b.floors);
    const { visible } = shot(name);
    const wrong = visible.reduce((n, v, k) => n + (v !== b.outlines[floor][k]), 0);
    assert.ok(wrong <= 6, `${name}: ${wrong} of ${visible.length} tiles differ`);
  }
});

test('courtyard is a hole; museum wings are joined on floor 1 only', () => {
  assert.equal(areas(fairmont.outlines[0], 0).filter(a => !a.edge).length, 1);
  assert.equal(areas(goldhaven.outlines[0], 1).length, 1);
  assert.equal(areas(goldhaven.outlines[1], 1).length, 2);
});

test('other pictures are not taken for the building picture', () => {
  assert.equal(hasSelectionShape(1500, 739), true);
  assert.equal(hasSelectionShape(468, 360), false); // map screenshot
  assert.equal(hasSelectionShape(720, 200), false); // puzzle strip
  const floor = fixture('floor_fairmont_1_1');
  assert.equal(readSelection(floor, floor.width, floor.height, fakeCanvas), null);
  const blank = fakeCanvas(1024, 476); // right shape, nothing on it
  assert.equal(readSelection(blank, 1024, 476, fakeCanvas), null);
});

test('the outline is drawn on the tiles of a map screenshot', () => {
  const filled = [], ctx = { fillRect: (...r) => filled.push(r) };
  for (const f of ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'stroke']) ctx[f] = () => {};
  const mask = new Uint8Array(GRID_W * GRID_H); mask[0] = mask[GRID_W * GRID_H - 1] = 1;
  drawOutline(ctx, mask, 468, 360);
  assert.deepEqual(filled, [[18, 18, 18, 18], [432, 324, 18, 18]]);
});

test('museum: screenshots find their floor, whatever slot is open', () => {
  const r = run(goldhaven);
  assert.equal(r.add('goldhaven_1_1', 1), '1 match'); // only floor 1 has joined wings
  assert.equal(r.add('goldhaven_1_2', 3), '1 match');
  assert.equal(r.add('goldhaven_2_1', 1), '2 guess'); // can't be floor 1; floors 2–4 look alike so far
});

test('bank: unsure at first → the open slot; seen before → its floor', () => {
  const r = run(fairmont);
  assert.equal(r.add('fairmont_1_1', 1), '1 here');
  assert.equal(r.add('fairmont_1_2', 3), '1 match');
});

test('blackout: small views stay on the open slot until one is recognised', () => {
  const r = run(redstone);
  for (const n of [1, 2, 3, 4]) assert.match(r.add('redstone_1_' + n, 1), /^1 /);
  assert.equal(r.add('redstone_1_2', 2), '1 match');
});

test('no building picked: only floors seen before are recognised', () => {
  const r = run(null);
  assert.equal(r.add('goldhaven_1_1', 1), '1 here');
  assert.equal(r.add('goldhaven_2_1', 2), '2 here');
  assert.equal(r.add('goldhaven_1_2', 4), '1 match');
});

test('a map of another building stays on the open slot and says it does not fit', () => {
  assert.equal(run(fairmont).add('goldhaven_2_1', 3), '3 nofit');
});

test('merging: old player dots go, the latest position is kept, undo can go back', () => {
  const r = run(redstone), slot = r.slots[0];
  r.add('redstone_1_1', 1);
  const before = slot.track, copy = structuredClone(before);
  r.add('redstone_1_3', 1);
  assert.deepEqual(before, copy); // undo keeps the old track, so merging must not change it
  assert.equal(readFrame(slot.canvas).players, 0);
  assert.deepEqual(slot.track.player, shot('redstone_1_3').player);
  const lit = t => t.seen.filter(Boolean).length;
  assert.ok(lit(slot.track) > lit(before));
});

test('Color Text knows ancient, bell and fossil', () => {
  const src = readFileSync(new URL('../src/heist/heistCore.js', import.meta.url), 'utf8');
  const words = JSON.parse(src.match(/const CO_VOCAB = (\[.*?\]);/)[1]);
  for (const w of ['ancient', 'bell', 'fossil']) assert.ok(words.includes(w), w);
  assert.equal(new Set(words).size, words.length);
});

test('vent openings on a floor map are found, at their tiles', () => {
  const at = (x, y) => y * GRID_W + x;
  const open = (building, name) => { const r = run(building); const slot = Number(r.add(name, 1)[0]) - 1; return ventOpenings(r.slots[slot].track); };
  assert.deepEqual(open(goldhaven, 'goldhaven_1_2'), [at(15, 6), at(14, 15)]);
  assert.deepEqual(open(fairmont, 'fairmont_1_2'), [at(9, 10)]);
  assert.deepEqual(open(fairmont, 'fairmont_1_1'), []);
  assert.deepEqual(ventOpenings(newTrack()), []);
});

// No real vent map yet (2027-01-01): one-tile-wide corridors of a blackout stand in for ducts
test('ducts are collected from narrow pictures; rooms and whole floors add nothing', () => {
  const size = d => (d ? d.reduce((n, v) => n + v, 0) : 0);
  const a = addDucts(undefined, shot('redstone_1_4')), b = addDucts(a, shot('redstone_1_3'));
  assert.ok(size(a) >= 8 && size(b) > size(a), `${size(a)}, ${size(b)}`);
  for (const name of ['goldhaven_1_1', 'goldhaven_1_2', 'fairmont_1_2', 'redstone_1_1']) assert.equal(addDucts(a, shot(name)), a, name);
});
