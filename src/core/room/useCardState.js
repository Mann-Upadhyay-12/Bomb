// Layer 4 of a room (docs/rooms-plan.md): what's typed or tapped inside a module card. Hangman's guessed
// letters, Complex Wires' switches, Battleship's shots … live in each module's own state, so a module
// opts in input by input: useState(x) → useCardState('name', x).
//
// Solo: exactly useState. In a room: the value is the room's (state:<module>:<card>:<name>), so a letter
// tapped on one phone shows on every teammate's copy of that card. A change is sent at once (typing:
// at most every 300 ms, the latest), and a teammate's change is applied without being sent back. A card's CLEAR drops
// the card's values (the card starts over everywhere); New game drops them all.
//
// Only a change made by a person is sent: one made while a tap, a click, typing or a paste is being
// handled. A change a module makes by itself (reacting to the serial …) shows in this app but isn't
// sent: every teammate's app makes the same change.
//
// A card whose reading is shared (<Dropzone shareReading>, roomCards.js): the app that took the picture
// is the only one that reads it. Everything its card changes while reading it is collected and goes to
// the room in one write, with `pictureRead` = the picture's id, when the reading is done; the
// teammates' apps never read that picture, they take these values (and show the picture last). A
// module keeps what it reads from a picture (the grid, the notes, the words) in useCardState for this.
//
// The value has to be plain data (JSON): an array, not a Set. Leave purely visual state (which panel is
// open, hover) as useState. Best for inputs only a person sets (Battleship's shots, Piano's key, the
// Diagram switch); an input a picture also sets still works, but a late joiner sees what the pictures
// gave until someone taps again.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRoomCardId } from './roomCardContext.js';
import { roomPart, roomWrite, inRoom, TAB, sendSoon, liveSoon, cancelSoon, changeTime, ownChange, newerChange, itemChange } from './roomClient.js';
import { stateKey, stateNameOk, stateOf, READ_NAME, MAX_PUTS } from './roomKeys.js';
import { setCardStateHooks, lastPictureAt } from './roomCards.js';

const DEBOUNCE_MS = 300;

// ── is a person doing this? ─────────────────────────────────────────────────────────────────────
// True while a user input event is being handled (set in the capture phase, before any handler, and
// cleared once the event's task is done). A picture read after an await, or an effect reacting to the
// room, runs later and isn't a person's change. On window, not document: a module's own window
// listener (a text manual pasted in air, core/airPaste.js) stops the event before it reaches the
// document, and this one is added first (at import), so it still runs before it.
let userTurn = false;
let userTimer = null;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const mark = () => {
    userTurn = true;
    clearTimeout(userTimer);
    userTimer = setTimeout(() => { userTurn = false; }, 0);
  };
  for (const type of ['click', 'input', 'change', 'keydown', 'keyup', 'paste', 'drop', 'submit',
    'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'contextmenu']) {
    window.addEventListener(type, mark, true);
  }
}

// A join or a reload gets the room's saved values, and then its cards read the room's pictures again. What a
// person set by hand after a card's last picture (the maze's start, a shaded region) must survive that:
// state key → when it was saved. Dropped as soon as the card gets a newer picture.
const joined = new Map();
let store = new Map();         // state key → { value }: the room's values this game
const pending = new Map();     // state key → { timer, value }: ours, waiting to be sent
const inflight = new Map();    // state key → sends on their way
const listeners = new Map();   // state key → Set(listener)
const livePending = new Map(); // state key → typing on its way the fast ways only (between server writes)
const latest = new Map();      // state key → { t, tab }: the newest change applied here (ours or a teammate's)
const ownAt = new Map();       // state key → when this app last changed it

function notify(key) { (listeners.get(key) || new Set()).forEach((l) => l()); }
function notifyAll() { listeners.forEach((set) => set.forEach((l) => l())); }
function subscribe(key, l) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(l);
  return () => { const s = listeners.get(key); if (s) { s.delete(l); if (!s.size) listeners.delete(key); } };
}

function plain(v) {
  try { return JSON.parse(JSON.stringify(v === undefined ? null : v)); } catch (e) { return undefined; }
}

function queue(key, value) {
  const c = ownChange();
  latest.set(key, c);
  ownAt.set(key, c.t);
  // the first change goes at once (fast + server), the rest: the fast ways at once, the server every 300 ms
  if (pending.has(key)) liveSoon(livePending, key, { t: 'put', key, value }, c.t);
  sendSoon(pending, key, value, send, DEBOUNCE_MS);
}
async function send(key, value) {
  inflight.set(key, (inflight.get(key) || 0) + 1);
  try { await roomWrite('put', { key, value, sent: ownAt.get(key) }, null, { t: 'put', key, value }, { lane: key, replace: true }); } catch (e) { /* said in the room bar */ }
  finally { inflight.set(key, inflight.get(key) - 1); }
}

