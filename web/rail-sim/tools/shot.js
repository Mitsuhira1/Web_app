/* 画面を撮り、はみ出し・重なりを調べる。web/ を 8400 番で出しておく。
 * node tools/shot.js 出力 [幅 高さ 始めの時 進める分 左の画面 右の画面 倍率 障害]  (始めの時 0 = 始めの設定画面) */
const { chromium } = require('playwright');
(async () => {
  const [, , out, W = 1920, H = 1080, h = 10, min = 5, a = 'yard', b = 'dia', sc = 1, fault = 0, st = 7, more = ''] = process.argv, br = await chromium.launch(), p = await br.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: +sc }), err = [];
  p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.goto('http://localhost:8400/rail-sim/'); await p.waitForTimeout(300); if (+h) {
    await p.evaluate(h => { const s = document.querySelector('[name=start]'); s.options[0].value = h; s.value = h; }, h); await p.selectOption('[name=fault]', String(fault)); await p.click('#f button'); await p.waitForSelector('#m1 .bar', { timeout: 60000 }); await p.evaluate(() => RS.hold(true));
    const names = { yard: '在線・進路', dia: 'ダイヤ', ops: '運転整理', call: '通告', equip: '設備状態', help: '取扱' };
    for (const [m, t] of [['#m1', a], ['#m2', b]]) await p.click(`${m} .bar button:text-is("${names[t]}")`);
    await p.evaluate(({ min, st, more }) => { RS.w.run(min * 60); if (more) new Function('w', more)(RS.w); document.querySelectorAll('[data-i="' + st + '"]').forEach(b => b.click()); RS.draw.now(); }, { min: +min, st, more }); await p.waitForTimeout(400);
  }
  await p.screenshot({ path: out });
  const bad = await p.evaluate(() => { const o = [], vis = e => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== 'hidden'; }; if (document.documentElement.scrollWidth > innerWidth) o.push('横はみ出し');
    document.querySelectorAll('button,output,select,th,.cap,.tt').forEach(e => { if (!vis(e)) return; const r = e.getBoundingClientRect(); if (r.right > innerWidth + 1 || (r.bottom > innerHeight + 1 && !e.closest('.list,.steps,.col,.log,.help')) || e.scrollWidth > e.clientWidth + 1 && e.tagName !== 'SELECT') o.push('切れ ' + e.textContent.slice(0, 20)); });
    document.querySelectorAll('svg').forEach(s => { const S = s.getBoundingClientRect(), t = [...s.querySelectorAll('text')].filter(e => e.textContent && vis(e)).map(e => [e.textContent, e.getBoundingClientRect(), e]), k = S.width / s.width.baseVal.value;
      t.forEach(q => { if (q[1].left < S.left - 1 || q[1].right > S.right + 1 || q[1].top < S.top - 1 || q[1].bottom > S.bottom + 3) o.push('外 ' + q[0]); }); for (let i = 0; i < t.length; i++) for (let j = 0; j < i; j++) { const a = t[i][1], c = t[j][1], x = Math.min(a.right, c.right) - Math.max(a.left, c.left), y = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (x > 1 * k && y > 3.5 * k && !(t[i][2].closest('.hit') !== t[j][2].closest('.hit') && (t[i][2].closest('.hit') || t[j][2].closest('.hit')) && !s.parentNode.matches('#board'))) o.push('重なり ' + t[i][0] + '/' + t[j][0]); } }); return [...new Set(o)]; });
  console.log(W + 'x' + H, err.length ? err : 'エラーなし', bad.length ? bad.slice(0, 40) : 'はみ出し・重なりなし'); await br.close(); if (err.length || bad.length) process.exitCode = 1;
})();
