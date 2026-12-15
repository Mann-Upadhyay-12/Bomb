#!/usr/bin/env node
/**
 * Builds packaged browser extensions from extension/heist-autosend/:
 *   - extension/dist/fox.xpi  (Firefox MV2)
 *   - extension/dist/dia.zip  (Dia / Chromium MV3 with offscreen OCR + clipboard)
 *   - extension/dist/saf.zip  (Safari MV3 WebExtension package for Xcode converter)
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const SRC = join(ROOT, 'extension/heist-autosend');
const DIST = join(ROOT, 'extension/dist');

const BASE_FILES = ['background.js', 'content.js', 'rules.js', 'popup.html', 'popup.js', 'ocr', 'icons'];

const BROWSER_SHIM = `// Compatibility shim for Chromium (Dia / Brave) & Safari MV3
if (typeof globalThis.browser === 'undefined' && typeof globalThis.chrome !== 'undefined') {
  globalThis.browser = globalThis.chrome;
}
if (typeof globalThis.browser !== 'undefined') {
  if (!browser.browserAction && browser.action) {
    browser.browserAction = browser.action;
  }
  if (browser.tabs && !browser.tabs.executeScript && browser.scripting) {
    browser.tabs.executeScript = (tabId, details) => {
      const files = details && details.file ? [details.file] : (details && details.files) || [];
      const withShim = files.includes('content.js') && !files.includes('browser-shim.js')
        ? ['browser-shim.js', ...files]
        : files;
      return browser.scripting.executeScript({ target: { tabId }, files: withShim });
    };
  }
}
`;

const SW_JS = `importScripts('browser-shim.js', 'rules.js', 'background.js');\n`;

const OFFSCREEN_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"></head>
<body>
<script src="browser-shim.js"></script>
<script src="ocr/tesseract.min.js"></script>
<script src="rules.js"></script>
<script src="offscreen.js"></script>
</body>
</html>
`;

const OFFSCREEN_JS = `let ocrWorker = null;
function ocr() {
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

async function handleReadInstruction(dataUrl, tabWidth, map = false, want = '') {
  // Not new Image() + img.decode(): in Brave's (hidden) offscreen document decode() never resolves.
  const img = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  img.close();
  const scale = c.width / (tabWidth || c.width);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  const minW = Math.round(250 * scale);
  const panel = map ? findMapPanel(px, c.width, c.height, minW) : findPanel(px, c.width, c.height, minW);
  const zoom = scale >= 2 ? 1 : 2;
  let text, how;
  if (panel) {
    text = await readRect(c, instructionRect(panel, c.width, scale), zoom);
    how = map ? 'text above the map picture' : 'text above the puzzle picture';
  }
  // the panel can be an OLDER puzzle (e.g. Color Text's picture isn't pure white, so the white Camera one
  // above it is found): only text with the instruction the app needs counts, else read lower on the screen
  if (!panel || !instructionFits(text, { map, want })) {
    const y = Math.round(c.height * 0.45);
    text = await readRect(c, { x: 0, y, w: c.width, h: c.height - y });
    how = 'lower half of the screen';
  }
  if (!map && want && !instructionFits(text, { want })) {
    // last try: the newest messages (bottom quarter), enlarged
    const y = Math.round(c.height * 0.75);
    const t2 = await readRect(c, { x: 0, y, w: c.width, h: c.height - y }, zoom);
    if (instructionFits(t2, { want })) { text = t2; how = 'bottom of the screen, enlarged'; }
  }
  return { text, rule: parseInstruction(text), mention: mentionOf(text), floor: parseMapFloor(text), how };
}

function handleCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('execCommand copy failed');
}

browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== 'offscreen') return;
  if (msg.type === 'readInstruction') {
    handleReadInstruction(msg.dataUrl, msg.tabWidth, !!msg.map, msg.want || '')
      .then(res => sendResponse(res))
      .catch(err => sendResponse(null));
    return true;
  }
  if (msg.type === 'copy') {
    try {
      handleCopy(msg.text);
      sendResponse({ ok: true });
    } catch (err) {
      sendResponse({ ok: false, error: String((err && err.message) || err) });
    }
    return true;
  }
});
`;

function copyBase(dir) {
  mkdirSync(dir, { recursive: true });
  for (const item of BASE_FILES) {
    cpSync(join(SRC, item), join(dir, item), { recursive: true });
  }
}

function makeMv3Manifest(base, { includeOffscreen }) {
  const perms = ['tabs', 'scripting', 'webRequest', 'notifications', 'clipboardWrite', 'storage', 'downloads'];
  if (includeOffscreen) perms.push('offscreen');
  return {
    manifest_version: 3,
    name: base.name,
    version: base.version,
    description: base.description,
    permissions: perms,
    host_permissions: [
      '<all_urls>',
      '*://cdn.discordapp.com/*',
      '*://media.discordapp.net/*',
      '*://discord.com/*',
      'https://bomb-tan-one.vercel.app/*',
      'http://localhost/*'
    ],
    icons: base.icons,
    action: base.browser_action,
    background: {
      service_worker: 'sw.js'
    },
    content_scripts: [
      {
        matches: base.content_scripts[0].matches,
        js: ['browser-shim.js', 'content.js'],
        run_at: base.content_scripts[0].run_at
      }
    ],
    content_security_policy: {
      extension_pages: base.content_security_policy
    }
  };
}

function pack(dir, outFile) {
  rmSync(outFile, { force: true });
  execFileSync('zip', ['-rq', outFile, '.'], { cwd: dir });
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const baseManifest = JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8'));

// 1. Firefox (fox.xpi)
const foxDir = join(DIST, '_fox');
copyBase(foxDir);
cpSync(join(SRC, 'manifest.json'), join(foxDir, 'manifest.json'));
pack(foxDir, join(DIST, 'fox.xpi'));
rmSync(foxDir, { recursive: true, force: true });

// 2. Dia & Brave / Chromium MV3 (unpacked folder + dia.zip + brave.zip)
const diaDir = join(DIST, 'heist-autosend-chromium');
copyBase(diaDir);
writeFileSync(join(diaDir, 'browser-shim.js'), BROWSER_SHIM);
writeFileSync(join(diaDir, 'sw.js'), SW_JS);
writeFileSync(join(diaDir, 'offscreen.html'), OFFSCREEN_HTML);
writeFileSync(join(diaDir, 'offscreen.js'), OFFSCREEN_JS);
const popupHtml = readFileSync(join(diaDir, 'popup.html'), 'utf8')
  .replace('<script src="popup.js"></script>', '<script src="browser-shim.js"></script>\n<script src="popup.js"></script>');
writeFileSync(join(diaDir, 'popup.html'), popupHtml);
writeFileSync(join(diaDir, 'manifest.json'), JSON.stringify(makeMv3Manifest(baseManifest, { includeOffscreen: true }), null, 2) + '\n');
pack(diaDir, join(DIST, 'dia.zip'));
cpSync(join(DIST, 'dia.zip'), join(DIST, 'brave.zip'));

// 3. Safari MV3 (saf.zip)
const safDir = join(DIST, '_saf');
copyBase(safDir);
writeFileSync(join(safDir, 'browser-shim.js'), BROWSER_SHIM);
writeFileSync(join(safDir, 'sw.js'), SW_JS);
writeFileSync(join(safDir, 'popup.html'), popupHtml);
writeFileSync(join(safDir, 'manifest.json'), JSON.stringify(makeMv3Manifest(baseManifest, { includeOffscreen: false }), null, 2) + '\n');
pack(safDir, join(DIST, 'saf.zip'));
rmSync(safDir, { recursive: true, force: true });

console.log('Built:');
console.log('  extension/dist/fox.xpi                  (Firefox)');
console.log('  extension/dist/heist-autosend-chromium/ (Dia & Brave unpacked)');
console.log('  extension/dist/dia.zip                  (Dia / Chromium MV3)');
console.log('  extension/dist/brave.zip                (Brave / Chromium MV3)');
console.log('  extension/dist/saf.zip                  (Safari MV3 WebExtension)');
