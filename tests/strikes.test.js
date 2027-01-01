// The strikes (2026-12-31): the count kept with the bomb's clock, the ✗ panel on a picture of the bomb,
// and what one or two strikes change in each module (src/core/strikeRules.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readPng } from './pngDecode.js';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { withStrikes, strikesOf, setBombStrikes, bombSecondsLeft, BOMB_CLOCK_KEY } = await import('../src/core/bombClock.js');
const { peekSharedState, setSharedState } = await import('../src/core/sharedSetting.js');
const { inspectData } = await import('../src/core/pictureCheck.js');
const { readStrikes } = await import('../src/core/level/strikeVision.js');
const R = await import('../src/core/strikeRules.js');

const fixture = (f) => { const p = readPng(new URL(`./fixtures/${f}`, import.meta.url).pathname); return { data: p.data, width: p.width, height: p.height }; };

test('strikes: set by hand with the timer stopped, waiting or running', () => {
  assert.deepEqual(withStrikes(null, 1), { strikes: 1 });
  assert.equal(withStrikes({ strikes: 2 }, 0), null);
  assert.deepEqual(withStrikes({ set: 200 }, 2), { set: 200, strikes: 2 }); // a typed time already has it off
  assert.deepEqual(withStrikes({ set: 200, strikes: 2 }, 0), { set: 200 });
  const run = { at: 0, sec: 480 };
  assert.equal(bombSecondsLeft(withStrikes(run, 1), 0), 420);
  assert.equal(bombSecondsLeft(withStrikes(run, 2), 0), 300);
  assert.equal(bombSecondsLeft(withStrikes(withStrikes(run, 2), 0), 0), 480);
  assert.equal(strikesOf(withStrikes(run, 9)), 2);
});

test('strikes: set from a picture, up or down, and only told when it changes', () => {
  setSharedState(BOMB_CLOCK_KEY, null);
  assert.equal(setBombStrikes(0), false);
  assert.equal(setBombStrikes(2), true);
  assert.deepEqual(peekSharedState(BOMB_CLOCK_KEY), { strikes: 2 });
  assert.equal(setBombStrikes(1), true);
  assert.equal(strikesOf(peekSharedState(BOMB_CLOCK_KEY)), 1);
  setSharedState(BOMB_CLOCK_KEY, null);
});

test('board picture: the ✗ panel with nothing lit is 0 strikes (real picture)', () => {
  const info = inspectData(fixture('bomb_overview_strikes0.png'));
  assert.equal(info.kind, 'board');
  assert.deepEqual(info.titles.map((t) => t.name), ['Echo', 'Wires', 'Hangman', 'Simon Says', 'Search', 'Switches']);
  assert.equal(info.timer, null);
  assert.equal(info.strikes, 0);
});

// no picture with a lit ✗ yet: the real one's dark ✗ are painted red here, with a glow around them
function lit(which, glow) {
  const im = fixture('bomb_overview_strikes0.png');
  const data = Uint8ClampedArray.from(im.data);
  for (const cx of which) for (let y = 30; y < 114; y++) for (let x = cx - 38; x < cx + 38; x++) {
    const i = (y * im.width + x) * 4;
    const mark = Math.min(1, Math.max(0, (data[i] - 11) / 31)); // how much of the ✗ is in this pixel
    const near = glow * Math.max(0, 1 - Math.hypot(x - cx, y - 72) / 45);
    [239, 68, 68].forEach((c, k) => { const base = im.data[i + k] * (1 - near) + c * near; data[i + k] = base * (1 - mark) + c * mark; });
  }
  return { ...im, data };
}
test('board picture: lit ✗ are counted, with or without a glow', () => {
  const { titles } = inspectData(fixture('bomb_overview_strikes0.png'));
  for (const glow of [0, 0.2, 0.4]) {
    assert.equal(readStrikes(lit([423], glow), titles), 1, `glow ${glow}`);
    assert.equal(readStrikes(lit([423, 501], glow), titles), 2, `glow ${glow}`);
  }
  assert.equal(inspectData(lit([423], 0.3)).strikes, 1);
});

test('board picture: no panel on it (older pictures) says nothing about strikes', () => {
  const withPanel = ['bomb_overview_9d.png', 'bomb_overview_8b.png']; // 2026-12-31, two dark ✗ · 2027-01-01, two lit ones
  assert.equal(inspectData(fixture(withPanel[1])).strikes, 2);
  assert.equal(inspectData(fixture(withPanel[0])).strikes, 0);
  for (const f of readdirSync(new URL('./fixtures/', import.meta.url)).filter((n) => /^(bomb_overview_\d|level_board_).*png$/.test(n) && !withPanel.includes(n))) {
    const info = inspectData(fixture(f));
    if (info.kind === 'board') assert.equal(info.strikes, null, f);
  }
});

