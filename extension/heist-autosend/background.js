// Heist auto-send — background script.
//
// Watches the images the browser downloads from Discord's CDN (it does not read or change Discord pages).
// When a NEW attachment with a Heist file name shows up:
//   1. screenshots the Discord tab (pixels only, like Print Screen),
//   2. downloads the original image and hands it to the open Heist app tab (content.js → heistCore.js),
//   3. for Glass / Guard (digits → words), Caesar and Sort, reads the instruction above the picture with OCR
//      (rules.js) to pick the right answer: odd/even digits, direction, shift amount, sort order,
//   4. copies the answer (whoever the puzzle is for — carrying others is fine), or only notifies when unsure.

// ---- settings --------------------------------------------------------------------------------------
// File names the Heist game posts, without the extension (.png, .webp … all match). Ignored Discord
// attachments are logged in this extension's console (about:debugging → Inspect), so a missing name is
// easy to spot and add here.
const HEIST_NAMES = ['locksmith-captcha', 'locksmith-morse', 'locksmith-binary', 'locksmith-a1z26', 'vanguard-braille', 'vanguard-sort', 'gunner-shoot'];
// Map screenshots: only sent when "Blackout" is ticked in the extension's toolbar popup.
const MAP_NAMES = ['heist-map'];
// The app reads these in their own mode instead of guessing in All (fewer "check the app").
// Names not listed (gunner-shoot …) are auto-detected.
const NAME_MODE = {
  'locksmith-morse': 'morse', 'locksmith-binary': 'binary', 'locksmith-a1z26': 'a1z26', 'vanguard-braille': 'braille',
  'vanguard-sort': 'sort', 'locksmith-captcha': 'captcha'
};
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
const settings = { enabled: true, blackout: false };
// OFF: nothing is watched, screenshotted or read; the toolbar icon shows "OFF"
const showState = () => {
  browser.browserAction.setBadgeText({ text: settings.enabled ? '' : 'OFF' });
  browser.browserAction.setBadgeBackgroundColor({ color: '#777' });
  browser.browserAction.setTitle({ title: `Heist auto-send — ${settings.enabled ? 'ON' : 'OFF'}` });
};
browser.storage.local.get(['enabled', 'blackout']).then(v => {
  settings.enabled = v.enabled !== false;   // on unless switched off
  settings.blackout = !!v.blackout;
  showState();
  if (settings.enabled) ocr().catch(e => console.log('OCR start failed:', e));
});
browser.storage.onChanged.addListener(ch => {
  if (ch.blackout) settings.blackout = !!ch.blackout.newValue;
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

const baseName = name => name.replace(/\.[a-z0-9]+$/, '');
function isHeistName(name) {
  const base = baseName(name);
  return HEIST_NAMES.includes(base) || (settings.blackout && MAP_NAMES.includes(base));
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

async function sendToApp(att, buf, mime, slot = null) {
  const isSw = typeof document === 'undefined';
  const payload = {
    type: 'image',
    id: att.id,
    name: att.name,
    mode: NAME_MODE[baseName(att.name)] || '',
    ...(isSw ? { bufBytes: Array.from(new Uint8Array(buf)) } : { buf }),
    mime,
    slot: slot || 0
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

// ---- screenshot + OCR of the instruction ----------------------------------------------------------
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

/** Screenshot of the Discord tab as a canvas (or { dataUrl, tabWidth } in MV3 SW), or null if not on screen. */
async function screenshot(tabId) {
  const tab = await browser.tabs.get(tabId);
  if (!tab.active) { console.log('Discord tab is not the one on screen — no screenshot'); return null; }
  const url = await browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  if (typeof document === 'undefined') return { dataUrl: url, tabWidth: tab.width || 0 };
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
  c.scale = img.naturalWidth / (tab.width || img.naturalWidth); // device pixels per CSS pixel
  return c;
}

/** OCR a part of the screenshot; dark-theme text is inverted to dark-on-white first. */
async function readRect(shot, r, k = 1) {
  // k > 1 enlarges the strip first: Discord's ~15 px text is where Tesseract slips ("2" → "z", ORANGE → 0RANGE)
  const o = document.createElement('canvas');
  o.width = Math.round(r.w * k); o.height = Math.round(r.h * k);
  const g = o.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(shot, r.x, r.y, r.w, r.h, 0, 0, o.width, o.height);
  const id = g.getImageData(0, 0, o.width, o.height), d = id.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const dark = sum / (d.length / 4) < 128;
  for (let i = 0; i < d.length; i += 4) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = dark ? 255 - v : v;
  }
  g.putImageData(id, 0, 0);
  const w = await ocr();
  return (await w.recognize(o)).data.text;
}

/** The instruction (or map floor) of the newest image on screen: { text, rule, mention, floor, how } or null. */
async function readInstruction(shot, { map = false, want = '' } = {}) {
  if (!shot) return null;
  if (typeof document === 'undefined' && shot.dataUrl) {
    await ensureOffscreen();
    return browser.runtime.sendMessage({ target: 'offscreen', type: 'readInstruction', dataUrl: shot.dataUrl, tabWidth: shot.tabWidth, map, want });
  }
  const g = shot.getContext('2d', { willReadFrequently: true });
  const px = g.getImageData(0, 0, shot.width, shot.height).data;
  const minW = Math.round(250 * shot.scale);
  const panel = map ? findMapPanel(px, shot.width, shot.height, minW) : findPanel(px, shot.width, shot.height, minW);
  const zoom = shot.scale >= 2 ? 1 : 2;
  let text, how;
  if (panel) {
    text = await readRect(shot, instructionRect(panel, shot.width, shot.scale), zoom);
    how = map ? 'text above the map picture' : 'text above the puzzle picture';
  }
  // the panel can be an OLDER puzzle (e.g. Color Text's picture isn't pure white, so the white Camera one
  // above it is found): only text with the instruction the app needs counts, else read lower on the screen
  if (!panel || !instructionFits(text, { map, want })) {
    const y = Math.round(shot.height * 0.45);
    text = await readRect(shot, { x: 0, y, w: shot.width, h: shot.height - y });
    how = 'lower half of the screen';
  }
  if (!map && want && !instructionFits(text, { want })) {
    // last try: the newest messages (bottom quarter), enlarged
    const y = Math.round(shot.height * 0.75);
    const t2 = await readRect(shot, { x: 0, y, w: shot.width, h: shot.height - y }, zoom);
    if (instructionFits(t2, { want })) { text = t2; how = 'bottom of the screen, enlarged'; }
  }
  return { text, rule: parseInstruction(text), mention: mentionOf(text), floor: parseMapFloor(text), how };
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
    await browser.storage.local.set({ log });
  }).catch(err => console.log('saving the log failed:', err));
}

async function saveLog() {
  const { log = [] } = await browser.storage.local.get('log');
  const json = JSON.stringify(log, null, 1);
  // a Chromium service worker has no URL.createObjectURL: a data: URL there
  const url = URL.createObjectURL ? URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    : 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(json)));
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  try { await browser.downloads.download({ url, filename: `heist-autosend-log-${stamp}.json`, saveAs: false }); }
  finally { if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 60000); }
}

