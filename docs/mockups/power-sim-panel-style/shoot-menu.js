// メニュー画面の見本(丸い押ボタン・四角い押ボタン)を、本物の index.html に当てて撮る。
//   (web/ で) python3 -m http.server 8411  を動かしてから  node docs/mockups/power-sim-panel-style/shoot-menu.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const D = __dirname;
const rd = f => fs.readFileSync(path.join(D, f), 'utf8');
const PROPS = { now: [], round: ['menu-common.css', 'pb-round.css', 'lamp.css', 'menu-round.css'], square: ['menu-common.css', 'pb-square.css', 'lamp.css', 'menu-square.css'] };
(async () => {
  const b = await chromium.launch();
  for (const [id, files] of Object.entries(PROPS)) {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8411/power-sim/index.html', { waitUntil: 'networkidle' });
    await p.waitForTimeout(600);
    for (const f of files) await p.addStyleTag({ content: rd(f) });
    if (id !== 'now') await p.evaluate("window.__PBSEL='.htab,.hbtn,.btn,.btn-man,.btn-rst,.btn-go,.btn-dg';window.__LAMPSEL='.htab,.hbtn,.btn';window.__PBMODE='" + id + "';" + rd('pb.js'));
    await p.evaluate(() => document.body.classList.add('mock-shot'));
    await p.mouse.move(5, 795);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(D, 'menu-' + id + '.png') });
    const ov = await p.evaluate(() => [...document.querySelectorAll('.station,.station *,#hdr,#hdr *,.side')].filter(e => e.clientWidth > 0 && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && getComputedStyle(e).overflow !== 'visible').map(e => (e.className || e.id) + ' ' + e.scrollWidth + 'x' + e.scrollHeight + '/' + e.clientWidth + 'x' + e.clientHeight));
    console.log(id, ov, errs);
    await p.close();
  }
  await b.close();
})();
