"""split.py の試験。声の代わりに、読点の短い間と行の間のある音を作って切る。python3 tools/voice/test_split.py"""
import numpy as np, split
R = split.R; rng = np.random.default_rng(1); ng = 0
def ok(c, m):
    global ng; ng += not c; print(('ok   ' if c else 'NG   ') + m)
def word(t): n = int(t * R); return .2 * np.sin(np.arange(n) * 2 * np.pi * 130 / R) * (.35 + .65 * np.abs(np.sin(np.arange(n) * 2 * np.pi * 3 / R + .5)))
def make(n, gap, comma=.35, noise=2e-4):
    x, at = [np.zeros(int(.3 * R))], []; pos = len(x[0])
    for i in range(n):
        if i: g = np.zeros(int(rng.uniform(*gap) * R)); x.append(g); pos += len(g)
        a = pos
        for k in range(rng.integers(1, 4)):
            if k: g = np.zeros(int(rng.uniform(.6, 1) * comma * R)); x.append(g); pos += len(g)
            w = word(rng.uniform(.25, 1.2)); x.append(w); pos += len(w)
        at.append((a, pos))
    x = np.concatenate(x + [np.zeros(int(.5 * R))]); return (x + rng.normal(0, noise, len(x))).astype(np.float32), at
for n in (1, 2, 13, 25):
    for gap in ((1.0, 1.4), (2.0, 2.6)):
        x, at = make(n, gap); c = split.cut(x, n)
        ok(not isinstance(c, str) and len(c) == n and all(-.12 * R < s - a <= 0 <= e - b < .14 * R for (s, e), (a, b) in zip(c, at)), '%d 行・間 %.1f〜%.1f 秒を、行のとおりに切る' % (n, *gap))
ok(isinstance(split.cut(make(12, (2, 2.5))[0], 13), str), '1 行抜けた録音は切らない'); ok(isinstance(split.cut(make(14, (2, 2.5))[0], 13), str), '1 行多い録音は切らない')
ok(isinstance(split.cut(make(5, (.3, .5))[0], 5), str), '行の間が短い録音は切らない'); ok(isinstance(split.cut(np.zeros(R, np.float32), 1), str), '音の無い録音は切らない')
print('NG %d' % ng if ng else 'すべて ok'); raise SystemExit(bool(ng))
