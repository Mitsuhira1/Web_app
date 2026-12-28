// すべてのアナログメータ(丸い計器・縦の棒・横長の指示計・調節計・同期検定器)の針の動きを、全号機・全タブで 1 コマごとに測る(2026-12-28 ユーザーの指示「すべてのアナログメータで確認すること」)
// 暴れ = 1 コマ(1/60 秒)で目盛の 6 % より大きく飛ぶ、または 5 秒の間に 3 % より大きい往復を 5 回より多くする。同期検定器は 1 コマに 40 度より大きく飛ぶ・向きが 5 回より多く変わる
// 使い方: python3 -m http.server -d web 8400 を動かしてから  node tools/test_needles_browser.js [号機:初期条件[:昇速] …]
//   「:昇速」は、発電機の回転数を 0 → 定格まで 20 秒で上げながら測る(計算の中の回転数を直に動かす)
const { chromium } = require('playwright'), B = process.env.PPS_URL || 'http://127.0.0.1:8400/power-sim/';
const N = ['pwr', 'bwr', 'bn800', 'candu6', 'vver1200', 'gthtr300', 'steam', 'gtcc'], J = process.argv.slice(2).length ? process.argv.slice(2) : ['rbmk:rated', 'rbmk:cold_shutdown', 'rbmk:cold_shutdown:昇速', ...N.flatMap(u => [u + ':rated', u + ':cold', u + ':cold:昇速']), 'hydro:rated', 'hydro:standby', 'hydro:standby:昇速'];
(async () => {
  const b = await chromium.launch(), Q = J.slice(); let ng = 0;
  await Promise.all([0, 1, 2].map(async () => { let j; while ((j = Q.shift())) { let p; try {
    let [u, ic, up] = j.split(':'); if (ic === 'cold' && /pwr|bwr/.test(u)) ic = 'cold_shutdown';
    p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => localStorage.setItem('pps-snd', '0'));
    await p.goto(B + (u === 'rbmk' ? 'rbmk.html?noprofile=1' : u + '/?noprofile=1&ic=' + ic), { timeout: 90000 }); await p.waitForTimeout(2500);
    if (u === 'rbmk') { await p.evaluate(ic => { const e = document.querySelector(`[data-ic="${ic}"]`); if (e) e.click(); }, ic); await p.waitForTimeout(1500); }
    const r = await p.evaluate(async ([up, R]) => {
      document.querySelectorAll('.ppf-ov').forEach(o => o.remove()); const vis = e => e.getClientRects().length > 0, out = [], seen = { dial: 0, strip: 0, ma: 0, sync: 0 };
      const pos = { dial: e => { const h = e.getAttribute('height'); return e.tagName === 'rect' ? +h / 73 * 100 : (+/rotate\(([-\d.]+)/.exec(e.getAttribute('transform'))[1] + 120) / 2.4; }, sync: e => +/rotate\(([-\d.]+)/.exec(e.getAttribute('transform'))[1],
        strip: e => (parseFloat(e.style.left) || 0) + (parseFloat(e.style.translate) || 0) / Math.max(1, e.parentElement.clientWidth) * 100, ma: e => +/([-\d.]+)\)$/.exec(e.getAttribute('transform') || '0)')[1] };
      const T0 = performance.now(); if (up) { window.__up = setInterval(() => { const f = Math.min(1, (performance.now() - T0) / 20000); let o = null, g = x => { try { return (0, eval)(x); } catch (e) { return null; } }; if (R.o === 'mp') o = window[(R.u === 'gthtr300' ? 'gthtr' : R.u) + 'Mp'].sim(); else if (R.o === 'hyd') o = g('sim'); else if (R.u === 'gtcc') { o = g('sim'); if (o) o.stRpm = R.r * f; } else { const q = window.__rbmkBop ? window.__rbmkBop() : g('bop'); o = q && (q.tb || q._tb && q._tb.state); } if (o) { window.__upOk = 1; o[R.o === 'hyd' ? 'speedRpm' : 'rpm'] = R.r * f; if (o.syncOn === false) o.syncOn = true; } }, 16); }
      for (const t of [...document.querySelectorAll('#tabs button,.dcs-tab,.tabbtn')].filter((e, i, a) => a.indexOf(e) === i && vis(e))) {
        t.click(); await new Promise(r => setTimeout(r, 900));
        const L = []; const add = (k, s) => document.querySelectorAll(s).forEach(e => { if (vis(e.closest('svg') || e.parentElement)) { L.push([k, e]); seen[k]++; } });
        add('dial', '.ppd-ndl'); add('strip', '.strip .mk,.logstrip .mk,.bandbar .mk,.ptr,.needle'); add('sync', '#syncNeedle,#c8syncN,#b7syncN'); add('ma', '.ma-n,.ma-cmd');
        if (!L.length) continue; const S = L.map(() => []), t0 = performance.now(), at = [];
        while (performance.now() - t0 < 4500) { await new Promise(r => requestAnimationFrame(r)); at.push(performance.now()); L.forEach((q, i) => { let v = 0; try { v = pos[q[0]](q[1]); } catch (e) {} S[i].push(v); }); }
        L.forEach(([k, e], i) => { const v = S[i], lim = k === 'sync' ? 40 : 6, amp = k === 'sync' ? 10 : 3; let jump = 0, rev = 0, dir = 0, ext = v[0], acc = v[0];
          for (let q = 1, un = v[0]; q < v.length; q++) { let d = v[q] - v[q - 1]; if (k === 'sync') d -= 360 * Math.round(d / 360); if (at[q] - at[q - 1] < 40) jump = Math.max(jump, Math.abs(d)); un += d; if (dir >= 0 && un > ext || dir <= 0 && un < ext) { if (!dir && Math.abs(un - ext) > amp) dir = un > ext ? 1 : -1; if (dir) ext = un; } else if (dir && Math.abs(un - ext) > amp) { rev++; dir = -dir; ext = un; } }
          const pn = e.closest('.panel'), h = pn && pn.querySelector('.pttl,.phead'); if (jump > lim || rev > 5) out.push(`${t.textContent.trim()} › ${h ? h.textContent.trim().slice(0, 20) : ''} ${k} ${(e.closest('[id]') || {}).id || ''} 1コマの飛び ${jump.toFixed(1)} 往復 ${rev}`); });
      }
      clearInterval(window.__up); if (up && !window.__upOk) out.push('回転数を動かせなかった'); return [out, seen];
    }, [up, { u, r: { pwr: 1800, bwr: 1500, candu6: 1800, gthtr300: 3600, hydro: 360 }[u] || 3000, o: /bn800|candu6|vver1200|gthtr300/.test(u) ? 'mp' : u === 'hydro' ? 'hyd' : 'tb' }]);
    errs.forEach(e => r[0].push('画面の誤り ' + e)); ng += r[0].length; console.log((r[0].length ? 'NG ' : 'ok ') + j + ' 見た針 ' + JSON.stringify(r[1]) + (r[0].length ? '\n   ' + r[0].join('\n   ') : '')); } catch (e) { ng++; console.log('NG ' + j + ' ' + e.message.split('\n')[0]); } if (p) await p.close(); } }));
  await b.close(); console.log(ng ? ng + ' 件 NG' : 'すべて ok'); process.exit(ng ? 1 : 0);
})();
