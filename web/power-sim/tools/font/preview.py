#!/usr/bin/env python3
"""字形の拡大見本を作る。 python3 preview.py FONT.otf "文字列" out.png [--size 300] [--ref 下書き.otf] [--cols 6]"""
import argparse
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('font'); ap.add_argument('text'); ap.add_argument('out')
ap.add_argument('--size', type=int, default=300); ap.add_argument('--ref'); ap.add_argument('--cols', type=int, default=6)
a = ap.parse_args()
S = a.size; chars = [c for c in a.text if c.strip()]
cols = min(a.cols, len(chars)); rows = (len(chars) + cols - 1) // cols
cell = int(S * 1.25)
im = Image.new('RGB', (cols * cell, rows * cell), (250, 250, 246))
d = ImageDraw.Draw(im)
f = ImageFont.truetype(a.font, S)
r = ImageFont.truetype(a.ref, S) if a.ref else None
for i, c in enumerate(chars):
    x = (i % cols) * cell + (cell - S) // 2; y = (i // cols) * cell + (cell - S) // 2
    d.rectangle([x, y, x + S, y + S], outline=(215, 215, 205))
    base = y + int(S * 0.88)
    if r: d.text((x, base), c, font=r, fill=(240, 160, 150), anchor='ls')
    d.text((x, base), c, font=f, fill=(20, 22, 20), anchor='ls')
im.save(a.out)
