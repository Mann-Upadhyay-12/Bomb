// Heist auto-send — content script. Loaded in every tab, but only active in two places:
//   - the Heist app page: it tells the background script the app is open, and passes images to the app's message
//     bridge (heistCore.js) and the answers back;
//   - Discord: when the background script asks, it reads the text of the message a puzzle picture is in.
//     It only reads: nothing on Discord's page is changed, clicked or sent.

if (!globalThis.__heistContentLoaded) {
globalThis.__heistContentLoaded = true;

const isApp = () => !!(document.getElementById('modeSub') && document.getElementById('rawInput'));
let open = false;

function check() {
  const now = isApp();
  if (now !== open) {
    open = now;
    browser.runtime.sendMessage({ type: now ? 'app-ready' : 'app-gone' }).catch(() => {});
  }
}
check();
setInterval(check, 2000); // the React app switches to Heist via #play=heist without reloading

const EMBED = 'article[class*="embed"], div[class*="embedWrapper"]';
const TITLE = '[class*="embedTitle"]', DESCRIPTION = '[class*="embedDescription"]';

/** The message with attachment `id` in it: { text: title + instruction, message: all of its text }, or null. */
function findPuzzle(id) {
  const pic = document.querySelector(`img[src*="/${id}/"], a[href*="/${id}/"]`);
  if (!pic) return null;
  let embed = pic.closest(EMBED);
  while (embed && !embed.querySelector(DESCRIPTION)) embed = embed.parentElement && embed.parentElement.closest(EMBED);
  const box = pic.closest('li') || embed;
  if (!box) return null;
  const part = s => { const el = embed && embed.querySelector(s); return el ? el.textContent : ''; };
  return { text: `${part(TITLE)} ${part(DESCRIPTION)}`.trim(), message: box.innerText };
}
/** Discord puts the picture in the page a moment after it has downloaded: wait for it, but not for long. */
async function puzzleText(id, until = Date.now() + 700) {
  for (;;) {
    const found = findPuzzle(id);
    if (found || Date.now() > until) return found;
    await new Promise(r => setTimeout(r, 40));
  }
}

browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'puzzle-text') {
    if (!/(^|\.)discord\.com$/.test(location.hostname)) return;
    puzzleText(String(msg.id)).then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (msg.type === 'ping') {
    const ready = isApp();
    if (ready && !open) {
      open = true;
      browser.runtime.sendMessage({ type: 'app-ready' }).catch(() => {});
    }
    sendResponse({ ok: true, ready });
    return false;
  }
  if (msg.type !== 'image' || !isApp()) return; // undefined → the background script tries another tab
  const timer = setTimeout(() => {
    window.removeEventListener('message', onAnswer);
    sendResponse({ ok: false, error: 'the app took longer than 30 s' });
  }, 30000);
  function onAnswer(event) {
    const d = event.data;
    if (event.source !== window || !d || d.source !== 'heist-app' || d.type !== 'answer' || d.id !== msg.id) return;
    clearTimeout(timer);
    window.removeEventListener('message', onAnswer);
    const readColorStamps = () => {
      const out = {};
      for (const [c, cap] of [['green', 'Green'], ['purple', 'Purple'], ['orange', 'Orange'], ['red', 'Red'], ['blue', 'Blue'], ['black', 'Black']]) {
        const stamp = document.getElementById('stampColor' + cap);
        const word = document.getElementById('stampWord' + cap);
        if (stamp && !stamp.hidden && word) out[c] = word.textContent.trim();
      }
      return out;
    };
    sendResponse({
      ok: !!d.ok,
      text: d.text || '',
      needsReview: !!d.needsReview,
      map: !!d.map,
      kind: d.kind || '',
      error: d.error || '',
      words: d.words ? { ...d.words } : null,
      colors: d.colors ? { ...d.colors } : (d.kind === 'colortext' ? readColorStamps() : null),
      sorted: d.sorted ? { ...d.sorted } : null,
      letters: d.letters || '',
      // the app's score, mode and candidates (an app page from before this was added sends none)
      debug: d.debug ? JSON.parse(JSON.stringify(d.debug)) : null,
      firstTry: d.firstTry ? { mode: String(d.firstTry.mode || ''), error: String(d.firstTry.error || '') } : null
    });
  }
  window.addEventListener('message', onAnswer);
  const buf = msg.buf instanceof ArrayBuffer
    ? msg.buf
    : new Uint8Array(msg.bufBytes || []).buffer;
  const data = { source: 'heist-ext', type: 'image', id: msg.id, name: msg.name, mode: msg.mode || '', slot: msg.slot || 0, vent: msg.vent ?? null, mime: msg.mime, buf };
  // Firefox: objects made in the content script must be cloned into the page before the page can read them
  window.postMessage(typeof cloneInto === 'function' ? cloneInto(data, window) : data, '*');
  return true;
});

}
