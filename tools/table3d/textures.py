"""立体の盤(js/boards/table3d.mjs)で使う素材の絵を作る。出力: web/pc-firebase/assets/table3d/*.webp
使い方(リポジトリのルートで): pip install numpy scipy pillow のあと
  python3 tools/table3d/textures.py            全部
  python3 tools/table3d/textures.py kaya koma  名前を指定
木目は、本物の板の写真(tools/table3d/src/Wood027_2K_Color.jpg = ambientCG「Wood027」、CC0)の導管の筋と、丸太を挽いた形の計算(年輪の半径)から作る。
それ以外は計算で描く(ほかのゲームの素材は使わない)。繰り返しても継ぎ目が出ない(wrap)。*-n は凹凸(法線)。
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

PHOTO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src', 'Wood027_2K_Color.jpg')
def photo(size=1024):
    """本物の板の写真(継ぎ目なし)。木目を縦にして、明るさの平均を 1 にそろえた色と明暗"""
    im = Image.open(PHOTO).convert('RGB').rotate(90, expand=True).resize((size, size), Image.LANCZOS)
    a = np.asarray(im).astype(float) / 255; a /= a.reshape(-1, 3).mean(0); return a, a.mean(-1)

_por = {}
def pores(h, w, shift=(0, 0), k=1.0):
    """写真から取り出した、導管の細い筋(0 のまわりの明暗)。大きい濃淡は除く"""
    if k not in _por: _, l = photo(1024 if k >= 1 else int(1024 * k)); d = l - gaussian_filter(l, (40, 9), mode='wrap'); _por[k] = d / d.std()
    d = _por[k]
    d = np.roll(d, shift, (0, 1)); r = (h // d.shape[0] + 1, w // d.shape[1] + 1); return np.tile(d, r)[:h, :w]

def figure(h, w, scale=1.0):
    """板全体のゆるい濃淡(木目の向きに長い)"""
    return noise(h, w, h / 4, w / 12) * .6 + noise(h, w, h / 9, w / 40) * .4

def rings(h, w, depth, off, count, wob=1.0, dv=.1):
    """丸太を縦に挽いた面の年輪。depth = 芯からの深さ(0 に近いほど山形、大きいほどまっすぐ)、off = 芯の横の位置(板の幅を 1 とする)、count = 板の幅あたりの年輪の数、dv = 深さが板の長さの中で変わる量(幹の曲がり。山形の尖り方)。
    返す物: 晩材の濃さ 0〜1(早材からゆっくり濃くなり、晩材で急に終わる)と、早材の印 0〜1。左右の端は重ねてつなぐ"""
    m = w // 7; W = w + m; x = np.arange(W)[None, :] / w; y = np.arange(h)[:, None] / h
    n = lambda sy, sx: np.pad(noise(h, W, sy, sx), 0)
    sway = gaussian_filter1d(rng.standard_normal(h), h / 6, mode='wrap')[:, None]; cx = off + .012 * wob * sway / sway.std()
    dep = depth + dv * np.sin(2 * np.pi * (y + rng.random()))
    r = np.sqrt((x - cx) ** 2 + dep ** 2) + (n(h / 3.2, w / 9) * .0045 + n(h / 9, w / 26) * .0012) * wob
    lo, hi = r.min(), r.max(); N = int((hi - lo) * count) + 3
    wd = np.clip(1 + .30 * gaussian_filter1d(rng.standard_normal(N), 3) * 2.4 + .22 * rng.standard_normal(N), .35, 2.2); edge = np.concatenate([[0], np.cumsum(wd)]); edge = edge / edge[-1] * (hi - lo) + lo
    idx = np.clip(np.searchsorted(edge, r.ravel(), 'right') - 1, 0, N - 1); f = ((r.ravel() - edge[idx]) / (edge[idx + 1] - edge[idx])).reshape(r.shape)
    amp = np.clip(.72 + .34 * rng.standard_normal(N), .2, 1.4)[idx].reshape(r.shape)
    late = f ** 3.2 * (1 - np.clip((f - .90) / .10, 0, 1)) * amp; early = np.clip(1 - np.abs(f - .10) / .16, 0, 1)
    t = np.linspace(0, 1, m)[None, :]; mix = lambda q: np.concatenate([q[:, w:] * (1 - t) + q[:, :m] * t, q[:, m:w]], 1); return mix(late), mix(early)

def kaya():
    """碁盤・将棋盤の榧。芯から遠い所を挽いた柾目: 細かくまっすぐな年輪がそろって並ぶ"""
    h = w = 1024; late, _ = rings(h, w, .6, 3.4, 84, .32, .012); late = gaussian_filter(late, (3, .7), mode='wrap')
    t = .34 + late * .46 + pores(h, w) * .012 + figure(h, w) * .045 + noise(h, w, 60, .8) * .018
    save('kaya', ramp(t, [(0, '#f1ce92'), (.35, '#e7ba75'), (.7, '#d3a05b'), (1, '#b98647')]))

def tsuge():
    """駒の木(黄楊)。目が詰んで、ほとんど無地。淡い柾目がうっすら"""
    h = w = 512; late, _ = rings(h, w, .5, 2.4, 25, .5, .02); late = gaussian_filter(late, (4, 1.1), mode='wrap')
    t = .30 + late * .20 + figure(h, w) * .05 + noise(h, w, 26, .7) * .022
    save('tsuge', ramp(t, [(0, '#fbe4b4'), (.4, '#f3d294'), (1, '#dcac64')]))

PINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src', 'Wood048_1K_Color.jpg')
_pine = None
def pine():
    """木目のはっきりした本物の板の写真(ambientCG「Wood048」、CC0。木目は横、継ぎ目なし)の明暗。平均 0・標準偏差 1。大きい濃淡は除く"""
    global _pine
    if _pine is None:
        l = np.asarray(Image.open(PINE).convert('L')).astype(float); l = l - gaussian_filter(l, 160, mode='wrap') * .8; _pine = np.clip((l - l.mean()) / l.std(), -2.6, 2.4)
    return _pine

sm = lambda a, b, v: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1))
def slab(N=2048):
    """一枚板の天板(板の継ぎ目・溝は無し。木目は横)。節は絵として描かず、幹の年輪と枝の年輪(どちらも「何年目に育ったか」)を重ねて、平らに切った面を出す。
    生き節 = 幹と年輪がつながり、まわりの木目が大きく乱れ、乾いて放射状に割れる。死に節 = 樹皮の黒い輪に囲まれ、年輪がつながらず、乱れは小さい(割れない)。
    経緯(2026-12-29 ユーザー): 溝のある板 →「床に直置きしてるみたい」→ 節の無い板 →「余計に安っぽい」→「節はもっと凝って。ちゃんと資料調べて」"""
    q = np.random.default_rng(7); S = N / 2048; y, x = np.mgrid[0:N, 0:N].astype(np.float32) / S; M = 2048; wr = lambda d: (d + M / 2) % M - M / 2
    def n1(sig, sd): v = gaussian_filter1d(np.random.default_rng(sd).standard_normal(N), sig * S, mode='wrap'); return (v / v.std())[None, :]
    def n2(sy, sx, sd): g = np.random.default_rng(sd).standard_normal((N // 4, N // 4)); g = gaussian_filter(g, (max(sy * S / 4, .6), max(sx * S / 4, .6)), mode='wrap'); g /= g.std(); return map_coordinates(g, [y * S / 4, x * S / 4], order=1, mode='grid-wrap').astype(np.float32)
    # 幹: 髄(芯)が板の下をうねって通る。髄に近い所は山形の木目、離れると平行な木目
    T = None; W = 16.5
    for yc, d0, da, sd in ((.27, 120, 46, 3), (.76, 165, 62, 5)):
        c = yc * M + 34 * n1(260, sd) + 7 * n1(70, sd + 20); d = np.clip(d0 + da * n1(210, sd + 1) + 9 * n1(60, sd + 40), 26, None); r = np.sqrt(wr(y - c) ** 2 + d ** 2) / W; T = r if T is None else -np.log(np.exp(-T / 1.1) + np.exp(-(r + .6) / 1.1)) * 1.1
    T = T + .62 * n2(70, 420, 60) + .15 * n2(18, 130, 61) + .05 * n2(5, 44, 62)
    # 節: x, y, 芯の半径, 枝の年輪の数, 縦長の比, 傾き, まわりのふくらみ(年), 死に節か
    K = [(470, 560, 40, 9, 1.12, .10, 7.5, 0), (1430, 1545, 47, 11, 1.2, -.14, 8.5, 0), (1130, 330, 27, 7, 1.3, .2, 3.0, 1), (1890, 905, 23, 6, 1.1, 0, 4.6, 0), (205, 1190, 30, 8, 1.4, -.1, 2.8, 1), (905, 985, 9, 3, 1.3, 0, 1.6, 1), (955, 1050, 6, 2, 1.2, 0, 1.0, 1), (1650, 250, 12, 3, 2.6, .05, 1.5, 1), (700, 1830, 14, 4, 1.4, .1, 2.8, 0), (1735, 1975, 8, 3, 1.5, 0, 1.2, 1)]
    psi = np.zeros((N, N), np.float32); core = np.zeros_like(psi); inner = np.zeros_like(psi); bark = np.zeros_like(psi); crack = np.zeros_like(psi); halo = np.zeros_like(psi); tail = np.zeros_like(psi); dip = np.zeros_like(psi); kt = np.zeros_like(psi); rad = np.zeros_like(psi); ray = np.zeros_like(psi); tone = np.zeros_like(psi); KT = [.03, .10, .12, 0, .20, .3, .3, .34, .16, .3]
    for i, (kx, ky, R, n, asp, tl, A, dead) in enumerate(K):
        X0 = wr(x - kx); Y0 = wr(y - ky); lx, ly = min(15 * R, 1000), 8 * R; b = (np.abs(X0) < lx) & (np.abs(Y0) < ly); iy = np.where(b.any(1))[0]; ix = np.where(b.any(0))[0]; I = np.ix_(iy, ix); Xk, Yk = X0[I], Y0[I]; ca, sa = np.cos(tl), np.sin(tl); U = (Xk * ca + Yk * sa) / asp ** .5; Vv = (-Xk * sa + Yk * ca) * asp ** .5 / (asp if asp > 2 else asp ** .5)
        th = np.arctan2(Vv, U); wob = sum(q.normal(0, .075 / k ** 1.25) * np.cos(k * th + q.uniform(0, 6.28)) for k in range(1, 10)); rho = np.hypot(U, Vv) / R; dd = rho * (1 + wob * sm(0, 1, rho)) + .02 * n2(5, 5, 90 + i)[I]; dd = np.maximum(dd, 0); s = np.abs(np.sin(th))
        # 幹のふくらみ: 枝の付け根は早く太る。木目の向きにはくびれ(蝶の形)、遠くは炎のようにとがる
        lobe = dd / (1 + 1.15 * s ** .8) * (1 + .05 * n2(14, 14, 160 + i)[I]); dip[I] += (1 - sm(.55, 1, np.abs(Xk) / lx)) * (1 - sm(.55, 1, np.abs(Yk) / ly)) * (A * np.exp(-(lobe / 1.6) ** 1.25) + .42 * A * np.exp(-(np.abs(U) / (5.2 * R) + np.abs(Vv) / (1.25 * R)) ** 1.15))
        e = .05 if dead else .16; c = 1 - sm(1 - e, 1 + e * .6, dd); core[I] = np.maximum(core[I], c); kt[I] = np.where(dd < 1.25, -n * (1 - np.clip(dd, 0, 1)) ** .92 + (.5 if dead else 0) * c, kt[I]); rad[I] = np.where(c > 0, dd, rad[I]); pn = gaussian_filter(np.random.default_rng(200 + i).standard_normal((64, 720)), (7, 1.3), mode=('nearest', 'wrap')); pn /= pn.std(); ray[I] = np.where(c > 0, map_coordinates(pn, [np.clip(dd * 45, 0, 63), (th / 6.2832 * 720) % 720], order=1, mode='grid-wrap') * np.clip(dd * 1.4, 0, 1), ray[I]); tone[I] = np.where(c > 0, KT[i], tone[I])
        psi[I] += (1 - sm(.55, 1, np.abs(Xk) / lx)) * (1 - sm(.55, 1, np.abs(Yk) / ly)) * -Yk * np.minimum(1, 1.15 / np.maximum(dd, .3) ** 2) * .85  # 繊維は節をよけて流れる
        if dead: w = np.clip(1.5 / R + (.045 + .045 * n2(8, 8, 120 + i)[I]) * (1 if R > 15 else 1.5), .8 / R, .24); jag = .022 * n2(2.2, 2.2, 130 + i)[I]; bark[I] = np.maximum(bark[I], (1 - sm(w * .62, w * .62 + 1.6 / R, np.abs(dd + jag - 1.02))) * (.72 + .28 * sm(-1.2, .3, n2(5, 5, 140 + i)[I])) * sm(-1.75, -1.35, n2(13, 13, 145 + i)[I]))
        halo[I] = np.maximum(halo[I], np.exp(-((dd - 1.42) / .30) ** 2) * (.55 + .45 * s)); tail[I] = np.maximum(tail[I], np.exp(-(np.abs(U) / (3.4 * R)) ** 1.2 - (np.abs(Vv) / (.62 * R)) ** 2) * (1 - c))
        if not dead and R > 16:  # 生き節だけが、乾いて放射状に割れる。いちばん大きい割れは木目の向き
            for j in range(5):
                a = (0 if j == 0 else np.pi if j == 1 else q.uniform(-np.pi, np.pi)) + q.normal(0, .22); ln = R * ((1.12, .72)[j] if j < 2 else q.uniform(.3, .72)); wd = (2.1, 1.5)[j] if j < 2 else q.uniform(.5, .95); u = Xk * np.cos(a) + Yk * np.sin(a); v = -Xk * np.sin(a) + Yk * np.cos(a) + np.interp(u, np.arange(-40, 200), gaussian_filter1d(q.standard_normal(240), 4)) * R * .10; crack[I] = np.maximum(crack[I], np.exp(-(v / (wd * np.clip(1 - u / ln, 0, 1) ** .7 + .12)) ** 2) * (u > -1) * (u < ln))
    T = T - dip; T1 = T + kt
    # 年ごとに幅も濃さもちがう
    ny = 200; cw = np.cumsum(np.clip(q.lognormal(0, .34, ny), .4, 2.1)); cw = cw / cw[-1] * ny; TT = np.interp(T1 + 40, cw, np.arange(ny)); yr = np.floor(TT).astype(int); f = TT - yr; am = np.clip(q.normal(.78, .2, ny + 2), .35, 1.15)
    gy, gx = np.gradient(TT); g = np.hypot(gx, gy); late = f ** 2.1 * (1 - sm(1 - np.clip(1.6 * g, .05, .5), 1, f)) * am[yr]; late = late * (1 - sm(.22, .5, g)) + .3 * sm(.22, .5, g)
    # 繊維・細い脂の筋: 写真の細かさを、流れにそって曲げる
    im = np.asarray(Image.open(PHOTO).convert('L').resize((2048, 2048), Image.LANCZOS)).astype(np.float32); p = im - gaussian_filter(im, (9, 40), mode='wrap'); p /= p.std(); fy = y + psi; fib = map_coordinates(p, [fy, x], order=1, mode='grid-wrap'); hr = np.random.default_rng(300).standard_normal((N, N)).astype(np.float32); hr = gaussian_filter1d(gaussian_filter1d(hr, 13 * S, axis=1, mode='wrap'), .75 * S, axis=0, mode='wrap'); hr /= hr.std(); hair = map_coordinates(hr, [(fy + 60) * S, x * S], order=1, mode='grid-wrap'); fib2 = map_coordinates(p, [fy * .5 + 300, x * .5], order=1, mode='grid-wrap')
    duct = np.zeros((N, N), np.float32); g0 = q.random((N, N)) > .99985; duct = gaussian_filter1d(g0.astype(np.float32), 9 * S, axis=1, mode='wrap'); duct = np.clip(duct / (duct.max() * .5 + 1e-6), 0, 1); duct = map_coordinates(duct, [fy * S, x * S], order=1, mode='grid-wrap') * (1 - core)
    big = n2(120, 380, 70); fine = n2(3, 60, 71)
    t = .25 + late * .30 + hair * .020 * (1 + late) - fib * .022 - fib2 * .018 + big * .022 + fine * .010 + duct * .16 + tail * .10 - halo * .085 + sm(0, 9, 9 - T) * .05
    c = ramp(t, [(0, '#f0d3a3'), (.22, '#ddb681'), (.42, '#c0905a'), (.62, '#99683a'), (.82, '#6b4323'), (1, '#3b2212')])
    red = np.clip(tail * .55 + late * .16, 0, 1)[..., None]; c = c * (1 - red) + c * np.array([1.03, .92, .80]) * red
    kr = .22 + tone + late * .36 + (1 - sm(.03, .17, rad)) * .30 + sm(.6, 1.0, rad) * .22 + n2(12, 12, 80) * .07 + ray * .045 + n2(1.2, 1.2, 81) * .035
    kc = ramp(kr, [(0, '#c98d54'), (.3, '#a9693a'), (.55, '#824a26'), (.8, '#532c17'), (1, '#28150c')]); C = core[..., None]; c = c * (1 - C) + kc * C
    dk = np.clip(bark * .92 + crack * .96, 0, 1)[..., None]; c = c * (1 - dk) + hexc('#24140c') * dk
    h = -late * .32 * (1 - core) + fib * .10 + core * (.35 + .10 * n2(3, 3, 81)) - crack * 3.2 - bark * 1.3 - duct * .4
    return c, h

def oak(): c, h = slab(); save('oak', c ** np.array([1.10, 1.16, 1.22]), 88); normal('oak-n', gaussian_filter(h, .6, mode='wrap'), .42, 80)

def grain(h, w, y0, across=1.4, along=2.6, bend=9, seed=0):
    """縦に長く流れる木目(h×w、上下も左右もつながる)。写真 Wood048 を木目の向きに引きのばす。上下は重ねてつなぐ"""
    q = np.random.default_rng(4000 + seed); m = h // 5; P = pine(); H = h + m; y, x = np.mgrid[0:H, 0:w].astype(float); n = max(1, round(w / across / 1024)); b = gaussian_filter1d(q.standard_normal(H), H / 9); b = b / b.std() * bend
    v = map_coordinates(P, [y0 + (x + b[:, None]) * n * 1024 / w, y / along + seed * 170], order=3, mode='grid-wrap'); t = np.linspace(0, 1, m)[:, None]; t = t * t * (3 - 2 * t)
    return np.concatenate([(v[h:] * (1 - t) + v[:m] * t) / np.sqrt((1 - t) ** 2 + t ** 2), v[m:h]], 0)

def dark(name, mean, gain, band, fig, flip=False, seed=0):
    """濃い木(クルミ・紫檀): 写真(Wood027)の導管の筋と濃淡に、山形の木目(Wood048)をうすく重ねる。木目は縦。band = 縦に長い濃い縞、fig = 山形の木目の強さ"""
    a, l = photo(1024); a = l[..., None] + (a - l[..., None]) * .5; a = a[:, ::-1] if flip else a
    h = w = 1024; b = noise(h, w, h / 1.6, w / 46) * .6 + noise(h, w, h / 2.4, w / 120) * .4; wob = 1 - np.clip(b, 0, 2.2) * band + np.clip(-b, 0, 2) * band * .35
    v = grain(h, w, 200 + seed * 311, 1.0, 2.8, 14, seed)
    c = a ** gain * (wob * (1 + np.clip(v, -2, 2) * fig))[..., None]; c = c / c.reshape(-1, 3).mean(0) * hexc(mean); save(name, c, 88)

def walnut(): dark('walnut', '#74492f', 1.1, .12, .11)
def rosewood(): dark('rosewood', '#5a2418', 1.2, .20, .10, True, 1)
def maple():
    """カエデ。明るく、目が細かい。大きな山形の木目が淡く、ところどころに光の縞(杢)"""
    h = w = 1024; v = grain(h, w, 520, 1.0, 2.6, 10, 3)
    fl = noise(h, w, 9, 46) * np.clip(noise(h, w, 130, 90) * .5 + .3, 0, 1)
    t = .38 - v * .095 - pores(h, w, (300, 500)) * .030 + figure(h, w) * .05 + fl * .022
    save('maple', ramp(t, [(0, '#fae8c4'), (.4, '#efd09c'), (.75, '#dbb078'), (1, '#bd8a52')]), 90)

# ---- 寄せ木の盤のマス(2048×2048 に 4×4 枚。1 枚 512)
def veneer(kind, S, seed, rot=0):
    """S×S の薄板。kind = 木の種類。木目は縦(rot = 90 度ごと)"""
    q = np.random.default_rng(900 + seed); T = 1.42 if kind == 'cherry' else 1.7
    y0, sh = q.integers(0, 1024), q.random(); y, x = np.mgrid[0:S, 0:S].astype(float); P = pine(); bend = np.interp(np.arange(S), np.linspace(0, S, 6), q.normal(0, 9, 6))
    v = map_coordinates(P, [y0 + (x + gaussian_filter1d(bend, 40)[:, None]) / T, sh * 1024 + y / 2.6], order=3, mode='grid-wrap')
    d = pores(1024, 1024, (int(q.integers(0, 900)), int(q.integers(0, 900))))[:S, :S]; big = gaussian_filter(q.standard_normal((64, 64)), (64 / 3, 64 / 9), mode='wrap'); big = np.asarray(Image.fromarray((big / big.std()).astype('float32')).resize((S, S), Image.BICUBIC), float)
    if kind == 'cherry': t = .42 - v * .105 - d * .035 + big * .05; c = ramp(t, [(0, '#e6c096'), (.35, '#cb9a6c'), (.65, '#a8764c'), (1, '#74482c')])
    elif kind == 'maple': t = .32 - v * .06 - d * .022 + big * .04; c = ramp(t, [(0, '#fdeccb'), (.4, '#f1d5a4'), (1, '#c4925c')])
    elif kind == 'ebony': t = .5 - v * .07 - d * .09 + big * .05; c = ramp(t, [(0, '#5a4032'), (.5, '#38251c'), (1, '#1c110c')])
    else: t = .46 - v * .115 - d * .085 + big * .06; c = ramp(t, [(0, '#ae7a52'), (.35, '#865232'), (.65, '#633720'), (1, '#3a1d11')])
    return np.rot90(c, rot // 90)

def poly(S, pts, ss=4):
    im = Image.new('L', (S * ss, S * ss), 0); ImageDraw.Draw(im).polygon([(x * S * ss, y * S * ss) for x, y in pts], fill=255); return np.asarray(im.resize((S, S), Image.LANCZOS), float)[..., None] / 255

def box(S, r):
    y, x = np.mgrid[0:S, 0:S]; d = np.minimum(np.minimum(x, S - 1 - x), np.minimum(y, S - 1 - y)); return np.clip((r * S - d) + .5, 0, 1)[..., None]

def matched(kind, S, seed, gain=.09):
    """4 枚はぎ: 対角線で 4 つに分け、木目を中心へ向ける。となりどうしは、木目の向きで少し明るさが違って見える"""
    a = veneer(kind, S, seed); y, x = (np.mgrid[0:S, 0:S] + .5) / S - .5; m = np.clip((np.abs(y) - np.abs(x)) * S + .5, 0, 1)[..., None]
    a = np.where(np.broadcast_to(y[..., None] < 0, a.shape), a, a[::-1]); b = np.rot90(a, 1).copy(); c = a * m * (1 + gain) + b * (1 - m) * (1 - gain); j = np.exp(-((np.abs(np.abs(y) - np.abs(x)) * S) / 1.1) ** 2)[..., None]; return c * (1 - .30 * j)

def yosegi():
    S = 512; out = np.zeros((S * 4, S * 4, 3)); rim = lambda c, r0, r1, col, seed: c * (1 - box(S, r1) + box(S, r0)) + veneer(col, S, seed) * (box(S, r1) - box(S, r0))
    for i in range(16):
        r, k = divmod(i, 4)
        if r < 2: c = matched('walnut', S, i); c = rim(c, .098, .112, 'maple', 40 + i); c = rim(c, .112, .118, 'ebony', 60 + i); c = c * (1 - box(S, .098)) + veneer('walnut', S, 70 + i, 0) * .80 * box(S, .098)
        elif r == 2 or k < 3: c = veneer('cherry', S, i); c = rim(c, .098, .108, 'ebony', 80 + i); e = veneer('cherry', S, 90 + i, 0) * .86; c = c * (1 - box(S, .098)) + e * box(S, .098)
        else:  # 真ん中のマス: 八つの角の星
            c = veneer('ebony', S, i); c = rim(c, .098, .112, 'maple', 41); c = c * (1 - box(S, .098)) + veneer('walnut', S, 70, 0) * .80 * box(S, .098); C = .5
            for n in range(8):
                L = .355 if n % 2 == 0 else .25; W = .088 if n % 2 == 0 else .062; order = n % 2; a = n * np.pi / 4
            for n in [1, 3, 5, 7, 0, 2, 4, 6]:
                L, W = (.355, .105) if n % 2 == 0 else (.262, .088); a = n * np.pi / 4; f = lambda u, v: (C + np.sin(a) * u + np.cos(a) * v, C - np.cos(a) * u + np.sin(a) * v)
                for sg, col, sd in ((1, 'maple', 50 + n), (-1, 'cherry', 60 + n)):
                    m = poly(S, [f(0, 0), f(W * .98, sg * W * .41), f(L, 0)]); c = c * (1 - m) + veneer(col, S, sd, 90 if n % 4 in (1, 2) else 0) * m
        y, x = np.mgrid[0:S, 0:S]; d = np.minimum(np.minimum(x, S - 1 - x), np.minimum(y, S - 1 - y)); c = c * (1 - .30 * np.exp(-(d / 10.0) ** 2))[..., None]
        out[r * S:(r + 1) * S, k * S:(k + 1) * S] = c
    save('yosegi', out, 88)

def turned(kind, S, seed, deg):
    """木目を deg 度まわした S×S の薄板"""
    v = veneer(kind, S * 2, seed); t = np.deg2rad(deg); y, x = np.mgrid[0:S, 0:S] - S / 2; return np.stack([map_coordinates(v[..., i], [y * np.cos(t) - x * np.sin(t) + S, x * np.cos(t) + y * np.sin(t) + S], order=1, mode='reflect') for i in range(3)], -1)

def hexwood():
    """ヘックスのマス(4×4 枚、1 枚 512。六角は上がとがった向き、マスの間 = 1 が 512/1.17)。上 2 段 = 楓に黒い線、下 2 段 = 桜の 6 枚はぎに楓の線"""
    S = 512; U = 1.17 / S; y, x = (np.mgrid[0:S, 0:S] + .5 - S / 2) * U; out = np.zeros((S * 4, S * 4, 3)); d = np.max([np.abs(x), np.abs(x * .5 + y * .8660254), np.abs(x * .5 - y * .8660254)], 0)  # 辺までの距離(0.5 が辺)
    band = lambda a, b: (np.clip((d - a) / U + .5, 0, 1) * np.clip((b - d) / U + .5, 0, 1))[..., None]; sec = np.floor((np.arctan2(x, -y) + np.pi / 6) / (np.pi / 3)).astype(int) % 6; fr = np.abs(((np.arctan2(x, -y) + np.pi / 6) / (np.pi / 3)) % 1 - .5) * 2; r = np.hypot(x, y) / U
    for i in range(16):
        a, b = divmod(i, 4)
        if a < 2: c = turned('maple', S, i, (0, 60, 120)[i % 3] + 30); m = c.reshape(-1, 3).mean(0); c = (c / m) ** 1.9 * m * np.array([.965, .90, .82]) * [1, .95, .985, .92, 1.02, .97, .94, 1][i]; rim = turned('maple', S, 30 + i, (60, 120, 0)[i % 3] + 30) * np.array([.93, .84, .71]); c = c * (1 - band(.405, 9)) + rim * band(.405, 9); e = turned('ebony', S, 60 + i, 0); c = c * (1 - band(.396, .408)) + e * band(.396, .408)
        else:
            c = np.zeros((S, S, 3))
            for k in range(6): c = np.where((sec == k)[..., None], turned('cherry', S, i * 7 + k, 60 * k + 0) * (1.07 if k % 2 else .86), c)
            c = c * (1 - .30 * np.exp(-((1 - fr) * r * .52 / 1.2) ** 2))[..., None]; rim = turned('walnut', S, 90 + i, 30) * 1.12; c = c * (1 - band(.418, 9)) + rim * band(.418, 9); li = turned('maple', S, 60 + i, 0); c = c * (1 - band(.402, .418)) + li * band(.402, .418)
        out[a * S:(a + 1) * S, b * S:(b + 1) * S] = c * (1 - .35 * np.exp(-((.5 - np.minimum(d, .5)) / .014) ** 2))[..., None]
    save('hexwood', out, 88)

def quarto():
    """クアルトの盤の面(寄せ木)。くぼみ 16 個のまわりは、くるみの輪。そのあいだに残る星形は、桜の明暗 2 色のはぎ合わせ。盤の内のり 4.52(マスの間 1.12)"""
    N = 2048; U = 4.52 / N; y, x = (np.mgrid[0:N, 0:N] + .5) * U - 2.26; f = lambda q: q - (np.clip(np.round(q / 1.12 + 1.5), 0, 3) - 1.5) * 1.12
    a, b = f(x), f(y); r = np.hypot(a, b); g = lambda q: ((q / 1.12 + 2) % 1 - .5) * 1.12  # g = 星の真ん中からの場所
    sx, sy = ((x / 1.12 + .5) % 1 - .5) * 1.12, ((y / 1.12 + .5) % 1 - .5) * 1.12; sx, sy = np.where(np.abs(sx) > .56, 0, sx), np.where(np.abs(sy) > .56, 0, sy)
    W = np.kron(np.ones((2, 2, 1)), np.zeros((1, 1, 3))); big = lambda k, seed, rot=0: np.concatenate([np.concatenate([veneer(k, 1024, seed + i * 2 + j, rot) for j in range(2)], 1) for i in range(2)], 0)
    v, h = big('walnut', 300), big('walnut', 310, 90); m = np.clip((np.abs(b) - np.abs(a)) / U * .7 + .5, 0, 1)[..., None]; ring = v * 1.05 * m + h * .93 * (1 - m)  # 輪も 4 枚はぎ
    lo, hi = big('cherry', 320, 0) * np.array([.80, .67, .58]), big('cherry', 330, 90) * 1.10; th = np.arctan2(sy, sx); k = ((np.floor(th / (np.pi / 4)).astype(int)) % 2)[..., None]; dd = np.abs((th / (np.pi / 4)) % 1 - .5) * 2; star = np.where(k == 1, hi, lo); star = star * (1 - .35 * np.exp(-((1 - dd) * np.hypot(sx, sy) / U / 2.6) ** 2))[..., None]
    e = lambda c, t: np.clip((c - r) / U / t + .5, 0, 1)[..., None]; out = star * (1 - e(.560, 1)) + ring * e(.560, 1); li = big('maple', 340); eb = big('ebony', 350)
    out = out * (1 - (e(.566, 1) - e(.550, 1))) + li * (e(.566, 1) - e(.550, 1)); out = out * (1 - (e(.550, 1) - e(.544, 1))) + eb * (e(.550, 1) - e(.544, 1))
    q = np.minimum(2.26 - np.abs(x), 2.26 - np.abs(y)); out = out * (1 - .35 * np.exp(-(q / .035) ** 2) - .30 * np.exp(-(np.clip(r - .46, 0, None) / .02) ** 2))[..., None]; save('quarto', out, 88)

def endgrain():
    """木口(こぐち)。芯をはずれた年輪の弧と、放射の細い筋"""
    N = 512; y, x = (np.mgrid[0:N, 0:N] + .5) / N; q = np.random.default_rng(77); w = gaussian_filter(q.standard_normal((N, N)), 26); w = w / w.std(); dx, dy = x - .30, y - .24; r = np.hypot(dx, dy) + w * .006; th = np.arctan2(dy, dx)
    ed = np.cumsum(np.clip(1 + q.standard_normal(60) * .38, .4, 2)); ed = np.concatenate([[0], ed]) / ed[34]; i = np.clip(np.searchsorted(ed, r.ravel()) - 1, 0, 59); fr = np.clip((r.ravel() - ed[i]) / (ed[i + 1] - ed[i]), 0, 1).reshape(N, N); late = fr ** 2.6 * (1 - np.clip((fr - .93) / .07, 0, 1)) * np.clip(.8 + q.standard_normal(60) * .3, .3, 1.3)[i].reshape(N, N)
    ray = np.interp(th, np.linspace(-np.pi, np.pi, 2400), gaussian_filter1d(q.standard_normal(2400), 1.2)); por = noise(N, N, 1.1, 1.1); t = .30 + late * .42 + ray * .045 * np.clip(r * 3, 0, 1) + por * .035 + w * .02
    save('endgrain', ramp(t, [(0, '#fdeccb'), (.4, '#efd09c'), (.75, '#d3a468'), (1, '#a97340')]), 88)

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

ALL = dict(kaya=kaya, tsuge=tsuge, oak=oak, walnut=walnut, rosewood=rosewood, maple=maple, yosegi=yosegi, hexwood=hexwood, quarto=quarto, endgrain=endgrain, tatami=tatami, felt=felt, cloth=cloth, leather=leather, slate=slate, ornament=ornament, koma=koma)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for n in (sys.argv[1:] or ALL): ALL[n]()
