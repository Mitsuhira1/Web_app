// 主操作盤の容器の水位計(js/levels.js。2・5・6・8・9号機)の字の切れ・はみ出しと、棒が値どおり動くことを、日英露と 4 つの画面の大きさで見る。
// node tools/test_levels_browser.js [号機,…]   (web を 8400 番で出しておく)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), q = [], U = (process.argv[2] || 'pwr,candu6,vver1200,steam,gtcc').split(','); let ng = 0, n = 0;
  for (const u of U) for (const l of ['ja', 'en', 'ru']) q.push([u, l]);
  await Promise.all([0, 1, 2].map(async () => {
    while (q.length) {
      const [u, l] = q.shift(), p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(), er = [];
      p.on('pageerror', e => er.push('エラー ' + e.message));
      await p.addInitScript(l => { localStorage.setItem('pps-profile', JSON.stringify({ name: 't', icon: '', done: true })); localStorage.setItem('pps-snd', '0'); localStorage.setItem('pps-lang', l); localStorage.setItem('pps_lang', l); }, l);
      await p.goto('http://127.0.0.1:8400/power-sim/' + u + '/index.html?ic=rated', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2800);
      for (const [w, h] of [[1920, 1080], [1280, 1024], [1280, 800], [1366, 768]]) {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); n++;
        const r = await p.evaluate(() => {
          const o = [], W = document.querySelector('.lvw'); if (!W || !W.offsetWidth) return ['水位計が無い'];
          W.querySelectorAll('.stag,.slab').forEach(e => { const g = document.createRange(); g.selectNodeContents(e); const a = g.getBoundingClientRect(), c = e.getBoundingClientRect(); if (a.left < c.left - .5 || a.right > c.right + .5) o.push('札 ' + e.textContent + ' ' + (a.width - c.width).toFixed(1)); });
          W.querySelectorAll('svg').forEach(s => { const c = s.getBoundingClientRect(), T = [...s.querySelectorAll('text')].map(t => t.getBoundingClientRect()); T.forEach((a, i) => { if (a.left < c.left || a.right > c.right) o.push('目盛 ' + i); T.forEach((d, j) => { if (j > i && a.left < d.right - .5 && d.left < a.right - .5 && a.top < d.bottom - 2 && d.top < a.bottom - 2) o.push('目盛どうし ' + i + ',' + j); }); }); });
          W.querySelectorAll('.dwin,.win').forEach(e => { const c = e.getBoundingClientRect(), P = e.parentNode.getBoundingClientRect(); if (c.right > P.right + 1 || c.left < P.left - 1) o.push('窓が外 '); e.querySelectorAll('svg,small,.unit').forEach(t => { const g = document.createRange(); g.selectNodeContents(t); const a = t.tagName === 'svg' ? t.getBoundingClientRect() : g.getBoundingClientRect(); if (a.width && (a.left < c.left + 2 || a.right > c.right - 2)) o.push('窓の中 ' + t.tagName + ' ' + [a.left - c.left, c.right - a.right].map(v => v.toFixed(1))); }); });
          W.querySelectorAll('[data-b]').forEach(e => { if (!(+e.getAttribute('height') > 0)) o.push('棒が 0'); });
          const P = W.closest('.b4p').getBoundingClientRect(), c = W.getBoundingClientRect(); if (c.right > P.right || c.bottom > P.bottom) o.push('欄の外'); return o;
        });
        if (r.length) { ng++; console.log('NG', u, l, w + 'x' + h, r.join(' / ')); }
      }
      if (er.length) { ng++; console.log('NG', u, l, er[0]); } await p.context().close();
    }
  }));
  await b.close(); console.log(ng ? 'NG ' + ng : 'ok', n + ' 条件'); process.exit(ng ? 1 : 0);
})();
