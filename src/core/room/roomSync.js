// Layer 1 of a room (docs/rooms-plan.md): the game data. Every manual, table and word list goes through
// sharedSetting.js, which tells this file about each change. In a room, a change is sent to the room at
// once (typing: at most every 300 ms, the latest text), and a teammate's change is applied here without
// being sent back.
import { useSyncExternalStore } from 'react';
import {
  watchSharedChanges, setSharedSetting, resetSharedSetting, setSharedState,
  peekSharedSetting, shownSharedSetting, peekSharedState, sharedStateChanged,
} from '../sharedSetting.js';
import { roomPart, roomWrite, inRoom, TAB, myId, sendSoon, liveSoon, cancelSoon, changeTime, ownChange, newerChange, itemChange } from './roomClient.js';
import { roomKeyOk, ROOM_SETTINGS, ROOM_KEPT, ROOM_MEMORY } from './roomKeys.js';

const DEBOUNCE_MS = 300;

let applying = false;          // applying the room's value: don't send it back (no echo loop)
const pending = new Map();     // key → { timer, value }: a local change waiting to be sent
const inflight = new Map();    // key → sends on their way
const livePending = new Map(); // key → typing on its way the fast ways only (between server writes)
const latest = new Map();      // key → { t, tab }: the newest change applied here (ours or a teammate's)
const ownAt = new Map();       // key → when this app last changed it
// Changed here while this app wasn't in a room (pasted before joining, or in the second after a reload
// before the room was read): sent once it's in, when newer than the room's. Until 2026-12-14 these were
// never sent (only SHARE MY MANUALS did), so a manual pasted just then stayed on this device.
const offline = new Map();     // key → { value, t }
const OFFLINE_KEEP_MS = 15 * 60e3; // older ones are likely from an earlier bomb: SHARE MY MANUALS sends those
const asJson = (v) => { try { return JSON.stringify(v === undefined ? null : v); } catch (e) { return null; } };

// ── where each value came from ("FROM YUZA · 2 min ago") ────────────────────────────────────────
let from = {};                 // key → { from, at }
const fromListeners = new Set();
function noteFrom(key, who, at) {
  from = { ...from, [key]: { from: who, at: at || Date.now() } };
  fromListeners.forEach((l) => l());
}
function clearFrom() { from = {}; fromListeners.forEach((l) => l()); }
const subscribeFrom = (l) => { fromListeners.add(l); return () => fromListeners.delete(l); };
/** Every shared value's origin: { key: { from, at } } */
export const useRoomFromAll = () => useSyncExternalStore(subscribeFrom, () => from);
/** One value's origin, e.g. useRoomFrom('set:bombvision_wires_manual'), or undefined. */
export const useRoomFrom = (key) => useSyncExternalStore(subscribeFrom, () => from[key]);

// ── out: a local change → the room ──────────────────────────────────────────────────────────────
function queue(key, value, t = Date.now()) {
  const c = ownChange(t);
  latest.set(key, c);
  ownAt.set(key, c.t);
  // the first change goes at once (fast + server), the rest: the fast ways at once, the server every 300 ms
  if (pending.has(key)) liveSoon(livePending, key, { t: 'put', key, value }, c.t);
  sendSoon(pending, key, value, send, DEBOUNCE_MS);
}

async function send(key, value) {
  inflight.set(key, (inflight.get(key) || 0) + 1);
  try {
    // one lane per value: the server gets this value's writes in order, and a newer one replaces a write
    // still waiting to be sent again
    const ok = await roomWrite('put', { key, value, sent: ownAt.get(key) }, null, { t: 'put', key, value }, { lane: key, replace: true });
    if (ok) noteFrom(key, myId(), Date.now());
  } catch (e) { /* said in the room bar */ }
  finally { inflight.set(key, inflight.get(key) - 1); }
}

watchSharedChanges((kind, name, value) => {
  if (applying) return;
  const key = `${kind}:${name}`;
  if (!roomKeyOk(key)) return;
  let v;
  if (kind === 'mem') {
    const json = asJson(value);
    if (json == null) return; // not plain data
    v = JSON.parse(json);
  } else v = value == null ? null : String(value);
  if (!inRoom()) { offline.set(key, { value: v, t: Date.now() }); return; }
  queue(key, v);
});

