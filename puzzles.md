# Puzzle reference

Derived from the original single-file `bombs.html`. Where it says **Verify**, I noticed something while reading that looks suspicious but did **not** confirm it. Treat these as leads, not facts. Where it says **Known fact**, it was run or checked directly.

Coordinates throughout: **column = letter, row = number** (`A1` is top-left). Exceptions are noted.

---

## 1. Mines (8 rows x 10 columns)

- **Input**: screenshot of a Minesweeper board. Cells read as a number (0-6 detected), `#` covered, or `F` flag. Cell names `A1`..`J8`.
- **Image reading** uses colour voting per digit (blue=1, green=2, red=3, purple=4, amber=5, teal=6) plus an aspect-ratio rule to tell 1 from 4. The grid bounds are hard-calibrated for a 440x440 screenshot and fall back to percentage margins for other sizes.
- **Solve**: constraint propagation, then subset deduction between constraints, then brute-force enumeration of the frontier (only if the frontier is <= 24 cells). A cell is "safe" only if it is safe in *every* consistent assignment.
- **Rounds**: each new upload is a new round. Last round's safe cells move to "previously known safe". Only **new** safe cells are shown and copied. Reset Round clears the history; Clear Board clears everything.
- **Output**: new safe cells, space-separated, sorted by column letter then row number, e.g. `A1 A2 C5`. If there is nothing new, nothing is copied.
- **Verify**:
  - Brute force is 2^24 x constraints in the worst case, so it may freeze the page. Time it on a large frontier.
  - Misread digits are the main risk. A wrong digit gives a confident wrong "safe" answer. Check the 1/4 arbitration and low-contrast cells on real screenshots.
  - A flagged cell counts as a mine in the neighbour counts. Check that a wrongly placed flag can't produce a "safe" answer without any warning.
  - A second upload must keep rounds consistent (prev/new sets).

## 2. Queens (8x8)

- **Input**: screenshot of an 8x8 board with 8 coloured regions (palette in `QUEENS_PALETTE`).
- **Rules**: one queen per row, per column and per colour region. No two queens touch, diagonals included.
- **Solve**: backtracking, first solution found.
- **Output**: 8 coordinates sorted by column, e.g. `A3 B6 ...`. Copied only when exactly 8 queens are placed.
- **Verify**: the solver stops at the first solution and never checks uniqueness. If a misread region produces a board with several solutions, the answer is arbitrary. Count the solutions and warn if it is not 1. Region detection (colour diff threshold) on screenshots with slightly different shades needs checking.

## 3. Morse (GIF)

- **Input**: a GIF of a blinking light.
- **Pipeline**: parse GIF frames -> per-frame brightness -> threshold at the midpoint of min/max -> run-length encode on/off -> decode. Errors if the brightness range is < 20.
- **Timing**: `unit` = the shortest ON duration. Dash if ON > 2 units. Letter gap if OFF > 2 units. Word gap if OFF > 5 units.
- **Output**: decoded text. Unknown codes show as `[code]`. Copies the message.
- **Verify**: `unit` is measured from the shortest ON pulse. A message in which **every** pulse is a dash (e.g. a single `T`, or `TM`) makes the unit equal to a dash, so dashes are read as dots. Build a test GIF for this. Same question for delays that differ slightly between frames, and for GIFs with an off period at the start or end.

## 4. Search (5x5 word search, OCR)

- **Input**: screenshot of a 5x5 letter grid, read per cell with Tesseract (8x upscale, Otsu threshold, dilation, multi-pass voting over PSM modes, adaptive retry). Cells can also be typed in by hand. The word list is a text box (default `MASTER_SEARCH_WORDS`, saved in `bombvision_search_words`).
- **Rules**: find listed words in the grid, 8 directions, lengths 3-5.
- **Output**: unique found words, space-separated, in grid-scan order. Words that run backwards on the board are marked with the board-order string in brackets in the UI. The copied text is the *list* word, not the reversed string.
- **Verify**: words of length 2 pass the list filter (>= 2) but the search only tries lengths 3-5. The word list is what decides the answer, so confirm both filters agree. Low-confidence cells are highlighted, so check that a `?` cell still blocks a wrong match. OCR misreads (known: H/U, and other letters) are the main risk. Test on real screenshots with known grids.

## 5. Maze (8x8)

