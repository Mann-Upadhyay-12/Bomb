// The room you're in ("colab mode", docs/rooms-plan.md): joining, leaving, the live channel and the
// room's state. What the room shares is handled by roomSync.js (manuals, lists) and roomCards.js
// (module pictures, counts, CLEAR); they plug in here with roomPart().
//
// Live updates come from Supabase Realtime, on the room's secret topic (plus presence: who's online and
// the module each one has open). A change goes two ways at once (roomWrite):
//   - the fast way: this app sends it on the live channel itself, so teammates get it from the nearest
//     Realtime server without a trip to the site's server (Tokyo) first;
//   - the sure way: the site's server checks it, saves it (reloads, late joiners) and sends it too.
// Both copies carry the same message id (mid), and each app applies a change once. Without a live
// connection the app reads /api/room?action=state every few seconds instead.
import { useSyncExternalStore } from 'react';
import { roomKeyKept, normCode } from './roomKeys.js';
import { linkMeasured, changeArrived, resetRoomTiming, onOurClock } from './roomTiming.js';
import { createPeers, peerSupported, p2pWanted, setP2pWanted } from './roomPeer.js';

/** This page load (two tabs of one person are two tabs, one member). */
export const TAB = (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).slice(0, 18);

/** The bomb code this page runs (scripts/code-id.mjs); '' in a build without one (the dev server). */
export const CODE = typeof __CODE_ID__ === 'string' ? __CODE_ID__ : '';

const POLL_MS = 4000;
// Even with a live connection, the room is read again every 30 s (when the tab is on screen): anything
// the live channel lost (a connection that died quietly, a missed New game) is caught up within 30 s.
const CHECK_MS = 30000;
// A message sent on the live channel by an app: Realtime's free plan takes 256 KB, so a bigger one only
// goes the sure way (the server tells everyone to read it from /api/room).
// 240 KB arrived in a test, 300 KB was dropped (Supabase's free plan: 256 KB a message)
export const FAST_MAX_CHARS = 236 * 1024;
const newMid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

let S = {
  gate: null,        // why rooms can't be used yet: null (not checked) · '' (they can) · guest · waiting · blocked · expired · error
  status: 'off',     // off · joining · live · polling (no live connection: reads state every few s)
  room: null,        // roomView from the server
  online: {},        // discord id → { module, v } (v: the code their page runs, none from before 2027-01-01)
  latest: '',        // the code the site has now, asked for when the pages in the room differ (checkCode)
  error: '',         // the last thing that went wrong, said in the bar (no toasts in the bomb app)
  note: '',          // the last thing that happened ("The host ended the room")
  newGame: null,     // { game, by, at }: the last New game, for the button's "✓ NEW GAME STARTED (by …)"
  module: '',
  retrying: 0,       // writes that didn't reach the server yet and are being sent again
  peers: {},         // discord id → 'direct' | 'trying': the WebRTC links (roomPeer.js)
};
const listeners = new Set();
const set = (patch) => { S = { ...S, ...patch }; listeners.forEach((l) => l()); };

export const roomNow = () => S;
export const inRoom = () => Boolean(S.room);
export const myId = () => (S.room ? S.room.me : null);
export function useRoom() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => S);
}

/** On the website (not the offline bomb.html, not the dev server): the 👥 ROOM button shows, logged in
 *  or not. Using rooms needs a login (roomGate). */
export function roomsAvailable() {
  if (typeof window === 'undefined') return false;
  if (typeof __BOMB_ONLY__ !== 'undefined' && __BOMB_ONLY__) return false;
  return Boolean(window.__BB_SITE__ || window.__BB_ACCOUNT__);
}

/** From the page's account (scripts/lock-site.mjs): '' when rooms can be used, else why not. */
function gateOf(account) {
  if (!account) return 'guest';
  // an account without a state is from before login became optional: it was only given to allowed users
  return !account.state || account.state === 'allowed' ? '' : account.state;
}

