// Heist auto-send — reading the puzzle's instruction from a screenshot of the Discord tab.
// No Discord page access: this works on pixels only, like reading the screen yourself.
//
// 1. findPanels(): every puzzle picture on screen is a big white panel. matchPanel() picks the one showing the
//    picture that was just downloaded (an older puzzle can still be on screen, or the new one not painted yet);
//    its instruction is the 2–3 lines of text right above it. (reader.js puts the steps together.)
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

const isPanelPx = (data, i) => data[i] > 225 && data[i + 1] > 225 && data[i + 2] > 225;

/**
 * Every white picture on screen, lowest first: [{ x0, x1, top, bottom }] (x1 / bottom exclusive).
 * A picture is followed upwards by its left and right margins, which stay white whatever is printed between
 * them. (Asking for mostly-white rows never found Color Text: its two columns of words fill the row.)
 */
function findPanels(data, W, H, minW = 250, max = 6) {
  const white = (x, y) => isPanelPx(data, (y * W + x) * 4);
  const run = y => {
    let a = 0, b = 0, s = -1;
    for (let x = 0; x <= W; x++) {
      if (x < W && white(x, y)) { if (s < 0) s = x; }
      else if (s >= 0) { if (x - s > b - a) { a = s; b = x; } s = -1; }
    }
    return [a, b];
  };
  const out = [];
  for (let y = H - 1; y > 0 && out.length < max; y--) {
    let [x0, x1] = run(y);
    if (x1 - x0 < minW) continue;
    // rounded corners: the lowest row is a little short, the rows above it have the full width
    for (let yy = y - 1; yy > Math.max(0, y - 12); yy--) {
      const [a, b] = run(yy);
      if (a <= x0 && b >= x1 && (b - a) - (x1 - x0) < 40) { x0 = a; x1 = b; }
    }
    const band = Math.max(3, Math.round((x1 - x0) * 0.012));
    const edges = yy => {
      let l = 0, r = 0;
      for (let k = 1; k <= band; k++) { l += white(x0 + k, yy); r += white(x1 - 1 - k, yy); }
      return l >= band * 0.6 && r >= band * 0.6;
    };
    let top = y;
    while (top > 0 && edges(top - 1)) top--;
    if (y - top >= 40) out.push({ x0, x1, top, bottom: y + 1 });
    y = top;
  }
  return out;
}