// ── a reading: what a card changes while this app reads its picture (roomCards.js) ────────────────
// Two pictures can be read at once (a second paste while the first is still read): the card's values
// go when every reading on it is done, with the newest picture's id.
const reading = new Map();     // 'module:card' → { ids: Map(id → timer), latest, items: Map(key → value) }
const WORK = 'work-';
const READING_MAX_MS = 30000;  // a reading that never says it's done is sent anyway

export function startReading(module, card, id) {
  const k = `${module}:${card}`;
  const r = reading.get(k) || { ids: new Map(), latest: null, items: new Map() };
  const t = setTimeout(() => endReading(module, card, id), READING_MAX_MS);
  if (t && t.unref) t.unref();
  r.ids.set(id, t);
  // (useShareWork's work during a picture's reading: the teammates wait to hear of the picture)
  if (!r.latest || !id.startsWith(WORK)) r.latest = id;
  reading.set(k, r);
}

/** The reading of picture `id` is done: once no other is on, the card's values go in one write. */
export function endReading(module, card, id) {
  const k = `${module}:${card}`;
  const r = reading.get(k);
  if (!r || !r.ids.has(id)) return;
  clearTimeout(r.ids.get(id));
  r.ids.delete(id);
  if (r.ids.size) return;
  reading.delete(k);
  flushReading(module, card, r);
}

function flushReading(module, card, r) {
  if (!inRoom()) return;
  const items = [...r.items].map(([key, value]) => ({ key, value }));
  const c = ownChange();
  for (const it of items) { latest.set(it.key, c); ownAt.set(it.key, c.t); cancelSoon(livePending, it.key); }
  // a value also waiting to go the usual way (a tap meanwhile) goes in this write
  for (const it of items) { const p = pending.get(it.key); if (p) { clearTimeout(p.timer); pending.delete(it.key); } }
  items.push({ key: stateKey(module, card, READ_NAME), value: r.latest });
  const keep = items.slice(-MAX_PUTS);
  for (const it of keep) inflight.set(it.key, (inflight.get(it.key) || 0) + 1);
  store.set(stateKey(module, card, READ_NAME), { value: r.latest });
  // a card's readings go in order (no replacing: each may hold values the next doesn't)
  roomWrite('puts', { module, card, items: keep, sent: c.t }, null, { t: 'puts', key: `card:${module}:${card}`, items: keep }, { lane: `puts:${module}:${card}` })
    .catch(() => {})
    .finally(() => { for (const it of keep) inflight.set(it.key, inflight.get(it.key) - 1); });
}

// change: when it was made ({ t, tab }): a teammate's live message (changeTime) or a saved item of the
// room (itemChange: a join or a re-read). The newer change wins, the same in every app (roomClient.js
// newerChange); a re-read no longer puts back a value a teammate has changed since.
function applyRemote(key, value, change = null) {
  if (!stateOf(key)) return;
  if (change && Number.isFinite(change.t)) {
    if (!newerChange(change, latest.get(key))) return;
    latest.set(key, change);
    cancelSoon(pending, key); // ours is older: don't send it after theirs
    cancelSoon(livePending, key);
  } else if (pending.has(key) || inflight.get(key)) return; // ours is on its way: newer
  store.set(key, { value });
  notify(key);
}

/** A card was cleared: its values go (here and, through the server's CLEAR, in the room). */
export function dropCardState(module, card) {
  const prefix = `state:${module}:${card}:`;
  const r = reading.get(`${module}:${card}`);
  if (r) { r.ids.forEach(clearTimeout); reading.delete(`${module}:${card}`); }
  for (const key of [...store.keys()]) {
    if (!key.startsWith(prefix)) continue;
    store.delete(key);
    const p = pending.get(key);
    if (p) { clearTimeout(p.timer); pending.delete(key); }
    notify(key);
  }
}

function hasCardState(module, card) {
  const prefix = `state:${module}:${card}:`;
  for (const key of store.keys()) if (key.startsWith(prefix)) return true;
  return false;
}
setCardStateHooks({
  has: hasCardState, drop: dropCardState, startReading, endReading,
  get: (key) => (store.has(key) ? store.get(key).value : undefined),
});

function dropAll() {
  pending.forEach((p) => clearTimeout(p.timer));
  pending.clear();
  livePending.forEach((p) => clearTimeout(p.timer));
  livePending.clear();
  latest.clear();
  ownAt.clear();
  reading.forEach((r) => r.ids.forEach(clearTimeout));
  reading.clear();
  store = new Map();
  joined.clear();
  notifyAll();
}

