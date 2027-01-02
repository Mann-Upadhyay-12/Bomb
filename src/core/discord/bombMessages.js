// What the bomb bot's Discord messages say, as the userscript (bomb-solver.js) hands them over. Plain
// functions: no page, no network (tests/discordBridge.test.js).
//   "Choose a Bomb" + bomb-choices.webp   three bombs on a picture: names, modules and timers are real, the
//                                         puzzles drawn on the cards are not
//   "You chose Beta."                     only the player who chose sees it
//   "💣 Bomb … detonates in 6 minutes."   + bomb.webp, the real bomb: the clock runs from here
//   "🪢 Wire Sequences #1 Module"         + module.webp / module.gif (#n when a bomb has several)
//   "On the subject of Pipes"             a manual: its text, a "Strikes: …" line, and for some modules a
//                                         picture (pipes-manual.webp, wire-sequences-manual.webp …)
//   "ℹ️ Bomb Info / Serial Number: …"      sometimes with the batteries' picture
//   "… The bomb detonated."               what went wrong, and the end
import { KNOWN_MODULE_NAMES } from '../sectionsData.js';
import { readBoard } from '../level/levelVision.js';
import { readTimer } from '../level/timerVision.js';

// the bombs in the order they are offered, three to a page (page 2: Delta, Epsilon, Zeta)
export const BOMB_NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Mu'];
const PER_PAGE = 3;

/** "Page 1 / 2" → 1; null when the message doesn't say. */
export function pageOf(text) {
  const m = /\bpage\s*(\d{1,2})\s*\/\s*\d{1,2}/i.exec(text || '');
  return m ? Number(m[1]) : null;
}

/** "You chose Beta." → "Beta" */
export function chosenName(text) {
  const m = /\byou chose\s+[*_`]*([a-z]+)/i.exec(text || '');
  return m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : null;
}

/** "It detonates in 6 minutes." / "… 4 minutes and 30 seconds" → seconds, else null. */
export function liveSeconds(text) {
  const t = (/\bdetonates?\s+in\s+([^.\n]{1,60})/i.exec(text || '') || [])[1];
  if (!t) return null;
  const clock = /(\d{1,2}):(\d{2})/.exec(t);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const min = /(\d+|an?|one)\s*min/i.exec(t), sec = /(\d+)\s*sec/i.exec(t);
  if (!min && !sec) return null;
  return (min ? Number(min[1]) || 1 : 0) * 60 + (sec ? Number(sec[1]) : 0);
}

/** "Serial: **LROOXIWG**" → "LROOXIWG". Capitals only: "the serial contains a vowel" names none. */
export function serialIn(text) {
  const m = /\b[Ss](?:erial|ERIAL)(?:\s+(?:[Nn]umber|NUMBER|[Nn]o\.?|#))?\s*(?:is|[:\-–])?\s*[*_`]*([A-Z0-9]{6,10})(?![A-Za-z0-9])/.exec(text || '');
  return m ? m[1] : null;
}

