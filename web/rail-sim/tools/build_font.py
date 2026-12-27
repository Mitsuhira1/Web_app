"""画面で使う字だけの字体を作る。字を足したらやり直す(fonttools と brotli が要る)
python3 tools/build_font.py 元のフォルダ
元: BIZ UDPGothic(SIL OFL 1.1)。npm の @fontsource/biz-udpgothic 5.3.1 の files/ にある
biz-udpgothic-japanese-{400,700}-normal.woff2 と -latin- を使う"""
import glob, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); src = sys.argv[1]
rd = lambda f: open(f, encoding='utf-8').read()
js = ''.join(re.sub(r'/\*.*?\*/', '', rd(f), flags=re.S) for f in glob.glob(root + '/js/*.js')) + re.sub(r'<title>.*?</title>', '', rd(root + '/index.html')) + rd(root + '/css/rail.css')
js = re.sub(r'//[^\n]*', '', js)
chars = {c for c in js if ord(c) > 126 and c not in 'ｲﾛ'} | {chr(c) for c in range(32, 127)}  # ｲﾛ は番号の書体(RailNo)の方で描く
for w, n in (('Regular', '400'), ('Bold', '700')):
    f = TTFont(os.path.join(src, sys.argv[2 + (n == '700')] if len(sys.argv) > 3 else 'biz-udpgothic-japanese-%s-normal.woff2' % n))
    lack = chars - {chr(c) for c in f.getBestCmap()}
    if lack: sys.exit('字体に無い字: ' + ''.join(sorted(lack)))
    s = subset.Subsetter(subset.Options()); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f); f.flavor = 'woff2'; f.save(root + '/fonts/RailUD-%s.woff2' % w)
print(len(chars), '字')
