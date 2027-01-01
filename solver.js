// ==UserScript==
// @name         Heist Minigame Discord Auto-Solver v2
// @namespace    http://tampermonkey.net/
// @version      3.6
// @description  Shows and copies the answer to Heist minigame images in Discord. The pictures are read by the Heist website (bomb-tan-one.vercel.app), open in another tab.
// @match        https://discord.com/*
// @match        https://ptb.discord.com/*
// @match        https://canary.discord.com/*
// @match        https://bomb-tan-one.vercel.app/*
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_openInTab
// @grant        GM_setClipboard
// @grant        GM_notification
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @connect      cdn.discordapp.com
// @connect      media.discordapp.net
// ==/UserScript==

/*
 * v3.6: map pictures are sent in every heist, not only in a blackout.
 *
 * v3.5: "Vent Map: …" in the title: the picture goes to the website's vent layer and turns the vent view on, "Heist Map: …" off.
 *
 * v3.4:
 *  - A Heist tab that loads slowly gets 45 s to take the puzzle (was 20 s, loading included).
 *  - "no answer" now says what went wrong: no Heist tab took the puzzle, or one took it and did not answer.
 *  - Only one Heist tab is opened while none of them has taken a puzzle (was one more for every puzzle).
 *
 * v3.1 – v3.3:
 *  - A notification for every new puzzle: the answer that was copied, or why nothing was copied.
 *  - The picture of the three buildings goes to the Heist website's map, and in a blackout every map picture too, each
 *    floor in its own slot. By itself (the message says "Blackout"), without notifications.
 *
 * v3.0: the built-in picture decoders are gone; the Heist website reads the pictures instead.
 *  - In Discord: finds the puzzle, reads its instruction from the embed text, downloads the original picture.
 *  - In the Heist tab: hands the picture to the website and sends the answer back.
 *  - The two tabs talk through the userscript's own storage (JOB, ACK, ANSWER). No Heist tab open → one is opened.
 *  - Copied only when the website is sure, the instruction was understood and the puzzle is under 2 minutes old.
 */

