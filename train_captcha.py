#!/usr/bin/env python3
"""
train_captcha.py — retrain the Heist captcha reader (CTC transformer) and ship it to the React app.

Does, in order:
  0. data check   — fixes known mislabelled files, lists anything load_real() would skip
     fakes        — tops up the pool of fake captchas (gen3.py) in chunks/gen3/, reused by every model and run
     pretraining  — only with --pretrain-steps: more practice on fakes alone, kept if it reads the real ones better
  2. hard chars   — oversamples captchas with the characters an earlier model confused (cvstats_ctc_fold*.json)
  1. cross-val    — honest accuracy on images each fold never trained on (5 folds), one read and 5 averaged (TTA)
  4. data curve   — optional (--curve 0.5,0.75): does more data still help? Adds 5 models per point
  3. calibrate    — picks the confidence score, threshold (never below --min-thresh) and adaptive-TTA stop
     final        — trains on all images, exports spec_ctc.json (int8 weights by default, --weights) and puts it
                    into src/heist/captcha/captchaSpec.js, but only if cross-validation beat the shipped model

The night run (longer fakes-only practice, then 4800 steps per model):
    .venv/bin/python train_captcha.py --fakes 90000 --pretrain-steps 12000
Stopped halfway? Finished parts are kept; carry on with the same options plus:
    --resume "files(1)/runs/<time>"

Run with the venv that has TensorFlow (GPU strongly recommended):
    .venv/bin/python train_captcha.py
Quick smoke test (tiny step counts, ~minutes, does NOT touch the app):
    ... train_captcha.py --smoke

Nothing in the app changes until the very last step, and the old model / captchaSpec.js are backed up.
Smaller student models + distillation: files(1)/compress_study.py (study/report.md has the measurements).
Everything is logged to <files1>/runs/<time>/report.md.
"""
import os, sys, json, time, glob, math, random, shutil, argparse, datetime, multiprocessing as mp
from collections import Counter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
FILES1_CANDIDATES = [
    os.path.join(SCRIPT_DIR, 'files(1)'),
    os.path.expanduser('~/Downloads/heist_bombs/heist/files(1)'),
]
# mislabelled files found by hand (image checked): wrong name -> right name
LABEL_FIXES = {'GDfni.png': 'GD4fni.png', 'sterN.png': 'terN.png'}
# what the old model confused most, used when no old cvstats are found
DEFAULT_HARD = 'nmaA4rfTt7bhif39dDHRe'
# TTA shifts in half-res pixels (dx, dy). The model reads the captcha in columns 4 px wide (conv stride 4
# along x), so sideways shifts must be whole columns (±4) and are lined back up before averaging —
# a 2 px shift puts every read half a column apart and averaging smears the answer.
COL = 4
SHIFTS = [(0, 0), (0, -2), (0, 2), (-COL, 0), (COL, 0)]
START = 'ctc_synth3.weights.h5'                     # after fakes-only pretraining on gen3; every fine-tune starts here
POOL = os.path.join('chunks', 'gen3')               # fake captchas, 500 per file (~34 MB each)
SHIPPED = 'shipped_cvstats.json'                    # cross-validation answers of the model the app has now
TARGET_PRECISION = 0.98                             # answers trusted automatically must be ≥98% right


def log(*a):
    msg = ' '.join(str(x) for x in a)
    print(msg, flush=True)
    if REPORT:
        with open(REPORT, 'a', encoding='utf-8') as f: f.write(msg + '\n')


REPORT = None


# ---------------------------------------------------------------- pool of fake captchas
def pool_files():
    return sorted(f for f in glob.glob(os.path.join(POOL, 'g*.npz')) if not f.endswith('_tmp.npz'))


def make_fakes(k):
    """File k of the pool: 500 fakes of one length. Always the same content for the same k."""
    import numpy as np, cv2, gen3
    cv2.setNumThreads(1)
    path = os.path.join(POOL, f'g{k:04d}.npz')
    if os.path.exists(path): return
    rng = random.Random(50000 + k); N = (4, 6, 8)[k % 3]
    T = [gen3.rand_text(N, rng) for _ in range(500)]
    np.savez(path[:-4] + '_tmp', X=np.stack([gen3.render(t, rng) for t in T]), T=np.array(T))
    os.rename(path[:-4] + '_tmp.npz', path)


