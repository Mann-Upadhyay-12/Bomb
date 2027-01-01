// A manual's text pasted while another module is open. Every module listens for its own manual only while
// it is the one on screen, so Hangman's list pasted on Complex Wires was answered with "no picture in what
// you pasted" and reached nobody, in a room too. Now it goes to the module it belongs to, and says so.
//
// Order of a Ctrl+V: the open module first (window, capture phase), then this (document), then the picture
// box (window, bubble phase), which says there is no picture.
import { useSyncExternalStore } from 'react';
import { airText } from './airPaste.js';
import { setSharedSetting, shownSharedSetting, peekSharedSetting } from './sharedSetting.js';
import { wordListOwner, inLevel } from './wordLists.js';
import { parseManualText } from '../modules/logic/logicSolver.js';

let manuals = {};
/** ModuleGroup's table of text manuals: { id: { key, fallback, looks(text), sure?(text), merge? } } */
export function setTextManuals(table) { manuals = table; }

const LOGIC_KEY = 'bombvision_logic_vars';
// Logic's "P = T, Q = F …": all five, so a line of something else isn't taken for it
const logicValues = (t) => {
  const v = parseManualText(t);
  return ['P', 'Q', 'R', 'S', 'T'].every((k) => typeof v[k] === 'boolean')
    ? ['P', 'Q', 'R', 'S', 'T'].map((k) => `${k} = ${v[k] ? 'T' : 'F'}`).join(', ') : null;
};

/** The modules (ids) whose manual this text is, `open` left out: it has had its turn. */
export function manualOwners(text, open = '') {
  const out = [];
  // the two word lists look alike: decided together, and only there
  const words = wordListOwner(text, { tab: open });
  for (const [id, cfg] of Object.entries(manuals)) {
    if (!cfg || !cfg.looks || id === open || !inLevel(id)) continue;
    if (id === 'hangman' || id === 'password' ? words === id : (cfg.sure || cfg.looks)(text)) out.push(id);
  }
  if (open !== 'logic' && inLevel('logic') && logicValues(text)) out.push('logic');
  // these two take any "a = b" lines: only when no other module knows the text
  const strict = out.filter((id) => id !== 'echo' && id !== 'circuit');
  return strict.length ? strict : out;
}

/** Loads a manual into the module it belongs to. → its id, or null (nobody's, or not clear whose). */
export function routeManual(text, open = '') {
  const owners = manualOwners(text, open);
  if (owners.length !== 1) return null;
  const [id] = owners;
  if (id === 'logic') { setSharedSetting(LOGIC_KEY, logicValues(text)); return id; }
  const cfg = manuals[id];
  const now = shownSharedSetting(cfg.key) ?? peekSharedSetting(cfg.key) ?? cfg.fallback;
  setSharedSetting(cfg.key, cfg.merge ? cfg.merge(now || '', text) : text.trim());
  return id;
}

// ── "✓ That's Hangman's manual: loaded there" (App shows it for a few seconds) ───────────────────
let note = null; // { id, n }
let timer = null;
const listeners = new Set();
function say(next) {
  note = next;
  listeners.forEach((l) => l());
  clearTimeout(timer);
  if (next) timer = setTimeout(() => say(null), 8000);
}
export const useManualNote = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => note);

/** App, once: getOpen() → the open module's id. → a function that stops it. */
export function listenForManuals(getOpen) {
  const onPaste = (e) => {
    if (e.defaultPrevented) return;
    const t = airText(e);
    const id = t ? routeManual(t, getOpen()) : null;
    if (!id) return;
    e.preventDefault();
    e.stopPropagation(); // not the picture box's "no picture in that"
    say({ id, n: Date.now() });
  };
  document.addEventListener('paste', onPaste);
  return () => document.removeEventListener('paste', onPaste);
}
