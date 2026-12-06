// 銘板フォントと照光押ボタンの見本を撮る。
//   (web/ で) python3 -m http.server 8411  を動かしてから
//   node web/power-sim/tools/font/shoot_specimen.js 出力先のフォルダ
// 出力: glyphs.png(字形の見本)、buttons-12px.png・buttons-15px.png(3 倍に拡大して撮る)
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch();
  for (const [id, file, scale] of [['glyphs', 'glyphs.png', 2], ['buttons12', 'buttons-12px.png', 3], ['buttons15', 'buttons-15px.png', 3]]) {
    const p = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: scale });
    await p.goto('http://localhost:8411/power-sim/tools/font/specimen.html', { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    if (!(await p.evaluate(() => document.fonts.check('12px "Power Panel Meiban"')))) throw new Error('font not loaded');
    await (await p.$('#' + id)).screenshot({ path: out + '/' + file });
    await p.close();
  }
  await b.close();
})();
