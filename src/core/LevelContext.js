// The level on screen ({ modules, detected? } or null in "all modules"), for a module that needs the
// whole bomb (Bluescreen counts the disarmed modules in board order; Wires and The Button have rules on
// the number of modules). `detected` is every card the board reader saw, the unsolvable ones too;
// `modules` is what the level shows.
import { createContext, useContext } from 'react';

export const LevelContext = createContext(null);
export const useLevel = () => useContext(LevelContext);

// Not cards on the bomb: Batteries is the bomb's batteries (a red board), added to the level by the app
const NOT_A_CARD = new Set(['Batteries', 'Timer']);

/** The bomb's cards in reading order (left → right, top → bottom), as far as the level knows them. */
export const boardOrder = (level) => (level
  ? ((Array.isArray(level.detected) && level.detected.length ? level.detected : level.modules) || []).filter(n => !NOT_A_CARD.has(n))
  : []);

/** Needy modules (the field guide's needy chapter): they count toward the total, not toward non-needy. */
export const NEEDY_MODULES = new Set(['Bluescreen', 'Breaker', 'Knobs', 'Laundry', 'Pressure', 'The Eye']);

/**
 * How many modules the level's bomb has: { total, needy, nonNeedy }, or null with no level open.
 * Every card counts, the ones without a solver here and the unrecognised ones too.
 */
export function levelModuleCounts(level) {
  if (!level) return null;
  const cards = boardOrder(level);
  if (!cards.length) return null;
  const needy = cards.filter(n => NEEDY_MODULES.has(n)).length;
  return { total: cards.length, needy, nonNeedy: cards.length - needy };
}
