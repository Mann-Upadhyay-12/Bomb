// Heist auto-send — background script.
//
// Watches the images the browser downloads from Discord's CDN.
// When a NEW attachment with a Heist file name shows up:
//   1. reads the text of its message in Discord (content.js; it never changes the page),
//   2. downloads the original image,
//   3. for Glass / Guard (digits → words), Color Text, Caesar and Sort, takes from that text which answer is asked for
//      (rules.js): odd/even digits, direction, colour, shift amount, sort order. Only if the message can't be found:
//      a screenshot of the Discord tab, with the instruction above the picture read by OCR (reader.js),
//   4. hands the picture to the open Heist app tab (content.js → heistCore.js),
//   5. copies the answer (whoever the puzzle is for — carrying others is fine), or only notifies when unsure.

// ---- settings --------------------------------------------------------------------------------------
// File names the Heist game posts, without the extension (.png, .webp … all match). Ignored Discord
// attachments are logged in this extension's console (about:debugging → Inspect), so a missing name is
// easy to spot and add here.
const HEIST_NAMES = ['locksmith-captcha', 'locksmith-morse', 'locksmith-binary', 'locksmith-a1z26', 'vanguard-braille', 'vanguard-sort', 'gunner-shoot'];
// Map screenshots, of every heist (until 2.2 only in a blackout).
const MAP_NAMES = ['heist-map'];
// The three buildings to choose from (heist-maps-0 and heist-maps-1, both in one message): always sent, to the app's map.
const BUILDINGS_NAME = /^heist-maps-\d+$/;
// The app tries these in their own mode before guessing in All (fewer "check the app"). Only a hint: Discord also
// posts Caesar and Chinese puzzles as vanguard-sort / vanguard-braille, so what the app finds decides.
// Names not listed (gunner-shoot …) are auto-detected.
const NAME_MODE = {
  'locksmith-morse': 'morse', 'locksmith-binary': 'binary', 'locksmith-a1z26': 'a1z26', 'vanguard-braille': 'braille',
  'vanguard-sort': 'sort', 'locksmith-captcha': 'captcha'
};
// These are always what their name says and have no instruction to follow: not kept waiting for the message's text.
const NO_TEXT = ['morse', 'binary', 'a1z26', 'captcha'];
// Only attachments posted in the last 2 minutes count. Discord also downloads OLD images when you scroll
// up or switch channels; the attachment id contains its creation time, so those are skipped.
const MAX_AGE_MS = 2 * 60 * 1000;
const SHOW_NOTIFICATIONS = true;
// Target Heist app page to solve puzzles
const HEIST_APP_URL = 'https://bomb-tan-one.vercel.app/#play=heist';
// -----------------------------------------------------------------------------------------------------

const DISCORD_EPOCH = 1420070400000n;
const seen = new Set();         // attachment ids already handled
const appTabs = new Map();      // tabId → time the Heist app said it is open
let chain = Promise.resolve();  // one image at a time, so answers reach the clipboard in order

// popup settings
const settings = { enabled: true };
// OFF: nothing is watched, screenshotted or read; the toolbar icon shows "OFF"
const showState = () => {
  browser.browserAction.setBadgeText({ text: settings.enabled ? '' : 'OFF' });
  browser.browserAction.setBadgeBackgroundColor({ color: '#777' });
  browser.browserAction.setTitle({ title: `Heist auto-send — ${settings.enabled ? 'ON' : 'OFF'}` });
};
browser.storage.local.get(['enabled']).then(v => {
  settings.enabled = v.enabled !== false;   // on unless switched off
  showState();
  if (settings.enabled) ocr().catch(e => console.log('OCR start failed:', e));
});
browser.storage.onChanged.addListener(ch => {
  if (ch.enabled) {
    settings.enabled = ch.enabled.newValue !== false;
    showState();
    if (settings.enabled) ocr().catch(e => console.log('OCR start failed:', e));
  }
});

