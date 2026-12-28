#!/usr/bin/env python3
"""あそび箱(web/pc-firebase)の大きい書体を、「画面で使う字」だけの小さいファイル(*-Core.woff2)に分ける。
  python3 -m venv /tmp/v && /tmp/v/bin/pip install fonttools brotli
  /tmp/v/bin/python tools/build_split_fonts.py
なぜ: 1 つの書体が 0.5〜1.1MB あり、開いた時に全部を読んでいた(2026-12-28)。
もとの書体は消さない・変えない。Core に無い漢字(名前・チャットで打つ字)が出た時だけ、もとの書体を読む(app.css の unicode-range)。
画面に新しい漢字を足したら動かし直す(忘れても、もとの書体が読まれるので字は出る)。
出力: web/pc-firebase/fonts/*-Core.woff2 と css/fonts-split.css(app.css・fonts-extra.css より後に読む)。"""
import glob, os, re
from fontTools import subset
from fontTools.ttLib import TTFont
PC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'pc-firebase')
KANJI = lambda c: 0x3400 <= c <= 0x9FFF or 0xF900 <= c <= 0xFAFF
# 書体の名前, 太さ(app.css・fonts-extra.css と同じ指定), ファイル, font-display
FONTS = [
    ('Zen Maru Gothic', '900', 'ZenMaruGothic-Black', 'swap'),
    ('Zen Maru Gothic', '700', 'ZenMaruGothic-Bold-Extra', 'swap'),
    ('Zen Maru Gothic', '500', 'ZenMaruGothic-Medium-Extra', 'swap'),
    ('Kaisei Tokumin', '800', 'KaiseiTokumin-ExtraBold', ''),
    ('Shippori Mincho B1', '800', 'ShipporiMinchoB1-ExtraBold', ''),
    ('Dela Gothic One', '', 'DelaGothicOne', ''),
    ('Zen Antique', '', 'ZenAntique', ''),
]
def app_chars():
    out = set()
    pats = ['index.html', 'js/**/*.js', 'js/**/*.mjs', 'core/**/*.mjs', 'css/*.css']
    for p in sorted({f for pat in pats for f in glob.glob(os.path.join(PC, pat), recursive=True)}):
        if os.sep + 'vendor' + os.sep in p: continue
        t = open(p, encoding='utf-8').read()
        t = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m[1], 16)), t)
        out |= {ord(c) for c in t}
    return out
def ranges(codes):
    r = []
    for c in sorted(codes):
        if r and c == r[-1][1] + 1: r[-1][1] = c
        else: r.append([c, c])
    return ','.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in r)
app = app_chars()
css = ['/* 画面で使う字だけの書体。tools/build_split_fonts.py が書き出す。手で直さない。app.css・fonts-extra.css より後に読む(後に書いた方が先に使われる) */']
for family, weight, name, display in FONTS:
    src = os.path.join(PC, 'fonts', name + '.woff2'); out = os.path.join(PC, 'fonts', name + '-Core.woff2')
    have = set(TTFont(src).getBestCmap())
    # -Extra は「もとの書体に足りない字」なので画面の字だけ。ほかは漢字以外(かな・英数・記号)を全部入れる
    core = {c for c in have if c in app or (not name.endswith('-Extra') and not KANJI(c))}
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.notdef_outline = True
    f = subset.load_font(src, o); s = subset.Subsetter(o); s.populate(unicodes=core); s.subset(f); subset.save_font(f, out, o)
    w = f'font-weight:{weight};' if weight else ''; d = f';font-display:{display}' if display else ''
    css.append(f'@font-face{{font-family:"{family}";{w}src:url(../fonts/{name}-Core.woff2) format("woff2"){d};unicode-range:{ranges(core)}}}')
    print(f'{name}: {os.path.getsize(src) // 1024}KB {len(have)}字 → Core {os.path.getsize(out) // 1024}KB {len(core)}字')
open(os.path.join(PC, 'css', 'fonts-split.css'), 'w', encoding='utf-8').write('\n'.join(css) + '\n')
