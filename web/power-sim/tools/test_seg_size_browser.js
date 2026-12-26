// 全号機・全タブ: 7 セグの数字(セグメント)の大きさが、同じ段の窓でそろっているか、数字が枠の内側から離れて単位にかぶらないかを確かめる(2026-12-26)
// 使い方: python3 -m http.server -d web 8400 を動かしてから  node tools/test_seg_size_browser.js [号機…]   画面の大きさ: PPS_SIZES=1920x1080,1280x800  言葉: PPS_LANGS=ja,en,ru
const { chromium } = require('playwright');
const U = process.env.PPS_URL || 'http://127.0.0.1:8400/power-sim/';
const ALL = ['rbmk', 'pwr', 'bwr', 'bn800', 'candu6', 'vver1200', 'gthtr300', 'steam', 'gtcc', 'hydro'];
const PL = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const SIZES = (process.env.PPS_SIZES || '1920x1080,1280x800').split(',').map(s => s.split('x').map(Number));
const LANGS = (process.env.PPS_LANGS || 'ja').split(','), IC = process.env.PPS_IC || 'rated', SHOT = process.env.PPS_SHOT;
function check() {
  const S = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--board-scale')) || 1, out = []; let n = 0, lo = 99, hi = 0;
  document.querySelectorAll('svg.seg7').forEach(s => {
    const b = s.getBoundingClientRect(), w = s.closest('.bz'); if (!b.width || !w) return;
    const q = w.getBoundingClientRect(), k = q.width / w.offsetWidth, h = b.height / S, big = w.offsetHeight >= 28, mm = w.matches('.mm-d');
    const el = w.id || (w.querySelector('[data-bv],[data-mm],[data-bind],[data-v]') || { dataset: {} }).dataset, id = typeof el === 'string' ? el : Object.values(el)[0] || w.className;
    const pn = (((w.closest('.panel,.sect') || document.body).querySelector('.tagplate,.tagno,.tag.y')) || {}).textContent, say = t => out.push(t + ' ' + pn + ' ' + id + '「' + w.textContent.trim() + '」');
    n++; if (!big) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    // 図の倍率が小さい時(横長で低い画面)は、窓の高さに入る .97 倍まで(js/bezel.js)。それでも 1 枚の図の中では同じ大きさ
    const m = mm && w.closest('.mm'), want = big ? 14 : m ? Math.min(12.26, 14.42 * .97 * m.getBoundingClientRect().width / m.offsetWidth / S) : 12.26;
    if (Math.abs(h - want) > .2) say('大きさ ' + h.toFixed(1));
    const r = parseFloat(w.style.getPropertyValue('--bz-r')) || 3, L = (b.left - q.left) / k - 3, R = (q.right - b.right) / k - r, T = (b.top - q.top) / k - 2.5, B = (q.bottom - b.bottom) / k - 2.5;
    if (L < 1.9 || R < 1.9) say('左右のすき間 ' + L.toFixed(1) + '/' + R.toFixed(1));
    if (T < 1.9 || B < 1.9) say('上下のすき間 ' + T.toFixed(1) + '/' + B.toFixed(1));
    const u = w.querySelector(':scope>small,:scope>.unit');
    if (u && u.textContent.trim() && u.getClientRects().length) { const g = document.createRange(); g.selectNodeContents(u); const t = g.getBoundingClientRect(); if (t.width && (t.left < q.right - r * k - .6 * k || t.right > q.right + .6 * k)) say('単位が面の外'); }
  });
  return { n, lo, hi, out };
}
(async () => {
  const b = await chromium.launch(), jobs = []; let ng = 0;
  for (const lang of LANGS) for (const [width, height] of SIZES) for (const pl of PL) jobs.push({ pl, width, height, lang });
  async function run({ pl, width, height, lang }) {
    const x = await b.newContext({ viewport: { width, height } }), p = await x.newPage(), bad = []; let n = 0, lo = 99, hi = 0;
    p.on('pageerror', e => bad.push('エラー ' + e.message));
    await p.addInitScript(l => { try { localStorage.setItem('pps-lang', l); } catch (e) { } }, lang);
    await p.goto(U + (pl === 'rbmk' ? 'rbmk.html' : pl + '/index.html') + '?ic=' + IC); await p.waitForTimeout(3000);
    await p.evaluate(() => document.querySelectorAll('.ppf-ov').forEach(o => o.remove()));
    const tabs = await p.evaluate(() => document.querySelectorAll('.dcs-tab').length);
    for (let i = 0; i < tabs; i++) {
      const t = await p.evaluate(i => { const e = document.querySelectorAll('.dcs-tab')[i]; e.click(); return e.textContent.trim(); }, i); await p.waitForTimeout(1000);
      const r = await p.evaluate(check); n += r.n; if (r.lo < 99) lo = Math.min(lo, r.lo); hi = Math.max(hi, r.hi); [...new Set(r.out)].forEach(o => bad.push(t + ': ' + o));
      // 系統盤の中の切替(全体監視・配管操作・系統ごと)も見る
      const subs = await p.evaluate(() => [...document.querySelectorAll('#sysBar button')].filter(e => e.getBoundingClientRect().width).length);
      for (let j = 1; j < subs; j++) {
        const st = await p.evaluate(j => { const e = [...document.querySelectorAll('#sysBar button')].filter(e => e.getBoundingClientRect().width)[j]; if (!e) return ''; e.click(); return e.textContent.trim(); }, j); await p.waitForTimeout(700);
        const r = await p.evaluate(check); n += r.n; [...new Set(r.out)].forEach(o => bad.push(t + '/' + st + ': ' + o));
        if (SHOT) await p.screenshot({ path: SHOT + '/' + [pl, width, lang, i, j].join('-') + '.png' });
      }
      if (SHOT) await p.screenshot({ path: SHOT + '/' + [pl, width, lang, i].join('-') + '.png' });
    }
    if (tabs < 5 || n < 60) bad.push('調べた窓が少なすぎる');
    if (bad.length) ng++;
    console.log((bad.length ? 'NG ' : 'ok ') + pl + ' ' + width + '×' + height + ' ' + (await p.evaluate(() => document.documentElement.lang)) + ' 窓 ' + n + ' 数字の高さ ' + lo.toFixed(1) + '〜' + hi.toFixed(1) + (bad.length ? '\n   ' + bad.join('\n   ') : ''));
    await x.close();
  }
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await run(jobs.shift()); }));
  await b.close(); console.log(ng ? 'NG ' + ng + ' 件' : 'すべて ok'); process.exit(ng ? 1 : 0);
})();
