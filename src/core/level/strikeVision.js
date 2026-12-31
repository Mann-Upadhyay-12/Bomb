// The strikes on a picture of the bomb during the game: the small panel over the top row of modules with
// two ✗. A dark ✗ = not made yet, a glowing one = a strike, so the lit ones are counted: 0, 1 or 2.
//
// The panel is always at the same place from the modules' titles (measured on a real board, 2026-12-31,
// tests/fixtures/bomb_overview_strikes0.png): in units of the distance between two cards, the ✗ are
// 0.296 above the top row's titles and 0.133 left and right of the board's middle.
const UP = 87 / 294, SIDE = 39 / 294, ARM = 15 / 294, SLACK = 9 / 294;
const LIT = 110; // brightest channel: a dark ✗ is (42, 23, 25)
const RED = 8;   // a dark ✗ is this much redder than the black panel around it

const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

/** Distance between two neighbouring cards (the same across and down), from the titles' middles. */
function cardPitch(mids) {
  const gaps = [];
  for (const a of mids) for (const b of mids) {
    if (a.row === b.row ? b.x > a.x : b.row === a.row + 1) gaps.push(a.row === b.row ? b.x - a.x : b.y - a.y);
  }
  return gaps.length ? Math.min(...gaps) : null;
}

/** titles: readBoard's. → 0, 1 or 2; null when the picture has no strike panel (older pictures, a crop). */
export function readStrikes({ data, width: W, height: H }, titles) {
  if (!titles || titles.length < 2) return null;
  const mids = titles.map((t) => ({ row: t.row, x: (t.box.x0 + t.box.x1) / 2, y: (t.box.y0 + t.box.y1) / 2 }));
  const u = cardPitch(mids);
  if (!u) return null;
  const top = Math.min(...mids.map((m) => m.row));
  const cy = median(mids.filter((m) => m.row === top).map((m) => m.y)) - UP * u;
  const xs = mids.map((m) => m.x);
  const middles = [(Math.min(...xs) + Math.max(...xs)) / 2, W / 2]; // the second: a title at the edge wasn't read
  const at = (x, y) => {
    const X = Math.round(x), Y = Math.round(y);
    if (X < 0 || Y < 0 || X >= W || Y >= H) return null;
    const i = (Y * W + X) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  // one ✗ around (x, y): on its middle and four arms, and dark between the arms
  const cross = (x, y) => {
    const on = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => at(x + a * ARM * u, y + b * ARM * u));
    const off = [[0, -1.3], [0, 1.3], [-1.3, 0], [1.3, 0]].map(([a, b]) => at(x + a * ARM * u, y + b * ARM * u));
    if (on.includes(null) || off.includes(null)) return null;
    const redOf = ([r, g, b]) => r - Math.max(g, b), max = (p) => Math.max(...p);
    const around = median(off.map(max));
    // the arms stand out from what's between them (a lit ✗ throws a glow there, so by how much matters)
    const drawn = on.filter((p) => redOf(p) >= RED && max(p) >= around * 1.5).length;
    if (drawn < 5) return null;
    return { lit: on.filter((p) => max(p) >= LIT).length >= 4 };
  };
  const step = Math.max(1, u / 294);
  for (const cx of middles) {
    for (let d = 0; d <= SLACK * u; d += step * 2) {
      for (const [dx, dy] of d ? [[0, d], [0, -d], [d, 0], [-d, 0], [d, d], [d, -d], [-d, d], [-d, -d]] : [[0, 0]]) {
        const pair = [-1, 1].map((s) => cross(cx + dx + s * SIDE * u, cy + dy));
        if (pair[0] && pair[1]) return pair.filter((p) => p.lit).length;
      }
    }
  }
  return null;
}
