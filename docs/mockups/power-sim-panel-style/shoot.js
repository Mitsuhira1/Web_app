// 主盤面の見た目の案(A・B・C)を、本物の rbmk.html に当てて撮る。
//   (web/ で) python3 -m http.server 8411  を動かしてから  node docs/mockups/power-sim-panel-style/shoot.js
// 状態: P-1 故障・P-6 停止(警報は確認済み)・P-7 始動中・ディーゼル始動中・TG 停止と AZ-5(確認前)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const D = __dirname;
const css = f => fs.readFileSync(path.join(D, f), 'utf8');
const PROPS = { now: [], a: ['common.css', 'a.css'], b: ['common.css', 'a.css', 'b.css'], c: ['common.css', 'c.css'] };
(async () => {
  const b = await chromium.launch();
  for (const [id, files] of Object.entries(PROPS)) {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8411/power-sim/rbmk.html?ic=rated', { waitUntil: 'networkidle' });
    await p.waitForTimeout(800);
    await p.click('[data-pump="5"][data-pumact="off"]'); await p.waitForTimeout(300);
    await p.click('[data-act="ack"]');
    await p.evaluate(() => document.querySelector('[data-act="mcp-in-close-1"]').click()); await p.waitForTimeout(300);
    await p.click('[data-pump="6"][data-pumact="on"]');
    await p.click('[data-act="eccs-start-d"]');
    await p.click('[data-act="tg-trip"]');
    await p.click('[data-act="az5"]');
    await p.mouse.move(5, 795);
    await p.waitForTimeout(700);
    await p.click('[data-scale="0"]');           // 止めて撮る
    await p.waitForTimeout(200);
    for (const f of files) await p.addStyleTag({ content: css(f) });
    if (id === 'b') await p.evaluate(fs.readFileSync(path.join(D, 'b.js'), 'utf8'));
    // 警報窓の文字を 2 行に(「出力 高」→「出力」「高」)
    if (id !== 'now') await p.evaluate(() => document.querySelectorAll('#main-c .tile').forEach(t => { t.textContent = t.textContent.replace(' ', '\n'); }));
    await p.evaluate(() => document.body.classList.add('mock-shot'));
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(D, id + '-full.png') });
    const al = await p.$('#tilesC').then(e => e.evaluateHandle(t => t.closest('.panel'))).then(e => e.asElement().boundingBox());
    const pc = await p.$('#pumpsC').then(e => e.boundingBox());
    // 拡大: 警報窓と右の列(ポンプ〜ECCS)
    await p.screenshot({ path: path.join(D, id + '-zoom.png'), clip: { x: al.x - 4, y: al.y - 4, width: pc.x + pc.width - al.x + 18, height: 760 - al.y + 4 } });
    if (errs.length) console.log(id, errs);
    await p.close();
  }
  await b.close();
})();
