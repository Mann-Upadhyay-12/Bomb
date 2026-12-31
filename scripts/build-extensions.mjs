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

const BASE_FILES = ['background.js', 'content.js', 'rules.js', 'reader.js', 'popup.html', 'popup.js', 'ocr', 'icons'];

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
<script src="reader.js"></script>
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
    readShot(msg.shot, msg.opts || {}, ocr)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ error: String((err && err.message) || err) }));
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