function parseAttachment(url) {
  // https://cdn.discordapp.com/attachments/<channel>/<attachment id>/<file name>?ex=…&is=…&hm=…
  const u = new URL(url);
  const m = u.pathname.match(/^\/attachments\/(\d+)\/(\d+)\/([^/]+)$/);
  if (!m) return null;
  const id = m[2];
  const name = decodeURIComponent(m[3]).toLowerCase();
  const created = Number((BigInt(id) >> 22n) + DISCORD_EPOCH);
  // The original file: cdn.discordapp.com without the preview's resize / re-encode parameters
  const orig = new URL(url);
  orig.hostname = 'cdn.discordapp.com';
  for (const k of ['width', 'height', 'format', 'quality']) orig.searchParams.delete(k);
  return { id, name, created, original: orig.toString() };
}

// The original picture, downloaded once: started when Discord ASKS for the picture (onBeforeRequest below), so it
// is usually here by the time Discord has shown it.
const downloads = new Map(); // attachment id → promise of the picture
function download(att) {
  let p = downloads.get(att.id);
  if (!p) {
    p = fetch(att.original, { credentials: 'omit' }).then(res => {
      if (!res.ok) throw new Error(`download failed (HTTP ${res.status})`);
      return res.blob();
    });
    p.catch(() => { downloads.delete(att.id); }); // the next one to ask tries again
    downloads.set(att.id, p);
    if (downloads.size > 12) downloads.delete(downloads.keys().next().value);
    keepWarm();
  }
  return p;
}
// A new connection to Discord's picture server costs ~0.2 s more than an open one. While puzzles keep coming (up to
// 10 minutes after the last) a tiny public picture is asked for now and then, so the connection stays open.
const WARM_EVERY_MS = 60 * 1000, WARM_FOR_MS = 10 * 60 * 1000;
let warmTimer = null, lastPuzzle = 0;
function keepWarm() {
  lastPuzzle = Date.now();
  if (warmTimer) return;
  warmTimer = setInterval(() => {
    if (!settings.enabled || Date.now() - lastPuzzle > WARM_FOR_MS) { clearInterval(warmTimer); warmTimer = null; return; }
    fetch('https://cdn.discordapp.com/embed/avatars/0.png', { method: 'HEAD', credentials: 'omit', cache: 'no-store' }).catch(() => {});
  }, WARM_EVERY_MS);
}

const baseName = name => name.replace(/\.[a-z0-9]+$/, '');
const isMapName = name => MAP_NAMES.includes(baseName(name));
const isBuildings = name => BUILDINGS_NAME.test(baseName(name));
function isHeistName(name) {
  return HEIST_NAMES.includes(baseName(name)) || isBuildings(name) || isMapName(name);
}

function notify(title, message) {
  if (!SHOW_NOTIFICATIONS) return;
  browser.notifications.create({
    type: 'basic',
    iconUrl: browser.runtime.getURL('icons/icon-128.png'),
    title,
    message: message || ''
  }).catch(() => {});
}

function isAppTab(url) {
  if (!url) return false;
  return url.includes('bomb-tan-one.vercel.app') || url.includes('localhost:') || url.endsWith('.html');
}

