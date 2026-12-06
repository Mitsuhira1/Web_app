#!/usr/bin/env python3
"""
銘板フォント「Power Panel Meiban(パワーパネル銘板)」を作る。

考え方(彫刻銘板の、丸い刃で彫った細いゴシックに寄せる):
  1. 下書きの書体(Noto Sans JP Light, SIL OFL 1.1)を 1 字ずつ 1000 px/em で描く。
     使うのは線の位置と曲線だけで、角・線端・内角の形は全部作り直す。
  2. 少し太らせる(GROW)→ 外角と線端を丸める(半径 ROUND の円で opening)。
  3. 線が合う内角を丸める(半径 FILLET の円で closing)。ただし埋まる所を 1 つずつ見て、
     線どうしがくっつく・囲みができる・すき間が GAP_MIN より狭くなる所は埋めない。
  3'. 全体を少しぼかして半分の濃さで切り(SMOOTH)、鈍い角度の内角や線端の小さな折れもならす。
     曲線にする時も角を作りにくくする(potrace の ALPHA)。
  4. その形の輪郭を potrace で曲線にし、フォントにする(UFO 原本・OTF・WOFF2)。

使い方:
  python3 build_meiban.py --src NotoSansJP-Light.otf --fallback 予備.otf --chars chars.txt --out out/
  (必要: fonttools brotli numpy scipy pillow ufoLib2、コマンドの potrace)
"""
import argparse, os, re, subprocess, sys, tempfile, json
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

UPM = 1000
ASC, DESC = 880, -120          # 字の枠(CJK の仮想ボディ)
PAD = 120                      # 描く時の余白 [単位]
GAP_MIN = 8                    # 線と線のすき間の下限 [単位]
FILLET = 10                    # 内角の丸み(半径)[単位]
SMOOTH = 4                     # 最後のならし: ぼかして半分の濃さで切る幅 [単位]。鈍い内角・線端の小さな折れを消す
ALPHA = 1.2                    # potrace の角の判定(1.0 より大きいほど角を作らず曲線にする。1.334 で角なし)
SOLID = 44                     # 下書きでこれより太い所がある字(■ など)は塗りの字として扱う

SRC = None
FALLBACK = None


def render(ch, fontpath):
    font = ImageFont.truetype(fontpath, UPM)
    try:
        adv = font.getlength(ch)
    except Exception:
        adv = UPM
    w = int(round(adv)) + 2 * PAD
    h = (ASC - DESC) + 2 * PAD
    im = Image.new('L', (w, h), 0)
    ImageDraw.Draw(im).text((PAD, PAD + ASC), ch, font=font, fill=255, anchor='ls')
    return np.array(im) > 127, adv


def topo(b):
    """つながった線の数と、囲み(穴)の数。"""
    _, n = ndi.label(b, structure=np.ones((3, 3)))
    _, holes = ndi.label(~b)
    return n, holes - 1


def disk_dilate(mask, r):
    return ndi.distance_transform_edt(~mask) <= r


def disk_erode(mask, r):
    return ndi.distance_transform_edt(mask) > r


def accept_local(sh, add, rem, pad=6):
    """add(足す所)・rem(削る所)を、つながった塊ごとに、まわりの線の数・囲み・すき間を変えない時だけ反映する。"""
    out = sh.copy(); rejected = 0
    for cand, put in ((add, True), (rem, False)):
        lab, n = ndi.label(cand, structure=np.ones((3, 3)))
        for i, sl in enumerate(ndi.find_objects(lab), 1):
            y0, y1 = max(sl[0].start - pad, 0), sl[0].stop + pad
            x0, x1 = max(sl[1].start - pad, 0), sl[1].stop + pad
            crop = out[y0:y1, x0:x1]; reg = lab[y0:y1, x0:x1] == i
            new = (crop | reg) if put else (crop & ~reg)
            if topo(new) == topo(crop) and topo(disk_dilate(new, GAP_MIN / 2)) == topo(disk_dilate(crop, GAP_MIN / 2)):
                out[y0:y1, x0:x1] = new
            else:
                rejected += 1
    return out, rejected


GROW = 5                       # 下書き(Light, 線幅 約 44)を太らせる量 [単位] → 線幅 約 54
ROUND = 16                     # 外角・線端の丸み(半径)[単位]。線幅の 3 割ほど(丸くしすぎない)


