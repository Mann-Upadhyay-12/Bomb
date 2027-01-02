// What the userscript in Discord (bomb-solver.js) sends to this page, and the answers that go back.
//
// The script posts each of the bomb bot's messages here with its picture: { source: 'bomb-ext', type: 'job',
// id, kind, … }. This page does with it what a player would: make the level, start the clock, open the
// module, paste the picture or the manual. So everything else (rooms, strikes, auto-copy) works as with a
// paste by hand. Kinds:
//   choices  the "Choose a Bomb" picture: the bombs are offered on the page (BombOffers.jsx)
//   chose    "You chose Beta.": that bomb's level opens, its time waits in the timer
//   bomb     bomb.webp: the clock runs from when it was posted. The first one fills the modules from its cards;
//            later ones of the same bomb only set the strikes (a module's own pictures are newer by then)
//   module   a module the Defuser opened: its picture goes to its card, and the answer goes back
//   manual   anything else of the bot's that names a module: its text and pictures go to that module
// Back: { source: 'bomb-app', type: 'done', id, … } for each job, { type: 'cards' } whenever an answer
// changes, { type: 'copy' } when the page would have copied an answer (copyOut.js).
import { useSyncExternalStore } from 'react';
import { imageToData, readBoard, boardIsRed } from '../level/levelVision.js';
import { inspectPicture } from '../pictureCheck.js';
import { readStrikes } from '../level/strikeVision.js';
import { levelFromBoard, openBoardLevel, boardLevelNow, takeBoardPicture, queueCard } from '../level/boardDrop.js';
import { KNOWN_MODULE_NAMES } from '../sectionsData.js';
import { startBombClock, setBombStrikes, fmtClock, BOMB_CLOCK_KEY } from '../bombClock.js';
import { setSharedState, setSharedSetting, peekSharedSetting } from '../sharedSetting.js';
import { SERIAL_KEY } from '../bombSerial.js';
import { startNewGame } from '../newGame.js';
import { inRoom, roomNow, roomNewGame } from '../room/roomClient.js';
import { onLocalAnswers, localAnswer } from '../room/roomBoard.js';
import { pause, later } from '../../utils/later.js';
import { setCopyOut } from './copyOut.js';
import { pageOf, chosenName, liveSeconds, serialIn, moduleIn, readOffers, matchOffer, alike, liveAt, wholeTime } from './bombMessages.js';

// ── the bombs on offer (BombOffers.jsx shows them) ──────────────────────────────────────────────
let offers = { key: '', list: [], chosen: null }; // key: the Discord message they came in
const listeners = new Set();
function setOffers(next) { offers = next; listeners.forEach((l) => l()); }
export const useOffers = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => offers);
export const dropOffers = () => setOffers({ key: '', list: [], chosen: null });

const solvable = (names) => names.filter((n) => KNOWN_MODULE_NAMES[n] && KNOWN_MODULE_NAMES[n].isImplemented);
// the same id on every teammate's page, so a room doesn't open one bomb's level twice
const offerLevel = (key, o) => levelFromBoard(o.modules.map((name) => ({ name })), { timer: o.sec, id: `bomb-${key}-${o.name || o.sec}`, name: o.name });

/** This bomb will be played (chosen in Discord, or tapped on the page): its level, and its time in the timer. */
export function pickOffer(name) {
  const o = offers.list.find((x) => x.name === name);
  setOffers({ ...offers, chosen: name });
  if (!o) return null;
  if (solvable(o.modules).length) openBoardLevel(offerLevel(offers.key, o));
  setSharedState(BOMB_CLOCK_KEY, { set: o.sec });
  return o;
}

// ── jobs ────────────────────────────────────────────────────────────────────────────────────────
const loadImage = (file) => new Promise((ok, no) => {
  const url = URL.createObjectURL(file), img = new Image();
  const end = (fn) => () => { URL.revokeObjectURL(url); fn(img); };
  img.onload = end(ok);
  img.onerror = end(() => no(new Error('the picture couldn’t be opened')));
  img.src = url;
});

/** A new bomb is being chosen: the last one's manuals, serial and answers go, as with NEW GAME. */
async function newGame() {
  cards.clear();
  after.clear();
  if (!inRoom()) { startNewGame(); return; }
  const last = roomNow().newGame;
  if (last && Date.now() - last.at < 60000) return; // a teammate's page just did
  try { await roomNewGame(); } catch (e) { console.warn('New game for the room failed', e); }
}

async function choices(job) {
  if (offers.key !== job.key) {
    setOffers({ key: job.key, list: [], chosen: null });
    await newGame();
  }
  const found = await readOffers(imageToData(await loadImage(job.files[0]), 1800), pageOf(job.text), () => pause(0));
  if (!found.length) return { ok: false, error: 'no bombs found in that picture' };
  const list = [...offers.list.filter((o) => !found.some((f) => f.name === o.name && f.sec === o.sec)), ...found];
  setOffers({ ...offers, list });
  if (offers.chosen && found.some((o) => o.name === offers.chosen)) pickOffer(offers.chosen);
  return { ok: true, note: found.map((o) => `${o.name ? `${o.name} ` : ''}${fmtClock(o.sec)}`).join(' · ') };
}