async function findOrOpenAppTab() {
  // 1. Check existing appTabs to see if any are alive
  const tabs = [...appTabs.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  for (const tabId of tabs) {
    try {
      const res = await browser.tabs.sendMessage(tabId, { type: 'ping' });
      if (res && res.ready) return tabId;
    } catch (_) {
      appTabs.delete(tabId);
    }
  }

  // 2. Query open browser tabs for bomb-tan-one.vercel.app or localhost
  let candidateTabs = [];
  try {
    candidateTabs = await browser.tabs.query({ url: ['https://bomb-tan-one.vercel.app/*', 'http://localhost/*'] });
  } catch (_) {
    try {
      const all = await browser.tabs.query({});
      candidateTabs = (all || []).filter(t => isAppTab(t.url));
    } catch (_) {}
  }

  for (const tab of candidateTabs) {
    // If on bomb-tan-one.vercel.app without #play=heist, redirect to #play=heist
    if (tab.url && tab.url.includes('bomb-tan-one.vercel.app') && !tab.url.includes('play=heist')) {
      try {
        await browser.tabs.update(tab.id, { url: HEIST_APP_URL });
        await new Promise(r => setTimeout(r, 600));
      } catch (_) {}
    }
    // Inject content script if it was missing (e.g. extension loaded after the tab)
    try {
      await browser.tabs.executeScript(tab.id, { file: 'content.js' });
    } catch (_) {}
    // Ping to see if ready
    try {
      const res = await browser.tabs.sendMessage(tab.id, { type: 'ping' });
      if (res && res.ready) {
        appTabs.set(tab.id, Date.now());
        return tab.id;
      }
    } catch (_) {}
  }

  // 3. Open a tab in the background if not open
  console.log('No Heist app tab found, opening', HEIST_APP_URL);
  try {
    const tab = await browser.tabs.create({ url: HEIST_APP_URL, active: false });
    // Wait for the page to initialize (up to 8 seconds)
    const tStart = Date.now();
    while (Date.now() - tStart < 8000) {
      await new Promise(r => setTimeout(r, 500));
      if (appTabs.has(tab.id)) return tab.id;
      try {
        const res = await browser.tabs.sendMessage(tab.id, { type: 'ping' });
        if (res && res.ready) {
          appTabs.set(tab.id, Date.now());
          return tab.id;
        }
      } catch (_) {}
    }
    // Final check/inject
    try {
      await browser.tabs.executeScript(tab.id, { file: 'content.js' });
      const res = await browser.tabs.sendMessage(tab.id, { type: 'ping' });
      if (res && res.ready) {
        appTabs.set(tab.id, Date.now());
        return tab.id;
      }
    } catch (_) {}
    return tab.id;
  } catch (err) {
    console.log('Failed to create Heist app tab:', err);
  }

  return null;
}

async function sendToApp(att, buf, mime, slot = null, mode = '', vent = null) {
  const isSw = typeof document === 'undefined';
  const payload = {
    type: 'image',
    id: att.id,
    name: att.name,
    mode,
    ...(isSw ? { bufBytes: Array.from(new Uint8Array(buf)) } : { buf }),
    mime,
    slot: slot || 0,
    vent // true: a vent map, false: a floor map, null: its title wasn't read
  };
  const tabs = [...appTabs.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  for (const tabId of tabs) {
    try {
      const res = await browser.tabs.sendMessage(tabId, payload);
      if (res) return res;
    } catch (e) {
      appTabs.delete(tabId); // tab closed or navigated away
    }
  }

  // If no known tab answered, find or automatically open https://bomb-tan-one.vercel.app/#play=heist
  const tabId = await findOrOpenAppTab();
  if (tabId != null) {
    try {
      const res = await browser.tabs.sendMessage(tabId, payload);
      if (res) return res;
    } catch (e) {
      console.log('sendToApp to resolved tab failed:', e);
      appTabs.delete(tabId);
    }
  }

  return null;
}

// ---- the instruction, from Discord's text ----------------------------------------------------------
/** The text of the message the picture is in ({ text, message }, see content.js), or null. */
async function pageText(tabId, id) {
  const ask = () => browser.tabs.sendMessage(tabId, { type: 'puzzle-text', id });
  try { return (await ask()) || null; } catch (_) {}
  try { // Chromium: a Discord tab that was open before the extension has no content script yet
    await browser.tabs.executeScript(tabId, { file: 'content.js' });
    return (await ask()) || null;
  } catch (e) { console.log('reading the message failed:', e); return null; }
}

/** What the message asks for. Same shape as reader.js's answer. */
function fromPage(page, want = '') {
  let text = page.text, rule = parseInstruction(text, want);
  if (!rule && (rule = parseInstruction(page.message, want))) text = page.message;
  return { text, rule, mention: mentionOf(text), how: "Discord's text", found: true };
}

// ---- backup: screenshot + OCR of the instruction ---------------------------------------------------
let creatingOffscreen = null;
async function ensureOffscreen() {
  if (typeof chrome === 'undefined' || !chrome.offscreen) return;
  if (await chrome.offscreen.hasDocument()) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['CLIPBOARD', 'DOM_SCRAPING'],
      justification: 'Run Tesseract OCR on screenshots and copy puzzle answers to the clipboard.'
    }).finally(() => { creatingOffscreen = null; });
  }
  await creatingOffscreen;
}

