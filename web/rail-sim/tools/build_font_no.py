"""列車番号・遅延時分・軌道回路の名前に使う、半角(等幅)の字体を作る(fonttools と brotli が要る)
python3 tools/build_font_no.py 元のフォルダ
元: BIZ UDGothic(SIL OFL 1.1)。npm の @fontsource/biz-udgothic 6.0.0 の files/"""
import glob, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); need = {ord(c) for c in 'ｲﾛﾊﾆ'} | set(range(32, 127)); done, tmp = set(), []
for p in sorted(glob.glob(sys.argv[1] + '/biz-udgothic-*-400-normal*.woff2')):
    f = TTFont(p); u = (need - done) & set(f.getBestCmap())
    if not u: continue
    s = subset.Subsetter(subset.Options()); s.populate(unicodes=u); s.subset(f); done |= u; f.flavor = None; q = '/tmp/_no%d.ttf' % len(tmp); f.save(q); tmp.append(q)
if need - done: sys.exit('字体に無い字: ' + ''.join(map(chr, sorted(need - done))))
f = Merger().merge(tmp) if len(tmp) > 1 else TTFont(tmp[0])
# 盤の写真の字は、1 字の送りが字の高さの約 0.57 倍。元(0.67 倍ほど)を横に縮める
K = .84; g = f['glyf']
for n in f.getGlyphOrder():
    q = g[n]
    if q.isComposite():
        for c in q.components: c.x = round(c.x * K)
    elif q.numberOfContours > 0: q.coordinates.scale((K, 1)); q.coordinates.toInt()
    if q.numberOfContours: q.recalcBounds(g)
    w, l = f['hmtx'][n]; f['hmtx'][n] = (round(w * K), getattr(q, 'xMin', 0) if q.numberOfContours else 0)
for t in ('fpgm', 'prep', 'cvt ', 'gasp', 'hdmx', 'VDMX'):
    if t in f: del f[t]
for n in f.getGlyphOrder(): g[n].removeHinting() if g[n].numberOfContours else None
f.flavor = 'woff2'; f.save(root + '/fonts/RailNo.woff2'); [os.remove(q) for q in tmp]; print(len(done), '字')
