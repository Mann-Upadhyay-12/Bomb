// A picture of the whole bomb (the 3×3 board of module cards, dropped or pasted anywhere) → one picture
// per card, at the size a module picture comes in (440 × 440), for that module's own picture reader.
// The cards on the board are the module pictures drawn smaller. How much: from the distance between two
// cards (their titles' middles), which is 461.5 px at a module picture's size. The title's cap height
// (24 px there, 34 px below the card's top) says it too, but on a board it is only 15 or 16 px, so the
// size came out 2-8 % wrong and a small thing near a cell's edge was cut off (Search's J, 2026-12-31).
//
// Plain image data in and out ({ data, width, height }), so it runs in the tests as it does in the app.

export const CARD_SIZE = 440;
const TITLE_CAP = 24;   // the title's cap height on a module picture
const TITLE_TOP = 33;   // the title's top, from the card's top
const PITCH = 461.5;    // from one card to the next, across and down

/** Where card `title` (a readBoard title, with its box) sits on the board: { x, y, size } in board px.
 *  s = boardScale. */
export function cardRect(title, s) {
  const size = CARD_SIZE / s;
  const cx = (title.box.x0 + title.box.x1) / 2;
  return { x: cx - size / 2, y: title.box.y0 - TITLE_TOP / s, size };
}

/** The titles' cap height on the board: the most common one (a J or Q hangs below the line). */
export function boardTitleHeight(titles) {
  const hs = titles.map((t) => t.box.y1 - t.box.y0 + 1).sort((a, b) => a - b);
  return hs.length ? hs[Math.floor((hs.length - 1) / 3)] : 0;
}

const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

/** How many times bigger a module picture is than the board's cards. */
export function boardScale(titles) {
  const titleH = boardTitleHeight(titles);
  if (!titleH) return 0;
  const byCap = TITLE_CAP / titleH;
  // neighbours' distances: across from the titles' middles, down from their tops
  const mid = (t) => (t.box.x0 + t.box.x1) / 2;
  const gaps = [];
  for (const a of titles) for (const b of titles) {
    if (a.row === b.row && mid(b) > mid(a)) gaps.push(mid(b) - mid(a));
    else if (b.row === a.row + 1) gaps.push(b.box.y0 - a.box.y0);
  }
  // a gap over a card whose title wasn't read is twice as long: the neighbours' are the ones that agree
  // with the letters' size
  const near = gaps.filter((g) => Math.abs(Math.log(PITCH / g / byCap)) < 0.12);
  return near.length ? PITCH / median(near) : byCap;
}

/** A square of the board, resampled (bilinear) to size × size. Outside the picture: the board's dark grey. */
export function cropScaled(img, rect, size = CARD_SIZE) {
  const { data: src, width: W, height: H } = img;
  const out = new Uint8ClampedArray(size * size * 4);
  const f = rect.size / size;
  for (let y = 0; y < size; y++) {
    const sy = rect.y + (y + 0.5) * f - 0.5;
    const y0 = Math.floor(sy), wy = sy - y0;
    for (let x = 0; x < size; x++) {
      const sx = rect.x + (x + 0.5) * f - 0.5;
      const x0 = Math.floor(sx), wx = sx - x0;
      const o = (y * size + x) * 4;
      if (x0 < 0 || y0 < 0 || x0 + 1 >= W || y0 + 1 >= H) {
        out[o] = 32; out[o + 1] = 34; out[o + 2] = 40; out[o + 3] = 255;
        continue;
      }
      const i00 = (y0 * W + x0) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4;
      for (let k = 0; k < 3; k++) {
        const top = src[i00 + k] * (1 - wx) + src[i10 + k] * wx;
        const bot = src[i01 + k] * (1 - wx) + src[i11 + k] * wx;
        out[o + k] = top * (1 - wy) + bot * wy;
      }
      out[o + 3] = 255;
    }
  }
  return { data: out, width: size, height: size };
}

/** One card by its module's name (its first, 440 × 440), or null when the board has none. */
export function cardImage(img, titles, name) {
  const t = titles.find((x) => x.name === name), scale = t ? boardScale(titles) : 0;
  return scale ? cropScaled(img, cardRect(t, scale)) : null;
}

/**
 * The board's cards: [{ name, index (n-th card of that module on the board), image (440 × 440) }], in
 * board order. `titles` = readBoard(board).titles (read on this same image data).
 */
export function boardCards(img, titles) {
  const scale = boardScale(titles);
  if (!scale) return [];
  const seen = {};
  return titles.filter((t) => t.name).map((t) => {
    const index = seen[t.name] = (seen[t.name] ?? -1) + 1;
    return { name: t.name, index, led: t.led || null, image: cropScaled(img, cardRect(t, scale)) };
  });
}