let ocrWorker = null;
function ocr() {
  if (typeof document === 'undefined') return Promise.resolve(null); // MV3 service worker uses offscreen.html
  if (!ocrWorker) {
    ocrWorker = Tesseract.createWorker('eng', 1, {
      workerPath: browser.runtime.getURL('ocr/worker.min.js'),
      corePath: browser.runtime.getURL('ocr/core'),
      langPath: browser.runtime.getURL('ocr/lang'),
      workerBlobURL: false,
      cacheMethod: 'none'
    }).catch(e => { ocrWorker = null; throw e; });
  }
  return ocrWorker;
}

/** Screenshot of the Discord tab: { dataUrl, tabWidth }, or null if that tab isn't the one on screen. */
async function screenshot(tabId) {
  const tab = await browser.tabs.get(tabId);
  if (!tab.active) { console.log('Discord tab is not the one on screen — no screenshot'); return null; }
  const dataUrl = await browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  return { dataUrl, tabWidth: tab.width || 0 };
}

/** reader.js on the screenshot — here in Firefox, in offscreen.html in Chromium (a service worker has no canvas). */
async function readInstruction(shot, opts) {
  if (!shot) return null;
  if (typeof document !== 'undefined') return readShot(shot, opts, ocr);
  await ensureOffscreen();
  const res = await browser.runtime.sendMessage({ target: 'offscreen', type: 'readInstruction', shot, opts });
  if (res && res.error) throw new Error(res.error);
  return res;
}

// When to look at the screen (ms after the previous look). The picture is often not painted yet, or Discord
// hasn't scrolled to it, on the first one — so look again until the puzzle's own picture is there and read.
const LOOKS_MS = [300, 500, 900];
async function findInstruction(page, look, first, blob, want = '') {
  if (page) return { ins: fromPage(page, want), shot: null }; // exact: a screenshot can't know better
  const picUrl = await blobToDataUrl(blob);
  let ins = null, shot = await first, read = 0;
  for (let i = 0; ; i++) {
    try {
      const r = await readInstruction(shot, { want, picUrl });
      if (r) ins = { ...r, looks: i + 1 };
      if (r && r.rule) break;
      if (r && r.found && ++read >= 2) break; // the picture is there, but no instruction we know above it
    } catch (e) { console.log('instruction OCR failed:', e); }
    if (i >= LOOKS_MS.length) break;
    await new Promise(r => setTimeout(r, LOOKS_MS[i]));
    shot = await look();
  }
  return { ins, shot };
}

// ---- saved log ------------------------------------------------------------------------------------
// The console forgets everything when Firefox restarts (a temporary add-on is reloaded then), so every run
// is also kept in storage: the last LOG_MAX runs, with the picture for the ones that were NOT copied.
// Toolbar popup → "Save log" downloads it as one .json file.
const LOG_MAX = 60, LOG_IMAGES = 20;
let logChain = Promise.resolve();
// no FileReader in a Chromium service worker: base64 by hand (works in Firefox too)
async function blobToDataUrl(b) {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return `data:${b.type || 'image/png'};base64,${btoa(s)}`;
}
function addLog(entry, blob) {
  logChain = logChain.then(async () => {
    const e = { ...entry };
    if (blob && !e.copied) { try { e.image = await blobToDataUrl(blob); } catch (_) {} }
    const { log = [] } = await browser.storage.local.get('log');
    log.push(e);
    while (log.length > LOG_MAX) log.shift();
    let pics = 0; // keep only the newest LOG_IMAGES pictures
    for (let i = log.length - 1; i >= 0; i--) if (log[i].image && ++pics > LOG_IMAGES) delete log[i].image;
    try { await browser.storage.local.set({ log }); }
    catch (_) { // storage full: the text matters more than the pictures
      for (const x of log) delete x.image;
      await browser.storage.local.set({ log });
    }
  }).catch(err => console.log('saving the log failed:', err));
}

// Pictures seen but not handled (posted too long ago, a name that isn't in the list), so an empty log explains itself
const SKIP_MAX = 40;
function addSkip(att, why) {
  logChain = logChain.then(async () => {
    const { skipped = [] } = await browser.storage.local.get('skipped');
    if (skipped.some(e => e.id === att.id)) return;
    skipped.push({ at: new Date().toISOString(), id: att.id, name: att.name, why });
    await browser.storage.local.set({ skipped: skipped.slice(-SKIP_MAX) });
  }).catch(err => console.log('saving the log failed:', err));
}

