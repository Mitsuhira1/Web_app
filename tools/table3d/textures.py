"""立体の盤(js/boards/table3d.mjs)で使う素材の絵を作る。出力: web/pc-firebase/assets/table3d/*.webp
使い方(リポジトリのルートで): pip install numpy scipy pillow のあと
  python3 tools/table3d/textures.py            全部
  python3 tools/table3d/textures.py kaya koma  名前を指定
どれも計算で描く(写真や、ほかのゲームの素材は使わない)。繰り返しても継ぎ目が出ない(wrap)。*-n は凹凸(法線)。
将棋の駒の字は同梱の書体(Yuji Boku。OFL)から作る。字の元のファイルは KOMA_FONT で渡す(無ければ web/pc-firebase/fonts/YujiBoku-Koma.woff2)。"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, distance_transform_edt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'web', 'pc-firebase', 'assets', 'table3d')
rng = np.random.default_rng(20261228)

def noise(h, w, sy, sx):
    n = gaussian_filter(rng.standard_normal((h, w)), (sy, sx), mode='wrap')
    return n / (n.std() + 1e-9)

def hexc(c): return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float) / 255

def ramp(t, stops):
    t = np.clip(t, 0, 1); xs = [s[0] for s in stops]; cs = np.array([hexc(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)

def save(name, rgb, q=88):
    Image.fromarray((np.clip(rgb, 0, 1) * 255 + .5).astype('uint8')).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, method=6)
    print(name, os.path.getsize(os.path.join(OUT, name + '.webp')))

def normal(name, hgt, k, q=90):
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * k; dy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(hgt)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save(name, n * .5 + .5, q)

def straight(h, w, rings, wob=6, fine=1.0, seed_scale=1.0):
    """柾目の板(縦にまっすぐな木目)。t = 0(明るい早材)〜1(濃い晩材)"""
    x = np.arange(w)[None, :] / w; y = np.arange(h)[:, None] / h
    # 年輪の間隔のむら: なめらかな雑音を積み上げて、右端で 1 周する位相にする
    d = 1 + .38 * noise(1, w, 0.01, w / 26)[0] + .22 * noise(1, w, .01, w / 80)[0]
    d = np.clip(d, .25, None); ph = np.cumsum(d); ph = ph / ph[-1] * rings
    warp = noise(h, w, h / 5, w / 7) * wob + noise(h, w, h / 14, w / 22) * wob * .25
    cols = (np.arange(w)[None, :] + warp) % w
    base = np.interp(cols.ravel(), np.arange(w + 1), np.append(ph, rings)).reshape(h, w)
    f = base % 1.0
    late = np.clip(f, 0, 1) ** 2.6 * (1 - np.clip((f - .93) / .07, 0, 1))      # 早材からゆっくり濃くなり、晩材ですっと戻る
    amp = .75 + .35 * np.interp(base.ravel() % rings, np.arange(rings + 1), np.append(a := rng.random(rings), a[0])).reshape(h, w)
    fiber = noise(h, w, 46, .55) * .5 + noise(h, w, 18, .9) * .35 + noise(h, w, 120, 2.2) * .3
    return late * amp, fiber * fine

def figure(h, w, scale=1.0):
    """板全体のゆるい濃淡"""
    return noise(h, w, h / 6, w / 9) * .6 + noise(h, w, h / 16, w / 30) * .4

def kaya():
    h = w = 1024; late, fib = straight(h, w, 34, 5)
    t = .30 + late * .40 + fib * .035 + figure(h, w) * .035
    save('kaya', ramp(t, [(0, '#f0cb8c'), (.35, '#e6b76f'), (.7, '#cf9850'), (1, '#b27c3c')]))

def tsuge():
    """駒の木(黄楊)。細かく、明るい"""
    h = w = 512; late, fib = straight(h, w, 15, 7)
    t = .26 + late * .30 + fib * .03 + figure(h, w) * .05
    save('tsuge', ramp(t, [(0, '#fbe3b0'), (.4, '#f3d08f'), (1, '#d9a75c')]))

def cathedral(h, w, rings, stretch, seed=0):
    """板目(山形の木目)。丸太を芯から外れて縦に挽いた面: 半径 r = sqrt(x² + d²) の等高線"""
    x = (np.arange(w)[None, :] / w - .5) * 2; y = np.arange(h)[:, None] / h
    cx = .22 * gaussian_filter1d(rng.standard_normal(h), h / 6, mode='wrap')[:, None]; cx = cx / (np.abs(cx).max() + 1e-9) * .28
    d = .35 + .25 * np.sin(2 * np.pi * y + rng.random() * 6)
    r = np.sqrt((x - cx) ** 2 + d ** 2) + noise(h, w, h / 9, w / 12) * .012
    f = (r * rings) % 1
    return np.clip(f, 0, 1) ** 2.4 * (1 - np.clip((f - .92) / .08, 0, 1))

def oak():
    """卓の板(明るいナラ。木目は横)。板の継ぎ目あり"""
    H, W = 1024, 2048; out = np.zeros((H, W, 3)); n = 4; ph = H // n; hg = np.zeros((H, W))
    for k in range(n):
        late, fib = straight(W, ph, 11 + k % 3, 9); late, fib = late.T, fib.T
        if k in (1, 3): late = late * .45 + cathedral(W, ph, 15, 1).T * .62
        pores = np.clip(noise(ph, W, .7, 14) - 1.3, 0, 1) * .22
        t = .30 + late * .27 + fib * .05 + pores + figure(ph, W) * .03 + (rng.random() - .5) * .08
        out[k * ph:(k + 1) * ph] = ramp(t, [(0, '#f2d3a0'), (.35, '#e4bb80'), (.7, '#cd9a5c'), (1, '#a87441')])
        e = np.minimum(np.arange(ph), np.arange(ph)[::-1])[:, None]; g = np.clip(1 - e / 2.2, 0, 1)
        out[k * ph:(k + 1) * ph] *= (1 - .55 * g)[..., None]; hg[k * ph:(k + 1) * ph] = -np.clip(1 - e / 5, 0, 1) * 3 - pores * 1.5
    save('oak', out, 86); normal('oak-n', gaussian_filter(hg, .8, mode='wrap'), .5, 82)

def dark(name, stops, rings=22, w=1024, h=1024, lo=.32, k=.42):
    late, fib = straight(h, w, rings, 7); pores = np.clip(noise(h, w, 16, .7) - 1.1, 0, 1.4) * .16
    save(name, ramp(lo + late * k + fib * .06 + pores + figure(h, w) * .06, stops), 86)

def walnut(): dark('walnut', [(0, '#8a5a3a'), (.35, '#6e4328'), (.7, '#512e1a'), (1, '#371d10')])
def rosewood(): dark('rosewood', [(0, '#7a3a26'), (.35, '#5b2618'), (.7, '#40180f'), (1, '#280d08')], 26)
def maple():
    h = w = 1024; late, fib = straight(h, w, 17, 10)
    t = .24 + late * .24 + fib * .035 + figure(h, w) * .05
    save('maple', ramp(t, [(0, '#f7e2b8'), (.4, '#ecca92'), (1, '#c99a5c')]))

def tatami():
    """畳表。細かい横の目と、それを縦に渡る い草。1 枚の絵に 24 目。盤より目立たないように、濃淡は浅く"""
    h = w = 1024; P = h / 24; y = np.arange(h)[:, None]; x = np.arange(w)[None, :]
    nf = 170; fw = w / nf; idx = np.minimum((x // fw).astype(int), nf - 1); fx = (x % fw) / fw
    tone = gaussian_filter1d(rng.standard_normal(nf), 1.0, mode='wrap'); tone /= tone.std()
    wav = noise(h, w, 120, 60) * .05 + noise(h, w, 30, 9) * .03; yb = (y / P + wav) % 1
    ridge = np.sin(np.pi * yb) ** .7; rush = np.sqrt(np.clip(1 - (2 * fx - 1) ** 2, 0, 1)); hgt = ridge * (.80 + .20 * rush)
    t = .42 + .07 * tone[idx] + noise(h, w, 14, 1.4) * .045 + noise(h, w, 3, 2) * .02 + noise(h, w, 130, 130) * .05
    rgb = ramp(t, [(0, '#8c8c58'), (.4, '#a3a26a'), (.75, '#b5b27a'), (1, '#c4bf88')]) * (.80 + .20 * np.clip(hgt * 1.15, 0, 1))[..., None]
    save('tatami', rgb, 84); normal('tatami-n', gaussian_filter(hgt * 9, 1.1, mode='wrap'), .12, 80)

def felt():
    h = w = 512; n = noise(h, w, .8, .8) * .55 + noise(h, w, 2.4, 2.4) * .35 + noise(h, w, 9, 9) * .22
    fib = np.zeros((h, w))
    for a in range(6):
        ang = np.pi * a / 6; g = noise(h, w, .6, 5.5) if a % 2 else noise(h, w, 5.5, .6); fib += np.roll(g, a * 37, 0) * .18
    v = .82 + (n * .05 + fib * .05); save('felt', np.repeat(np.clip(v, 0, 1)[..., None], 3, -1), 80); normal('felt-n', gaussian_filter(n + fib, .7, mode='wrap'), .16, 78)

def cloth():
    """織物の地(平織り)。色は材質で掛ける"""
    h = w = 512; p = 8; y, x = np.mgrid[0:h, 0:w]; ix, iy = x // p, y // p; fx, fy = (x % p + .5) / p * 2 - 1, (y % p + .5) / p * 2 - 1
    over = (ix + iy) % 2 == 0; hx = np.sqrt(np.clip(1 - fy ** 2, 0, 1)) * (1 - .35 * fx ** 2); hy = np.sqrt(np.clip(1 - fx ** 2, 0, 1)) * (1 - .35 * fy ** 2)
    hg = np.where(over, hx, hy); hg = gaussian_filter(hg, .8, mode='wrap')
    tone = np.where(over, rng.standard_normal(h // p)[iy], rng.standard_normal(w // p)[ix]) * .018
    save('cloth', np.repeat((.70 + .24 * hg + tone + noise(h, w, 60, 60) * .012)[..., None], 3, -1), 82); normal('cloth-n', hg * 3, .3, 80)

def leather():
    """革のしぼ"""
    h = w = 512; pts = rng.random((900, 2)) * h; from scipy.spatial import cKDTree
    P = np.concatenate([pts + np.array([a, b]) * h for a in (-1, 0, 1) for b in (-1, 0, 1)]); yy, xx = np.mgrid[0:h, 0:w]
    d, _ = cKDTree(P).query(np.stack([yy.ravel(), xx.ravel()], -1), k=2); e = (d[:, 1] - d[:, 0]).reshape(h, w)
    hg = np.clip(e / 6, 0, 1) ** .6; hg = gaussian_filter(hg, 1.0, mode='wrap')
    save('leather', np.repeat((.74 + .2 * hg + noise(h, w, 40, 40) * .015)[..., None], 3, -1), 80); normal('leather-n', hg * 4, .35, 80)

def slate():
    h = w = 1024; n = noise(h, w, 90, 140) * .5 + noise(h, w, 22, 40) * .3 + noise(h, w, 5, 9) * .16 + noise(h, w, .9, .9) * .10
    vein = np.exp(-(np.abs(noise(h, w, 60, 90) + .25 * noise(h, w, 14, 14)) / .025) ** 1.2) * .20
    save('slate', ramp(.42 + n * .12 + vein * 1.3, [(0, '#2f3b46'), (.4, '#46545f'), (.75, '#61707a'), (1, '#93a0a6')]), 82)

def ornament():
    """クロスの縁の織り模様(金)。横に繰り返す。明るさ = 金糸の濃さ"""
    S = 4; w, h = 512 * S, 192 * S; im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im); L = 6 * S
    for y in (10, 176): d.rectangle([0, y * S, w, (y + 6) * S], fill=255)
    for y in (24, 164): d.rectangle([0, y * S, w, (y + 3) * S], fill=170)
    c = h / 2; n = 4; p = w / n
    for k in range(-1, n + 1):
        x = (k + .5) * p; r = 44 * S
        d.polygon([(x - r, c), (x, c - r), (x + r, c), (x, c + r)], outline=255, width=L)
        r2 = 22 * S; d.polygon([(x - r2, c), (x, c - r2), (x + r2, c), (x, c + r2)], fill=230)
        r3 = 9 * S; d.polygon([(x - r3, c), (x, c - r3), (x + r3, c), (x, c + r3)], fill=0)
        x2 = x + p / 2
        for sx in (-1, 1):
            for sy in (-1, 1):
                d.line([(x2, c), (x2 + sx * 15 * S, c + sy * 16 * S), (x2 + sx * 6 * S, c + sy * 34 * S)], fill=255, width=L, joint='curve')
        d.ellipse([x2 - 8 * S, c - 8 * S, x2 + 8 * S, c + 8 * S], fill=255)
    a = np.asarray(im.resize((512, 192), Image.LANCZOS), float) / 255
    y, x = np.mgrid[0:192, 0:512]; weave = .86 + .14 * np.sin((x + y) * np.pi / 2)  # 斜めの糸の目
    save('ornament', np.repeat((a * weave)[..., None], 3, -1), 86)

def koma():
    """将棋の駒の字。5 列×3 段。R = 字の形、G = 縁からの丸み(漆の盛り上がり)"""
    from fontTools.ttLib import TTFont
    import io
    p = os.environ.get('KOMA_FONT') or os.path.join(ROOT, 'web', 'pc-firebase', 'fonts', 'YujiBoku-Koma.woff2')
    f = TTFont(p); f.flavor = None; buf = io.BytesIO(); f.save(buf); data = buf.getvalue()
    W = ['王将', '玉将', '飛車', '角行', '金将', '銀将', '桂馬', '香車', '歩兵', '竜王', '竜馬', '成銀', '成桂', '成香', 'と']
    C = 384; S = 3; sheet = Image.new('L', (5 * C, 3 * C), 0)
    F = ImageFont.truetype(io.BytesIO(data), 400)
    def glyph(ch):
        im = Image.new('L', (640, 640), 0); ImageDraw.Draw(im).text((120, 60), ch, font=F, fill=255); return im.crop(im.getbbox())
    for i, wd in enumerate(W):
        cell = Image.new('L', (C * S, C * S), 0); n = len(wd)
        # 上の字は駒の肩に合わせて少し小さく、下の字は大きく。字の実の形(余白を除いた四角)を枠に合わせる
        boxes = [(.17, .055, .66, .445), (.125, .505, .75, .455)] if n == 2 else [(.17, .15, .66, .68)]
        for ch, (x, y, w, h) in zip(wd, boxes):
            g = glyph(ch); gw, gh = g.size; k = min(w * C * S / gw * 1.0, h * C * S / gh)
            tw = min(w * C * S, gw * k * 1.2); th = min(h * C * S, gh * k * 1.10)  # すき間の分だけ、少し広げる
            g = g.resize((int(tw), int(th)), Image.LANCZOS); cell.paste(255, (int((x + w / 2) * C * S - tw / 2), int((y + h / 2) * C * S - th / 2)), g)
        cell = cell.filter(ImageFilter.MaxFilter(9))  # 少し太く(小さい画面でも読めるように)
        sheet.paste(cell.resize((C, C), Image.LANCZOS), (i % 5 * C, i // 5 * C))
    a = np.asarray(sheet, float) / 255; dist = distance_transform_edt(a > .5); dome = np.sqrt(np.clip(dist / 11, 0, 1)); dome = gaussian_filter(dome, 1.0)
    save('koma', np.stack([a, dome, a * 0], -1), 94)

ALL = dict(kaya=kaya, tsuge=tsuge, oak=oak, walnut=walnut, rosewood=rosewood, maple=maple, tatami=tatami, felt=felt, cloth=cloth, leather=leather, slate=slate, ornament=ornament, koma=koma)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for n in (sys.argv[1:] or ALL): ALL[n]()
