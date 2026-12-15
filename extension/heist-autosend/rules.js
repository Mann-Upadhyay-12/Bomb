// Heist auto-send — reading the puzzle's instruction from a screenshot of the Discord tab.
// No Discord page access: this works on pixels only, like reading the screen yourself.
//
// 1. findPanel(): the puzzle picture (Glass digits, Caesar letters) is a big white panel. The bottom-most one
//    on screen is the newest puzzle, and its instruction is the 2–3 lines of text right above it.
// 2. That strip is OCR'd (Tesseract, bundled in ocr/), ~0.15 s instead of 1–2 s for the whole screen.
// 3. parseInstruction() turns the sentence into what to copy.

const isWhitePx = (data, i) => data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235;
const isMapNavyPx = (data, i) => Math.abs(data[i] - 5) + Math.abs(data[i + 1] - 13) + Math.abs(data[i + 2] - 22) <= 28;

/** Bottom-most panel at least `minW` px wide matching `matchPx`: { x0, x1, top, bottom } or null. */
function findPanel(data, W, H, minW = 250, matchPx = isWhitePx) {
  const match = (x, y) => matchPx(data, (y * W + x) * 4);
  const longestRun = y => {
    let best = [0, 0], s = -1;
    for (let x = 0; x <= W; x++) {
      if (x < W && match(x, y)) { if (s < 0) s = x; }
      else if (s >= 0) { if (x - s > best[1] - best[0]) best = [s, x]; s = -1; }
    }
    return best;
  };
  for (let y = H - 1; y > 0; y--) {
    const [x0, x1] = longestRun(y);
    if (x1 - x0 < minW) continue;
    // go up while most of the row matches (digits / letters / lit map area break single runs)
    const share = yy => { let n = 0; for (let x = x0; x < x1; x++) n += match(x, yy); return n / (x1 - x0); };
    let top = y;
    while (top > 0 && share(top - 1) > 0.6) top--;
    if (y - top < 40) { y = top; continue; } // a thin strip (a line, a button), not a panel
    return { x0, x1, top, bottom: y };
  }
  return null;
}

const findMapPanel = (data, W, H, minW = 250) => findPanel(data, W, H, minW, isMapNavyPx);

/** The area to OCR: the text right above the panel (title + instruction), in screenshot pixels. */
function instructionRect(panel, W, scale = 1) {
  const x = Math.max(0, panel.x0 - Math.round(20 * scale));
  const y = Math.max(0, panel.top - Math.round(140 * scale));
  const w = Math.min(W - x, panel.x1 - panel.x0 + Math.round(40 * scale));
  const h = Math.max(1, panel.top - Math.round(6 * scale) - y);
  return { x, y, w, h };
}

const clean = t => String(t || '').replace(/\s+/g, ' ').trim();

const COLOR_NAMES = ['green', 'purple', 'orange', 'red', 'blue', 'black'];
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** OCR'd word → colour name, or null. 0→o, 1/l/i alike; up to 1 edit for short names, 2 for long ones. */
function closestColor(word) {
  const w = String(word).toLowerCase().replace(/0/g, 'o').replace(/[1|]/g, 'l');
  let best = null, bd = Infinity;
  for (const c of COLOR_NAMES) {
    const dist = editDistance(w, c);
    if (dist < bd) { bd = dist; best = c; }
  }
  return bd <= (best.length <= 4 ? 1 : 2) ? best : null;
}

/**
 * What the instruction asks for, or null if it isn't one of the rules we know.
 *   Glass:  "… Ignore odd-valued digits (…). Spell only the even-valued digits as words, from left to right."
 *           → { kind: 'words', key: 'evenLR' }   (keys match the app: normal/even/odd × LR/RL)
 *   Guard:  "Spell every displayed digit as a word, from left to right." → { kind: 'words', key: 'normalLR' }
 *   Caesar: "… shift every letter 5 to the right in the alphabet …" → { kind: 'caesar', shift: 5 }
 *   Sort:   "… sort the numbers Descending …" → { kind: 'sort', order: 'desc' }
 * The LAST match wins (newest text is lowest on screen).
 */
