#!/usr/bin/env python3
"""1号機の警報音 3 種(sound/alm_16〜18.mp3)を計算で作る。録音は使わない(2026-12-22 ユーザーの指示)。

使い方: python3 tools/gen_alarm.py [出力先(既定は sound/)]   (numpy と ffmpeg が要る)
1 打ごとに 立ち上がり → 一定の割合で減る音 を、決まった間隔で繰り返す。倍音ごとに大きさと減り方を変える。
"""
import os, subprocess, sys
import numpy as np
SR = 48000
# 名前: 基本の高さ[Hz], 打つ間隔[s], 打つ回数, [(倍音, 大きさ[dB], 最大のまま保つ時間[s], 減り方[dB/s])]
TONES = {
    'alm_17': (798, 0.300, 6, [(1, 0, .10, 32), (2, -14, .09, 72), (3, -33, .05, 25), (4, -40, .05, 30)]),
    'alm_18': (1000, 0.412, 5, [(1, 0, .03, 52), (2, -19, .10, 42), (3, -23, .05, 65), (4, -40, .05, 40)]),
    'alm_16': (550, 0.550, 4, [(1, 0, .06, 48), (2, -16, .10, 72), (3, -20, .12, 36), (4, -26, .16, 40), (5, -35, .12, 25)]),
}
ATTACK = 0.012


def tone(name, strikes=None, ring=True):
    f0, period, n, parts = TONES[name]
    n = strikes or n
    t = np.arange(int(round((n * period + (0.5 if ring else 0)) * SR))) / SR
    k = np.minimum(np.floor(t / period + 1e-9), n - 1)      # 何打目か(最後の 1 打は鳴り終わるまで伸ばす)
    u = t - k * period
    x = np.zeros_like(t)
    for h, db, hold, slope in parts:
        lev = lambda v: 10 ** ((db - np.maximum(0, v - hold) * slope) / 20)
        before = np.where((k > 0) | (not ring), lev(period), 0)   # 前の打の残り(繰り返し用は最後の打の残り)から立ち上がる
        a = np.clip(u / ATTACK, 0, 1); a = a * a * (3 - 2 * a)
        x += (before * (1 - a) + lev(u) * a) * np.sin(2 * np.pi * f0 * h * t + h * 0.7)
    if ring:
        m = int(.15 * SR); x[-m:] *= np.linspace(1, 0, m) ** 2
    return x


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sound')
    for name in TONES:
        x = tone(name)
        x *= 10 ** (-11.4 / 20) / np.sqrt((x[:int(.3 * SR)] ** 2).mean())      # ほかの軽い警報と同じ大きさ
        x *= min(1, .9 / abs(x).max())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '160k', '-map_metadata', '-1',
                        os.path.join(out, name + '.mp3')], input=(x * 32767).astype('<i2').tobytes(), check=True)
        print(name, round(len(x) / SR, 2), 's peak', round(float(abs(x).max()), 2))


if __name__ == '__main__':
    main()