roomPart({
  onItems(items, { first }) {
    if (first) { store = new Map(); joined.clear(); }
    for (const it of items) {
      if (!it.key.startsWith('state:')) continue;
      if (first) joined.set(it.key, Date.parse(it.updated_at) || 0);
      applyRemote(it.key, it.value, itemChange(it));
    }
    if (first) notifyAll();
  },
  onMessage(msg) {
    if (msg.t === 'puts' && Array.isArray(msg.items)) {
      if (msg.tab === TAB) return;
      const c = changeTime(msg);
      // the same picture from Discord, read by both pages: this one's own reading is about to say the same,
      // and theirs coming in halfway would be taken for the stage before it
      const r = msg.items.find((it) => it && (stateOf(it.key) || {}).name === READ_NAME), at = r && stateOf(r.key);
      const mine = at && reading.get(`${at.module}:${at.card}`);
      if (mine && mine.ids.has(String(r.value))) return;
      for (const it of msg.items) if (it && typeof it.key === 'string') applyRemote(it.key, it.value, c);
      return;
    }
    if (msg.t === 'clear' && msg.key) {
      const c = /^card:([a-z0-9]{2,20}):(\d)$/.exec(msg.key);
      if (c && msg.tab !== TAB) dropCardState(c[1], Number(c[2]));
      return;
    }
    if (msg.t !== 'put' || !msg.key || !msg.key.startsWith('state:')) return;
    if (msg.tab === TAB) return; // our own, back from the server
    applyRemote(msg.key, msg.value, changeTime(msg));
  },
  onNewGame: dropAll,
  onLeave: dropAll,
});

/**
 * useState that is the room's while in a room, for this module card + name.
 * Outside a module card (no RoomCard around it) it is plain useState.
 */
export function useCardState(name, initial) {
  const where = useRoomCardId();
  const key = where && stateNameOk(name) ? stateKey(where.module, where.card, name) : null;
  const [local, setLocal] = useState(initial);
  const room = useSyncExternalStore(
    useCallback((l) => (key ? subscribe(key, l) : () => {}), [key]),
    () => (key && inRoom() ? store.get(key) : undefined),
  );
  const value = room !== undefined ? room.value : local;

  // leaving the room keeps what the room had: the room's value becomes this app's own
  useEffect(() => { if (room !== undefined) setLocal(room.value); }, [room]);

  const current = useRef(value);
  current.current = value;
  const set = useCallback((next) => {
    const v = typeof next === 'function' ? next(current.current) : next;
    current.current = v;
    setLocal(v);
    if (key) writeCardValue(where.module, where.card, name, v);
  }, [key]);
  return [value, set];
}

/**
 * useCardState for something set by hand about something else that can change: a count corrected on these
 * grids, a row decided in this table. `of` says what it was set for (textId); once that changes, the value
 * is `initial` again. Not an effect that resets it: an effect also runs when a teammate opens the card,
 * and wiped everyone's corrections there (2027-01-01).
 */
export function useCardStateFor(name, of, initial) {
  const [kept, setKept] = useCardState(name, null);
  const ours = (k) => (k && k.of === of ? k.v : initial);
  const set = useCallback((next) => setKept((k) => ({ of, v: typeof next === 'function' ? next(ours(k)) : next })), [of, setKept]);
  return [ours(kept), set];
}

/** A short id of a text, the same in every app (FNV-1a). */
export function textId(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/**
 * A card's value changed in this app (useCardState's setter). In a room it's the room's value now, and
 * it goes to the room: with the card's reading when one is on (all at once), else when a person made
 * the change. person: defaults to "a user input event is being handled".
 */
export function writeCardValue(module, card, name, v, person = userTurn) {
  if (!inRoom() || !stateNameOk(name)) return;
  const key = stateKey(module, card, name);
  const data = plain(v);
  if (data === undefined) return; // not plain data: stays on this device
  const isReading = reading.has(`${module}:${card}`);
  if (!person && !isReading && joined.has(key) && joined.get(key) > lastPictureAt(module, card)) return;
  joined.delete(key);
  store.set(key, { value: data });
  notify(key);
  const r = reading.get(`${module}:${card}`);
  if (r) r.items.set(key, data); // reading a picture: goes with the reading, all at once
  else if (person) queue(key, data); // a person's change goes to the room; the module's own stays here
}

/** The room's value of a card's state (undefined when the room has none): for the tests. */
export const cardValue = (module, card, name) => (store.has(stateKey(module, card, name)) ? store.get(stateKey(module, card, name)).value : undefined);

/**
 * For a module whose reading is shared: work that changes the card for a while after a tap (a solver
 * that runs after a sticker tap). share(fn) runs fn; what the card changes until fn's result settles goes to
 * the room in one write, like a picture's reading, so the teammates get the tap and the solver's
 * answer together. Solo (or outside a card) it just runs fn. → fn's result
 */
export function useShareWork() {
  const where = useRoomCardId();
  return useCallback((fn) => {
    if (!where || !inRoom()) return fn();
    const id = `${WORK}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    startReading(where.module, where.card, id);
    let result;
    try { result = fn(); } finally {
      Promise.resolve(result).catch(() => {}).then(() => { setTimeout(() => endReading(where.module, where.card, id), 60); });
    }
    return result;
  }, [where]);
}
