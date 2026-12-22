#!/usr/bin/env python3
"""アプリの字に足りない字を足す。
  npm pack @fontsource/zen-maru-gothic @fontsource/zen-kaku-gothic-new @fontsource/yuji-boku @fontsource/bevan(どれも OFL)を展開したフォルダを渡す:
  python3 tools/build_extra_fonts.py <展開したフォルダ(中に zen-maru-gothic/ などのフォルダ)>
もとの ZenMaruGothic-Medium/Bold は 1347 字だけで、画面で使う漢字など 400 字余りが無く、その字だけ別の書体に置き換わって混ざっていた(2026-12-22)。
もとのファイルはそのままで、残りの字(名前・チャットで打つ字も含め、Black と同じ範囲)を -Extra に入れ、unicode-range で要る時だけ読む。
出力: web/pc-firebase/fonts/*-Extra.woff2・*-Sign.woff2(記号)と css/fonts-extra.css。新しい字を使ったら動かし直す。"""
import os, sys, glob, tempfile
from fontTools import subset, merge
from fontTools.ttLib import TTFont
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'pc-firebase', 'fonts')
cmap = lambda p: set(TTFont(p).getBestCmap())
def run(src, out, codes):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.notdef_outline = True
    f = subset.load_font(src, o); s = subset.Subsetter(o); s.populate(unicodes=codes); s.subset(f); subset.save_font(f, os.path.join(OUT, out), o)
    print(out, os.path.getsize(os.path.join(OUT, out)) // 1024, 'KB', len(codes), '字')
def ranges(codes):
    r = []
    for c in sorted(codes):
        if r and c == r[-1][1] + 1: r[-1][1] = c
        else: r.append([c, c])
    return ','.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in r)
black = cmap(os.path.join(OUT, 'ZenMaruGothic-Black.woff2'))
app = set()
for p in glob.glob(os.path.join(OUT, '..', 'js', '**', '*.*js'), recursive=True) + glob.glob(os.path.join(OUT, '..', 'core', '**', '*.mjs'), recursive=True):
    app |= {ord(c) for c in open(p, encoding='utf-8').read() if ord(c) > 0x7f}
have = cmap(os.path.join(OUT, 'ZenMaruGothic-Medium.woff2')) & cmap(os.path.join(OUT, 'ZenMaruGothic-Bold.woff2'))
css = ['/* 足りない字を足す書体(すべて SIL Open Font License 1.1)。tools/build_extra_fonts.py が書き出す。手で直さない。\n   もとの書体に無い字だけを、要る時に読む(unicode-range)。app.css より先に読む */']
def face(family, weight, file, codes): css.append(f'@font-face{{font-family:"{family}";font-weight:{weight};src:url(../fonts/{file}) format("woff2");font-display:swap;unicode-range:{ranges(codes)}}}')
def pieces(pkg, w):
    """記号は、番号の付いた小さいファイルに分かれて入っている"""
    return [(p, cmap(p)) for p in glob.glob(f'{SRC}/{pkg}/files/{pkg}-*-{w}-normal.woff2') if '-japanese-' not in p]
def add(family, pkg, weights, base_files, text, tag):
    for w, base_file in zip(weights, base_files):
        base = cmap(os.path.join(OUT, base_file)); src = f'{SRC}/{pkg}/files/{pkg}-japanese-{w}-normal.woff2'; jp = cmap(src)
        want = (text - base) & jp; name = base_file.replace('.woff2', '')
        if want: run(src, f'{name}-Extra.woff2', want); face(family, w, f'{name}-Extra.woff2', want)
        rest = text - base - want; fonts = []
        for p, c in pieces(pkg, w):
            hit = rest & c
            if not hit: continue
            rest -= hit; o = subset.Options(); o.layout_features = []; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'BASE', 'vhea', 'vmtx', 'VORG', 'gasp', 'STAT', 'DSIG']
            f = subset.load_font(p, o); f.flavor = None; q = subset.Subsetter(o); q.populate(unicodes=hit); q.subset(f); t = tempfile.mktemp('.ttf'); f.save(t); fonts.append((t, hit))
        if fonts:
            m = merge.Merger().merge([t for t, _ in fonts]); m.flavor = 'woff2'; m.save(os.path.join(OUT, f'{name}-Sign.woff2')); hit = set().union(*[h for _, h in fonts]); face(family, w, f'{name}-Sign.woff2', hit)
            print(f'{name}-Sign.woff2', len(hit), '字')
        print(' まだ無い字:', ''.join(chr(c) for c in sorted(rest))[:120])
add('Zen Maru Gothic', 'zen-maru-gothic', (500, 700, 900), ('ZenMaruGothic-Medium.woff2', 'ZenMaruGothic-Bold.woff2', 'ZenMaruGothic-Black.woff2'), black | app, '')
add('Zen Kaku Gothic New', 'zen-kaku-gothic-new', (500, 700), ('ZenKakuGothicNew-Medium.woff2', 'ZenKakuGothicNew-Bold.woff2'), {ord(c) for c in '巡洋駆逐艦潜水戦空母賭親精算隻撃砲射残海域敵味方命中外沈没'}, '')
add('Yuji Boku', 'yuji-boku', (400,), ('YujiBoku-Koma.woff2',), {ord(c) for c in '壽光萬十月猪鹿蝶桜松梅菊桐あかよろし'}, '')
run(f'{SRC}/bevan/files/bevan-latin-400-normal.woff2', 'Bevan-Num.woff2', {ord(c) for c in '0123456789×?!+-MAX. '})
open(os.path.join(OUT, '..', 'css', 'fonts-extra.css'), 'w').write('\n'.join(css) + '\n')
