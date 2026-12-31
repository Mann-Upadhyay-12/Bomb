// The Button: checklists from real rounds (the wording changes every round)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChecklist, evaluateRules, compileClause } from '../src/modules/button/buttonSolver.js';

const M1 = `    button is blue and label says Hold: 2s
    button is white and label says Blue: 6s
    button is red and label says Detonate: 11s
    serial starts with a digit and label says Yellow: 11s
    serial digit sum is odd and label says Press: 10s
    serial has at least 2 vowels and button is red: 7s
    serial has fewer than 2 vowels and label says Blue: 4s
    there are no needy modules and label says Hold: 11s
    this is button 1 or 3 and button is blue: 8s
    Otherwise: 7s

Serial: 00CAGWM9`;
const M2 = `button is red and label says Punch: 2s
button is blue and label says Blue: 5s
button is red and label says White: 6s
module count is odd, button is red, and label says White: 4s
there are at least 2 needy modules, button is green, and label says Press: 3s
rightmost serial digit is even and button is white: 7s
serial has a vowel and button is yellow: 4s
serial has no vowels and button is blue: 9s
serial starts with a digit and label says Yellow: 11s
Otherwise: 7s
Serial: DV4B5NC5`;
const M3 = `    button is red and label says Punch: 2s
    non-needy module count is even, button is yellow, and label says Green: 10s
    serial has no vowels and button is green: 9s
    serial starts with a digit and label says Abort: 11s
    serial digit sum is odd and label says Red: 10s
    serial has fewer than 2 vowels and label says Press: 4s
    total module count is odd and label says Green: 9s
    label is a color word matching the button color: 10s
    label is a color word different from the button color: 2s
    Otherwise: 7s

Serial: FV3TDT6P`;

const solve = (text, ctx) => {
  const { rules, facts } = parseChecklist(text);
  const r = evaluateRules(rules, { serial: facts.serial, ...ctx });
  return r.match ? r.match.seconds : r.blocked ? `blocked@${r.blocked.n}` : null;
};

test('button: every line of the three real checklists is understood', () => {
  for (const m of [M1, M2, M3]) {
    const { rules } = parseChecklist(m);
    assert.equal(rules.length, 10);
    const unclear = rules.flatMap(r => r.clauses.filter(c => c.unknown).map(c => c.desc));
    assert.deepEqual(unclear, []);
  }
});

test('button: "serial starts with a digit" and "this is button 1 or 3"', () => {
  assert.equal(solve(M1, { color: 'blue', label: 'HOLD' }), 2);
  assert.equal(solve(M1, { color: 'green', label: 'YELLOW' }), 11); // 00CAGWM9 starts with a digit
  assert.equal(solve(M1, { color: 'green', label: 'PRESS' }), 10);  // digit sum 9 is odd
  assert.equal(solve(M1, { color: 'blue', label: 'TAP', needy: 1, buttonNum: 3 }), 8);
  assert.equal(solve(M1, { color: 'blue', label: 'TAP', needy: 1, buttonNum: 2 }), 7);
  assert.equal(solve(M1, { color: 'blue', label: 'TAP', needy: 1 }), 'blocked@9'); // asks which button
  assert.equal(solve(M2, { color: 'green', label: 'YELLOW', total: 6, needy: 0 }), 7); // DV4B5NC5 starts with a letter
  assert.equal(solve(M2, { color: 'blue', label: 'HOLD' }), 9);
});

test('button: label colour word matching / different from the button colour', () => {
  assert.equal(solve(M3, { color: 'red', label: 'RED' }), 10);  // rule 5 comes first (digit sum odd)
  assert.equal(solve(M3, { color: 'blue', label: 'BLUE', total: 6 }), 10);
  assert.equal(solve(M3, { color: 'blue', label: 'WHITE', total: 6 }), 2);
  assert.equal(solve(M3, { color: 'blue', label: 'HOLD', total: 6 }), 7); // not a colour word
});

test('button: other wordings', () => {
  const ok = (clause, ctx, want) => assert.equal(compileClause(clause).eval(ctx), want, clause);
  ok('serial ends with a letter', { serial: 'AB12C' }, true);
  ok('serial starts with an even digit', { serial: '4AB' }, true);
  ok('first character of the serial is a letter', { serial: '4AB' }, false);
  ok('this is the last button', { buttonNum: 3, buttonTotal: 3 }, true);
  ok('this is not button 2', { buttonNum: 2 }, false);
  ok('button is red or blue', { color: 'blue' }, true);
  ok('label says Hold or Press', { label: 'PRESS' }, true);
  ok('label is not a color word', { label: 'ABORT' }, true);
  const { rules } = parseChecklist('this is button 1, 2, or 3 and button is white: 5s');
  assert.deepEqual(rules[0].clauses.map(c => c.desc), ['button # = 1 / 2 / 3', 'button = white']);
});