async function saveLog() {
  await logChain;
  const { log = [], skipped = [] } = await browser.storage.local.get(['log', 'skipped']);
  const json = JSON.stringify({ version: browser.runtime.getManifest().version, saved: new Date().toISOString(), settings, runs: log, skipped }, null, 1);
  // a Chromium service worker has no URL.createObjectURL: a data: URL there
  const url = URL.createObjectURL ? URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    : 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(json)));
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  try { await browser.downloads.download({ url, filename: `heist-autosend-log-${stamp}.json`, saveAs: false }); }
  finally { if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 60000); }
}

// what the OCR saw, shortened, for "could not read" notifications (so a miss shows why)
const readBack = ins => {
  if (!ins) return '\nNo screenshot: the Discord tab was not on screen';
  if (ins.other) return '\nThis puzzle was not on screen, only a different one';
  const t = ins && String(ins.text || '').replace(/\s+/g, ' ').trim();
  return t ? `\nText read: "…${t.slice(-90)}"` : '\nNo text found';
};

// ---- one image --------------------------------------------------------------------------------------
async function handle(att, pageP, shotP, look, seenAt) {
  const t0 = performance.now();
  const entry = { at: new Date().toISOString(), name: att.name, url: att.original };
  let blob = null;
  const buildings = isBuildings(att.name), isMap = buildings || isMapName(att.name);
  // every way out of here goes through finish(): it writes the run to the saved log AND notifies (not for maps:
  // a new one comes every 2–3 seconds)
  const finish = (title, message, extra = {}) => {
    Object.assign(entry, { result: title, message: message || '', total: Math.round(performance.now() - seenAt), ...extra });
    addLog(entry, blob);
    if (!isMap) notify(title, message);
  };

  blob = await download(att).catch(() => download(att)); // started early; one more try if that failed
  downloads.delete(att.id);
  const tPic = performance.now();

  const named = NAME_MODE[baseName(att.name)] || '';
  let page = buildings || NO_TEXT.includes(named) ? null : await pageP;
  let mapSlot = null, vent = null;
  if (isMap && !buildings) {
    try {
      if (page) {
        mapSlot = parseMapFloor(page.text) || parseMapFloor(page.message);
        vent = parseVentMap(page.text) ?? parseVentMap(page.message);
      } else {
        const read = (await readInstruction(await shotP, { map: true })) || {};
        mapSlot = read.floor || null;
        vent = parseVentMap(read.text || '');
      }
      entry.vent = vent;
    } catch (e) { console.log('map floor OCR failed:', e); }
  }

  // The instruction first when Discord's text has it: it says which puzzle this is, whatever the file is called.
  // gunner-shoot can be Glass, Caesar or Color Text, so there it's always first, from a screenshot if need be.
  // Other names without the text: the app first (fast), then a screenshot only if the puzzle it found has an instruction.
  let ins = null, lastShot = null;
  if (!isMap && (page || !named)) ({ ins, shot: lastShot } = await findInstruction(page, look, shotP, blob));
  const t1 = performance.now();
  const mode = (ins && ins.rule && ins.rule.kind) || named;
  const answer = await sendToApp(att, await blob.arrayBuffer(), blob.type || 'image/png', mapSlot, mode, vent);
  if (!answer) return finish('Heist: app not open', `Open ${HEIST_APP_URL} to solve ${att.name}`);
  if (!answer.ok) return finish(`Heist: could not solve ${att.name}`, answer.error);
  if (isMap && !answer.map) return finish('Heist: no map found in it', answer.kind);
  if (answer.map) return finish('Heist: map screenshot added', mapSlot ? `Slot ${mapSlot} — check the map in the app` : 'Check the map in the app');

  const t2 = performance.now();
  const needsText = ['words', 'caesar', 'sort', 'colortext'].includes(answer.kind);
  if (needsText && named && !(ins && ins.rule && ins.rule.kind === answer.kind)) {
    page = await pageP;
    ({ ins, shot: lastShot } = await findInstruction(page, look, shotP, blob, answer.kind));
  }
  if (needsText && !page && !(ins && (ins.rule || ins.found || ins.other))) {
    // no puzzle picture could be made out at all (light theme, something over it): the lowest instruction on screen
    try { ins = (await readInstruction(lastShot, { want: answer.kind, anywhere: true })) || ins; }
    catch (e) { console.log('instruction OCR failed:', e); }
  }
  const ms = { download: Math.round(tPic - t0), instruction: Math.round(t1 - tPic + performance.now() - t2), app: Math.round(t2 - t1) };
  console.log(`${att.name}: waited ${ms.download} ms for the picture, instruction ${ms.instruction} ms, app ${ms.app} ms`, answer, ins);
  Object.assign(entry, {
    ms,
    app: { kind: answer.kind, text: answer.text, needsReview: answer.needsReview, debug: answer.debug, firstTry: answer.firstTry,
      words: answer.words, colors: answer.colors, sorted: answer.sorted, letters: answer.letters },
    instruction: ins ? { how: ins.how, looks: ins.looks, score: ins.score, text: ins.text, rule: ins.rule, mention: ins.mention } : null
  });

  let text = answer.text, why = '';
  if (answer.kind === 'words') {
    if (!ins || !ins.rule || ins.rule.kind !== 'words') {
      return finish('Heist: check the app', 'Could not read the Glass instruction (odd / even, direction) — not copied' + readBack(ins));
    }
    text = (answer.words || {})[ins.rule.key] || '';
    why = ` (${ins.rule.key.replace('LR', ', left → right').replace('RL', ', right → left')})`;
  } else if (answer.kind === 'sort') {
    if (!ins || !ins.rule || ins.rule.kind !== 'sort') {
      return finish('Heist: check the app', 'Could not read the Sort order (ascending / descending) — not copied' + readBack(ins));
    }
    // both orders from the app, or (an app page opened before that was added) sort its numbers here
    const nums = String(answer.text || '').trim().split(/\s+/).map(Number);
    const sorted = answer.sorted || (nums.length && nums.every(Number.isFinite)
      ? { asc: [...nums].sort((a, b) => a - b).join(' '), desc: [...nums].sort((a, b) => b - a).join(' ') } : {});
    text = sorted[ins.rule.order] || '';
    why = ins.rule.order === 'desc' ? ' (descending)' : ' (ascending)';
  } else if (answer.kind === 'caesar') {
    if (!ins || !ins.rule || ins.rule.kind !== 'caesar' || !answer.letters) {
      return finish('Heist: check the app', 'Could not read the Caesar shift — not copied' + readBack(ins));
    }
    text = shiftLetters(answer.letters, ins.rule.shift);
    why = ` (${answer.letters} shifted ${ins.rule.shift > 0 ? '+' : ''}${ins.rule.shift})`;
  } else if (answer.kind === 'colortext') {
    if (!ins || !ins.rule || ins.rule.kind !== 'colortext') {
      return finish('Heist: check the app', 'Could not read the Color Text colour — not copied' + readBack(ins));
    }
    text = (answer.colors || {})[ins.rule.color] || '';
    why = ` (${ins.rule.color})`;
    const n = text ? text.split(' ').length : 0;
    if (ins.rule.count && n !== ins.rule.count) {
      return finish('Heist: check the app', `Read ${n} ${ins.rule.color} word${n === 1 ? '' : 's'} (${text || 'none'}), the puzzle asks for ${ins.rule.count} — not copied`);
    }
  }
  if (ins && ins.mention) why += ` · for @${ins.mention}`;
  if (answer.needsReview || !text) {
    const d = answer.debug;
    const reason = !text ? 'the answer came out empty' : d ? (d.why || `confidence ${d.confidence}%`) : 'the app said unsure (reload the app tab for details)';
    console.log(`${att.name}: NOT copied — ${reason}`, d);
    return finish('Heist: check the app', `Unsure reading: ${text || '?'} — not copied (${reason})`);
  }
  await writeClipboard(text);
  finish('Heist: copied ✓', text + why, { copied: text });
}