test('strike rules: once per strike, or only at one', () => {
  assert.deepEqual([0, 1, 2].map(R.strikeFlips), [false, true, false]);
  assert.equal(R.stepRing(3, 1, 4), 0);
  assert.equal(R.stepRing(3, 2, 4), 1);
  assert.equal(R.nextLetter('A', 1), 'B');
  assert.equal(R.nextLetter('Z', 1), 'A');
  assert.equal(R.nextLetter('Y', 2), 'A');
  assert.equal(R.addPerStrike('3.505 MHz', 0.001, 2), '3.507 MHz');
  assert.equal(R.addPerStrike('3.600 MHz', 0.001, 0), '3.600 MHz');
  assert.equal(R.addPerStrike('5.68', 0.01, 1), '5.69');
  assert.equal(R.addPerStrike('5.99', 0.01, 1), '6.00');
  assert.equal(R.addPerStrike('7', 0.01, 1), '7.01');
  assert.equal(R.invertTurns("R U' F2"), "R' U F2");
  assert.equal(R.invertTurns(''), '');
  assert.deepEqual([0, 1, 2].map(R.powerCycleSeconds), [60, 50, 40]);
  assert.deepEqual([0, 1, 2].map(R.houseStands), [17, 18, 19]);
});

test('strike rules: a line for every module the game lists, only while it changes something', () => {
  const flips = ['battleship', 'complexwires', 'diagram', 'knob', 'logic', 'maze', 'password', 'pipes', 'queens', 'cube', 'search', 'switches', 'symbols', 'wireplace', 'wireseq'];
  const each = ['astrology', 'balance', 'blackjack', 'bluescreen', 'chess', 'circuit', 'echo', 'hangman', 'memory', 'mines', 'morse', 'piano', 'button', 'wof', 'wires'];
  for (const id of flips) assert.deepEqual([0, 1, 2].map((n) => Boolean(R.strikeNote(id, n))), [false, true, false], id);
  for (const id of each) assert.deepEqual([0, 1, 2].map((n) => Boolean(R.strikeNote(id, n))), [false, true, true], id);
});

// ── each module's answer ──────────────────────────────────────────────────────────────────────────
const M = (p) => import(`../src/modules/${p}.js`);

test('simon: the table with a row per strike count is read from its picture (real one)', async () => {
  const { siReadManual, simonStrikeRules, simonRules } = await M('simons/simonsSolver');
  const im = fixture('simon_manual_strikes.png');
  const t = siReadManual(im.data, im.width, im.height);
  assert.ok(t && t.byStrikes);
  const row = (vowel, n) => ['R', 'B', 'Y', 'G'].map((c) => simonStrikeRules(t, vowel, n)[c]).join('');
  assert.deepEqual([0, 1, 2].map((n) => row(false, n)), ['YRBG', 'YRBG', 'BGRY']);
  assert.deepEqual([0, 1, 2].map((n) => row(true, n)), ['RYBG', 'BGRY', 'GBYR']);
  // an older table still has its odd / even rows, and no row by strikes
  const old = fixture('simon_manual_a.png');
  const o = siReadManual(old.data, old.width, old.height);
  assert.ok(!o.byStrikes && simonRules(o, true).odd.R);
  assert.equal(simonStrikeRules(o, true, 1), null);
});

test('blackjack: the House draws to 18, then 19', async () => {
  const { bjAdvice, tableRows, houseEnds, handValues } = await M('blackjack/blackjackSolver');
  const say = (cards, d, stands) => bjAdvice(cards, d, stands).action;
  assert.equal(say(['10', '2'], '10', 17), 'HIT');
  assert.equal(say(['10', '6'], '10', 17), 'HIT');
  assert.equal(say(['10', '6'], '10', 18), 'STAND'); // the House busts more often now
  assert.equal(say(['A', '7'], '2', 17), 'STAND');
  assert.equal(say(['A', '7'], '2', 18), 'HIT'); // 18 no longer beats a House that stops at 17
  assert.equal(say(['A', '8'], '10', 18), 'STAND');
  assert.equal(say(['A', '8'], '10', 19), 'HIT');
  for (const stands of [17, 18, 19]) {
    for (let d = 2; d <= 11; d++) {
      const all = Object.values(houseEnds(d, stands)).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(all - 1) < 1e-9);
      assert.ok(handValues(21, false, d, stands).stand > 0.5);
    }
    // the table shows what the advice says, for every total
    for (const r of tableRows(stands)) for (let t = r.from; t <= r.to; t++) {
      if (!r.soft && (t < 12 || t > 20)) continue;
      if (r.soft && t > 20) continue;
      const hand = r.soft ? ['A', String(t - 11)] : ['10', t === 20 ? 'K' : String(t - 10)];
      if (hand.includes('1')) continue; // soft 12 / hard 11
      assert.equal(say(hand, '7', stands), r.cells[5], `${r.label} ${t} at ${stands}`);
    }
  }
});

