# ごいたの盤(けやき)と駒(竹)の木目。python3 wood.py → tools/tiles/mat/
# けやき: 台と同じ板(assets/table3d/walnut.webp)の繊維と年輪を、明るい木の色に置き換える。竹: 縦に走る細い管(維管束)の点線を 1 本ずつ描く
import os, numpy as np
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); O = H + '/mat/'; os.makedirs(O, exist_ok=True)
a = np.asarray(Image.open(H + '/../../web/pc-firebase/assets/table3d/walnut.webp').convert('L')).astype(float)
lo, hi = np.percentile(a, (1, 99)); t = np.clip((a - lo) / (hi - lo), 0, 1)
ramp = np.array([[112, 66, 34], [146, 91, 49], [166, 108, 61], [182, 122, 72], [198, 139, 86]], float)
x = t ** .8 * 4; i = np.minimum(x.astype(int), 3); f = (x - i)[..., None]
Image.fromarray((ramp[i] * (1 - f) + ramp[i + 1] * f).astype('uint8')).save(O + 'keyaki.png')
r = np.random.default_rng(7); W, N = 1024, 1456
def noise(w, h, sx, sy):
    n = Image.fromarray((r.random((max(2, h // sy), max(2, w // sx))) * 255).astype('uint8')).resize((w, h), Image.BICUBIC); return np.asarray(n).astype(float) / 255 - .5
for k in range(9):
    base = np.ones((N, W, 3)) * np.array([240, 212, 160]); d = noise(W, N, 90, 1400) * .16 + noise(W, N, 9, 900) * .10 + noise(W, N, 3, 260) * .09 + noise(W, N, 260, 400) * .08
    img = base * (1 + d[..., None]); m = np.zeros((N, W)); side = r.integers(2); xs = np.arange(W)
    for _ in range(1500):  # 皮に近い側ほど、細く濃く詰まる
        u = r.random() ** 1.7; cx = (u if side else 1 - u) * W; w = .9 + 2.6 * (1 - abs(u - .0)) * 0 + .9 + 2.4 * u; L = r.integers(60, 420); y0 = r.integers(-200, N); y = np.arange(max(0, y0), min(N, y0 + L))
        if len(y) < 4: continue
        c = cx + 5 * np.sin(y / 420 + k) ; q = np.sin(np.pi * (y - y0) / L) ** .5; x0 = max(0, int(cx) - 14); x1 = min(W, int(cx) + 15)
        if x1 - x0 < 2: continue
        m[y[0]:y[-1] + 1, x0:x1] = np.maximum(m[y[0]:y[-1] + 1, x0:x1], np.exp(-((xs[x0:x1][None] - c[:, None]) / w) ** 2) * q[:, None] * r.uniform(.25, .85))
    img = img * (1 - m[..., None] * .5) + np.array([112, 66, 28]) * m[..., None] * .5
    Image.fromarray(np.clip(img, 0, 255).astype('uint8')).save(O + f'take-{k}.png')
