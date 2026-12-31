#!/usr/bin/env python3
"""6ニムトの札の下に敷く藍の綾織り(デニム)の布を作る。 python3 tools/build_denim.py [出力フォルダ]
mat.webp = PC(720×442 の 2 倍)、mat-v.webp = スマホ縦(536×624 の 2 倍)。綾目・糸のむら・折り返したふちと橙の縫い糸・真ん中の縫い合わせ。
札を置く所の縫い目は画面で描く(js/boards/nine.js の t63Slot)。"""
import sys, os
import numpy as np
from PIL import Image
K = int(os.environ.get('SCALE', 1)); AT = '@2x' if K == 2 else ''   # SCALE=2 で、4K などの細かい画面用の 2 倍の絵(名前に @2x)。模様は同じ

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../web/pc-firebase/assets/take6')
THREAD = np.array((206, 150, 88), float)

def soft(rng, h, w, c, cx=None):
    c *= K; cx = cx or c
    g = rng.normal(0, 1, (h // c + 3, w // cx + 3)); y = np.arange(h) / c; x = np.arange(w) / cx; yi, xi = y.astype(int), x.astype(int)
    s = lambda t: t * t * (3 - 2 * t); fy, fx = s(y - yi)[:, None], s(x - xi)[None]
    return (g[yi][:, xi] * (1 - fx) + g[yi][:, xi + 1] * fx) * (1 - fy) + (g[yi + 1][:, xi] * (1 - fx) + g[yi + 1][:, xi + 1] * fx) * fy

def mat(W, H, seam, seed):
    """seam = ('x' か 'y', 縫い合わせの位置)"""
    rng = np.random.default_rng(seed); w, h = W * 2 * K, H * 2 * K; y, x = np.mgrid[0:h, 0:w]
    P = 4 * K                                                                # 糸の間隔。3 本上・1 本下の綾
    ix, iy = x // P, y // P; fx, fy = (x % P + .5) / P, (y % P + .5) / P
    weft = (ix + iy) % 4 == 0                                            # 白い横糸が見える所
    vt, ht = rng.normal(0, .055, w // P + 1), rng.normal(0, .05, h // P + 1)   # 糸ごとの色のむら
    slub = soft(rng, h, w // P + 1, 90, 90) * .035                           # 縦糸の太さのむら(長い)
    lum = np.sin(np.pi * fx) ** .5 * .22 + .80 + vt[ix] + slub[y, ix]; lum *= .97 + .05 * np.sin(np.pi * fy)
    warp = np.array((74, 94, 119), float) * lum[..., None]
    we = np.array((128, 142, 156), float) * (.86 + .16 * np.sin(np.pi * fy) + ht[iy])[..., None]
    img = np.where(weft[..., None], warp * .42 + we * .58, warp)
    img *= (1 + soft(rng, h, w, 170) * .022 + soft(rng, h, w, 34) * .010 + rng.normal(0, .018, (h, w)))[..., None]
    # ふちと縫い合わせ: 重なった所は少し高く、角がすれて白っぽい
    HEM = 22; e = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)).astype(float) / K
    fray = soft(rng, h, w, 14) * .5 + .5
    def ridge(d, pos):                                                   # d = 段からの距離(+ は低い側)
        nonlocal img
        pale = np.exp(-(d + 2.5) ** 2 / 9) * (.12 + .10 * fray); img = img * (1 - pale[..., None]) + np.array((168, 178, 186)) * pale[..., None]
        img *= (1 - .26 * np.exp(-np.clip(d, 0, None) / 2.6) * (d >= 0))[..., None]
    ridge(e - HEM, 0)
    pale = np.exp(-e / 2.2) * (.20 + .22 * fray); img = img * (1 - pale[..., None]) + np.array((176, 184, 190)) * pale[..., None]
    a, s = seam; s *= 2; q = (x if a == 'x' else y).astype(float) / K; inner = e > HEM
    keep = img.copy(); ridge(q - (s + 11), 0); ridge((s - 11) - q, 0); img = np.where(inner[..., None], img, keep)
    # 縫い糸: 太さ 3、目 13、すき間 5
    def stitch(p0, p1, fixed, horiz):
        p = p0 + 3
        while p + 13 < p1:
            o = int((p + rng.normal(0, .6)) * K); t0 = fixed * K + int(round(rng.normal(0, .35) * K))
            for t1 in range(-K, 5 * K):
                for j1 in range(-K, 14 * K):
                    t, j = t1 // K, j1 // K; i, m = (t0 + t1, o + j1) if horiz else (o + j1, t0 + t1)
                    if not (0 <= i < h and 0 <= m < w): continue
                    if t in (3, 4) or j in (-1, 13): img[i, m] *= .72 if t == 3 else .86
                    elif t >= 0: img[i, m] = THREAD * ([.90, 1.08, .84][t] * (.90 + .12 * np.sin(np.pi * (j + .5) / 13) - .07 * ((j + t) % 4 == 0)))
            p += 18
    k = HEM - 8
    W, H = w // K, h // K
    for f in (k, H - k - 3): stitch(k, W - k, f, True)
    for f in (k, W - k - 3): stitch(k, H - k, f, False)
    for f in (s - 6, s + 3): stitch(HEM + 4, (H if a == 'x' else W) - HEM - 4, f, a == 'y')
    r = 9 * K; dx = np.maximum(r - np.minimum(x, w - 1 - x), 0); dy = np.maximum(r - np.minimum(y, h - 1 - y), 0)
    al = np.clip(r - np.hypot(dx, dy) + .5, 0, 1); al[(dx == 0) | (dy == 0)] = 1
    return Image.fromarray(np.dstack([np.clip(img, 0, 255), al * 255]).astype(np.uint8), 'RGBA')

os.makedirs(OUT, exist_ok=True)
for n, im in (('mat', mat(720, 442, ('x', 428), 5)), ('mat-v', mat(536, 624, ('y', 148), 6))):
    p = os.path.join(OUT, n + AT + '.webp'); im.save(p, quality=70 + 8 * (K > 1), alpha_quality=80, method=6); print(n, os.path.getsize(p))
