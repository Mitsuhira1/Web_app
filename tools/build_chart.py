#!/usr/bin/env python3
"""バトルシップの海図の画像を作る。 python3 tools/build_chart.py [出力フォルダ]
sheet.webp / sheet-v.webp = 紙(PC 900×560・スマホ縦 560×880 の 2 倍)。生成りの紙に、外わくの目盛り。PC は折り目 1 本。
sea-1.webp / sea-2.webp = 海(400×400 の 2 倍)。深さで 4 段に塗り分けた平らな色と等深線、うすい方位盤。マスの線・字・船は画面で描く(js/boards/nine.js)。"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
K = int(os.environ.get('SCALE', 1)); AT = '@2x' if K == 2 else ''   # SCALE=2 で、4K などの細かい画面用の 2 倍の絵(名前に @2x)。模様は同じ

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../web/pc-firebase/assets/battleship')
INK = np.array((52, 72, 88), float)

def noise(rng, h, w, cell):
    """なめらかな乱れ(-1〜1 くらい)"""
    cell *= K
    g = rng.normal(0, 1, (h // cell + 4, w // cell + 4)); y = np.arange(h) / cell + 1; x = np.arange(w) / cell + 1
    yi, xi = y.astype(int), x.astype(int); fy, fx = y - yi, x - xi
    s = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    fy, fx = s(fy)[:, None], s(fx)[None]
    a, b, c, d = g[yi][:, xi], g[yi][:, xi + 1], g[yi + 1][:, xi], g[yi + 1][:, xi + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def ink(img, mask, col=INK):
    m = mask[..., None]; return img * (1 - m) + np.array(col, float) * m

def layer(h, w, draw, k=3):
    """線を 3 倍で描いて縮める"""
    im = Image.new('L', (w * k, h * k), 0); draw(ImageDraw.Draw(im), k * K); return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255

def sheet(W, H, seed, fold=None):
    rng = np.random.default_rng(seed); w0, h0 = W * 2, H * 2; w, h = w0 * K, h0 * K
    img = np.empty((h, w, 3), float); img[:] = (226, 213, 184)
    tone = noise(rng, h, w, 260) * .010 + noise(rng, h, w, 90) * .006 + noise(rng, h, w, 7) * .005 + rng.normal(0, .007, (h, w))
    e = np.minimum(np.minimum(*np.meshgrid(np.arange(w), np.arange(h))), np.minimum(*np.meshgrid(np.arange(w)[::-1], np.arange(h)[::-1]))) / K
    tone -= .05 * np.exp(-e / 26.) * (1 + .5 * noise(rng, h, w, 40))      # ふちの日焼け
    img *= (1 + tone)[..., None]
    a, b, step = (8, 16, 40) if W < H else (16, 30, 50)                                                  # 外わく: 2 本の線の間を、1 つおきに塗った目盛り
    def draw(d, k):
        for q, t in ((a, 2), (b, 2), (b + (4 if W < H else 6), 1)): d.rectangle([q * k, q * k, (w0 - q) * k - 1, (h0 - q) * k - 1], outline=255, width=t * k)
        nx, ny = round((w0 - 2 * b) / step), round((h0 - 2 * b) / step); sx, sy = (w0 - 2 * b) / nx, (h0 - 2 * b) / ny
        for i in range(0, nx, 2):
            for y0 in (a, h0 - b): d.rectangle([(b + i * sx) * k, y0 * k, (b + (i + 1) * sx) * k, (y0 + b - a) * k], fill=255)
        for i in range(0, ny, 2):
            for x0 in (a, w0 - b): d.rectangle([x0 * k, (b + i * sy) * k, (x0 + b - a) * k, (b + (i + 1) * sy) * k], fill=255)
    worn = np.clip(.80 + noise(rng, h, w, 6) * .08, .5, 1)                 # 刷りのかすれ
    img = ink(img, layer(h, w, draw) * worn * .86)
    if fold:                                                                  # 折り目: 片側が少し明るく、片側が少し暗い
        d = np.arange(w) / K - fold * 2 + noise(rng, h, 8, 50)[:, :1] * 1.0
        img *= (1 + .035 * np.exp(-np.clip(-d, 0, None) / 9.) * (d < 0) - .05 * np.exp(-np.clip(d, 0, None) / 12.) * (d >= 0))[..., None]
        img *= (1 - .10 * np.exp(-(d / 1.2) ** 2))[..., None]
    return img

def sea(seed, rose, N=800):
    rng = np.random.default_rng(seed); N *= K
    f = noise(rng, N, N, 330) + noise(rng, N, N, 150) * .42 + noise(rng, N, N, 60) * .07; f = (f - f.mean()) / f.std()
    lv = [-.95, -.1, .8]; tint = [(184, 206, 208), (172, 197, 202), (160, 187, 195), (148, 177, 188)]
    img = np.empty((N, N, 3), float); img[:] = tint[0]
    for q, c in zip(lv, tint[1:]): img[f > q] = c
    gy, gx = np.gradient(f); g = np.hypot(gx, gy) + 1e-6
    line = np.zeros((N, N))
    for q in lv: line = np.maximum(line, np.clip(1.5 * K - np.abs(f - q) / g, 0, 1))
    img = ink(img, line * .34)
    cx, cy, R = rose
    def draw(d, k):
        c = lambda r, t: d.ellipse([(cx - r) * k, (cy - r) * k, (cx + r) * k, (cy + r) * k], outline=255, width=t * k)
        c(R, 2); c(R - 16, 1); c(R * .55, 1)
        for i in range(120):
            a = np.deg2rad(i * 3); L = 16 if i % 10 == 0 else 10 if i % 5 == 0 else 6
            d.line([(cx + np.sin(a) * R) * k, (cy - np.cos(a) * R) * k, (cx + np.sin(a) * (R - L)) * k, (cy - np.cos(a) * (R - L)) * k], fill=255, width=k + (i % 10 == 0) * k)
        for i in range(16):
            a = i * np.pi / 8; r = R * (.88 if i % 4 == 0 else .55 if i % 2 == 0 else .32); b = R * .085 if i % 4 == 0 else R * .06
            P = lambda r, a: ((cx + np.sin(a) * r) * k, (cy - np.cos(a) * r) * k)
            d.line([P(r, a), P(b * 1.4, a + np.pi / 8), (cx * k, cy * k), P(r, a)], fill=255, width=k)
            d.polygon([P(r, a), P(b * 1.4, a + np.pi / 8), (cx * k, cy * k)], fill=255)
    img = ink(img, layer(N, N, draw) * .15)
    return img * (1 + noise(rng, N, N, 5) * .008 + rng.normal(0, .006, (N, N)))[..., None]

os.makedirs(OUT, exist_ok=True)
for name, im in (('sheet', sheet(900, 560, 3, 508)), ('sheet-v', sheet(560, 880, 4)), ('sea-1', sea(23, (400, 400, 230))), ('sea-2', sea(41, (400, 400, 230)))):
    p = os.path.join(OUT, name + AT + '.webp'); Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(p, quality=80 + 4 * (K > 1), method=6); print(name, os.path.getsize(p))
