// 見本を実際の対局画面に差し込んで撮る(公開のファイルは変えない)。node shot.js 出力 タブ番号 図だけ(1/0) 倍率 初期条件 差し込むファイル名…
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [, , out, tab, dia, sc, ic, ...rep] = process.argv;
(async () => {
  const b = await chromium.launch(), x = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: +sc }), p = await x.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  for (const f of rep) await p.route(u => u.pathname.endsWith('/' + f), r => r.fulfill({ path: path.join(__dirname, f), contentType: f.endsWith('.css') ? 'text/css' : f.endsWith('.js') ? 'text/javascript' : 'text/html' }));
  if (process.env.LOOK) await p.addInitScript(l => { window.__maLook = l; }, process.env.LOOK);
  await p.goto('http://127.0.0.1:8400/power-sim/pwr/index.html?ic=' + ic); await p.waitForTimeout(3500);
  await p.evaluate(i => { document.querySelectorAll('.ppf-ov').forEach(o => o.remove()); document.querySelectorAll('.dcs-tab')[i].click(); }, +tab); await p.waitForTimeout(1500);
  if (dia === '1') {
    const bad = await p.evaluate(() => {
      const M = PwrSysDiag.mimic(), k = document.getElementById('pwrMimic'), R = k.getBoundingClientRect(), s = R.width / k.offsetWidth, L = [], o = [];
      k.querySelectorAll('.mm-d,.mm-tag,.mm-note,.mm-lp,.mm-sm').forEach(e => { const q = e.getBoundingClientRect(); L.push({ n: e.className.split(' ')[0] + ':' + e.textContent.trim().slice(0, 12), x0: (q.left - R.left) / s, y0: (q.top - R.top) / s, x1: (q.right - R.left) / s, y1: (q.bottom - R.top) / s }); });
      L.forEach((a, i) => { M.seg.forEach(g => { const w = g[4] / 2, X0 = Math.min(g[0], g[2]) - w, X1 = Math.max(g[0], g[2]) + w, Y0 = Math.min(g[1], g[3]) - w, Y1 = Math.max(g[1], g[3]) + w; if (a.x0 < X1 + 1 && a.x1 > X0 - 1 && a.y0 < Y1 + 1 && a.y1 > Y0 - 1) o.push(a.n + ' × 管 ' + g.join()); }); L.slice(i + 1).forEach(c => { if (a.x0 < c.x1 && a.x1 > c.x0 && a.y0 < c.y1 && a.y1 > c.y0) o.push(a.n + ' × ' + c.n); }); }); return o;
    }); console.log('かぶり', bad.length, bad.join('\n'));
    await (await p.$('#pwrMimic')).screenshot({ path: out });
  } else await p.screenshot({ path: out });
  await b.close();
})();
