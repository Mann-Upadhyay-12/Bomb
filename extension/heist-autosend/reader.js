// Heist auto-send — from a screenshot to the instruction. Needs a page (canvas): the background page in
// Firefox, offscreen.html in Chromium. The rules themselves are in rules.js.

async function toPixels(dataUrl) {
  // Not new Image() + img.decode(): in Brave's (hidden) offscreen document decode() never resolves.
  const img = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // see-through pictures: on white, like on screen
  g.drawImage(img, 0, 0);
  img.close();
  return { canvas: c, width: c.width, height: c.height, data: g.getImageData(0, 0, c.width, c.height).data };
}

/** OCR a part of the screenshot; dark-theme text is inverted to dark-on-white first. */
async function readRect(canvas, r, k, ocr) {
  // k > 1 enlarges the strip first: Discord's ~15 px text is where Tesseract slips ("2" → "z", ORANGE → 0RANGE)
  const o = document.createElement('canvas');
  o.width = Math.round(r.w * k); o.height = Math.round(r.h * k);
  const g = o.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, r.x, r.y, r.w, r.h, 0, 0, o.width, o.height);
  const id = g.getImageData(0, 0, o.width, o.height), d = id.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const dark = sum / (d.length / 4) < 128;
  for (let i = 0; i < d.length; i += 4) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = dark ? 255 - v : v;
  }
  g.putImageData(id, 0, 0);
  return (await (await ocr()).recognize(o)).data.text;
}

/**
 * shot: { dataUrl, tabWidth }. opts:
 *   map       read the floor above the map picture
 *   picUrl    the downloaded puzzle picture: only the text above that same picture on screen counts
 *   want      the kind of instruction expected (words / caesar / sort / colortext), '' = any
 *   anywhere  don't look for the picture: the lowest instruction of that kind on screen
 * → { text, rule, mention, floor, how, found, other, score }. found = the picture is on screen,
 *   other = it isn't, but a different puzzle is (so nothing on screen may be used).
 */
async function readShot({ dataUrl, tabWidth }, { map = false, want = '', picUrl = '', anywhere = false }, ocr) {
  const shot = await toPixels(dataUrl);
  const pic = picUrl ? await toPixels(picUrl) : null;
  return readPixels(shot, shot.width / (tabWidth || shot.width), { map, want, pic, anywhere },
    (r, k) => readRect(shot.canvas, r, k, ocr));
}

/** The steps, on plain pixels ({ data, width, height }); read(rect, zoom) → text. */
async function readPixels(shot, scale, { map = false, want = '', pic = null, anywhere = false }, read) {
  const { data, width: W, height: H } = shot;
  const minW = Math.round(250 * scale), zoom = scale >= 2 ? 1 : 2;
  const result = (text, how, extra = {}) =>
    ({ text, rule: parseInstruction(text, want), mention: mentionOf(text), floor: parseMapFloor(text), how, ...extra });
  const below = share => { const y = Math.round(H * share); return { x: 0, y, w: W, h: H - y }; };

  if (map) {
    const panel = findMapPanel(data, W, H, minW);
    if (panel) {
      const text = await read(instructionRect(panel, W, scale), zoom);
      if (instructionFits(text, { map })) return result(text, 'text above the map picture');
    }
    return result(await read(below(0.45), 1), 'lower half of the screen');
  }

  if (anywhere) {
    let last = null;
    for (const [share, k, how] of [[0.45, 1, 'lower half of the screen'], [0.75, zoom, 'bottom of the screen, enlarged'], [0, zoom, 'whole screen, enlarged']]) {
      const r = result(await read(below(share), k), how);
      if (r.rule && !r.rule.guess) return r;
      if (!last || (r.rule && !last.rule)) last = r;
    }
    return last;
  }

  // half the usual width: in a narrow window Discord shrinks the picture
  const { panel, score, other } = matchPanel(findPanels(data, W, H, Math.round(minW * 0.6)), data, W, pic);
  const seen = { found: !!panel, other: !panel && other, score: Math.round(score * 100) / 100 };
  if (!panel) return { text: '', rule: null, mention: '', floor: null, how: other ? 'only a different puzzle on screen' : 'puzzle picture not on screen', ...seen };
  let best = null;
  for (const k of [zoom, zoom + 1, zoom + 0.5]) { // read again, at another size, when it isn't clear
    const r = result(await read(instructionRect(panel, W, scale), k), `text above the puzzle picture (×${k})`, seen);
    if (r.rule && !r.rule.guess) return r;
    if (!best || (r.rule && !best.rule)) best = r;
  }
  return best;
}

if (typeof module !== 'undefined') module.exports = { readPixels };
