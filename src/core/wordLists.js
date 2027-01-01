// Is a pasted word list Hangman's or Password's? Both can be a bare block of five-letter words. Until
// 2027-01-01 a list with half of Password's words in it was refused by Hangman, whatever tab it was pasted
// on: Hangman's manual changes every game and is made of common words too, so a real one (18 of its 25
// words are also passwords) never loaded, for the player who pasted it or for the room.
import { MASTER_PASSWORDS } from '../modules/password/passwordSolver.js';
import { parseHangmanWords } from '../modules/hangman/hangmanSolver.js';

const PASSWORD_WORDS = new Set(MASTER_PASSWORDS);

// the modules of the open level (ids; null = all modules): App keeps it up to date
let levelIds = null;
export function setLevelIds(ids) { levelIds = Array.isArray(ids) ? new Set(ids) : null; }
export const inLevel = (id) => !levelIds || levelIds.has(id);

/**
 * tab: the module that is open ('hangman', 'password' or another); level: a Set of the level's module ids
 * (null: all modules). → 'hangman' | 'password' | null (not a word list, or nothing to tell by).
 */
export function wordListOwner(text, { tab = '', level = levelIds } = {}) {
  const t = String(text || '');
  const words = parseHangmanWords(t);
  if (/hangman/i.test(t)) return words.length >= 5 ? 'hangman' : null;
  const fives = (t.toUpperCase().match(/\b[A-Z]{5}\b/g) || []).length;
  if (/password/i.test(t) && fives >= 8) return 'password';
  // Hangman's: 10+ capital words of one length (5+ letters). Anything else with enough five-letter words
  // is only taken for passwords on Password's own tab.
  const bare = words.length >= 10 && words[0].length >= 5 && words.every((w) => w.length === words[0].length);
  // (Password's built-in list has a six-letter word in it)
  const mostly = words.length >= 8 && words.filter((w) => PASSWORD_WORDS.has(w)).length / words.length >= 0.9;
  if (!bare) return fives >= 8 && (tab === 'password' || mostly) ? 'password' : null;
  if (words[0].length !== 5) return 'hangman';
  // five letters: the level knows when only one of the two is on the bomb
  if (level && level.has('hangman') !== level.has('password')) return level.has('hangman') ? 'hangman' : 'password';
  // Password's list is the same every game, so nearly all of its words are known
  const known = words.filter((w) => PASSWORD_WORDS.has(w)).length / words.length;
  if (known >= 0.9) return 'password';
  // both on the bomb, or no level: a new list is Hangman's, unless it was pasted on Password in ALL MODULES
  return tab === 'password' && !level ? 'password' : 'hangman';
}