async function writeClipboard(text) {
  if (typeof document !== 'undefined' && navigator.clipboard) {
    return navigator.clipboard.writeText(text);
  }
  await ensureOffscreen();
  const res = await browser.runtime.sendMessage({ target: 'offscreen', type: 'copy', text });
  if (!res || !res.ok) throw new Error((res && res.error) || 'clipboard copy failed');
}

const DISCORD_PICTURES = { urls: ['*://cdn.discordapp.com/attachments/*', '*://media.discordapp.net/attachments/*'] };
browser.webRequest.onBeforeRequest.addListener(details => {
  if (!settings.enabled || details.tabId === -1) return;
  let att;
  try { att = parseAttachment(details.url); } catch (e) { return; }
  if (att && !seen.has(att.id) && isHeistName(att.name) && Date.now() - att.created <= MAX_AGE_MS) download(att);
}, DISCORD_PICTURES);

browser.webRequest.onCompleted.addListener(details => {
  const seenAt = performance.now();
  if (!settings.enabled) return;     // switched off in the popup
  if (details.tabId === -1) return; // our own download of the original
  let att;
  try { att = parseAttachment(details.url); } catch (e) { return; }
  if (!att || seen.has(att.id)) return;
  if (!isHeistName(att.name)) {
    console.log(`ignored attachment: ${att.name}`);
    if (/^(locksmith|vanguard|gunner|scout|hacker|heist)-/.test(att.name)) addSkip(att, 'file name not in HEIST_NAMES');
    return;
  }
  seen.add(att.id);
  const age = Date.now() - att.created;
  if (age > MAX_AGE_MS) { console.log(`old ${att.name} (${Math.round(age / 1000)} s) — skipped`); addSkip(att, `posted ${Math.round(age / 1000)} s ago (limit ${MAX_AGE_MS / 1000} s)`); return; }
  console.log('heist image:', att.name, att.original);
  // both right away, while the new message is surely there (even if an earlier image is still being solved):
  // its text, and only if that can't be found a screenshot
  const pageP = pageText(details.tabId, att.id);
  const look = () => screenshot(details.tabId).catch(e => { console.log('screenshot failed:', e); return null; });
  const shotP = pageP.then(page => (page || isBuildings(att.name) ? null : look()));
  chain = chain.then(() => handle(att, pageP, shotP, look, seenAt)).catch(e => {
    console.log(`${att.name}: error`, e);
    addLog({ at: new Date().toISOString(), name: att.name, url: att.original, result: 'Heist: error', message: String(e.message || e) });
    if (!isMapName(att.name) && !isBuildings(att.name)) notify('Heist: error', String(e.message || e));
  });
}, DISCORD_PICTURES);

browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'save-log' && !sender.tab) { // toolbar popup → "Save log"
    saveLog().then(() => sendResponse({ ok: true }), e => sendResponse({ error: String((e && e.message) || e) }));
    return true; // answered later
  }
  if (!sender.tab) return;
  if (msg.type === 'app-ready') appTabs.set(sender.tab.id, Date.now());
  if (msg.type === 'app-gone') appTabs.delete(sender.tab.id);
});
browser.tabs.onRemoved.addListener(id => appTabs.delete(id));

// Clicking notification opens or focuses the Heist app
browser.notifications.onClicked.addListener(async () => {
  try {
    const candidateTabs = await browser.tabs.query({ url: ['https://bomb-tan-one.vercel.app/*', 'http://localhost/*'] });
    if (candidateTabs.length > 0) {
      const t = candidateTabs[0];
      await browser.tabs.update(t.id, { active: true });
      if (t.windowId) await browser.windows.update(t.windowId, { focused: true });
      return;
    }
  } catch (_) {}
  browser.tabs.create({ url: HEIST_APP_URL, active: true }).catch(() => {});
});

// Scan already-open tabs at extension startup to detect running Heist app
async function scanExistingTabs() {
  try {
    const candidateTabs = await browser.tabs.query({ url: ['https://bomb-tan-one.vercel.app/*', 'http://localhost/*'] });
    for (const tab of candidateTabs) {
      try {
        await browser.tabs.executeScript(tab.id, { file: 'content.js' });
        const res = await browser.tabs.sendMessage(tab.id, { type: 'ping' });
        if (res && res.ready) appTabs.set(tab.id, Date.now());
      } catch (_) {}
    }
  } catch (_) {}
}
scanExistingTabs();