/** Average brightness of a rectangle on a 64 × 24 grid: small enough to compare pictures of any size. */
function thumb(data, W, x0, y0, x1, y1) {
  const GW = 64, GH = 24, out = new Float64Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const xa = Math.floor(x0 + (x1 - x0) * gx / GW), xb = Math.max(xa + 1, Math.floor(x0 + (x1 - x0) * (gx + 1) / GW));
    const ya = Math.floor(y0 + (y1 - y0) * gy / GH), yb = Math.max(ya + 1, Math.floor(y0 + (y1 - y0) * (gy + 1) / GH));
    let sum = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      const i = (y * W + x) * 4;
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    out[gy * GW + gx] = sum / ((xb - xa) * (yb - ya));
  }
  return out;
}
/** 1 = the same picture, ~0 = unrelated. */
function similarity(a, b) {
  let ma = 0, mb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i] / a.length; mb += b[i] / a.length; }
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { const p = a[i] - ma, q = b[i] - mb; ab += p * q; aa += p * p; bb += q * q; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

const SAME_PICTURE = 0.85;
/**
 * Which panel shows the downloaded picture `pic` ({ data, width, height })?
 * → { panel, score, other }: panel null = not on screen (yet); other = a different puzzle of that shape is.
 */
function matchPanel(panels, data, W, pic) {
  const want = thumb(pic.data, pic.width, 0, 0, pic.width, pic.height), ar = pic.width / pic.height;
  let panel = null, score = 0, other = false;
  for (const p of panels) {
    const r = (p.x1 - p.x0) / (p.bottom - p.top) / ar;
    if (r < 0.88 || r > 1.14) continue;
    const s = similarity(want, thumb(data, W, p.x0, p.top, p.x1, p.bottom));
    if (s > score) score = s;
    if (s >= SAME_PICTURE && (!panel || s > panel.s)) panel = { ...p, s };
    else if (s < SAME_PICTURE) other = true;
  }
  return { panel, score, other };
}

const findMapPanel = (data, W, H, minW = 250) => findPanel(data, W, H, minW, isMapNavyPx);

/** The area to OCR: the text right above the panel (title + instruction), in screenshot pixels. */
function instructionRect(panel, W, scale = 1) {
  // Discord shows these pictures ~400 px wide at 100 % page zoom: a wider one means the text is bigger too
  scale = Math.max(scale, (panel.x1 - panel.x0) / 400);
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
 * The LAST match wins (newest text is lowest on screen). With `want`, only that kind counts.
 * guess: true = the number / colour had to be guessed from a misread ("z" → 2), so it's worth reading again.
 */
function parseInstruction(text, want = '') {
  const t = clean(text).toLowerCase();
  let out = null, m;
  const take = r => { if ((!want || r.kind === want) && (!out || r.at > out.at)) out = r; };
  // Digits → words: any "spell … digit(s) … left to right / right to left" sentence. Which digits: "only the
  // odd/even(-valued)" or "ignore odd/even(-valued)" (up to 120 characters before "spell"); otherwise all of them.
  const reSpell = /spell\s+([^.]{0,60}?)\bdigits?\b[\s\S]{0,60}?(left\s*to\s*right|right\s*to\s*left)/g;
  while ((m = reSpell.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 120), m.index);
    const only = m[1].match(/\b(odd|even)\b/);
    const ignore = before.match(/ignore\s+(?:all\s+|the\s+)*(odd|even)\b/);
    const parity = only ? only[1] : ignore ? (ignore[1] === 'odd' ? 'even' : 'odd') : 'normal';
    take({ kind: 'words', key: parity + (/right\s*to\s*left/.test(m[2]) ? 'RL' : 'LR'), at: m.index });
  }
  // OCR slips seen on Discord text: "2" read as "z", "5" as "s", "1" as "l"/"i", "the" as "tne"/"thc"
  const reShift = /sh[il1]ft\s*every\s*[l1i]etter\s*([0-9]{1,2}|[a-z0-9|!\[\]]{1,6})\s*(?:places?\s+|steps?\s+|letters?\s+)?to\s*t[hn]\w?\s*(right|left|r[il1]ght|[l1i]eft)/g;
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const LOOKS = { z: '2', s: '5', l: '1', i: '1', o: '0', b: '8', g: '9', t: '7', a: '4', '|': '1', '!': '1', '[': '1', ']': '1' };
  const ocrNum = w => {
    if (/^\d+$/.test(w)) return Number(w) >= 1 && Number(w) <= 25 ? Number(w) : null;
    if (NUM[w] != null) return NUM[w];
    const d = [...w].map(c => /\d/.test(c) ? c : LOOKS[c]).join('');
    return w.length <= 2 && /^\d+$/.test(d) && Number(d) >= 1 && Number(d) <= 25 ? Number(d) : null;
  };
  while ((m = reShift.exec(t))) {
    const n = ocrNum(m[1]);
    m[2] = /r/.test(m[2]) ? 'right' : 'left';
    if (n != null) take({ kind: 'caesar', shift: m[2] === 'left' ? -n : n, at: m.index, guess: !/^\d+$/.test(m[1]) && NUM[m[1]] == null });
  }
  // Sort: "sort the numbers descending" / "in ascending order" / "from largest to smallest" …
  const reSort = /sort\s+(?:the\s+)?(?:numbers?|values?|digits?)?[^.]{0,30}?\b(ascending|descending|increasing|decreasing|(?:smallest|lowest|largest|highest|biggest)\s+(?:to|first))/g;
  while ((m = reSort.exec(t))) {
    const w = m[1];
    const desc = /^(descending|decreasing|largest|highest|biggest)/.test(w);
    take({ kind: 'sort', order: desc ? 'desc' : 'asc', at: m.index });
  }
  // Color Text: "Type all 3 words written in RED, separated by spaces (any order)."
  // The colour word is the one OCR gets wrong most ("0RANGE", "PURPIE", "BIUE", "orange," glued to the comma),
  // so it is matched loosely: the word after "written in" / "words in", closest colour name within 2 edits.
  const reColor = /\b(?:w[o0]rds?\s*(?:written|wr[il1]tten|colou?red)?\s*[il1]n|wr[il1]tten\s*[il1]n)\s*[^a-z0-9]{0,3}([a-z0-9]{2,8})/g;
  while ((m = reColor.exec(t))) {
    const color = closestColor(m[1]);
    // "all 3 words": how many the answer must have (checked before copying)
    const n = t.slice(Math.max(0, m.index - 12), m.index).match(/\ball\s*([1-9])\s*$/);
    if (color) take({ kind: 'colortext', color, count: n ? Number(n[1]) : 0, at: m.index, guess: m[1] !== color });
  }
  // A newer instruction of this kind further down that could not be read: the older one is not the answer
  const lastAt = re => { let at = -1; while ((m = re.exec(t))) at = m.index; return at; };
  if (out && out.kind === 'caesar' && lastAt(/sh[il1]ft\s*every/g) > out.at) out = null;
  else if (out && out.kind === 'colortext' && lastAt(/wr[il1]tten\s*[il1]n/g) > out.at + 12) out = null;
  if (out) { delete out.at; if (!out.guess) delete out.guess; }
  return out;
}

/**
 * Is this OCR'd text good enough? With `want` (the puzzle kind the app found: words / caesar / sort / colortext)
 * only an instruction of that kind counts. Otherwise the text above an OLDER puzzle (the panel finder can
 * land on one) would be accepted, and the newest instruction never read.
 */
function instructionFits(text, { map = false, want = '' } = {}) {
  if (map) return !!parseMapFloor(text);
  const rule = parseInstruction(text, want);
  if (want) return !!rule;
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

/** Which map the title says it is: "💨 Vent Map: Oakridge Bank (Floor 1/4)" → true, "🗺️ Heist Map: …" → false, no title → null. */
function parseVentMap(text) {
  const m = /\b(vent|heist)\s*map\b/i.exec(clean(text));
  return m ? m[1].toLowerCase() === 'vent' : null;
}

const shiftLetters = (s, by) => [...String(s).toUpperCase().replace(/[^A-Z]/g, '')]
  .map(c => String.fromCharCode(65 + ((((c.charCodeAt(0) - 65 + by) % 26) + 26) % 26))).join('');

if (typeof module !== 'undefined') module.exports = { instructionFits, closestColor, findPanel, findPanels, matchPanel, findMapPanel, instructionRect, parseInstruction, parseMapFloor, parseVentMap, mentionOf, shiftLetters };