function parseInstruction(text) {
  const t = clean(text).toLowerCase();
  let out = null, m;
  // Digits → words: any "spell … digit(s) … left to right / right to left" sentence. Which digits: "only the
  // odd/even(-valued)" or "ignore odd/even(-valued)" (up to 120 characters before "spell"); otherwise all of them.
  const reSpell = /spell\s+([^.]{0,60}?)\bdigits?\b[\s\S]{0,60}?(left\s*to\s*right|right\s*to\s*left)/g;
  while ((m = reSpell.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 120), m.index);
    const only = m[1].match(/\b(odd|even)\b/);
    const ignore = before.match(/ignore\s+(?:all\s+|the\s+)*(odd|even)\b/);
    const parity = only ? only[1] : ignore ? (ignore[1] === 'odd' ? 'even' : 'odd') : 'normal';
    out = { kind: 'words', key: parity + (/right\s*to\s*left/.test(m[2]) ? 'RL' : 'LR'), at: m.index };
  }
  // OCR slips seen on Discord text: "2" read as "z", "5" as "s", "1" as "l"/"i", "the" as "tne"/"thc"
  const reShift = /sh[il1]ft\s*every\s*[l1i]etter\s*([0-9]{1,2}|[a-z0-9]{1,6})\s*(?:places?\s+|steps?\s+|letters?\s+)?to\s*t[hn]\w?\s*(right|left|r[il1]ght|[l1i]eft)/g;
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const LOOKS = { z: '2', s: '5', l: '1', i: '1', o: '0', b: '8', g: '9', t: '7', a: '4' };
  const ocrNum = w => {
    if (/^\d+$/.test(w)) return Number(w);
    if (NUM[w] != null) return NUM[w];
    const d = [...w].map(c => /\d/.test(c) ? c : LOOKS[c]).join('');
    return w.length <= 2 && /^\d+$/.test(d) && Number(d) >= 1 && Number(d) <= 25 ? Number(d) : null;
  };
  while ((m = reShift.exec(t))) {
    const n = ocrNum(m[1]);
    m[2] = /r/.test(m[2]) ? 'right' : 'left';
    if (n != null && (!out || m.index > out.at)) out = { kind: 'caesar', shift: m[2] === 'left' ? -n : n, at: m.index };
  }
  // Sort: "sort the numbers descending" / "in ascending order" / "from largest to smallest" …
  const reSort = /sort\s+(?:the\s+)?(?:numbers?|values?|digits?)?[^.]{0,30}?\b(ascending|descending|increasing|decreasing|(?:smallest|lowest|largest|highest|biggest)\s+(?:to|first))/g;
  while ((m = reSort.exec(t))) {
    const w = m[1];
    const desc = /^(descending|decreasing|largest|highest|biggest)/.test(w);
    if (!out || m.index > out.at) out = { kind: 'sort', order: desc ? 'desc' : 'asc', at: m.index };
  }
  // Color Text: "Type all 3 words written in RED, separated by spaces (any order)."
  // The colour word is the one OCR gets wrong most ("0RANGE", "PURPIE", "BIUE", "orange," glued to the comma),
  // so it is matched loosely: the word after "written in" / "words in", closest colour name within 2 edits.
  const reColor = /\b(?:w[o0]rds?\s*(?:written|wr[il1]tten|colou?red)?\s*[il1]n|wr[il1]tten\s*[il1]n)\s*[^a-z0-9]{0,3}([a-z0-9]{2,8})/g;
  while ((m = reColor.exec(t))) {
    const color = closestColor(m[1]);
    if (color && (!out || m.index > out.at)) out = { kind: 'colortext', color, at: m.index };
  }
  if (out) delete out.at;
  return out;
}

/**
 * Is this OCR'd text good enough? With `want` (the puzzle kind the app found: words / caesar / sort / colortext)
 * only an instruction of that kind counts. Otherwise the text above an OLDER puzzle (the panel finder can
 * land on one) would be accepted, and the newest instruction never read.
 */
function instructionFits(text, { map = false, want = '' } = {}) {
  if (map) return !!parseMapFloor(text);
  const rule = parseInstruction(text);
  if (want) return !!(rule && rule.kind === want);
  return !!(rule || mentionOf(text));
}

/** Who the instruction is for (shown in the notification only): the "@Name," it starts with, or ''. */
function mentionOf(text) {
  const t = clean(text);
  let m, who = '';
  const re = /@([^,@\n]{1,40}?)\s*,\s*(?:shift|shatter|decode|sort|spell|type|reply|ignore|enter|answer|read)/gi;
  while ((m = re.exec(t))) who = m[1].trim();
  return who;
}

/** Map floor from Discord's header ("🗺️ Heist Map: Crownstone Bank (Floor 1/3)") → 1–5, or null. */
function parseMapFloor(text) {
  const t = clean(text);
  let m, floor = null;
  const re = /\bfloor\s*(\d+)\s*\/\s*\d+/gi;
  while ((m = re.exec(t))) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 5) floor = n;
  }
  return floor;
}

const shiftLetters = (s, by) => [...String(s).toUpperCase().replace(/[^A-Z]/g, '')]
  .map(c => String.fromCharCode(65 + ((((c.charCodeAt(0) - 65 + by) % 26) + 26) % 26))).join('');

if (typeof module !== 'undefined') module.exports = { instructionFits, closestColor, findPanel, findMapPanel, instructionRect, parseInstruction, parseMapFloor, mentionOf, shiftLetters };
