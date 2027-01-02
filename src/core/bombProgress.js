// How far the bomb is: which modules are solved, and how it ended. Both come from Discord (the userscript
// bomb-solver.js, discord/discordBridge.js): every new bomb.webp shows each module's light, and the bot says
// when the bomb detonated. Shared with the room, and forgotten by New game.
//
// Needy modules are never "solved": their light says something else (Breaker's is green while it is ON).
import { useMemo } from 'react';
import { useSharedState, setSharedState, peekSharedState } from './sharedSetting.js';
import { KNOWN_MODULE_NAMES } from './sectionsData.js';
import { NEEDY_MODULES } from './LevelContext.js';
import { BOMB_CLOCK_KEY, bombSecondsLeft, strikesOf } from './bombClock.js';

export const SOLVED_KEY = 'bomb_solved'; // ['wires:0', 'maze:1']: module id : its n-th card on the bomb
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
export const solvedNow = () => peekSharedState(SOLVED_KEY) || NONE;
export function useSolved() {
  const [list] = useSharedState(SOLVED_KEY, NONE);
  return useMemo(() => new Set(list || NONE), [list]);
}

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
  if (!peekSharedState(END_KEY)) setSharedState(END_KEY, { how, left: running ? bombSecondsLeft(clock, at) : null, why });
  if (running) setSharedState(BOMB_CLOCK_KEY, strikesOf(clock) ? { strikes: strikesOf(clock) } : null);
  return true;
}
export function clearBombEnd() { if (peekSharedState(END_KEY)) setSharedState(END_KEY, null); }
export function useBombEnd() { return useSharedState(END_KEY, null); }
