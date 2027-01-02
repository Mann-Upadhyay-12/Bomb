// A text setting (e.g. a module's manual / rules list) shared live by every window that uses it
// and persisted in localStorage. Used so all copies of a "same manual" module stay in sync.
import { useSyncExternalStore, useCallback } from 'react';

const values = new Map();
const listeners = new Map();

// A room (src/core/room/roomSync.js) watches every change made here: watcher('set' | 'mem', key, value).
// value null = a saved setting was forgotten.
let watcher = null;
export function watchSharedChanges(fn) {
  watcher = fn;
  return () => { if (watcher === fn) watcher = null; };
}
const told = (kind, key, value) => { if (watcher) watcher(kind, key, value); };

function read(key, fallback) {
  if (!values.has(key)) {
    let v = null;
    try { v = localStorage.getItem(key); } catch (e) {}
    values.set(key, v !== null && v.trim() ? v : fallback);
  }
  return values.get(key);
}

export function setSharedSetting(key, value) {
  values.set(key, value);
  try { localStorage.setItem(key, value); } catch (e) {}
  (listeners.get(key) || []).forEach(l => l());
  told('set', key, value);
}

/** A saved setting's value now, outside React (a room's "share mine"); null when it has none. */
export function peekSharedSetting(key) {
  // what was pasted or typed is in localStorage; values may hold a module's built-in default instead
  let v = null;
  try { v = localStorage.getItem(key); } catch (e) {}
  return typeof v === 'string' && v.trim() ? v : null;
}

/** What this tab's windows show for a saved setting, when they have read it (undefined: not yet).
 *  localStorage can be ahead of it: every tab of the browser shares that. */
export const shownSharedSetting = (key) => values.get(key);

/** Tells `l` whenever this saved setting changes. → a function that stops it. */
export function onSharedSetting(key, l) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(l);
  return () => listeners.get(key).delete(l);
}

/** Forgets a saved setting: every window shows its default again (New game). */
export function resetSharedSetting(key) {
  values.delete(key);
  try { localStorage.removeItem(key); } catch (e) {}
  (listeners.get(key) || []).forEach(l => l());
  told('set', key, null);
}

export function useSharedSetting(key, fallback) {
  const subscribe = useCallback((l) => {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(l);
    return () => listeners.get(key).delete(l);
  }, [key]);
  const value = useSyncExternalStore(subscribe, () => read(key, fallback));
  const set = useCallback((v) => setSharedSetting(key, v), [key]);
  return [value, set];
}

// Same idea for in-memory state (not saved): e.g. the bomb's serial / module counts, which every
// Button window on the bomb uses. `initial` is used the first time a key is read.
const memValues = new Map();
const memListeners = new Map();
const memInitials = new Map(); // each key's `initial`, so New game can put it back

/** Puts in-memory state back to its first value (New game). */
export function resetSharedState(key) {
  if (memInitials.has(key)) {
    const initial = memInitials.get(key);
    memValues.set(key, typeof initial === 'function' ? initial() : initial);
  } else memValues.delete(key);
  (memListeners.get(key) || []).forEach(l => l());
}

/** In-memory state's value now, outside React (the ⚑ report); undefined when nothing used it yet. */
export const peekSharedState = (key) => memValues.get(key);

/** Tells `l` whenever this in-memory state changes. → a function that stops it. */
export function onSharedState(key, l) {
  if (!memListeners.has(key)) memListeners.set(key, new Set());
  memListeners.get(key).add(l);
  return () => memListeners.get(key).delete(l);
}

/** In-memory state set from outside React (a room member's Simon table …). */
export function setSharedState(key, value) {
  memValues.set(key, value);
  (memListeners.get(key) || []).forEach(l => l());
  told('mem', key, value);
}

/** Has this in-memory state changed from its first value? (a room's "share mine") */
export function sharedStateChanged(key) {
  if (!memValues.has(key)) return false;
  const initial = memInitials.get(key);
  const first = typeof initial === 'function' ? initial() : initial;
  try { return JSON.stringify(memValues.get(key)) !== JSON.stringify(first); } catch (e) { return false; }
}

export function useSharedState(key, initial) {
  const subscribe = useCallback((l) => {
    if (!memListeners.has(key)) memListeners.set(key, new Set());
    memListeners.get(key).add(l);
    return () => memListeners.get(key).delete(l);
  }, [key]);
  if (!memInitials.has(key)) memInitials.set(key, initial);
  if (!memValues.has(key)) memValues.set(key, typeof initial === 'function' ? initial() : initial);
  const value = useSyncExternalStore(subscribe, () => memValues.get(key));
  const set = useCallback((next) => {
    const v = typeof next === 'function' ? next(memValues.get(key)) : next;
    setSharedState(key, v);
  }, [key]);
  return [value, set];
}
