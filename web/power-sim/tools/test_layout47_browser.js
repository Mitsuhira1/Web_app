// 4〜7号機: 全タブで、枠どうしの重なり・盤の外や枠の外へのはみ出しが無いか、隠した灯が出ていないか、主操作盤の記録計が見えるかを確かめる(2026-12-22)
// 使い方: python3 -m http.server -d web 8400 を動かしてから  node tools/test_layout47_browser.js [号機…]
const { chromium } = require('playwright');
const U = process.env.PPS_URL || 'http://127.0.0.1:8400/power-sim/';
const PL = process.argv.slice(2).length ? process.argv.slice(2) : ['bn800', 'candu6', 'vver1200', 'gthtr300'];
const SIZES = [[1280, 800], [1280, 1024], [1920, 1080]];
function check() {
  const R = e => e.getBoundingClientRect(), out = [], st = R(document.querySelector('#simStage') || document.body);
  const name = e => ((e.querySelector('.tagno') || {}).textContent || (e.querySelector('.phead,.pttl') || {}).textContent || e.id || '?').slice(0, 20);
  const v = [...document.querySelectorAll('.panel,#tripBox')].filter(e => R(e).width > 20 && R(e).height > 5);
  v.forEach((e, a) => {
    const x = R(e);
    if (x.bottom > st.bottom + 1 || x.right > st.right + 1) out.push('盤の外 ' + name(e));
    v.slice(a + 1).forEach(f => {
      if (e.contains(f) || f.contains(e)) return; const y = R(f);
      if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) out.push('重なり ' + name(e) + '×' + name(f));
    });
    const o = [...e.querySelectorAll('*')].find(c => { let y = R(c); if (c.matches('.unit,small') && c.firstChild) { const g = document.createRange(); g.selectNodeContents(c); y = g.getBoundingClientRect(); }   /* 単位は、箱でなく描いてある字で見る */ return y.width && y.height && !c.closest('svg') && getComputedStyle(c).visibility !== 'hidden' && (y.bottom > x.bottom + 2 || y.right > x.right + 2); });
    if (o) out.push('枠の外 ' + name(e) + ' ' + (o.id || o.className || o.tagName));
  });
  if ([...document.querySelectorAll('.lamp[hidden]')].some(e => R(e).width)) out.push('隠した灯が出ている');
  const c = document.getElementById('rec'), q = c && R(c);
  if (q && q.width && document.elementFromPoint(q.left + q.width / 2, q.bottom - 3) !== c) out.push('記録計が隠れている');
  return { n: v.length, out };
}
(async () => {
  const b = await chromium.launch(); let ng = 0;
  await Promise.all(PL.map(async pl => {
    for (const [width, height] of SIZES) {
      const x = await b.newContext({ viewport: { width, height } }), p = await x.newPage(), bad = []; let panels = 0;
      p.on('pageerror', e => bad.push('エラー ' + e.message));
      await p.goto(U + pl + '/index.html?ic=rated'); await p.waitForTimeout(2500);
      await p.evaluate(() => document.querySelectorAll('.ppf-ov').forEach(o => o.remove()));
      const n = await p.evaluate(() => document.querySelectorAll('.tabbtn').length);
      for (let i = 0; i < n; i++) {
        const t = await p.evaluate(i => { const e = document.querySelectorAll(".tabbtn")[i]; if (!e.offsetWidth) return ""; e.click(); return e.textContent; }, i); await p.waitForTimeout(400);
        const r = await p.evaluate(check); panels += r.n; r.out.forEach(o => bad.push(t + ': ' + o));
      }
      if (n < 5 || panels < 40) bad.push('調べた枠が少なすぎる');
      if (bad.length) ng++;
      console.log((bad.length ? 'NG ' : 'ok ') + pl + ' ' + width + '×' + height + ' タブ ' + n + '・枠 ' + panels + (bad.length ? ' ' + bad.join(' | ') : ''));
      await x.close();
    }
  }));
  await b.close(); console.log(ng ? 'NG ' + ng + ' 件' : 'すべて ok'); process.exit(ng ? 1 : 0);
})();
