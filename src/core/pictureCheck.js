// Every picture a module's picture box takes is looked at first (2026-12-13): is it this module's?
// Module pictures carry the module's title at the top (PIANO, MAZE …), the same orange title the level
// generator reads on a board (levelVision.js). This costs 1–25 ms (measured on the test pictures) and
// tells three things:
//   - another module's picture (a MAZE picture pasted into Piano): the box says so, nothing is read —
//     a wrong picture once crashed the whole site through the Rubik's Cube reader;
//   - a picture of the whole bomb (3 or more titles on 2 or more rows): boardDrop.js takes it;
//   - no title (a manual, a table, a cropped picture): read as before.
import { readBoard, imageToData, boardIsRed } from './level/levelVision.js';
import { readTimer } from './level/timerVision.js';
import { readStrikes } from './level/strikeVision.js';
import { cardAlone, panelAlone, EDGE_RGB } from './level/cardFrame.js';
import { KNOWN_MODULE_NAMES } from './sectionsData.js';

const SURE = 0.6; // a title this alike to a reference is that module's (every test picture: ≥ 0.68)
// a picture box whose module is another one's on the board (Level 6.4's five Chess in one window)
const SAME_AS = { chess63: 'chess' };

/** Plain image data (the tests) → what the picture is. */
export function inspectData(data) {
  const { titles } = readBoard(data);
  const rows = new Set(titles.map((t) => t.row)).size;
  if (titles.length >= 3 && rows >= 2) {
    // the selection screen has the bomb's timer UNDER the board
    const lowest = Math.max(...titles.map((t) => t.box.y1));
    const t = readTimer(data);
    const timer = t && t.box.y0 > lowest ? t : null;
    return { kind: 'board', titles, timer, red: boardIsRed(data).red, strikes: readStrikes(data, titles), data };
  }
  const sure = titles.filter((t) => t.name && t.score >= SURE && !t.unsure);
  if (sure.length) {
    const names = [...new Set(sure.map((t) => t.name))];
    return { kind: 'module', frame: titles.length === 1 ? cardAlone(data, sure) : null, names, ids: names.map((n) => (KNOWN_MODULE_NAMES[n] ? KNOWN_MODULE_NAMES[n].id || null : null)) };
  }
  return { kind: 'none', frame: titles.length ? null : panelAlone(data) };
}

/** A loaded <img> → what the picture is (big pictures are read at ≤ 1400 px). */
export function inspectPicture(img) {
  const data = imageToData(img, 1400);
  return { ...inspectData(data), at: data.width / img.naturalWidth };
}

/**
 * The picture a module's reader gets: a module's card cut out of what's around it, a manual without its
 * margin (`info.frame`, level/cardFrame.js), or the picture itself when it's just that already.
 */
export function framed(img, info) {
  const f = info && info.frame;
  if (!f) return img;
  const k = 1 / (info.at || 1), cv = document.createElement('canvas');
  cv.width = Math.round(f.w * k); cv.height = Math.round(f.h * k);
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = `rgb(${EDGE_RGB.join(',')})`;
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, Math.round(-f.x * k), Math.round(-f.y * k));
  cv.naturalWidth = cv.width; cv.naturalHeight = cv.height; // the readers take an <img>
  return cv;
}

/** The same for a module that reads the picture's file. Not a GIF: its frames would be lost. */
export function framedFile(img, info, file) {
  if (!file || !info || !info.frame || file.type === 'image/gif') return file;
  const bytes = atob(framed(img, info).toDataURL('image/png').split(',')[1]);
  return new File([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], file.name || 'picture.png', { type: 'image/png' });
}

/** A board picture whose titles are all this module's: its own strip (a Maze manual of 3+ mazes, a
 *  Diagram strip on two rows), not a picture of the whole bomb. */
export function ownStrip(info, moduleId) {
  if (!info || info.kind !== 'board' || !moduleId) return false;
  const mine = SAME_AS[moduleId] || moduleId;
  return info.titles.every((t) => t.name && KNOWN_MODULE_NAMES[t.name] && KNOWN_MODULE_NAMES[t.name].id === mine);
}

/** The picture is only other modules' (a known title, none of them this module's): → their names, else null. */
export function otherModules(info, moduleId) {
  if (!info || info.kind !== 'module' || !moduleId) return null;
  const mine = SAME_AS[moduleId] || moduleId;
  if (info.ids.includes(mine)) return null;
  // a title we know but no module here has (Pressure, The Eye): still not this module's
  return info.names;
}