def fill_pool(count, workers):
    """Top the pool up to `count` fakes. Runs before TensorFlow is imported (fork safety)."""
    os.makedirs(POOL, exist_ok=True); n = math.ceil(count / 500)
    todo = [k for k in range(n) if not os.path.exists(os.path.join(POOL, f'g{k:04d}.npz'))]
    t0 = time.time()
    if todo:
        log(f'- making {len(todo) * 500} fake captchas ({workers} workers)')
        with mp.Pool(workers) as pool:
            for i, _ in enumerate(pool.imap_unordered(make_fakes, todo), 1):
                if i % 20 == 0: log(f'    {i * 500} done ({time.time() - t0:.0f}s)')
    log(f'- fake captchas in the pool: {len(pool_files()) * 500}')


def fake_batches(rng, bs):
    """Endless (images uint8, answers, length) batches from the pool; one length per batch."""
    import numpy as np
    while True:
        files = pool_files(); rng.shuffle(files)
        for f in files:
            z = np.load(f); X, T = z['X'], z['T']; ix = list(range(len(X))); rng.shuffle(ix)
            for b in range(0, len(X) - bs + 1, bs):
                yield X[ix[b:b + bs]], [str(T[i]) for i in ix[b:b + bs]], len(T[0])


# ---------------------------------------------------------------- helpers (need numpy / tf)
def shift_img(im, dx, dy):
    """Shift an HxWxC image by (dx, dy) pixels repeating the edges (identical to heistCore.js shiftImg)."""
    import numpy as np
    H, W = im.shape[:2]
    ys = np.clip(np.arange(H) - dy, 0, H - 1); xs = np.clip(np.arange(W) - dx, 0, W - 1)
    return im[ys][:, xs]


