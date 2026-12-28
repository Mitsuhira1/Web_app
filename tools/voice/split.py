"""AI Studio で作った声を、行の間の無音で切り分ける。
  python3 tools/voice/split.py 台本の表 録音のフォルダ 出すフォルダ [記録.tsv]
台本の表は、発電所が web/power-sim/docs/voice/jobs.json、運転指令が web/rail-sim/docs/voice/batches.json。録音の名前は台本の見出し(例 ja-try.wav、1-A1.wav)。違う名前の時は、台本のページの「記録をコピー」で写した物を 記録.tsv に置く。
行の数だけ切れない録音は書き出さず、作り直す物として最後に並べる。部品の名前がファイルの名前にならない物は、出すフォルダ/<組>/index.json に表を書く。numpy と ffmpeg が要る"""
import sys, json, os, re, subprocess, numpy as np
R, H = 24000, 240  # 標本化 24kHz、10ms ずつ見る

def load(p):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 's16le', '-ac', '1', '-ar', str(R), '-'], stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(b, np.int16).astype(np.float32) / 32768

def cut(x, n):
    """無音で n 個に分ける。返す物: [(始め, 終わり)…] か、だめな訳"""
    m = len(x) // H
    if not m: return '空'
    v = np.sqrt((x[:m * H].reshape(m, H) ** 2).mean(1)); top = np.percentile(v, 95)
    if top < 1e-3: return '音が無い'
    on = np.flatnonzero(v > max(top * .03, 2e-4)); a, b = on[0], on[-1] + 1
    gap = [(int(q - p - 1), int(p + 1), int(q)) for p, q in zip(on[:-1], on[1:]) if q - p > 1]; gap.sort(reverse=True)
    use, rest = gap[:n - 1], gap[n - 1:]
    if len(use) < n - 1 or use and use[-1][0] < 70: return '行が足りない(長い間は %d、行は %d)' % (sum(g[0] >= 70 for g in gap), n)
    if use and rest and rest[0][0] > use[-1][0] * .75: return '行の間がはっきりしない(%.2f 秒と %.2f 秒)' % (use[-1][0] / 100, rest[0][0] / 100)
    use.sort(key=lambda g: g[1]); st = [a] + [g[2] for g in use]; en = [g[1] for g in use] + [b]
    return [(max(0, s - 3) * H, min(m, e + 6) * H) for s, e in zip(st, en)]

def main(jobs, src, out, log=None):
    name = dict(l.rstrip('\n').split('\t')[:2] for l in open(log, encoding='utf-8') if '\t' in l) if log else {}
    have = {os.path.splitext(f)[0]: f for f in os.listdir(src)}; bad, none, ok, table = [], [], 0, {}
    todo = []
    for j in json.load(open(jobs, encoding='utf-8')):
        if 'file' in j: todo.append(j); continue
        who = sorted({k.split('-')[0] for k in [*have, *name] if re.fullmatch(r'\d+-' + re.escape(j['id']), k)}) or ['1']  # 運転指令の batches.json。録音の名前は 声の番号-組
        todo += [dict(j, file=w + '-' + j['id'], n=len(j['parts'])) for w in who]
    for j in todo:
        k = j['file']; w = name.get(k, ''); f = have.get(k) or have.get(w) or have.get(os.path.splitext(w)[0])
        if not f: none.append(k); continue
        x = load(os.path.join(src, f)); c = cut(x, j['n'])
        if isinstance(c, str): bad.append(k + ' … ' + c); continue
        ok += 1
        if re.search(r'-(try|T\d+)$', k): print('試し %s: %s' % (k, ' '.join('%.1f' % ((e - s) / R) for s, e in c))); continue
        g = 10 ** (-20 / 20) / np.sqrt(np.mean(np.concatenate([x[s:e] for s, e in c]) ** 2)); g = min(g, .97 / np.abs(x).max())  # 録音ごとの大きさをそろえる
        se = k.split('-')[0]; d = os.path.join(out, se); os.makedirs(d, exist_ok=True); t = table.setdefault(se, {})
        for i, (p, (s, e)) in enumerate(zip(j['parts'], c)):
            y = x[s:e] * g; r = 72; y[:r] *= np.linspace(0, 1, r); y[-r:] *= np.linspace(1, 0, r)
            q = p + '.mp3' if p.isascii() and '#' not in p else '%s-%02d.mp3' % (k.split('-', 1)[1], i + 1); t[p] = q
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', str(R), '-i', '-', '-b:a', '64k', os.path.join(d, q)], input=(y * 32767).astype(np.int16).tobytes(), check=True)
    for se, t in table.items():
        if all(q == p + '.mp3' for p, q in t.items()): continue  # 部品の名前がそのままファイルの名前
        p = os.path.join(out, se, 'index.json'); o = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {}; o.update(t)
        json.dump(o, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print('切り分けた %d、まだ無い %d、作り直す %d' % (ok, len(none), len(bad))); [print('作り直す: ' + b) for b in bad]
    return bad

if __name__ == '__main__':
    if len(sys.argv) < 4: sys.exit(__doc__)
    sys.exit(1 if main(*sys.argv[1:5]) else 0)
