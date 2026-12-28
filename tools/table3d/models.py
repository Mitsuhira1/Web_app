"""立体の盤で使う、回して作れない形(チェスのナイトの頭・ビショップの冠)を計算で彫って、小さい形のファイルにする。
出力: web/pc-firebase/assets/table3d/<名前>.bin(頭: uint32 頂点数・面数、float32 原点 3・倍率 1 → int16 位置 → int8 法線 → uint16 面)
使い方: pip install numpy scipy scikit-image fast-simplification のあと  python3 tools/table3d/models.py [knight|bishop]
横から見た輪郭に厚みを付け、たてがみ・目・あご・鼻・口を足し引きして彫る。大きさの単位は 1 マス = 1。"""
import os, sys, struct
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from skimage.draw import polygon2mask
from scipy.ndimage import distance_transform_edt
import fast_simplification
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'pc-firebase', 'assets', 'table3d')

def catmull(P, n=14):
    P = np.array(P, float); out = []; N = len(P)
    for i in range(N):
        a, b, c, d = P[i - 1], P[i], P[(i + 1) % N], P[(i + 2) % N]
        for t in np.arange(n) / n: out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def export(name, F, origin, step, faces):
    """F < 0 が中身。法線は F の傾きから取るので、面を減らしてもなめらかに見える"""
    v, f, _, _ = marching_cubes(F, 0); f = f[:, ::-1]
    v2, f2 = fast_simplification.simplify(v.astype('f4'), f.astype('i4'), target_reduction=max(0, 1 - faces / len(f)))
    g = np.stack([map_coordinates(d, v2.T, order=1) for d in np.gradient(gaussian_filter(F, .8))], -1); g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
    p = v2 * step + np.array(origin); lo, hi = p.min(0), p.max(0); s = (hi - lo).max() / 65534
    # 面の向きを外向きにそろえる
    a, b, c = (p[f2[:, k]] for k in range(3)); flip = (np.cross(b - a, c - a) * g[f2[:, 0]]).sum(1) < 0; f2[flip] = f2[flip][:, ::-1]
    assert len(p) < 65536
    q = np.round((p - lo) / s - 32767).astype('<i2'); n8 = np.round(g * 127).astype('i1')
    raw = struct.pack('<II4f', len(p), len(f2), *lo, s) + q.tobytes() + n8.tobytes(); raw += b'\0' * (-len(raw) % 2) + f2.astype('<u2').tobytes()
    open(os.path.join(OUT, name + '.bin'), 'wb').write(raw); print(name, len(p), len(f2), len(raw), lo, hi)