- **Input**: two images. **Walls** (the maze with wall lines) and **Dots** (start and goal markers). Either can arrive first; the answer appears only when both are loaded.
- **Solve**: BFS shortest path from start to goal.
- **Output**: string of moves `U D L R` with no separators, e.g. `RRDDL`. Not copied while an image is missing or when no path exists.
- **Verify**: each cell stores its own `u/d/l/r` wall flags, and a move is blocked only if the **current** cell's flag for that direction is set. It never checks the neighbouring cell's opposite flag. If image reading marks a wall on only one side, BFS walks through it. Enforce symmetry, or test with a wall drawn on one side only. Also check the start/goal dot detection, and that Row/Col in the hint (1-based) matches the internal 0-based values.
- Sample: start `R5C8` (internal `{r:4,c:7}`), goal `R8C4` (`{r:7,c:3}`).

## 6. Password

- **Input**: the scrolling letter rows read by the defuser, typed one 5-letter row per line. Dictionary of 5-letter words in a text box (`MASTER_PASSWORDS`, saved in `bombvision_password_words`).
- **Rule**: the password is the dictionary word whose letter at each position appears in that column of some row.
- **Output**: if exactly one word matches, it is shown and copied. Several matches are shown but not copied. None -> "NO MATCHING PASSWORD".
- **Known fact**: the sample rows `LHLOD LBANE THAIR WIAIE CEUUW LOASW` resolve to `CHAIR` (use it as a test).
- **Known fact**: the default list has 45 entries, and `CANCEL` is 6 letters. The solver filters to length 5, so it is silently ignored. Find out whether it is a typo for another word. Also, lines of other lengths in the rows box are dropped without a message.
- **Verify**: the solver needs *every* position of a word to match, so rows read with one wrong letter give "NO MATCH", not a wrong match. That is the safe direction, so keep it.

## 7. Switches

- **Input**: 5 switches (initial state, goal state) as `U`/`D` strings, plus a "forbidden states" list (one 5-char `U/D` string per line). Strings are normalised to exactly 5 characters, padded with `U`.
- **Solve**: BFS over the 32 states, flipping one switch per move, never entering a forbidden state.
- **Output**: `SW2→SW4→SW1` style move list (switch numbers 1-5), also shown step by step. If initial is forbidden or the goal is unreachable, no answer.
- **Verify**: padding with `U` hides a short or misread input. Confirm the UI makes a bad length obvious. Check that "already at the goal" (0 moves) is handled and not shown as an error.

## 8. Diagram (Venn)

- **Input**: screenshot or manual selection of shaded regions on a 2- or 3-circle Venn diagram. Circle letters (A/B/C) can be re-assigned per layout (`c3`, `c2h`, `c2v`).
- **Solve**: `VennCore.expression` turns the set of selected regions into a minimal boolean expression (terms use `n` for intersection and `'` for complement). There's a toggle for "unshaded" instead of "shaded".
- **Output**: the expression, copied.
- **Verify**: compare against an independent truth-table check: for every region subset, evaluate the produced expression and confirm it covers exactly the selected regions and nothing else, for all 2^8 and 2^4 cases. This is exhaustive and cheap, so do it. Also test letter/slot mapping when the letters are shuffled.

## 9. Piano

- **Input**: screenshot of two notes on a staff (clef auto-detected, or set manually), editable with up/down and accidentals.
- **Rule**: interval between the two notes in semitones -> interval name -> **code** from a table the user can edit (`PN_DEFAULT_CODES`, saved in `bombvision_piano_codes`).
- **Output**: the code for that interval (e.g. `5.68`), copied. Unison, > 12 semitones or an interval missing from the table gives no code.
- **Verify**: pitch maths (`pnNote`): treble offset 30, bass offset 18, then letter = step mod 7. Check a few known notes in both clefs, accidentals, and ledger-line notes. Check the clef auto-detect. A wrong clef shifts every note, which is a silent wrong answer.

## 10. Who's on First

- **Input**: the display word + the 6 button labels, picked from dropdowns (or read by OCR from a screenshot). Manual rules are pasted as text (Step 1: which button position to read for each display word; Step 2: a priority list per button label). Defaults in `DEFAULT_RULES`, saved in `bombvision_wof_rules_v2`.
- **Rule**: display word -> position -> read that button's label -> look up its list -> press the first word in the list that appears on **any** button.
- **Output**: the word to press (and its position highlighted). Errors: display not in rules, empty buttons, no list for the label, no list word on a button.
- **Verify**: the display word `(BLANK)` and labels with punctuation (`WHAT?`, `YOU'RE`, `DON'T`). Smart-quote handling in the parser. The OCR matcher uses edit distance, which can pick a wrong near-word: check it fails loudly. Compare the parsed default rules against the full manual text for typos.

