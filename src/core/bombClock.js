// The bomb's clock: one countdown from 8:00 that the top bar's timer, the needy reminder and
// Batteries' timer-digit help all read, so starting (or stopping) any of them does the same to the others.
//
// Stored as { at: Date.now() when set, sec: what the bomb's timer showed then } — "▶" at the bomb's
// start is { at: now, sec: 480 }; typing what the timer shows ("6:42") re-syncs it mid-game.
// `at` can be a little ahead: Generate Level's ▶ START LEVEL starts it 3 s later, at the board's own
// timer ({ at: now + 3000, sec: 360 }); until then the timer shows 6:00 and waits.
// A mistake takes time off the timer (strike): `strikes` counts them, and `sec` drops by as much.
// The strikes are kept with a stopped clock too ({ strikes }, { set, strikes }): the modules' rules follow
// them (strikeRules.js) whether or not anyone runs the timer. A new bomb starts from 0: ▶ from 8:00,
// START LEVEL, a selection-screen picture and New game; ■, a typed time and ▶ from one keep them.
// The key is Batteries' old one (it had the first timer): rooms share it and New game clears it
// (roomKeys.js ROOM_MEMORY, newGame.js GAME_MEMORY), so a teammate's ▶ starts everyone's clock.
import { useEffect, useState } from 'react';
import { useSharedState, setSharedState, peekSharedState } from './sharedSetting.js';
import { readSetting } from './settings.js';
import { STRIKE_SECONDS } from './gameRules.js';
import { strikeCount, ruleStrikes } from './strikeRules.js';
import { BOMB_START, fmtClock } from '../modules/batteries/batteriesSolver.js';

export { BOMB_START, fmtClock };
export const BOMB_CLOCK_KEY = 'batteries_timer_sync';

/** Seconds left on the bomb's timer at `now` (ms), or null when the clock isn't running. */
export const bombSecondsLeft = (clock, now) =>
  clock ? Math.max(0, Math.min(clock.sec, clock.sec - Math.floor((now - clock.at) / 1000))) : null;

/** Whole seconds until a clock set to start later starts counting (0 once it runs, or with no clock). */
export const bombStartsIn = (clock, now) => (clock && clock.at > now ? Math.ceil((clock.at - now) / 1000) : 0);

/** Mistakes made so far (0–2), on a running or a stopped clock. */
export const strikesOf = (clock) => strikeCount(clock && clock.strikes);

/** Seconds the next mistake takes off, or null when the next one ends the bomb. */
export const nextStrike = (clock) => STRIKE_SECONDS[strikesOf(clock)] ?? null;

/** The clock after one more mistake (the 1st takes 1:00 off, the 2nd 2:00); unchanged after the last. */
export function addStrike(clock) {
  const off = nextStrike(clock);
  return !clock || off == null ? clock : { ...clock, sec: clock.sec - off, strikes: strikesOf(clock) + 1 };
}

/** The clock with the last mistake taken back (a mis-tap). */
export function undoStrike(clock) {
  const n = strikesOf(clock);
  return !n ? clock : { ...clock, sec: clock.sec + STRIKE_SECONDS[n - 1], strikes: n - 1 };
}

/**
 * The stored value (running, waiting for ▶, or null) with the strikes set to n. On a running clock each
 * one added takes its time off the timer, and each one taken away gives it back; a stopped clock only
 * keeps the number (a typed time is what the bomb shows, so it already has the time taken off).
 */
export function withStrikes(raw, n) {
  const want = strikeCount(n);
  if (raw && Number.isFinite(raw.at) && Number.isFinite(raw.sec)) {
    let c = raw;
    while (strikesOf(c) < want) c = addStrike(c);
    while (strikesOf(c) > want) c = undoStrike(c);
    return c;
  }
  const set = raw && Number.isFinite(raw.set) ? { set: raw.set } : null;
  return want ? { ...set, strikes: want } : set;
}

/** Sets the strikes from outside React (a picture of the whole bomb shows them). → did it change? */
export function setBombStrikes(n) {
  const raw = peekSharedState(BOMB_CLOCK_KEY) || null;
  if (strikesOf(raw) === strikeCount(n)) return false;
  setSharedState(BOMB_CLOCK_KEY, withStrikes(raw, n));
  return true;
}

// a practice bomb had 10 minutes (2027-01-02); a typed time over this is a typing mistake
export const BOMB_MAX = 20 * 60;

