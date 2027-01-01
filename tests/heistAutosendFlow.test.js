import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The whole way from "Discord downloaded a picture" to the clipboard, with a pretend browser, app and OCR.
const dir = new URL('../extension/heist-autosend/', import.meta.url);
const src = ['rules.js', 'background.js'].map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');

/**
 * answer: what the app says; screen: the OCR'd text above the picture; page: the message's text in Discord (none = not
 * found, so the screen is read) → { copied, reads, shots, sent, notes, run }
 */
async function play(name, answer, screen, { failFirst = false, page = null } = {}) {
  let onImage, onAsk, fetched = 0, copied = null, reads = 0, shots = 0, sent = null;
  const notes = [], store = {}, on = { addListener() {} };
  let done; const finished = new Promise(r => { done = r; });
  const { parseInstruction } = new Function('module', src.split('// Heist auto-send — background script.')[0] + '\nreturn { parseInstruction };')(undefined);
  const browser = {
    browserAction: { setBadgeText() {}, setBadgeBackgroundColor() {}, setTitle() {} },
    storage: { onChanged: on, local: { get: async () => ({ ...store }), set: async v => { Object.assign(store, v); if (v.log || v.skipped) done(); } } },
    notifications: { create: async n => { notes.push(n.title); }, onClicked: on },
    webRequest: { onBeforeRequest: { addListener: f => { onAsk = f; } }, onCompleted: { addListener: f => { onImage = f; } } },
    tabs: {
      onRemoved: on, get: async () => ({ active: true, windowId: 1, width: 900 }), captureVisibleTab: async () => { shots++; return 'data:,'; },
      query: async () => [{ id: 7, url: 'http://localhost/#play=heist' }], executeScript: async () => {},
      sendMessage: async (_id, m) => {
        if (m.type === 'ping') return { ready: true };
        if (m.type === 'puzzle-text') return page && { message: page, text: page };
        sent = { mode: m.mode, slot: m.slot, ...(m.vent == null ? {} : { vent: m.vent }) };
        return { ok: true, needsReview: false, ...answer };
      }
    },
    runtime: {
      onMessage: on, getURL: p => p,
      sendMessage: async m => {
        if (m.type === 'copy') { copied = m.text; return { ok: true }; }
        reads++;
        return { text: screen, rule: parseInstruction(screen, m.opts.want), mention: '', found: true };
      }
    }
  };
  const fetch = async () => ({ ok: !(++fetched === 1 && failFirst), status: 503, blob: async () => new Blob(['x'], { type: 'image/png' }) });
  new Function('module', 'browser', 'chrome', 'document', 'fetch', 'console', 'setInterval', src)(undefined, browser, undefined, undefined, fetch, { log() {} }, () => 1);
  await new Promise(r => setTimeout(r, 10));
  const id = BigInt(Date.now() - 1420070400000) << 22n;
  const request = { tabId: 1, url: `https://media.discordapp.net/attachments/1/${id}/${name}?width=400` };
  onAsk(request);
  const early = fetched; // downloads started before Discord had its own
  await new Promise(r => setTimeout(r, 5));
  onImage(request);
  await finished;
  await new Promise(r => setTimeout(r, 5));
  return { copied, reads, shots, sent, notes, early, fetched, run: (store.log || [])[0], skipped: (store.skipped || [])[0] };
}

// texts as read on 2026-12-27
const LEFT4 = '@sTERBEN, shift every letter 4 to the left in the alphabet (A wraps\nto Z) and reply with the new letters (round 1/3) in 11 seconds. Get 3\ncorrect in a row to cut camera power on this floor.';

for (const name of ['vanguard-sort.png', 'vanguard-braille.png', 'gunner-shoot.png']) {
  test(`Caesar posted as ${name} is copied`, async () => {
    const r = await play(name, { kind: 'caesar', text: 'BXHJBN', letters: 'BXHJBN' }, LEFT4);
    assert.equal(r.copied, 'XTDFXJ');
  });
}

test('Sort still follows its instruction', async () => {
  const sort = { kind: 'sort', text: '-9 58 80', sorted: { asc: '-9 58 80', desc: '80 58 -9' } };
  assert.equal((await play('vanguard-sort.png', sort, '@A, sort the numbers Descending in 9 seconds.')).copied, '80 58 -9');
  assert.equal((await play('vanguard-sort.png', sort, LEFT4)).copied, null); // another puzzle's instruction
});

