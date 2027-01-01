// Echo: 10 stages. The Defuser's module shows one word; the Helper's list has directed pairs
// "shown word → word to enter". Only the left side is looked up (a right-hand word can also be a
// left-hand word of another pair; the reverse pairing means nothing). The list changes per game.

// From the guide's example (COYLY → CHACE, HABIT → PLONK); the rest are stand-ins.
export const SAMPLE_PAIRS = `COYLY → CHACE
HABIT → PLONK
CONGA → BRISK
PLONK → TAWNY
FJORD → MIRTH`;

import { stepRing } from '../../core/strikeRules.js';

const WORD = "[A-Za-z][A-Za-z'-]*";

/**
 * The pasted list → { pairs: [{ from, to }], map: Map(from → to), dupes: [from] }.
 * Takes "A → B", "A -> B", "A => B", "A - B", "A: B", "A = B", "A to B", "A B", several per line
 * (split by , ; |), and two-column tables.
 */
export function parseEchoPairs(text) {
  const pairs = [];
  const seen = new Map();
  const dupes = [];
  const add = (a, b) => {
    const from = a.toUpperCase(), to = b.toUpperCase();
    if (seen.has(from) && seen.get(from) !== to) dupes.push(from);
    if (!seen.has(from)) { seen.set(from, to); pairs.push({ from, to }); }
  };
  const sep = new RegExp(`(${WORD})\\s*(?:→|⟶|->|=>|—>|>|—|–|-|:|=|\\bto\\b|\\|)\\s*(${WORD})`, 'g');
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/[*_`#]/g, '').replace(/^\s*(?:[-•]\s+|\d+[.)]\s*)/, '').trim();
    if (!line) continue;
    let found = false;
    for (const part of line.split(/\s*[,;]\s*|\s{3,}|\t+(?=\S+\s*(?:→|->|:|=))/)) {
      sep.lastIndex = 0;
      let m;
      while ((m = sep.exec(part))) { add(m[1], m[2]); found = true; }
    }
    if (!found) {
      const words = line.split(/[\s\t]+/).filter(w => new RegExp(`^${WORD}$`).test(w));
      if (words.length === 2) add(words[0], words[1]);
    }
  }
  return { pairs, map: seen, dupes };
}

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

/**
 * The shown word → { from, to, exact } or { near: [from] } / null.
 * A misread word (OCR, a typo) is taken only when one left-hand word is clearly closest:
 * 1 letter off for short words, 2 for 7+ letters, and the runner-up further away.
 * strikes: the right word is read that many rows lower (after the last row comes the first).
 */
export function lookupEcho(parsed, word, strikes = 0) {
  const w = String(word || '').toUpperCase().replace(/[^A-Z'-]/g, '');
  if (!w || !parsed || !parsed.pairs.length) return null;
  const toOf = (from) => parsed.pairs[stepRing(parsed.pairs.findIndex(p => p.from === from), strikes, parsed.pairs.length)].to;
  if (parsed.map.has(w)) return { from: w, to: toOf(w), exact: true };
  const scored = parsed.pairs.map(p => ({ p, d: editDistance(w, p.from) })).sort((a, b) => a.d - b.d);
  const best = scored[0], next = scored[1];
  const limit = w.length >= 7 ? 2 : 1;
  if (best.d <= limit && (!next || next.d > best.d)) return { from: best.p.from, to: toOf(best.p.from), exact: false, distance: best.d };
  const right = parsed.pairs.find(p => p.to === w);
  return { near: scored.filter(s => s.d <= limit + 1).slice(0, 3).map(s => s.p.from), onRight: right ? right.from : null };
}

// ── which stage is what's on screen from? ───────────────────────────────────────────────────────────
// Every stage has a new picture (the Defuser's) and a new list (the Helper's), pasted by two people a
// moment apart (user, 2027-01-01). A new picture looked up in the last stage's list gives a wrong word,
// so there's an answer only when both are new.

/** Nobody can read an answer, enter it, and paste the next stage's picture or list this fast. What comes
 *  this soon after an answer, and was pasted closer to the other half than the half it replaces, is for
 *  the same stage: the one it replaces was a leftover. Without this, one leftover would put every later
 *  stage one off. */
export const SAME_STAGE_MS = 2000;

/**
 * pair: the last answered stage { shot, list, word } (ids of its picture and list) or null
 * used: the last list any Echo card answered with here { shot, list } or null
 * shot, word, typed: the picture now (its id, the word on it, typed by hand?); list: the list's id;
 * found: the word is on the list; age: ms since `pair` was first answered here
 * at(id): when that picture or list was pasted (ms)
 * → { pair, wait }: the stage on screen, and what is still the last stage's: 'list' | 'picture' | null
 */
export function echoStage({ pair, used, shot, word, typed, list, found, age = Infinity, at = () => NaN }) {
  const now = { shot, list, word };
  const take = () => ({ pair: found ? now : pair, wait: null }); // not on the list: not answered yet
  if (!shot || !word || !list) return { pair, wait: null };
  if (pair && pair.shot === shot && pair.list === list && pair.word === word) return { pair, wait: null };
  // a typed word is the person's own choice; the same word again is the same picture pasted again
  if (typed || (pair && pair.list === list && pair.word === word)) return take();
  if (pair && age < SAME_STAGE_MS) {
    const apart = (a, b) => Math.abs(at(a) - at(b));
    if (pair.list === list ? apart(shot, list) < apart(pair.shot, list) : pair.shot === shot && apart(shot, list) < apart(shot, pair.list)) return take();
  }
  if (pair && pair.shot === shot) return { pair, wait: 'picture' };
  const spent = (pair && pair.list === list) || (used && used.list === list && used.shot !== shot);
  return spent ? { pair, wait: 'list' } : take();
}
