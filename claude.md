# Heist Solver (Bomb Vision)

A browser tool of puzzle solvers for a co-op bomb-defusal game. A helper reads the bomb's **manual**; the defuser sends **screenshots / text** of a module; this tool reads the input and outputs the exact thing to tell the defuser. Answers are time-critical and a wrong one detonates the bomb, so **correctness beats everything else**.

Every module follows the same pipeline: **input (image / GIF / typed text / manual text) -> parse -> solve -> answer shown in the "stamp" box and copied to the clipboard.**

Per-module rules, expected outputs and known suspects: **`docs/puzzles.md`**. Read the section for a module before touching it.

## Where this came from

`docs/puzzles.md` was written from the original single-file version (`bombs.html`, ~10.7k lines, one IIFE). The repo is the later *modularised* version of that file. So:

- If the repo and `docs/puzzles.md` disagree, **do not silently pick one.** Note the difference, say which looks right, and ask before changing behaviour.
- If `bombs.html` is added to the repo (e.g. `docs/reference/bombs.monolith.html`), it is the baseline for "did modularising break something?" regression checks.

## Current phase (do this before any new features)

1. **Verify every module's inputs and outputs are right.**
2. Minor UI improvements.
3. Bug fixes.

New features come later and will be requested explicitly. Do not start any.

## How to verify (the main job right now)

For each module, check all three stages separately:

1. **Input reading**: is the image/GIF/text turned into the right internal state? (grid cells, wire colours, letters, flash colours...)
2. **Solving**: is the logic right for the rules in `docs/puzzles.md`?
3. **Output**: is the string shown *and* copied exactly what the defuser needs (format, ordering, separators, `# ` prefix)?

Method:

- Move or reuse the pure functions (solvers, parsers, evaluators, classifiers) so they can be run under Node with **no browser**. Use `node --test` and no new dependencies.
- Put golden cases in `tests/`: `tests/fixtures/<module>/<name>.(png|gif|txt)` plus `<name>.expected.json`. **Never invent an expected answer for a real screenshot.** If you don't know the right answer, list the fixture as needing one and ask me. The only hand-checkable cases are ones derivable from the rules (see the puzzles doc).
- Test edge cases, not just the happy path: empty input, partial input, wrong-size input, ties, no-solution, multiple solutions, a second upload after the first.
- For UI behaviour (copy, tabs, paste/drop/upload), use a headless browser if one is available. Otherwise say plainly that it was not exercised.
- Report each module as: **verified / bug found (fixed or not) / could not verify (why)**. Don't claim "verified" for anything you only read.

## Ground rules

- **Never edit game data to make a test pass**: manual rule tables, word lists, symbol tables, colour presets and the Complex Wires letter grids come from the game manual. If one looks wrong, flag it, don't "fix" it. (Exception: genuine typos, e.g. the 6-letter entry in the Password list, which should be reported and then fixed once confirmed.)
- **Fix bugs minimally.** No refactors, renames or restructuring unless a fix is impossible without it. One logical change per commit.
- **Don't change a solver's answer format** (ordering, separators, casing): the helper types/pastes it and teammates read it.
- If a bug fix changes what a module outputs, say so explicitly in the commit and in your summary.
- Don't add heavy dependencies. The tool is meant to be opened as a plain page, and some modules load CDNs (Tesseract.js, chess.js, Stockfish). Keep it working when a CDN is slow.
- Be direct about bugs and risks: say what is wrong, how sure you are, and what you checked. No padding.

## Conventions every module must keep

- **Auto-copy**: when a module produces an answer and "copy on decode" is on, it calls `copyToClipboard(answer)`. Clicking the stamp copies again.
- **`# ` prefix**: `copyToClipboard` prepends `# ` unless the "prefix #" setting is off (stored in `localStorage` as `bombvision_prefix_hash`); it is idempotent. Some modules (Knob, Cube) build their own prefixed `lastCopyString`.
- **Never copy a non-answer**: placeholders like `— — —`, "NO PATH FOUND", partial results and errors must not reach the clipboard. `lastCopyString` is cleared to `''` in those cases.
- **Input channels**: every image input must work by **upload button, drag-and-drop and paste**. Android/phone has no usable paste or drag, so the **upload button is mandatory** wherever an image is needed.
- **Text input**: strip stray `*` and backtick characters (they come from pasted markdown) from everything typed or pasted, universally.
- **Saved state**: manuals and word lists persist in `localStorage` under `bombvision_*` keys (plus `wireSeqManual_v3`). Changing a default list or manual needs a new key or a migration, otherwise old saved values override the new defaults.
- **Look**: paper/brass theme with dark and parchment variants, using the existing CSS variables (`--paper`, `--brass`, `--ink`, ...). New UI uses them; no hard-coded colours.
- **Tab switching** goes through `setAppMode(m)`, which hides every module's config panel and shows the active one. A new or changed module must be wired in there, or its panel leaks onto other tabs.

## Modules

Mines (8x10), Queens (8x8), Morse (GIF), Search (5x5 OCR), Maze (8x8), Password, Switches, Diagram (Venn), Piano, Who's on First, Knob, Cube, Logic, Chess, Simon Says, Wire Sequences, Complex Wires, Symbols. Details in `docs/puzzles.md`.
