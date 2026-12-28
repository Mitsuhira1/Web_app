# カードゲームの机の絵を作る(木の卓・敷物の布・革のふちのポーカー卓)。python3 tools/cards/build_desk.py(numpy・pillow が要る)
# 元の素材は assets/table3d/(この作品で作った木目・布目・革)。出力は assets/desk/*.webp
import os, numpy as np
from PIL import Image, ImageFilter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets'); O = R + '/desk'; os.makedirs(O, exist_ok=True)
T = lambda n: np.asarray(Image.open(f'{R}/table3d/{n}.webp').convert('RGB')).astype(np.float32) / 255
rng = np.random.default_rng(7)
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def save(a, n, q=82, alpha=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGB')
    if alpha is not None: im.putalpha(Image.fromarray((np.clip(alpha, 0, 1) * 255).astype(np.uint8), 'L'))
    im.save(f'{O}/{n}.webp', quality=q, method=6); print(n, im.size, os.path.getsize(f'{O}/{n}.webp') // 1024, 'KB')

# ---- 木の卓: 本物の木の写真(ambientCG の Wood027、CC0。tools/table3d/src/)を板に切り出して並べる。
#      写真の導管の筋・濃淡はそのまま使い、板ごとに切る場所・向き・色味を変える。継ぎ目は細い影だけ(ぼかした帯は描かない)
def wood(W=2400, H=1500):
    src = np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../tools/table3d/src/Wood027_2K_Color.jpg')).convert('RGB')).astype(np.float32) / 255
    src = src / src.reshape(-1, 3).mean(0); lum = src.mean(2, keepdims=True); src = lum + (src - lum) * .55   # 平均を 1 に(色味は下で付ける)
    S = src.shape[0]; out = np.zeros((H, W, 3), np.float32); hs = [262, 238, 270, 246, 254, 230]; y0 = 0
    tint = [(.50, .318, .200), (.455, .283, .176), (.525, .338, .214), (.475, .296, .182), (.51, .322, .198), (.462, .290, .184)]
    for k, ph in enumerate(hs):
        oy, ox = int(rng.integers(0, S)), int(rng.integers(0, S)); r = np.roll(src, (-oy, -ox), (0, 1))[:ph]; r = np.concatenate([r, r], 1)[:, :W]
        if k % 2: r = r[::-1]
        if k % 3 == 1: r = r[:, ::-1]
        y = np.arange(ph, dtype=np.float32)[:, None, None]
        g = r ** .82 * np.array(tint[k], np.float32) * (1 + .035 * np.sin(np.arange(W, dtype=np.float32) / W * 3.1 + k * 1.9))[None, :, None]
        g = g * (1 - .72 * np.exp(-(y / 1.25) ** 2) - .5 * np.exp(-((ph - 1 - y) / 1.25) ** 2)) * (1 + .10 * np.exp(-((y - 4) / 1.6) ** 2) - .07 * np.exp(-((ph - 5 - y) / 2.4) ** 2))
        out[y0:y0 + ph] = g; y0 += ph
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); d = np.hypot((xx - W * .42) / W, (yy - H * .30) / H * .7)
    return out * (1.17 - .5 * np.clip(d, 0, 1) ** 1.5)[:, :, None]
save(wood(), 'wood', 84)
if 'wood' in __import__('sys').argv: raise SystemExit

# ---- 敷物の布(9 つに切って使う)。外側から、折り返しの縫い目・細い線・織り模様・細い線
N, B = 640, 80
def tile(n, size): return np.asarray(Image.fromarray((T(n) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)).astype(np.float32) / 255
def wrap(t, n): r = -(-n // t.shape[0]); return np.tile(t, (r, r, 1))[:n, :n]
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) + .5
dx, dy = np.minimum(xx, N - xx), np.minimum(yy, N - yy); D = np.minimum(dx, dy); L = np.where(dx < dy, yy, xx)   # D = ふちからの深さ、L = ふちに沿った長さ
lit = np.where(dx < dy, np.where(xx < N / 2, 1, -1) * .7, np.where(yy < N / 2, 1, -1))   # 光の来る側
band = lambda a, b, s=.8: np.clip((D - a) / s + .5, 0, 1) * np.clip((b - D) / s + .5, 0, 1)
def cloth(base, line, motif, motif2):
    c = wrap(tile('cloth', (N - 2 * B) // 3), N) if (N - 2 * B) % 3 == 0 else wrap(tile('cloth', (N - 2 * B) // 2), N)
    c = np.roll(c, (B, B), (0, 1)).mean(2, keepdims=True); c = 1 + (c - c.mean()) * 1.1
    thread = 1 + .16 * np.sign(np.sin(L * np.pi / 1.6))[:, :, None] * .5
    a = hexc(base) * c; put = lambda m, col: a * (1 - m[:, :, None]) + hexc(col) * thread * c * m[:, :, None]
    a = put(band(19, 21.6), line); a = put(band(69.5, 72), line); a = put(band(66, 67.3) * .6, line); a = put(band(24, 25.3) * .6, line)
    P = 40.; u = np.abs((L - B) % P - P / 2); v = np.abs(D - 45.6)   # 織り模様: 菱の入れ子と、間の X
    dia = u / 15 + v / 15; e = lambda a0, a1: np.clip((dia - a0) * 9 + .5, 0, 1) * np.clip((a1 - dia) * 9 + .5, 0, 1)
    corner = np.clip((np.maximum(dx, dy) - B + 1) * 2, 0, 1)
    a = put(e(.74, 1.0) * corner, motif); a = put(np.clip((.42 - dia) * 9 + .5, 0, 1) * corner, motif2)
    u2 = np.abs((L - B + P / 2) % P - P / 2); a = put(np.clip((3.1 - (u2 + np.abs(v - 11) * .75)) * 1.2, 0, 1) * corner, motif2)
    # 角は、四角い花の刺しゅう
    cx = np.minimum(np.hypot(dx - 45.6, dy - 45.6), 999); ang = np.arctan2(dy - 45.6, dx - 45.6); pet = 15 + 4.4 * np.cos(ang * 4)
    a = put(np.clip((pet - cx) * .8, 0, 1) * np.clip((cx - pet + 5.5) * .8, 0, 1), motif); a = put(np.clip((6 - cx) * .9, 0, 1), motif2)
    # 折り返しのふち: 端の丸み・縫い目・段の影
    sh = 1 + .2 * np.clip(1 - D / 5, 0, 1) * lit - .16 * np.exp(-((D - 12.5) / 1.3) ** 2) + .1 * np.exp(-((D - 10.4) / 1.2) ** 2) * lit
    a = a * sh[:, :, None]; st = band(7.2, 8.8) * (np.mod(L, 9) < 6); a = put(st * .75, line)
    r = 9.; k = np.hypot(np.maximum(r - dx, 0), np.maximum(r - dy, 0)); return a, np.clip(r - k + .5, 0, 1)
COL = { 'wine': ('#7d2630', '#e9dcc0', '#d9a441', '#e9dcc0'), 'teal': ('#1f5a63', '#efe6d0', '#e08a4b', '#efe6d0'), 'moss': ('#4f6238', '#efe8cf', '#d8b04a', '#b5452f'), 'slate': ('#46566b', '#ece6da', '#c9d4de', '#d9774f'),
        'plum': ('#5d3a5c', '#efe3da', '#d98a9a', '#e6c27a'), 'earth': ('#8a5a35', '#f1e4c8', '#3f5b52', '#f1e4c8'), 'forest': ('#23533f', '#efe6d0', '#c8b06a', '#efe6d0'), 'indigo': ('#2f4468', '#e9e4d6', '#b9c6d8', '#c9573f') }
for k, v in COL.items(): a, al = cloth(*v); save(a, 'cloth-' + k, 78, al)

# ---- 毛氈(花札)。模様の無い赤い敷物に、端の切り口だけ
def mousen(base):
    c = np.roll(wrap(tile('felt', 240), N), (B, B), (0, 1)).mean(2, keepdims=True); c = 1 + (c - c.mean()) * .62; a = hexc(base) * c
    sh = 1 + .26 * np.clip(1 - D / 4, 0, 1) * lit; return a * sh[:, :, None], np.clip(4 - np.hypot(np.maximum(4 - dx, 0), np.maximum(4 - dy, 0)) + .5, 0, 1)
a, al = mousen('#a82a27'); save(a, 'mousen', 78, al)

# ---- ポーカー卓: 革を巻いた丸いふち(詰め物)と、ラシャの面。ふちの内側に縫い目と、面への影
def rail(base, line, M=640, Bd=120, rad=112., th=58.):
    y, x = np.mgrid[0:M, 0:M].astype(np.float32) + .5; ex, ey = np.minimum(x, M - x), np.minimum(y, M - y)
    k = np.hypot(np.maximum(rad - ex, 0), np.maximum(rad - ey, 0)); inn = (ex < rad) & (ey < rad); d = np.where(inn, rad - k, np.minimum(ex, ey))   # 外のふちからの深さ(丸い角)
    nx = np.where(inn, -(np.maximum(rad - ex, 0) / np.maximum(k, .01)), np.where(ex < ey, -1, 0)) * np.where(x < M / 2, 1, -1); ny = np.where(inn, -(np.maximum(rad - ey, 0) / np.maximum(k, .01)), np.where(ex < ey, 0, -1)) * np.where(y < M / 2, 1, -1)
    felt = np.roll(wrap(tile('felt', 200), M), (Bd, Bd), (0, 1)).mean(2, keepdims=True); felt = 1 + (felt - felt.mean()) * .8; a = hexc(base) * felt
    t = np.clip(d / th, 0, 1); slope = np.cos(t * np.pi); L3 = np.array([-.42, -.62, .66]); nz = np.sqrt(np.clip(1 - (slope * .93) ** 2, 0, 1))
    lam = np.clip(nx * slope * .93 * L3[0] + ny * slope * .93 * L3[1] + nz * L3[2], 0, 1); hv = np.array([-.24, -.36, .9]); spec = np.clip(nx * slope * .93 * hv[0] + ny * slope * .93 * hv[1] + nz * hv[2], 0, 1) ** 26
    lt = np.roll(wrap(tile('leather', 200), M), (Bd, Bd), (0, 1)).mean(2, keepdims=True); leather = hexc('#5b3524') * (1 + (lt - lt.mean()) * .75) * (.3 + 1.05 * lam[:, :, None]) + spec[:, :, None] * .2 * np.array([1, .93, .85])
    ln = np.where(ex < ey, y, x); stitch = np.exp(-((d - th * .84) / 1.1) ** 2) * (np.mod(ln, 10) < 6.4); leather = leather * (1 - .45 * np.exp(-((d - th * .84) / 2.4) ** 2))[:, :, None]; leather = leather * (1 - stitch[:, :, None] * .8) + hexc('#d9b98a') * stitch[:, :, None] * .8
    shade = 1 - .55 * np.exp(-np.clip(d - th, 0, 99) / 9) * (1 + .35 * (nx * L3[0] + ny * L3[1]) * -1.2); a = a * np.clip(shade, .3, 1.1)[:, :, None]
    m = np.clip((d - 96) / .9 + .5, 0, 1) * np.clip((99.2 - d) / .9 + .5, 0, 1); a = a * (1 - m[:, :, None] * .72) + hexc(line) * m[:, :, None] * .72
    r = np.clip(th - d + .5, 0, 1)[:, :, None]; return a * (1 - r) + leather * r, np.clip(d + .5, 0, 1)
for k, v in {'red': ('#8b2a2f', '#ead9b4'), 'blue': ('#2b5a78', '#e4e0cf'), 'green': ('#2f6b4c', '#eadfb8')}.items(): a, al = rail(*v); save(a, 'rail-' + k, 80, al)
