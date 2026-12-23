# Captcha model: training code (CTC + Transformer)

The Heist captcha reader in the app is the CTC Transformer from this folder. The old slot model is gone
from the app. Updated 2026-12-23.

## What the app runs

- Model: CNN stem -> 4 Transformer encoder blocks (d 192, 4 heads, ff 768) -> CTC head. 27 answer
  characters + blank (class 27). Decoding = best path with exactly N characters (N from the image width).
- Weights: `ctc_final.weights.h5` (trained 2026-12-23 on 1534 real captchas + `gen3.py` fakes), exported with **int8
  per-channel** weights (spec 2.87 MB; fp16 was 5.66 MB, same accuracy within noise).
- Adaptive TTA: read once; if that read's confidence is < 0.8, do 4 more reads shifted by (0,±2) and
  (±4,0) half-res px, line them up and average. About 1.4 reads per captcha. Score = `prod`.
- Trust threshold 0.95: at or above it, the answer is treated as sure (auto-copy).
- Held-out accuracy (5-fold CV, 1534 images, 2026-12-23): **95.3 %** (1462). The same training with the old
  `gen2.py` fakes gave 92.5 %; weight averaging (EMA .995 / .999) changed nothing. `shipped_cvstats.json` has the
  answers; the next run is compared with them.

In the app:

| file | what it is |
|---|---|
| `src/heist/captcha/captchaSpec.js` | the model (weights + thresh + `tta`). Written by `train_captcha.py`, never by hand |
| `src/heist/captcha/captchaVision.js` | the engine: `createCaptchaVision(SPEC)`, JS forward pass + fixed-length decode + TTA |
| `src/heist/captcha/captchaKernel.c` | WebAssembly SIMD kernels (`npm run build:captcha-wasm` -> `captchaKernelWasm.js`); JS is the fallback |
| `src/heist/heistCore.js` | uses it in the Captcha / All modes |
| `tests/captchaVision.test.js`, `tests/captchaKernel.test.js` | engine checks (same answers as Python, wasm = JS, weight formats decode right) |

`spec_ctc.json` in the project root = the same spec as JSON. Backups: `*.bak_<time>` next to both files.

## Retrain and ship (the normal way)

From the project root, with the venv that has TensorFlow (GPU strongly recommended):

    .venv/bin/python train_captcha.py --smoke       # tiny run, checks everything works, does NOT touch the app
    .venv/bin/python train_captcha.py               # the real run: 4800 steps per model
    .venv/bin/python train_captcha.py --fakes 90000 --pretrain-steps 12000    # the long night run
    npm test && npm run build

`train_captcha.py` does, in order: data check -> tops up the pool of fakes (`chunks/gen3/`) -> optional extra practice
on fakes only -> hard characters -> 5-fold CV with 1 read and 5 reads -> picks the score, threshold and TTA stop
-> compares with the shipped model on the same captchas -> final model on all images. Only if it is better, it
writes `captchaSpec.js` + `spec_ctc.json` (backs up the old ones). Every fine-tune starts from
`ctc_synth3.weights.h5` (this folder, not in git). Report: `files(1)/runs/<time>/report.md`.

Stopped halfway? Run it again with the same options plus `--resume "files(1)/runs/<time>"`: finished folds are reused.

Useful flags: `--no-patch` (train + report only), `--force` (ship even if not better), `--min-thresh 0.95`,
`--curve 0.5,0.75` (does more data help?), `--weights fp16|int8_channel|int8_tensor|int4_g32`, `--target-precision 0.98`.

Note: the threshold is never set below `--min-thresh` (0.95): calibration alone tends to let more wrong answers through.

## Adding real captchas

    .venv/bin/python label_captcha.py               # then open http://127.0.0.1:8765

Drop or paste captcha images (also straight from Discord). The model pre-fills the label when it is sure.
Saved as `captcja/<label>.png`.

## Data

- `captcja/` in the project root (not in git). Names: `answer.png` or `answer-EASY|MID|HARD.png`.
  Size must be the game's native 360 / 434 / 542 x 210 (= 4 / 6 / 8 characters).
