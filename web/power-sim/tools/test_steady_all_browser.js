// 全号機・全タブで、何も操作していない時に「暴れる」所を探す: ①字の往復(1 秒の内に A→B→A) ②字の書き換えで部品の位置・幅が動く ③同じ字のまま中身を作り直す所
// (2026-12-28 ユーザーの指示「ここが暴れる。いい加減にして」。表は PPPut.tbl と、列の幅を決めた colgroup で作る)
// 使い方: python3 -m http.server -d web 8400 を動かしてから  node tools/test_steady_all_browser.js [号機[:初期条件] …]
const { chromium } = require('playwright'), B = process.env.PPS_URL || 'http://127.0.0.1:8400/power-sim/';
const J = process.argv.slice(2).length ? process.argv.slice(2) : ['rbmk', 'pwr:rated', 'pwr:cold_shutdown', 'bwr:rated', 'bn800:rated', 'candu6:rated', 'vver1200:rated', 'gthtr300:rated', 'steam:rated', 'gtcc:rated', 'hydro:rated', 'hydro:standby'];
(async () => {
  const b = await chromium.launch(), Q = J.slice(); let ng = 0;
  await Promise.all([0, 1, 2].map(async () => { let j; while ((j = Q.shift())) {
    const [u, ic] = j.split(':'), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
    await p.addInitScript(() => { localStorage.setItem('pps-snd', '0'); });
    await p.goto(B + (u === 'rbmk' ? 'rbmk.html?noprofile=1' : u + '/?noprofile=1&ic=' + (ic || 'rated')), { timeout: 90000 }); await p.waitForTimeout(2500);
    if (u === 'rbmk') { await p.evaluate(() => { const e = document.querySelector('[data-ic="rated"]'); if (e) e.click(); }); await p.waitForTimeout(1000); }
    const r = await p.evaluate(async () => {
      document.querySelectorAll('.ppf-ov').forEach(o => o.remove()); const out = [], vis = e => e.getClientRects().length > 0, wait = ms => new Promise(r => setTimeout(r, ms));
      for (const t of [...document.querySelectorAll('#tabs button,.dcs-tab,.tabbtn')].filter((e, i, a) => a.indexOf(e) === i && vis(e))) {
        t.click(); await wait(700);
        const root = document.querySelector('#simStage') || document.body, tab = t.textContent.trim(), log = new Map(), same = new Map();
        const name = e => { const q = e.closest('.panel'), h = q && q.querySelector('.pttl,.phead,.mp'); return (h ? h.textContent.trim().slice(0, 22) : '') + ' ' + (e.id || (e.dataset && (e.dataset.bv || e.dataset.v)) || e.className && e.className.baseVal === undefined && e.className || e.tagName); };
        const texts = [...root.querySelectorAll('*')].filter(e => vis(e) && !e.closest('#simbar,#sysBar,.dcs-top,canvas') && [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()) && !e.closest('.seg7sr') && !e.querySelector('.seg7sr'));
        const S7 = [...root.querySelectorAll('svg.seg7')].filter(vis), look = e => [...e.querySelectorAll('path')].map(q => q.getAttribute('d')).join('|');   // 7 セグは、読み上げ用の隠れた字でなく、描いてある桁を見る
        const prv7 = S7.map(look);
        const boxes = [...root.querySelectorAll('.panel,.panel td,.panel th,.panel button,.panel .ind,.panel .dig,.panel .unit,.panel .lab,.panel .tagplate,.panel .tno')].filter(vis);
        const pos = boxes.map(e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.width, q.height]; }), mv = new Map();
        const mo = new MutationObserver(l => l.forEach(m => { if (m.type === 'childList' && m.removedNodes.length && m.addedNodes.length && [...m.addedNodes].map(x => x.textContent).join('') === [...m.removedNodes].map(x => x.textContent).join('') && [...m.addedNodes].some(x => x.textContent.trim())) same.set(m.target, (same.get(m.target) || 0) + 1); }));
        mo.observe(root, { childList: true, subtree: true });
        const T0 = performance.now(), prev = texts.map(e => e.textContent); let k = 0;
        while (performance.now() - T0 < 4000) {
          await new Promise(r => requestAnimationFrame(r)); const now = performance.now();
          texts.forEach((e, i) => { const s = e.textContent; if (s !== prev[i]) { (log.get(e) || log.set(e, []).get(e)).push([now, prev[i], s]); prev[i] = s; } });
          if (k % 3 === 0) S7.forEach((e, i) => { const s = look(e); if (s !== prv7[i]) { (log.get(e) || log.set(e, []).get(e)).push([now, prv7[i], s, (e.parentNode.querySelector('.seg7sr') || {}).textContent]); prv7[i] = s; } });
          if (k++ % 6 === 0) boxes.forEach((e, i) => { if (!e.isConnected) return; const q = e.getBoundingClientRect(), o = pos[i]; if (Math.abs(q.left - o[0]) > .6 || Math.abs(q.top - o[1]) > .6 && !e.closest('button') || Math.abs(q.width - o[2]) > .6) mv.set(e, (mv.get(e) || 0) + 1); });
        }
        mo.disconnect();
        for (const [e, l] of log) { const n = l.filter((q, i) => i && q[0] - l[i - 1][0] < 1000 && q[2] === l[i - 1][1]).length; if (n > 1) out.push(tab + ' › ' + name(e) + ' 往復 ' + n + '回 ' + (l[0][3] ? l.slice(0, 5).map(q => q[3]).join('→') : l[0][1].slice(0, 12) + '→' + l[0][2].slice(0, 12))); }
        if (mv.size) out.push(tab + ' › ' + [...new Set([...mv.keys()].map(name))].slice(0, 4).join(' / ') + ' 位置・幅が動く ' + mv.size + '個');
        for (const [e, n] of same) if (n > 4) out.push(tab + ' › ' + name(e) + ' 同じ字の作り直し ' + n + '回');
      }
      return out;
    });
    ng += r.length; console.log((r.length ? 'NG ' : 'ok ') + j + (r.length ? '\n   ' + r.join('\n   ') : '')); await p.close();
  } })); await b.close(); console.log(ng ? ng + ' 件 NG' : 'すべて ok'); process.exit(ng ? 1 : 0);
})();