/** The login link: Discord, then back to this very page (an invite's #…&room=CODE included). */
export function loginHref() {
  return `/api/auth/login?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
}

/** Asks the site again whether this browser may use rooms (after the owner allowed them, or a hiccup). */
export async function recheckAccess() {
  let me;
  try {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
    me = await res.json();
  } catch (e) {
    set({ gate: 'error', error: 'Can’t reach the site — check your connection.' });
    return;
  }
  if (me.state === 'guest') window.__BB_ACCOUNT__ = null;
  else window.__BB_ACCOUNT__ = { ...(window.__BB_ACCOUNT__ || {}), name: me.name || '', admin: !!me.admin, og: !!me.og, state: me.state };
  set({ gate: gateOf(window.__BB_ACCOUNT__), error: '' });
  if (S.gate === '') bootRoom();
}

/** The invite code in the address bar (#…&room=CODE), if any. */
export function pendingInvite() {
  if (typeof location === 'undefined') return '';
  return normCode(new URLSearchParams(location.hash.replace(/^#/, '')).get('room') || '') || '';
}

/** A member's name, by Discord id. */
export function nameOf(id) {
  const m = S.room && S.room.members.find((x) => x.id === id);
  return m ? m.name : 'a teammate';
}

// ── parts: roomSync.js, roomCards.js ─────────────────────────────────────────────────────────────
// { onItems(items, { first }), onMessage(msg), onNewGame(), onLeave() }
const parts = [];
export function roomPart(p) { parts.push(p); }
const each = (fn, ...a) => parts.forEach((p) => { if (p[fn]) { try { p[fn](...a); } catch (e) { console.error('Room part failed', fn, e); } } });

// ── the server ───────────────────────────────────────────────────────────────────────────────────
const SAYS = {
  'not-found': 'No open room with that code (it may have ended).',
  full: 'That room is full.',
  locked: 'The host locked that room.',
  kicked: 'You can’t join that room.',
  code: 'A room code has 6 letters / digits, like K7QX-2M.',
  login: 'Log in again to use rooms.',
  'not-allowed': 'Your access has run out.',
  'host-only': 'Only the host can do that.',
  member: 'They’re not in the room any more.',
  'no-room': 'You’re not in a room any more.',
  setup: 'Rooms aren’t set up on the site yet.',
  db: 'The site couldn’t reach its database. Try again.',
  slow: 'Too many changes at once — wait a second.',
  'too-big': 'That’s too big to share.',
  type: 'Only PNG, JPEG, WebP or GIF pictures can be shared.',
};
export const sayError = (e) => SAYS[e && e.code] || (e && e.code === 'net' ? 'Can’t reach the site — check your connection.' : `Something went wrong (${(e && (e.code || e.message)) || '?'}).`);

/** One call to /api/room. Throws an Error with .code (the server's error, or 'net'). */
let lastCall = 0; // the last request to the server (warm(): one every few minutes keeps it awake)
export async function roomApi(action, { body, form, method = 'POST', query = '', timeout = 0 } = {}) {
  let res;
  lastCall = Date.now();
  try {
    res = await fetch(`/api/room?action=${action}${query}`, {
      method,
      credentials: 'same-origin',
      headers: form || method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : form || JSON.stringify(body || {}),
      // a request that hangs is given up (and a write is sent again): it held up the writes behind it
      signal: timeout && typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined,
    });
  } catch (e) {
    throw Object.assign(new Error('net'), { code: 'net' });
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* a picture, or an empty answer */ }
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { code: data.error || `http-${res.status}`, status: res.status, data });
  return data;
}

// A write that didn't get to the server (no connection, the server busy or asleep, too many at once) is
// sent again until it gets there: after 0.5 s, 1 s, 2 s, 4 s, then every 8 s, for as long as this app is
// in that room and game. Before 2026-12-14 it was dropped: a manual pasted during a hiccup reached the
// teammates' screens (the fast way) but never the room, so a re-read or a late joiner didn't have it.
const RETRY_MS = [500, 1000, 2000, 4000, 8000];
const WRITE_TIMEOUT_MS = 20000, PICTURE_TIMEOUT_MS = 60000;
const sendAgain = (e) => Boolean(e) && (e.code === 'net' || e.code === 'db' || e.code === 'slow'
  || e.status === 408 || e.status === 429 || e.status >= 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Lanes: the writes of one value (a manual, a card's pictures) go one after another, so the server
// keeps the newest. Sent side by side, a slow earlier write could land last and the room kept the old
// text; two pictures pasted into one card at once could lose one of them.
const lanes = new Map(); // lane → { tail: Promise, gen }

/** A write that belongs to the room's current game (put, card, picture, clear). A 409 means a new game
 *  started meanwhile: catch up and drop the write.
 *  fast: the message teammates should get at once ({ t, key, value | added, … }, shaped like the
 *  server's), sent on the live channel before the server has it. Leave it out to go only the sure way.
 *  lane: writes with the same lane go in order; replace: a newer write in the lane makes one still
 *  waiting (or being sent again) unneeded (a value's newest text says it all). */
export async function roomWrite(action, fields, form = null, fast = null, { lane = null, replace = false } = {}) {
  if (!S.room) return null;
  const roomId = S.room.id, game = S.room.game;
  const kept = roomKeyKept(String((fields && fields.key) || ''));
  const mid = newMid();
  const sent = Number.isFinite(fields && fields.sent) ? fields.sent : Date.now(); // when the change was made
  heard(mid); // our own: if it comes back from the server, it's already applied here
  if (fast) sendFast({ ...fast, game, tab: TAB, from: S.room.me, at: Date.now(), sent, mid, fast: 1 });
  if (form) for (const [k, v] of Object.entries({ ...fields, game, tab: TAB, mid, sent })) form.set(k, String(v));
  const body = form ? null : { ...fields, game, tab: TAB, mid, sent };
  let l = null, gen = 0;
  if (lane) {
    l = lanes.get(lane) || { tail: Promise.resolve(), gen: 0 };
    lanes.set(lane, l);
    gen = ++l.gen;
  }
  const run = async () => {
    let failed = false;
    try {
      for (let i = 0; ; i++) {
        // nothing to do any more: left the room, a new game, or a newer value for this lane
        if (!S.room || S.room.id !== roomId || (!kept && S.room.game !== game)) return null;
        if (l && replace && l.gen !== gen) return null;
        try {
          const out = form
            ? await roomApi(action, { form, timeout: PICTURE_TIMEOUT_MS })
            : await roomApi(action, { body, timeout: WRITE_TIMEOUT_MS });
          if (failed && S.error && S.retrying <= 1) set({ error: '' });
          return out;
        } catch (e) {
          if (e.code === 'old-game' || e.code === 'no-room') { refresh(); return null; }
          if (lockedOut(e)) return null;
          if (!sendAgain(e)) { set({ error: sayError(e) }); throw e; }
          if (!failed) { failed = true; set({ retrying: S.retrying + 1 }); }
          await sleep(RETRY_MS[Math.min(i, RETRY_MS.length - 1)]);
        }
      }
    } finally {
      if (failed) set({ retrying: Math.max(0, S.retrying - 1) });
    }
  };
  if (!l) return run();
  const p = l.tail.then(run, run);
  l.tail = p.catch(() => {});
  return p;
}

/**
 * A change sent only the fast ways (direct links + live channel), with no server copy: typing, between
 * the server writes (sendSoon sends those). `fast` is shaped like roomWrite's; `sent` = when it was made.
 */
export function roomLive(fast, sent = Date.now()) {
  if (!S.room) return;
  const mid = newMid();
  heard(mid);
  sendFast({ ...fast, game: S.room.game, tab: TAB, from: S.room.me, at: Date.now(), sent, mid, fast: 1 });
}

// Typing between two server writes (sendSoon, every 300 ms): the latest value goes on the fast ways at
// most every LIVE_MS, so a teammate sees the text as it's typed rather than in 300 ms steps.
const LIVE_MS = 50;
/** `fast` = the message (as roomWrite's), `sent` = when the change was made. */
export function liveSoon(timers, key, fast, sent) {
  const t = timers.get(key);
  if (t) { t.fast = fast; t.sent = sent; t.dirty = true; return; }
  const entry = { fast, sent, dirty: false, timer: null };
  timers.set(key, entry);
  roomLive(fast, sent);
  const tick = () => {
    if (timers.get(key) !== entry) return;
    if (!entry.dirty) { timers.delete(key); return; }
    entry.dirty = false;
    roomLive(entry.fast, entry.sent);
    entry.timer = setTimeout(tick, LIVE_MS);
  };
  entry.timer = setTimeout(tick, LIVE_MS);
}
/** Drops a key's waiting send (sendSoon's or liveSoon's): a teammate's newer change came in. */
export function cancelSoon(map, key) {
  const p = map.get(key);
  if (p) { clearTimeout(p.timer); map.delete(key); }
}

// ── joining and leaving ─────────────────────────────────────────────────────────────────────────

// created: this app just made the room (it has nothing yet; roomLevel.js gives it the host's level)
function enter(data, { first, created = false }) {
  const was = S.room;
  set({ room: data.room, error: '', note: first ? '' : S.note });
  if (!was || was.topic !== data.room.topic) connect(data.room);
  each('onItems', data.items || [], { first, created });
}

export async function createRoom(size) {
  set({ status: 'joining', error: '' });
  try {
    if (S.room) await leaveQuietly();
    enter(await roomApi('create', { body: { size } }), { first: true, created: true });
  } catch (e) { if (!lockedOut(e)) set({ status: S.room ? S.status : 'off', error: sayError(e) }); }
}

export async function joinRoom(text) {
  const code = normCode(text);
  if (!code) { set({ error: SAYS.code }); return false; }
  set({ status: 'joining', error: '' });
  try {
    enter(await roomApi('join', { body: { code } }), { first: true });
    return true;
  } catch (e) {
    if (!lockedOut(e)) set({ status: S.room ? S.status : 'off', error: sayError(e) });
    return false;
  }
}

/** Reads the room again: after a reconnect, a members change, or every few s without a live channel. */
let refreshing = null;
export function refresh() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const data = await roomApi('state', { method: 'GET' });
      if (!data.room) { if (S.room) gone('You’re no longer in the room (it ended or timed out).'); return; }
      const newer = S.room && data.room.game > S.room.game;
      if (newer) startGame(data.room.game, null);
      enter(data, { first: !S.room });
    } catch (e) {
      if (!lockedOut(e) && S.room) set({ error: sayError(e) });
    } finally { refreshing = null; }
  })();
  return refreshing;
}

async function leaveQuietly() {
  try { await roomApi('leave'); } catch (e) { /* the room may be gone already */ }
  gone('');
}
export async function leaveRoom() { await leaveQuietly(); set({ note: 'You left the room.' }); }

export async function endRoom() {
  try { await roomApi('end'); gone('You ended the room.'); } catch (e) { set({ error: sayError(e) }); }
}

/** The host removes a member for good (they can't join again). */
export async function kickMember(id) {
  try {
    const data = await roomApi('kick', { body: { id } });
    if (data.room) enter({ room: data.room, items: [] }, { first: false });
    set({ note: `${nameOf(id)} was removed from the room.` });
  } catch (e) { if (!lockedOut(e)) set({ error: sayError(e) }); }
}

export async function lockRoom(locked) {
  try { await roomApi('lock', { body: { locked } }); await refresh(); } catch (e) { set({ error: sayError(e) }); }
}

/** The server says this browser can't use rooms (logged out, blocked, out of time): out of the room,
 *  and the panel says why. True when that was it. */
function lockedOut(e) {
  if (!e || (e.code !== 'login' && e.code !== 'not-allowed')) return false;
  if (e.code === 'login') window.__BB_ACCOUNT__ = null;
  else if (window.__BB_ACCOUNT__) window.__BB_ACCOUNT__ = { ...window.__BB_ACCOUNT__, state: (e.data && e.data.state) || 'blocked' };
  if (S.room) gone('');
  set({ gate: gateOf(window.__BB_ACCOUNT__), status: 'off', error: '' });
  return true;
}

function gone(note) {
  disconnect();
  peers.stop();
  resetRoomTiming();
  presence = {};
  lanes.clear();
  for (const id of Object.keys(said)) delete said[id];
  each('onLeave');
  askedFor = '';
  set({ room: null, status: 'off', online: {}, latest: '', note, error: '' });
}

// ── New game (host only) ────────────────────────────────────────────────────────────────────────
let startNewGameFn = null;
/** newGame.js hands its startNewGame here (no import cycle). */
export function setNewGameFn(fn) { startNewGameFn = fn; }

function startGame(game, by) {
  if (!S.room || game <= S.room.game) return;
  each('onNewGame', () => { if (startNewGameFn) startNewGameFn(); });
  set({ room: { ...S.room, game }, newGame: { game, by, at: Date.now() } });
}

/** The host's New game: the room's game number goes up and every member's app clears its game. */
export async function roomNewGame() {
  const data = await roomApi('new-game');
  startGame(data.game, S.room.me);
  return data.game;
}

/**
 * When a change to a shared value was made, on our clock: { t, tab }. A teammate's change carries the
 * time their app made it (`sent`, their clock; else `at`, when it was sent on); the pings tell how far
 * their clock is from ours.
 */
export function changeTime(msg) {
  const at = Number.isFinite(msg && msg.sent) ? msg.sent : msg && msg.at;
  return { t: onOurClock(msg && msg.from, at), tab: String((msg && msg.tab) || '') };
}
/** A change of this app's, made now (or at `t`, this app's clock). */
export const ownChange = (t = Date.now()) => ({ t, tab: TAB });
/** When a saved item (GET state) was changed, as changeTime gives it: the server keeps the time the app
 *  made the change (`sent`). It loses a tie to the same change applied live, so a re-read of what this
 *  app already has changes nothing. */
export const itemChange = (it) => changeTime({ from: it && it.from_id, sent: Date.parse(it && it.updated_at), tab: '' });

/**
 * Is change `a` newer than change `b` (both from changeTime / ownChange)? Every app compares the same
 * two changes, so all keep the same one (a tie: the higher tab id wins everywhere). A change with no
 * time loses to one that has one.
 * Before 2026-12-13 a teammate's change was dropped whenever this app's own change to that value was
 * still on its way to the server (up to a few s): a value typed in that window didn't show here until
 * it was typed again.
 */
export function newerChange(a, b) {
  if (!b || !Number.isFinite(b.t)) return Boolean(a);
  if (!a || !Number.isFinite(a.t)) return false;
  if (a.t !== b.t) return a.t > b.t;
  return a.tab >= b.tab; // one app's two changes in the same ms: the later one to arrive
}

/**
 * Sends a key's changes: the first at once, then at most one every `ms` (the latest), so a tap reaches
 * the room straight away and typing goes in batches. pending.has(key) stays true while more may follow
 * (a teammate's change to that key meanwhile is older than ours). send(key, value) does the write.
 */
export function sendSoon(pending, key, value, send, ms = 300) {
  const p = pending.get(key);
  if (p) { p.value = value; p.dirty = true; return; }
  const entry = { value, dirty: false, timer: null };
  pending.set(key, entry);
  const tick = () => {
    if (pending.get(key) !== entry) return;
    if (!entry.dirty) { pending.delete(key); return; }
    entry.dirty = false;
    send(key, entry.value);
    entry.timer = setTimeout(tick, ms);
  };
  send(key, value);
  entry.timer = setTimeout(tick, ms);
}

// ── the live channel ────────────────────────────────────────────────────────────────────────────
let live = null;      // { track(meta), send(payload), close() }
let pollTimer = null;
let connectSeq = 0;

// the ids of the changes this app has applied (or sent): the second copy of each is skipped
const mids = new Set();
function heard(mid) {
  mids.add(mid);
  if (mids.size > 600) mids.delete(mids.values().next().value);
}

// The timing line (roomTiming.js): a ping every 20 s while live; each teammate's app answers at once
const PING_MS = 20000;
const perf = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
let pingTimer = null;
function ping() {
  if (!live || !live.send || S.status !== 'live' || !S.room) return;
  live.send({ t: 'ping', from: S.room.me, tab: TAB, at: Date.now(), p: perf() });
  peers.hello(); // a teammate without a direct link yet (or one that failed a while ago) tries again
}
function startPinging() {
  stopPinging();
  ping();
  pingTimer = setInterval(ping, PING_MS);
  if (pingTimer && pingTimer.unref) pingTimer.unref();
}
function stopPinging() { clearInterval(pingTimer); pingTimer = null; }

// The server sleeps after a few idle minutes, and waking it adds ~0.5 s to the next save (the fast way
// doesn't wait for it, but a join, a reload or a big picture does). While in a room with the tab open:
// a tiny request when nothing went to the server for 4 minutes.
const WARM_MS = 4 * 60e3;
function warm() {
  if (!S.room || (typeof document !== 'undefined' && document.hidden) || Date.now() - lastCall < WARM_MS) return;
  lastCall = Date.now();
  fetch('/api/room?action=warm', { method: 'GET', credentials: 'same-origin', cache: 'no-store' }).catch(() => {});
}
if (typeof setInterval !== 'undefined') { const t = setInterval(warm, 60e3); if (t && t.unref) t.unref(); }

/** The fast way: on the direct links (roomPeer.js) and on the live channel (while it's connected), both:
 *  the copy that comes second is skipped (same mid). Until 2026-12-14 the live channel was skipped when
 *  every teammate had a direct link, and a link that had died without closing yet swallowed the change. */
function sendFast(payload) {
  peers.sendAll(payload);
  if (!live || !live.send || S.status !== 'live') return;
  let size = 0;
  try { size = JSON.stringify(payload).length; } catch (e) { return; }
  if (size > FAST_MAX_CHARS) return;
  live.send(payload);
}

// ── the direct links (WebRTC, roomPeer.js): a third road, on top of the live channel ──────────────
const peers = createPeers({
  tab: TAB,
  me: () => (S.room ? S.room.me : ''),
  isMember: (id) => Boolean(S.room && S.room.members.some((m) => m.id === id)),
  signal: (msg) => { if (live && live.send && S.status === 'live') live.send(msg); },
  deliver: (msg) => onMessage(msg, true),
  changed: () => set({ peers: peers.status() }),
});
export const directLinksSupported = peerSupported;
export const directLinksWanted = p2pWanted;
/** The DIRECT switch in the room panel (this device). */
export function setDirectLinks(on) {
  setP2pWanted(on);
  if (!on) peers.stop();
  else if (S.room && S.status === 'live') peers.start();
  set({ peers: peers.status() });
}

// direct: it came over a direct link (roomPeer.js), not the live channel
function onMessage(msg, direct = false) {
  if (!msg || !S.room) return;
  if (msg.t === 'rtc') { if (!direct) peers.signal(msg); return; }
  // any message from a teammate's tab: a direct link to it can be set up (only the lower tab offers)
  if (!direct && msg.tab && msg.from && msg.from !== S.room.me && (msg.t === 'ping' || msg.t === 'where')) peers.seen(msg.tab, msg.from);
  // the timing line's ping (roomTiming.js): answer a teammate's, time our own
  if (msg.t === 'ping') {
    if (msg.from !== S.room.me && live && live.send) live.send({ t: 'pong', to: msg.tab, from: S.room.me, at: Date.now(), p: msg.p });
    return;
  }
  if (msg.t === 'pong') {
    if (msg.to === TAB && Number.isFinite(msg.p)) {
      const rtt = perf() - msg.p;
      linkMeasured(msg.from, rtt, msg.at - (Date.now() - rtt / 2)); // their clock − ours
    }
    return;
  }
  // the same change from the app that made it (fast) and from the server (sure): apply the first.
  // A card's copy from the server still goes through: it has the server's picture ids, and the card
  // skips a picture it has already loaded
  if (msg.mid && mids.has(msg.mid) && msg.t !== 'card') return;
  if (msg.t === 'where') { if (msg.from !== S.room.me) heardWhere(msg); return; }
  if (msg.t === 'members') { refresh().then(() => peers.prune()); ping(); sayWhere(); return; }
  if (msg.t === 'kick') {
    // the host removed someone; the room moved to a new topic. Them: out. Everyone else: re-read the
    // room, which hands over the new topic (enter() reconnects)
    if (msg.id === S.room.me) gone('The host removed you from the room.');
    else refresh().then(() => peers.prune());
    return;
  }
  if (msg.t === 'end') { gone(msg.from === S.room.me ? 'You ended the room.' : `${nameOf(msg.from)} ended the room.`); return; }
  if (msg.t === 'new-game') { startGame(msg.game, msg.from); return; }
  // Not applied (another game, or too big to come live) → not marked as heard: its other copy can still
  // be applied once this app has caught up. Marking it first (until 2026-12-14) made the server's copy
  // look like a repeat, so a change made just after a New game this app had missed was lost.
  if (msg.game != null && msg.game !== S.room.game && !roomKeyKept(msg.key || '')) {
    if (msg.game > S.room.game) refresh(); // a New game we missed
    return;
  }
  if (msg.big) { refresh(); return; } // too big for one live message: read it from the server
  if (msg.mid) heard(msg.mid);
  if (msg.fast && msg.from !== S.room.me && msg.t !== 'card') changeArrived(msg.from, msg.at, msg.key);
  each('onMessage', msg);
}

// Who is online comes from presence. Which module each one has open also comes as a
// live message the moment it changes ('where'): presence takes at most 5 updates per 30 s, so it lags
// up to 6 s. The newer of the two wins.
let presence = {};   // discord id → { module, at } from presence
const said = {};     // discord id → { module, at } from their 'where' messages
function showOnline() {
  const out = {};
  for (const [id, p] of Object.entries(presence)) {
    const w = said[id];
    const pick = w && w.at >= (p.at || 0) ? w : p;
    out[id] = { module: pick.module || '', ...(pick.v ? { v: pick.v } : {}) };
  }
  set({ online: out });
  checkCode();
}
function online(state) {
  // presence: key = a tab; several tabs of one person show as one member
  const out = {};
  for (const metas of Object.values(state || {})) {
    for (const m of metas) {
      // (the newest tab: right after a reload the old one can still be listed)
      if (m && m.id && !(out[m.id] && out[m.id].at > (Number(m.at) || 0))) out[m.id] = { module: m.module || '', at: Number(m.at) || 0, v: codeOf(m.v) };
    }
  }
  presence = out;
  showOnline();
}
function heardWhere(msg) {
  if (!S.room.members.some((m) => m.id === msg.from) || !Number.isFinite(msg.at)) return;
  const old = said[msg.from];
  if (old && old.at > msg.at) return;
  said[msg.from] = { module: String(msg.module || '').slice(0, 20), at: msg.at, v: codeOf(msg.v) };
  if (presence[msg.from]) showOnline();
}
function sayWhere() {
  if (live && live.send && S.status === 'live' && S.room) live.send({ t: 'where', from: S.room.me, tab: TAB, module: S.module, at: Date.now(), v: CODE });
}

// ── do all pages in the room run the same code? ─────────────────────────────────────────────────
// A tab opened before an update keeps the old code until it is reloaded, and then some of what the
// teammates do doesn't show in it (scripts/code-id.mjs). Nobody is told while all pages are the same:
// an update in the middle of a bomb doesn't ask anyone to reload.
const codeOf = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,20}$/i.test(v) ? v : '');
let askedFor = ''; // the codes in the room the site was last asked about
async function checkCode() {
  if (!CODE || !S.room) return;
  const codes = Object.entries(S.online).filter(([id]) => id !== S.room.me).map(([, o]) => o.v || '-');
  const mix = codes.some((v) => v !== CODE) ? [...new Set(codes)].sort().join(' ') : '';
  if (mix === askedFor) return;
  askedFor = mix;
  if (S.latest) set({ latest: '' }); // (a page newer than what we last heard of isn't an old one)
  if (!mix) return;
  let latest = '';
  try { latest = codeOf((await (await fetch('/version.json', { cache: 'no-store' })).json()).code); } catch (e) { /* asked again below */ }
  if (askedFor !== mix) return;
  if (latest) set({ latest });
  else askedFor = ''; // the next time someone opens a module
}
/** Whose page runs old code? → { mine: bool, mates: [discord id] } */
export function oldPages(s, code = CODE) {
  const out = { mine: false, mates: [] };
  if (!code || !s.room) return out;
  const differ = Object.entries(s.online).filter(([id, o]) => id !== s.room.me && o.v !== code);
  if (!differ.length) return out;
  out.mine = Boolean(s.latest) && s.latest !== code;
  out.mates = differ.filter(([, o]) => !o.v || (s.latest && o.v !== s.latest)).map(([id]) => id);
  return out;
}

let trackTimer = null, lastTrack = 0;
function track() {
  sayWhere(); // at once, to everyone listening
  // presence allows few updates (5 per 30 s): send at most one every 6 s, the latest one
  clearTimeout(trackTimer);
  const wait = Math.max(0, lastTrack + 6000 - Date.now());
  trackTimer = setTimeout(() => {
    lastTrack = Date.now();
    if (live && S.room) live.track({ id: S.room.me, module: S.module, at: Date.now(), v: CODE });
  }, wait);
}

/** Supabase Realtime (@supabase/realtime-js, the live part of supabase-js), loaded only once someone is
 *  in a room. A test page can set window.__BB_ROOM_TRANSPORT__ (same shape) to stand in for it. */
async function realtimeTransport() {
  if (typeof window !== 'undefined' && window.__BB_ROOM_TRANSPORT__) return window.__BB_ROOM_TRANSPORT__;
  const { RealtimeClient } = await import('@supabase/realtime-js');
  return {
    connect({ url, key, topic, presenceKey, onMessage: got, onPresence, onStatus }) {
      // as supabase-js sets it up: wss://<project>.supabase.co/realtime/v1, the public key as apikey and token
      const ws = new URL('realtime/v1', url.replace(/\/*$/, '/'));
      ws.protocol = ws.protocol.replace('http', 'ws');
      const client = new RealtimeClient(ws.href, { params: { apikey: key }, accessToken: async () => key });
      const ch = client.channel(topic, { config: { presence: { key: presenceKey } } });
      ch.on('broadcast', { event: 'room' }, ({ payload }) => got(payload));
      ch.on('presence', { event: 'sync' }, () => onPresence(ch.presenceState()));
      ch.subscribe((status) => onStatus(status));
      return {
        track: (meta) => { Promise.resolve(ch.track(meta)).catch(() => {}); },
        send: (payload) => { Promise.resolve(ch.send({ type: 'broadcast', event: 'room', payload })).catch(() => {}); },
        close: () => { Promise.resolve(client.removeChannel(ch)).catch(() => {}).finally(() => Promise.resolve(client.disconnect()).catch(() => {})); },
      };
    },
  };
}

async function connect(room) {
  disconnect();
  const seq = ++connectSeq;
  startPolling(); // until the live channel says it's subscribed
  startChecking();
  if (!room.realtime) return;
  let transport;
  try { transport = await realtimeTransport(); } catch (e) { console.error('Realtime failed to load', e); return; }
  if (seq !== connectSeq) return;
  let down = false;
  live = transport.connect({
    url: room.realtime.url, key: room.realtime.key, topic: room.topic, presenceKey: TAB,
    onMessage, onPresence: online,
    onStatus: (status) => {
      if (seq !== connectSeq) return;
      if (status === 'SUBSCRIBED') {
        stopPolling();
        startPinging();
        set({ status: 'live' });
        peers.start();
        lastTrack = 0; track();
        if (down) refresh(); // messages sent while we were away are gone: read the room again
        down = false;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        down = true;
        stopPinging();
        startPolling();
      }
    },
  });
}

function disconnect() {
  stopPinging();
  peers.stop();
  connectSeq++;
  stopPolling();
  clearInterval(checkTimer); checkTimer = null;
  if (live) { live.close(); live = null; }
}

let checkTimer = null;
function startChecking() {
  clearInterval(checkTimer);
  checkTimer = setInterval(() => {
    if (!S.room || S.status !== 'live' || (typeof document !== 'undefined' && document.hidden)) return;
    refresh();
  }, CHECK_MS);
  if (checkTimer && checkTimer.unref) checkTimer.unref();
}

function startPolling() {
  if (S.room && S.status !== 'polling') set({ status: 'polling' });
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    refresh();
  }, POLL_MS);
}
function stopPolling() { clearInterval(pollTimer); pollTimer = null; }

// ── presence: the module you have open ──────────────────────────────────────────────────────────
export function setOpenModule(module) {
  if (module === S.module) return;
  set({ module });
  if (S.room) track();
}

// ── start-up ────────────────────────────────────────────────────────────────────────────────────
let booted = false;
let booting = false; // the first read of the room (after a reload) is on its way
/** Is this app about to be in a room (joining, or reading the room it was in after a reload)? What's
 *  pasted meanwhile goes to the room once it's in (roomSync.js, roomCards.js). */
export const roomExpected = () => !S.room && (booting || S.status === 'joining');
/** Once, when the app starts: an invite link (#…&room=CODE) joins; else carry on in the room you were in.
 *  Not logged in (or not allowed): nothing happens, and an invite stays in the address bar, so logging in
 *  from the room panel comes back to it and joins. */
export async function bootRoom() {
  if (booted || !roomsAvailable()) return;
  if (S.gate == null) set({ gate: gateOf(window.__BB_ACCOUNT__) });
  if (S.gate !== '') return;
  booted = true;
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const code = hash.get('room');
  booting = true;
  try {
    let joined = false;
    if (code) {
      // the code leaves the address bar, so a member can't pass the room on by accident
      hash.delete('room');
      const rest = hash.toString();
      history.replaceState(null, '', location.pathname + location.search + (rest ? `#${rest}` : ''));
      joined = await joinRoom(code);
    }
    if (!joined) await refresh();
  } finally { booting = false; }
  // (until 2026-12-14 joining from an invite link returned before this: that player's app never read
  // the room again on coming back to the tab or getting the connection back)
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { if (S.room) refresh(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && S.room) refresh(); });
  }
}

/** The host's invite line, ready for Discord. */
export function inviteLine(room) {
  const url = `${location.origin}/#play=bomb&room=${room.code}`;
  return `Join my bomb room: ${room.code} → ${url}`;
}