## 11. Knob

- **Input**: two rows of 6 lights (`X` lit, `O` unlit), read from the screenshot (OCR for the X/O text, with a brightness fallback at 2x6 sample points) or toggled by hand. Also the number of modules disarmed. Manual rules are pasted text: a direction heading (UP / DOWN / LEFT / RIGHT) followed by 6-character patterns.
- **Rule**: each row pattern maps to a direction. Only one row matches -> that direction. Both match: **odd** modules disarmed -> row with the **most** lit lights; **even** -> **fewest**. Equal -> top row.
- **Output**: the copied/stamped text is **both parities at once**: `# ODD : UP EVEN : DOWN` (the `# ` only when the prefix setting is on). It is computed for 1 and 0 modules disarmed, so it does not depend on the entered count. The dial and the "Rule Applied" hint do use the entered count. If neither row matches the manual, nothing is copied.
- **Verify**: the tie rule (equal lit counts -> top row) is a design choice, so check it against the manual. The two parity answers are computed separately from the displayed one, so make sure the dial/hint and the copied text can never disagree for the entered count. Do `0/1` digits in rules get converted to `O/X` in the right direction (the parser maps `1->X`, `0->O`)? Also, the OCR path (looks for an `XO` pattern) and the brightness fallback should be tested on real screenshots.

## 12. Cube

- **Input**: the 3 visible faces of a cube (Up, Right, Front: 27 stickers), set as 3x3 colour grids from a screenshot or by hand.
- **Solved colours**: U=White, R=Red, F=Green (the hidden faces are D=Yellow, L=Orange, B=Blue).
- **Solve**: iterative-deepening search over the 12 quarter-turn moves (`U U' R R' F F' D D' L L' B B'`) up to depth 10, matching only the 27 visible stickers.
- **Output**: shortest move sequence, e.g. `R U' F`, copied with the `# ` prefix when on. Other sequences of the same length are shown as alternatives. "Already solved" and "no match" copy nothing.
- **Verify**: the search only matches the visible stickers, so several different sequences can fit them and the first is only one of many. That is fine only if the game accepts any, so ask. Apply the produced moves to a full cube model and confirm the 3 visible faces become solved. Do this for a batch of random scrambles up to depth 10.

## 13. Logic (propositional)

- **Input**: manual text sets variables `P,Q,R,S,T` = true/false (`P: T`, `Q = FALSE`...). Then one expression per stage (screenshot-read or typed or via on-screen keypad). Stages 1-4 are named `α β γ δ` and can be used in later stages. The 5th stage has no name.
- **Syntax**: `¬` not, `^` and, `V` or, `→` implies. Precedence: not > and > or > implies. Implies is **right**-associative. Aliases: `! ~`, `& ∧`, `| ∨ v`, `=> ->`.
- **Output**: `α = TRUE, β = FALSE, ..., TRUE`, comma-separated, copied.
- **Verify**: variable names are matched case-sensitively, so a lowercase `p` is rejected. Decide whether it should be accepted. A stage that depends on an unsolved earlier stage shows "not solved yet" (correct, but make sure nothing is copied for it). The glyph classifier reading the screenshot is the weak point (`¬` vs `-`, `^` vs `V`, parentheses). Test with real module screenshots.

## 14. Chess

- **Input**: screenshot(s) of the module's boards, merged into one position (`boards.merged`), with side-to-move. Pieces recognised by template correlation. A FEN box lets you correct/enter the position directly.
- **Solve**: requires exactly one white and one black king and a valid FEN (chess.js `validate_fen`), then Stockfish (default 4 s) finds the best move.
- **Output**: best move in SAN (e.g. `Nf3`), copied. UCI and FEN have their own copy buttons.
- **Verify**: every misread piece changes the position, and the engine will still give a confident answer, so show the parsed board for a human check. Check piece colour detection, castling/en-passant fields in the FEN, who is to move, and Stockfish load failure when offline.

## 15. Simon Says

