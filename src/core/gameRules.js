// What the game's modules ask for right now, in one place. The "Paperfix" patch (2026-12-31) made
// several modules simpler; the code for the old rules is all still here, only switched off, so if the
// game brings something back, change it here.
//
// Not listed because nothing in the app depends on them: Pipes is 4×4 (the reader takes any grid),
// Limbo has 14 shuffles (every swap in the GIF is followed), Bluescreen crashes 50% of the time.

/** Maze: squares per side (was 8). Pictures are measured, so an 8×8 maze is still read as one. */
export const MAZE_SIZE = 6;

/** Mines: how many the board hides (was 16). */
export const MINES_TOTAL = 10;

/** Word Search: can words run diagonally? */
export const SEARCH_DIAGONALS = false;

/** Morse: red light = dots and dashes swapped, blue light = word played backwards. */
export const MORSE_LIGHT_COLOURS = false;

/** Piano: does each stage have a key signature? */
export const PIANO_KEY_SIGNATURES = false;

/** Chess: does the module also ask for a side's blunder (worst move)? Off: only for the checkmate. */
export const CHESS_BLUNDERS = false;

/** Modules regular bombs don't have any more: not in the picker, only in a level that lists them. */
export const LEVEL_ONLY_MODULES = new Set(['laundry']);

/** Seconds each mistake takes off the bomb's timer, in order; the one after the last ends the bomb. */
export const STRIKE_SECONDS = [60, 120];

/** Do strikes change the modules' rules (strikeRules.js)? Off: every module answers as with 0 strikes. */
export const STRIKE_RULES = true;