test("with the message's text no screenshot is taken, and the app is told which puzzle it is", async () => {
  const caesar = { kind: 'caesar', text: 'BXHJBN', letters: 'BXHJBN' };
  for (const name of ['vanguard-sort.png', 'vanguard-braille.png', 'gunner-shoot.png']) {
    const r = await play(name, caesar, '', { page: 'Utility Breaker ' + LEFT4 });
    assert.deepEqual([r.copied, r.reads, r.shots, r.sent.mode], ['XTDFXJ', 0, 0, 'caesar']);
    assert.deepEqual(r.notes, ['Heist: copied ✓']);
  }
  const words = { kind: 'words', text: 'x', words: { normalLR: 'one two', evenRL: 'two' } };
  const glass = '@A, shatter the glass. Ignore odd-valued digits. Spell only the even-valued digits as words, from right to left.';
  assert.equal((await play('gunner-shoot.png', words, '', { page: glass })).copied, 'two');
});

test("the message asks for something else than the app found: nothing is copied, and the screen isn't asked", async () => {
  const r = await play('vanguard-sort.png', { kind: 'sort', text: '1 2', sorted: { asc: '1 2', desc: '2 1' } }, 'sort the numbers Descending', { page: LEFT4 });
  assert.deepEqual([r.copied, r.reads, r.notes], [null, 0, ['Heist: check the app']]);
});

test('maps and the three buildings go to the app by themselves, blackout or not', async () => {
  const title = 'Heist Map: Briarwood Museum (Floor 1/3)Police arrives in 8 minutes', map = { map: true, text: '' };
  const dark = await play('heist-map.webp', map, '', { page: title + 'Blackout (1.5× rewards)' });
  assert.deepEqual([dark.sent.slot, dark.notes, dark.shots], [1, [], 0]);
  const lit = await play('heist-map.webp', map, '', { page: title });
  assert.deepEqual([lit.sent.slot, lit.notes, lit.shots], [1, [], 0]);
  for (const name of ['heist-maps-0.png', 'heist-maps-1.png']) {
    const r = await play(name, map, '');
    assert.deepEqual([r.sent, r.notes, r.shots, r.reads], [{ mode: '', slot: 0 }, [], 0, 0]);
  }
});

test('the title says whether it is a vent map or the floor, and the app is told', async () => {
  const map = { map: true, text: '' }, go = title => play('heist-map.webp', map, '', { page: title + 'Blackout (1.5× rewards)' });
  assert.deepEqual((await go('💨 Vent Map: Oakridge Bank (Floor 1/4)')).sent, { mode: '', slot: 1, vent: true });
  assert.deepEqual((await go('🗺️ Heist Map: Oakridge Bank (Floor 2/4)')).sent, { mode: '', slot: 2, vent: false });
});

test('map: to the slot of its floor, without a notification', async () => {
  const map = { map: true, text: '' };
  const r = await play('heist-map.webp', map, '', { page: 'Heist Map: Crownstone Bank (Floor 2/3)' });
  assert.deepEqual([r.sent.slot, r.reads, r.notes, r.copied], [2, 0, [], null]);
  assert.equal(r.run.result, 'Heist: map screenshot added');
  const none = await play('heist-map.webp', { ok: false, error: 'no' }, '', { page: 'map' });
  assert.deepEqual([none.sent.slot, none.notes], [0, []]);
});

test('Chinese and Braille are copied without reading the screen', async () => {
  for (const [name, kind, text] of [['vanguard-sort.png', 'chinese', '38500'], ['vanguard-braille.png', 'braille', 'QDK']]) {
    const r = await play(name, { kind, text }, '');
    assert.deepEqual([r.copied, r.reads], [text, 0]);
  }
});

test('the download starts when Discord asks for the picture, once; a failed one is tried again', async () => {
  const braille = { kind: 'braille', text: 'QDK' };
  const r = await play('vanguard-braille.png', braille, '');
  assert.deepEqual([r.copied, r.early, r.fetched], ['QDK', 1, 1]);
  const again = await play('vanguard-braille.png', braille, '', { failFirst: true });
  assert.deepEqual([again.copied, again.fetched], ['QDK', 2]);
});

test('an old picture (scrolling up) is not downloaded', async () => {
  let onAsk, fetched = 0;
  const on = { addListener() {} }, none = async () => ({});
  const browser = { browserAction: { setBadgeText() {}, setBadgeBackgroundColor() {}, setTitle() {} }, storage: { onChanged: on, local: { get: none, set: none } },
    notifications: { onClicked: on }, webRequest: { onBeforeRequest: { addListener: f => { onAsk = f; } }, onCompleted: on }, tabs: { onRemoved: on, query: async () => [] }, runtime: { onMessage: on } };
  new Function('module', 'browser', 'chrome', 'document', 'fetch', 'console', src)(undefined, browser, undefined, undefined, async () => { fetched++; }, { log() {} });
  const id = BigInt(Date.now() - 5 * 60 * 1000 - 1420070400000) << 22n;
  onAsk({ tabId: 1, url: `https://cdn.discordapp.com/attachments/1/${id}/locksmith-morse.png` });
  assert.equal(fetched, 0);
});
