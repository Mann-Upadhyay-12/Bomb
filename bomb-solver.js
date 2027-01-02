// ==UserScript==
// @name         Bomb Defusal Discord Helper
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  Brings the bomb bot's messages from Discord to the Bomb website (bomb-tan-one.vercel.app): level, timer, module pictures and manuals. The answers show under each module in Discord.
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
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @connect      cdn.discordapp.com
// @connect      media.discordapp.net
// ==/UserScript==

/*
 * v1.0: the bomb's version of the Heist script (solver.js). It reads Discord's page and adds its own bar under a
 * message; it never clicks or sends anything in Discord. All the solving is done by the website in another tab.
 *
 *  - bomb-choices.webp   the three bombs on each page go to the website, with their times and modules
 *  - "You chose Beta."   that bomb's level opens on the website, its time waits in the timer
 *  - bomb.webp           the timer starts, counted from when Discord got the picture, and the modules are filled
 *                        later pictures of it mark what is solved
 *  - module.webp / .gif  the picture goes to its module (#1, #2 …); the answer comes back under it
 *  - manuals             "On the subject of …" and *-manual.webp: text and pictures go to that module
 *  - "Bomb detonated"    the timer on the website stops
 *
 * v1.1: you press a button of a module's message (Maze #1's "Enter Movements"): that module's answer is copied,
 *       never another one's, and the website shows that module. The bar under the bomb says which manuals are
 *       still needed. Both players can run it: in a room, one picture is used once.
 *
 * v1.2: a red line at the bottom of Discord while the bomb's Breaker is OFF. Two Complex Wires have a diagram each:
 *       when the manual's message doesn't say whose it is, the bar under it asks (#1 or #2).
 *
 * v1.3: the needy modules, from the newest bomb.webp, wherever you have scrolled: the line at the bottom also says which
 *       module to power cycle when Bluescreen crashes (with the seconds left) and which one the Eye allows. "This module
 *       is disarmed" marks it solved at once. Moving the mouse over a GIF no longer sends it again.
 *
 * Something not picked up? Tampermonkey's menu → "Copy the log of this bomb", and send that.
 */

