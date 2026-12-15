// The level a room plays (docs/rooms-plan.md). A room made on a level (1.2, or one from GENERATE LEVEL)
// opens that level for everyone who joins; a room made in ALL MODULES opens all modules. When ANYONE in
// the room picks another level (from MISSION, GENERATE LEVEL or a dropped bomb picture), everyone goes to
// it: two picks at once, the newer wins everywhere. Until 2026-12-14 only the host's pick counted, so
// the bomb level a teammate made from the bomb's picture stayed on their screen only.
//
// The item is `level` (roomKeys.js: levelOk / levelValue), kept across New games.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { roomPart, roomWrite, inRoom, TAB, changeTime, ownChange, itemChange, newerChange } from './roomClient.js';
import { LEVEL_KEY, levelOk, levelValue, levelSig } from './roomKeys.js';

let roomLevel = null;  // the room's level; null = none yet (a room from before levels)
let levelAt = null;    // when it was picked ({ t, tab }, roomClient.js changeTime)
let mine = null;       // the level this app shows now (App tells it through useRoomLevel)
let open = null;       // App's: show this level
let waiting = null;    // a level to show once App is ready
const listeners = new Set();
let snap = { room: null, mine: null };
function changed() {
  snap = { room: roomLevel, mine };
  listeners.forEach((l) => l());
}

function show(v) {
  if (levelSig(v) === levelSig(mine)) return;
  if (open) open(v); else waiting = v;
}

/** This app's pick is the room's: sent, and kept here at once. */
function send(v) {
  roomLevel = v;
  levelAt = ownChange();
  changed();
  roomWrite('put', { key: LEVEL_KEY, value: v, sent: levelAt.t }, null, { t: 'put', key: LEVEL_KEY, value: v }, { lane: LEVEL_KEY, replace: true }).catch(() => {});
}

/** The room's level (a teammate's pick, or the room's saved one): kept, and shown when it is new to this
 *  app. An older pick than the one this app has is ignored; re-reads of the same level move nobody. */
function arrive(v, first, at) {
  if (!levelOk(v)) return;
  if (!first && !newerChange(at, levelAt)) return;
  if (at && Number.isFinite(at.t)) levelAt = at;
  const fresh = levelSig(v) !== levelSig(roomLevel);
  roomLevel = v;
  changed();
  if (first || fresh) show(v);
}

roomPart({
  onItems(items, { first, created }) {
    // a room this app just made: the level on screen is the room's
    if (created) { if (mine) send(mine); return; }
    const it = items.find((i) => i.key === LEVEL_KEY);
    if (it) arrive(it.value, first, itemChange(it));
    else if (first) { roomLevel = null; levelAt = null; changed(); }
  },
  onMessage(msg) {
    if (msg.t !== 'put' || msg.key !== LEVEL_KEY || msg.tab === TAB) return;
    arrive(msg.value, false, changeTime(msg));
  },
  onLeave() { roomLevel = null; levelAt = null; waiting = null; changed(); },
});

/**
 * In App: `activeMission` is the level on screen (null = ALL MODULES); `openLevel(mission)` and
 * `openAll()` are App's own ways to change it. A change here becomes the room's (whoever makes it); the
 * room's level is opened here when it arrives.
 */
export function useRoomLevel(activeMission, openLevel, openAll) {
  const fns = useRef(null);
  fns.current = { openLevel, openAll };
  useEffect(() => {
    open = (v) => (v.all ? fns.current.openAll() : fns.current.openLevel(v));
    if (waiting) { const v = waiting; waiting = null; show(v); }
    return () => { open = null; };
  }, []);
  useEffect(() => {
    mine = levelValue(activeMission);
    // only a change while in the room is sent (opening the app on ALL MODULES before the room has
    // loaded isn't a pick)
    if (inRoom() && levelSig(mine) !== levelSig(roomLevel)) send(mine);
    else changed();
  }, [activeMission]);
}

/** The room's level now (tests). */
export const roomLevelNow = () => roomLevel;

/** For the room panel: { room: the room's level or null, mine: this app's }. */
export const useRoomLevelInfo = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => snap);

/** The room panel's GO TO IT: show the room's level. */
export function goToRoomLevel() { if (roomLevel) show(roomLevel); }