test('button: serial letters compared with digits ("at least as many letters as digits")', () => {
  const ok = (clause, serial, want) => {
    const c = compileClause(clause);
    assert.ok(!c.unknown, `not understood: ${clause}`);
    assert.equal(c.eval({ serial }), want, `${clause} / ${serial}`);
  };
  ok('serial has at least as many letters as digits', 'E1ZQGHV1', true);  // 6 letters, 2 digits
  ok('serial has at least as many letters as digits', 'AB12', true);      // tie counts
  ok('serial has at least as many letters as digits', '1234AB', false);
  ok('serial has more letters than digits', 'AB12', false);
  ok('serial has fewer digits than letters', 'ABC12', true);
  ok('serial has no more digits than letters', 'AB12', true);
  ok('serial has more vowels than consonants', 'AEB1', true);
  ok('there are more odd digits than even digits in the serial', '13A2', true);
  const { rules } = parseChecklist('serial has the same number of letters and digits and button is red: 5s');
  assert.deepEqual(rules[0].clauses.map(c => c.desc), ['serial letters = digits', 'button = red']);
});

// Report 2026-11-28 ("didn't read button as yellow"): the game's yellow button is amber, hue 36–38°,
// which the old orange | yellow line at 40° called orange (answer 7s instead of 12s)
test('button: the game\'s amber yellow is yellow, a real orange stays orange', async () => {
  const { readPng } = await import('./pngDecode.js');
  const { colorBucket } = await import('../src/modules/button/buttonVision.js');
  const { data, width: W, height: H } = readPng(new URL('./fixtures/button_yellow_green.png', import.meta.url).pathname);
  const ch = data.length / (W * H);
  const tally = {};
  for (let y = 168; y < 272; y++) for (let x = 112; x < 328; x++) {
    const i = (y * W + x) * ch, b = colorBucket(data[i], data[i + 1], data[i + 2]);
    tally[b] = (tally[b] || 0) + 1;
  }
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(top, 'yellow');
  assert.equal(colorBucket(0xF0, 0x8A, 0x24), 'orange'); // the app's own orange swatch
  assert.equal(colorBucket(0xFF, 0xD7, 0x00), 'yellow');
});

// Report 2027-01-01 ("Button region too small"): the picture's centre is the hole of ABORT's O, and the
// search for the button stayed inside that letter
test('button: found whole whatever letter of the label is at the centre', async () => {
  const { readPng } = await import('./pngDecode.js');
  const { findButton } = await import('../src/modules/button/buttonVision.js');
  for (const file of ['button_yellow_abort.png', 'button_yellow_green.png']) {
    const { data, width: W, height: H } = readPng(new URL(`./fixtures/${file}`, import.meta.url).pathname);
    const r = findButton(data, W, H, data.length / (W * H));
    assert.equal(r.ok, true, file);
    const [x0, y0, x1, y1] = r.box;
    assert.ok(Math.abs(x0 - 109) < 5 && Math.abs(x1 - 331) < 5 && Math.abs(y0 - 164) < 5 && Math.abs(y1 - 276) < 5, `${file}: ${r.box}`);
    assert.equal(Object.entries(r.buckets).sort((a, b) => b[1].n - a[1].n)[0][0], 'yellow', file);
  }
  // a panel with nothing on it is still refused
  const empty = new Uint8Array(100 * 100 * 3).fill(32);
  assert.equal(findButton(empty, 100, 100, 3).ok, false);
});

test('button: the checklist of that report (QS16TJYR): a yellow ABORT', () => {
  const { rules } = parseChecklist(`button is blue and label says Punch: 2s
there are at least 2 needy modules, button is yellow, and label says White: 3s
non-needy module count is odd, button is blue, and label says Detonate: 5s
serial has at least as many letters as digits and label says Yellow: 8s
serial digit sum is odd and label says White: 10s
serial has at least 2 vowels and button is blue: 7s
label is a color word different from the button color: 2s
Otherwise: 7s

Strikes: Add 2s to the wait for each strike.`);
  assert.equal(rules.length, 8);
  assert.equal(evaluateRules(rules, { color: 'yellow', label: 'ABORT', serial: 'QS16TJYR' }).match.seconds, 7);
});
