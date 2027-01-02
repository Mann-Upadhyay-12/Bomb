// The fast way of a room (src/core/room/roomClient.js): a change goes on the live channel from the app
// itself, and the server's copy of it (same mid) isn't applied twice. Runs the real roomClient,
// roomSync and roomCards in Node with a stand-in live channel and server. No network.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const ME = '300000000000000001', MATE = '300000000000000002';
globalThis.__CODE_ID__ = 'code-now'; // the code this page runs (scripts/code-id.mjs)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ── stand-ins: the browser bits these files use, the live channel and /api/room ─────────────────
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
});
const live = { sent: [], deliver: null, status: null, presence: null };
globalThis.window = {
  __BB_ROOM_TRANSPORT__: {
    connect(o) {
      live.deliver = o.onMessage; live.status = o.onStatus; live.presence = o.onPresence;
      return { track() {}, send: (p) => live.sent.push(JSON.parse(JSON.stringify(p))), close() {} };
    },
  },
};
const posts = [];
// the stand-in server: `fail` makes the next matching request fail ({ action, key?, net | status, error }),
// `delay` holds an action's answer back (ms), `items` / `game` are what GET state answers
const server = { fail: [], delay: {}, items: [], game: 1 };
globalThis.fetch = async (url, init = {}) => {
  if (String(url) === '/version.json') { server.asked = (server.asked || 0) + 1; return new Response(JSON.stringify({ code: server.code }), { status: 200 }); }
  const action = /action=([a-z-]+)/.exec(String(url))[1];
  let body = null;
  if (init.body instanceof FormData) body = Object.fromEntries([...init.body.entries()].filter(([k]) => k !== 'image'));
  else if (init.body) body = JSON.parse(init.body);
  const entry = { action, body, start: Date.now() };
  posts.push(entry);
  const f = server.fail.findIndex((x) => x.action === action && (!x.key || (body && body.key === x.key)));
  if (f >= 0) {
    const x = server.fail.splice(f, 1)[0];
    if (x.net) throw new TypeError('fetch failed');
    return new Response(JSON.stringify({ error: x.error || 'db' }), { status: x.status || 503, headers: { 'Content-Type': 'application/json' } });
  }
  if (server.delay[action]) await wait(server.delay[action]);
  entry.end = Date.now();
  const room = { id: 'r1', code: 'K7QX2M', topic: 'bomb-room-test', game: server.game, size: 4, locked: false, host: ME, me: ME, members: [{ id: ME, name: 'Me' }, { id: MATE, name: 'Mate' }], realtime: { url: 'https://db.example', key: 'k' } };
  const out = action === 'create' || action === 'join' ? { room, items: [] } : action === 'state' ? { room, items: server.items } : { ok: true };
  return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

let client, shared, cards, board, timing, cardState, level;
before(async () => {
  client = await import('../src/core/room/roomClient.js');
  shared = await import('../src/core/sharedSetting.js');
  await import('../src/core/room/roomSync.js');
  cards = await import('../src/core/room/roomCards.js');
  board = await import('../src/core/room/roomBoard.js');
  timing = await import('../src/core/room/roomTiming.js');
  cardState = await import('../src/core/room/useCardState.js');
  level = await import('../src/core/room/roomLevel.js');
  await client.createRoom(4);
  for (let i = 0; i < 20 && !live.status; i++) await wait(5); // the live channel loads
  live.status('SUBSCRIBED');
  assert.equal(client.roomNow().status, 'live');
});

const msg = (fields) => ({ game: client.roomNow().room ? client.roomNow().room.game : 1, tab: 'mate-tab', from: MATE, at: Date.now(), ...fields });

test('a change goes on the live channel at once, with the same id the server gets', async () => {
  live.sent.length = 0; posts.length = 0;
  shared.setSharedSetting('bombvision_serial', 'AB3C4');
  await wait(10);
  assert.equal(live.sent.length, 1);
  const f = live.sent[0];
  assert.deepEqual({ t: f.t, key: f.key, value: f.value, fast: f.fast, from: f.from, game: f.game, tab: f.tab },
    { t: 'put', key: 'set:bombvision_serial', value: 'AB3C4', fast: 1, from: ME, game: 1, tab: client.TAB });
  const put = posts.find((p) => p.action === 'put');
  assert.equal(put.body.mid, f.mid);
  assert.ok(/^[A-Za-z0-9-]{8,40}$/.test(f.mid));
});

test('typing: the first change at once; then the fast ways every 50 ms and the server every 300 ms', async () => {
  await wait(350);
  live.sent.length = 0; posts.length = 0;
  shared.setSharedSetting('bombvision_logic_vars', 'P');
  shared.setSharedSetting('bombvision_logic_vars', 'PQ');
  shared.setSharedSetting('bombvision_logic_vars', 'PQR');
  await wait(10);
  const putsOf = () => posts.filter((p) => p.action === 'put' && p.body.key === 'set:bombvision_logic_vars').map((p) => p.body.value);
  // the first change goes both ways at once; the next one only the fast way (no server write)
  assert.deepEqual(live.sent.map((m) => m.value), ['P', 'PQ']);
  assert.deepEqual(putsOf(), ['P']);
  await wait(80);
  assert.deepEqual(live.sent.map((m) => m.value), ['P', 'PQ', 'PQR']); // the latest, 50 ms later
  await wait(280);
  assert.deepEqual(putsOf(), ['P', 'PQR']); // the server gets the latest after 300 ms
  assert.ok(live.sent.every((m) => Number.isFinite(m.sent)), 'each carries when it was made');
  const n = live.sent.length;
  await wait(330);
  assert.equal(live.sent.length, n); // nothing new: the window closed
});

test('two changes to one value: the newer one wins in both apps, whatever order they arrive in', async () => {
  // ours, made now
  shared.setSharedSetting('bombvision_echo_pairs', 'OURS');
  // a teammate's change made a second earlier arrives after it: ours is newer, it stays
  live.deliver(msg({ t: 'put', key: 'set:bombvision_echo_pairs', value: 'OLDER', mid: 'mid-bbbbbbbb-1', fast: 1, sent: Date.now() - 1000 }));
  assert.equal(shared.peekSharedSetting('bombvision_echo_pairs'), 'OURS');
  // one made after ours wins at once, even while ours is still on its way to the server
  live.deliver(msg({ t: 'put', key: 'set:bombvision_echo_pairs', value: 'NEWER', mid: 'mid-bbbbbbbb-2', fast: 1, sent: Date.now() + 5 }));
  assert.equal(shared.peekSharedSetting('bombvision_echo_pairs'), 'NEWER');
  // and ours isn't sent again after it
  live.sent.length = 0;
  await wait(350);
  assert.ok(!live.sent.some((m) => m.key === 'set:bombvision_echo_pairs'), 'no stale send after the newer change');
});

test('a teammate\'s change is applied once: the server\'s copy (same mid) is skipped, a newer one isn\'t', async () => {
  live.deliver(msg({ t: 'put', key: 'set:bombvision_wires_manual', value: 'FAST', mid: 'mid-aaaaaaaa-1', fast: 1 }));
  assert.equal(shared.peekSharedSetting('bombvision_wires_manual'), 'FAST');
  live.deliver(msg({ t: 'put', key: 'set:bombvision_wires_manual', value: 'STALE', mid: 'mid-aaaaaaaa-1' }));
  assert.equal(shared.peekSharedSetting('bombvision_wires_manual'), 'FAST');
  live.deliver(msg({ t: 'put', key: 'set:bombvision_wires_manual', value: 'NEWER', mid: 'mid-aaaaaaaa-2' }));
  assert.equal(shared.peekSharedSetting('bombvision_wires_manual'), 'NEWER');
  // an app's change for another game is dropped
  live.deliver(msg({ t: 'put', key: 'set:bombvision_wires_manual', value: 'OLD GAME', mid: 'mid-aaaaaaaa-3', fast: 1, game: 0 }));
  assert.equal(shared.peekSharedSetting('bombvision_wires_manual'), 'NEWER');
});

test('a picture that comes the fast way loads into the card once, with its bytes; a link too', async () => {
  const loads = [];
  const win = { dataset: { module: 'maze' }, querySelectorAll: () => [el] };
  const el = { closest: (sel) => (sel === '[data-module]' ? win : sel === '[data-card]' ? { dataset: { card: '0' } } : null) };
  const zone = cards.attachCardZone(el, (src, done) => { loads.push(src); done(); });

  const bytes = [137, 80, 78, 71, 1, 2, 3];
  const data = Buffer.from(bytes).toString('base64');
  const added = { id: 'entry-aaaaaaaa-1', kind: 'pic', type: 'image/png', zone: 0, from: MATE, at: Date.now() };
  live.deliver(msg({ t: 'card', key: 'card:maze:0', added: { ...added, data }, mid: 'mid-bbbbbbbb-1', fast: 1 }));
  await wait(20);
  assert.equal(loads.length, 1);
  assert.equal(loads[0].type, 'file');
  assert.deepEqual([...new Uint8Array(await loads[0].file.arrayBuffer())], bytes);

  // the server's copy: the card's whole list with the saved picture's id; nothing loads twice
  const saved = { ...added, pic: '11111111-2222-3333-4444-555555555555' };
  live.deliver(msg({ t: 'card', key: 'card:maze:0', value: { pics: [saved], cleared: 0 }, added: saved, mid: 'mid-bbbbbbbb-1' }));
  await wait(20);
  assert.equal(loads.length, 1);

  live.deliver(msg({ t: 'card', key: 'card:maze:0', added: { id: 'entry-aaaaaaaa-2', kind: 'link', url: 'https://cdn.discordapp.com/x.png', zone: 0, from: MATE, at: Date.now() }, mid: 'mid-bbbbbbbb-2', fast: 1 }));
  await wait(20);
  assert.deepEqual(loads.slice(1), [{ type: 'url', url: 'https://cdn.discordapp.com/x.png' }]);

  // not a picture or an https link: left out
  live.deliver(msg({ t: 'card', key: 'card:maze:0', added: { id: 'entry-aaaaaaaa-3', kind: 'link', url: 'http://x.example/a.png', zone: 0 }, mid: 'mid-bbbbbbbb-3', fast: 1 }));
  live.deliver(msg({ t: 'card', key: 'card:maze:0', added: { id: 'entry-aaaaaaaa-4', kind: 'pic', type: 'text/html', data, zone: 0 }, mid: 'mid-bbbbbbbb-4', fast: 1 }));
  await wait(20);
  assert.equal(loads.length, 2);
  zone.detach();
});

test('too big for one live message: only the server gets it', async () => {
  await wait(350);
  live.sent.length = 0; posts.length = 0;
  shared.setSharedSetting('bombvision_astro_stars', 'x'.repeat(client.FAST_MAX_CHARS + 10));
  await wait(10);
  assert.equal(live.sent.length, 0);
  assert.equal(posts.filter((p) => p.action === 'put').length, 1);
});

// ── the timing line (roomTiming.js) ─────────────────────────────────────────────────────────────

test('timing: a teammate\'s ping is answered; our ping\'s answer gives the round trip and their clock', async () => {
  live.sent.length = 0;
  live.deliver({ t: 'ping', from: MATE, tab: 'mate-tab', at: Date.now(), p: 1234.5 });
  assert.deepEqual(live.sent.map((m) => [m.t, m.to, m.from, m.p]), [['pong', 'mate-tab', ME, 1234.5]]);
  live.sent.length = 0;
  live.deliver({ t: 'ping', from: ME, tab: 'my-other-tab', at: Date.now(), p: 1 }); // our own other tab: no answer
  assert.equal(live.sent.length, 0);

  // their clock runs 5 s ahead of ours; the answer took 100 ms there and back
  live.deliver({ t: 'pong', to: client.TAB, from: MATE, at: Date.now() + 5000, p: performance.now() - 100 });
  const link = timing.roomTimingNow().links[MATE];
  assert.ok(Math.abs(link.rtt - 100) <= 5, String(link.rtt));
  assert.ok(Math.abs(link.offset - 5050) <= 10, String(link.offset));
  live.deliver({ t: 'pong', to: 'someone-else', from: MATE, at: Date.now(), p: performance.now() - 900 });
  assert.equal(timing.roomTimingNow().links[MATE].n, 1); // not ours: ignored

  // a tap they sent 70 ms ago (their clock) took ~70 ms to get here
  live.deliver(msg({ t: 'put', key: 'set:bombvision_knob_rules', value: 'K', mid: 'mid-cccccccc-1', fast: 1, at: Date.now() - 70 + 5050 }));
  const change = timing.roomTimingNow().change;
  assert.equal(change.from, MATE);
  assert.ok(Math.abs(change.trip - 70) <= 10, String(change.trip));
});

test('timing: a teammate\'s picture: trip, in the card, answer; one pasted here: answer', async () => {
  const win = { dataset: { module: 'mines' }, querySelectorAll: () => [el] };
  const el = { closest: (sel) => (sel === '[data-module]' ? win : sel === '[data-card]' ? { dataset: { card: '0' } } : null) };
  const zone = cards.attachCardZone(el, (src, done) => setTimeout(done, 15));
  const data = Buffer.from([137, 80, 78, 71]).toString('base64');
  live.deliver(msg({ t: 'card', key: 'card:mines:0', added: { id: 'entry-dddddddd-1', kind: 'pic', type: 'image/png', zone: 0, from: MATE, at: Date.now(), data }, mid: 'mid-dddddddd-1', fast: 1, at: Date.now() - 80 + 5050 }));
  await wait(40);
  let rec = timing.roomTimingNow().pics.find((p) => p.id === 'entry-dddddddd-1');
  assert.equal(rec.via, 'fast');
  assert.ok(Math.abs(rec.trip - 80) <= 10, String(rec.trip));
  assert.ok(rec.load >= 10, String(rec.load));
  assert.equal(rec.answer, null);
  board.noteAnswer({ module: 'mines', card: 0 }, 'p1', 'A5 C4');
  rec = timing.roomTimingNow().pics.find((p) => p.id === 'entry-dddddddd-1');
  assert.ok(rec.answer >= rec.load, `${rec.answer} ${rec.load}`);
  assert.equal(rec.done, true);

  // pasted here: the time until the card's answer changed
  zone.took({ type: 'url', url: 'https://cdn.discordapp.com/m.png' });
  await wait(25);
  board.noteAnswer({ module: 'mines', card: 0 }, 'p1', 'B2');
  const own = timing.roomTimingNow().pics[0];
  assert.equal(own.own, true);
  assert.ok(own.answer >= 20, String(own.answer));
  zone.detach();

  const lines = timing.timingLines(timing.roomTimingNow(), { me: ME, members: [ME, MATE], who: (id) => (id === MATE ? 'Yuza' : 'you'), label: (m) => (m === 'mines' ? 'Mines' : m) });
  assert.match(lines[0], /^Live link, there and back: Yuza \d+ ms$/);
  assert.match(lines[1], /^Mines #1 · pasted here · answer after \d+ ms$/);
  assert.match(lines[2], /^Mines #1 · from Yuza · fast way · trip \d+ ms · in the card after \d+ ms · answer after \d+ ms$/);
  assert.ok(lines.some((l) => /^Last tap or text from Yuza: trip \d+ ms · \d+ s ago$/.test(l)));
});

// ── shared reading (roomCards.js + useCardState.js): only the app that took a picture reads it ──────

const zoneEl = (module, card = 0) => {
  const win = { dataset: { module }, querySelectorAll: () => [el] };
  const el = { closest: (sel) => (sel === '[data-module]' ? win : sel === '[data-card]' ? { dataset: { card: String(card) } } : null) };
  return el;
};

test('shared reading: several files at once, and a paste during another, go to the room as soon as they are read', async () => {
  const zone = cards.attachCardZone(zoneEl('simons', 2), (src, done) => done(true), () => {}, { shared: true });
  const take = (n) => { const file = new File([new Uint8Array(900 + n)], `stage${n}.png`, { type: 'image/png' }); return zone.took({ type: 'file', file }, file); };
  const puts = () => live.sent.filter((m) => m.t === 'puts' && m.key === 'card:simons:2');
  live.sent.length = 0;
  const three = [take(1), take(2), take(3)];
  assert.equal(new Set(three).size, 3);
  cardState.writeCardValue('simons', 2, 'entries', ['R', 'G', 'B'], false);
  zone.readDone(three);
  await wait(10);
  assert.equal(puts().length, 1); // not 30 s later
  assert.deepEqual(puts()[0].items.map((it) => it.value), [['R', 'G', 'B'], three[2]]);
  // a second paste while the first is still read: the first one done doesn't end the second's reading
  live.sent.length = 0;
  const a = take(4), b = take(5);
  cardState.writeCardValue('simons', 2, 'entries', ['R', 'G', 'B', 'Y'], false);
  zone.readDone([a]);
  await wait(10);
  assert.equal(puts().length, 0);
  cardState.writeCardValue('simons', 2, 'entries', ['R', 'G', 'B', 'Y', 'R'], false);
  zone.readDone([b]);
  await wait(10);
  assert.deepEqual(puts().map((m) => m.items.map((it) => it.value)), [[['R', 'G', 'B', 'Y', 'R'], b]]);
  zone.detach();
});

test('shared reading: work a module shares while its picture is still being read keeps the picture’s id', async () => {
  const zone = cards.attachCardZone(zoneEl('echo', 3), (src, done) => done(true), () => {}, { shared: true });
  const file = new File([new Uint8Array(700)], 'echo.png', { type: 'image/png' });
  live.sent.length = 0;
  const id = zone.took({ type: 'file', file }, file);
  cardState.startReading('echo', 3, 'work-abc123'); // useShareWork
  cardState.writeCardValue('echo', 3, 'shot', { id: 'x', word: 'CONGA' }, false);
  cardState.endReading('echo', 3, 'work-abc123');
  zone.readDone([id]);
  await wait(10);
  // with the work's id there, the teammates' card said UPDATING for 20 s
  assert.deepEqual(live.sent.filter((m) => m.t === 'puts').map((m) => m.items[m.items.length - 1].value), [id]);
  zone.detach();
});

test('shared reading, the app that took the picture: the live channel says a picture is coming (no bytes), then the reading in one message', async () => {
  const loads = [];
  const zone = cards.attachCardZone(zoneEl('cube'), (src, done) => { loads.push(src); done(true); }, () => {}, { shared: true });
  live.sent.length = 0; posts.length = 0;
  const file = new File([new Uint8Array(2000)], 'cube.png', { type: 'image/png' });
  zone.took({ type: 'file', file }, file);
  await wait(10);
  const ann = live.sent.find((m) => m.t === 'card');
  assert.equal(ann.key, 'card:cube:0');
  assert.equal(ann.added.kind, 'pic');
  assert.equal(ann.added.data, undefined); // the picture itself goes to the server only
  assert.ok(posts.some((p) => p.action === 'picture'));

  // the module reads it: its values wait for the end of the reading …
  cardState.writeCardValue('cube', 0, 'cells', { U: ['W'], F: ['G'], R: ['R'] }, false);
  cardState.writeCardValue('cube', 0, 'solution', 'R U', false);
  cardState.writeCardValue('cube', 0, 'solution', "R U F'", false);
  await wait(10);
  assert.equal(live.sent.filter((m) => m.t === 'put' || m.t === 'puts').length, 0);
  // … then go together, with the picture's id
  zone.readDone();
  await wait(10);
  const puts = live.sent.filter((m) => m.t === 'puts');
  assert.equal(puts.length, 1);
  assert.deepEqual(puts[0].items.map((it) => [it.key, it.value]), [
    ['state:cube:0:cells', { U: ['W'], F: ['G'], R: ['R'] }],
    ['state:cube:0:solution', "R U F'"],
    ['state:cube:0:pictureRead', ann.added.id],
  ]);
  const post = posts.find((p) => p.action === 'puts');
  assert.deepEqual([post.body.module, post.body.card, post.body.items.length, post.body.mid], ['cube', 0, 3, puts[0].mid]);
  assert.equal(loads.length, 0);
  // after the reading, the module's own changes stay here again (a person's tap still goes)
  live.sent.length = 0;
  cardState.writeCardValue('cube', 0, 'solution', 'U', false);
  await wait(10);
  assert.equal(live.sent.length, 0);
  zone.detach();
});

test('shared reading, a teammate: UPDATING from the picture\'s arrival until their reading; the picture isn\'t read here', async () => {
  const loads = [];
  const zone = cards.attachCardZone(zoneEl('piano'), (src, done) => { loads.push(src); done(true); }, () => {}, { shared: true });
  const id = 'entry-pppppppp-1';
  live.deliver(msg({ t: 'card', key: 'card:piano:0', added: { id, kind: 'pic', type: 'image/png', zone: 0, from: MATE, at: Date.now() }, mid: 'mid-pppppppp-1', fast: 1 }));
  await wait(10);
  assert.equal(cards.cardUpdatingNow('piano', 0).from, MATE);
  assert.equal(loads.length, 0);
  const items = [
    { key: 'state:piano:0:notes', value: [{ pos: 0, acc: 0 }, { pos: 4, acc: 0 }] },
    { key: 'state:piano:0:placed', value: [true, true] },
    { key: 'state:piano:0:pictureRead', value: id },
  ];
  live.deliver(msg({ t: 'puts', key: 'card:piano:0', items, mid: 'mid-pppppppp-2', fast: 1 }));
  await wait(10);
  assert.equal(cards.cardUpdatingNow('piano', 0), null);
  assert.deepEqual(cardState.cardValue('piano', 0, 'notes'), [{ pos: 0, acc: 0 }, { pos: 4, acc: 0 }]);
  assert.deepEqual(cardState.cardValue('piano', 0, 'placed'), [true, true]);
  // the server's copy (same mid) changes nothing; the server's list gives the picture its id
  live.deliver(msg({ t: 'puts', key: 'card:piano:0', items, mid: 'mid-pppppppp-2' }));
  live.deliver(msg({ t: 'card', key: 'card:piano:0', value: { pics: [{ id, kind: 'pic', pic: 'pic-1', type: 'image/png', zone: 0, from: MATE }], cleared: 0 }, added: { id, kind: 'pic', pic: 'pic-1', from: MATE }, mid: 'mid-pppppppp-1' }));
  await wait(10);
  assert.equal(cards.cardUpdatingNow('piano', 0), null);
  assert.equal(loads.length, 0);
  const rec = timing.roomTimingNow().pics.find((p) => p.id === id);
  assert.ok(rec.read != null);
  zone.detach();
});

// 2027-01-02: both players run the Discord script, so both pages bring every picture
const fromDiscord = (id) => { const f = new File([new Uint8Array(500)], 'module.png', { type: 'image/png' }); f.roomId = id; return f; };

test('the same Discord picture on both pages, the teammate\'s first: it isn\'t taken again here', async () => {
  const id = 'dc-1455000000000000001', loads = [];
  const zone = cards.attachCardZone(zoneEl('memory', 1), (src, done) => { loads.push(src); done(true); }, () => {}, { shared: true });
  assert.equal(zone.has(null, fromDiscord(id)), false);
  live.deliver(msg({ t: 'card', key: 'card:memory:1', added: { id, kind: 'pic', type: 'image/png', zone: 0, from: MATE, at: Date.now() }, mid: 'mid-samepic1-1', fast: 1 }));
  await wait(10);
  assert.equal(zone.has(null, fromDiscord(id)), true);
  assert.equal(cards.cardHasPicture('memory', 1, id), true);
  assert.equal(cards.cardHasPicture('memory', 0, id), false); // the other Memory never got it
  assert.equal(zone.has(null, fromDiscord('dc-1455000000000000002')), false); // the next stage is another picture
  assert.equal(zone.has(null, new File([new Uint8Array(5)], 'x.png', { type: 'image/png' })), false); // a paste has no id: always read
  live.deliver(msg({ t: 'puts', key: 'card:memory:1', items: [{ key: 'state:memory:1:pictureRead', value: id }], mid: 'mid-samepic1-2', fast: 1 }));
  zone.detach();
});

test('the same Discord picture on both pages at once: one entry, read once, and a reading halfway isn\'t mixed with the teammate\'s', async () => {
  const id = 'dc-1455000000000000003', loads = [], file = fromDiscord(id);
  const zone = cards.attachCardZone(zoneEl('memory', 2), (src, done) => { loads.push(src); done(true); }, () => {}, { shared: true });
  posts.length = 0;
  assert.equal(zone.took({ type: 'file', file }, file), id);
  live.deliver(msg({ t: 'card', key: 'card:memory:2', added: { id, kind: 'pic', type: 'image/png', zone: 0, from: MATE, at: Date.now() }, mid: 'mid-samepic2-1', fast: 1 }));
  live.deliver(msg({ t: 'puts', key: 'card:memory:2', items: [{ key: 'state:memory:2:history', value: ['theirs'] }, { key: 'state:memory:2:pictureRead', value: id }], mid: 'mid-samepic2-2', fast: 1 }));
  await wait(10);
  assert.equal(loads.length, 0);
  assert.equal(cards.cardUpdatingNow('memory', 2), null);
  assert.equal(cardState.cardValue('memory', 2, 'history'), undefined);
  cardState.writeCardValue('memory', 2, 'history', ['mine'], false);
  zone.readDone();
  await wait(10);
  assert.deepEqual(cardState.cardValue('memory', 2, 'history'), ['mine']);
  assert.equal(posts.find((p) => p.action === 'picture').body.id, id); // the server keeps one entry per id
  zone.detach();
});

test('a card read the usual way: UPDATING until this app has read the teammate\'s picture', async () => {
  let finish;
  const zone = cards.attachCardZone(zoneEl('maze', 3), (src, done) => { finish = done; }, () => {});
  const data = Buffer.from([137, 80, 78, 71]).toString('base64');
  live.deliver(msg({ t: 'card', key: 'card:maze:3', added: { id: 'entry-mmmmmmmm-1', kind: 'pic', type: 'image/png', zone: 0, from: MATE, at: Date.now(), data }, mid: 'mid-mmmmmmmm-1', fast: 1 }));
  await wait(10);
  assert.equal(cards.cardUpdatingNow('maze', 3).from, MATE);
  finish(true);
  await wait(10);
  assert.equal(cards.cardUpdatingNow('maze', 3), null);
  zone.detach();
});

test('which module a teammate has open comes as a live message at once, and an older presence doesn\'t undo it', () => {
  live.presence({ 'mate-tab': [{ id: MATE, module: 'wires', at: Date.now() - 5000 }] });
  assert.equal(client.roomNow().online[MATE].module, 'wires');
  // an older app still sends its 💣 / 📖 tag: ignored (the tags are gone, 2026-12-14)
  live.deliver({ t: 'where', from: MATE, tab: 'mate-tab', module: 'mines', role: 'helper', at: Date.now() });
  assert.deepEqual(client.roomNow().online[MATE], { module: 'mines' });
  live.presence({ 'mate-tab': [{ id: MATE, module: 'wires', at: Date.now() - 4000 }] });
  assert.equal(client.roomNow().online[MATE].module, 'mines');
  live.deliver({ t: 'where', from: '399999999999999999', module: 'maze', at: Date.now() }); // not a member
  assert.equal(client.roomNow().online['399999999999999999'], undefined);
});

test('a page from before an update is said, and only when the pages in the room differ', async () => {
  const at = (v, t = Date.now()) => live.deliver({ t: 'where', from: MATE, tab: 'mate-tab', module: 'echo', at: t, ...(v ? { v } : {}) });
  const old = () => client.oldPages(client.roomNow());
  live.presence({ 'mate-tab': [{ id: MATE, module: 'echo', at: Date.now() - 50, v: 'code-now' }] });
  server.code = 'code-next'; server.asked = 0;
  at('code-now'); await wait(10);
  assert.deepEqual(old(), { mine: false, mates: [] }); // the same: an update meanwhile doesn't matter
  assert.equal(server.asked, 0);
  // the teammate reloaded and has the update: ours is the old one
  at('code-next'); await wait(10);
  assert.deepEqual(old(), { mine: true, mates: [] });
  for (let i = 0; i < 5; i++) at('code-next');
  await wait(10);
  assert.equal(server.asked, 1, 'asked once');
  // the other way round, and a page from before pages said their code
  server.code = 'code-now';
  at('code-before'); await wait(10);
  assert.deepEqual(old(), { mine: false, mates: [MATE] });
  at(''); await wait(10);
  assert.deepEqual(old(), { mine: false, mates: [MATE] });
  // right after their reload the old tab can still be in the presence list: the newer one counts
  live.presence({ old: [{ id: MATE, module: 'echo', at: Date.now() - 9000 }], new: [{ id: MATE, module: 'echo', at: Date.now() + 1, v: 'code-now' }] });
  await wait(10);
  assert.deepEqual(old(), { mine: false, mates: [] });
  live.presence({ new: [{ id: MATE, module: 'echo', at: Date.now() + 1, v: 'code-now' }], old: [{ id: MATE, module: 'echo', at: Date.now() - 9000 }] });
  await wait(10);
  assert.deepEqual(old(), { mine: false, mates: [] });
  // this page says its own
  client.setOpenModule('wires'); await wait(5); client.setOpenModule('echo'); await wait(5);
  assert.equal(live.sent.filter((m) => m.t === 'where').pop().v, 'code-now');
});

test('what the teammates\' pages answer for a card: the same, another, or the last stage\'s', () => {
  const rows = (a) => [{ module: 'echo', card: 0, answers: [{ member: ME, answer: 'X' }, { member: MATE, answer: a }] }];
  const where = { module: 'echo', card: 0 };
  assert.deepEqual(board.teamAnswers(rows('Tawny '), where, ME, 'TAWNY'), { same: [MATE], other: [] });
  assert.deepEqual(board.teamAnswers(rows('TAWNY'), where, ME, ''), { same: [], other: [{ member: MATE, answer: 'TAWNY' }] });
  assert.deepEqual(board.teamAnswers(rows('TAWNY'), where, ME, '', 'tawny'), { same: [], other: [] }, 'the last stage’s');
  assert.deepEqual(board.teamAnswers(rows('TAWNY'), where, ME, 'BRISK', 'BRISK').other.length, 1);
  assert.deepEqual(board.teamAnswers(rows('TAWNY'), { module: 'echo', card: 1 }, ME, ''), { same: [], other: [] });
});

test('the answers board: an answer goes at once, a quick correction 300 ms later', async () => {
  await wait(320); // an earlier test's last answer
  live.sent.length = 0;
  board.noteAnswer({ module: 'wof', card: 2 }, 'p', 'FIRST');
  await wait(10);
  assert.deepEqual(live.sent.filter((m) => m.t === 'ans').map((m) => m.value), [{ a: 'FIRST' }]);
  board.noteAnswer({ module: 'wof', card: 2 }, 'p', 'SECOND');
  await wait(10);
  assert.equal(live.sent.filter((m) => m.t === 'ans').length, 1);
  await wait(320);
  assert.deepEqual(live.sent.filter((m) => m.t === 'ans').map((m) => m.value), [{ a: 'FIRST' }, { a: 'SECOND' }]);
});

test('shared reading: no reading from the teammate (an app from before the update): this app reads the picture after 6 s', async (t) => {
  const loads = [];
  const zone = cards.attachCardZone(zoneEl('wof', 4), (src, done) => { loads.push(src); done(true); }, () => {}, { shared: true });
  const data = Buffer.from([137, 80, 78, 71]).toString('base64'); // an old app still sends the bytes
  live.deliver(msg({ t: 'card', key: 'card:wof:4', added: { id: 'entry-oooooooo-1', kind: 'pic', type: 'image/png', zone: 0, from: MATE, at: Date.now(), data }, mid: 'mid-oooooooo-1', fast: 1 }));
  await wait(20);
  assert.equal(loads.length, 0);
  assert.ok(cards.cardUpdatingNow('wof', 4));
  await wait(6100);
  assert.equal(loads.length, 1);
  assert.equal(cards.cardUpdatingNow('wof', 4), null);
  zone.detach();
});

// ── 2026-12-14: things that didn't get sent, or got lost on the way ─────────────────────────────

test('a write the server didn\'t take (no connection, busy, too many at once) is sent again until it lands, with the same id', async () => {
  await wait(350);
  posts.length = 0;
  const key = 'set:bombvision_knob_rules';
  server.fail.push({ action: 'put', key, net: true }, { action: 'put', key, status: 503, error: 'db' }, { action: 'put', key, status: 429, error: 'slow' });
  shared.setSharedSetting('bombvision_knob_rules', 'XXOXOX');
  await wait(20);
  assert.equal(client.roomNow().retrying, 1); // the room bar says it's sending it again
  await wait(500 + 1000 + 2000 + 300);
  const tries = posts.filter((p) => p.action === 'put' && p.body.key === key);
  assert.equal(tries.length, 4);
  assert.ok(tries.every((p) => p.body.mid === tries[0].body.mid && p.body.value === 'XXOXOX'));
  assert.equal(client.roomNow().retrying, 0);
});

test('one value\'s writes go in order, and a newer one replaces a write still being sent again', async () => {
  await wait(350);
  posts.length = 0;
  const key = 'set:bombvision_circuit_manual';
  server.fail.push({ action: 'put', key, status: 503 });
  shared.setSharedSetting('bombvision_circuit_manual', 'red=1'); // at once: fails
  await wait(20);
  shared.setSharedSetting('bombvision_circuit_manual', 'red=1 blue=6'); // goes 300 ms later
  await wait(1100);
  const tries = posts.filter((p) => p.action === 'put' && p.body.key === key).map((p) => p.body.value);
  assert.deepEqual(tries, ['red=1', 'red=1 blue=6']); // the old text isn't sent again after the new one
});

test('pictures pasted into one card go to the server one after another, so both are kept', async () => {
  posts.length = 0;
  server.delay.picture = 120;
  const zone = cards.attachCardZone(zoneEl('wireplace', 1), (src, done) => done());
  const big = (name) => new File([new Uint8Array(300000)], name, { type: 'image/png' }); // too big for the live channel
  const table = big('table.png'), board = big('board.png');
  zone.took({ type: 'file', file: table }, table);
  zone.took({ type: 'file', file: board }, board);
  await wait(400);
  const pics = posts.filter((p) => p.action === 'picture');
  assert.equal(pics.length, 2);
  assert.ok(pics[1].start >= pics[0].end, 'the second picture waited for the first');
  server.delay.picture = 0;
  zone.detach();
});

test('a re-read of the room doesn\'t put back an older value (a manual, a tap); a newer one it has is applied', async () => {
  const K = 'set:bombvision_hangman_words', SK = 'state:switches:0:forbidden';
  const t = Date.now(), old = new Date(t - 60000).toISOString();
  live.deliver(msg({ t: 'put', key: K, value: 'NEW LIST', mid: 'mid-rrrrrrrr-1', fast: 1, sent: t }));
  live.deliver(msg({ t: 'put', key: SK, value: ['UUD'], mid: 'mid-rrrrrrrr-2', fast: 1, sent: t }));
  assert.equal(shared.peekSharedSetting('bombvision_hangman_words'), 'NEW LIST');
  // the room is read again before the server has saved them (switching back to the tab, the 30 s check)
  server.items = [
    { key: K, value: 'OLD LIST', from_id: MATE, updated_at: old },
    { key: SK, value: [], from_id: MATE, updated_at: old },
  ];
  await client.refresh();
  assert.equal(shared.peekSharedSetting('bombvision_hangman_words'), 'NEW LIST');
  assert.deepEqual(cardState.cardValue('switches', 0, 'forbidden'), ['UUD']);
  // a change the live channel lost comes with the next read
  server.items = [{ key: K, value: 'NEWER LIST', from_id: MATE, updated_at: new Date(t + 1000).toISOString() }];
  await client.refresh();
  assert.equal(shared.peekSharedSetting('bombvision_hangman_words'), 'NEWER LIST');
  server.items = [];
});

// Report 2027-01-01: "0 RULES · PASTE THE CHECKLIST" while the browser had the room's checklist saved
test('two tabs in one room: a manual the other tab has saved already still shows in this one', () => {
  const NAME = 'bombvision_knob_rules', K = `set:${NAME}`, t = Date.now();
  live.deliver(msg({ t: 'put', key: K, value: 'OLD GAME', mid: 'mid-tabs-0000', fast: 1, sent: t }));
  assert.equal(shared.shownSharedSetting(NAME), 'OLD GAME');
  store.set(NAME, 'CAT = DOG'); // the other tab got the room's message first and saved it
  live.deliver(msg({ t: 'put', key: K, value: 'CAT = DOG', mid: 'mid-tabs-0001', fast: 1, sent: t + 1000 }));
  assert.equal(shared.shownSharedSetting(NAME), 'CAT = DOG');
  // and cleared there: it goes here too
  store.delete(NAME);
  live.deliver(msg({ t: 'put', key: K, value: null, mid: 'mid-tabs-0002', fast: 1, sent: t + 2000 }));
  assert.notEqual(shared.shownSharedSetting(NAME), 'CAT = DOG');
});

test('level: anyone\'s pick moves this app (not only the host\'s); an older pick doesn\'t', async () => {
  const A = { id: 'board-1', label: 'Board 12:00', custom: true, modules: ['Pipes', 'Wires'] };
  const B = { id: '1.2', label: '1.2', custom: false, modules: ['Wires', 'Memory', 'The Button'] };
  const t = Date.now();
  // the teammate isn't the host (the host is this app's player)
  live.deliver(msg({ t: 'put', key: 'level', value: A, mid: 'mid-llllllll-1', fast: 1, sent: t }));
  assert.deepEqual(level.roomLevelNow(), A);
  live.deliver(msg({ t: 'put', key: 'level', value: B, mid: 'mid-llllllll-2', fast: 1, sent: t - 5000 }));
  assert.deepEqual(level.roomLevelNow(), A);
  live.deliver(msg({ t: 'put', key: 'level', value: B, mid: 'mid-llllllll-3', fast: 1, sent: t + 5000 }));
  assert.deepEqual(level.roomLevelNow(), B);
});

test('a change made just after a New game this app missed: its server copy is applied once it has caught up', async () => {
  const K = 'set:bombvision_memory_manual';
  server.game = 2;
  server.items = [];
  const fast = msg({ t: 'put', key: K, value: 'STAGE 1 POSITION 2', mid: 'mid-gggggggg-1', fast: 1, game: 2, sent: Date.now() });
  live.deliver(fast); // another game: not applied, and this app reads the room
  await wait(30);
  assert.equal(client.roomNow().room.game, 2);
  live.deliver({ ...fast, fast: undefined }); // the server's copy (same id): no longer taken for a repeat
  assert.equal(shared.peekSharedSetting('bombvision_memory_manual'), 'STAGE 1 POSITION 2');
});

test('pasted while this app wasn\'t in the room (before joining, the second after a reload): sent once it\'s in, if newer', async () => {
  await client.leaveRoom();
  assert.equal(client.inRoom(), false);
  const before = Date.now();
  shared.setSharedSetting('bombvision_piano_codes', 'MINE');
  shared.setSharedSetting('bombvision_button_checklist', 'MINE TOO');
  posts.length = 0;
  // the room has an older piano table and a newer button checklist
  server.items = [
    { key: 'set:bombvision_piano_codes', value: 'ROOM OLD', from_id: MATE, updated_at: new Date(before - 60000).toISOString() },
    { key: 'set:bombvision_button_checklist', value: 'ROOM NEW', from_id: MATE, updated_at: new Date(Date.now() + 2000).toISOString() },
  ];
  await client.refresh(); // a reload: the room it's in is read
  assert.ok(client.inRoom());
  await wait(20);
  assert.equal(shared.peekSharedSetting('bombvision_piano_codes'), 'MINE');
  assert.equal(shared.peekSharedSetting('bombvision_button_checklist'), 'ROOM NEW');
  assert.deepEqual(posts.filter((p) => p.action === 'put').map((p) => [p.body.key, p.body.value]), [['set:bombvision_piano_codes', 'MINE']]);
  server.items = [];
});

test('a picture pasted while joining goes to the room once in', async () => {
  await client.leaveRoom();
  const zone = cards.attachCardZone(zoneEl('balance', 0), (src, done) => done());
  posts.length = 0;
  const joining = client.joinRoom('K7QX2M');
  assert.ok(client.roomExpected());
  const file = new File([new Uint8Array(300000)], 'b.png', { type: 'image/png' });
  zone.took({ type: 'file', file }, file);
  assert.equal(posts.filter((p) => p.action === 'picture').length, 0);
  await joining;
  await wait(30);
  assert.equal(posts.filter((p) => p.action === 'picture').length, 1);
  zone.detach();
});

// the room's timers (polling, pings, the 30 s check) stop with it
after(async () => { await client.leaveRoom(); });