def decode(logits, N, shifts):
    """Model output for one image, one row per shift → dict(pred, prod, minp[, tta_pred, tta_prod, agree])."""
    import numpy as np
    from model_ctc import fixed_len, log_softmax
    lps = [log_softmax(x) for x in logits]
    s1, c1 = fixed_len(lps[0], N)
    out = dict(pred=s1, prod=float(np.prod(c1)) if c1 else 0., minp=min(c1) if c1 else 0.)
    if len(shifts) > 1:
        T = lps[0].shape[0]
        aligned = [x[np.clip(np.arange(T) + dx // COL, 0, T - 1)] for x, (dx, dy) in zip(lps, shifts)]
        lp = np.log(np.maximum(np.mean([np.exp(x) for x in aligned], 0), 1e-30))
        s, c = fixed_len(lp, N)
        singles = [fixed_len(x, N)[0] for x in lps]
        out.update(tta_pred=s, tta_prod=float(np.prod(c)) if c else 0., agree=sum(t == s for t in singles) / len(singles))
    return out


def read_one(model, im, N, tta):
    """Read a single half-res uint8 image (label_captcha.py uses this)."""
    import numpy as np
    shifts = SHIFTS if tta else [(0, 0)]
    batch = np.stack([shift_img(im, dx, dy) for dx, dy in shifts]).astype(np.float32) / 255.
    return decode(model(batch, training=False).numpy(), N, shifts)


def evaluate(model, data, tta=True, bs=16):
    """→ per image dict(pred, prod, minp, tta_pred, tta_prod, agree, truth, n). data = [(half-res uint8 image, answer)]"""
    import numpy as np, tensorflow as tf
    shifts = SHIFTS if tta else [(0, 0)]
    run = tf.function(lambda x: model(x, training=False), reduce_retracing=True)
    stats = [None] * len(data)
    for N in (4, 6, 8):
        ix = [i for i, r in enumerate(data) if len(r[1]) == N]
        for a in range(0, len(ix), bs):
            part = ix[a:a + bs]
            X = np.stack([shift_img(data[i][0], dx, dy) for i in part for dx, dy in shifts]).astype(np.float32) / 255.
            out = run(X).numpy()
            for i, logits in zip(part, out.reshape((len(part), len(shifts)) + out.shape[1:])):
                stats[i] = dict(decode(logits, N, shifts), truth=data[i][1], n=N)
    return stats


def summarize(stats, key='pred'):
    n = len(stats); ok = sum(s[key] == s['truth'] for s in stats)
    by = {L: [sum(s[key] == s['truth'] for s in stats if s['n'] == L), sum(1 for s in stats if s['n'] == L)] for L in (4, 6, 8)}
    chars = sum(s['n'] for s in stats); cc = sum(sum(a == b for a, b in zip(s[key], s['truth'])) for s in stats)
    return dict(exact=ok, of=n, acc=ok / max(n, 1), perchar=cc / max(chars, 1), by_len=by)


def pretrain(real, steps, cfg, args, out):
    """More practice on fakes only, carrying on from START. The real captchas are scored, never trained on.
    Kept (as START, old one backed up) only if it reads more real captchas than before."""
    import numpy as np
    from model_ctc import build
    from train_ctc import make_opt, make_step, enc
    from finetune import aug
    model = build(**cfg); model.load_weights(START)
    score = lambda: summarize(evaluate(model, real), 'tta_pred')['exact']
    before = score(); log(f'- fakes-only model now reads {before}/{len(real)} real captchas')
    step = make_step(model, make_opt(model, args.pretrain_lr, 100, steps), model.trainable_variables)
    rng = random.Random(11); batches = fake_batches(rng, 32); t0 = time.time()
    for it in range(1, steps + 1):
        X, T, _ = next(batches); loss = step(np.stack([aug(x, rng) for x in X]).astype(np.float32), enc(T))
        if it % 500 == 0: log(f'    [pretrain] step {it}/{steps} loss {float(loss):.3f} ({time.time() - t0:.0f}s)')
    after = score(); model.save_weights(out)
    log(f'- after {steps} more steps: {after}/{len(real)}')
    if args.smoke: log('- smoke test: starting point left alone')
    elif after > before:
        shutil.copyfile(START, START.replace('.weights.h5', f'_{time.strftime("%Y%m%d_%H%M%S")}.weights.h5')); shutil.copyfile(out, START)
        log('- better: every model below starts from it')
    else: log('- not better: keeping the old starting point')


def finetune(train_set, steps, hard, cfg, args, tag):
    """Fine-tune START on real + fake captchas, oversampling the ones that contain hard characters."""
    import numpy as np
    from model_ctc import build
    from train_ctc import make_opt, make_step, enc
    from finetune import aug
    model = build(**cfg); model.load_weights(START)
    opt = make_opt(model, args.ft_lr, 40, steps); step = make_step(model, opt, model.trainable_variables)
    rng = random.Random(7); batches = fake_batches(random.Random(100), args.synth_per_batch)
    byN = {n: [s for s in train_set if len(s[1]) == n] for n in (4, 6, 8)}
    hard_byN = {n: [s for s in byN[n] if any(c in hard for c in s[1])] for n in (4, 6, 8)}
    it = 0; t0 = time.time()
    while it < steps:
        X, T, N = next(batches)
        if not byN[N]: continue
        xs = [x.astype(np.float32) / 255. for x in X]; ys = list(T)
        for _ in range(args.real_per_batch):
            pool = hard_byN[N] if hard_byN[N] and rng.random() < args.hard_frac else byN[N]
            im, t = rng.choice(pool); xs.append(aug(im, rng)); ys.append(t)
        loss = step(np.stack(xs), enc(ys)); it += 1
        if it % 100 == 0: log(f'    [{tag}] step {it}/{steps} loss {float(loss):.3f} ({time.time() - t0:.0f}s)')
    return model


def cross_val(real, folds, steps, hard, cfg, args, tag, save_dir, frac=1.0):
    stats = []
    for k in range(folds):
        te = [r for i, r in enumerate(real) if i % folds == k]
        tr = [r for i, r in enumerate(real) if i % folds != k]
        if frac < 1:
            tr = random.Random(100 + k).sample(tr, int(len(tr) * frac))
        log(f'  {tag} fold {k + 1}/{folds}: train {len(tr)}, test {len(te)}')
        done = os.path.join(save_dir, f'{tag}_fold{k}of{folds}_{steps}.json'); model = None
        st = json.load(open(done)) if os.path.exists(done) else None
        if st and [s['truth'] for s in st] == [t for _, t in te]: log('    already done, using the saved result')
        else:
            model = finetune(tr, steps, hard, cfg, args, f'{tag} f{k}')
            st = evaluate(model, te, tta=True)
            json.dump(st, open(done + '.tmp', 'w')); os.replace(done + '.tmp', done)
        s1, s2 = summarize(st, 'pred'), summarize(st, 'tta_pred')
        log(f'    one read {s1["exact"]}/{s1["of"]}  ·  {len(SHIFTS)} reads averaged {s2["exact"]}/{s2["of"]}')
        stats += st
        del model
        import tensorflow as tf; tf.keras.backend.clear_session()
    return stats


def hard_chars_from(old_stats):
    err, tot, pairs = Counter(), Counter(), Counter()
    for s in old_stats:
        for a, b in zip(s['truth'], s['pred']):
            tot[a] += 1
            if a != b: err[a] += 1; pairs[(a, b)] += 1
    if not tot: return DEFAULT_HARD, 'default list (no old results found)'
    mean = sum(err.values()) / sum(tot.values())
    hard = {c for c in tot if err[c] / tot[c] >= 1.5 * mean}
    for (a, b), n in pairs.items():
        if n >= 2: hard |= {a, b}
    why = ', '.join(f'{a}→{b}×{n}' for (a, b), n in pairs.most_common(12))
    return ''.join(sorted(hard)), f'old model error rate {mean:.1%}/char; top confusions {why}'


def calibrate(stats, target):
    """For each score type: highest coverage whose trusted answers are ≥ target precision."""
    import numpy as np
    kinds = {
        'one read (prod)': ('pred', lambda s: s['prod']),
        'averaged (prod)': ('tta_pred', lambda s: s['tta_prod']),
        'averaged (prod × agreement)': ('tta_pred', lambda s: s['tta_prod'] * s['agree']),
    }
    res = {}
    for name, (key, score) in kinds.items():
        rows = sorted(((score(s), s[key] == s['truth']) for s in stats), key=lambda r: -r[0])
        best = None; ok = 0
        for i, (sc, right) in enumerate(rows):
            ok += right; prec = ok / (i + 1)
            # threshold = this score; everything ≥ it is trusted (ties: next row has a lower score)
            if prec >= target and (i + 1 == len(rows) or rows[i + 1][0] < sc):
                best = dict(thresh=sc, coverage=(i + 1) / len(rows), precision=prec)
        table = []
        for th in (0.5, 0.7, 0.8, 0.85, 0.9, 0.95, 0.98, 0.99):
            sel = [r for r in rows if r[0] >= th]
            table.append((th, len(sel) / len(rows), (sum(r[1] for r in sel) / len(sel)) if sel else 1.0))
        res[name] = dict(best=best, table=table, acc=sum(r[1] for r in rows) / len(rows))
    return res


def choose_stop(stats, score, target):
    """Adaptive TTA: the lowest stop (fewest reads) at which "read once, and only if that read's confidence
    is below stop do all the shifted reads" loses nothing against always doing them: as many captchas
    right, and at least as many trusted at the target precision. → (stop, trust threshold) or (None, None)."""
    conf5 = (lambda s: s['tta_prod'] * s['agree']) if score == 'prod_agree' else (lambda s: s['tta_prod'])
    right5 = [s['tta_pred'] == s['truth'] for s in stats]
    full = calibrate_rows([(conf5(s), r) for s, r in zip(stats, right5)], target)
    for stop in (0.5, 0.7, 0.8, 0.9, 0.95, 0.97, 0.98, 0.99, 0.995):
        early = [s['prod'] >= stop for s in stats]
        right = [(s['pred'] if e else s['tta_pred']) == s['truth'] for s, e in zip(stats, early)]
        cal = calibrate_rows([(s['prod'] if e else conf5(s), r) for s, e, r in zip(stats, early, right)], target)
        if cal and sum(right) >= sum(right5) and cal['coverage'] >= (full['coverage'] if full else 0) - 0.005:
            return stop, round(cal['thresh'], 4), sum(early) / len(stats)
    return None, None, 0


def calibrate_rows(rows, target):
    rows = sorted(rows, key=lambda r: -r[0]); ok = 0; best = None
    for i, (sc, right) in enumerate(rows):
        ok += right
        if ok / (i + 1) >= target and (i + 1 == len(rows) or rows[i + 1][0] < sc):
            best = dict(thresh=sc, coverage=(i + 1) / len(rows), precision=ok / (i + 1))
    return best


def app_answers(stats, stop, score):
    """What the app would answer: one read if it is sure enough, otherwise the averaged reads. → {truth: right?}"""
    return {s['truth']: (s['pred'] if stop and s['prod'] >= stop else s['tta_pred']) == s['truth'] for s in stats}


def beats_shipped(stats, tta_cfg):
    """Compare this run's cross-validation with the shipped model's, on the captchas both were tested on."""
    if not os.path.exists(SHIPPED): log(f'- no {SHIPPED}: nothing to compare with'); return True
    old = json.load(open(SHIPPED)); a = app_answers(old['stats'], old['stop'], old['score'])
    b = app_answers(stats, (tta_cfg or {}).get('stop'), None) if tta_cfg else {s['truth']: s['pred'] == s['truth'] for s in stats}
    both = [t for t in b if t in a]
    if not both: log('- no captchas in common with the shipped model: cannot compare'); return False
    x, y = sum(a[t] for t in both), sum(b[t] for t in both)
    log(f'- same {len(both)} unseen captchas: shipped model {x} ({x / len(both):.1%}) → this run {y} ({y / len(both):.1%}); '
        f'fixed {sum(b[t] and not a[t] for t in both)}, broke {sum(a[t] and not b[t] for t in both)}')
    return y > x


def patch_app(spec, project):
    """Write spec_ctc.json and src/heist/captcha/captchaSpec.js (the model the app runs)."""
    js = os.path.join(project, 'src', 'heist', 'captcha', 'captchaSpec.js')
    lines = open(js, encoding='utf-8').read().split('\n')
    idx = [i for i, l in enumerate(lines) if l.startswith('export const SPEC = ')]
    if len(idx) != 1: raise RuntimeError(f'expected one "export const SPEC = " line in {js}, found {len(idx)}')
    stamp = datetime.datetime.now().strftime('%Y%m%d_%H%M%S')
    shutil.copyfile(js, js + f'.bak_{stamp}')
    lines[idx[0]] = 'export const SPEC = ' + json.dumps(spec) + ';'
    open(js, 'w', encoding='utf-8').write('\n'.join(lines))
    sp = os.path.join(project, 'spec_ctc.json')
    if os.path.exists(sp): shutil.copyfile(sp, sp + f'.bak_{stamp}')
    json.dump(spec, open(sp, 'w'))
    return js, sp, stamp


def main():
    global REPORT
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--files1', default=None, help='folder with model_ctc.py / train_ctc.py / ctc_synth.weights.h5')
    ap.add_argument('--captcha-dir', default=os.path.join(SCRIPT_DIR, 'captcja'))
    ap.add_argument('--project', default=SCRIPT_DIR, help='React app to update (src/heist/heistCore.js)')
    ap.add_argument('--steps', type=int, default=4800, help='fine-tune steps per model')
    ap.add_argument('--folds', type=int, default=5)
    ap.add_argument('--curve', default='', help='data fractions for the learning curve, e.g. 0.5,0.75 (default: skip)')
    ap.add_argument('--fakes', type=int, default=45000, help='size of the fake-captcha pool (~3 GB of disk per 45000)')
    ap.add_argument('--pretrain-steps', type=int, default=0, help='>0: first practise this many more steps on fakes only')
    ap.add_argument('--pretrain-lr', type=float, default=4e-4)
    ap.add_argument('--ft-lr', type=float, default=3e-4)
    ap.add_argument('--synth-per-batch', type=int, default=20)
    ap.add_argument('--real-per-batch', type=int, default=12)
    ap.add_argument('--hard-frac', type=float, default=0.6, help='share of real samples drawn from hard-char captchas')
    ap.add_argument('--target-precision', type=float, default=TARGET_PRECISION)
    ap.add_argument('--min-thresh', type=float, default=0.8, help='never trust answers below this confidence')  # 0.95 until 2027-01-01
    ap.add_argument('--workers', type=int, default=max(1, min(8, (os.cpu_count() or 2) // 2)), help='processes making fakes')
    ap.add_argument('--resume', default=None, help='run folder of a stopped run: reuse its finished parts (same options!)')
    ap.add_argument('--force', action='store_true', help='update the app even if cross-validation is not better')
    ap.add_argument('--weights', default='int8_channel', help='weight format in the app: fp16 | int8_channel | int8_tensor | int4_g32')
    ap.add_argument('--no-patch', action='store_true', help='train + report, but do not touch the app')
    ap.add_argument('--allow-cpu', action='store_true', help='run even if TensorFlow sees no GPU')
    ap.add_argument('--smoke', action='store_true', help='tiny run to check everything works (no app patch)')
    args = ap.parse_args()
    if args.smoke:
        args.steps, args.folds, args.no_patch, args.allow_cpu = 30, 2, True, True
        args.fakes = min(args.fakes, 3000)

    files1 = args.files1 or next((p for p in FILES1_CANDIDATES if os.path.isfile(os.path.join(p, 'model_ctc.py'))), None)
    if not files1: sys.exit('Could not find files(1) with model_ctc.py — pass --files1')
    files1 = os.path.abspath(files1); cap = os.path.abspath(args.captcha_dir)
    run_dir = os.path.abspath(args.resume) if args.resume else os.path.join(files1, 'runs', datetime.datetime.now().strftime('%Y%m%d_%H%M%S') + ('_smoke' if args.smoke else ''))
    if args.resume and not os.path.isdir(run_dir): sys.exit(f'--resume: no such folder {run_dir}')
    folds_dir = os.path.join(run_dir, 'folds'); os.makedirs(folds_dir, exist_ok=True); REPORT = os.path.join(run_dir, 'report.md')
    log(f'# Captcha training run {os.path.basename(run_dir)}\n\nfiles(1): {files1}\nimages: {cap}\n')

    # ---- 0. data check (before anything heavy)
    log('## 0. Data check')
    for wrong, right in LABEL_FIXES.items():
        a, b = os.path.join(cap, wrong), os.path.join(cap, right)
        if os.path.exists(a) and not os.path.exists(b):
            os.rename(a, b); log(f'- renamed {wrong} → {right} (label fixed)')

    # ---- fakes are made before TensorFlow is imported (fork safety)
    os.chdir(files1); sys.path.insert(0, files1)
    if not os.path.exists(START): sys.exit(f'{START} missing in {files1} (the fakes-only model every fine-tune starts from)')
    fill_pool(args.fakes, args.workers)

    os.environ['CAPTCHA_DIR'] = cap
    import numpy as np, tensorflow as tf
    gpus = tf.config.list_physical_devices('GPU')
    log(f'- TensorFlow {tf.__version__}, GPU: {[g.name for g in gpus] or "NONE"}')
    if not gpus and not args.allow_cpu:
        sys.exit('No GPU visible to TensorFlow. Install the CUDA build in this venv:\n'
                 '    pip install "tensorflow[and-cuda]"\n'
                 'or pass --allow-cpu (≈10-30x slower).')
    for g in gpus:
        try: tf.config.experimental.set_memory_growth(g, True)
        except Exception: pass

    from train2 import load_real
    real = load_real(cap)
    lens = Counter(len(t) for _, t in real)
    log(f'- {len(real)} usable images (4: {lens[4]}, 6: {lens[6]}, 8: {lens[8]}); skipped files are listed above by load_real')
    cfg = json.load(open('ctc_cfg.json')) if os.path.exists('ctc_cfg.json') else None
    if cfg is None:
        from model_ctc import CFG; cfg = dict(CFG)

    # ---- optional: more practice on fakes only
    if args.pretrain_steps > 0:
        log(f'\n## Pretraining on fakes only ({args.pretrain_steps} steps)')
        pre = os.path.join(run_dir, 'pretrained.weights.h5')
        if os.path.exists(pre): log('- already done in this run')
        else: pretrain(real, args.pretrain_steps, cfg, args, pre)
        tf.keras.backend.clear_session()

    # ---- 2. hard characters from the current model's held-out mistakes
    log('\n## 2. Hard characters')
    old = []
    for f in sorted(glob.glob('cvstats_ctc_fold*.json')): old += json.load(open(f))
    hard, why = hard_chars_from(old)
    if old:
        o = summarize(old); log(f'- current model (old cross-val): {o["exact"]}/{o["of"]} = {o["acc"]:.1%} whole captchas, {o["perchar"]:.1%} per char')
    log(f'- oversampling captchas with: {" ".join(hard)}  ({why})')

    # ---- 1 + main cross-validation
    log(f'\n## 1. Cross-validation, {args.folds} folds × {args.steps} steps (one read vs {len(SHIFTS)} averaged reads)')
    stats = cross_val(real, args.folds, args.steps, hard, cfg, args, 'cv', folds_dir)
    json.dump(stats, open(os.path.join(run_dir, 'cvstats.json'), 'w'))
    s1, s2 = summarize(stats, 'pred'), summarize(stats, 'tta_pred')
    log(f'- one read:      {s1["exact"]}/{s1["of"]} = {s1["acc"]:.1%}  (per char {s1["perchar"]:.1%})  by length {s1["by_len"]}')
    log(f'- averaged read: {s2["exact"]}/{s2["of"]} = {s2["acc"]:.1%}  (per char {s2["perchar"]:.1%})  by length {s2["by_len"]}')
    use_tta = s2['exact'] >= s1['exact']
    conf = Counter((a, b) for s in stats for a, b in zip(s['truth'], s['tta_pred' if use_tta else 'pred']) if a != b)
    log(f'- remaining confusions: {", ".join(f"{a}→{b}×{n}" for (a, b), n in conf.most_common(10)) or "none"}')

    # ---- 4. learning curve
    curve = [float(x) for x in args.curve.split(',') if x.strip()]
    if curve:
        log('\n## 4. Does more data help? (same cross-validation, fewer images)')
        pts = []
        for fr in curve:
            st = cross_val(real, args.folds, args.steps, hard, cfg, args, f'curve{int(fr * 100)}', folds_dir, fr)
            pts.append((fr, summarize(st, 'tta_pred' if use_tta else 'pred')['acc']))
        pts.append((1.0, (s2 if use_tta else s1)['acc']))
        for fr, acc in pts: log(f'- {fr:4.0%} of the images → {acc:.1%} whole captchas right')
        if len(pts) >= 2:
            (fa, aa), (fb, ab) = pts[-2], pts[-1]
            gain = (ab - aa) / max(fb - fa, 1e-9) * 0.25   # per +25% of the data
            verdict = ('still rising clearly — more labelled captchas (especially misreads) will help'
                       if gain > 0.01 else 'flattening — more data helps less than better training/augmentation')
            log(f'- last step: {gain:+.1%} per extra 25% of images → {verdict}')

    # ---- 3. calibration
    log(f'\n## 3. Calibration (trusted answers must be ≥{args.target_precision:.0%} right)')
    cal = calibrate(stats, args.target_precision)
    for name, c in cal.items():
        b = c['best']
        log(f'- {name}: accuracy {c["acc"]:.1%}; ' + (f'threshold {b["thresh"]:.3f} trusts {b["coverage"]:.0%} at {b["precision"]:.1%} right'
                                                     if b else 'target not reachable'))
        log('    thresh: ' + '  '.join(f'{th}→{cov:.0%} trusted/{pr:.1%} right' for th, cov, pr in c['table']))
    names = ['averaged (prod × agreement)', 'averaged (prod)'] if use_tta else ['one read (prod)']
    reachable = [n for n in names if cal[n]['best']]
    choice = max(reachable, key=lambda n: cal[n]['best']['coverage']) if reachable else names[0]
    if cal[choice]['best']:
        thresh = round(cal[choice]['best']['thresh'], 4)
    else:   # target unreachable: most trusting threshold that still beats the current 0.85 behaviour
        thresh = 0.95
        log(f'- ⚠ no threshold reaches {args.target_precision:.0%}; using {thresh}')
    tta_cfg = dict(shifts=[list(s) for s in SHIFTS], col=COL, score='prod_agree' if 'agreement' in choice else 'prod') if use_tta else None
    log(f'- chosen: {choice}, threshold {thresh}')
    if use_tta:
        stop, th_ad, early = choose_stop(stats, tta_cfg['score'], args.target_precision)
        if stop is not None:
            tta_cfg['stop'] = stop; thresh = th_ad
            log(f'- adaptive TTA: stop {stop} — {early:.0%} of captchas answered after one read, '
                f'{early + (1 - early) * len(SHIFTS):.2f} reads on average instead of {len(SHIFTS)}; threshold {thresh}')
        else:
            log('- adaptive TTA: no stop loses nothing against always reading 5×, keeping all reads')

    if thresh < args.min_thresh:
        log(f'- threshold raised from {thresh} to {args.min_thresh} (--min-thresh)'); thresh = args.min_thresh
    log('\n## Against the model in the app')
    better = beats_shipped(stats, tta_cfg)

    # ---- final model
    log(f'\n## Final model ({args.steps} steps on all {len(real)} images)')
    model = finetune(real, args.steps, hard, cfg, args, 'final')
    for f in ('ctc_final.weights.h5',):
        if os.path.exists(f): shutil.copyfile(f, os.path.join(run_dir, 'previous_' + f))
    out_w = os.path.join(run_dir, 'ctc_final.weights.h5'); model.save_weights(out_w)
    from spec_io import model_to_spec, spec_bytes
    spec_path = os.path.join(run_dir, 'spec_ctc.json')
    spec = model_to_spec(model, cfg, thresh, args.weights)
    if tta_cfg: spec['tta'] = tta_cfg
    json.dump(spec, open(spec_path, 'w'))
    log(f'- exported with {args.weights} weights: {spec_bytes(spec) / 1e6:.2f} MB')
    log(f'- weights + spec saved in {run_dir}')

    if args.no_patch:
        log('\n(--no-patch / --smoke: the app was NOT updated)')
    elif not better and not args.force:
        log('\n## App NOT updated: this run did not beat the model it has (--force ships it anyway)')
    else:
        shutil.copyfile(out_w, 'ctc_final.weights.h5')
        js, sp, stamp = patch_app(spec, os.path.abspath(args.project))
        json.dump(dict(stop=(tta_cfg or {}).get('stop'), score=(tta_cfg or {}).get('score'), stats=stats), open(SHIPPED, 'w'))
        log(f'\n## App updated\n- {js} (backup .bak_{stamp})\n- {sp}\n- next: npm run build')
    log(f'\nDone. Report: {REPORT}')


def ensure_cuda_libs():
    """pip/uv's tensorflow[and-cuda] puts the CUDA libraries in site-packages/nvidia/*/lib, but TensorFlow
    doesn't find all of them (libcusolver.so.11). LD_LIBRARY_PATH only counts at process start, so set it
    and restart this script once."""
    import site
    dirs = []
    for sp in site.getsitepackages():
        dirs += sorted(glob.glob(os.path.join(sp, 'nvidia', '*', 'lib')))
    cur = os.environ.get('LD_LIBRARY_PATH', '')
    if dirs and not all(d in cur.split(':') for d in dirs) and not os.environ.get('_TRAIN_CAPTCHA_REEXEC'):
        env = dict(os.environ, LD_LIBRARY_PATH=':'.join(dirs + ([cur] if cur else [])), _TRAIN_CAPTCHA_REEXEC='1')
        os.execve(sys.executable, [sys.executable] + sys.argv, env)


if __name__ == '__main__':
    ensure_cuda_libs()
    mp.set_start_method('fork', force=True)
    main()
