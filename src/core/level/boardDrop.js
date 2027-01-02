// A picture of the whole bomb, dropped or pasted on any module (Dropzone → pictureCheck.js says it's a
// board). Two kinds (2026-12-13):
//   - the level's selection screen: the board with the bomb's timer under it (06:00, 03:00 …). Its
//     cards don't show the real puzzles yet, so only the level is taken: the modules in board order
//     become the level, and the top bar's timer is set to the board's (it starts with ▶, as a typed time).
//   - the bomb during the game (no timer under it): its cards show the real puzzles. Each card is cut
//     out at a module picture's size (boardCards.js) and goes to that module's card as if it had been
//     pasted there; the level is made from the board first when the open one doesn't have its modules.
//     The ✗ panel on top of the bomb sets the strikes.
// Only modules whose reader is checked on a board's card get one (BOARD_READS); the rest stay as they
// are (Rubik's Cube and Pipes are grey on the defuser's side, Simon / Limbo / Morse are GIFs).
import { canvasBlob } from '../../utils/canvasBlob.js';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { KNOWN_MODULE_NAMES } from '../sectionsData.js';
import { boardCards } from './boardCards.js';
import { setBombStrikes } from '../bombClock.js';

/** Modules that read their card from a board picture (each checked on a real in-game board's card). */
export const BOARD_READS = new Set([
  'button', 'circuit', 'knob', 'switches', 'password', 'piano', 'echo', // board of 2026-12-13
  'balance', 'wires', 'astrology', 'wireplace', // board of 2026-12-14
  'hangman', 'complexwires', 'blackjack', 'memory', 'maze', 'diagram', 'bluescreen', // boards of 2026-12-14
  'symbols', // board of 2026-12-28 (the 2×2 keypad)
  'search', // board of 2026-12-31 (the 5×5 letters)
  'queens', // report 2027-01-01 (the 8×8 colours)
  'logic', // board of 2027-01-01 (the formula and the stage dots)
]);
// Not given a card, though their title is read: Mines (the bomb view shows the opened squares without
// their numbers), Who's on First (its card is blank there), Rubik's Cube and Pipes (grey on the defuser's
// side), Simon / Limbo / Morse (GIFs). Maze's card has the yellow goal only: the start is asked for.

/** Modules that read the whole bomb, not their card: Bluescreen counts the green / red lights. */
export const BOARD_WHOLE = new Set(['bluescreen']);

const isSolvable = (n) => Boolean(n && KNOWN_MODULE_NAMES[n] && KNOWN_MODULE_NAMES[n].isImplemented);

// App: (level) => opens it; () => the level that's open (null: all modules)
let openLevel = null;
let currentLevel = () => null;
export function setBoardLevelHandlers(open, current) { openLevel = open; currentLevel = current; }

// the timer's "set, wait for ▶" (bombClock.js), handed in by App (a hook can't be called from here)
let presetTimer = () => {};
export function setBoardTimerHandler(fn) { presetTimer = fn; }

export const openBoardLevel = (level) => { if (openLevel) openLevel(level); };
export const boardLevelNow = () => currentLevel();

/** The level a board makes: its solvable modules in board order (a red board: Batteries first).
 *  id, name: a bomb picked in Discord has a name ("Beta"), and the same id on every teammate's page. */