- CHARSET (`common.py` / `gen.py`, 27 chars): `234579  ADEGHMNQRT  abdefhimnrt`. Any other character can only
  appear as a decoy in the background.
- `load_real()` (in `train2.py`) skips and prints any file whose name has another character or whose size
  doesn't match its length. Today it skips only `boring.jpg`. The Y/C names from the first batch are fixed;
  `LABEL_FIXES` in `train_captcha.py` renames two known mislabelled files if they come back.
- `$CAPTCHA_DIR` overrides the folder for the old scripts; `train_captcha.py` uses `--captcha-dir`.

## Compression study

    .venv/bin/python files(1)/compress_study.py all     # stages: teachers quant sens students final report

Results in `study/report.md` (2026-11-22). What came out of it:
- int8 per-channel: no significant loss -> shipped. int4 loses ~7 points (`stem0` is the fragile layer).
- Adaptive TTA stop 0.9: same accuracy as always reading 5 times, ~2.2 reads -> shipped.
- Smaller students (d128 x2, d192 x2) lose 4-7 points, even distilled -> not shipped.

Test another spec in the app engine before shipping it:

    CAPTCHA_SPEC=files\(1\)/study/spec_final.json node --test tests/captchaVision.test.js

## Files in this folder

Used by the current pipeline:

| file | role |
|---|---|
| `model_ctc.py` | the model (`build`, `ctc_loss`, `fixed_len`), `CFG` |
| `ctc_cfg.json` | the architecture the weights were trained with |
| `train_ctc.py` | lower-level steps: `pretrain` / `cv` / `final` (see below); `train_captcha.py` imports its training step |
| `spec_io.py` | model <-> spec JSON, weight quantisation (fp16 / int8 / int4) |
| `export_ctc.py` | weights -> spec JSON by hand. Writes no `tta` block and thresh 0.85 by default, so the app would do 1 read with it; ship through `train_captcha.py` instead |
| `common.py`, `gen.py`, `gen2.py`, `producer.py` | CHARSET, fonts, fake captchas -> `chunks/` |
| `train2.py`, `finetune.py` | old slot model, still imported for `load_real()`, the stem warm-start and `aug()` |
| `calibrate.py` | confidence cutoff from `cvstats_ctc_fold*.json` |
| `compress_study.py`, `study/` | the compression study |
| `gen3.py` | the fakes used now: scratches, serif + sans fonts, many dots, tight letters |
| `ctc_synth3.weights.h5` | after pretraining on `gen3.py` fakes (reads 85.9 % of the real captchas without having seen any); every fine-tune starts here |
| `ctc_synth.weights.h5` | the older start, from `gen2.py` fakes (60.8 %) |
| `shipped_cvstats.json` | cross-validation answers of the shipped model |
| `ctc_final.weights.h5` | the shipped model's weights |
| `bb_synth.weights.h5` | old slot backbone; warm-starts the conv stem when pretraining from scratch |
| `cvstats_ctc_fold*.json` | CV results from 2026-11-05; `train_captcha.py` reads them to pick the hard characters |

The lower-level steps (what `train_captcha.py` wraps), run inside this folder:

    python producer.py &                                          # fake captchas into chunks/ (keep running)
    python train_ctc.py pretrain --minutes 90 --steps 12000 --stem bb_synth.weights.h5
          # plain CTC from scratch sits on the "all blanks" plateau, so keep --stem
    python train_ctc.py cv --steps 800 --folds 5                  # -> cvstats_ctc_fold*.json
    python calibrate.py cvstats_ctc_fold
    python train_ctc.py final --steps 800                         # -> ctc_final.weights.h5 (does not touch the app)

Old, not used any more (from the single-HTML version, before the React app; the HTML files they patch are gone):
`patch_ctc_html.py`, `patch_html.py`, `swap_model.py`, `export2.py`, `gen_full.py`, `bb_final.weights.h5`,
`hd_final.weights.h5`, and `../train_and_patch.py`.

## Open ideas

- Full int8 maths (needs an int8 wasm kernel; keep `stem0` in float).
- Quantisation-aware training, to make int4 work.
- Better confidence calibration: at 0.95, about 4.5 % of trusted answers are still wrong.
- Speed plan: `../docs/ml-roadmap.md`.
