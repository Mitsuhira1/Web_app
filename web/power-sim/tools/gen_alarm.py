#!/usr/bin/env python3
"""1号機の警報音 3 種(sound/tone_7〜9.mp3)を計算で作る。録音は使わない(2026-12-22 ユーザーの指示)。

使い方: python3 tools/gen_alarm.py [出力先(既定は sound/)]   (numpy・ffmpeg・`pip install pyroomacoustics pedalboard` が要る)
1 打ごとに 立ち上がり → 一定の割合で減る音 を、決まった間隔で繰り返す。倍音ごとに大きさと減り方を変える。
"""
import os, subprocess, sys
import numpy as np
SR = 48000
# 名前: 基本の高さ[Hz], 打つ間隔[s], 打つ回数, [(倍音, 大きさ[dB], 最大のまま保つ時間[s], 減り方[dB/s])]
TONES = {
    'tone_7': (798, 0.300, 6, [(1, 0, .10, 32), (2, -14, .09, 72), (3, -33, .05, 25), (4, -40, .05, 30)]),
    'tone_8': (1000, 0.412, 5, [(1, 0, .03, 52), (2, -19, .10, 42), (3, -23, .05, 65), (4, -40, .05, 40)]),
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


# tone_9(励磁 高/低)だけは、単純な減り方では作り物らしく聞こえた(2026-12-22 ユーザーの指摘)ので、
# 倍音ごとの動きを実測の形(時刻[s], 大きさ[dB])でなぞり、スピーカーの癖(pedalboard)と部屋の響き(pyroomacoustics)を付ける
C_F0, C_PERIOD, C_STRIKES = 550.0, 0.5494, 4
C_PARTS = {
    1: [(0, -9), (.02, -2), (.04, 0), (.09, 0), (.13, -2.5), (.17, -5), (.23, -9), (.33, -13), (.45, -18), (.55, -22), (1.1, -48)],
    2: [(0, -20), (.015, -12), (.03, -12), (.06, -19), (.09, -19), (.13, -13), (.18, -14), (.25, -18), (.33, -24), (.42, -31), (.55, -36), (1.1, -64)],
    3: [(0, -26), (.02, -18), (.06, -20), (.16, -22), (.27, -25), (.37, -28), (.55, -33), (1.1, -58)],
    4: [(0, -40), (.05, -34), (.12, -28), (.19, -24), (.25, -28), (.35, -34), (.55, -38), (1.1, -64)],
    5: [(0, -42), (.06, -38), (.12, -35), (.2, -36), (.3, -40), (.55, -44), (1.1, -66)],
    7: [(0, -44), (.03, -40), (.15, -46), (.55, -56), (1.1, -70)],
}


def chime(style='room', strikes=C_STRIKES, loop=False):
    """style: near=スピーカーのそば / room=部屋の中(2026-12-22 ユーザーが採用) / old=古い小さいスピーカー"""
    import pedalboard as pb
    import pyroomacoustics as pra
    rng = np.random.default_rng(16)
    t = np.arange(int(round((strikes * C_PERIOD + (0 if loop else .9)) * SR))) / SR
    on = np.arange(strikes) * C_PERIOD + np.r_[0, rng.normal(0, .0015, strikes - 1)]
    k = np.clip(np.searchsorted(on, t, 'right') - 1, 0, strikes - 1)
    u = t - on[k]
    drift = np.interp(t, np.arange(0, t[-1] + .2, .08), rng.normal(0, .7, len(np.arange(0, t[-1] + .2, .08))))   # 発振のわずかなふらつき[Hz]
    ph = 2 * np.pi * np.cumsum(C_F0 + drift + 3.0 * np.exp(-u / .02)) / SR
    rep = 3 if loop else 1                                                # 繰り返し用は 3 回並べて響きを付け、まん中を取る
    if loop:
        cyc = (ph[-1] + 2 * np.pi * C_F0 / SR) / (2 * np.pi)
        ph = np.concatenate([ph * round(cyc) / cyc] * 3)                  # つなぎ目で波の位置が合うように
    x = np.zeros(len(t) * rep)
    for h, pts in C_PARTS.items():
        gain = rng.normal(0, .5 + .25 * h, strikes)                    # 打つたびの少しの違い[dB]
        a, d = np.array(pts).T
        db = np.interp(u, a, d) + gain[k]
        env = 10 ** (db / 20)
        w = int(.008 * SR) | 1
        env = np.tile(env, rep)
        env = np.convolve(env, np.hanning(w) / np.hanning(w).sum(), 'same')
        env[:len(t)] *= np.clip(t / .006, 0, 1)
        x += env * np.sin(h * ph + rng.uniform(0, 6.28))
    x += np.tile(rng.normal(0, 1, len(t)) * 10 ** (-34 / 20) * np.exp(-u / .006) * np.clip(u / .0005, 0, 1), rep)      # 鳴り始めの小さなプツッ
    x = x / abs(x).max() * .5
    fx = {'near': [pb.HighpassFilter(220), pb.PeakFilter(1700, 3, 1.2), pb.Distortion(3), pb.LowpassFilter(6500)],
          'room': [pb.HighpassFilter(260), pb.PeakFilter(1700, 4, 1.2), pb.Distortion(5), pb.LowpassFilter(5000)],
          'old': [pb.HighpassFilter(420), pb.HighpassFilter(420), pb.PeakFilter(1650, 8, 1.5), pb.Distortion(13), pb.LowpassFilter(3600)]}[style]
    x = pb.Pedalboard(fx)(x.astype(np.float32), SR).astype(float)
    rt, mic = {'near': (.35, [3.2, 3.1, 1.5]), 'room': (.6, [7.6, 5.2, 1.5]), 'old': (.45, [5.2, 4.2, 1.5])}[style]
    size = [11, 8, 3.2]                                                   # 中央制御室くらいの部屋[m]
    ab, order = pra.inverse_sabine(rt, size)
    np.random.seed(16)
    room = pra.ShoeBox(size, fs=SR, materials=pra.Material(ab), max_order=min(order, 25), air_absorption=True)
    room.add_source([2.4, 2.2, 2.3], signal=x); room.add_microphone(mic); room.simulate()
    y = room.mic_array.signals[0]
    if loop:
        return y[len(t) + int(.012 * SR):][:len(t)]
    st = np.argmax(abs(y) > abs(y).max() * .03); y = y[max(0, st - 48):][:int(2.75 * SR)]
    m = int(.2 * SR); y[-m:] *= np.linspace(1, 0, m) ** 2
    return y


def planned(out):
    """sound/更新予定警報音/ に置く、約 6 秒の繰り返し用の WAV(48 kHz・16 bit・モノラル、最大 -6 dB)"""
    import wave
    for f, x in (('7_798Hz_毎秒3.3回', tone('tone_7', 20, ring=False)), ('8_1000Hz_毎秒2.4回', tone('tone_8', 15, ring=False)),
                 ('9_550Hz_毎秒1.8回', chime('room', 11, loop=True))):
        x = x / abs(x).max() * 10 ** (-6 / 20)
        with wave.open(os.path.join(out, f + '.wav'), 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
        s = np.r_[x[-3:], x[:3]]; print(f, round(len(x) / SR, 3), 's つなぎ目の段差', round(float(abs(np.diff(s)).max()), 4), '全体の最大', round(float(abs(np.diff(x)).max()), 4))


def from_planned(folder, out):
    """更新予定警報音の 1〜6 番(約 6 秒の WAV)から、盤で使う短い物を作る: 軽い警報は数打ぶんの mp3、重い警報は繰り返しの WAV"""
    import glob, wave
    rate = {1: (2.648, 6), 2: (3.063, 7), 3: (3.463, 8), 4: (1.121, 3), 5: (.964, 3), 6: (2.054, 5)}      # 毎秒の回数, 鳴らす打数
    for i, (r, n) in rate.items():
        w = wave.open(glob.glob(os.path.join(folder, '%d_*.wav' % i))[0])
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768.
        y = x[:int(n / r * SR)].copy(); m = int(min(.25, .6 / r) * SR); y[-m:] *= np.linspace(1, 0, m) ** 1.5; y[:96] *= np.linspace(0, 1, 96)
        y *= 10 ** (-11.4 / 20) / np.sqrt((y[:int(.3 * SR)] ** 2).mean()); y *= min(1, .9 / abs(y).max())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '160k', '-map_metadata', '-1',
                        os.path.join(out, 'tone_%d.mp3' % i)], input=(y * 32767).astype('<i2').tobytes(), check=True)
        if i in (3, 6):
            z = np.fft.irfft(np.fft.rfft(x)[:len(x) // 4 + 1], len(x) // 2) / 2                # 24 kHz へ(1 周ぶんのまま)
            z = z * 10 ** (-21.5 / 20) / np.sqrt((z[:int(.3 * 24000)] ** 2).mean())
            with wave.open(os.path.join(out, 'tone_%d_loop.wav' % i), 'wb') as v:
                v.setnchannels(1); v.setsampwidth(2); v.setframerate(24000); v.writeframes((z * 32767).astype('<i2').tobytes())


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sound')
    for name in list(TONES) + ['tone_9']:
        x = chime() if name == 'tone_9' else tone(name)
        x *= 10 ** (-11.4 / 20) / np.sqrt((x[:int(.3 * SR)] ** 2).mean())      # ほかの軽い警報と同じ大きさ
        x *= min(1, .9 / abs(x).max())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '160k', '-map_metadata', '-1',
                        os.path.join(out, name + '.mp3')], input=(x * 32767).astype('<i2').tobytes(), check=True)
        print(name, round(len(x) / SR, 2), 's peak', round(float(abs(x).max()), 2))


if __name__ == '__main__':
    main()
    from_planned(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sound', '更新予定警報音'), os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sound'))
    planned(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sound', '更新予定警報音'))