def knight():
    st = .0045; xs = np.arange(-.40, .52, st); ys = np.arange(.12, 1.24, st); zs = np.arange(-.24, .24 + st, st)
    out = [(.255, .10), (.27, .22), (.30, .315), (.275, .42), (.195, .515), (.118, .595), (.135, .640), (.205, .628), (.275, .585), (.335, .553), (.390, .560), (.425, .605), (.445, .665), (.425, .735),
           (.365, .800), (.280, .880), (.205, .965), (.165, 1.035), (.142, 1.135), (.070, 1.065), (-.035, 1.050), (-.150, .985), (-.245, .870), (-.300, .720), (-.318, .560), (-.300, .400), (-.275, .260), (-.262, .10)]
    C = catmull(out); mask = polygon2mask((len(xs), len(ys)), np.stack([(C[:, 0] - xs[0]) / st, (C[:, 1] - ys[0]) / st], -1))
    s = (distance_transform_edt(mask) - distance_transform_edt(~mask)) * st; s = gaussian_filter(s, 1.2)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    # 厚み: 首は太く、鼻先は細い
    W = np.interp(Y, [.1, .3, .5, .7, .9, 1.1], [.190, .182, .160, .142, .128, .110]); W = W * (1 - .42 * smooth(.12, .44, X)); R = np.interp(Y, [.1, .4, .8, 1.1], [.17, .15, .115, .09])
    T = W * np.sqrt(np.clip(1 - (1 - np.clip(s / R, 0, 1)) ** 2, 0, 1))
    bump = lambda x, y, r, h, p=2.0: h * np.exp(-(((X - x) ** 2 + (Y - y) ** 2) / r ** 2) ** (p / 2))
    # あご(ほお)の丸い張り: 後ろと下は段を付けて、首と分ける
    dj = np.hypot((X - .165) / 1.08, Y - .755); T += .030 * smooth(.128, .100, dj) * smooth(-.02, .03, s); T -= .016 * np.exp(-((dj - .140) / .013) ** 2) * smooth(.30, .20, X) * smooth(.0, .03, s)
    # まゆ・目
    ex, ey = .238, .868; ca, sa = np.cos(-.75), np.sin(-.75); U = (X - ex) * ca + (Y - ey) * sa; V = -(X - ex) * sa + (Y - ey) * ca
    T -= .026 * np.exp(-((U / .046) ** 2 + (V / .026) ** 2) ** 1.4); T += .024 * np.exp(-((U / .056) ** 2 + ((V - .034) / .015) ** 2)); T += .030 * np.exp(-((U / .026) ** 2 + (V / .017) ** 2) ** 1.6)
    # 鼻すじの横のくぼみ・鼻の穴・口
    T -= .012 * np.exp(-(((X - .325) / .055) ** 2 + ((Y - .735) / .035) ** 2)); T += bump(.405, .672, .034, .018); T -= bump(.418, .678, .0145, .034, 2.6)
    mx = np.array([.450, .40, .345, .290]); my = np.array([.606, .620, .638, .660]); dm = np.min([np.hypot(X - a, Y - b) for a, b in zip(np.interp(np.linspace(0, 3, 60), range(4), mx), np.interp(np.linspace(0, 3, 60), range(4), my))], 0); T -= .030 * np.exp(-(dm / .0095) ** 2)
    # たてがみ: 背中側の縁にそって、房が斜めに流れる
    k0, k1 = 20 * 14, 27 * 14; back = C[k0:k1]; al = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(back, axis=0), axis=1))]); d, j = cKDTree(back).query(np.stack([X.ravel(), Y.ravel()], -1)); d = d.reshape(X.shape); u = al[j].reshape(X.shape)
    wid = .125 + .022 * np.sin(u * 46 + 1.2); m = smooth(wid, wid - .022, d) * smooth(.24, .34, Y); ph = (u - d * .85) * 2 * np.pi / .098
    lock = np.abs(np.sin(ph / 2)) ** .55; T += m * (.026 * lock - .006) * smooth(-.004, .03, s)
    T += .006 * m * np.sin(ph * 3)
    # 胸の筋
    T -= .010 * np.exp(-(((X - .10) - (Y - .45) * .55) / .02) ** 2) * smooth(.60, .50, Y) * smooth(.28, .36, Y)
    Z = zs[None, None, :]; F = np.abs(Z) - np.maximum(T, 0)[..., None]; F = np.where((s > 0)[..., None], F, np.maximum(np.abs(Z), 0) - s[..., None] * 1.0)
    # 耳: 真ん中を割って 2 つにし、前に浅いくぼみ
    ear = smooth(1.035, 1.075, Y)[..., None]; F = np.maximum(F, ear * .0 + np.where(Y[..., None] > 1.03, (.020 + (Y[..., None] - 1.03) * .10) * smooth(1.03, 1.06, Y)[..., None] - np.abs(Z), -1))
    F = gaussian_filter(F, .9); F[:, :3] = np.maximum(F[:, :3], .01); export('knight', F, (xs[0], ys[0], zs[0]), st, 9000)

def bishop():
    """冠の部分だけ。斜めの切れ込み"""
    st = .0045; g = np.arange(-.20, .20 + st, st); ys = np.arange(.60, 1.02, st); X, Y, Z = np.meshgrid(g, ys, g, indexing='ij'); r = np.hypot(X, Z)
    R = np.interp(ys, [.60, .64, .68, .73, .78, .83, .88, .92, .955, .975, .985], [.085, .115, .142, .158, .160, .150, .126, .095, .055, .025, 0]); R = gaussian_filter(R, 2.5); F = (r - R[None, :, None]) * .85
    a = np.radians(52); nx, ny = -np.sin(a), np.cos(a); q = (X - .045) * nx + (Y - .845) * ny; F = np.maximum(F, -np.maximum(np.abs(q) - .0165, -(X * np.cos(a) + (Y - .80) * np.sin(a)) - .0))
    F = np.maximum(F, .606 - Y); export('bishop', gaussian_filter(F, .7), (g[0], ys[0], g[0]), st, 5200)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for n in (sys.argv[1:] or ['knight', 'bishop']): globals()[n]()