// what the OCR saw, shortened, for "could not read" notifications (so a miss shows why)
const readBack = ins => {
  const t = ins && String(ins.text || '').replace(/\s+/g, ' ').trim();
  return t ? `\nOCR read: "…${t.slice(-90)}"` : '\nOCR read nothing';
};

// ---- one image --------------------------------------------------------------------------------------
async function handle(att, shotP) {
  const t0 = performance.now();
  const entry = { at: new Date().toISOString(), name: att.name, url: att.original };
  let blob = null;
  // every way out of here goes through finish(): it notifies AND writes the run to the saved log
  const finish = (title, message, extra = {}) => {
    Object.assign(entry, { result: title, message: message || '', ...extra });
    addLog(entry, blob);
    return notify(title, message);
  };

  const res = await fetch(att.original, { credentials: 'omit' });
  if (!res.ok) throw new Error(`download failed (HTTP ${res.status})`);
  blob = await res.blob();

  const isMap = settings.blackout && MAP_NAMES.includes(baseName(att.name));
  let mapSlot = null;
  if (isMap) {
    try {
      const ins = await readInstruction(await shotP, { map: true });
      if (ins && ins.floor) mapSlot = ins.floor;
      console.log(`${att.name}: map floor OCR`, ins);
    } catch (e) { console.log('map floor OCR failed:', e); }
  }

  const answer = await sendToApp(att, await blob.arrayBuffer(), blob.type || 'image/png', mapSlot);
  const t1 = performance.now();
  if (!answer) return finish('Heist: app not open', `Open ${HEIST_APP_URL} to solve ${att.name}`);
  if (!answer.ok) return finish(`Heist: could not solve ${att.name}`, answer.error);
  if (answer.map) return finish('Heist: map screenshot added', mapSlot ? `Slot ${mapSlot} — check the map in the app` : 'Check the map in the app');

  const needsText = answer.kind === 'words' || answer.kind === 'caesar' || answer.kind === 'sort' || answer.kind === 'colortext';
  let ins = null;
  if (needsText) {
    try { ins = await readInstruction(await shotP, { want: answer.kind }); }
    catch (e) { console.log('instruction OCR failed:', e); }
  }
  const t2 = performance.now();
  console.log(`${att.name}: app ${Math.round(t1 - t0)} ms, instruction ${Math.round(t2 - t1)} ms`, answer, ins);
  Object.assign(entry, {
    ms: { app: Math.round(t1 - t0), instruction: Math.round(t2 - t1) },
    app: { kind: answer.kind, text: answer.text, needsReview: answer.needsReview, debug: answer.debug, firstTry: answer.firstTry,
      words: answer.words, colors: answer.colors, sorted: answer.sorted, letters: answer.letters },
    instruction: ins ? { how: ins.how, text: ins.text, rule: ins.rule, mention: ins.mention } : null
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

browser.webRequest.onCompleted.addListener(details => {
  if (!settings.enabled) return;     // switched off in the popup
  if (details.tabId === -1) return; // our own download of the original
  let att;
  try { att = parseAttachment(details.url); } catch (e) { return; }
  if (!att || seen.has(att.id)) return;
  if (!isHeistName(att.name)) {
    console.log(MAP_NAMES.includes(baseName(att.name)) ? `map ${att.name} ignored (Blackout is off)` : `ignored attachment: ${att.name}`);
    return;
  }
  seen.add(att.id);
  const age = Date.now() - att.created;
  if (age > MAX_AGE_MS) { console.log(`old ${att.name} (${Math.round(age / 1000)} s) — skipped`); return; }
  console.log('heist image:', att.name, att.original);
  // the screenshot right away, while the new message is surely on screen (even if an earlier image is
  // still being solved); a short wait lets Discord paint it
  const shotP = new Promise(r => setTimeout(r, 120)).then(() => screenshot(details.tabId))
    .catch(e => { console.log('screenshot failed:', e); return null; });
  chain = chain.then(() => handle(att, shotP)).catch(e => {
    console.log(`${att.name}: error`, e);
    addLog({ at: new Date().toISOString(), name: att.name, url: att.original, result: 'Heist: error', message: String(e.message || e) });
    notify('Heist: error', String(e.message || e));
  });
}, { urls: ['*://cdn.discordapp.com/attachments/*', '*://media.discordapp.net/attachments/*'] });

browser.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === 'save-log' && !sender.tab) return saveLog(); // toolbar popup → "Save log"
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
