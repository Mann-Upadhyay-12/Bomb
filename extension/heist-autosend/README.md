# Heist auto-send (Firefox)

When Discord (open in Firefox) shows a **new** Heist image — `locksmith-captcha`, `locksmith-morse`,
`locksmith-binary`, `locksmith-a1z26`, `vanguard-braille`, `vanguard-sort`, `gunner-shoot` (.png or .webp), the three buildings
to choose from (`heist-maps-0` …), and `heist-map` — this sends it to the open Heist app and copies the answer.
It reads the text of the puzzle's message in Discord, but never changes Discord's page and never sends anything to Discord.

- **Glass / Guard (digits → words), Color Text, Caesar and Sort:** the instruction ("spell only the even digits, left to right",
  "shift every letter 5 to the right", "sort the numbers descending") is read from the **text of the Discord message** the picture is in.
  Only if that message can't be found (Discord changed its page), a **screenshot of the Discord tab** is used: the extension finds the
  picture it just downloaded among the white ones on screen and OCRs the 2–3 lines above it, looking up to 4 times in ~2 s.
  If it can't read the instruction it does NOT copy, it notifies you instead. Puzzles for other players are copied too (the notification says who it was for).
- **Vent maps** ("Vent Map: …" in the title) go to the vent layer and turn the app's vent view on; the next "Heist Map: …" turns it off.
- **Maps** of every heist go to the slot of the floor in the message ("Floor 1/3"), or to the slot open in the app if there is none. They give no
  notifications (a new one comes every 2–3 seconds); what happened to each is in the log.
- **Morse, Binary, A1Z26, Braille, Captcha** (and Sort): the file name tells the app which puzzle it is, so it doesn't have to
  guess; if that fails it falls back to auto-detect. The app goes back to "All" afterwards.

## Install
1. Open the Heist app in Firefox: [https://bomb-tan-one.vercel.app/#play=heist](https://bomb-tan-one.vercel.app/#play=heist) (or the built `dist/*.html` → Heist).
2. `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → pick `manifest.json`.
   (Temporary = until Firefox restarts. To keep it: sign it for free as "unlisted" on addons.mozilla.org
   with `npx web-ext sign`, or use Firefox Developer Edition with `xpinstall.signatures.required = false`.)
3. Keep Discord open in a tab, with the Heist channel showing. (Only the screenshot backup needs that tab in front.)

### Brave / Dia / Chromium
This folder is the Firefox (Manifest V2) version — Brave can't load it. Build the Chromium (MV3) version:
`node scripts/build-extensions.mjs`, then `brave://extensions` → Developer mode → **Load unpacked** →
pick `extension/dist/heist-autosend-chromium/`. Its console: the "service worker" link on that card
(OCR runs in `offscreen.html`, also listed there).

**On / off:** the toolbar button's popup has an ON/OFF switch (the icon shows "OFF" while it's off). Off means
nothing is watched, read or screenshotted. It stays as you left it across Firefox restarts.

Settings (file names, puzzle modes, max age, notifications) are at the top of `background.js`. The extension's
console (about:debugging → **Inspect**) logs every ignored attachment, the app's reading and the
instruction, so problems are easy to see.

**Log:** the popup counts the puzzles handled and the pictures skipped (and why); **Save log** puts a .json file in
Downloads. Nothing is saved by itself, and refreshing Discord adds no runs: pictures older than 2 minutes are skipped.

`ocr/` is Tesseract.js 5.1.1 (Apache-2.0) with the English `best_int` model, bundled so nothing is downloaded.