/**
 * When the bomb's timer showed 8:00 (ms) — the needy modules' 30-second cycles count from here. A bomb of more
 * than 8 minutes counts from when it was set instead (whole cycles earlier), not from 8:00 still to come.
 */
export const bombStartedAt = (clock) => {
  if (!clock) return null;
  const at = clock.at - (BOMB_START - clock.sec) * 1000;
  return at > clock.at ? at - Math.ceil((at - clock.at) / 30000) * 30000 : at;
};

/**
 * "6:42" / "6.42" → 402. A phone's number keypad has no ":", so digits alone work too: the last two are
 * the seconds ("642" → 402, "42" → 42). Anything else → null (one digit: could be minutes or seconds).
 */
export function parseClock(text) {
  const m = String(text || '').trim().match(/^(?:(\d{1,2})[:.]|(\d{0,2}))(\d{2})$/);
  return m && Number(m[3]) < 60 ? Number(m[1] || m[2] || 0) * 60 + Number(m[3]) : null;
}

/**
 * What a timer box shows as it is typed in: the ":" goes in by itself before the last two digits
 * ("642" → "6:42", one more 0 → "64:20"). A ":" typed by hand, or left by a backspace ("6:4"), stays.
 */
export function typeClock(text) {
  const t = String(text || '').trim();
  if (/^\d{1,2}[:.]\d{0,2}$/.test(t)) return t;
  const d = t.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, -2)}:${d.slice(-2)}` : d;
}

// Things a browser only allows from a press: the needy reminder's notification prompt and its beep.
// Every ▶ that starts the clock calls this, so the reminder works whichever button started it.
let armHook = () => {};
export const setNeedyArm = (fn) => { armHook = fn; };

/** Starts a new bomb's clock from outside React: it showed `sec` at `at` (ms). No strikes yet. A clock
 *  that already says the same (a teammate's page started it) is left alone. */
export function startBombClock(sec, at = Date.now()) {
  const raw = peekSharedState(BOMB_CLOCK_KEY), now = Date.now();
  if (raw && Number.isFinite(raw.at) && Math.abs(bombSecondsLeft(raw, now) - bombSecondsLeft(withStrikes({ at, sec }, strikesOf(raw)), now)) <= 3) return;
  try { armHook(readSetting('needyBeep') === 'on'); } catch (e) { /* no notifications / audio */ }
  setSharedState(BOMB_CLOCK_KEY, { at, sec });
}

export function useBombClock() {
  const [raw, setClock] = useSharedState(BOMB_CLOCK_KEY, null);
  // the stored value is either a running clock { at, sec } or a typed time that waits for ▶ { set: sec }
  const running = Boolean(raw && Number.isFinite(raw.at) && Number.isFinite(raw.sec));
  const clock = running ? raw : null;
  const preset = !running && raw && Number.isFinite(raw.set) ? raw.set : null;
  const strikes = strikesOf(raw);
  const kept = strikes ? { strikes } : {};
  // delayMs: the countdown starts that long after the press (START LEVEL: 3 s). With no time given, ▶
  // starts from a typed time if there is one, else from 8:00
  const start = (sec, delayMs = 0) => {
    try { armHook(readSetting('needyBeep') === 'on'); } catch (e) { /* no notifications / audio */ }
    const from = sec != null ? sec : preset != null ? preset : BOMB_START;
    // from a typed time it's the same bomb going on; anything else is a new one, with no strikes yet
    const same = !delayMs && preset != null && from === preset;
    setClock({ at: Date.now() + delayMs, sec: from, ...(same ? kept : {}) });
  };
  const stop = () => setClock(strikes ? { strikes } : null);
  // a typed time: corrects a running clock; a stopped one only shows it and waits for ▶ (2026-12-13)
  const setTime = (sec) => {
    if (sec == null) return;
    setClock(running ? { at: Date.now(), sec, ...kept } : { set: sec, ...kept });
  };
  const strike = () => { if (running) setClock(addStrike(clock)); };
  const unstrike = () => { if (running) setClock(undoStrike(clock)); };
  const setStrikes = (n) => setClock((now) => withStrikes(now, n));
  return { clock, running, preset, strikes, start, stop, setTime, strike, unstrike, setStrikes };
}

/** The strikes the modules' rules go by now (0–2): shared by every card, and by the room. */
export function useStrikes() {
  const [raw] = useSharedState(BOMB_CLOCK_KEY, null);
  return ruleStrikes(strikesOf(raw));
}

/** Date.now(), refreshed every `ms` while `on`. */
export function useNow(on, ms = 200) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [on, ms]);
  return now;
}