(function () {
  'use strict';

  const SITE_HOST = 'bomb-tan-one.vercel.app';
  const SITE_URL = 'https://' + SITE_HOST + '/#play=heist';
  const JOB = 'heistJob', ACK = 'heistAck', ANSWER = 'heistAnswer';
  const JOB_MAX_AGE_MS = 45000;  // for a Heist tab to take the puzzle: a newly opened one first has to load (about 4 MB)
  const ANSWER_MS = 20000;       // for the answer, once it is taken

  // ===========================================================================
  //  Heist website tab
  // ===========================================================================
  if (location.hostname === SITE_HOST) { runOnSite(); return; }

  function runOnSite() {
    const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const isHeist = () => !!(document.getElementById('modeSub') && document.getElementById('rawInput'));
    let lastJob = '';

    function take(job) {
      // not on the Heist page (a bomb is being played here): stay silent, another tab answers
      if (!job || job.id === lastJob || Date.now() - job.at > JOB_MAX_AGE_MS || !isHeist()) return;
      lastJob = job.id;
      GM_setValue(ACK, job.id);
      const bytes = Uint8Array.from(atob(job.image), c => c.charCodeAt(0));
      const onAnswer = event => {
        const d = event.data;
        if (!d || d.source !== 'heist-app' || d.type !== 'answer' || d.id !== job.id) return;
        window.removeEventListener('message', onAnswer);
        GM_setValue(ANSWER, JSON.parse(JSON.stringify(d)));
      };
      window.addEventListener('message', onAnswer);
      const msg = { source: 'heist-ext', type: 'image', id: job.id, name: job.name, mode: job.mode, slot: job.slot || 0, vent: job.vent ?? null, mime: job.mime, buf: bytes.buffer };
      // Firefox: the page can only read objects cloned into it
      page.postMessage(typeof cloneInto === 'function' ? cloneInto(msg, page) : msg, '*');
    }

    GM_addValueChangeListener(JOB, (_key, _old, job) => take(job));
    // a tab opened for a waiting puzzle: take it as soon as the Heist page is up
    const t0 = Date.now();
    const timer = setInterval(() => {
      if (isHeist()) { clearInterval(timer); take(GM_getValue(JOB, null)); }
      else if (Date.now() - t0 > JOB_MAX_AGE_MS) clearInterval(timer);
    }, 100);
  }

  // ===========================================================================
  //  UI styles
  // ===========================================================================
  const style = document.createElement('style');
  style.textContent = `
    .heist-solver-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #1e1f22;
      border: 1px solid #3f4147;
      border-radius: 6px;
      padding: 8px 12px;
      margin-top: 8px;
      max-width: 440px;
      font-family: 'gg sans', 'Noto Sans', system-ui, sans-serif;
      font-size: 13.5px;
      color: #dbdee1;
      box-shadow: 0 2px 6px rgba(0,0,0,0.25);
    }
    .heist-solver-text {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .heist-solver-title {
      color: #b5bac1;
      font-weight: 600;
      margin-right: 4px;
    }
    .heist-solver-ans {
      color: #58a6ff;
      font-weight: 700;
      user-select: all;
    }
    .heist-solver-ans.error {
      color: #f23f43;
    }
    .heist-solver-copy {
      background: #2b2d31;
      color: #dbdee1;
      border: 1px solid #4e5058;
      border-radius: 4px;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.12s ease;
    }
    .heist-solver-copy:hover {
      background: #35373c;
    }
    .heist-solver-copy.copied {
      background: #248046;
      border-color: #248046;
      color: #fff;
    }
  `;
  document.head.appendChild(style);

  // ===========================================================================
  //  The puzzle: what the embed text asks for
  // ===========================================================================
  const HEIST_NAMES = ['locksmith-captcha', 'locksmith-morse', 'locksmith-binary', 'locksmith-a1z26', 'vanguard-braille', 'vanguard-sort', 'gunner-shoot'];
  const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const NEEDS_INSTRUCTION = ['words', 'caesar', 'sort', 'colortext'];

  // → { mode, … }: mode is the website's name for the puzzle, '' = let the website work it out.
  // The text decides before the file name: Discord also posts Caesar as vanguard-sort / vanguard-braille.
  function readTask(text, fileName) {
    const t = text.replace(/\s+/g, ' ').toLowerCase();
    let m;
    if ((m = t.match(/shift (?:every|each|the|all) letters? (?:by )?(\d{1,2}|[a-z]+) ?(?:positions?|places?|steps?|letters?)? ?to the (left|right)/))) {
      const n = /^\d/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS.indexOf(m[1]);
      if (n > 0) return { mode: 'caesar', shift: m[2] === 'left' ? -n : n };
    }
    if ((m = t.match(/(?:written|words?|colou?red) in (green|purple|orange|black|red|blue)\b/))) {
      const n = t.match(/\ball (\d+) words?\b/);
      return { mode: 'colortext', color: m[1], count: n ? Number(n[1]) : 0 };
    }
    if ((m = t.match(/sort (?:the )?(?:numbers?|values?|digits?)?[^.]{0,30}?\b(ascending|descending|(?:smallest|lowest|largest|highest) to)/))) {
      return { mode: 'sort', order: /^(desc|larg|high)/.test(m[1]) ? 'desc' : 'asc' };
    }
    if ((m = t.match(/spell ([^.]{0,60}?)\bdigits?\b[^.]{0,60}?(left to right|right to left)/))) {
      const only = m[1].match(/\b(odd|even)\b/);
      const ignore = t.slice(0, m.index).match(/(?:ignore|skip) (?:all |the )*(odd|even)\b/);
      const parity = only ? only[1] : ignore ? (ignore[1] === 'odd' ? 'even' : 'odd') : 'normal';
      return { mode: 'words', key: parity + (m[2] === 'right to left' ? 'RL' : 'LR') };
    }
    const byName = { 'locksmith-captcha': 'captcha', 'locksmith-morse': 'morse', 'locksmith-binary': 'binary', 'locksmith-a1z26': 'a1z26' };
    return { mode: byName[fileName] || '' };
  }

  const shiftLetters = (s, by) => [...s].map(c => String.fromCharCode(65 + (((c.charCodeAt(0) - 65 + by) % 26) + 26) % 26)).join('');

  // The website's reading + the instruction → { text, problem }. A problem means: show it, don't copy it.
  function pickAnswer(task, a) {
    if (task.map) return { text: '', problem: a.map ? '' : a.error || 'the website did not see a map in it' };
    if (!a.ok) return { text: '', problem: a.error || 'the website could not read it' };
    let text = a.text || '';
    if (NEEDS_INSTRUCTION.includes(a.kind)) {
      if (task.mode !== a.kind) return { text: '', problem: 'did not understand the instruction (' + a.kind + ')' };
      if (a.kind === 'caesar') text = shiftLetters(a.letters || '', task.shift);
      if (a.kind === 'sort') text = (a.sorted || {})[task.order] || '';
      if (a.kind === 'words') text = (a.words || {})[task.key] || '';
      if (a.kind === 'colortext') {
        text = (a.colors || {})[task.color] || '';
        const n = text ? text.split(' ').length : 0;
        if (task.count && n !== task.count) return { text, problem: 'read ' + n + ' words, the puzzle asks for ' + task.count };
      }
    } else if (NEEDS_INSTRUCTION.includes(task.mode)) {
      return { text: '', problem: 'the picture looked like ' + a.kind + ', not ' + task.mode };
    }
    if (!text) return { text: '', problem: 'the answer came out empty' };
    return { text, problem: a.needsReview ? 'unsure' : '' };
  }

  // ===========================================================================
  //  Picture download and the trip to the website
  // ===========================================================================
  function download(url) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET', url, responseType: 'blob', timeout: 10000,
        onload: res => (res.status >= 200 && res.status < 300 && res.response) ? resolve(res.response) : reject(new Error('picture: HTTP ' + res.status)),
        onerror: () => reject(new Error('picture download failed')),
        ontimeout: () => reject(new Error('picture download timed out'))
      });
    });
  }

  // The full-size original, not Discord's resized preview
  function originalUrl(src) {
    const u = new URL(src);
    if (u.hostname === 'media.discordapp.net') u.hostname = 'cdn.discordapp.com';
    for (const k of ['width', 'height', 'format', 'quality']) u.searchParams.delete(k);
    return u.toString();
  }

  async function toBase64(blob) {
    const u8 = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  const openSite = active => GM_openInTab(SITE_URL, { active, insert: true });
  let onAck = () => {}, onAnswer = () => {};
  let newTab = null; // opened here, and it has not taken a puzzle yet: still loading, or this script may not run there
  const openSiteOnce = () => { if (!newTab || newTab.closed) newTab = openSite(false); };
  GM_addValueChangeListener(ACK, (_key, _old, id) => { newTab = null; onAck(id); });
  GM_addValueChangeListener(ANSWER, (_key, _old, a) => { if (a) onAnswer(a); });

  function askSite(name, { mode, slot, vent = null }, image, mime) {
    return new Promise((resolve, reject) => {
      const id = Date.now() + '-' + Math.random().toString(36).slice(2);
      const finish = (fn, value) => {
        clearTimeout(noTab); clearTimeout(limit);
        onAck = onAnswer = () => {};
        GM_deleteValue(JOB);
        fn(value);
      };
      const noTab = setTimeout(openSiteOnce, 700); // nobody took it: no Heist tab is open
      const giveUp = (ms, why) => setTimeout(() => finish(reject, new Error(why)), ms);
      let limit = giveUp(JOB_MAX_AGE_MS, 'no Heist tab took the puzzle. Allow Tampermonkey on ' + SITE_HOST + ' in your browser\'s extension settings, then reload the Heist tab');
      onAck = got => {
        if (got !== id) return;
        clearTimeout(noTab); clearTimeout(limit);
        limit = giveUp(ANSWER_MS, 'the Heist tab took the puzzle but did not answer. Reload that tab');
      };
      onAnswer = a => { if (a.id === id) finish(resolve, a); };
      GM_setValue(JOB, { id, at: Date.now(), name, mode, slot, vent, mime, image });
    });
  }

  // one at a time, so answers reach the clipboard in order
  let queue = Promise.resolve();
  function solve(src, name, task) {
    const picture = download(originalUrl(src)).catch(() => download(src));
    picture.catch(() => {}); // reported when its turn comes
    const run = queue.then(async () => {
      const blob = await picture;
      return pickAnswer(task, await askSite(name, task, await toBase64(blob), blob.type || 'image/png'));
    });
    queue = run.catch(() => {});
    return run;
  }

  const notify = (title, text) => GM_notification({ title, text, timeout: 8000 });

  // ===========================================================================
  //  Answer bar
  // ===========================================================================
  function buildBar(titleText, { text, problem }) {
    const bar = document.createElement('div');
    bar.className = 'heist-solver-bar';

    const label = document.createElement('div');
    label.className = 'heist-solver-text';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'heist-solver-title';
    titleSpan.textContent = titleText.replace(/^[^\w]+/, '').trim() + ':';
    const ansSpan = document.createElement('span');
    ansSpan.className = 'heist-solver-ans' + (problem ? ' error' : '');
    ansSpan.textContent = text || 'Not solved';
    label.append(titleSpan, ' ', ansSpan);
    if (problem) label.append(' (' + problem + ')');
    bar.append(label);
    if (!text) return { bar, copy() {} };

    const copyBtn = document.createElement('button');
    copyBtn.className = 'heist-solver-copy';
    copyBtn.type = 'button';
    copyBtn.textContent = 'Copy';
    let resetTimer = 0;
    const copy = () => {
      GM_setClipboard(text, 'text');
      copyBtn.textContent = 'Copied';
      copyBtn.classList.add('copied');
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyBtn.textContent = 'Copy';
        copyBtn.classList.remove('copied');
      }, 1500);
    };
    copyBtn.addEventListener('click', copy);
    bar.append(copyBtn);
    return { bar, copy };
  }

  // ===========================================================================
  //  Embed processing
  // ===========================================================================
  const EMBED_SELECTOR = 'article[class*="embed"], div[class*="embedWrapper"]';
  const IMG_SELECTOR = 'img[src*="/attachments/"]';
  const MAX_AGE_MS = 2 * 60 * 1000;  // older puzzles (scrolling up, switching channels) are left alone
  const DISCORD_EPOCH = 1420070400000;
  const RESULT_CACHE_MAX = 100;

  const embedState = new WeakMap();  // embed element -> { id, bar }
  const results = new Map();         // attachment id -> promise of { text, problem } (Discord re-renders messages)

  const parseSrc = src => {
    const m = src.match(/\/attachments\/\d+\/(\d+)\/([^/?]+)/);
    return m && { id: m[1], name: decodeURIComponent(m[2]).toLowerCase() };
  };
  // the id holds the time it was posted
  const isOld = id => Date.now() - (Number(BigInt(id) >> 22n) + DISCORD_EPOCH) > MAX_AGE_MS;

  // every new picture is solved once, and the result kept
  function solveOnce(id, src, name, task) {
    const result = solve(src, name, task).catch(err => {
      console.error('[Heist Solver]', err);
      return { text: '', problem: err.message };
    });
    results.set(id, result);
    if (results.size > RESULT_CACHE_MAX) results.delete(results.keys().next().value);
    return result;
  }

  async function processEmbed(embedEl) {
    const imgEl = embedEl.querySelector(IMG_SELECTOR);
    const pic = imgEl && parseSrc(imgEl.src);
    if (!pic) return;
    const { id, name } = pic, base = name.replace(/\.[a-z0-9]+$/, '');
    if (!HEIST_NAMES.includes(base)) return;

    let st = embedState.get(embedEl);
    if (st && st.id === id) return;
    if (st && st.bar) st.bar.remove();
    st = { id, bar: null };
    embedState.set(embedEl, st);

    const titleEl = embedEl.querySelector('[class*="embedTitle"]');
    const title = titleEl ? titleEl.textContent.trim() : 'Heist Challenge';
    const firstTime = !results.has(id);
    let who = '';
    if (firstTime) {
      if (isOld(id)) return;
      const descEl = embedEl.querySelector('[class*="embedDescription"]');
      const desc = descEl ? descEl.textContent : '';
      who = (desc.match(/@([^,@\n]{1,40}?)\s*,/) || [])[1] || ''; // "@Name, sort the numbers …"
      solveOnce(id, imgEl.src, name, readTask(title + ' ' + desc, base));
    }
    const result = await results.get(id);
    const { bar, copy } = buildBar(title, result);
    if (firstTime) { // even if Discord re-rendered the message meanwhile
      const { text, problem } = result;
      if (!problem) copy();
      notify(problem ? 'Heist: not copied' : 'Heist: copied ✓',
        (problem ? (text || 'Not solved') + ' (' + problem + ')' : text) + (who ? ' · for @' + who : ''));
    }
    if (embedState.get(embedEl) !== st) return;
    st.bar = bar;
    embedEl.insertAdjacentElement('afterend', bar);
  }

  // ===========================================================================
  //  Map pictures go to the website's map: the three buildings to choose from (heist-maps-0, heist-maps-1 …), and
  //  the map itself (heist-map). No notification: a new one comes every few seconds
  // ===========================================================================
  const MAP_SELECTOR = 'img[src*="/heist-map"]';

  async function processMap(imgEl) {
    const pic = parseSrc(imgEl.src);
    const kind = pic && pic.name.match(/^heist-map(s-\d+)?\./);
    if (!kind || results.has(pic.id) || isOld(pic.id)) return;
    let slot = 0; // 0 = the website keeps the slot it is on
    let vent = null; // "Vent Map: …" → true, "Heist Map: …" → false
    if (!kind[1]) {
      const box = imgEl.closest(EMBED_SELECTOR) || imgEl.closest('li');
      const text = box ? box.textContent : '';
      const which = text.match(/(vent|heist)\s*map/i);
      if (which) vent = which[1].toLowerCase() === 'vent';
      const floor = text.match(/floor\s*([1-5])\s*\/\s*\d/i); // "Heist Map: Briarwood Museum (Floor 1/3)"
      if (floor) slot = Number(floor[1]);
    }
    const { problem } = await solveOnce(pic.id, imgEl.src, pic.name, { map: true, mode: '', slot, vent });
    if (problem) console.warn('[Heist Solver] map not added:', problem);
  }

  // ===========================================================================
  //  Observe Discord chat (throttled)
  // ===========================================================================
  const SCAN_DELAY_MS = 120;
  let scanTimer = 0;
  function runScan() {
    scanTimer = 0;
    for (const el of document.querySelectorAll(EMBED_SELECTOR)) processEmbed(el);
    for (const el of document.querySelectorAll(MAP_SELECTOR)) processMap(el);
  }
  function scheduleScan() {
    if (!scanTimer) scanTimer = setTimeout(runScan, SCAN_DELAY_MS);
  }

  new MutationObserver(scheduleScan).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src']
  });
  scheduleScan();

  GM_registerMenuCommand('Open the Heist website', () => openSite(true));
})();