/** "On the subject of Pipes" → "Pipes": the message is that module's manual; '' otherwise. */
export function subjectIn(text) {
  const m = /^[^\w\n]*on the subject of\s+(.{2,40}?)\s*[*_`]*$/im.exec(text || '');
  return m ? m[1] : '';
}
/** "wire-sequences-manual.webp" → "wire sequences", '' for another picture. */
export function manualPicture(name) {
  const m = /^(.{2,40})[-_]manual(?:[-_]?\d+)?\.[a-z]+$/i.exec(name || '');
  return m ? m[1].replace(/[-_]+/g, ' ') : '';
}
/** A manual's text without what isn't the manual: the strike rule (the page knows those, strikeRules.js) and
 *  the "Look up module instructions" menu under it. */
export const manualText = (text) => String(text || '').split('\n')
  .filter((l) => !/^[^\w]*(strikes?\s*[*_]*\s*:|at \d strikes?\b|look up module instructions\b)/i.test(l)).join('\n').trim();

/** "Wire 3 cut. This module is disarmed.": the module this message is about is solved. */
export const saysDisarmed = (text) => /\bthis module is (?:now )?disarmed\b/i.test(text || '');
/** "… power cycled": Bluescreen's crash is dealt with (not "must be power cycled"). Guessed: no real one seen yet. */
export const saysCycled = (text) => /\bpower[- ]cycled\b/i.test(text || '') && !/\b(?:must|should|needs?|has|have|to|is|be|until|if|once|when)\b[^.!?\n]{0,40}\bpower[- ]cycled\b/i.test(text || '');
/** How long is left to Power Cycle, in seconds ("press Power Cycle in 43 seconds"), or null. */
export function cycleSeconds(text) {
  const m = /\bpower cycle\s+in\s+(\d+|an?)\s+(second|minute)/i.exec(text || '');
  return m ? (Number(m[1]) || 1) * (/^m/i.test(m[2]) ? 60 : 1) : null;
}

/**
 * Did the bomb end? → { how: 'boom' | 'defused', why: what was said before it } or null. A defused one: "🛡️ Bomb
 * Defused / @Player disarmed every module. The bomb is safe." "If / once / before the bomb is defused" in a rule is neither.
 */
export function bombOver(text) {
  for (const line of String(text || '').replace(/[*_`]/g, '').split('\n')) {
    const parts = line.trim().split(/(?<=[.!?])\s+/);
    for (const [i, s] of parts.entries()) {
      if (/\b(if|when|once|until|unless|before|after|would|will|to|can)\b.*\b(detonat|explod|blew|defus)/i.test(s)) continue;
      const how = /\bbomb (?:has |just |was |is )?(?:been )?(?:detonated|exploded|blew up|blown up)\b/i.test(s) ? 'boom'
        : /\bbomb (?:has |is |was |got )?(?:been |now )?(?:successfully |fully )?defused\b|\bdefused (?:the|this|your) bomb\b|\bdisarmed every module\b|\bbomb is safe\b/i.test(s) ? 'defused' : null;
      if (how) return { how, why: how === 'boom' ? parts.slice(0, i).join(' ') : '' };
    }
  }
  return null;
}

