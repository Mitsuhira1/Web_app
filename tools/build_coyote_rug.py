#!/usr/bin/env python3
"""コヨーテの敷物(毛織物)の画像を作る。 python3 tools/build_coyote_rug.py [出力フォルダ]
織物は、縦糸と横糸の 1 目ずつに色を決め、1 本ごとの色むらと、目の凹凸の陰を付けて描く(ぼかし・光沢・グラデーションは使わない)。
PC・横向き用 rug.webp(776×544 の 2 倍)、スマホ縦用 rug-v.webp(532×860 の 2 倍)。"""
import sys, os
import numpy as np
from PIL import Image
K = int(os.environ.get('SCALE', 1)); AT = '@2x' if K == 2 else ''   # SCALE=2 で、4K などの細かい画面用の 2 倍の絵(名前に @2x)。模様は同じ

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../web/pc-firebase/assets/coyote')
C = dict(field=(50, 66, 82), brick=(150, 74, 52), cream=(222, 205, 172), char=(58, 48, 43), ochre=(196, 146, 66), teal=(70, 100, 98), deep=(38, 50, 64))

def rug(length, width, seed=7):
    """length 方向の両端に帯がある織物。画素は 2 倍。戻り値は RGBA"""
    rng = np.random.default_rng(seed)
    length *= K; width *= K
    A, B = 5 * K, 4 * K                       # 横糸 1 本の太さ(長さ方向)・縦糸の間隔(幅方向)
    fr = 26 * K                           # 房の長さ
    nl, nw = (length - fr * 2) // A, width // B
    col = np.empty((nl, nw, 3), float); col[:] = C['field']
    v = np.arange(nw)
    def band(i, name):
        for k in (i, nl - 1 - i): col[k] = C[name]
    i = 0
    for name, n in (('char', 2), ('brick', 5), ('cream', 1), ('char', 1)):
        for _ in range(n): band(i, name); i += 1
    # 段々の菱形(1 目ずつ階段になる。織物の柄はこの形にしかならない)
    P = 36; H = 15; mid = (nw / 2) % P
    for r in range(H):
        d = np.abs(((v - mid + P / 2) % P) - P / 2) // 2 * 2          # 菱形の中心からの距離(2 目ごとの段)
        e = abs(r - H // 2)
        s = d / 2 + e * 1.0
        row = np.empty((nw, 3), float); row[:] = C['brick']
        row[s <= 7.2] = C['cream']; row[s <= 5.8] = C['char']; row[s <= 4.2] = C['ochre']; row[s <= 1.4] = C['brick']
        for k in (i, nl - 1 - i): col[k] = row
        i += 1
    for name, n in (('char', 1), ('cream', 1), ('brick', 2), ('field', 2), ('brick', 1)):
        for _ in range(n): band(i, name); i += 1
    # 真ん中の大きい段々の菱形(宣言の吹き出しが乗る所)。2 目×3 段ずつの階段
    R = nl // 2; e = np.abs(np.arange(nl) - (nl - 1) / 2) // (3 * K); q = np.abs(v - (nw - 1) / 2) // (4 * K); T = 23
    for k in range(R - T * 3 * K, R + T * 3 * K):
        t = e[k] + q; row = col[k]
        for lim, name in ((T, 'cream'), (T - 1, 'brick'), (T - 4, 'ochre'), (T - 5, 'deep')): row[t < lim] = C[name]
    # 横糸 1 本ごとの染めむら + 1 目ごとのわずかな差
    # 手で紡いだ糸は、色が少しずつ変わりながら続く
    walk = np.cumsum(rng.normal(0, .012, nl)); walk -= np.convolve(walk, np.ones(31) / 31, 'same')
    tone = 1 + walk[:, None] + rng.normal(0, .022, (nl, 1)) + rng.normal(0, .028, (nl, nw))
    col = col * tone[..., None]
    img = np.repeat(np.repeat(col, A, 0), B, 1)
    h, w = img.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    # 目の凹凸: 縦糸の上に出る目が 1 段ごとに互い違い
    up = ((x // B + y // A) % 2).astype(float)
    ry = (y % A + .5) / A; rx = (x % B + .5) / B
    relief = .80 + .20 * np.sin(np.pi * ry) ** .7 + .05 * up * np.sin(np.pi * rx) - .035 * (1 - up)
    img = img * relief[..., None] * (1 + rng.normal(0, .02, (h, w)))[..., None]
    out = np.zeros((length, width, 4), np.uint8)
    out[fr:fr + h, :w, :3] = np.clip(img, 0, 255); out[fr:fr + h, :w, 3] = 255
    # 房: 縦糸を 3 本ずつ結んだ物
    for x0 in range(4 * K, w - 8 * K, 12 * K):
        for end in (0, 1):
            ln = fr - rng.integers(1, 7) * K; lean = rng.normal(0, .12)
            for j in range(ln):
                yy = fr - 1 - j if end == 0 else fr + h + j
                cx = x0 + 3 * K + lean * j; t = (3 if j < 5 * K else 2.4) * K
                for xx in range(int(cx - t), int(cx + t) + 1):
                    if 0 <= xx < w and 0 <= yy < length:
                        s = (.92 if j < 5 * K else 1.0) * (1 - .10 * abs(xx - cx) / t) * (1 + rng.normal(0, .05))
                        out[yy, xx, :3] = np.clip(np.array(C['cream']) * .95 * s, 0, 255); out[yy, xx, 3] = 255
    return out

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    a = rug(1552, 1088); Image.fromarray(np.transpose(a, (1, 0, 2)), 'RGBA').save(os.path.join(OUT, f'rug{AT}.webp'), quality=82, method=6)
    b = rug(1720, 1064, 11); Image.fromarray(b, 'RGBA').save(os.path.join(OUT, f'rug-v{AT}.webp'), quality=82, method=6)
    for f in (f'rug{AT}.webp', f'rug-v{AT}.webp'): print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
