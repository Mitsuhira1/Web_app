"""ウサギと猟犬の駒(一木彫り)を計算で彫る。models.py と同じ形のファイル(assets/table3d/hound.bin・hare.bin)に書く。
使い方: python3 tools/table3d/carve.py [hound|hare] [--見る 画像.png](要る物は models.py と同じ)
作り方: 体の部分を溶け合わせた形 → 浅い丸のみで一面をすくう(のみの跡) → 口・指の間・耳の中を三角刀でさらう。
単位は盤の 1 マス = 1。前 = +z、上 = +y、底 = y 0。"""
import os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from models import export

class Clay:
    def __init__(s, lo, hi, st):
        s.lo, s.st = np.array(lo, float), st; s.ax = [np.arange(a, b, st) for a, b in zip(lo, hi)]
        s.X, s.Y, s.Z = (g.astype('f4') for g in np.meshgrid(*s.ax, indexing='ij')); s.F = np.full(s.X.shape, 9., 'f4')
    def ell(s, c, r, rot=(0, 0, 0)):
        """楕円の玉。rot = x・y・z の順に回す(度)"""
        x, y, z = s.X - c[0], s.Y - c[1], s.Z - c[2]; a = np.radians(rot)
        c0, s0 = np.cos(-a[2]), np.sin(-a[2]); x, y = x * c0 - y * s0, x * s0 + y * c0
        c0, s0 = np.cos(-a[1]), np.sin(-a[1]); x, z = x * c0 + z * s0, -x * s0 + z * c0
        c0, s0 = np.cos(-a[0]), np.sin(-a[0]); y, z = y * c0 - z * s0, y * s0 + z * c0
        k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2) + 1e-6; k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2) + 1e-6; return k0 * (k0 - 1) / k1
    def cone(s, a, b, ra, rb):
        """両はしの太さが違う丸棒"""
        a, b = np.array(a, 'f4'), np.array(b, 'f4'); d = b - a; t = np.clip(((s.X - a[0]) * d[0] + (s.Y - a[1]) * d[1] + (s.Z - a[2]) * d[2]) / (d @ d + 1e-9), 0, 1)
        return np.sqrt((s.X - a[0] - d[0] * t) ** 2 + (s.Y - a[1] - d[1] * t) ** 2 + (s.Z - a[2] - d[2] * t) ** 2) - (ra + (rb - ra) * t)
    def add(s, f, k=.03): h = np.clip(.5 + .5 * (s.F - f) / k, 0, 1); s.F = s.F + (f - s.F) * h - k * h * (1 - h)
    def cut(s, f, k=.008): f = -f; h = np.clip(.5 - .5 * (s.F - f) / k, 0, 1); s.F = s.F + (f - s.F) * h + k * h * (1 - h)
    def both(s, fn):
        for q in (1, -1): fn(q)
    def gouge(s, R=.2, depth=.005, gap=.052, seed=3, mask=None, flow=(0, -1, -.3), long=.5):
        """丸のみ: 面の上に打った点ごとに、大きい玉で浅くすくう。隣り合った跡の間に稜線が残る。flow = のみを進める向き(跡はその向きに細長い。long が小さいほど長い)"""
        v, f, n, _ = marching_cubes(s.F, 0); g = np.stack([map_coordinates(d, v.T, order=1) for d in np.gradient(s.F)], -1); g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9; p = v * s.st + s.lo
        fl = np.array(flow, float) + np.sin(p[:, [1, 2, 0]] * 17) * .35; T = fl - (fl * g).sum(1, keepdims=True) * g; T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-6
        rng = np.random.default_rng(seed); order = rng.permutation(len(p)); keep = []; cell = {}
        for i in order:
            if mask is not None and not mask(p[i]): continue
            c = tuple((p[i] / gap).astype(int)); near = [q for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for q in cell.get((c[0] + dx, c[1] + dy, c[2] + dz), ())]
            if all((lambda e: e @ e - (1 - long * long) * (e @ T[i]) ** 2)(p[i] - p[q]) > (gap * .74) ** 2 for q in near): keep.append(i); cell.setdefault(c, []).append(i)
        dep = depth * (.6 + .8 * rng.random(len(keep))); S0, C = p[keep], p[keep] + g[keep] * (R - dep)[:, None]; band = np.abs(s.F) < .03; P = np.stack([s.X[band], s.Y[band], s.Z[band]], -1)
        # 自分のまわりの跡だけで削る(くぼんだ所に置いた玉が、となりの足や首まで削らないように)。深さにも限りを付ける
        d, j = cKDTree(S0).query(P, k=10); j = np.minimum(j, len(C) - 1); e = P[:, None] - C[j]; al = ((P[:, None] - S0[j]) * T[keep][j]).sum(2); w = np.where(np.isfinite(d) & (d < gap * 2.2), R - np.sqrt((e ** 2).sum(2) - (1 - long * long) * al ** 2), -9).max(1); f0 = s.F[band]; s.F[band] = np.maximum(f0, np.minimum(w, f0 + depth * 1.6)); return len(keep)
    def done(s, name, faces, view=None):
        F = gaussian_filter(np.maximum(s.F, -s.Y), .7); F[:, 0] = np.maximum(F[:, 0], .01)
        if view: look(F, s, view)
        else: export(name, F, s.lo, s.st, faces)