const ALIASES = {
  'Button': 'The Button', 'Word Search': 'Search', 'Knob': 'Knobs', 'Eye': 'The Eye', 'Simon': 'Simon Says', 'Morse': 'Morse Code',
  'Wire Sequence': 'Wire Sequences', 'Wire Placements': 'Wire Placement', 'Blue Screen': 'Bluescreen', 'Rubiks Cube': 'Rubik\'s Cube',
  'Whos on First': 'Who\'s On First',
  'Bomb Info': 'Batteries', // the serial and the batteries
};
const plain = (s) => String(s || '').replace(/[’‘`´]/g, '\'').replace(/\s+/g, ' ').trim();
// longest first: "Wire Sequences" and "Complex Wires" before "Wires"
const NAMES = [...Object.keys(KNOWN_MODULE_NAMES).map((n) => [n, n]), ...Object.entries(ALIASES)]
  .sort((a, b) => b[0].length - a[0].length)
  .map(([seen, name]) => ({ name, re: new RegExp(`(?:^|[^a-z])${seen.replace(/'/g, '\'?')}(?![a-z])(?:\\s*#\\s*(\\d))?`, 'i') }));

/**
 * The module a message is about, from its picture's description or its title ("`🪢` Wire Sequences #1
 * Module"), the first of `texts` that names one → { name, id, index (0 = #1; null: no number), solvable }.
 */
export function moduleIn(...texts) {
  for (const t of texts.map(plain)) {
    if (!t) continue;
    for (const { name, re } of NAMES) {
      const m = re.exec(t);
      if (!m) continue;
      const known = KNOWN_MODULE_NAMES[name];
      return { name, id: known.id, index: m[1] ? Math.max(0, Number(m[1]) - 1) : null, solvable: Boolean(known.isImplemented) };
    }
  }
  return null;
}

// ── bomb-choices.webp ───────────────────────────────────────────────────────────────────────────
/** The bombs' panels: the stretches of columns that aren't just the picture's background. → [{ x0, x1 }] */
export function offerBoxes({ data, width: W, height: H }) {
  const at = (x, y) => (y * W + x) * 4;
  const bg = at(Math.min(4, W - 1), H >> 1); // the margin left of the first panel
  const plainColumn = (x) => {
    let other = 0, n = 0;
    for (let y = 0; y < H; y += 3, n++) {
      const i = at(x, y);
      if (Math.max(Math.abs(data[i] - data[bg]), Math.abs(data[i + 1] - data[bg + 1]), Math.abs(data[i + 2] - data[bg + 2])) > 6) other++;
    }
    return other < n * 0.05;
  };
  const out = [];
  let from = -1;
  for (let x = 0; x <= W; x++) {
    const gap = x === W || plainColumn(x);
    if (!gap && from < 0) from = x;
    if (gap && from >= 0) { if (x - from > H * 0.4) out.push({ x0: from, x1: x - 1 }); from = -1; }
  }
  return out;
}

const columns = ({ data, width: W, height: H }, { x0, x1 }) => {
  const w = x1 - x0 + 1, out = new Uint8ClampedArray(w * H * 4);
  for (let y = 0; y < H; y++) out.set(data.subarray((y * W + x0) * 4, (y * W + x1 + 1) * 4), y * w * 4);
  return { data: out, width: w, height: H };
};

/** One bomb's panel → { modules: [names, in board order], sec }, or null when it isn't one. */
function readOffer(panel) {
  const timer = readTimer(panel);
  const modules = readBoard(panel).titles.map((t) => t.name).filter(Boolean);
  return timer && modules.length ? { modules, sec: timer.sec } : null;
}

/**
 * The bombs on a "Choose a Bomb" picture → [{ name, modules, sec }]. `page`: the message's (its bombs'
 * names go by it; null: the names aren't known, and the bomb is found by its modules).
 * `rest` is awaited between two bombs, so a page in use doesn't freeze while it reads (0.2 s each).
 */
export async function readOffers(img, page = null, rest = null) {
  const out = [];
  for (const [i, box] of offerBoxes(img).entries()) {
    if (i && rest) await rest();
    const offer = readOffer(columns(img, box));
    if (offer) out.push({ name: page ? BOMB_NAMES[(page - 1) * PER_PAGE + i] || null : null, ...offer, box });
  }
  return out;
}

const counted = (names) => names.reduce((m, n) => m.set(n, (m.get(n) || 0) + 1), new Map());
/** How alike two lists of modules are, copies counted, order not: 0 … 1. */
export function alike(a, b) {
  const A = counted(a), B = counted(b);
  let same = 0;
  for (const [n, k] of A) same += Math.min(k, B.get(n) || 0);
  return a.length || b.length ? same / Math.max(a.length, b.length) : 0;
}

/**
 * Which of the offered bombs is the one that went live: the one with its modules. A name ("You chose
 * Beta.", or picked on the page) and the message's minutes decide between bombs as alike.
 */
export function matchOffer(offers, modules, { chosen = null, sec = null } = {}) {
  const named = chosen ? offers.find((o) => o.name === chosen) || null : null;
  if (!modules.length) return named;
  let best = null, top = 0;
  for (const o of offers) {
    const share = alike(o.modules, modules);
    if (share < (o === named ? 0.4 : 0.6)) continue;
    const s = share + (o === named ? 0.2 : 0) + (sec != null && Math.abs(o.sec - sec) <= 45 ? 0.1 : 0);
    if (s > top) { top = s; best = o; }
  }
  return best;
}

/**
 * When the bomb went live, on this computer's clock. `posted`: Discord's time for the message. `skew`: how
 * far Discord's clock is ahead of this one (from a download's Date header, whole seconds, so under 2 s is
 * nothing). Never later than when the message was seen here.
 */
export function liveAt({ posted, seen, skew = 0 }) {
  return Math.min(seen, posted - (Math.abs(skew) >= 2000 ? skew : 0));
}

/**
 * The bomb's whole time, when the message's "in 5 minutes" is one of Discord's countdowns, which says what is
 * left now, rounded to the minute. age: ms since the bomb went live. A bomb's time is whole minutes.
 */
export const wholeTime = (left, age) => Math.max(60, Math.ceil((left + age / 1000) / 60 - 0.5) * 60);
