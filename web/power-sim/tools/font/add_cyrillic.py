#!/usr/bin/env python3
"""盤面フォント Power Panel Maru に、足りないロシア文字を足す(2026-12-22 ユーザーの指示「ロシア語の略号も盤面フォントにそろえて」)。

元のフォントを作った道具は残っていないので、下書き(Noto Sans JP)と今の字の輪郭を比べて、角の丸め方の決まりを読み取った:
- 折れている角だけを円弧に置き換える。半径は 外角 R_OUT・内角 R_IN(1000 単位/em)。曲線の途中のなめらかな所は触らない
- 角から切り取る長さは 半径 × tan(曲がる角 / 2)。ただし、となりの辺の長さの SHORT 倍まで(線端はほぼ半円になる)。
  反対の端の角が使わない分は、こちらの角が使ってよい(斜めの線端)
今ある字(英数字とロシア文字 12 字)をこの決まりで作り直し、今の輪郭と同じになることを確かめてから(--check)足す。

使い方(web/power-sim で。fonttools・brotli が要る):
    python3 tools/font/add_cyrillic.py --noto NotoSansJP-Regular.otf と NotoSansJP-Bold.otf のあるフォルダ [--check]
    python3 tools/font/split_maru.py
下書き: https://github.com/notofonts/noto-cjk の Sans/SubsetOTF/JP/
"""
import argparse, math, os
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.misc.bezierTools import splitCubicAtT, calcCubicArcLength

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
RADII = {'Regular': (74, 42), 'Bold': (90, 49)}      # 外角・内角の半径
SHORT = .487
MIN_TURN = math.radians(15)                           # これより小さい折れは角とみなさない
RUSSIAN = [0x401, 0x451] + list(range(0x410, 0x450))

sub = lambda a, b: (a[0] - b[0], a[1] - b[1])
def unit(v):
    n = math.hypot(*v)
    return (v[0] / n, v[1] / n)

def contours(font, cp):
    gs = font.getGlyphSet(); pen = DecomposingRecordingPen(gs); gs[font.getBestCmap()[cp]].draw(pen)
    out = []; cur = None; start = None; segs = None
    for op, a in pen.value:
        if op == 'moveTo': segs = []; start = cur = a[0]
        elif op == 'lineTo':
            if a[0] != cur: segs.append((cur, a[0]))
            cur = a[0]
        elif op == 'curveTo': segs.append((cur,) + tuple(a)); cur = a[-1]
        elif op in ('closePath', 'endPath'):
            if cur != start: segs.append((cur, start))
            if segs: out.append(segs)
    return out

def length(s):
    return math.dist(*s) if len(s) == 2 else calcCubicArcLength(*s)

def tan_out(s): return unit(next(d for d in (sub(p, s[0]) for p in s[1:]) if math.hypot(*d) > 1e-6))
def tan_in(s): return unit(next(d for d in (sub(s[-1], p) for p in reversed(s[:-1])) if math.hypot(*d) > 1e-6))

def trim(s, a, b):
    """辺 s の始めから a、終わりから b の長さを切り落とす"""
    L = length(s)
    if len(s) == 2:
        u = unit(sub(s[1], s[0]))
        return ((s[0][0] + u[0] * a, s[0][1] + u[1] * a), (s[1][0] - u[0] * b, s[1][1] - u[1] * b))
    def at(d):
        lo, hi = 0., 1.
        for _ in range(40):
            m = (lo + hi) / 2
            if calcCubicArcLength(*splitCubicAtT(*s, m)[0]) < d: lo = m
            else: hi = m
        return (lo + hi) / 2
    t0 = at(a) if a else 0; t1 = at(L - b) if b else 1
    parts = splitCubicAtT(*s, *[t for t in (t0, t1) if 0 < t < 1])
    return parts[1 if t0 > 0 else 0]

def room(L, other):
    """長さ L の辺で、反対の端の角が other だけ使いたい時に、こちらの角が使える長さ"""
    return max(SHORT * L, 2 * SHORT * L - other)

