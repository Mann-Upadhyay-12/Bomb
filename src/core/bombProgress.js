// How far the bomb is: which modules are solved, what its needy modules want now, and how it ended. All of it comes
// from Discord (the userscript bomb-solver.js, discord/discordBridge.js): every new bomb.webp shows each module's light,
// and the bot says when a module is disarmed and how the bomb ended. Shared with the room, and forgotten by New game.
//
// Needy modules are never "solved": their light says something else (Breaker's is green while it is ON).
import { useMemo } from 'react';
import { useSharedState, setSharedState, peekSharedState } from './sharedSetting.js';
import { KNOWN_MODULE_NAMES } from './sectionsData.js';
import { NEEDY_MODULES } from './LevelContext.js';
import { BOMB_CLOCK_KEY, bombSecondsLeft, strikesOf } from './bombClock.js';

export const SOLVED_KEY = 'bomb_solved'; // ['wires:0', 'maze:1']: module id : its n-th card on the bomb
export const BREAKER_KEY = 'bomb_breaker'; // 'off' while the Breaker is OFF: answering any other module then detonates the bomb
export const EYE_KEY = 'bomb_eye';       // { name } while the Eye is open: only that module may be answered ('': its name wasn't read)
// Bluescreen while it is crashed: { error ('' not read), read (the reading is over), until (ms: the deadline), names,
// green and unread (the board's cards, the lit slots, and whether a light or a title wasn't read, as at the crash), counts (the bot's own, or null), done (power cycled) }
export const CRASH_KEY = 'bomb_crash';
export const END_KEY = 'bomb_end';       // { how: 'boom' | 'defused', left: seconds or null, why }

const NONE = [];

/** A bomb picture's cards ([{ name, led }] in board order) and what was solved before → the solved ones. */
export function solvedCards(titles, before = NONE) {
  const was = new Set(before), seen = {}, out = [];
  for (const { name, led } of titles) {
    const known = name && KNOWN_MODULE_NAMES[name];
    if (!known || !known.id) continue;
    const index = seen[name] = (seen[name] ?? -1) + 1;
    if (NEEDY_MODULES.has(name)) continue;
    const key = `${known.id}:${index}`;
    if (led === 'green' || (!led && was.has(key))) out.push(key); // no light read: as it was
  }
  return out;
}

/** The newest picture of the bomb. fresh: another bomb than the last one. */
export function setSolvedFrom(titles, { fresh = false } = {}) {
  const now = peekSharedState(SOLVED_KEY) || NONE, next = solvedCards(titles, fresh ? NONE : now);
  if (next.join() !== now.join()) setSharedState(SOLVED_KEY, next);
}
/** The bot said so, before the next picture of the bomb does. */
export function markSolved(key) {
  const now = peekSharedState(SOLVED_KEY) || NONE;
  if (!now.includes(key)) setSharedState(SOLVED_KEY, [...now, key]);
}
export const solvedNow = () => peekSharedState(SOLVED_KEY) || NONE;
export function useSolved() {
  const [list] = useSharedState(SOLVED_KEY, NONE);
  return useMemo(() => new Set(list || NONE), [list]);
}

/** The Breaker's light on a picture of the bomb: red is OFF. One that wasn't read leaves it as it was. */
export function setBreakerFrom(titles) {
  const leds = titles.filter((t) => t.name === 'Breaker').map((t) => t.led);
  if (leds.includes('red')) setBreaker('off');
  else if (leds.length && leds.every((l) => l === 'green')) setBreaker('on');
}
export function setBreaker(state) {
  const now = peekSharedState(BREAKER_KEY) || null, next = state === 'off' ? 'off' : null;
  if (now !== next) setSharedState(BREAKER_KEY, next);
}
export const breakerOff = () => peekSharedState(BREAKER_KEY) === 'off';
/** The Breaker's own picture (plain image data): 'on' (ON and the lamp are green), 'off' (OFF and the lamp are
 *  red), null when it isn't clearly one of them. */
export function breakerState({ data }) {
  let red = 0, green = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r > 150 && r > 2 * g && r > 2 * b) red++; else if (g > 120 && g > 1.6 * r && g > 1.3 * b) green++;
  }
  const least = data.length / 4 * 0.0004;
  return red > least && red > 4 * green ? 'off' : green > least && green > 4 * red ? 'on' : null;
}

const setIfNew = (key, value) => {
  const now = peekSharedState(key) || null;
  if (JSON.stringify(now) !== JSON.stringify(value)) setSharedState(key, value);
};
/** eye: { name }, or null when it is closed. */
export const setEye = (eye) => setIfNew(EYE_KEY, eye);
export const setCrash = (crash) => setIfNew(CRASH_KEY, crash);
export const crashNow = () => peekSharedState(CRASH_KEY) || null;
/** Another bomb, or this one is over: nothing to warn about. */
export function quietNeedy() { setBreaker('on'); setEye(null); setCrash(null); }

/** → { done, total } over a level's modules that can be solved (the needy ones and Batteries can't). */
export function solvedCount(level, solved) {
  const seen = {};
  let done = 0, total = 0;
  for (const name of (level && level.modules) || []) {
    const known = KNOWN_MODULE_NAMES[name];
    if (!known || NEEDY_MODULES.has(name) || name === 'Batteries') continue;
    const index = seen[name] = (seen[name] ?? -1) + 1;
    total++;
    if (solved.has(`${known.id}:${index}`)) done++;
  }
  return { done, total };
}

/** The bomb is over: the clock (and the needy reminder with it) stops. The answers stay, to look at what
 *  went wrong, until the next bomb. */
export function endBomb(how, { at = Date.now(), why = '' } = {}) {
  const clock = peekSharedState(BOMB_CLOCK_KEY), running = Boolean(clock && Number.isFinite(clock.at) && Number.isFinite(clock.sec));
  if (running && at < clock.at - 2000) return false; // about an earlier bomb
  quietNeedy(); // nothing left to answer
  if (!peekSharedState(END_KEY)) setSharedState(END_KEY, { how, left: running ? bombSecondsLeft(clock, at) : null, why });
  if (running) setSharedState(BOMB_CLOCK_KEY, strikesOf(clock) ? { strikes: strikesOf(clock) } : null);
  return true;
}
export function clearBombEnd() { if (peekSharedState(END_KEY)) setSharedState(END_KEY, null); }
export function useBombEnd() { return useSharedState(END_KEY, null); }
