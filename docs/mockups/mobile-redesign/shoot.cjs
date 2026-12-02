// スマホ版の盤面の見本を撮る。先に: python3 -m http.server -d web 8400
// 実行: node docs/mockups/mobile-redesign/shoot.cjs [幅] [高さ]
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = __dirname + '/';
const W = +(process.argv[2] || 360), H = +(process.argv[3] || 760);
const css = fs.readFileSync(__dirname + '/mock.css', 'utf8').replace(/\.\.\/assets\//g, 'assets/');
const js = fs.readFileSync(__dirname + '/mock.js', 'utf8');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.addInitScript(() => localStorage.setItem('asobi30pc', JSON.stringify({ firstDone: true })));
  await p.goto('http://localhost:8400/pc-firebase/');
  await p.waitForTimeout(1200);
  await p.addStyleTag({ content: css });
  await p.evaluate(js);
  for (const theme of ['dark', 'light']) for (const g of ['daifugo', 'hanafuda', 'shogi', 'ludo']) {
    await p.evaluate(([g, t]) => window.MZ.show(g, t), [g, theme]);
    await p.waitForTimeout(250);
    const over = await p.evaluate(() => { const m = document.querySelector('.mz'); return [...m.children].map((c) => c.getBoundingClientRect().bottom).reduce((a, x) => Math.max(a, x), 0); });
    if (over > H + 1) console.log('はみ出し', g, theme, over);
    await p.screenshot({ path: `${OUT}${g}-${theme}${W === 360 ? '' : '-' + W}.png` });
  }
  await b.close();
  console.log('saved');
})();
