#!/usr/bin/env python3
"""スカルの札の下に敷く布(麻の四角い布)の画像を作る。 python3 tools/build_skull_cloth.py [出力フォルダ]
席の色ごとに 1 枚(cloth-0.webp〜cloth-5.webp、440×440。画面では 224px 以下で使う)。
糸 1 本ずつの太さと色のむら、上に出る糸と下にもぐる糸の陰、折り返したふちと縫い目を描く(ぼかし変わり・光沢は使わない)。"""
import sys, os
import numpy as np
from PIL import Image
K = int(os.environ.get('SCALE', 1)); AT = '@2x' if K == 2 else ''   # SCALE=2 で、4K などの細かい画面用の 2 倍の絵(名前に @2x)。模様は同じ

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../web/pc-firebase/assets/skull')
# js/boards/skull-cards.js の COLORS と同じ並び。布は札の裏より暗く、色を抑える
COL = [(124, 78, 54), (72, 90, 118), (96, 80, 108), (118, 68, 80), (76, 100, 86), (122, 100, 62)]
N, P, HEM = 440 * K, 5 * K, 26            # 大きさ・糸の間隔・ふちの折り返しの幅(どれも画素)

def cloth(c, seed):
    rng = np.random.default_rng(seed); k = N // P
    y, x = np.mgrid[0:N, 0:N]
    # 糸ごとの位置のずれ(まっすぐすぎない)と太さ・色のむら
    wob = lambda: np.cumsum(rng.normal(0, .05 / K ** .5, (k, N)), 1)
    def warp(a, along, w):            # a = 糸と直角の向き、along = 糸の向き
        i = np.clip(a // P, 0, k - 1); d = w - w.mean(1, keepdims=True); off = np.clip(d[i, along], -.9, .9) * K
        return i, (a + off) % P / P
    ix, fx = warp(x, y, wob()); iy, fy = warp(y, x, wob())
    slub = lambda: np.clip(np.convolve(rng.normal(0, 1, k * k), np.ones(9) / 9, 'same').reshape(k, k) * .16 + rng.normal(0, .035, (k, 1)), -.12, .16)
    tv, th = slub(), slub()           # [糸, 進んだ所]
    up = (ix + iy) % 2 == 0           # 平織り: 縦糸と横糸が互い違いに上へ出る
    vert = np.sin(np.pi * fx) ** .6 * (.80 + .20 * np.sin(np.pi * fy)); hor = np.sin(np.pi * fy) ** .6 * (.80 + .20 * np.sin(np.pi * fx))
    lum = np.where(up, vert * (1 + tv[ix, iy]), hor * (.93 + th[iy, ix]))
    lum = .62 + .42 * lum
    # ふち: 折り返して二重になった所は少し明るく、段の所に細い影
    e = np.minimum(np.minimum(x, N - 1 - x), np.minimum(y, N - 1 - y)).astype(float) / K
    lum *= np.where(e < HEM, 1.07, 1.0); lum *= np.where((e >= HEM) & (e < HEM + 4), .80 + .05 * (e - HEM), 1.0); lum *= np.where(e < 3, .80 + .06 * e, 1.0)
    img = np.array(c, float)[None, None] * lum[..., None] * (1 + rng.normal(0, .02, (N, N)))[..., None]
    # 縫い目: ふちの内側に沿って、生成りの糸の短い目
    s, a, b = HEM - 9, 13, 7
    for side in range(4):
        p = s + 4
        while p + a < N // K - s:
            q = int((p + rng.normal(0, .7)) * K); o = s * K + int(round(rng.normal(0, .5) * K))
            for j1 in range(a * K):
                for t1 in range(-K, 4 * K):
                    t, j = t1 // K, j1 // K
                    v = .55 if t == 3 else [.86, 1, 1, .88, 0][t + 1] * (.90 + .10 * np.sin(np.pi * (j + .5) / a) + .05 * ((j + t) % 3 == 0))
                    i, m = (o + t1, q + j1) if side < 2 else (q + j1, o + t1)
                    if side % 2: i, m = N - 1 - i, N - 1 - m
                    if 0 <= i < N and 0 <= m < N: img[i, m] = img[i, m] * v if t == 3 else np.array((222, 208, 178)) * v
            p += a + b
    # 角を少し丸く、ふちを糸 1 本分だけ不ぞろいに
    r = 12 * K; dx = np.maximum(r - np.minimum(x, N - 1 - x), 0); dy = np.maximum(r - np.minimum(y, N - 1 - y), 0)
    al = np.clip(r - np.hypot(dx, dy) + .5, 0, 1); al[(dx == 0) | (dy == 0)] = 1
    return Image.fromarray(np.dstack([np.clip(img, 0, 255), al * 255]).astype(np.uint8), 'RGBA')

os.makedirs(OUT, exist_ok=True)
for i, c in enumerate(COL):
    p = os.path.join(OUT, f'cloth-{i}{AT}.webp'); cloth(c, 11 + i).save(p, quality=72, alpha_quality=80, method=6); print(p, os.path.getsize(p))
