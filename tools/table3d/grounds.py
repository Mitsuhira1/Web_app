# 盤の下の背景(机)の素材。ユーザーの指示「背景が全部木の板なのをやめて」「木の背景に木の盤面はうるさい」(2027-01-02)
# 白黒の絵(端がつながる)を 4 つ作り、色は使う側で掛ける(立体: js/boards/t3-parts.mjs の ground、カード: css/desk.css)
#   linen=麻布  twill=綾織り(ヘリンボーン)  damask=模様を織り出した布(同じ色の濃淡だけ)  hide=革
import os, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
N = 1024; D = os.path.dirname(os.path.abspath(__file__)) + '/../../web/pc-firebase/assets/ground/'; os.makedirs(D, exist_ok=True)
R = np.random.default_rng(11); Y, X = np.mgrid[0:N, 0:N].astype(float); FY, FX = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')
def noise(lo, hi, ax=1, ay=1, p=0.):  # 端がつながるざらつき。lo〜hi = 1 枚の中の波の数。ax, ay = 向きごとの伸び
    f = np.hypot(FX / ax, FY / ay); w = np.exp(-(f / hi) ** 2) * (1 - np.exp(-(f / max(lo, .01)) ** 2)) / np.maximum(f, 1) ** p
    n = np.real(np.fft.ifft2(np.fft.fft2(R.normal(size=(N, N))) * w)); return (n - n.mean()) / n.std()
def save(n, v, mean=.86, lo=.35):
    v = np.clip(v - v.mean() + mean, lo, 1); Image.fromarray((v * 255).round().astype('uint8')).convert('RGB').save(D + n + '.webp', quality=82, method=6); print(n, v.std().round(3), os.path.getsize(D + n + '.webp') // 1024, 'K')
def weave(M, over, ta=.05, slub=.05, diff=0.):  # M = 糸の本数。over(i, j) = 縦糸が上に出る所
    u, v = X / N * M, Y / N * M; u = u + .16 * noise(1, 40, .4, 1); v = v + .16 * noise(1, 40, 1, .4)
    i, j = np.floor(u).astype(int) % M, np.floor(v).astype(int) % M; fu, fv = u % 1 * 2 - 1, v % 1 * 2 - 1; o = over(i, j)
    sv, sh = noise(3, 260, 1, .05), noise(3, 260, .05, 1)  # 糸の太い所・細い所
    a = R.normal(0, ta, M)[i] + slub * sv + .17 * (1 - fu ** 2) ** .6 - .10 * fv ** 2 - .035 * fu + diff / 2
    b = R.normal(0, ta, M)[j] + slub * sh + .17 * (1 - fv ** 2) ** .6 - .10 * fu ** 2 + .035 * fv - diff / 2
    return np.where(o, a, b)
save('linen', weave(192, lambda i, j: (i + j) % 2 == 0, .024, .024) + .006 * noise(2, 12))
B = 32
save('twill', weave(256, lambda i, j: (i * np.where(i // B % 2, 1, -1) + j) % 4 < 2, .012, .022, .13) + .012 * noise(2, 10))
# 織り模様: 葱花(ねぎばな)形の格子と、中の花
S = 512.; P = np.zeros((N, N), bool); L = np.zeros((N, N), bool)
for ox, oy in [(0, 0), (.5, .5)]:
    x = ((X / S - ox + .5) % 1 - .5); y = ((Y / S - oy + .5) % 1 - .5); r = np.hypot(x, y * .84); th = np.arctan2(x, -y)
    w = .25 * (1 + np.cos(2 * np.pi * y)) ** 1 * .96; L |= (np.abs(np.abs(x) - w) < .011) & (np.abs(y) < .5); L |= (np.abs(np.abs(x) - w + .03) < .004) & (np.abs(y) < .43)
    f = .082 + .034 * np.abs(np.cos(th * 4)) ** .6; P |= (r < f) & (r > f - .013) | (r < f - .026) & (r > .034) & (np.abs(np.sin(th * 4)) < .86) | (r < .021)
    for s in (-1, 1):  # 上下にのびる茎と葉
        q = y * s; P |= (np.abs(x) < .0045) & (q > .12) & (q < .31)
        for c, l in [(.155, .085), (.205, .07), (.25, .052)]:
            t = (np.abs(x) - .006) / l; P |= (t > 0) & (t < 1) & (np.abs(q - c - .30 * l * t - .35 * l * t * t) < .017 * np.sin(np.pi * np.clip(t, 0, 1)) ** .7)
        P |= ((x / .018) ** 2 + ((q - .335) / .032) ** 2 < 1)
M = P | L; m = gaussian_filter(M.astype(float), .8, mode='wrap'); save('damask', weave(256, lambda i, j: np.where(M, (i * 3 + j) % 8 > 0, (i * 3 + j) % 8 == 0), .010, .02) + .115 * m + .012 * noise(2, 10))
# 革: 細かいしぼ(大小の粒)と、ゆるい色むら
pts = R.uniform(0, N, (26000, 2)); keep = []; t = cKDTree(pts, boxsize=N); alive = np.ones(len(pts), bool)
for k, q in enumerate(t.query_ball_point(pts, 7.2)):
    if alive[k]: alive[[z for z in q if z > k]] = False
pts = pts[alive]; t = cKDTree(pts, boxsize=N); wx, wy = (X + 2.2 * noise(10, 90)) % N, (Y + 2.2 * noise(10, 90)) % N
d, ix = t.query(np.stack([wx.ravel(), wy.ravel()], 1), k=2); e = (d[:, 1] - d[:, 0]).reshape(N, N); h = gaussian_filter(1 - np.exp(-(e / 2.6) ** 1.3) + .25 * R.uniform(0, 1, len(pts))[ix[:, 0]].reshape(N, N), .9, mode='wrap')
gy = h - np.roll(h, 1, 0); gx = h - np.roll(h, 1, 1); save('hide', .17 * h + .34 * (gy + gx * .6) + .018 * noise(1, 9) + .008 * noise(60, 400))