def round_corners(segs, r_out, r_in):
    n = len(segs); cut = [0] * n; want = [0] * n; turn = [0] * n; L = [length(s) for s in segs]
    for i in range(n):                                # i 番目の辺の始めの角
        a = tan_in(segs[i - 1]); b = tan_out(segs[i])
        th = math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])
        if abs(th) < MIN_TURN: continue
        turn[i] = abs(th)
        r = r_out if th > 0 else r_in                 # CFF の輪郭は外側が左回りなので、左へ曲がる角が外角
        want[i] = r * math.tan(abs(th) / 2)
    for i in range(n):
        if want[i]: cut[i] = min(want[i], room(L[i - 1], want[i - 1]), room(L[i], want[(i + 1) % n]))
    T = [trim(segs[i], cut[i], cut[(i + 1) % n]) for i in range(n)]
    out = []
    for i in range(n):
        if cut[i]:
            p, q = T[i - 1][-1], T[i][0]; a = tan_in(T[i - 1]); b = tan_out(T[i])
            h = 4 / 3 * math.tan(turn[i] / 4) * cut[i] / math.tan(turn[i] / 2)
            out.append((p, (p[0] + a[0] * h, p[1] + a[1] * h), (q[0] - b[0] * h, q[1] - b[1] * h), q))
        out.append(T[i])
    return out

def make(noto, cp, w):
    return [round_corners(c, *RADII[w]) for c in contours(noto, cp)]

def samples(cs, k=1):
    pts = []
    for c in cs:
        for s in c:
            n = max(4, int(length(s) * k / 4))
            for j in range(n):
                t = j / n; m = 1 - t
                if len(s) == 2: pts.append(tuple(k * (m * s[0][i] + t * s[1][i]) for i in (0, 1)))
                else: pts.append(tuple(k * (m**3 * s[0][i] + 3 * m * m * t * s[1][i] + 3 * m * t * t * s[2][i] + t**3 * s[3][i]) for i in (0, 1)))
    return pts

def check(noto, maru, w):
    res = []
    for cp in list(range(0x21, 0x7F)) + RUSSIAN:
        if cp not in maru.getBestCmap() or cp not in noto.getBestCmap(): continue
        a = samples(make(noto, cp, w)); b = samples(contours(maru, cp), 1000 / maru['head'].unitsPerEm)
        d = max(max(min(math.dist(p, q) for q in b) for p in a), max(min(math.dist(p, q) for q in a) for p in b))
        res.append((round(d, 1), chr(cp)))
    res.sort(reverse=True)
    print('%s: %d 字。輪郭の離れの最大(1000 単位/em)の大きい順: %s' % (w, len(res), ' '.join('%s=%s' % (c, d) for d, c in res[:16])))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--noto', required=True); ap.add_argument('--check', action='store_true')
    o = ap.parse_args()
    for w in RADII:
        path = os.path.join(SRC, 'PowerPanelMaru-%s-v2.woff2' % w)
        noto = TTFont(os.path.join(o.noto, 'NotoSansJP-%s.otf' % w)); maru = TTFont(path)
        if o.check: check(noto, maru, w); continue
        have = maru.getBestCmap(); add = [c for c in RUSSIAN if c not in have]
        if not add: print(w, '足す字なし'); continue
        k = maru['head'].unitsPerEm / 1000
        cff = maru['CFF '].cff; top = cff.topDictIndex[0]; cs = top.CharStrings
        ref = cs[have[ord('А')]]; order = maru.getGlyphOrder()
        for cp in add:
            name = 'uni%04X' % cp; adv = round(noto['hmtx'][noto.getBestCmap()[cp]][0] * k)
            pen = T2CharStringPen(adv, None, roundTolerance=.01)
            new = make(noto, cp, w); P = lambda p: (p[0] * k, p[1] * k)
            for c in new:
                pen.moveTo(P(c[0][0]))
                for s in c:
                    (pen.lineTo if len(s) == 2 else pen.curveTo)(*[P(p) for p in s[1:]])
                pen.closePath()
            t2 = pen.getCharString(private=ref.private, globalSubrs=cff.GlobalSubrs)
            if hasattr(top, 'FDSelect') and top.FDSelect is not None:
                top.FDSelect.gidArray = list(top.FDSelect.gidArray) + [cs.getItemAndSelector(have[ord('А')])[1]]
            if cs.charStringsAreIndexed:
                cs.charStringsIndex.append(t2); cs.charStrings[name] = len(cs.charStringsIndex) - 1
            else: cs.charStrings[name] = t2
            order.append(name) if name not in order else None
            maru['hmtx'].metrics[name] = (adv, round(min(p[0] for p in samples(new, k))))
            for t in maru['cmap'].tables:
                if t.isUnicode(): t.cmap[cp] = name
        maru.setGlyphOrder(order); top.charset = order; maru['maxp'].numGlyphs = len(order)
        maru['OS/2'].recalcUnicodeRanges(maru)
        maru.save(path); print(w, '足した字', len(add), ''.join(map(chr, add)))

if __name__ == '__main__':
    main()
