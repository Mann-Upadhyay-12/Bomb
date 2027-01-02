// What the userscript in Discord (bomb-solver.js) sends to this page, and the answers that go back.
//
// The script posts each of the bomb bot's messages here with its picture: { source: 'bomb-ext', type: 'job',
// id, kind, … }. This page does with it what a player would: make the level, start the clock, open the
// module, paste the picture or the manual. So everything else (rooms, strikes, auto-copy) works as with a
// paste by hand. Kinds:
//   choices  the "Choose a Bomb" picture: the bombs are offered on the page (BombOffers.jsx)
//   chose    "You chose Beta.": that bomb's level opens, its time waits in the timer
//   bomb     bomb.webp: the clock runs from when it was posted. The first one fills the modules from its cards;
//            later ones of the same bomb only set the strikes and the solved marks (a module's own pictures are
//            newer by then)
//   module   a module the Defuser opened: its picture goes to its card, and the answer goes back
//   open     a button of a module's message was pressed: its card is the one in hand now
//   manual   anything else of the bot's that names a module: its text and pictures go to that module
//   over     the bomb detonated, or is defused: the clock stops
// Back: { source: 'bomb-app', type: 'done', id, … } for each job, { type: 'cards' } whenever an answer
// changes, { type: 'status' } whenever what is missing or solved does, { type: 'copy' } when the page would have
// copied an answer (copyOut.js).
// The script only carries: everything that is worked out, and every rule about it, is in the page.
import { useSyncExternalStore } from 'react';
import { imageToData, readBoard, boardIsRed } from '../level/levelVision.js';
import { inspectPicture } from '../pictureCheck.js';
import { readStrikes } from '../level/strikeVision.js';
import { levelFromBoard, openBoardLevel, boardLevelNow, takeBoardPicture, queueCard } from '../level/boardDrop.js';
import { KNOWN_MODULE_NAMES } from '../sectionsData.js';
import { startBombClock, setBombStrikes, bombSecondsLeft, fmtClock, BOMB_CLOCK_KEY } from '../bombClock.js';
import { setSharedState, peekSharedState, setSharedSetting, peekSharedSetting, onSharedState } from '../sharedSetting.js';
import { SERIAL_KEY } from '../bombSerial.js';
import { startNewGame } from '../newGame.js';
import { inRoom, roomNow, roomNewGame } from '../room/roomClient.js';
import { cardHasPicture, cardUpdatingNow, onCardUpdating } from '../room/roomCards.js';
import { onLocalAnswers, localAnswer } from '../room/roomBoard.js';
import { pause, later } from '../../utils/later.js';
import { giveManual } from '../manualRouter.js';
import { missingNow, onMissing, thingsToGet } from '../missing.js';
import { setSolvedFrom, solvedNow, solvedCount, setBreakerFrom, setBreaker, breakerState, breakerOff, endBomb, clearBombEnd, SOLVED_KEY, END_KEY, BREAKER_KEY } from '../bombProgress.js';
import { NAME_OF } from '../components/BombStatus.jsx';
import { BREAKER_TEXT } from '../components/BreakerAlert.jsx';
import { setCopyOut } from './copyOut.js';
import { bestPick, readMora } from './bestPick.js';
import { pageOf, chosenName, liveSeconds, serialIn, moduleIn, subjectIn, manualPicture, manualText, bombOver, readOffers, matchOffer, alike, liveAt, wholeTime } from './bombMessages.js';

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

/** A new bomb is being chosen: the last one's manuals, serial and answers go, as with NEW GAME. within: in a
 *  room, not when a teammate's page did it this long ago. */
async function newGame(within = 60000) {
  cards.clear();
  after.clear();
  for (const id of Object.keys(lastCard)) delete lastCard[id];
  spare.clear();
  if (!inRoom()) { startNewGame(); return; }
  const last = roomNow().newGame;
  if (last && Date.now() - last.at < within) return;
  try { await roomNewGame(); } catch (e) { console.warn('New game for the room failed', e); }
}

async function choices(job) {
  if (offers.key !== job.key) {
    setOffers({ key: job.key, list: [], chosen: null });
    await newGame();
  }
  const img = imageToData(await loadImage(job.files[0]), 1800), found = await readOffers(img, pageOf(job.text), () => pause(0));
  if (!found.length) return { ok: false, error: 'no bombs found in that picture' };
  const list = [...offers.list.filter((o) => !found.some((f) => f.name === o.name && f.sec === o.sec)), ...found];
  setOffers({ ...offers, list });
  if (offers.chosen && found.some((o) => o.name === offers.chosen)) pickOffer(offers.chosen);
  addMora(img, found, job.key); // not waited for: the text reader can take seconds to start, and a choice may be next
  return { ok: true, note: found.map((o) => `${o.name ? `${o.name} ` : ''}${fmtClock(o.sec)}`).join(' · ') };
}

