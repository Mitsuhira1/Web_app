#!/usr/bin/env python3
"""漢字の交差部・線端の拡大見本(1 em = 3000px で描いて切り出す)。下書きを薄い赤で下に敷くので、
赤が見える所 = 下書きの角を丸めて削った所。黒の輪郭に角が残っていないかを見る。

python3 zoom_crossings.py --font src/PowerPanelMeiban-Regular.otf --ref NotoSansJP-Light.otf --out zoom.png
"""
import argparse
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('--font', required=True); ap.add_argument('--ref', required=True); ap.add_argument('--out', required=True)
a = ap.parse_args()
S = 3000
f = ImageFont.truetype(a.font, S); r = ImageFont.truetype(a.ref, S); lab = ImageFont.truetype(a.ref, 30)
cache = {}


def glyph(c):
    if c not in cache:
        im = Image.new('RGB', (S, S), (250, 250, 246)); d = ImageDraw.Draw(im)
        d.text((0, int(S * 0.88)), c, font=r, fill=(245, 160, 150), anchor='ls')
        d.text((0, int(S * 0.88)), c, font=f, fill=(20, 22, 20), anchor='ls')
        cache[c] = im
    return cache[c]


# (字, x, y, 幅, 高さ, 説明)  座標は 1 em = 1000 の単位
CROPS = [('動', 225, 250, 160, 120, '動: 縦線と横線の交差'), ('動', 620, 240, 140, 130, '動: 力の交差・内角'),
         ('動', 30, 840, 140, 110, '動: 線端'), ('動', 400, 850, 120, 120, '動: 払いの先'),
         ('盤', 240, 520, 180, 130, '盤: はねの内角'), ('盤', 600, 470, 200, 170, '盤: 又の交差'),
         ('御', 140, 300, 160, 200, '御: 彳の合流'), ('御', 740, 700, 200, 120, '御: 卩の線端'),
         ('警', 60, 140, 180, 180, '警: 句の合流'), ('警', 620, 210, 180, 170, '警: 攵の交差'),
         ('警', 180, 760, 140, 100, '警: 口の外角と内角'), ('盤', 440, 280, 90, 110, '盤: 舟の右の線端')]
tiles = []
for c, x, y, w, h, t in CROPS:
    g = glyph(c).crop((x * 3, y * 3, (x + w) * 3, (y + h) * 3))
    sc = 420 / max(g.size); g = g.resize((int(g.size[0] * sc), int(g.size[1] * sc)), Image.LANCZOS)
    tiles.append((g, t))
cols, cw, ch = 4, 440, 480
out = Image.new('RGB', (cols * cw, ((len(tiles) + cols - 1) // cols) * ch), (236, 236, 230)); d = ImageDraw.Draw(out)
for i, (g, t) in enumerate(tiles):
    X = (i % cols) * cw + 10; Y = (i // cols) * ch + 10
    out.paste(g, (X, Y + 40)); d.rectangle([X, Y + 40, X + g.size[0], Y + 40 + g.size[1]], outline=(150, 150, 140))
    d.text((X, Y + 2), t, font=lab, fill=(30, 30, 30))
out.save(a.out)
