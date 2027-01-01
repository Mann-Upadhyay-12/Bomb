// The vents on the Map tab's normal view: a faint lime outline of the ducts seen so far, and a ring on every vent opening.
// The openings come from the floor's own screenshots (mapFloors.js recognises the grille), the ducts from the vent maps.
const COLS = 24, ROWS = 18, TILE = 640 / 26;
const mid = (i) => (i + 1.5) * TILE;
const COLOR = '#c6f24e', ALPHA = 0.65; // lime: no other marking on the map has it, and it shows on the purple camera zones

/** Tiles of the vent openings seen on this floor (track: what mapFloors.js knows about it). */
export const ventOpenings = (track) =>
  track.evidence ? track.evidence.objects.flatMap((o, k) => (o === 'grille' ? [k] : [])) : [];

/**
 * The duct tiles of a vent map, added to those known before. frame: readFrame() of the picture.
 * Ducts are one tile wide. A picture whose tiles form whole areas shows something else, and adds nothing.
 */
export function addDucts(known, frame) {
  const on = frame.visible, has = (x, y) => x < COLS && y < ROWS && on[y * COLS + x];
  let tiles = 0, blocks = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (!has(x, y)) continue;
    tiles++;
    if (has(x + 1, y) && has(x, y + 1) && has(x + 1, y + 1)) blocks++;
  }
  if (!tiles || blocks > tiles * 0.1) return known;
  return on.map((v, k) => +(v || (known && known[k]) || 0));
}

let sheet = null;
/** Draws the ducts (addDucts, may be null) and the openings (tile numbers) onto a 640 × 493 map. */
export function drawVentPath(ctx, ducts, openings, makeCanvas = () => document.createElement('canvas')) {
  if (!openings.length && !(ducts && ducts.some(Boolean))) return;
  sheet = sheet || makeCanvas();
  sheet.width = 1280; sheet.height = 986; // twice the size, so the hairlines stay smooth; this also empties it
  const c = sheet.getContext('2d');
  c.scale(2, 2);
  c.strokeStyle = COLOR; c.lineCap = 'square'; c.lineJoin = 'miter';
  const pipe = (width) => {
    c.lineWidth = width; c.beginPath();
    (ducts || []).forEach((v, k) => {
      if (!v) return;
      const x = k % COLS, y = (k - x) / COLS;
      c.moveTo(mid(x) - 0.01, mid(y)); c.lineTo(mid(x), mid(y)); // a tile on its own shows too
      if (x + 1 < COLS && ducts[k + 1]) { c.moveTo(mid(x), mid(y)); c.lineTo(mid(x + 1), mid(y)); }
      if (y + 1 < ROWS && ducts[k + COLS]) { c.moveTo(mid(x), mid(y)); c.lineTo(mid(x), mid(y + 1)); }
    });
    c.stroke();
  };
  const rings = (draw) => openings.forEach((k) => { c.beginPath(); c.arc(mid(k % COLS), mid(Math.floor(k / COLS)), 10.5, 0, 2 * Math.PI); draw(); });
  pipe(11);
  c.globalCompositeOperation = 'destination-out'; // hollow: only the two edges stay
  pipe(8.6);
  rings(() => c.fill());
  c.globalCompositeOperation = 'source-over';
  c.lineWidth = 1.5;
  rings(() => c.stroke());
  ctx.save();
  ctx.globalAlpha = ALPHA;
  ctx.drawImage(sheet, 0, 0, 640, 493);
  ctx.restore();
}