/** The text reader takes seconds to start: done while the bomb is still on its way, not in its first module. */
const warmUp = () => { import('../../modules/search/searchOCR.js').then((m) => m.ensureOCRWorker()).catch(() => {}); };

function chose(job) {
  warmUp();
  const name = chosenName(job.text);
  if (!name) return { ok: false, error: 'no bomb named' };
  const o = pickOffer(name);
  return { ok: true, note: o ? `${name}: level open, ${fmtClock(o.sec)} waits for the bomb` : name };
}

let liveKey = '';
async function bomb(job) {
  warmUp();
  const data = imageToData(await loadImage(job.files[0]), 1400);
  const { titles } = readBoard(data);
  const strikes = readStrikes(data, titles);
  if (job.key === liveKey) {
    if (strikes != null) setBombStrikes(strikes);
    return { ok: true, note: strikes ? `strikes: ${strikes}` : '', again: true };
  }
  liveKey = job.key;
  const names = titles.map((t) => t.name).filter(Boolean);
  const at = liveAt(job), age = Math.max(0, job.seen - at);
  const text = liveSeconds(job.text), said = text && job.ticking ? wholeTime(text, age) : text;
  const offer = matchOffer(offers.list, names, { chosen: offers.chosen, sec: said });
  const sec = offer ? offer.sec : said;
  if (sec) startBombClock(sec, at);
  // the level: the picture's modules (the offer's small picture can be misread), under the bomb's name
  const red = boardIsRed(data).red;
  const level = levelFromBoard(titles, { red, timer: sec, name: offer ? offer.name : null, id: `bomb-live-${job.key}` });
  const now = boardLevelNow();
  if (level.modules.length && !(now && alike(now.modules, level.modules) === 1)) {
    openBoardLevel(level);
    await pause(30);
  }
  dropOffers();
  if (level.modules.length) await takeBoardPicture({ titles, timer: null, red, data, strikes }, { levelDone: true });
  return { ok: true, note: `${offer && offer.name ? `${offer.name} · ` : ''}${!sec ? 'the time isn’t known: type it on the site' : age < 5000 ? `timer started at ${fmtClock(sec)}` : `timer running, ${fmtClock(Math.max(0, Math.round(sec - age / 1000)))} left`} · ${names.length} module${names.length === 1 ? '' : 's'}` };
}

/** Shows a module's card, as a tap on its tab would. */
async function openCard(id, index) {
  window.dispatchEvent(new CustomEvent('bb:open-card', { detail: { module: id, card: index, must: true } }));
  await pause(40);
}

/** A bot message's words, as if they were copied and pasted "in air". → did a module take them? */
function pasteText(text) {
  const field = document.activeElement;
  // the cursor left in SERIAL or another box: the player is in Discord, not typing there
  if (field && field !== document.body && !document.hasFocus()) field.blur();
  const e = new Event('paste', { bubbles: true, cancelable: true });
  const clipboardData = { types: ['text/plain'], items: [], files: [], getData: (t) => (t === 'text/plain' || t === 'text' ? text : '') };
  Object.defineProperties(e, { clipboardData: { value: clipboardData }, fromDiscord: { value: true } });
  document.body.dispatchEvent(e);
  return e.defaultPrevented;
}

const reading = new Map(); // card key → pictures being read: its old answer isn't the new picture's
const after = new Map();   // card key → { was, error }: its last picture is in. was: the answer before it
const lastCard = {};       // module id → the card last opened from Discord (a manual has no number)
const cards = new Set();   // the cards Discord asked about
let readingCard = '';      // whose answer a copy is
let held = null;           // an answer copied while its card was still reading: only the last one goes out

/** puzzle: the module's own picture, not a manual's (its answer should change with it). */
async function give(id, index, files, puzzle) {
  const key = `${id}:${index}`, was = localAnswer(id, index).a;
  readingCard = key;
  cards.add(key);
  if (!(reading.get(key) > 0)) after.delete(key);
  reading.set(key, (reading.get(key) || 0) + files.length);
  publish();
  const all = files.map((file) => new Promise((resolve) => {
    queueCard({ id, index, file, done: (ok, error) => {
      reading.set(key, reading.get(key) - 1);
      if (puzzle) after.set(key, { was, error: ok ? '' : error || 'couldn’t read that picture' });
      if (!(reading.get(key) > 0) && held && held.card === key) {
        if (ok && localAnswer(id, index).a) post({ type: 'copy', ...held });
        held = null;
      }
      resolve(ok);
      publish();
    } });
  }));
  return (await Promise.all(all)).every(Boolean);
}

// the modules that read something from the Defuser's message itself
const READS_MESSAGE = new Set(['piano', 'laundry', 'bluescreen', 'battleship']);

