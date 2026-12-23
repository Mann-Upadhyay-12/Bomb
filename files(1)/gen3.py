"""Fake captchas, third version: drawn at full size like the game's, then halved the way real ones are loaded.
New against gen2: serif + sans fonts, thin scratches that cut letters and lines, many 2 px dots, small pale decoys,
tighter letters, and wavy lines in the letters' colours that follow the text."""
import os, glob, random, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from gen import CHARSET, DECOY_SET, dark_color, bg_color, rand_text
H = 210
SIZES = {4: (360, 58), 6: (434, 56), 8: (542, 54)}
WANT = [('DejaVuSans-Bold.ttf', 5), ('NotoSans-Bold.ttf', 4), ('LiberationSans-Bold.ttf', 2), ('FreeSansBold.otf', 1),
        ('DejaVuSerif-Bold.ttf', 2), ('NotoSerif-Bold.ttf', 2), ('LiberationSerif-Bold.ttf', 1)]
FONTS = [g[0] for n, w in WANT for g in [glob.glob('/usr/share/fonts/**/' + n, recursive=True)] if g for _ in range(w)]
assert FONTS, 'no fonts found'
_g = {}


def glyph(ch, size, path):
    k = (ch, size, path)
    if k not in _g:
        f = ImageFont.truetype(path, size); s = size * 2
        im = Image.new('L', (s, s), 0); d = ImageDraw.Draw(im); bb = d.textbbox((0, 0), ch, font=f)
        # centre on the letter's width and on the line's x-height area, so 'h' and 'n' keep a common baseline
        d.text(((s - bb[2] - bb[0]) // 2, int(s / 2 + size * 0.33)), ch, fill=255, font=f, anchor='ls')
        if len(_g) > 6000: _g.clear()
        _g[k] = np.array(im)
    return _g[k]


def wave(rng, W, x0, x1, y0, amp):
    """A smooth line with one or two bends."""
    n = 48; x = np.linspace(x0, x1, n)
    u = (x - x0) / (x1 - x0)
    y = y0 + amp * np.sin(u * rng.uniform(4, 9) + rng.uniform(0, 6.28)) + rng.uniform(-28, 28) * (u - .5) + rng.uniform(-60, 60) * (u - .5) ** 2
    return (np.stack([x, y], 1) * 8).astype(np.int32).reshape(-1, 1, 2)


def pale(rng):
    return np.array(dark_color(rng), np.float32) * .55 + 110


def render(text, rng, level=1.0):
    N = len(text); W, sw = SIZES[N]
    c1, c2 = (np.array(bg_color(rng), np.float32) * .75 + 59 for _ in range(2))
    a = rng.uniform(0, np.pi)
    t = np.arange(W, dtype=np.float32)[None] * np.cos(a) + np.arange(H, dtype=np.float32)[:, None] * np.sin(a)
    t = ((t - t.min()) / (t.max() - t.min()))[..., None]
    img = (c1 * (1 - t) + c2 * t).astype(np.float32)
    for _ in range(rng.randint(14, 26)):                                    # small pale decoys
        size = rng.randint(26, 50); m = glyph(rng.choice(DECOY_SET), size, rng.choice(FONTS)); s = size * 2
        m = cv2.warpAffine(m, cv2.getRotationMatrix2D((size, size), rng.uniform(-50, 50), 1), (s, s))
        x, y = rng.randint(-size // 2, W - size), rng.randint(-size, H - size)
        xs, ys, xe, ye = max(0, x), max(0, y), min(W, x + s), min(H, y + s)
        if xe > xs and ye > ys:
            q = (m[ys - y:ye - y, xs - x:xe - x].astype(np.float32) / 255 * rng.uniform(.12, .3))[..., None]
            img[ys:ye, xs:xe] = img[ys:ye, xs:xe] * (1 - q) + pale(rng) * q
    ov = img.copy()
    for _ in range(rng.randint(5, 9)):                                      # pale lines behind the text
        cv2.polylines(ov, [wave(rng, W, rng.uniform(-10, 60), rng.uniform(W - 90, W + 10), rng.uniform(25, H - 25), rng.uniform(5, 30))],
                      False, pale(rng).tolist(), rng.choice([1, 1, 2]), cv2.LINE_AA, shift=3)
    q = rng.uniform(.35, .6); img = cv2.addWeighted(img, 1 - q, ov, q, 0)
    # ---- letters and dark lines go on their own layer, so the scratches can cut both
    lay = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32)
    A = rng.uniform(2, 24); lam = rng.uniform(220, 700); ph = rng.uniform(0, 6.28); tilt = rng.uniform(-.1, .1)
    pitch = sw * rng.uniform(.86, 1.0); x0 = (W - N * pitch) / 2 + rng.uniform(-6, 6); hollow = rng.choice([.2, .3, .4])
    cols = []
    for i, ch in enumerate(text):
        size = rng.randint(70, 88); s = size * 2; m = glyph(ch, size, rng.choice(FONTS))
        M = cv2.getRotationMatrix2D((size, size), rng.uniform(-22, 22), rng.uniform(.94, 1.06))
        sh = rng.uniform(-.12, .38); M = M @ np.array([[1, sh, -sh * size], [0, 1, 0], [0, 0, 1]])
        m = cv2.warpAffine(m, M, (s, s), flags=cv2.INTER_LINEAR)
        gy, gx = np.mgrid[0:s, 0:s].astype(np.float32)
        m = cv2.remap(m, gx + rng.uniform(.3, 2.2) * np.sin(gy / rng.uniform(5, 11) + rng.uniform(0, 6.28)),
                      gy + rng.uniform(.3, 2.2) * np.sin(gx / rng.uniform(5, 11) + rng.uniform(0, 6.28)), cv2.INTER_LINEAR)
        if rng.random() < hollow:
            b = (m > 127).astype(np.uint8) * 255
            m = cv2.GaussianBlur(cv2.subtract(cv2.dilate(b, np.ones((2, 2), np.uint8)), cv2.erode(b, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)), iterations=rng.choice([2, 3, 3, 4]))), (3, 3), .6)
        cx = x0 + pitch * (i + .5) + rng.uniform(-5, 5)
        cy = H / 2 + A * np.sin(6.28 * cx / lam + ph) + tilt * (cx - W / 2) + rng.uniform(-9, 9)
        col = np.array(dark_color(rng), np.float32); cols.append(col)
        x, y = int(cx - size), int(cy - size); xs, ys, xe, ye = max(0, x), max(0, y), min(W, x + s), min(H, y + s)
        if xe <= xs or ye <= ys: continue
        q = m[ys - y:ye - y, xs - x:xe - x].astype(np.float32) / 255
        lay[ys:ye, xs:xe] = lay[ys:ye, xs:xe] * (1 - q[..., None]) + col * q[..., None]
        al[ys:ye, xs:xe] = np.maximum(al[ys:ye, xs:xe], q)
    for _ in range(rng.randint(3, 4)):                                      # dark lines in the letters' colours
        k = np.zeros((H, W), np.uint8); y = H / 2 + rng.uniform(-42, 42)
        cv2.polylines(k, [wave(rng, W, rng.uniform(5, x0), rng.uniform(W - x0, W - 3), y, rng.uniform(10, 30))], False, 255, rng.choice([2, 2, 3]), cv2.LINE_AA, shift=3)
        q = k.astype(np.float32) / 255; lay = lay * (1 - q[..., None]) + rng.choice(cols) * q[..., None]; al = np.maximum(al, q)
    k = np.zeros((H, W), np.uint8)                                          # scratches: bundles of near-parallel cuts
    for _ in range(rng.randint(5, 11)):
        x, y = rng.uniform(x0 - 10, W - x0), H / 2 + rng.uniform(-48, 48); an = np.radians(rng.uniform(-30, 30)); L = rng.uniform(40, 170)
        for j in range(rng.choice([1, 1, 2, 3])):
            dy = j * rng.uniform(4, 9)
            p = (int(x * 8), int((y + dy) * 8)); q = (int((x + L * np.cos(an)) * 8), int((y + dy + L * np.sin(an)) * 8))
            cv2.line(k, p, q, 255, rng.choice([1, 1, 2]), cv2.LINE_AA, shift=3)
    al = al * (1 - k.astype(np.float32) / 255 * rng.uniform(.75, 1)); img = img * (1 - al[..., None]) + lay * al[..., None]
    n = int(rng.uniform(.35, .65) * W); R = np.random.RandomState(rng.randint(0, 2 ** 31 - 1))   # 2 px dots everywhere
    x, y = R.randint(0, W - 1, n), R.randint(0, H - 1, n); q = R.uniform(.45, .85, (n, 1)); c = np.array([dark_color(rng) for _ in range(n)])
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)): img[y + dy, x + dx] = img[y + dy, x + dx] * (1 - q) + c * q
    return cv2.resize(np.clip(img, 0, 255).astype(np.uint8), (W // 2, H // 2), interpolation=cv2.INTER_AREA)
