// 系統図・配管図(js/mimic.js の図)で、名札・字・7 セグの窓・指示計・ランプが、管やほかの札とかぶっていないか、図の外へ出ていないかを見る。
// 管が容器・箱の下に隠れている所は数えない(その点で一番上に描かれている物を見る)。
// node tools/test_mimic_overlap_browser.js [号機,…] [ja|en|ru] [画像の出力先]   (web を 8400 番で出しておく)
const { chromium } = require('playwright');
(async () => {
  const q = (process.argv[2] || 'rbmk,pwr,bwr,bn800,candu6,vver1200,gthtr300,steam,gtcc,hydro').split(','), l = process.argv[3] || 'ja', out = process.argv[4], b = await chromium.launch(); let N = 0, ng = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (q.length) {
      const u = q.shift(), p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: out ? 1.5 : 1 })).newPage();
      p.on('pageerror', e => { ng++; console.log(u, 'エラー', e.message); });
      await p.addInitScript(l => { localStorage.setItem('pps-profile', JSON.stringify({ name: 't', icon: '', done: true })); localStorage.setItem('pps-snd', '0'); localStorage.setItem('pps-lang', l); localStorage.setItem('pps_lang', l); }, l);
      await p.goto('http://127.0.0.1:8400/power-sim/' + (u === 'rbmk' ? 'rbmk.html' : u + '/index.html') + '?ic=rated', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2600);
      await p.addStyleTag({ content: '.mm .mm-svg *{pointer-events:visiblePainted !important}.mm .mm-svg{pointer-events:auto !important}' });
      const n = await p.evaluate(() => { document.querySelectorAll('.ppf-ov').forEach(o => o.remove()); return document.querySelectorAll('.dcs-tab').length; });
      for (let i = 0; i < n; i++) {
        await p.evaluate(i => document.querySelectorAll('.dcs-tab')[i].click(), i); await p.waitForTimeout(300);
        const subs = await p.evaluate(() => [...document.querySelectorAll('#sysBar button')].filter(e => e.offsetWidth).length);
        for (let j = 0; j < Math.max(1, subs); j++) {
          if (subs) { await p.evaluate(j => [...document.querySelectorAll('#sysBar button')].filter(e => e.offsetWidth)[j].click(), j); await p.waitForTimeout(300); }
          const R = await p.evaluate(() => [...document.querySelectorAll('.mm')].filter(k => k.offsetWidth && k.getBoundingClientRect().width > 50).map(k => {
            const K = k.getBoundingClientRect(), s = K.width / k.offsetWidth, L = [], o = [], C = Object.values(PPMimic.C || {}).filter(c => typeof c === 'string').map(c => c.toLowerCase());
            k.querySelectorAll('.mm-d,.mm-tag,.mm-note,.mm-lp,.mm-em>.bar,.mm-em.nr>.bar text,.mm-em>small,.mm-pt').forEach(e => { const face = e.closest('.mm-em.nr'), inFace = face && face.querySelector('small') && !e.closest('.mcr'); /* 細い計器は倍率を目盛板の中に書く: 枠ではなく数字と比べる */ if (e.matches('.bar') && inFace) return; if (e.matches('text') ? !inFace : !e.offsetWidth) return; let r = e.getBoundingClientRect(); if (e.matches('.mm-note,.mm-em>small')) { const g = document.createRange(); g.selectNodeContents(e); r = g.getBoundingClientRect(); } L.push({ n: String(e.className.baseVal !== undefined ? 'mm-em' : e.className).split(' ')[0].slice(3) + '「' + e.textContent.trim().replace(/\s+/g, ' ').slice(0, 14) + '」', e, x0: r.left, y0: r.top + (e.matches('.mm-note') ? 2 * s : 0), x1: r.right, y1: r.bottom - (e.matches('.mm-note') ? 2 * s : 0) }); });
            const at = a => [Math.round((a.x0 - K.left) / s), Math.round((a.y0 - K.top) / s)].join();
            L.forEach((a, i) => {
              if (a.x0 < K.left - .5 || a.x1 > K.right + .5 || a.y0 < K.top - .5 || a.y1 > K.bottom + .5) o.push(a.n + ' ' + at(a) + ' 図の外');
              const hit = {}; for (let x = a.x0; ; x = Math.min(a.x1, x + 2 * s)) { for (let y = a.y0; ; y = Math.min(a.y1, y + 2 * s)) {
                const t = document.elementsFromPoint(x, y).find(e => e.ownerSVGElement && k.contains(e)); if (t) { const c = (t.getAttribute('stroke') || '').toLowerCase(), w = +t.getAttribute('stroke-width'); if (C.includes(c) && w >= 2.5 && t.getAttribute('fill') === 'none') hit[c] = (hit[c] || 0) + 1; }
                if (y >= a.y1) break; } if (x >= a.x1) break; }
              Object.keys(hit).forEach(c => { if (hit[c] > 1) o.push(a.n + ' ' + at(a) + ' × 管 ' + c + ' ' + hit[c]); });
              L.slice(i + 1).forEach(c => { const w = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0), h = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0); if (w > 1 * s && h > 1 * s) o.push(a.n + ' ' + at(a) + ' × ' + c.n + ' ' + (w / s).toFixed(0) + 'x' + (h / s).toFixed(0)); });
            });
            return { id: k.id, m: L.length, o };
          }));
          for (const r of R) { N++; if (r.o.length) { ng += r.o.length; console.log(u + ' ' + i + '-' + j + ' ' + r.id + '(' + r.m + ')\n   ' + r.o.join('\n   ')); } }
          if (out) { let k = 0; for (const m of await p.$$('.mm')) if (await m.isVisible()) await m.screenshot({ path: `${out}/${u}-${i}-${j}-${k++}.png` }); }
        }
      }
      await p.context().close();
    }
  }));
  await b.close(); console.log(ng ? 'NG ' + ng : 'ok', N + ' 枚'); process.exit(ng ? 1 : 0);
})();
