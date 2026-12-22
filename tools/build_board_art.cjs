// 立体に見せる盤・駒の絵を作る(将棋・チェス・碁・コネクトフォーなど)。
// 画面で 3D を計算すると重く、Edge で固まる心配もあるので、前もって画像にしておく(メニューのアイコンと同じ考え)。
// 使い方(リポジトリのルートで):
//   python3 -m http.server -d web 8400 &
//   node tools/build_board_art.cjs                 全部(4 つずつ同時に描く。10 分ほど)
//   node tools/build_board_art.cjs kaya koma-1     名前を指定(先頭が同じ物は * で: 'koma-*')
//   DRAFT=1 node tools/build_board_art.cjs chess   粗く早く描いて形を確かめる(OUT=<フォルダ> で出す先を変える)
// 出力: web/pc-firebase/assets/board/<名前>.webp
// 形・材質 = tools/board_art/items.mjs、明かり・木目 = tools/board_art/scene.mjs、カメラ = web/pc-firebase/js/boards/board-art.js(画面と共通)。
// 絵を足した・減らした時は sw.js の FILES とキャッシュ名も直す。
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const OUT = process.env.OUT || path.join(__dirname, '..', 'web', 'pc-firebase', 'assets', 'board');
const BASE = process.env.BASE || 'http://localhost:8400/';
const draft = !!process.env.DRAFT, Q = draft ? { board: 10, spr: 14 } : { board: 72, spr: 80 };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'art-'));
  // 描画はブラウザ 1 つにつき 1 列でしか進まないので、同時に描く分だけブラウザを開く
  const open = async () => {
    const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const p = await b.newPage(); p.quit = () => b.close(); p.on('pageerror', (e) => console.log('[err]', e.message)); p.on('console', (m) => { if (m.type() === 'error' || /THREE\./.test(m.text())) console.log('[page]', m.text().slice(0, 900)); });
    await p.route('**/__art/*', (r) => { const u = new URL(r.request().url()).pathname; if (u.endsWith('.html')) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><style>@font-face{font-family:Koma;src:url(/pc-firebase/fonts/YujiBoku-Koma.woff2)}</style><script src="/pc-firebase/js/boards/board-art.js"></script>' }); return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'board_art', path.basename(u))) }); });
    await p.goto(BASE + '__art/page.html'); await p.evaluate(async () => { window.ITEMS = (await import('/__art/items.mjs')).ITEMS; }); return p;
  };
  const p0 = await open(), all = await p0.evaluate(() => Object.keys(window.ITEMS)); await p0.quit();
  const want = process.argv.slice(2), list = want.length ? all.filter((n) => want.some((w) => (w.endsWith('*') ? n.startsWith(w.slice(0, -1)) : n === w))) : all;
  if (!list.length) throw new Error('名前が違う: ' + want + '\nある物: ' + all.join(' '));
  let i = 0; const run = async () => { const p = await open(); while (i < list.length) { const n = list[i++], t = Date.now();
    const url = await p.evaluate(({ n, Q }) => window.ITEMS[n](Q), { n, Q }); const png = path.join(tmp, n + '.png'), out = path.join(OUT, n + '.webp'); fs.writeFileSync(png, Buffer.from(url.split(',')[1], 'base64'));
    execFileSync('python3', ['-I', '-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],"WEBP",quality=88,alpha_quality=90,method=6)', png, out]);
    // 縦向きのスマホの駒台(横長の板): 駒台の絵の上の面だけを切り取って横に倒す
    if (n === 'komadai') execFileSync('python3', ['-I', '-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGBA");w,h=im.size;b=im.crop((int(w*.17),int(h*.1),int(w*.78),int(h*.86)));assert b.getextrema()[3][0]==255,b.getextrema();b.convert("RGB").rotate(90,expand=True).save(sys.argv[2],"WEBP",quality=86,method=6)', png, path.join(OUT, 'komadai-h.webp')]);
    console.log(n, fs.statSync(out).size, 'bytes', ((Date.now() - t) / 1000).toFixed(1) + 's'); } await p.quit(); };
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, run)); fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
