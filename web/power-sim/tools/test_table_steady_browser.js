// 一覧表(2号機 4 ループ個別監視・3号機 再循環・8号機 ミル・10号機 水圧管)の数字が、毎コマ書き直されたり、丸めの境目で往復したりしないかを確かめる(2026-12-26「この計器が荒ぶる」)
// 使い方: python3 -m http.server -d web 8400 を動かしてから  node tools/test_table_steady_browser.js
const { chromium } = require('playwright');
const U = process.env.PPS_URL || 'http://127.0.0.1:8400/power-sim/';
const JOBS = [['pwr', 'view-core', 'loopTblBody', 'rated', 'ja'], ['pwr', 'view-core', 'loopTblBody', 'cold_shutdown', 'ja'], ['bwr', 'view-core', 'loopTblBody', 'rated', 'ja'], ['bwr', 'view-core', 'loopTblBody', 'rated', 'en'],
  ['steam', 'view-coal', 'millTblBody', 'rated', 'ja'], ['steam', 'view-coal', 'millTblBody', 'rated', 'ru'], ['hydro', 'view-waterway', 'psTblBody', 'rated', 'ja'], ['hydro', 'view-waterway', 'psTblBody', 'rated', 'en']];
(async () => {
  const b = await chromium.launch(); let ng = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (JOBS.length) {
      const [pl, view, id, ic, lang] = JOBS.shift(), x = await b.newContext({ viewport: { width: 1920, height: 1080 } }), p = await x.newPage(), bad = [];
      p.on('pageerror', e => bad.push('エラー ' + e.message));
      await p.addInitScript(l => { try { localStorage.setItem('pps-lang', l); } catch (e) { } }, lang);
      await p.goto(U + pl + '/index.html?ic=' + ic); await p.waitForTimeout(2500);
      const ok = await p.evaluate(async id => {
        document.querySelectorAll('.ppf-ov').forEach(o => o.remove());
        for (const t of document.querySelectorAll('.dcs-tab')) { t.click(); await new Promise(r => setTimeout(r, 500)); const e = document.getElementById(id); if (e && e.offsetWidth && e.rows.length) return true; } return false;
      }, id);
      if (!ok) bad.push('表が見つからない');
      const r = ok && await p.evaluate(id => new Promise(res => {
        const T = document.getElementById(id), log = {}; let times = [], prev = null; const t0 = performance.now();
        (function f() {
          const now = performance.now(), c = [...T.querySelectorAll('td')].map(e => e.textContent); let ch = false;
          if (prev) c.forEach((t, i) => { if (t !== prev[i]) { ch = true; (log[i] = log[i] || []).push([now, prev[i], t]); } });
          if (ch) times.push(now); prev = c; if (now - t0 < 6000) requestAnimationFrame(f); else {
            const back = []; Object.values(log).forEach(l => l.forEach((q, i) => { if (i && q[0] - l[i - 1][0] < 900 && q[2] === l[i - 1][1]) back.push(q[1] + '→' + q[2]); }));
            res({ n: times.length, back, text: c.join(' '), empty: c.filter(t => !t.trim()).length });
          }
        })();
      }), id);
      if (r) { if (r.n > 8) bad.push('6 秒で ' + r.n + ' 回書き直した'); if (r.back.length) bad.push('往復 ' + r.back.join(' ')); if (r.empty) bad.push('空の欄'); if (/NaN|undefined|-0(\.0+)?( |$)/.test(r.text)) bad.push('値がおかしい ' + r.text); if (lang !== 'ja' && /[ぁ-ん一-龥]/.test(r.text)) bad.push('日本語が残る ' + r.text); }
      if (bad.length) ng++; console.log((bad.length ? 'NG ' : 'ok ') + [pl, ic, lang].join(' ') + ' ' + (r ? '書き直し ' + r.n + ' 回 ' + r.text.slice(0, 70) : '') + (bad.length ? '\n   ' + bad.join('\n   ') : '')); await x.close();
    }
  }));
  await b.close(); console.log(ng ? 'NG ' + ng + ' 件' : 'すべて ok'); process.exit(ng ? 1 : 0);
})();
