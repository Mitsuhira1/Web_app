"""全部を 1 つの HTML にまとめる(ダブルクリックで動く。Windows 版の中身にも使う)。python3 tools/build_single.py 出力先"""
import base64, os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); rd = lambda p, m='r': open(os.path.join(root, p), m, **({} if 'b' in m else {'encoding': 'utf-8'})).read()
uri = lambda p, t: 'data:%s;base64,%s' % (t, base64.b64encode(rd(p, 'rb')).decode())
css = re.sub(r'url\(\.\./(fonts/[^)]+)\)', lambda m: 'url(%s)' % uri(m[1], 'font/woff2'), rd('css/rail.css'))
h = rd('index.html').replace('<link rel="stylesheet" href="css/rail.css">', '<style>' + css + '</style>').replace('href="icon.svg"', 'href="%s"' % uri('icon.svg', 'image/svg+xml'))
snd = 'window.RS_FILES={%s};' % ','.join('%s:"%s"' % (n, uri('sound/%s.flac' % n, 'audio/flac')) for n in ('switch_06',))
h = h.replace('<script src="js/layout.js">', '<script>' + snd + '</script><script src="js/layout.js">')
h = re.sub(r'<script src="(js/[^"]+)"></script>', lambda m: '<script>' + rd(m[1]).replace('</script', '<\\/script') + '</script>', h)
open(sys.argv[1], 'w', encoding='utf-8').write(h); print(sys.argv[1], len(h) // 1024, 'KB')
