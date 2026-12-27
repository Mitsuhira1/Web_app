"""全部を 1 つの HTML にまとめる(ダブルクリックで動く。Windows 版の中身にも使う)。python3 tools/build_single.py 出力先"""
import base64, os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); rd = lambda p, m='r': open(os.path.join(root, p), m, **({} if 'b' in m else {'encoding': 'utf-8'})).read()
uri = lambda p, t: 'data:%s;base64,%s' % (t, base64.b64encode(rd(p, 'rb')).decode())
css = re.sub(r'url\(\.\./(fonts/[^)]+)\)', lambda m: 'url(%s)' % uri(m[1], 'font/woff2'), rd('css/rail.css'))
h = rd('index.html').replace('<link rel="stylesheet" href="css/rail.css">', '<style>' + css + '</style>').replace('href="icon.svg"', 'href="%s"' % uri('icon.svg', 'image/svg+xml'))
import json
def doc(k, d='docs/'):  # 取扱書も中に入れる(PDF へのつなぎは外す)
    t = rd(d + 'html/%s.html' % k).replace('../../html/', ''); c = re.sub(r'url\((font/[^)]+)\)', lambda m: 'url(%s)' % uri('docs/html/' + m[1], 'font/woff2'), rd('docs/html/proc.css'))
    t = t.replace('<link rel="stylesheet" href="proc.css">', '<style>' + c + '</style>').replace('<script src="proc.js"></script>', '<script>' + rd('docs/html/proc.js') + '</script>')
    return re.sub(r'src="(img/[^"]+)"', lambda m: 'src="%s"' % uri(d + 'html/' + m[1], 'image/webp'), t)
h = re.sub(r'\s*<p class="docs">.*?</p>', '', h)
docs = '<script>(window.RS = window.RS || {}).docs = ' + json.dumps({n + k: doc(k, d) for n, d in (('', 'docs/'), ('jr/', 'docs/jr/'), ('sanyo/', 'docs/sanyo/')) for k in ('om', 'st', 'op', 'arp', 'eop')}, ensure_ascii=False).replace('</', '<\\/') + ';RS.playImg = ' + json.dumps({d + 'play/%d.webp' % i: uri(d + 'play/%d.webp' % i, 'image/webp') for d in ('docs/', 'docs/jr/', 'docs/sanyo/') for i in range(1, 6)}) + ';</script>'
h = h.replace('<script src="js/layout.js">', docs + '<script src="js/layout.js">')
h = re.sub(r'<script src="(js/[^"]+)"></script>', lambda m: '<script>' + rd(m[1]).replace('</script', '<\\/script') + '</script>', h)
open(sys.argv[1], 'w', encoding='utf-8').write(h); print(sys.argv[1], len(h) // 1024, 'KB')