def look(F, s, out):
    from PIL import Image
    G = np.gradient(gaussian_filter(F, .8)); ims = []; n = 300; half = .36; c = np.array([0, .31, .02])
    for yaw, pitch in ((-.5, 1.0), (.5, 1.0), (1.2, 1.0), (0, .35), (1.57, .1), (2.6, .7)):
        f = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), np.cos(yaw) * np.cos(pitch)]); r = np.array([np.cos(yaw), 0, -np.sin(yaw)]); u = np.cross(f, r)
        a, b = np.meshgrid(np.linspace(-half, half, n), np.linspace(half, -half, n)); base = c + a[..., None] * r + b[..., None] * u + f * .5; hit = np.zeros((n, n), bool); P = np.zeros((n, n, 3))
        for t in np.arange(0, 1.0, .006):
            q = base - f * t; v = map_coordinates(F, ((q - s.lo) / s.st).reshape(-1, 3).T, order=1, cval=1).reshape(n, n); new = (v < 0) & ~hit; P[new] = q[new]; hit |= new
        N = np.stack([map_coordinates(g, ((P - s.lo) / s.st).reshape(-1, 3).T, order=1).reshape(n, n) for g in G], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9
        L = np.array([-.45, .8, -.3]); L /= np.linalg.norm(L); w = np.clip(N @ L, 0, 1) * .75 + .25 * (N[..., 1] * .5 + .5) + .12 * np.clip(N @ f, 0, 1); im = np.where(hit[..., None], np.array([215, 170, 120]) * w[..., None], 245); ims.append(np.clip(im, 0, 255).astype('u1'))
    Image.fromarray(np.vstack([np.hstack(ims[:3]), np.hstack(ims[3:])])).save(out)

def hound(view=None):
    """おすわりの猟犬。鼻先を少し上げ、垂れ耳、前足をそろえる"""
    c = Clay((-.27, -.012, -.33), (.27, .72, .40), .005)
    c.add(c.cone((0, .150, -.080), (0, .335, .030), .138, .108), .01); c.add(c.ell((0, .275, .066), (.088, .125, .078), (-12, 0, 0)), .05); c.add(c.cone((0, .37, .040), (0, .50, .068), .082, .066), .06)
    c.both(lambda q: (c.add(c.cone((q * .060, .27, .088), (q * .066, .060, .128), .044, .029), .035), c.add(c.ell((q * .068, .026, .152), (.039, .031, .056)), .022)))
    c.both(lambda q: (c.add(c.ell((q * .112, .118, -.045), (.060, .108, .122), (8, 0, 0)), .03), c.add(c.ell((q * .124, .024, .062), (.036, .028, .070), (0, q * 10, 0)), .02)))
    pts = [(0, .045, -.19), (.055, .032, -.245), (.125, .030, -.250), (.185, .030, -.205), (.215, .034, -.140)]; r = [.030, .027, .024, .020, .013]
    for i in range(4): c.add(c.cone(pts[i], pts[i + 1], r[i], r[i + 1]), .02)
    n = c.gouge(.15, .0055, .050, 5, lambda p: p[1] > .03 and p[1] < .46, (0, -1, -.6))
    # 頭
    h = Clay.__new__(Clay); h.__dict__.update(c.__dict__); h.F = np.full(c.F.shape, 9., 'f4')
    h.add(h.ell((0, .556, .078), (.086, .076, .092), (-8, 0, 0)), .01); h.add(h.cone((0, .546, .130), (0, .556, .206), .064, .046), .018); h.add(h.ell((0, .520, .155), (.044, .026, .068), (-8, 0, 0)), .016); h.both(lambda q: (h.add(h.ell((q * .038, .606, .124), (.028, .017, .026)), .016), h.add(h.ell((q * .024, .540, .208), (.031, .030, .036)), .016)))
    h.gouge(.13, .0036, .040, 8, None, (0, .2, -1))
    h.both(lambda q: h.cut(h.ell((q * .052, .588, .150), (.016, .015, .016)), .006)); h.both(lambda q: h.cut(h.cone((q * .032, .518, .246), (q * .056, .522, .150), .0045, .0045), .004)); c.add(h.F, .02)
    # 耳: 頭の横から垂れる薄い板。下が広く、外へ少し開く
    e = Clay.__new__(Clay); e.__dict__.update(c.__dict__); e.F = np.full(c.F.shape, 9., 'f4')
    e.both(lambda q: (e.add(e.ell((q * .098, .505, .078), (.0155, .082, .047), (8, 0, q * 14)), .01), e.add(e.ell((q * .074, .585, .070), (.018, .022, .032), (0, 0, q * 40)), .02))); e.gouge(.10, .003, .042, 4); c.add(e.F, .006)
    c.both(lambda q: [c.cut(c.cone((q * (.068 + d), .020, .172), (q * (.068 + d), .046, .200), .0045, .006), .004) for d in (-.013, .013)]); c.done('hound', 7000, view)

def hare(view=None):
    """うずくまった野ウサギ。大きい後ろ足、立てた長い耳"""
    c = Clay((-.27, -.012, -.34), (.27, .74, .36), .005)
    c.add(c.ell((0, .158, -.070), (.138, .150, .178), (-10, 0, 0)), .01); c.add(c.cone((0, .165, .02), (0, .245, .100), .112, .078), .05); c.add(c.ell((0, .215, .125), (.070, .080, .052)), .03)
    c.both(lambda q: (c.add(c.ell((q * .104, .118, -.050), (.066, .108, .124), (18, 0, 0)), .010), c.add(c.ell((q * .116, .027, .036), (.038, .030, .116), (0, q * 5, 0)), .014)))
    c.both(lambda q: (c.add(c.cone((q * .040, .17, .135), (q * .042, .035, .172), .040, .030), .025), c.add(c.ell((q * .044, .024, .186), (.031, .026, .048)), .014)))
    c.gouge(.15, .0055, .050, 6, lambda p: p[1] > .03, (0, -.35, -1)); c.add(c.ell((0, .135, -.250), (.044, .050, .040), (20, 0, 0)), .012)
    h = Clay.__new__(Clay); h.__dict__.update(c.__dict__); h.F = np.full(c.F.shape, 9., 'f4')
    h.add(h.ell((0, .352, .130), (.070, .070, .092), (6, 0, 0)), .01); h.add(h.ell((0, .334, .200), (.045, .042, .046)), .03); h.both(lambda q: h.add(h.ell((q * .036, .322, .170), (.036, .036, .044)), .025)); h.gouge(.13, .0036, .040, 9, None, (0, .2, -1))
    h.both(lambda q: h.cut(h.ell((q * .068, .366, .158), (.016, .017, .018)), .006)); h.cut(h.cone((0, .330, .246), (0, .312, .246), .004, .004), .004); h.both(lambda q: h.cut(h.cone((0, .312, .246), (q * .026, .302, .226), .004, .004), .004)); c.add(h.F, .03)
    e = Clay.__new__(Clay); e.__dict__.update(c.__dict__); e.F = np.full(c.F.shape, 9., 'f4')
    e.both(lambda q: e.add(e.ell((q * .066, .535, .040), (.043, .142, .025), (-24, 0, -q * 13)), .001)); e.both(lambda q: e.cut(e.ell((q * .067, .540, .068), (.026, .112, .024), (-24, 0, -q * 13)), .006)); c.add(e.F, .022)
    c.both(lambda q: c.cut(c.cone((q * .043, .018, .205), (q * .043, .036, .226), .0042, .005), .004)); c.done('hare', 6500, view)

if __name__ == '__main__':
    a = sys.argv[1:]; v = None
    if '--見る' in a: i = a.index('--見る'); v = a[i + 1]; del a[i:i + 2]
    for n in (a or ['hound', 'hare']): globals()[n](v)