def make_glyph(args):
    """下書きの線の位置と曲線はそのままに、輪郭を起こし直す:
       太らせる → 外角と線端を丸める(opening) → 内角を丸める(closing)。
       内角の埋めは、その場のつながりとすき間を変えない所だけ足す。"""
    ch, fontpath = args
    img, adv = render(ch, fontpath)
    if not img.any():
        return ch, adv, None, {}
    info = {}
    solid = ndi.distance_transform_edt(img).max() > SOLID
    grow = GROW
    base = disk_dilate(img, grow)
    base = disk_dilate(disk_erode(base, ROUND), ROUND)                 # 外角・線端
    # 内角: 丸みで埋まる所を 1 つずつ見て、その場のつながりを変えない所(=角の埋め)だけ足す。
    #       すき間を橋渡しする所(線がくっつく・囲みができる)は足さない。
    fil = FILLET
    add = disk_erode(disk_dilate(base, fil), fil) & ~base
    sh, rejected = accept_local(base, add, np.zeros_like(base))
    info['rejected'] = rejected
    # 最後のならし: 足す所・削る所を 1 つずつ見て、その場の線のつながり・囲み・すき間が変わらない所だけ使う
    t = ndi.gaussian_filter(sh.astype(np.float32), SMOOTH) > 0.5
    sh, info['smooth_rejected'] = accept_local(sh, t & ~sh, sh & ~t)
    info.update(grow=grow, fillet=fil, solid=bool(solid))
    return ch, adv, sh, info


PATH_RE = re.compile(r'([MmLlCcZz])|(-?\d+(?:\.\d+)?)')


def trace(shape):
    """potrace で輪郭を曲線にする。戻り値: [ [('M',(x,y)), ('L',(x,y)), ('C',(x1,y1,x2,y2,x,y)), ...], ... ]  (フォント単位)"""
    h, w = shape.shape
    with tempfile.TemporaryDirectory() as td:
        pbm = os.path.join(td, 'g.pbm'); svg = os.path.join(td, 'g.svg')
        Image.fromarray((~shape).astype(np.uint8) * 255).convert('1').save(pbm)
        subprocess.run(['potrace', pbm, '-s', '-o', svg, '-t', '8', '-a', str(ALPHA), '-O', '0.4', '-u', '10', '--flat'], check=True)
        s = open(svg).read()
    d = ' '.join(re.findall(r' d="([^"]+)"', s))
    toks = PATH_RE.findall(d)
    contours = []; cur = None; x = y = 0.0; cmd = None; nums = []

    def emit(c, vals):
        nonlocal x, y, cur
        if c in 'Mm':
            if c == 'm' and cur is not None: x += vals[0]; y += vals[1]
            elif c == 'm': x, y = vals
            else: x, y = vals
            cur = [('M', (x, y))]; contours.append(cur)
        elif c in 'Ll':
            if c == 'l': x += vals[0]; y += vals[1]
            else: x, y = vals
            cur.append(('L', (x, y)))
        elif c in 'Cc':
            if c == 'c':
                p = (x + vals[0], y + vals[1], x + vals[2], y + vals[3], x + vals[4], y + vals[5])
            else:
                p = tuple(vals)
            x, y = p[4], p[5]; cur.append(('C', p))
    need = {'M': 2, 'm': 2, 'L': 2, 'l': 2, 'C': 6, 'c': 6}
    for c, n in toks:
        if c:
            if c in 'Zz':
                cmd = None; continue
            cmd = c; nums = []
        else:
            nums.append(float(n))
            if cmd and len(nums) == need[cmd]:
                emit(cmd, nums); nums = []
                if cmd == 'M': cmd = 'L'
                if cmd == 'm': cmd = 'l'
    # potrace の座標(0.1px、下が 0)→ フォント単位(左の余白・基準線を引く)
    out = []
    for cnt in contours:
        def T(px, py):
            X = px / 10.0 - PAD
            Y = py / 10.0 - (h - (PAD + ASC))   # 画像の下端から基準線まで
            return (round(X), round(Y))
        seg = []
        for op, p in cnt:
            if op == 'C':
                seg.append(('C', T(p[0], p[1]) + T(p[2], p[3]) + T(p[4], p[5])))
            else:
                seg.append((op, T(*p)))
        out.append(seg)
    return out