- **Input**: screenshots or a GIF per stage (drag-drop, multiple). The last colour that glowed is extracted (GIFs frame by frame; falls back to the first frame if `ImageDecoder` is unsupported). Colours are `R B Y G`. Can be corrected by hand.
- **Rules** (default; editable text, parsed with `siParseRules`, needs all 8 mappings):
  - Even number of non-needy modules disarmed: R->R, B->G, Y->Y, G->B
  - Odd: R->G, B->R, Y->B, G->Y
- **Output**: two stacks, one per parity, built up over the stages, e.g. `E: R G Y` and `O: G R B`. The helper picks the right one once the parity is known.
- **Verify**: the stack must grow by exactly one entry per counted upload and ignore "no glow" uploads. Removing one upload must remove it from both stacks. The user also wanted 3 Simon panels at once (separate bombs, shared rules). Check whether that exists in the repo.

## 16. Wire Sequences

- **Input**: 5 stages x 3 wires. Each wire = colour (red/blue/black) + the letter it connects to (A/B/C), set by clicking or via a typed quick-entry, or read from a screenshot (auto-advances to the next stage).
- **Rules** (default manual, parsed by `wsParseManual`, 27 rules, validated):
  - Occurrence counters are per colour and run across **all** stages in order. A wire is cut if the Nth occurrence's rule lists its destination letter.
  - Red: 1st A/C, 2nd C, 3rd C, 4th A/C, 5th B, 6th B, 7th A/B/C, 8th B/C, 9th A/C
  - Blue: 1st A, 2nd B/C, 3rd A/B, 4th B, 5th A/B, 6th A, 7th A, 8th A/B, 9th B
  - Black: 1st C, 2nd B/C, 3rd C, 4th B, 5th A, 6th B, 7th C, 8th A/B, 9th B/C
- **Output**: wire numbers to cut in the current stage, e.g. `1 · 3`, or "NONE".
- **Verify**: recompute the answer for every stage from scratch with a short independent script and compare, for random stage sequences. Check editing an earlier stage re-counts later ones. A 10th occurrence of a colour has no rule: it shows "No rule", so confirm that is not shown as cut or keep. Stale saved manual: key is `wireSeqManual_v3`.

## 17. Complex Wires

- **Input**: 6 wires, each with colour (red / blue / striped red+blue / white), star, LED, and active (cut-able). Plus edgework: serial last digit even?, needy module present?, >= 5 modules? The wire panel can be read from a screenshot.
- **Rule**: each wire's feature set maps to one of 16 regions of the Venn-like diagram, and each region has a **letter** `C D S P B`:
  - `C` always cut, `D` never cut, `S` cut if last serial digit is even, `P` cut if a needy module is present, `B` cut if there are 5 or more modules.
- **The diagram letters change every bomb** (same 16 regions, shuffled letters), so the diagram must be read or chosen each time. Four presets exist (`CW_PRESETS`). The manual text itself is the same every bomb.
- **Output**: wire numbers to cut, e.g. `Cut: 1 3 4 5 6`, with a per-wire reason.
- **Known test (partly)**: wires `blue+star+LED, red, blue+star, red+star+LED, red+blue, white` should give cut `1 3 4 5 6`. Running the presets: preset 1 gives that with (even=no, needy=yes, >=5=yes), preset 3 with (yes, no, yes), preset 4 with (yes, yes, yes). **The screenshot's actual preset and edgework were not recorded. Ask for them** before using it as a fixed test.
- **Verify**: an earlier version's table gave a wrong cut on a real bomb. Check all 16 regions in every preset against the diagram image, and the region -> key mapping (`striped` = Red+Blue).

## 18. Symbols

- **Input**: up to 3 reference **grid** screenshots (5x5 symbol grids from the helper) and 1 **module** screenshot (4 buttons, 2x2). Separate drop/upload areas for grids and module; on desktop a pasted image is auto-classified as grid or module.
- **Rule**: count how many times each of the module's 4 symbols appears across all the grids. Press buttons in order of **highest count first**; ties are broken by button number (lower first).
- **Output**: press order as button numbers, e.g. `3 ➔ 1 ➔ 4 ➔ 2`. Shown only when all 4 buttons are set.
- **Verify**: symbol classification is template matching (16x16 normalised correlation) with solid vs hollow star split by pixel density; wrong picks silently change counts. The UI has +/- count fixes and button dropdowns for manual correction; check they update the order. Test the full set of symbols against real screenshots, including similar pairs.
