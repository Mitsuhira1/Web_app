# 牌の小さな画像(assets/mj/<種類>.webp)を、立体の牌と同じ絵(assets/table3d/mj.webp)から作る。スマホの手牌・役の一覧・結果の窓で使う。
# 使い方(リポジトリのルートで): python3 tools/mahjong_tiles/tiles.py
# 大きさ: 牌の幅 160 画素、左右と上の余白 20、全体 200×270(css/app.css の .mjt>img と合わせる)
import os
from PIL import Image, ImageDraw, ImageFilter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'pc-firebase', 'assets')
at = Image.open(os.path.join(R, 'table3d', 'mj.webp')).convert('RGBA'); cw, ch = at.width // 10, at.height // 4
Z = 3
def rr(c, y0, y1, x0=20, x1=180, r=19):
    m = Image.new('L', (200 * Z, 270 * Z)); ImageDraw.Draw(m).rounded_rectangle([x0 * Z, y0 * Z, x1 * Z, y1 * Z], r * Z, fill=255)
    return m
def vert(top, bot, y0, y1):
    im = Image.new('RGBA', (1, 270 * Z))
    for y in range(270 * Z):
        t = min(1, max(0, (y / Z - y0) / (y1 - y0))); im.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bot)) + (255,))
    return im.resize((200 * Z, 270 * Z))
def one(k):
    im = Image.new('RGBA', (200 * Z, 270 * Z)); sh = rr(0, 30, 255).filter(ImageFilter.GaussianBlur(7 * Z)).point(lambda v: v * 46 // 100)
    im.paste((30, 18, 8, 255), (0, 0), sh); im.putalpha(sh)
    def lay(col, m): im.alpha_composite(Image.composite(col, Image.new('RGBA', im.size), m))
    lay(vert((226, 158, 52), (176, 108, 26), 220, 250), rr(0, 30, 250)); lay(vert((236, 226, 204), (222, 208, 180), 200, 242), rr(0, 20, 242))
    if k is None: lay(vert((240, 178, 76), (222, 152, 48), 20, 232), rr(0, 20, 242)); return im
    lay(vert((253, 249, 239), (247, 240, 224), 20, 232), rr(0, 20, 232))
    a = at.crop((k % 10 * cw, k // 10 * ch, k % 10 * cw + cw, k // 10 * ch + ch)).resize((156 * Z, 209 * Z), Image.LANCZOS); im.alpha_composite(a, (22 * Z, 22 * Z)); return im
names = {str(i): i for i in range(34)} | {'r4': 34, 'r13': 35, 'r22': 36, 'back': None}
for n, k in names.items(): one(k).resize((200, 270), Image.LANCZOS).save(os.path.join(R, 'mj', n + '.webp'), 'WEBP', quality=90, alpha_quality=95, method=6)