async function aboutModule(job) {
  const serial = serialIn(job.text);
  if (serial && serial !== peekSharedSetting(SERIAL_KEY)) setSharedSetting(SERIAL_KEY, serial);
  const isModule = job.kind === 'module';
  const m = moduleIn(job.alt, job.title, job.text.split('\n').find((l) => l.trim())) || (isModule ? await titled(job.files[0]) : null);
  const nothing = { ok: true, card: null, note: serial ? `serial ${serial}` : '' };
  if (!m) return isModule ? { ok: false, error: 'the message doesn’t name a module the site knows' } : nothing;
  // (the serial and the batteries are in one message: Batteries only when this bomb has them)
  if (!m.solvable || (m.id === 'batteries' && !hasModule('Batteries'))) return nothing;
  const index = m.index != null ? m.index : isModule ? 0 : lastCard[m.id] || 0;
  if (isModule) lastCard[m.id] = index;
  await openCard(m.id, index);
  const text = !isModule || READS_MESSAGE.has(m.id) ? pasteText(job.text) : false;
  const card = `${m.id}:${index}`;
  if (isModule) cards.add(card);
  const read = job.files.length ? give(m.id, index, job.files, isModule) : Promise.resolve(false);
  if (isModule) return { ok: true, card, ...cardsNow() };
  const picture = await read;
  return text || picture ? { ok: true, card: null, note: `${m.name} manual loaded` } : { ok: false, error: `the site didn’t take this as ${m.name}’s manual` };
}
/** The module by the title on its picture, when the message's words don't name it. */
async function titled(file) {
  if (!file) return null;
  const info = inspectPicture(await loadImage(file));
  return info.kind === 'module' && info.names.length === 1 ? moduleIn(info.names[0]) : null;
}
const hasModule = (name) => { const l = boardLevelNow(); return Boolean(l && l.modules && l.modules.includes(name)); };

const KINDS = { choices, chose, bomb, module: aboutModule, manual: aboutModule };

// one at a time, in the order Discord posted them
let line = Promise.resolve();
let lastJobAt = -Infinity;
function take(d) {
  line = line.then(async () => {
    lastJobAt = Date.now();
    const files = (d.files || []).map((f) => new File([f.buf], f.name || 'discord.png', { type: f.mime || 'image/png' }));
    let res;
    try { res = await KINDS[d.kind]({ key: '', text: '', title: '', alt: '', posted: Date.now(), seen: Date.now(), ...d, files }); } catch (e) {
      console.error('A message from Discord couldn’t be used', e);
      res = { ok: false, error: String((e && e.message) || e) };
    }
    post({ type: 'done', id: d.id, ...res });
  });
}

// ── back to Discord ─────────────────────────────────────────────────────────────────────────────
const post = (msg) => window.postMessage({ source: 'bomb-app', ...msg }, '*');
let soon = false, last = '', stamp = 0;
/** → { cards: { 'wireseq:0': { a, hint, copy, busy, error } }, n } (n: the newer one has the higher) */
function cardsNow() {
  const out = {};
  for (const key of cards) {
    const [id, index] = key.split(':');
    const busy = reading.get(key) > 0, { a, hint, copy } = localAnswer(id, Number(index));
    // An old answer next to a new picture would be entered: none is given while it's being read, nor when
    // it couldn't be. Many modules say that only on the page and keep their answer, so "the same" is said too.
    const last = after.get(key), old = !busy && last && a === last.was ? last : null;
    out[key] = busy || (old && old.error) ? { a: '', hint: '', copy: '', busy, error: busy ? '' : old.error }
      : { a, hint: hint || (old && a ? 'the same as before this picture' : ''), copy, busy, error: '' };
  }
  stamp = Math.max(stamp + 1, Date.now());
  return { cards: out, n: stamp };
}
function publish() {
  if (soon || !cards.size) return;
  soon = true;
  later(() => {
    soon = false;
    const now = cardsNow(), text = JSON.stringify(now.cards);
    if (text === last) return;
    last = text;
    post({ type: 'cards', ...now });
  }, 20);
}

const COPY_WITHIN_MS = 60000;
/** App, once. → a function that stops it. */
export function startDiscordBridge() {
  const onMessage = (event) => {
    const d = event.data;
    if (event.source !== window || !d || d.source !== 'bomb-ext' || d.type !== 'job' || !(d.kind in KINDS)) return;
    take(d);
  };
  window.addEventListener('message', onMessage);
  const offAnswers = onLocalAnswers(publish);
  setCopyOut((text) => {
    if (Date.now() - lastJobAt > COPY_WITHIN_MS) return false;
    if (reading.get(readingCard) > 0) held = { text, card: readingCard };
    else post({ type: 'copy', text, card: readingCard });
    return true;
  });
  // the script looks for this: a bomb page that can take jobs (an older page can't)
  document.documentElement.dataset.bombBridge = '1';
  return () => {
    window.removeEventListener('message', onMessage);
    offAnswers();
    setCopyOut(null);
    delete document.documentElement.dataset.bombBridge;
  };
}
