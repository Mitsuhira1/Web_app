#!/usr/bin/env python3
"""盤面フォント Power Panel Maru を「主」と「残り」の 2 つに分ける(2026-12-12 ユーザーの指示「字体ファイルを軽くして」)。

前は Regular・Bold で 1 本ずつ(合わせて約 3.7MB)を、どの画面でも最初に全部読んでいた。
- 主(-core): 発電所シミュレータの画面(html・js・json・css)に出てくる字 + ASCII・かな・全角英数・記号・キリル文字。
- 残り(-rest): 元のフォントのそれ以外の字(人の名前・チャットなどで出た時だけ、ブラウザが読みに行く)。
css/font.css は両方を unicode-range 付きで並べる。字の形は元のまま(切り分けるだけ)なので、使える字は減らない。

使い方(web/power-sim で):
    pip install fonttools brotli
    python3 tools/font/split_maru.py
元のフォント: tools/font/src/PowerPanelMaru-{Regular,Bold}-v1.woff2
作る物: fonts/PowerPanelMaru-{Regular,Bold}-v1-{core,rest}.woff2 と、css/font.css の /*@maru-begin*/〜/*@maru-end*/ の間
画面の文を足して新しい字が出てきたら、もう一度これを動かす(動かさなくても、残りの方から読まれるので字は出る)。
"""
import os, re, sys
from fontTools.ttLib import TTFont
from fontTools import subset

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'tools', 'font', 'src')
OUT = os.path.join(ROOT, 'fonts')
CSS = os.path.join(ROOT, 'css', 'font.css')
SKIP_DIRS = ('tools', 'docs', 'fonts', 'sound')

def used_chars():
    chars = set()
    for d, dirs, files in os.walk(ROOT):
        rel = os.path.relpath(d, ROOT)
        if rel.split(os.sep)[0] in SKIP_DIRS and rel != '.':
            continue
        for fn in files:
            if not fn.endswith(('.html', '.js', '.json', '.css')) or fn == 'kaisho.css':
                continue
            s = open(os.path.join(d, fn), encoding='utf-8', errors='ignore').read()
            s = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), s)
            chars |= {ord(c) for c in s}
    # いつも入れておく範囲: ASCII・ラテン1・キリル・一般の記号・CJK の記号・かな・全角英数
    for a, b in [(0x20, 0x7E), (0xA0, 0xFF), (0x400, 0x4FF), (0x2000, 0x206F), (0x2100, 0x22FF),
                 (0x2460, 0x25FF), (0x3000, 0x30FF), (0xFF00, 0xFFEF)]:
        chars |= set(range(a, b + 1))
    return chars

def ranges(cps):
    cps = sorted(cps); out = []; i = 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1: j += 1
        out.append('U+%X' % cps[i] if i == j else 'U+%X-%X' % (cps[i], cps[j]))
        i = j + 1
    return ','.join(out)

def cut(src, dst, cps):
    opt = subset.Options()
    opt.flavor = 'woff2'
    opt.layout_features = ['*']
    opt.name_IDs = ['*']; opt.name_languages = ['*']
    opt.notdef_outline = True
    opt.glyph_names = False
    opt.hinting = True
    f = subset.load_font(src, opt)
    s = subset.Subsetter(opt); s.populate(unicodes=cps); s.subset(f)
    subset.save_font(f, dst, opt)
    return os.path.getsize(dst)

def main():
    use = used_chars()
    css_ranges = {}
    for w in ('Regular', 'Bold'):
        src = os.path.join(SRC, 'PowerPanelMaru-%s-v1.woff2' % w)
        cmap = set(TTFont(src).getBestCmap())
        core = cmap & use; rest = cmap - use
        a = cut(src, os.path.join(OUT, 'PowerPanelMaru-%s-v1-core.woff2' % w), core)
        b = cut(src, os.path.join(OUT, 'PowerPanelMaru-%s-v1-rest.woff2' % w), rest)
        print('%s: core %d 字 %d KB / rest %d 字 %d KB (元 %d KB)' % (w, len(core), a // 1024, len(rest), b // 1024, os.path.getsize(src) // 1024))
        css_ranges[w] = (ranges(core), ranges(rest))
    if css_ranges['Regular'] != css_ranges['Bold']:
        print('注意: Regular と Bold で字の集まりが違う(css は Regular の範囲を使う)')
    core_r, rest_r = css_ranges['Regular']
    # "PP JP"(日本語の字の最後の受け皿)は、漢字・かなだけに効かせる(英数字は字体の一覧の前の字体のまま)
    JP = [(0x3000, 0x30FF), (0x3400, 0x4DBF), (0x4E00, 0x9FFF), (0xF900, 0xFAFF), (0xFF00, 0xFFEF)]
    src = os.path.join(SRC, 'PowerPanelMaru-Regular-v1.woff2')
    cmap = set(TTFont(src).getBestCmap())
    injp = lambda c: any(a <= c <= b for a, b in JP)
    jcore = ranges({c for c in cmap & use if injp(c)})
    jall = ranges({c for c in cmap if injp(c)})
    # 「残り」は元のフォントにある字全部の範囲で先に書き、「主」は後に書く。範囲が重なる時、ブラウザは後に書いた方から探すので、
    # 主にある字は主だけで済み、残りは主に無い字が出た時だけ読まれる(CSS Fonts 4 の unicode-range の決まり)。
    # 範囲を U+0-FFFF のように広く取ると、元のフォントに無い字(お・ぐ・キリル文字など。次の字体で出る)でも残りを読みに行ってしまう
    lines = []
    for fam, cr, rr in (('Power Panel Maru', core_r, ranges(cmap)), ('PP JP', jcore, jall)):
        for w, wt in (('Regular', '100 500'), ('Bold', '600 900')):
            for part, rg in (('rest', rr), ('core', cr)):
                lines.append('@font-face{font-family:"%s";src:url(../fonts/PowerPanelMaru-%s-v1-%s.woff2) format("woff2");'
                             'font-weight:%s;font-display:swap;unicode-range:%s}' % (fam, w, part, wt, rg))
    s = open(CSS, encoding='utf-8').read()
    a = s.index('/*@maru-begin*/'); b = s.index('/*@maru-end*/')
    s = s[:a] + '/*@maru-begin*/\n' + '\n'.join(lines) + '\n' + s[b:]
    open(CSS, 'w', encoding='utf-8').write(s)
    print('css/font.css の @font-face を書き直した')

if __name__ == '__main__':
    main()