export function levelFromBoard(titles, { red = false, timer = null, id = null, name = null } = {}) {
  const names = titles.map((t) => t.name).filter(isSolvable);
  if (red && !names.includes('Batteries')) names.unshift('Batteries');
  const now = new Date();
  const label = `Board ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return {
    id: id || `board-${now.getTime()}`, label: name || label, custom: true, fromBoard: true,
    modules: names, detected: titles.map((t) => t.name),
    ...(timer != null ? { timer } : {}),
  };
}

/** Does the open level have every module of this board (as many copies)? */
export function levelCovers(level, names) {
  if (!level || !Array.isArray(level.modules)) return false;
  const have = {};
  for (const n of level.modules) have[n] = (have[n] || 0) + 1;
  const need = {};
  for (const n of names) need[n] = (need[n] || 0) + 1;
  return Object.entries(need).every(([n, k]) => (have[n] || 0) >= k);
}

// ── the cards waiting for their module (a module's picture box takes its own once it's there) ─────
let pending = []; // [{ id, index, file, nonce }]
let nonce = 0;
const listeners = new Set();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** Hands out a board's cards: each module card (module id + its n-th copy) takes its own picture. */
export function offerCards(cards) {
  nonce++;
  // a newer board replaces what an older one left for the same card
  const fresh = cards.map((c) => ({ ...c, nonce }));
  pending = [...pending.filter((p) => !fresh.some((f) => f.id === p.id && f.index === p.index)), ...fresh];
  changed();
  // not taken in a minute (that module isn't open anywhere): dropped
  const mine = nonce;
  setTimeout(() => { pending = pending.filter((p) => p.nonce !== mine); changed(); }, 60000);
}

/**
 * One picture for one module card, from Discord (discord/discordBridge.js): in line behind what the card
 * is still to take, as a stage's picture must not replace the one before it. done(ok, message) is called
 * once the module has read it. Not taken in 20 s (no such card): done(false).
 */
export function queueCard({ id, index, file, done }) {
  nonce++;
  let over = false;
  const once = (ok, msg) => { if (!over) { over = true; done(ok, msg); } };
  const mine = { id, index, file, nonce, sure: true, done: once };
  pending = [...pending, mine];
  changed();
  setTimeout(() => {
    if (!pending.includes(mine)) return;
    pending = pending.filter((p) => p !== mine);
    changed();
    once(false, 'the module isn’t open on the site');
  }, 20000);
}

/** The board card waiting for this module card, if any; take(card) is called once with it. */
export function useBoardCard(id, index, take) {
  const list = useSyncExternalStore(subscribe, () => pending);
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => {
    if (!id) return;
    const c = list.find((p) => p.id === id && p.index === index);
    if (!c) return;
    pending = pending.filter((p) => p !== c);
    changed();
    latest.current(c);
  }, [list, id, index]);
}

/** ImageData-like → a PNG File (the module's picture box loads it like a pasted picture). */
function toFile(image, name) {
  const cv = document.createElement('canvas');
  cv.width = image.width; cv.height = image.height;
  cv.getContext('2d').putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return canvasBlob(cv).then((b) => (b ? new File([b], name, { type: 'image/png' }) : null));
}

/**
 * A board picture landed on a module (info: pictureCheck.js inspectPicture's). → a line for the
 * module's picture box (what happened), or '' when nothing could be done with it. key: the picture's id in
 * Discord, when it came from there: each card's picture then has the same id on every teammate's page.
 */
export async function takeBoardPicture(info, { levelDone = false, key = '' } = {}) {
  const { titles, timer, red, data, strikes = null } = info;
  const names = titles.map((t) => t.name).filter(isSolvable);
  if (!names.length) return 'That’s a picture of the whole bomb, but none of its modules has a solver here.';
  if (timer) {
    // the selection screen: the level and its timer only (the cards don't show the real puzzles yet)
    const level = levelFromBoard(titles, { red, timer: timer.sec });
    if (openLevel) openLevel(level);
    presetTimer(timer.sec);
    return `Level made from the board (${level.modules.length} modules) · timer set to ${timer.text}: press ▶ when the bomb starts.`;
  }
  // the ✗ panel over the modules (strikeVision.js): the top bar's strikes follow it, up or down. Before
  // the cards go out, so each module answers by the right rules at once
  const said = strikes != null && setBombStrikes(strikes) ? ` Strikes set to ${strikes}.` : '';
  // the bomb during the game: the level (if the open one isn't this bomb), then each card's picture
  if (!levelDone && !levelCovers(currentLevel(), names) && openLevel) openLevel(levelFromBoard(titles, { red }));
  const cards = boardCards(data, titles).filter((c) => isSolvable(c.name) && BOARD_READS.has(KNOWN_MODULE_NAMES[c.name].id));
  const out = [];
  let wholeFile = null;
  for (const c of cards) {
    const id = KNOWN_MODULE_NAMES[c.name].id;
    if (BOARD_WHOLE.has(id)) {
      wholeFile = wholeFile || await toFile(data, 'bomb-board.png');
      if (wholeFile) out.push({ id, index: c.index, file: wholeFile, whole: true });
      continue;
    }
    const file = await toFile(c.image, `board-${id}-${c.index + 1}.png`);
    if (file && key) file.roomId = `${key}-${id}-${c.index}`;
    if (file) out.push({ id, index: c.index, file });
  }
  offerCards(out);
  const which = [...new Set(cards.map((c) => c.name))].join(', ');
  return out.length
    ? `Whole-bomb picture: sent its card to ${which}.${said}`
    : `Whole-bomb picture: none of its modules can be read from it (paste their own pictures).${said}`;
}
