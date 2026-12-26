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
f = Merger().merge(tmp) if len(tmp) > 1 else TTFont(tmp[0]); f.flavor = 'woff2'; f.save(root + '/fonts/RailNo.woff2'); [os.remove(q) for q in tmp]; print(len(done), '字')