test('cut / leave modules turn around at one strike', async () => {
  const { solveWirePlacement, SAMPLE_TABLE, SAMPLE_WIRES } = await M('wireplace/wireplaceSolver');
  const a = solveWirePlacement(SAMPLE_TABLE, SAMPLE_WIRES), b = solveWirePlacement(SAMPLE_TABLE, SAMPLE_WIRES, true);
  assert.equal(a.cut.length + b.cut.length, SAMPLE_WIRES.length);
  a.verdicts.forEach((v, i) => assert.equal(v.cut, !b.verdicts[i].cut));
  const { wsSolveAll, wsParseManual, WS_DEFAULT_MANUAL } = await M('wireseq/wireseqRules');
  const stages = [[{ c: 'red', d: 'A' }, { c: 'red', d: 'C' }, { c: null, d: null }]];
  const said = (x) => wsSolveAll(stages, wsParseManual(WS_DEFAULT_MANUAL), x)[0].map((w) => w.state);
  const [plain, turned] = [said(false), said(true)];
  assert.equal(plain[2], 'empty');
  assert.equal(turned[2], 'empty');
  for (const i of [0, 1]) assert.deepEqual([plain[i], turned[i]].sort(), ['cut', 'skip']);
});

test('who\'s on first: Step 1 uses the next position, bottom right goes to top left', async () => {
  const { solveCore } = await M('wof/wofSolver');
  const btns = ['A', 'B', 'C', 'D', 'E', 'F'];
  const rules = { posOfWord: { SAYS: 4 }, step2: Object.fromEntries(btns.map((b) => [b, [b]])) };
  assert.deepEqual([0, 1, 2].map((n) => solveCore(rules, 'SAYS', btns, n).ans), ['E', 'F', 'A']);
});

test('echo, memory, circuit, queens, switches, symbols, mines under strikes', async () => {
  const { lookupEcho, parseEchoPairs } = await M('echo/echoSolver');
  const pairs = parseEchoPairs('AAA → ONE\nBBB → TWO\nCCC → THREE');
  assert.deepEqual([0, 1, 2].map((n) => lookupEcho(pairs, 'CCC', n).to), ['THREE', 'ONE', 'TWO']);
  const { movePress } = await M('memory/memorySolver');
  assert.deepEqual([0, 1, 2].map((n) => { const r = movePress({ pos: 3, label: 2 }, [4, 1, 2, 3], n); return [r.pos, r.label]; }), [[3, 2], [4, 3], [1, 4]]);
  const { addOhms } = await M('circuit/circuitSolver');
  assert.equal(addOhms('7', 2), '9');
  assert.equal(addOhms('20/3', 1), '23/3');
  const { queenSquare } = await M('queens/queensSolver');
  assert.deepEqual([queenSquare(0, 2), queenSquare(0, 2, true), queenSquare(7, 0, true)], ['C1', 'C8', 'A1']);
  const { swFlip } = await M('switches/switchesSolver');
  assert.equal(swFlip('UDDUU'), 'DUUDD');
  const { pressOrder } = await M('symbols/pressOrder');
  const keys = [{ n: 1, c: 2 }, { n: 2, c: 5 }, { n: 3, c: 2 }, { n: 4, c: 1 }];
  assert.deepEqual(pressOrder(keys).map((k) => k.n), [2, 1, 3, 4]);
  assert.deepEqual(pressOrder(keys, true).map((k) => k.n), [4, 1, 3, 2]);
});

test('mines: numbers one too high give the same answer as the right ones', async () => {
  const { solveMinesGrid } = await M('mines/minesSolver');
  // the top row open with one mine under its first square
  const cells = (high) => Array.from({ length: 8 }, (_, r) => Array.from({ length: 10 }, (_, c) => ({ r, c, name: `${r},${c}`, state: r === 0 ? (c < 2 ? 1 : 0) + high : '#' })));
  const base = solveMinesGrid(cells(0), {}), up = solveMinesGrid(cells(1), { tooHigh: 1 });
  assert.ok(base.mineList.length === 1 && base.safeList.length > 0);
  assert.deepEqual(up.safeList, base.safeList);
  assert.deepEqual(up.mineList, base.mineList);
});