def gname(ch):
    cp = ord(ch)
    if ch == ' ': return 'space'
    return 'uni%04X' % cp if cp <= 0xFFFF else 'u%05X' % cp


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--fallback', help='下書きに無い字を取る書体 (OFL)')
    ap.add_argument('--chars', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--jobs', type=int, default=os.cpu_count())
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    from fontTools.ttLib import TTFont
    chars = sorted(set(open(a.chars, encoding='utf-8').read()) - set('\n\r\t'))
    cm = TTFont(a.src).getBestCmap()
    cmf = TTFont(a.fallback).getBestCmap() if a.fallback else {}
    jobs = []
    for c in chars:
        if ord(c) in cm: jobs.append((c, a.src))
        elif ord(c) in cmf: jobs.append((c, a.fallback))
        else: print('no glyph:', repr(c), file=sys.stderr)
    glyphs = {}; report = {}
    with Pool(a.jobs) as pool:
        for ch, adv, shape, info in pool.imap_unordered(make_glyph, jobs, chunksize=4):
            glyphs[ch] = (adv, trace(shape) if shape is not None else [])
            report[ch] = info
    build(glyphs, a.out)
    json.dump(report, open(os.path.join(a.out, 'report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    less = {c: i['rejected'] for c, i in report.items() if i and i.get('rejected')}
    print('glyphs', len(glyphs), 'adjusted', len(less), json.dumps(less, ensure_ascii=False)[:400])


def build(glyphs, out):
    import ufoLib2
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.t2CharStringPen import T2CharStringPen
    from fontTools.pens.recordingPen import RecordingPen
    order = ['.notdef'] + [gname(c) for c in sorted(glyphs)]
    # ---- UFO (編集できる原本)
    ufo = ufoLib2.Font()
    ufo.info.familyName = 'Power Panel Meiban'; ufo.info.styleName = 'Regular'
    ufo.info.unitsPerEm = UPM; ufo.info.ascender = ASC; ufo.info.descender = DESC
    ufo.info.openTypeOS2TypoAscender = ASC; ufo.info.openTypeOS2TypoDescender = DESC; ufo.info.openTypeOS2TypoLineGap = 0
    ufo.info.openTypeHheaAscender = ASC; ufo.info.openTypeHheaDescender = DESC; ufo.info.openTypeHheaLineGap = 0
    ufo.info.openTypeOS2WinAscent = ASC; ufo.info.openTypeOS2WinDescent = -DESC
    ufo.info.copyright = COPYRIGHT; ufo.info.openTypeNameLicense = 'SIL Open Font License 1.1'
    ufo.info.openTypeNameLicenseURL = 'https://openfontlicense.org'
    ufo.info.versionMajor = 1; ufo.info.versionMinor = 0
    nd = ufo.newGlyph('.notdef'); nd.width = 500
    charstrings = {}; metrics = {}; cmap = {}
    p = T2CharStringPen(500, None); _notdef(p); charstrings['.notdef'] = p.getCharString(); metrics['.notdef'] = (500, 50)
    _notdef(nd.getPen())
    for ch in sorted(glyphs):
        adv, contours = glyphs[ch]; n = gname(ch); adv = int(round(adv))
        g = ufo.newGlyph(n); g.width = adv; g.unicodes = [ord(ch)]
        draw(contours, g.getPen())
        rp = RecordingPen(); draw(contours, rp)
        pen = T2CharStringPen(adv, None); rp.replay(pen)
        charstrings[n] = pen.getCharString()
        xs = [pt[0] for c in contours for op, pts in c for pt in zip(pts[0::2], pts[1::2])]
        metrics[n] = (adv, min(xs) if xs else 0)
        cmap[ord(ch)] = n
    ufo.save(os.path.join(out, 'PowerPanelMeiban-Regular.ufo'), overwrite=True)
    # ---- OTF (CFF)
    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupCFF('PowerPanelMeiban-Regular', {'FullName': 'Power Panel Meiban Regular'}, charstrings, {})
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASC, descent=DESC, lineGap=0)
    fb.setupNameTable({
        'familyName': 'Power Panel Meiban', 'styleName': 'Regular', 'uniqueFontIdentifier': 'PowerPanelMeiban-Regular-1.000',
        'fullName': 'Power Panel Meiban Regular', 'psName': 'PowerPanelMeiban-Regular', 'version': 'Version 1.000',
        'copyright': COPYRIGHT, 'licenseDescription': 'This Font Software is licensed under the SIL Open Font License, Version 1.1.',
        'licenseInfoURL': 'https://openfontlicense.org'})
    fb.setupOS2(version=4, sTypoAscender=ASC, sTypoDescender=DESC, sTypoLineGap=0, usWinAscent=ASC, usWinDescent=-DESC,
                fsSelection=0x40 | 0x80, achVendID='NONE', ulCodePageRange1=(1 << 17) | 1)
    fb.setupPost()
    fb.font['name'].setName('パワーパネル銘板', 1, 3, 1, 0x411)
    fb.font['name'].setName('パワーパネル銘板 Regular', 4, 3, 1, 0x411)
    fb.save(os.path.join(out, 'PowerPanelMeiban-Regular.otf'))
    from fontTools.ttLib import TTFont
    f = TTFont(os.path.join(out, 'PowerPanelMeiban-Regular.otf')); f.flavor = 'woff2'
    f.save(os.path.join(out, 'PowerPanelMeiban-Regular-v1.woff2'))


def _notdef(pen):
    pen.moveTo((50, 0)); pen.lineTo((450, 0)); pen.lineTo((450, 700)); pen.lineTo((50, 700)); pen.closePath()
    pen.moveTo((100, 50)); pen.lineTo((100, 650)); pen.lineTo((400, 650)); pen.lineTo((400, 50)); pen.closePath()


def draw(contours, pen):
    for c in contours:
        for op, p in c:
            if op == 'M': pen.moveTo(p)
            elif op == 'L': pen.lineTo(p)
            else: pen.curveTo(p[0:2], p[2:4], p[4:6])
        pen.closePath()


COPYRIGHT = ('Power Panel Meiban: glyph outlines redrawn 2026 for the power-sim web app (centerlines traced from '
             'Noto Sans JP Light © 2014-2021 Adobe, SIL OFL 1.1).')

if __name__ == '__main__':
    main()
