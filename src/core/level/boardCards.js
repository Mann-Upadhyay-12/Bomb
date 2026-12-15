// A picture of the whole bomb (the 3×3 board of module cards, dropped or pasted anywhere) → one picture
// per card, at the size a module picture comes in (440 × 440), for that module's own picture reader.
// The cards on the board are the module pictures drawn smaller: the title's cap height tells how much
// (24 px on a 440-px module picture), and where the card is (the title sits 34 px below its top).
//
// Plain image data in and out ({ data, width, height }), so it runs in the tests as it does in the app.

export const CARD_SIZE = 440;
const TITLE_CAP = 24;   // the title's cap height on a module picture
const TITLE_TOP = 34;   // the title's top, from the card's top

/** Where card `title` (a readBoard title, with its box) sits on the board: { x, y, size } in board px. */
export function cardRect(title, titleH) {
  const s = TITLE_CAP / titleH;
  const size = CARD_SIZE / s;
  const cx = (title.box.x0 + title.box.x1) / 2;
  return { x: cx - size / 2, y: title.box.y0 - TITLE_TOP / s, size };
}

/** The titles' cap height on the board: the most common one (a J or Q hangs below the line). */
export function boardTitleHeight(titles) {
  const hs = titles.map((t) => t.box.y1 - t.box.y0 + 1).sort((a, b) => a - b);
  return hs.length ? hs[Math.floor((hs.length - 1) / 3)] : 0;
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

/**
 * The board's cards: [{ name, index (n-th card of that module on the board), image (440 × 440) }], in
 * board order. `titles` = readBoard(board).titles (read on this same image data).
 */
export function boardCards(img, titles) {
  const titleH = boardTitleHeight(titles);
  if (!titleH) return [];
  const seen = {};
  return titles.filter((t) => t.name).map((t) => {
    const index = seen[t.name] = (seen[t.name] ?? -1) + 1;
    return { name: t.name, index, led: t.led || null, image: cropScaled(img, cardRect(t, titleH)) };
  });
}