// ── in: the room's value → this app ─────────────────────────────────────────────────────────────
function localJson(key) {
  const name = key.slice(4);
  return key.startsWith('set:') ? asJson(peekSharedSetting(name)) : asJson(peekSharedState(name));
}

// `change`: when it was made ({ t, tab }): a teammate's live message (changeTime), or a saved item of the
// room (itemChange: a join or a re-read). The newer change wins, the same in every app (roomClient.js
// newerChange). A re-read used to win always: one that left the server just before a teammate's paste
// was saved there put the old manual back, and the server's copy of the paste then looked like a repeat.
function apply(key, value, who, at, change = null) {
  if (!key.startsWith('set:') && !key.startsWith('mem:')) return;
  if (!roomKeyOk(key)) return;
  if (change && Number.isFinite(change.t)) {
    if (!newerChange(change, latest.get(key))) return;
    latest.set(key, change);
    cancelSoon(pending, key); // ours is older: don't send it after theirs
    cancelSoon(livePending, key);
  } else if (pending.has(key) || inflight.get(key)) return; // our own change is on its way: newer
  noteFrom(key, who, at);
  const v = value === undefined ? null : value;
  const name = key.slice(4);
  // Already here? Saved isn't enough: another tab in the same room may have saved it (localStorage is the
  // browser's), and this tab went on showing NOT LOADED next to it (report 2027-01-01)
  const shown = key.startsWith('set:') ? shownSharedSetting(name) : undefined;
  const stale = typeof shown === 'string' && (v == null || v === '' ? shown.trim() !== '' : shown !== String(v));
  if (!stale && localJson(key) === asJson(key.startsWith('set:') && v != null ? String(v) : v)) return;
  applying = true;
  try {
    if (key.startsWith('set:')) {
      if (v == null || v === '') resetSharedSetting(name);
      else setSharedSetting(name, String(v));
    } else setSharedState(name, v);
  } finally { applying = false; }
}

roomPart({
  onItems(items) {
    // what was changed here before this app was in the room: it counts as made when it was made
    const mine = [];
    for (const [key, o] of offline) {
      if (o.value == null || Date.now() - o.t > OFFLINE_KEEP_MS) continue; // a New game's reset isn't sent
      latest.set(key, ownChange(o.t));
      mine.push([key, o]);
    }
    offline.clear();
    for (const it of items) apply(it.key, it.value, it.from_id, Date.parse(it.updated_at) || Date.now(), itemChange(it));
    // still the newest (the room had nothing newer): it goes to the room
    for (const [key, o] of mine) {
      const c = latest.get(key);
      if (c && c.tab === TAB && c.t === o.t) queue(key, o.value, o.t);
    }
  },
  onMessage(msg) {
    if (msg.t !== 'put' || !msg.key) return;
    if (msg.tab === TAB) return; // our own, back from the server
    apply(msg.key, msg.value, msg.from, msg.at, changeTime(msg));
  },
  onNewGame(run) {
    pending.forEach((p) => clearTimeout(p.timer));
    pending.clear();
    livePending.forEach((p) => clearTimeout(p.timer));
    livePending.clear();
    latest.clear();
    ownAt.clear();
    clearFrom();
    applying = true;
    try { run(); } finally { applying = false; }
  },
  onLeave() {
    offline.clear();
    pending.forEach((p) => clearTimeout(p.timer));
    pending.clear();
    livePending.forEach((p) => clearTimeout(p.timer));
    livePending.clear();
    latest.clear();
    ownAt.clear();
    clearFrom();
  },
});

/** "Share mine": sends this app's manuals, tables and lists to the room (joining doesn't, since they
 *  could be from the last game). → how many were sent */
export function shareMine() {
  if (!inRoom()) return 0;
  let n = 0;
  for (const name of Object.keys({ ...ROOM_SETTINGS, ...ROOM_KEPT })) {
    const v = peekSharedSetting(name);
    if (v != null) { queue(`set:${name}`, v); n++; }
  }
  for (const name of Object.keys(ROOM_MEMORY)) {
    if (!sharedStateChanged(name)) continue;
    const json = asJson(peekSharedState(name));
    if (json != null) { queue(`mem:${name}`, JSON.parse(json)); n++; }
  }
  return n;
}