(function () {
  'use strict';

  const SITE_HOST = 'bomb-tan-one.vercel.app';
  const SITE_URL = 'https://' + SITE_HOST + '/#play=bomb';
  const JOB = 'bombJob', ACK = 'bombAck', DONE = 'bombDone', CARDS = 'bombCards', COPY = 'bombCopy', STATUS = 'bombStatus', SEEN = 'bombSeen';
  const JOB_MAX_AGE_MS = 45000;  // for a Bomb tab to take a message: a newly opened one first has to load (about 4 MB)
  const DONE_MS = 40000;         // for the page to be done with it, once it is taken

  if (location.hostname === SITE_HOST) { runOnSite(); return; }

  // ===========================================================================
  //  Bomb website tab
  // ===========================================================================
  function runOnSite() {
    const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const ready = () => document.documentElement.dataset.bombBridge === '1'; // the page says it can take messages
    let lastJob = '';

    // Several Bomb tabs open: one of them takes the messages (in a room, two would share every picture twice).
    // The tab you look at last is the one.
    let held = null, queued = null; // held: this tab is the one; queued: it waits for its turn
    const mine = () => !navigator.locks || !!held;
    function ask(steal) {
      if (queued) queued.abort();
      const turn = steal ? null : (queued = new AbortController());
      let h = null;
      const over = () => { if (held === h) held = null; if (queued === turn) queued = null; };
      navigator.locks.request('bomb-discord', steal ? { steal } : { signal: turn.signal }, () => {
        if (queued === turn) queued = null;
        return ready() ? new Promise(drop => { h = held = { drop }; }) : undefined;
      }).then(over, over);
    }
    function tend() {
      if (!navigator.locks) return;
      if (ready()) { if (!held && !queued) ask(false); } else if (held) held.drop(); // gone to the Heist page
    }
    window.addEventListener('focus', () => { if (navigator.locks && ready() && !held) ask(true); });

    function take(job) {
      if (!job || !mine() || job.id === lastJob || Date.now() - job.at > JOB_MAX_AGE_MS || !ready()) return;
      lastJob = job.id;
      GM_setValue(ACK, job.id);
      const files = job.files.map(f => ({ id: f.id, name: f.name, mime: f.mime, buf: Uint8Array.from(atob(f.data), c => c.charCodeAt(0)).buffer }));
      const msg = { ...job, source: 'bomb-ext', type: 'job', files };
      // Firefox: the page can only read objects cloned into it
      page.postMessage(typeof cloneInto === 'function' ? cloneInto(msg, page) : msg, '*');
    }

    window.addEventListener('message', event => {
      const d = event.data;
      if (!d || d.source !== 'bomb-app') return;
      const plain = JSON.parse(JSON.stringify(d));
      if (d.type === 'done') GM_setValue(DONE, plain);
      if (d.type === 'cards') GM_setValue(CARDS, { n: plain.n, cards: plain.cards });
      if (d.type === 'status') GM_setValue(STATUS, { ...plain, at: Date.now() });
      if (d.type === 'copy') GM_setValue(COPY, { at: Date.now(), text: plain.text, card: plain.card });
    });
    GM_addValueChangeListener(JOB, (_key, _old, job) => take(job));
    // a tab opened for a waiting message (or switched to the bomb page) takes it as soon as it can
    setInterval(() => { tend(); if (ready() && mine()) take(GM_getValue(JOB, null)); }, 250);
    tend();
  }

  // ===========================================================================
  //  The bar under a message
  // ===========================================================================
  const style = document.createElement('style');
  style.textContent = `
    .bomb-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      box-sizing: border-box; width: fit-content; min-width: 220px; max-width: min(520px, 100%);
      margin: 6px 0 4px; padding: 8px 12px; border: 1px solid #3f4147; border-radius: 6px; background: #1e1f22;
      font-family: 'gg sans', 'Noto Sans', system-ui, sans-serif; font-size: 14px; line-height: 1.4; color: #dbdee1;
    }
    .bomb-bar-text { min-width: 0; overflow-wrap: anywhere; }
    .bomb-bar-title { color: #b5bac1; font-weight: 600; margin-right: 6px; }
    .bomb-bar-ans { color: #58a6ff; font-weight: 700; font-size: 16px; user-select: all; }
    .bomb-bar-note { color: #b5bac1; }
    .bomb-bar.bad .bomb-bar-note { color: #fa777c; }
    .bomb-bar.old { opacity: .55; }
    .bomb-bar button {
      flex-shrink: 0; padding: 4px 10px; border: 1px solid #4e5058; border-radius: 4px; background: #2b2d31; color: #dbdee1;
      font: 600 12px/1.4 inherit; font-family: inherit; cursor: pointer;
    }
    .bomb-bar button:hover { background: #35373c; }
    .bomb-bar button + button { margin-left: 6px; }
    .bomb-alerts {
      position: fixed; left: 50%; bottom: 84px; transform: translateX(-50%); z-index: 99999; display: flex; flex-direction: column; align-items: center; gap: 8px;
      width: max-content; max-width: calc(100vw - 24px);
    }
    .bomb-alert {
      display: flex; align-items: center; gap: 14px; box-sizing: border-box; max-width: 100%; padding: 13px 14px 13px 20px; border: 2px solid #e5484d; border-radius: 10px;
      background: #1c0f10; color: #ff8a8a; font: 700 18px/1.35 'gg sans', 'Noto Sans', system-ui, sans-serif; box-shadow: 0 10px 34px rgba(0, 0, 0, .55);
    }
    .bomb-alert b { flex-shrink: 0; color: #fff; font-variant-numeric: tabular-nums; }
    .bomb-alert button { padding: 3px 9px; border: 1px solid rgba(229, 72, 77, .55); border-radius: 6px; background: none; color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
    .bomb-bar button.copied { background: #248046; border-color: #248046; color: #fff; }
  `;
  document.head.appendChild(style);

  const bars = new Map(); // message id → { el, parts, view, card, live }
  const BARS_MAX = 60;

  /** Shows `view` ({ title, answer, note, bad, old, button: [label, fn] }) under a message. */
  function show(mid, view) {
    let bar = bars.get(mid);
    if (!bar) {
      const el = document.createElement('div');
      el.className = 'bomb-bar';
      const text = document.createElement('div'), title = document.createElement('span'), ans = document.createElement('span'), note = document.createElement('span');
      text.className = 'bomb-bar-text'; title.className = 'bomb-bar-title'; ans.className = 'bomb-bar-ans'; note.className = 'bomb-bar-note';
      text.append(title, ans, ' ', note);
      const button = document.createElement('button');
      button.type = 'button';
      button.addEventListener('click', e => { e.stopPropagation(); if (bar.view.button) bar.view.button[1](); });
      const picks = document.createElement('span');
      picks.style.flexShrink = '0';
      el.append(text, button, picks);
      bar = { el, title, ans, note, button, picks, view: {}, card: null, live: false };
      bars.set(mid, bar);
      if (bars.size > BARS_MAX) { const [first] = bars.keys(); bars.get(first).el.remove(); bars.delete(first); }
    }
    bar.view = { ...bar.view, ...view };
    const v = bar.view;
    bar.title.textContent = v.title || '';
    bar.ans.textContent = v.answer || '';
    bar.note.textContent = v.note || '';
    bar.button.hidden = !v.button;
    bar.button.style.display = v.button ? '' : 'none';
    if (v.button) bar.button.textContent = v.button[0];
    bar.button.classList.toggle('copied', !!v.copied);
    bar.picks.replaceChildren(...(v.picks || []).map(([label, fn]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.addEventListener('click', e => { e.stopPropagation(); fn(); });
      return b;
    }));
    bar.el.classList.toggle('bad', !!v.bad);
    bar.el.classList.toggle('old', !!v.old);
    place(mid, bar);
    return bar;
  }
  /** Discord draws a message again when the bot edits it, and the bar may go with the old one: put back. */
  function place(mid, bar) {
    if (bar.el.isConnected) return;
    const box = document.getElementById('message-accessories-' + mid) || document.getElementById('message-content-' + mid);
    if (box) box.insertAdjacentElement('afterend', bar.el);
  }

  function copyText(mid, text) {
    GM_setClipboard(text, 'text');
    show(mid, { copied: true, button: ['Copied', () => copyText(mid, text)] });
    setTimeout(() => {
      const bar = bars.get(mid);
      if (bar && bar.view.copied) show(mid, { copied: false, button: bar.view.answer ? ['Copy', () => copyText(mid, bar.copy || bar.view.answer)] : null });
    }, 1500);
  }

  // what the website shows for each module card: { 'wireseq:0': { a, hint, copy, busy, error } }
  let cards = {}, cardsN = 0;
  const gotCards = v => { if (!v || !v.cards || v.n < cardsN) return; cards = v.cards; cardsN = v.n; drawCards(); };
  function drawCard(mid, bar) {
    const c = bar.card && cards[bar.card];
    if (!bar.live || !c) return;
    const same = bar.view.answer === c.a;
    if (!same) bar.copy = '';
    if (c.solved) { show(mid, { answer: '', bad: false, copied: false, note: '✓ solved', button: null }); return; }
    show(mid, {
      answer: c.a, bad: !!c.error, copied: same && bar.view.copied,
      note: c.busy ? 'reading…' : c.error || (c.hint ? c.hint.toLowerCase() : c.a ? '' : 'no answer yet: see the site'),
      button: c.a ? (same && bar.view.copied ? bar.view.button : ['Copy', () => copyText(mid, bar.copy || c.copy || c.a)]) : null
    });
  }
  const drawCards = () => bars.forEach((bar, mid) => drawCard(mid, bar));
  GM_addValueChangeListener(CARDS, (_key, _old, v) => gotCards(v));
  // the website would have copied this answer itself (its COPY ON DECODE), but you are here
  let lateCopy = null; // came before the bar knew its module
  let inHand = '';     // the module whose button was pressed last: only its answers are copied
  function takeCopy(c) {
    if (!c || Date.now() - c.at > 5000 || document.hidden || (inHand && c.card !== inHand)) return;
    lateCopy = c;
    for (const [mid, bar] of bars) {
      if (bar.live && bar.card === c.card && !(cards[c.card] || {}).solved) { lateCopy = null; bar.copy = c.text; copyText(mid, c.text); return; }
    }
  }
  GM_addValueChangeListener(COPY, (_key, _old, c) => takeCopy(c));

  // what the bomb still needs, and how much of it is solved: under the bomb's own message
  let status = null;
  function drawStatus() {
    const bar = status && bars.get(status.bomb);
    if (!bar || bar.view.old || bar.base == null) return;
    show(status.bomb, { note: [bar.base, status.best, status.done ? status.done + ' of ' + status.total + ' solved' : '', status.needs.length ? 'still needed: ' + status.needs.join(', ') : ''].filter(Boolean).join(' · ') || 'up to date' });
  }
  // What the needy modules want now (the Breaker is OFF, the Eye is open, Bluescreen crashed): the website says it, and it
  // stays at the bottom of the screen for as long as that is so, wherever the chat is scrolled to
  let alerts = [], alertsPut = new Set(), alertBox = null; // put: the ones hidden with ✕, until they say something else
  function drawAlerts(list) {
    alerts = list;
    const now = Date.now(), live = alerts.filter(a => !a.until || now < a.until + 1500);
    alertsPut = new Set([...alertsPut].filter(t => live.some(a => a.text === t)));
    const shown = live.filter(a => !alertsPut.has(a.text)), key = shown.map(a => a.text).join('\n');
    if (!shown.length) { if (alertBox) { alertBox.remove(); alertBox = null; } return; }
    if (!alertBox || !alertBox.isConnected || alertBox.dataset.key !== key) {
      if (alertBox) alertBox.remove();
      alertBox = document.createElement('div');
      alertBox.className = 'bomb-alerts'; alertBox.dataset.key = key;
      for (const a of shown) {
        const line = document.createElement('div'), words = document.createElement('span'), left = document.createElement('b'), x = document.createElement('button');
        line.className = 'bomb-alert'; line.setAttribute('role', 'alert');
        words.textContent = '⚠ ' + a.text;
        x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Hide this until it happens again');
        x.addEventListener('click', e => { e.stopPropagation(); alertsPut.add(a.text); drawAlerts(alerts); });
        line.append(words, left, x);
        alertBox.append(line);
      }
      document.body.appendChild(alertBox);
    }
    shown.forEach((a, i) => {
      const left = alertBox.children[i].children[1], s = a.until ? Math.max(0, Math.ceil((a.until - now) / 1000)) : 0, text = a.until ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : '';
      if (left.textContent !== text) left.textContent = text;
    });
  }
  setInterval(() => { if (alerts.some(a => a.until)) drawAlerts(alerts); }, 250);
  const gotStatus = v => { if (!v || !v.needs) return; status = v; drawStatus(); drawAlerts(v.alerts || []); };
  GM_addValueChangeListener(STATUS, (_key, _old, v) => gotStatus(v));
  const last = GM_getValue(STATUS, null); // Discord was reloaded in the middle of a bomb
  if (last && Date.now() - last.at < 10 * 60000) gotStatus(last);

  // ===========================================================================
  //  The trip to the website, one message at a time
  // ===========================================================================
  let onAck = () => {}, onDone = () => {};
  let newTab = null;
  const openSite = active => GM_openInTab(SITE_URL, { active, insert: true });
  const openSiteOnce = () => { if (!newTab || newTab.closed) newTab = openSite(false); };
  GM_addValueChangeListener(ACK, (_key, _old, id) => { newTab = null; onAck(id); });
  GM_addValueChangeListener(DONE, (_key, _old, d) => { if (d) onDone(d); });

  function askSite(job) {
    const light = job.kind === 'open' || job.kind === 'cycled'; // only worth it when a Bomb tab is there already
    return new Promise((resolve, reject) => {
      const id = Date.now() + '-' + Math.random().toString(36).slice(2);
      const finish = (fn, value) => {
        clearTimeout(noTab); clearTimeout(limit);
        onAck = onDone = () => {};
        GM_deleteValue(JOB);
        fn(value);
      };
      const noTab = light ? 0 : setTimeout(openSiteOnce, 1600); // nobody took it: no Bomb tab is open (a hidden one that just loaded needs a second)
      const giveUp = (ms, why) => setTimeout(() => finish(reject, new Error(why)), ms);
      let limit = giveUp(light ? 2000 : JOB_MAX_AGE_MS, 'no Bomb tab took this. Allow Tampermonkey on ' + SITE_HOST + ' in your browser\'s extension settings, then reload the Bomb tab');
      onAck = got => {
        if (got !== id) return;
        clearTimeout(noTab); clearTimeout(limit);
        limit = giveUp(DONE_MS, 'the Bomb tab took this but did not answer. Reload that tab');
      };
      onDone = d => { if (d.id === id) finish(resolve, d); };
      GM_setValue(JOB, { ...job, id, at: Date.now() });
    });
  }

  let skew = 0; // how far Discord's clock is ahead of this computer's: the bomb's timer counts from Discord's
  function download(url) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET', url, responseType: 'blob', timeout: 10000,
        onload: res => {
          const date = Date.parse((/^date:\s*(.+)$/im.exec(res.responseHeaders || '') || [])[1]);
          if (date) skew = date + 500 - Date.now(); // (the header has whole seconds)
          (res.status >= 200 && res.status < 300 && res.response) ? resolve(res.response) : reject(new Error('picture: HTTP ' + res.status));
        },
        onerror: () => reject(new Error('picture download failed')),
        ontimeout: () => reject(new Error('picture download timed out'))
      });
    });
  }
  // The full-size original (and a GIF with its frames), not Discord's resized preview
  function originalUrl(src) {
    const u = new URL(src);
    if (u.hostname === 'media.discordapp.net') u.hostname = 'cdn.discordapp.com';
    for (const k of [...u.searchParams.keys()]) if (!['ex', 'is', 'hm'].includes(k)) u.searchParams.delete(k);
    return u.toString();
  }
  async function toFile(pic) {
    const blob = await download(originalUrl(pic.src)).catch(() => download(pic.src));
    const u8 = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    const ext = pic.name.split('.').pop();
    return { id: pic.id, name: pic.name, mime: blob.type || 'image/' + ext, data: btoa(s) };
  }

  let queue = Promise.resolve();
  /** One message → what the website did with it. Downloads start at once, the website gets them in order. */
  function deliver(job, pics) {
    const files = Promise.all(pics.map(toFile));
    files.catch(() => {}); // reported when its turn comes
    const run = queue.then(async () => { const got = await files; return askSite({ ...job, files: got, skew }); });
    queue = run.catch(() => {});
    return run;
  }

  // ===========================================================================
  //  Discord's messages
  // ===========================================================================
  const DISCORD_EPOCH = 1420070400000;
  const MAX_AGE_MS = 2 * 60 * 1000;       // older messages (scrolling up, switching channels) are left alone …
  const BOMB_MAX_AGE_MS = 8 * 60 * 1000;  // … but a bomb still running gets its timer
  const BOMB_CHANNEL_MS = 20 * 60 * 1000; // after a bomb was seen in a channel, the bot's other messages there count
  const timeOf = id => Number(BigInt(id) >> 22n) + DISCORD_EPOCH; // an id holds the time it was made

  // what was handled, kept over a reload: a bomb's timer and level must not start twice
  let seen = GM_getValue(SEEN, []);
  const handled = key => seen.includes(key);
  const handle = key => { seen = [...GM_getValue(SEEN, []).filter(k => k !== key), key].slice(-400); GM_setValue(SEEN, seen); };

  const bombChannels = new Map(); // channel id → when a bomb was last seen there
  const log = [];
  const note = entry => { log.push({ t: new Date().toISOString().slice(11, 23), ...entry }); if (log.length > 400) log.shift(); };

  /** The pictures attached to a message (also one only you can see) → [{ id, name, src, alt }]. */
  function picturesIn(li) {
    const out = new Map();
    for (const el of li.querySelectorAll('img[src*="attachments/"], a[href*="attachments/"]')) {
      const src = el.src || el.href, m = src.match(/attachments\/\d+\/(\d+)\/([^/?]+)/);
      if (!m) continue;
      const had = out.get(m[1]);
      if (!had) out.set(m[1], { id: m[1], name: decodeURIComponent(m[2]).toLowerCase(), src, alt: el.alt || '' });
      else if (!had.alt && el.alt) had.alt = el.alt;
    }
    return [...out.values()].filter(p => /\.(webp|png|gif|jpe?g)$/.test(p.name));
  }

  // Discord's own words in a message, which come and go: a GIF's button while the mouse is over it, and "(edited)" with its
  // date, hidden for screen readers
  const ownWords = t => t.replace(/(Add to|Remove from) Favorites/g, '').replace(/\(edited\)(\s*[^\n]{0,60}?\d{1,2}[:.]\d{2}(\s?[AP]M)?)?/g, '');

  /** The message's own words: without its author, the time, and Discord's notes around it. */
  function wordsOf(mid) {
    const parts = ['message-content-', 'message-accessories-'].map(p => document.getElementById(p + mid)).filter(Boolean);
    return ownWords(parts.map(el => el.innerText || '').join('\n'))
      .split('\n').filter(l => !/^\s*(•\s*)?(only you can see this\b.*|dismiss message|•)?\s*$/i.test(l) || !l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  /** Did a bot write it? (Messages in a row by one author carry the name only on the first.) */
  function fromBot(li) {
    // (a reply shows who it answers above it, with that one's own tag)
    const own = (n, what) => [...n.querySelectorAll(what)].some(el => !el.closest('[id^="message-reply-context-"], [class*="repliedMessage"]'));
    for (let n = li; n; n = n.previousElementSibling) if (own(n, '[id^="message-username-"]')) return own(n, '[class*="botTag"]');
    return false;
  }
  // times count down in the text ("in 39 seconds", "a minute ago"): the same message otherwise
  const sameWords = t => t.replace(/\b(in )?(\d+|an?|a few) (seconds?|minutes?|hours?)( ago)?/gi, '').replace(/\s+/g, ' ');

  const lastWords = new Map(); // message id → its words as last looked at
  // channel → the newest (bottommost) message with a bomb.webp: the only one that is up to date
  const lastBombs = new Map();
  const endWords = t => /\bbomb\b[^.!?\n]{0,30}\b(detonated|exploded|blew up|defused)\b|\bdefused\b[^.!?\n]{0,15}\bbomb\b|\bbomb is safe\b/i.test(t) && !/on the subject of/i.test(t);
  const kindOf = p => /^bomb-choices/.test(p.name) ? 'choices' : /^bomb\./.test(p.name) ? 'bomb' : /^module\./.test(p.name) ? 'module' : 'manual';

  function scan() {
    const all = [];
    for (const li of document.querySelectorAll('li[id^="chat-messages-"]')) {
      const m = li.id.match(/(\d+)-(\d+)$/);
      if (!m) continue;
      const pics = picturesIn(li);
      all.push([li, m[1], m[2], pics]);
      if (pics.some(p => kindOf(p) === 'bomb') && BigInt(m[2]) > (lastBombs.get(m[1]) || 0n)) lastBombs.set(m[1], BigInt(m[2]));
    }
    for (const one of all) { try { look(...one); } catch (e) { console.error('[Bomb helper]', e); } }
    bars.forEach((bar, mid) => place(mid, bar));
  }

  function look(li, channel, mid, pics) {
    const lastBomb = lastBombs.get(channel) || 0n, age = Date.now() - timeOf(mid);
    const fresh = p => !handled(p.id) && Date.now() - timeOf(p.id) < (kindOf(p) === 'bomb' ? BOMB_MAX_AGE_MS : MAX_AGE_MS);
    const sure = pics.find(p => kindOf(p) !== 'manual' && fresh(p));
    for (const p of pics) if (kindOf(p) !== 'manual' && timeOf(p.id) > (bombChannels.get(channel) || 0)) bombChannels.set(channel, timeOf(p.id));
    const inBomb = Date.now() - (bombChannels.get(channel) || 0) < BOMB_CHANNEL_MS;
    if (!inBomb) return;
    // a message with nothing new in it
    const news = pics.filter(fresh), raw = ownWords(['message-content-', 'message-accessories-'].map(p => (document.getElementById(p + mid) || {}).textContent || '').join(' '));
    const before = lastWords.get(mid);
    if (!news.length && before === raw) return;
    lastWords.set(mid, raw);
    if (!news.length && age > MAX_AGE_MS && before === undefined) return; // (remembered: an edit of it is news)
    if (!sure && !fromBot(li)) return;

    const text = wordsOf(mid);
    const head = li.querySelector('[id^="message-accessories-"] :is(h1, h2, h3, [class*="embedTitle"])');
    const title = head ? head.textContent.trim() : '';
    const alt = (news.find(p => p.alt) || {}).alt || '';
    // "in 6 minutes" as one of Discord's own countdowns: it says what is left now, not the whole time
    const ticking = [...li.querySelectorAll('[id^="message-"] :is([class*="timestamp"], [role="note"])')].some(e => /\bin \d+ (second|minute)/i.test(e.textContent));
    const job = { key: mid, text, title, alt, ticking, edited: before !== undefined, posted: timeOf(mid), seen: Date.now() };
    const wordsNew = before === undefined || sameWords(before) !== sameWords(raw);
    if (news.length || wordsNew) note({ message: mid, pictures: news.map(p => p.name), alt, title, text: text.slice(0, 1500) });

    if (/\byou chose\s+[A-Z]/i.test(text) && !pics.length) {
      if (handled('chose' + mid)) return;
      handle('chose' + mid);
      send('chose', mid, job, []);
      return;
    }
    if (sure) {
      news.forEach(p => handle(p.id));
      if (kindOf(sure) === 'bomb' && BigInt(mid) < lastBomb) return; // an older picture of it: out of date
      if (kindOf(sure) === 'bomb') job.picAt = timeOf(sure.id); // when this picture was made: a crash counts from there
      send(kindOf(sure), mid, job, [sure]);
      return;
    }
    // how the bomb ended: a new message, or one of this bomb's that now says so
    if (endWords(text) && !handled('over' + mid) && (before === undefined || (lastBomb && BigInt(mid) >= lastBomb))) {
      handle('over' + mid);
      news.forEach(p => handle(p.id));
      send('over', mid, job, news);
      return;
    }
    // an open module's words changed without a new picture (Laundry's next load)
    if (!news.length && wordsNew && before !== undefined && pics.some(p => kindOf(p) === 'module')) { send('module', mid, job, []); return; }
    if (!news.length && (pics.some(p => kindOf(p) !== 'manual') || /^\W*bomb\W*$/i.test(title))) return; // (the bomb's older message loses its picture)
    // the bot's other messages: the website takes them when they name a module (a manual), or the serial
    if (!news.length && (!wordsNew || age > MAX_AGE_MS || (text.length < 30 && !/serial/i.test(text)))) return;
    news.forEach(p => handle(p.id));
    send('manual', mid, job, news);
  }

  const TITLES = { choices: 'Bombs', chose: 'Chosen', bomb: 'Bomb', over: 'Bomb', manual: 'Manual' };
  let bombKey = ''; // the bomb the live bars belong to
  const putAway = (which) => bars.forEach((b, id) => { if (b.live && which(b, id)) { b.live = false; show(id, { old: true, button: null, copied: false }); } });
  /** Another bomb: the answers still shown are about the last one. */
  function nextBomb(mid) {
    putAway((b, id) => id !== mid);
    bars.forEach((b, id) => { if (id !== mid) b.card = null; });
    bombKey = mid; inHand = '';
    if (!status || status.bomb !== mid) { status = null; drawAlerts([]); }
  }
  /** The same bomb in a new message (the bot posts one after every solved module): the bar moves to it. */
  function movedTo(mid) {
    const bar = bars.get(bombKey);
    if (bar) { bar.el.remove(); bars.delete(bombKey); }
    bombKey = mid;
  }
  /** pressed: a button of this message was pressed, so its answer is copied too. */
  async function send(kind, mid, job, pics, pressed = false) {
    if (kind === 'choices' && bombKey !== mid) nextBomb(mid);
    if (kind === 'module') inHand = '';
    const quiet = kind === 'manual'; // most of the bot's messages are no manual: nothing is said unless it was one
    const title = kind === 'module' ? (job.alt || job.title || 'Module').replace(/[`*_]/g, '').replace(/^[^\w]+/, '').replace(/\s*Module\s*$/i, '') : TITLES[kind];
    if (!quiet) {
      const bar = show(mid, { title, answer: '', note: kind === 'module' ? 'reading…' : 'sending to the site…', bad: false, old: false, copied: false, button: null });
      bar.live = false;
    }
    const again = () => send(kind, mid, { ...job, again: true }, pics, pressed);
    if (bars.has(mid)) bars.get(mid).view.picks = null;
    try {
      const res = await deliver({ ...job, kind }, pics);
      note({ message: mid, kind, result: { ok: res.ok, note: res.note, error: res.error, card: res.card, saw: res.saw } });
      if (!res.ok) { if (!quiet || pics.length || res.manual) show(mid, { title, note: res.error, bad: true, button: pics.length ? ['Send again', again] : null }); return; }
      if (kind === 'module' && res.card) {
        // an earlier message about the same module keeps its last answer, greyed
        putAway((b, id) => id !== mid && b.card === res.card);
        const bar = bars.get(mid);
        if (!bar) return;
        bar.card = res.card; bar.live = true; bar.copy = '';
        gotCards(res);
        drawCard(mid, bar);
        if (pressed) press(mid, bar); else takeCopy(lateCopy);
        return;
      }
      if (kind === 'module') { const bar = bars.get(mid); if (bar) { bar.el.remove(); bars.delete(mid); } return; } // nothing to solve (Breaker, The Eye …)
      // two modules with a manual each, and the message doesn't say whose this one is
      if (res.pick) { show(mid, { title, note: res.note, bad: false, button: null, picks: res.pick.map(i => ['#' + (i + 1), () => send(kind, mid, { ...job, index: i }, pics)]) }); return; }
      if (kind === 'bomb' && bombKey !== mid) { if (res.again) movedTo(mid); else nextBomb(mid); }
      if (kind === 'bomb' || kind === 'choices') {
        const bar = bars.get(mid);
        if (bar) bar.base = res.note || (res.again && bar.base) || '';
      }
      if (!quiet || res.note) show(mid, { title: quiet && /^serial /.test(res.note) ? 'Bomb Info' : title, note: res.note || (kind === 'bomb' && (bars.get(mid) || {}).base) || (res.again ? 'up to date' : 'done'), bad: false, button: null });
      if (kind === 'bomb' || kind === 'choices') drawStatus();
    } catch (err) {
      console.error('[Bomb helper]', err);
      note({ message: mid, kind, result: err.message });
      if (!quiet || pics.length) show(mid, { title, note: err.message, bad: true, button: ['Send again', again] });
    }
  }

  // ===========================================================================
  //  You press a button of a module's message ("Enter Movements" of Maze #1)
  // ===========================================================================
  /** That module is the one in hand: its answer is copied now, or as soon as the website has it. */
  function press(mid, bar) {
    inHand = bar.card;
    const c = cards[bar.card];
    if (c && c.a && !c.busy && !c.solved) copyText(mid, bar.copy || c.copy || c.a);
  }
  // Only listened to: the press goes on to Discord as always.
  document.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest('button, [role="button"]');
    const box = button && button.closest('[id^="message-accessories-"]'), li = box && box.closest('li[id^="chat-messages-"]');
    const m = li && li.id.match(/(\d+)-(\d+)$/);
    if (!m) return;
    const mid = m[2], bar = bars.get(mid);
    // Bluescreen's crash is dealt with (the wrong module would have ended the bomb)
    if (/^\W*power[- ]?cycle\W*$/i.test(button.textContent)) { deliver({ kind: 'cycled', key: mid }, []).catch(() => {}); return; }
    if (bar && bar.card) {
      if (!bar.live) { putAway((b, id) => id !== mid && b.card === bar.card); bar.live = true; show(mid, { old: false }); drawCard(mid, bar); }
      press(mid, bar);
      deliver({ kind: 'open', card: bar.card, key: mid }, []).then(gotCards, () => {}); // the website shows it too
      return;
    }
    // no bar: Discord was reloaded since, or the message is older. The website may have its answer
    const pics = bar ? [] : picturesIn(li).filter(p => kindOf(p) === 'module');
    if (!pics.length || BigInt(mid) < (lastBombs.get(m[1]) || 0n) || Date.now() - (bombChannels.get(m[1]) || 0) > BOMB_CHANNEL_MS) return;
    const news = pics.filter(p => !handled(p.id)), head = box.querySelector('h1, h2, h3, [class*="embedTitle"]');
    news.forEach(p => handle(p.id));
    send('module', mid, { key: mid, text: wordsOf(mid), title: head ? head.textContent.trim() : '', alt: pics[0].alt, ticking: false, edited: false, posted: timeOf(mid), seen: Date.now() }, news, true);
  }, true);

  // ===========================================================================
  //  Watch Discord's chat
  // ===========================================================================
  const SCAN_DELAY_MS = 120;
  let scanTimer = 0;
  const scheduleScan = () => { if (!scanTimer) scanTimer = setTimeout(() => { scanTimer = 0; scan(); }, SCAN_DELAY_MS); };
  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src', 'href'] });
  scheduleScan();

  GM_registerMenuCommand('Open the Bomb website', () => openSite(true));
  GM_registerMenuCommand('Copy the log of this bomb', () => GM_setClipboard(JSON.stringify(log, null, 1), 'text'));
})();
