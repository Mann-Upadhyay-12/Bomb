// The game's strike rules (2026-12-31): every mistake on the bomb changes most modules' rules a little.
// One place for the pure rules and for the line each module shows (components/StrikeNote.jsx). The number
// of strikes itself lives with the bomb's clock (bombClock.js, useStrikes): 0, 1 or 2 — the third mistake
// ends the bomb.
//
// Two kinds of rule: "for each strike …" (n steps further) and "at 1 strike …, at 2 back to normal"
// (strikeFlips). Set STRIKE_RULES to false in gameRules.js and every module answers as before.
import { STRIKE_RULES } from './gameRules.js';

export const MAX_STRIKES = 2;

/** Any value → 0, 1 or 2. */
export const strikeCount = (n) => Math.max(0, Math.min(MAX_STRIKES, Math.trunc(Number(n)) || 0));

/** The strikes a module's rules use (0 when the strike rules are switched off). */
export const ruleStrikes = (n) => (STRIKE_RULES ? strikeCount(n) : 0);

/** "At 1 strike … At 2 strikes, back to normal." */
export const strikeFlips = (n) => ruleStrikes(n) === 1;

/** Position `i` (0-based) moved n further in a ring of `len`: after the last comes the first. */
export const stepRing = (i, n, len) => (((i + ruleStrikes(n)) % len) + len) % len;

/** Hangman: the letter to enter for `letter` (A → B, Z → A). */
export const nextLetter = (letter, n) =>
  (/^[A-Z]$/.test(letter || '') ? String.fromCharCode(65 + stepRing(letter.charCodeAt(0) - 65, n, 26)) : letter);

/** Hangman: which letter an entered one counts as (B → A, A → Z). */
export const countsAs = (letter, n) =>
  (/^[A-Z]$/.test(letter || '') ? String.fromCharCode(65 + ((letter.charCodeAt(0) - 65 - ruleStrikes(n) + 26) % 26)) : letter);

/**
 * A number written as text + step × strikes, with at least the step's decimals ("5.68" + 0.01 → "5.69",
 * "3.505 MHz" + 0.001 → "3.506 MHz"). Text without a number comes back as it is.
 */
export function addPerStrike(text, step, n) {
  const k = ruleStrikes(n);
  const s = String(text == null ? '' : text);
  if (!k) return s;
  const places = (x) => (String(x).split('.')[1] || '').length;
  return s.replace(/-?\d+(?:\.\d+)?/, (m) => (Number(m) + step * k).toFixed(Math.max(places(m), places(step))));
}

/** Rubik's Cube: the same turns the other way ("R U' F2" → "R' U F2"). */
export const invertTurns = (moves) =>
  String(moves || '').split(' ').filter(Boolean).map((m) => (m.endsWith('2') ? m : m.endsWith("'") ? m.slice(0, -1) : `${m}'`)).join(' ');

/** Maze: the opposite direction, for U/D/L/R. */
export const OPPOSITE_DIR = { U: 'D', D: 'U', L: 'R', R: 'L' };

export const reverseText = (s) => [...String(s || '')].reverse().join('');

/** Bluescreen: seconds to Power Cycle. */
export const powerCycleSeconds = (n) => 60 - 10 * ruleStrikes(n);

/** Blackjack: the total the House draws to. */
export const houseStands = (n) => 17 + ruleStrikes(n);

const flip = (text) => (n) => (n === 1 ? text : '');
const each = (fn) => (n) => (n ? fn(n) : '');
const s = (n) => (n === 1 ? '' : 's');

/** What the strikes changed in each module's answer; '' = nothing (the module says nothing then). */
const NOTES = {
  astrology: each((n) => `the button ${n} further on is pressed (after 4 comes 1)`),
  balance: each((n) => `${n} added to every coefficient`),
  battleship: flip('Hit means Miss and Miss means Hit — press what the module says, it is turned around for you'),
  blackjack: each((n) => `the House draws until it has at least ${17 + n}`),
  bluescreen: each((n) => `${60 - 10 * n} seconds to Power Cycle (a crash already showing keeps its time)`),
  chess: each((n) => (n === 1 ? 'the side to move is switched: White to move means Black' : 'the side to move is switched twice: back to what the module says')),
  circuit: each((n) => `${n} Ω added to the answer`),
  complexwires: flip('the wires to leave are cut, and the ones to cut are left'),
  diagram: flip('shaded and non-shaded are swapped'),
  echo: each((n) => `the right word is read ${n} row${s(n)} lower`),
  hangman: each((n) => `letters are entered ${n} further on in the alphabet; whole words stay normal`),
  knob: flip('Odd and Even are swapped'),
  logic: flip('the opposite answer is pressed; the Greek letters keep the real one'),
  maze: flip('every direction is reversed'),
  memory: each((n) => `the button ${n} further to the right is pressed (after the last comes the first)`),
  mines: each((n) => `every number shown is ${n} too high; ${n} is subtracted before solving`),
  morse: each((n) => `0.00${n} is added to the frequency (already done where one is shown here)`),
  // the game's own words: the app gives Limbo's key only, no frequency to add it to
  limbo: each((n) => `the game says to add 0.00${n} to the frequency (the key below stays the same)`),
  password: flip('the password is entered backwards'),
  piano: each((n) => `0.0${n} added to the code`),
  pipes: flip('the pipes turn the other way'),
  queens: flip('rows count from bottom to top'),
  cube: flip('every turn goes the other way'),
  search: flip('the word is entered backwards'),
  switches: flip('every switch goes to the opposite of its green light'),
  symbols: flip('pressed from least to most often shown (skip the ones already pressed)'),
  button: each((n) => `${2 * n} s added to the wait`),
  wof: each((n) => `Step 1 uses the position ${n} further on (after bottom right comes top left)`),
  wireplace: flip('the wires to leave are cut, and the ones to cut are left'),
  wireseq: flip('a wire is cut only if its letter does NOT match the table'),
  wires: each((n) => `the wire ${n} further to the right is cut (after the last comes the first)`),
};

/** The line a module shows under n strikes, '' for none. */
export function strikeNote(id, n) {
  const k = ruleStrikes(n);
  return k && NOTES[id] ? NOTES[id](k) : '';
}
