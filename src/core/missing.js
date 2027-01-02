// What each module card still needs from the Helper, or from the whole bomb, before it can answer: its
// manual, the serial … The user's rule (2027-01-02): a manual or any other fact that is missing means no
// answer, and the page asks for it; a built-in table from another game, or a guessed serial, is never
// answered by. Each module says what it lacks with useMissing(); the line under the tabs (BombStatus.jsx)
// and the userscript's bar under the bomb in Discord list it.
// Only what someone has to look up is listed, not the module's own picture: that comes when it's opened.
import { useEffect, useId, useSyncExternalStore } from 'react';
import { useRoomCardId } from './room/roomCardContext.js';

const wants = new Map(); // 'module:card' → Map(hook id → 'manual|serial')
const listeners = new Set();
let list = [];

function rebuild() {
  list = [...wants].flatMap(([key, hooks]) => {
    const [module, card] = key.split(':');
    const items = [...new Set([...hooks.values()].flatMap((t) => t.split('|')).filter(Boolean))];
    return items.length ? [{ module, card: Number(card), items }] : [];
  });
  listeners.forEach((l) => l());
}

export function noteMissing(where, hook, text) {
  if (!where || !where.module) return;
  const key = `${where.module}:${where.card || 0}`;
  const hooks = wants.get(key) || new Map();
  if ((hooks.get(hook) || '') === (text || '')) return;
  if (text) hooks.set(hook, text); else hooks.delete(hook);
  if (hooks.size) wants.set(key, hooks); else wants.delete(key);
  rebuild();
}

/** In a module: useMissing(!rules.length && 'manual', needsSerial && 'serial'). Falsy ones are not missing. */
export function useMissing(...items) {
  const card = useRoomCardId();
  const hook = useId();
  const text = items.filter(Boolean).join('|');
  useEffect(() => { noteMissing(card, hook, text); }, [card, text]);
  useEffect(() => () => noteMissing(card, hook, ''), [card]);
}

/** → [{ module, card, items: ['manual', 'serial'] }], the cards on the page that lack something. */
export const missingNow = () => list;
export function onMissing(l) { listeners.add(l); return () => listeners.delete(l); }
export const useAllMissing = () => useSyncExternalStore(onMissing, missingNow);

/**
 * The list as things to get, each once → [{ what: 'serial', for: ['Wires', …], module, card } | { what:
 * 'Morse Code manual', … }]. names: module id → its name; copies: module id → how many the bomb has. A
 * manual only some copies lack says which ("Maze #2 manual"). The serial comes first: several need it.
 */
export function thingsToGet(cards, names, copies = {}) {
  const serial = { what: 'serial', for: [], module: '', card: 0 }, out = new Map();
  for (const { module, card, items } of cards) {
    const name = names[module] || module;
    for (const item of items) {
      if (item === 'serial') {
        if (!serial.for.includes(name)) serial.for.push(name);
        if (!serial.module) { serial.module = module; serial.card = card; }
        continue;
      }
      const key = `${module}|${item}`;
      if (!out.has(key)) out.set(key, { name, item, module, card, which: [] });
      out.get(key).which.push(card);
    }
  }
  const rest = [...out.values()].map((x) => ({
    what: `${x.name}${x.which.length < (copies[x.module] || 1) ? ` #${x.which.sort((a, b) => a - b).map((c) => c + 1).join(' #')}` : ''} ${x.item}`,
    for: [x.name], module: x.module, card: Math.min(...x.which),
  }));
  return [...(serial.for.length ? [serial] : []), ...rest];
}
