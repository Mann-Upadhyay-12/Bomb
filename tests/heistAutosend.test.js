import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The extension's files are plain scripts, not modules: run them together, as the browser does.
const dir = new URL('../extension/heist-autosend/', import.meta.url);
const src = ['rules.js', 'reader.js'].map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
const X = new Function('module', src + '\nreturn { parseInstruction, findPanels, matchPanel, readPixels };')(undefined);

const caesar = (n, dir) => `@A, shift every letter ${n} to the ${dir} in the alphabet (Z wraps to A)`;

test('Caesar shift and direction, also when 1 is misread', () => {
  assert.deepEqual(X.parseInstruction(caesar(1, 'left')), { kind: 'caesar', shift: -1 });
  assert.deepEqual(X.parseInstruction(caesar(5, 'right')), { kind: 'caesar', shift: 5 });
  for (const c of ['|', ']', '!', 'l']) assert.deepEqual(X.parseInstruction(caesar(c, 'right')), { kind: 'caesar', shift: 1, guess: true });
});

test('a newer instruction that cannot be read does not fall back to the older one', () => {
  assert.equal(X.parseInstruction(caesar(4, 'right') + ' ' + caesar('?', 'left')), null);
});

test('Color Text: colour and number of words; the wanted kind wins over later text', () => {
  const t = 'Type all 2 words written in ORANGE, separated by spaces (any order).';
  assert.deepEqual(X.parseInstruction(t), { kind: 'colortext', color: 'orange', count: 2 });
  assert.equal(X.parseInstruction(t.replace('ORANGE', '0RANGE')).color, 'orange');
  assert.equal(X.parseInstruction(t + ' sort the numbers Descending', 'colortext').color, 'orange');
});

// A dark screen with white pictures; `ink` paints black blocks: [x, y, w, h] inside the picture
const W = 900, H = 900;
const paint = (d, w, x0, y0, bw, bh, v) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) d.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3); };
const picture = ink => { const d = new Uint8ClampedArray(400 * 250 * 4).fill(255); ink.forEach(b => paint(d, 400, ...b, 20)); return { data: d, width: 400, height: 250 }; };
const screen = pics => {
  const d = new Uint8ClampedArray(W * H * 4).fill(17);
  pics.forEach(([p, x, y]) => { for (let r = 0; r < p.height; r++) d.set(p.data.subarray(r * p.width * 4, (r + 1) * p.width * 4), ((y + r) * W + x) * 4); });
  return { data: d, width: W, height: H };
};
// two columns of words, five rows, like Color Text: every row of words is far less than 60 % white
const A = picture([0, 1, 2, 3, 4].flatMap(r => [[25, 20 + r * 45, 160, 28], [215, 20 + r * 45, 160, 28]]));
const B = picture([[30, 90, 60, 70], [170, 90, 40, 70], [310, 90, 60, 70]]);

test('the Color Text picture is found, whole', () => {
  assert.deepEqual(X.findPanels(screen([[A, 100, 300]]).data, W, H), [{ x0: 100, x1: 500, top: 300, bottom: 550 }]);
});

test('only the text above the downloaded picture is read', async () => {
  const shot = screen([[A, 100, 200], [B, 100, 620]]);
  const read = async r => (r.y + r.h < 210 ? caesar(3, 'left') : caesar(5, 'right'));
  assert.equal((await X.readPixels(shot, 1, { pic: A }, read)).rule.shift, -3);
  assert.equal((await X.readPixels(shot, 1, { pic: B }, read)).rule.shift, 5);
});

test('downloaded picture not on screen yet: an older puzzle is not used', async () => {
  const r = await X.readPixels(screen([[B, 100, 300]]), 1, { pic: A }, async () => caesar(4, 'right'));
  assert.equal(r.rule, null);
  assert.equal(r.other, true);
});
