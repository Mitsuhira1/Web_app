"""始めの画面の地図(js/map-kansai.js)を作る。python3 -I tools/build_map.py データのフォルダ
データのフォルダに置く物:
  pref.json   smartnews-smri/japan-topography の data/municipality/geojson/s0010/prefectures.json(国土交通省 国土数値情報・行政区域を加工)
  line.json station.json poly/<路線番号>.json   Seo-4d696b75/station_database の out/main(CC BY 4.0。線路の形は国土数値情報・鉄道)"""
import json, glob, math, os, sys
src = sys.argv[1]; rd = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
X0, X1, Y0, Y1 = 134.30, 136.05, 34.30, 35.14; K = 1000                       # 経度 1 度 = 1000。緯度は 34.7 度での縮みに合わせる
W, H = (X1 - X0) * K, (Y1 - Y0) * K / math.cos(math.radians(34.7))
P = lambda c: ((c[0] - X0) * K, (Y1 - c[1]) * K / math.cos(math.radians(34.7)))
WEST = -560                                                                 # 岡山までの分だけ、西へ広げる(座標の原点は変えない)
OWN = {'神戸線': [34001], 'JR神戸線': [11603, 11608], '山陽新幹線': [1003]}                          # 遊べる路線 › 路線番号
def rdp(p, e):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; L = math.hypot(b[0] - a[0], b[1] - a[1]); m, k = 0, 0
    for i in range(1, len(p) - 1):
        d = abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L if L else math.hypot(p[i][0] - a[0], p[i][1] - a[1])
        if d > m: m, k = d, i
    return rdp(p[:k + 1], e)[:-1] + rdp(p[k:], e) if m > e else [a, b]
def path(p, close=False):
    q = [(round(x * 10), round(y * 10)) for x, y in p]; o = 'M%d %d' % q[0]; l = q[0]
    for c in q[1:]:
        if c != l: o += 'l%d %d' % (c[0] - l[0], c[1] - l[1]); l = c
    return o + ('z' if close else '')
def clip(p, m=8):   # 画面の外を切る。上下は、縦に長い画面で見える分だけ広く取る
    for ax, lim, s in ((0, WEST - m, 1), (0, W + m, -1), (1, -160, 1), (1, H + 110, -1)):
        o = []
        for i, b in enumerate(p):
            a = p[i - 1]; ia, ib = (a[ax] - lim) * s >= 0, (b[ax] - lim) * s >= 0
            if ia != ib: t = (lim - a[ax]) / (b[ax] - a[ax]); o.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            if ib: o.append(b)
        p = o
        if not p: return []
    return p
land = {}
for f in rd('pref.json')['features']:
    g = f['geometry']; n = f['properties']['N03_001']
    for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
        c = clip([P(q) for q in poly[0]])
        if len(c) < 3: continue
        area = abs(sum(c[i - 1][0] * c[i][1] - c[i][0] * c[i - 1][1] for i in range(len(c)))) / 2
        k = max(range(len(c)), key=lambda i: math.dist(c[0], c[i]))                # 輪を 2 つに分けて間引く
        if area > 1.5: land[n] = land.get(n, '') + path(rdp(c[:k + 1], .35)[:-1] + rdp(c[k:] + [c[0]], .35)[:-1], True)
def lines(code):
    o = []
    for f in rd('poly/%d.json' % code)['features']:
        g = f['geometry']; o += [[P(c) for c in l] for l in ([g['coordinates']] if g['type'] == 'LineString' else g['coordinates'])]
    return o
own = [c for v in OWN.values() for c in v]; rail = ''
names = {l['code']: l['name'] for l in rd('line.json')}; skip = ('ケーブル',)
for f in sorted(glob.glob(os.path.join(src, 'poly', '*.json'))):
    c = int(os.path.basename(f)[:-5])
    if c in own or any(s in names[c] for s in skip): continue
    for l in lines(c):
        run = []
        for p in l + [None]:
            if p and WEST - 10 < p[0] < W + 10 and -170 < p[1] < H + 120: run.append(p)
            else:
                if len(run) > 1: rail += path(rdp(run, .4))
                run = []
ENDS = {'神戸線': ['大阪梅田', '三宮(神戸三宮)'], 'JR神戸線': ['大阪', '姫路'], '山陽新幹線': ['新大阪', '岡山']}
def foot(p, q):   # 折れ線 q の上で、点 p に一番近い所(距離、何番目の区間、点)
    best = (1e9, 0, p)
    for i in range(len(q) - 1):
        (ax, ay), (bx, by) = q[i], q[i + 1]; L = (bx - ax) ** 2 + (by - ay) ** 2; t = max(0, min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / L)) if L else 0
        c = (ax + (bx - ax) * t, ay + (by - ay) * t); best = min(best, (math.dist(p, c), i, c))
    return best
S = [s for s in rd('station.json') if not s['closed']]
out = {'w': round(W), 'h': round(H), 'land': land, 'rail': rail, 'own': {}}
SAN = ['新大阪', '新神戸', '西明石', '姫路', '相生', '岡山']
def only(l):   # 山陽新幹線は岡山まで
    x0 = next(P((s['lng'], s['lat']))[0] for s in S if s['original_name'] == '岡山')
    return [p for p in l if p[0] >= x0 - .5]
for n, cs in OWN.items():
    st = {}
    for s in S:
        if set(cs) & set(s['lines']) and (n != '山陽新幹線' or s['original_name'] in SAN): st[s['original_name']] = [round(v, 1) for v in P((s['lng'], s['lat']))]
    ls = [rdp(l, .15) for c in cs for l in ([only(q) for q in lines(c)] if n == '山陽新幹線' else lines(c)) if len(l) > 1]
    for e in ENDS[n]:   # 線の端を、始点・終点の駅の所で切る
        k = min(range(len(ls)), key=lambda i: foot(st[e], ls[i])[0]); d, i, c = foot(st[e], ls[k]); q = ls[k]
        ls[k] = [c] + q[i + 1:] if math.dist(c, q[0]) < math.dist(c, q[-1]) else q[:i + 1] + [c]
    st = {k: [round(v, 1) for v in min(foot(p, l) for l in ls)[2]] for k, p in st.items()}   # 駅の点は線の上に置く
    out['own'][n] = {'d': ''.join(path(l) for l in ls), 'st': st}
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
open(root + '/js/map-kansai.js', 'w', encoding='utf-8').write('/* 関西の地図。tools/build_map.py で作る(手で直さない)。出典: 国土交通省 国土数値情報(行政区域・鉄道)、station_database(Seo-4d696b75、CC BY 4.0)を加工。座標は w×h の 10 倍 */\n(window.RS = window.RS || {}).map = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(out['w'], out['h'], {k: len(v) for k, v in land.items()}, len(rail), {k: (len(v['d']), len(v['st']), list(v['st'])) for k, v in out['own'].items()})