/** Reads what each of these bombs pays, and says which one looks best (also under the picture in Discord). */
async function addMora(img, found, key) {
  for (const o of found) {
    let mora = null;
    try { mora = await readMora(img, o.box); } catch (e) { console.warn('The Mora couldn’t be read', e); }
    if (offers.key !== key) return; // chosen and gone, or another bomb's choices
    setOffers({ ...offers, list: offers.list.map((x) => (x.box === o.box ? { ...x, mora } : x)) });
  }
  const { best, easiest } = bestPick(offers.list), pick = best || easiest;
  if (!pick || !pick.name || offers.chosen) return;
  post({ type: 'status', bomb: key, needs: [], done: 0, total: 0, best: best ? `best pick: ${best.name} (${best.mora.toLocaleString('en-US')} Mora)` : `easiest: ${easiest.name}` });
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

let liveKey = ''; // the bomb this page filled its modules from
// The bomb the manuals belong to: kept over a reload, shared with the room, forgotten by New game
const LIVE_KEY = 'bombvision_live_bomb';
const lastLive = () => peekSharedSetting(LIVE_KEY) || '';

/** Is this the bomb that is already open, in a new message or brought by a teammate's page before? */
function sameBomb(job, names) {
  if (job.key === liveKey) return true;
  const clock = peekSharedState(BOMB_CLOCK_KEY), left = clock && Number.isFinite(clock.at) ? bombSecondsLeft(clock, Date.now()) : 0;
  // (alone: the page was reloaded since, and its pictures are gone: filled again)
  if (lastLive() === job.key) return inRoom() && (left > 0 || Boolean(peekSharedState(END_KEY)));
  if (!lastLive() || !(left > 0)) return false;
  // (posted again, it says what is left; more time than that is the next bomb)
  const said = liveSeconds(job.text), level = boardLevelNow();
  if (said && said > left + 60) return false;
  return Boolean(liveKey || inRoom()) && Boolean(level && names.length && alike(level.modules, names) === 1);
}

async function bomb(job) {
  warmUp();
  lastStatus = ''; // said again with every picture (Discord may have been reloaded since)
  const data = imageToData(await loadImage(job.files[0]), 1400);
  const { titles } = readBoard(data);
  const strikes = readStrikes(data, titles), end = bombOver(job.text);
  if (sameBomb(job, titles.map((t) => t.name).filter(Boolean))) {
    liveKey = job.key;
    dropOffers();
    if (strikes != null) setBombStrikes(strikes);
    setSolvedFrom(titles);
    setBreakerFrom(titles);
    if (end) endBomb(end.how, { at: job.seen, why: end.why });
    setSharedSetting(LIVE_KEY, job.key);
    publishStatus();
    return { ok: true, note: end ? 'timer stopped' : strikes ? `strikes: ${strikes}` : '', again: true };
  }
  if (end) return { ok: true, note: 'this bomb is over' };
  // a second bomb whose choices this page never saw: the first one's manuals are wrong for it
  if (lastLive() && lastLive() !== job.key) await newGame(10 * 60000);
  setSharedSetting(LIVE_KEY, job.key);
  liveKey = job.key;
  clearBombEnd();
  setSolvedFrom(titles, { fresh: true });
  setBreaker('on');
  setBreakerFrom(titles);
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
  publishStatus();
  if (level.modules.length) await takeBoardPicture({ titles, timer: null, red, data, strikes }, { levelDone: true, key: job.files[0].roomId || '' });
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
    // a teammate's script brought this very picture first: the card has it (or is reading it)
    const had = cardHasPicture(id, index, file.roomId);
    (had ? ({ done }) => done(true) : queueCard)({ id, index, file, done: (ok, error) => {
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

// two of these on a bomb have a manual each (the owner, 2027-01-02, for Complex Wires): one that doesn't say whose it
// is would give a wrong answer on the other, so the player is asked
const OWN_MANUAL = new Set(['complexwires', 'wireplace', 'pipes']);
const copiesOf = (name) => { const l = boardLevelNow(); return l && l.modules ? l.modules.filter((n) => n === name).length : 1; };
/** Which copy a manual is for: its "#2", the one the player said (job.index), the one opened last, or the first
 *  that still has none. null: it has to be asked. */
function manualCard(m, job) {
  if (Number.isInteger(job.index)) return job.index;
  if (m.index != null) return m.index;
  if (OWN_MANUAL.has(m.id) && copiesOf(m.name) > 1) return null;
  if (lastCard[m.id] != null) return lastCard[m.id];
  const lacks = missingNow().filter((x) => x.module === m.id).map((x) => x.card);
  return lacks.length ? Math.min(...lacks) : 0;
}
const lacking = (id, cardsOf) => missingNow().filter((x) => x.module === id && cardsOf.includes(x.card)).flatMap((x) => x.items.filter((i) => i !== 'serial').map((i) => `${x.card} ${i}`));

async function aboutModule(job) {
  const serial = serialIn(job.text);
  if (serial && serial !== peekSharedSetting(SERIAL_KEY)) setSharedSetting(SERIAL_KEY, serial);
  const isModule = job.kind === 'module';
  // what a manual says it is about, before anything its text mentions
  const subject = isModule ? '' : subjectIn(job.title) || subjectIn(job.text) || job.files.map((f) => manualPicture(f.name)).find(Boolean) || '';
  const m = subject ? moduleIn(subject) : moduleIn(job.alt, job.title, job.text.split('\n').find((l) => l.trim())) || (isModule ? await titled(job.files[0]) : null);
  const nothing = { ok: true, card: null, note: serial ? `serial ${serial}` : '' };
  if (!m) return isModule ? { ok: false, error: 'the message doesn’t name a module the site knows' } : nothing;
  // the Breaker's own message, after it was flipped: known before the bomb's next picture
  if (m.id === 'breaker' && isModule && job.files.length && liveKey) {
    const state = breakerState(imageToData(await loadImage(job.files[0]), 800));
    if (state) setBreaker(state);
  }
  // (the serial and the batteries are in one message: Batteries only when this bomb has them)
  if (!m.solvable || (m.id === 'batteries' && !hasModule('Batteries'))) return nothing;
  if (!isModule) return manual(job, m, Boolean(subject), nothing);
  const index = m.index != null ? m.index : 0, card = `${m.id}:${index}`;
  lastCard[m.id] = index;
  await openCard(m.id, index);
  const kept = spare.get(m.id);
  if (kept && spare.delete(m.id)) await loadManual({ ...kept, index }, m, true, nothing);
  if (READS_MESSAGE.has(m.id)) pasteText(job.text);
  cards.add(card);
  readingCard = card;
  if (job.files.length) give(m.id, index, job.files, true);
  return { ok: true, card, ...cardsNow() };
}

// manuals of modules this bomb doesn't have (the wrong line of the menu, or a title the picture's reading missed):
// kept until that module is opened, because showing them would leave the bomb's level. module id → job
const spare = new Map();
const onBomb = (name) => { const l = boardLevelNow(); return !l || !l.modules || !l.modules.length || l.modules.includes(name); };

/** A manual (told: it says so itself), or another message about a module: its text and pictures go there. */
async function manual(job, m, told, nothing) {
  if (!onBomb(m.name) && lastCard[m.id] == null) {
    if (!told) return nothing;
    spare.set(m.id, job);
    return { ok: true, card: null, note: `${m.name} isn’t on this bomb: its manual is kept in case it is` };
  }
  return loadManual(job, m, told, nothing);
}
async function loadManual(job, m, told, nothing) {
  const index = manualCard(m, job);
  if (index == null) return { ok: true, card: null, note: `which ${m.name} is this for?`, pick: Array.from({ length: copiesOf(m.name) }, (_, i) => i) };
  const to = [index], text = manualText(job.text), before = lacking(m.id, to);
  await openCard(m.id, index);
  readingCard = `${m.id}:${index}`;
  let took = giveManual(m.id, text) || pasteText(text);
  if (job.files.length) took = (await give(m.id, index, job.files, false)) || took;
  await pause(60); // (the module says what it still lacks once it has drawn)
  const still = lacking(m.id, to);
  if (took && (!still.length || still.length < before.length)) {
    return { ok: true, card: null, note: `${m.name}${copiesOf(m.name) > 1 && OWN_MANUAL.has(m.id) ? ` #${index + 1}` : ''} manual loaded${still.length ? `, still needed: ${[...new Set(still.map((i) => i.slice(2)))].join(', ')}` : ''}` };
  }
  const failed = { ok: false, manual: told, error: `the site couldn’t read this as ${m.name}’s manual` };
  // (a module that needs no manual: Chess's is only an explanation)
  return still.length ? (told || job.files.length ? failed : nothing) : told || !job.files.length ? nothing : failed;
}

/** A button of this module's message was pressed in Discord: the page shows its card, and copies its answers. */
async function open(job) {
  const [, id, n] = /^([a-z0-9]{2,20}):(\d)$/.exec(job.card || '') || [];
  if (!id) return { ok: false, error: 'no such card' };
  lastCard[id] = Number(n);
  readingCard = job.card;
  cards.add(job.card);
  await openCard(id, Number(n));
  return { ok: true, card: job.card, ...cardsNow() };
}

function over(job) {
  const end = bombOver(job.text);
  if (!end) return aboutModule({ ...job, kind: 'manual' }); // (only sounded like it)
  // (an old message that changed: it happened when it was seen)
  endBomb(end.how, { at: job.edited ? job.seen : liveAt(job), why: end.why });
  return { ok: true, note: end.how === 'boom' ? 'timer stopped' : 'defused: timer stopped' };
}
/** The module by the title on its picture, when the message's words don't name it. */
async function titled(file) {
  if (!file) return null;
  const info = inspectPicture(await loadImage(file));
  return info.kind === 'module' && info.names.length === 1 ? moduleIn(info.names[0]) : null;
}
const hasModule = (name) => { const l = boardLevelNow(); return Boolean(l && l.modules && l.modules.includes(name)); };

const KINDS = { choices, chose, bomb, module: aboutModule, manual: aboutModule, open, over };

// one at a time, in the order Discord posted them
let line = Promise.resolve();
let lastJobAt = -Infinity;
function take(d) {
  line = line.then(async () => {
    lastJobAt = Date.now();
    const files = (d.files || []).map((f) => {
      const file = new File([f.buf], f.name || 'discord.png', { type: f.mime || 'image/png' });
      // the same on every teammate's page (room/roomCards.js); sent again by hand: a new picture
      if (/^\d{5,25}$/.test(f.id || '') && !d.again) file.roomId = `dc-${f.id}`;
      return file;
    });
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
  const out = {}, solved = new Set(solvedNow());
  for (const key of cards) {
    const [id, index] = key.split(':');
    const busy = reading.get(key) > 0 || Boolean(cardUpdatingNow(id, Number(index))), { a, hint, copy } = localAnswer(id, Number(index));
    // An old answer next to a new picture would be entered: none is given while it's being read, nor when
    // it couldn't be. Many modules say that only on the page and keep their answer, so "the same" is said too.
    const last = after.get(key), old = !busy && last && a === last.was ? last : null;
    out[key] = busy || (old && old.error) ? { a: '', hint: '', copy: '', busy, error: busy ? '' : old.error }
      : { a, hint: hint || (old && a ? 'the same as before this picture' : ''), copy, busy, error: '' };
    if (solved.has(key)) out[key].solved = true;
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

/** What is missing and what is solved, for the bar under the bomb in Discord, and the line at the bottom of its
 *  page while the Breaker is OFF. → { needs: [words], done, total, alert } */
let lastStatus = '', statusSoon = false;
function publishStatus() {
  if (statusSoon || !(liveKey || lastLive())) return;
  statusSoon = true;
  later(() => {
    statusSoon = false;
    const level = boardLevelNow(), solved = new Set(solvedNow()), copies = {};
    for (const n of (level && level.modules) || []) { const k = KNOWN_MODULE_NAMES[n]; if (k) copies[k.id] = (copies[k.id] || 0) + 1; }
    const needs = peekSharedState(END_KEY) ? [] : thingsToGet(missingNow().filter((x) => copies[x.module] && !solved.has(`${x.module}:${x.card}`)), NAME_OF, copies).map((n) => n.what);
    const now = { bomb: liveKey || lastLive(), needs, ...solvedCount(level, solved), alert: breakerOff() ? BREAKER_TEXT : '' }, text = JSON.stringify(now);
    if (text === lastStatus) return;
    lastStatus = text;
    post({ type: 'status', ...now });
  }, 150);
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
  const offAnswers = onLocalAnswers(publish), offMissing = onMissing(publishStatus), offUpdating = onCardUpdating(publish);
  const offSolved = onSharedState(SOLVED_KEY, () => { publish(); publishStatus(); }), offEnd = onSharedState(END_KEY, publishStatus), offBreaker = onSharedState(BREAKER_KEY, publishStatus);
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
    offMissing();
    offUpdating();
    offSolved();
    offEnd();
    offBreaker();
    setCopyOut(null);
    delete document.documentElement.dataset.bombBridge;
  };
}
