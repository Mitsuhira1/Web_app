#!/usr/bin/env python3
"""インカの黄金の盤(遺跡)の画像を作る。 python3 tools/build_ruin.py [出力フォルダ]
ruin.webp = PC(900×560 の 2 倍、道 7×3)、ruin-v.webp = スマホ縦(560×880 の 2 倍、道 5×5 のうち 21 マス)。
多角形の石をすき間なく積んだインカの石積みを、2 色刷りの銅版画のように描く(石ごとの色の差・石の角の丸み・細い線の陰)。
道のマスの位置は js/boards/nine.js の igGeo と同じ。タイル・テント・駒は画面で置く。"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
K = int(os.environ.get('SCALE', 1)); AT = '@2x' if K == 2 else ''   # SCALE=2 で、4K などの細かい画面用の 2 倍の絵(名前に @2x)。模様は同じ

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../web/pc-firebase/assets/incangold')
INK = np.array((78, 62, 46), float)

def soft(rng, h, w, c):
    c *= K
    g = rng.normal(0, 1, (h // c + 3, w // c + 3)); y = np.arange(h) / c; x = np.arange(w) / c; yi, xi = y.astype(int), x.astype(int)
    s = lambda t: t * t * (3 - 2 * t); fy, fx = s(y - yi)[:, None], s(x - xi)[None]
    return (g[yi][:, xi] * (1 - fx) + g[yi][:, xi + 1] * fx) * (1 - fy) + (g[yi + 1][:, xi] * (1 - fx) + g[yi + 1][:, xi + 1] * fx) * fy

def wall(rng, h, w, cw, ch):
    """石積み。返すのは [色のむら, 目地(0〜1), 陰の側, 目地までの距離]"""
    pts = []; cw *= K; ch *= K
    y, r = -ch, 0
    while y < h + ch:
        x = -cw * (1 + .5 * (r % 2)) + rng.uniform(-10, 10) * K
        while x < w + cw: pts.append((x + rng.normal(0, cw * .05), y + rng.normal(0, ch * .11), rng.uniform(.82, 1.22))); x += cw * rng.uniform(.72, 1.3)
        y += ch * rng.uniform(.88, 1.12); r += 1
    P = np.array(pts); yy, xx = np.mgrid[0:h, 0:w].astype(float)
    xx += soft(rng, h, w, 46) * 2.2 * K; yy += soft(rng, h, w, 46) * 2.2 * K
    d1 = np.full((h, w), 1e9); d2 = d1.copy(); idx = np.zeros((h, w), int)
    for i, (px, py, k) in enumerate(P):                                 # 近い石だけを調べる
        x0, x1, y0, y1 = int(max(0, px - cw * 1.7)), int(min(w, px + cw * 1.7)), int(max(0, py - ch * 1.8)), int(min(h, py + ch * 1.8))
        if x1 <= x0 or y1 <= y0: continue
        dx, dy = np.abs(xx[y0:y1, x0:x1] - px) / cw, np.abs(yy[y0:y1, x0:x1] - py) / ch
        d = (dx ** 3.2 + dy ** 3.2) ** (1 / 3.2) / k                     # 四角に近い形
        a, b, c = d1[y0:y1, x0:x1], d2[y0:y1, x0:x1], idx[y0:y1, x0:x1]
        n = d < a; b[:] = np.where(n, a, np.minimum(b, d)); c[n] = i; a[:] = np.where(n, d, a)
    e = (d2 - d1) * min(cw, ch) * .5
    gy, gx = np.gradient(np.minimum(e, 16 * K)); L = np.hypot(gx, gy) + 1e-6
    side = (gx + gy * 1.25) / L                                          # -1 = 右下のふち(陰)、1 = 左上のふち(光)
    return rng.normal(0, 1, len(P))[idx], np.clip(1.9 * K - e, 0, 1), side, e / K

def lay(h, w, draw, k=3):
    im = Image.new('L', (w * k, h * k), 0); draw(ImageDraw.Draw(im), k * K); return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255

def ink(img, m, c=INK): return img * (1 - m[..., None]) + np.array(c, float) * m[..., None]

def ruin(W, H, cells, camp, seed):
    """cells = 道のマスの中心(順番どおり)、camp = 野営地の上の端"""
    rng = np.random.default_rng(seed); w0, h0 = W * 2, H * 2; w, h = w0 * K, h0 * K; yy, xx = np.mgrid[0:h, 0:w] / K if K > 1 else np.mgrid[0:h, 0:w]
    tone, joint, side, e = wall(rng, h, w, 104, 62)
    base = np.array((196, 178, 146), float); img = base * (1 + tone * .034 + soft(rng, h, w, 60) * .018)[..., None]
    band = np.clip(1 - e / 13., 0, 1); hatch = ((xx * .72 - yy) % 6 < 2.4)  # 右下のふちに、斜めの細い線の陰
    img = ink(img, band * np.clip(-side - .15, 0, 1) * (hatch * .40 + .10)); img = ink(img, band * np.clip(side - .2, 0, 1) * .55, (222, 207, 176))
    img = ink(img, joint * .78)
    # 道: 石畳の溝。マスとマスの間もつながっている
    R, S = 57, 50; mask = np.zeros((h, w)); pts = [(x * 2, y * 2) for x, y in cells]
    def road(d, k, r):
        for x, y in pts: d.rounded_rectangle([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], 10 * k, fill=255)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]): d.rectangle([(min(x0, x1) - r) * k, (min(y0, y1) - r) * k, (max(x0, x1) + r) * k, (max(y0, y1) + r) * k], fill=255)
        x, y = pts[0]; d.rectangle([(x - r) * k, y * k, (x + r) * k, (camp * 2 + 6) * k], fill=255)      # 野営地からの入り口
    m = lay(h, w, lambda d, k: road(d, k, 114), 1); rim = lay(h, w, lambda d, k: road(d, k, 119), 1)
    ft, fj, fs, fe = wall(rng, h, w, 66, 66); floor = np.array((158, 140, 112), float) * (1 + ft * .026 + soft(rng, h, w, 50) * .02)[..., None]; floor = ink(floor, fj * .36)
    img = ink(img, rim * .86); img = img * (1 - m[..., None]) + floor * m[..., None]
    sh = np.zeros((h, w)); n = 12 * K                                        # 壁の影が道に落ちる(左と上のふち)
    for i in range(1, n + 1): sh += np.roll(np.roll(1 - m, i, 0), i, 1)
    img = ink(img, np.clip(sh / n, 0, 1) * m * .34)
    # 一番奥(21 マス目)の先に、台形の入り口(インカの戸口)
    # 野営地: 踏み固めた土。ふちは小石、所々に草
    line = camp * 2 + soft(rng, 8, w, 90)[4] * 5; g = np.clip((yy - line) / 2, 0, 1)
    soil = np.array((184, 160, 118), float) * (1 + soft(rng, h, w, 130) * .028 + soft(rng, h, w, 18) * .012)[..., None]
    img = img * (1 - g[..., None]) + soil * g[..., None]; img = ink(img, np.exp(-((yy - line) / 2.2) ** 2) * .7); img = ink(img, np.exp(-np.clip(yy - line, 0, None) / 12) * g * .22)
    def tufts(d, k):
        for _ in range(int(W * (H - camp) / 5200)):
            x, y = rng.uniform(30, w0 - 30), rng.uniform(camp * 2 + 30, h0 - 24)
            if rng.random() < .55:
                for j in range(-3, 4): d.line([x * k, y * k, (x + j * 5) * k, (y - 15 + abs(j) * 3) * k], fill=170, width=2 * k)
            else:
                a, b = rng.uniform(5, 11), rng.uniform(3, 6); d.ellipse([(x - a) * k, (y - b) * k, (x + a) * k, (y + b) * k], outline=150, width=2 * k); d.line([(x - a * .4) * k, (y + b * .3) * k, (x + a * .6) * k, (y + b * .3) * k], fill=110, width=k)
    img = ink(img, lay(h, w, tufts, 2) * .55)
    img *= (1 + rng.normal(0, .014, (h, w)) + soft(rng, h, w, 5) * .010)[..., None]
    ed = np.minimum(np.minimum(xx, w0 - 1 - xx), np.minimum(yy, h0 - 1 - yy)); img = ink(img, np.clip(1 - np.abs(ed - 9) / 1.6, 0, 1) * .7); img = np.where((ed < 8)[..., None], np.array((226, 211, 180)) * (1 + rng.normal(0, .01, (h, w)))[..., None], img)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

snake = lambda cols, x0, y0, px, py, n=21: [(x0 + (i % cols if (i // cols) % 2 == 0 else cols - 1 - i % cols) * px, y0 - (i // cols) * py) for i in range(n)]
os.makedirs(OUT, exist_ok=True)
for name, im in (('ruin', ruin(900, 560, snake(7, 102, 322, 116, 126), 394, 7)), ('ruin-v', ruin(560, 880, snake(5, 64, 578, 108, 128), 650, 8))):
    p = os.path.join(OUT, name + AT + '.webp'); im.save(p, quality=76 + 6 * (K > 1), method=6); print(name, os.path.getsize(p))
