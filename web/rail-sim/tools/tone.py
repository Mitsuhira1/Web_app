#!/usr/bin/env python3
"""録音から、ブザーの「高さ(Hz)・長さ・間隔・倍音」を測る。録音その物は使わず、測った数から js/sound.js で音を作る。
使い方: python3 -I tools/tone.py 録音(ffmpeg が読める音か動画)"""
import subprocess, sys
import numpy as np
R = 48000; N = 2048; H = 240   # 窓 43 ms、5 ms きざみ
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout, np.float32)
if len(x) < N: sys.exit('短すぎる')
def peak(s, lo=150, hi=8000):
    f = np.abs(np.fft.rfft(s * np.hanning(len(s)), len(s) * 4)); d = R / (len(s) * 4); a, b = int(lo / d), int(hi / d)
    k = a + int(np.argmax(f[a:b])); p, q, r = np.log(f[k - 1:k + 2] + 1e-12); return (k + .5 * (p - r) / (p - 2 * q + r + 1e-12)) * d, f, d
fr = [(i, x[i:i + N]) for i in range(0, len(x) - N, H)]
v = np.array([np.sqrt(np.mean(x[i + N // 2 - H:i + N // 2 + H] ** 2)) for i, _ in fr]); on = v > v.max() * .2
hz = [peak(s)[0] if o else 0 for (_, s), o in zip(fr, on)]
seg = []
for k, f in enumerate(hz):   # 鳴っていて、高さが 4% 以内なら同じ音
    if f and seg and seg[-1][1] == k - 1 and abs(f / np.median(hz[seg[-1][0]:k]) - 1) < .04: seg[-1][1] = k
    elif f: seg.append([k, k])
seg = [s for s in seg if s[1] - s[0] >= 3]; end = None
print('始まり(秒)  長さ(ms)  前との間(ms)  高さ(Hz)  強さ(最大=1)  倍音(基音=1、2〜5倍)')
for a, b in seg:
    i, j = fr[a][0] + N // 2 - H, fr[b][0] + N // 2 + H; m = (i + j) // 2; w = min(j - i, R // 2) // 2; f, F, d = peak(x[max(0, m - w):m + w])
    g = lambda n: F[max(0, int(f * n / d) - 6):int(f * n / d) + 7].max(initial=0)
    print('%9.3f %9.0f %12s %9.1f %11.2f   ' % (i / R, (j - i) / R * 1000, '-' if end is None else '%.0f' % ((i - end) / R * 1000), f, v[a:b + 1].max() / v.max()), ' '.join('%.3f' % (g(n) / g(1)) for n in range(2, 6))); end = j
