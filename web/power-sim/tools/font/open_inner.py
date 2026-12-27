#!/usr/bin/env python3
"""盤面フォント Power Panel Maru の漢字・かなの、線が集まる所のつぶれを直す(2026-12-27 ユーザーの指摘「このフォントおかしくね」=「束」)。

v2 は内角を半径 42(太字 49)の円で丸めていた。払いと縦線のような鋭い内角では、円が角から大きく離れ、間が黒く埋まる
(「束・東・果・米・来」の下など)。線端・外角の丸みは v2 と同じまま、内角だけを
半径 R_IN 以下、角から円までの深さ DEPTH 以下にして作り直す。英数字・ロシア文字・記号は触らない。

使い方(web/power-sim で。fonttools・brotli が要る):
    python3 tools/font/open_inner.py --noto NotoSansCJK-Regular.ttc と NotoSansCJK-Bold.ttc のあるフォルダ
    python3 tools/font/split_maru.py
読む物: src/PowerPanelMaru-{Regular,Bold}-v2.woff2(add_cyrillic.py の結果) → 作る物: 同 -v3.woff2
"""
import argparse, math, os
from fontTools.ttLib import TTFont
from fontTools.pens.t2CharStringPen import T2CharStringPen
import add_cyrillic as A

R_IN, DEPTH = 20, 7                                   # 1000 単位/em
JP = [(0x3041, 0x30FA), (0x3400, 0x4DBF), (0x4E00, 0x9FFF), (0xF900, 0xFAFF)]

def round_corners(segs, r_out):
    n = len(segs); cut = [0] * n; want = [0] * n; turn = [0] * n; L = [A.length(s) for s in segs]
    for i in range(n):
        a = A.tan_in(segs[i - 1]); b = A.tan_out(segs[i])
        th = math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])
        if abs(th) < A.MIN_TURN: continue
        turn[i] = abs(th)
        r = r_out if th > 0 else min(R_IN, DEPTH / (1 / math.cos(abs(th) / 2) - 1))
        want[i] = r * math.tan(abs(th) / 2)
    for i in range(n):
        if want[i]: cut[i] = min(want[i], A.room(L[i - 1], want[i - 1]), A.room(L[i], want[(i + 1) % n]))
    T = [A.trim(segs[i], cut[i], cut[(i + 1) % n]) for i in range(n)]; out = []
    for i in range(n):
        if cut[i]:
            p, q = T[i - 1][-1], T[i][0]; a = A.tan_in(T[i - 1]); b = A.tan_out(T[i])
            h = 4 / 3 * math.tan(turn[i] / 4) * cut[i] / math.tan(turn[i] / 2)
            out.append((p, (p[0] + a[0] * h, p[1] + a[1] * h), (q[0] - b[0] * h, q[1] - b[1] * h), q))
        out.append(T[i])
    return out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--noto', required=True); o = ap.parse_args()
    for w in A.RADII:
        noto = TTFont(os.path.join(o.noto, 'NotoSansCJK-%s.ttc' % w), fontNumber=0); nc = noto.getBestCmap()
        maru = TTFont(os.path.join(A.SRC, 'PowerPanelMaru-%s-v2.woff2' % w)); mc = maru.getBestCmap()
        k = maru['head'].unitsPerEm / 1000; cff = maru['CFF '].cff; cs = cff.topDictIndex[0].CharStrings; P = lambda p: (round(p[0] * k), round(p[1] * k)); n = 0
        for cp, name in mc.items():
            if cp not in nc or not any(a <= cp <= b for a, b in JP): continue
            adv = maru['hmtx'][name][0]
            if adv != round(noto['hmtx'][nc[cp]][0] * k): print('幅が違う', chr(cp)); continue
            pen = T2CharStringPen(None, None); old = cs[name]; new = [round_corners(c, A.RADII[w][0]) for c in A.contours(noto, cp)]
            for c in new:
                pen.moveTo(P(c[0][0]))
                for s in c: (pen.lineTo if len(s) == 2 else pen.curveTo)(*[P(p) for p in s[1:]])
                pen.closePath()
            t = pen.getCharString(private=old.private, globalSubrs=cff.GlobalSubrs)
            old.decompile(); from fontTools.pens.basePen import NullPen; old.draw(NullPen())
            pw = old.private.nominalWidthX; dw = old.private.defaultWidthX
            if adv != dw: t.program = [adv - pw] + t.program
            if cs.charStringsAreIndexed: cs.charStringsIndex[cs.charStrings[name]] = t
            else: cs.charStrings[name] = t
            maru['hmtx'].metrics[name] = (adv, round(min(p[0] for p in A.samples(new, k)))); n += 1
        out = os.path.join(A.SRC, 'PowerPanelMaru-%s-v3.woff2' % w); maru.flavor = 'woff2'; maru.save(out); print(w, '直した字', n, os.path.getsize(out) // 1024, 'KB')

if __name__ == '__main__': main()
