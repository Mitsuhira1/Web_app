/* 調節計(M/A ステーション)の 自動/手動 と同じ物を切り替える つまみ・押ボタンが、同じタブに無いか(2026-12-28 ユーザーの指摘「ここボタンとロータリスイッチ一緒なのおかしいでしょ」)。
 * 見た目の名前でなく、実際に押して、同じタブの調節計の 自動/手動 の灯が一緒に変わるかで見る。
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_dup_auto_browser.js [号機…] */
"use strict";
const { chromium } = require("playwright"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const U = process.argv.slice(2).length ? process.argv.slice(2) : ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"];
const TAB = "#tabs button,.tabs button,[data-view],[data-tab]"; let ng = 0;
(async () => {
  const b = await chromium.launch(), Q = U.slice();
  await Promise.all([0, 1, 2, 3].map(async () => { let u; while ((u = Q.shift())) {
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); await p.goto(B + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&ic=rated", { timeout: 90000 }); await p.waitForTimeout(2000);
    const r = await p.evaluate(async TAB => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), vis = e => e.getClientRects().length > 0, out = []; let n = 0;
      const tabs = [...document.querySelectorAll(TAB)].filter(x => vis(x) && x.tagName === "BUTTON");
      const lamps = () => [...document.querySelectorAll(".ma")].filter(vis).map(m => { const on = [...m.querySelectorAll("button")].filter(x => /^(自動|AUTO)$/.test(x.textContent.trim()))[0]; return [m.textContent.replace(/\s+/g, " ").trim().slice(0, 14), on ? on.className : null]; });
      for (const t of tabs.length ? tabs : [null]) { if (t) { t.click(); await wait(500); }
        const bs = [...document.querySelectorAll("button")].filter(x => !x.closest(".ma") && /^(自動|手動|AUTO|MAN|MANUAL)$/.test(x.textContent.trim()) && (vis(x) || (x.parentElement && vis(x.parentElement))));
        for (const k of ["手動", "自動"]) for (const x of bs.filter(x => x.textContent.trim()[0] === k[0] || (k === "手動" ? /^MAN/ : /^AUTO/).test(x.textContent.trim()))) {
          const a = lamps(); x.click(); await wait(350); const c = lamps(); n++;
          a.forEach((q, i) => { if (c[i] && q[1] !== null && q[1] !== c[i][1]) out.push((t ? t.textContent.trim() : "主操作盤") + ": 「" + (x.closest(".pps-cells>div,.oprow") || x.parentElement).textContent.replace(/\s+/g, " ").trim().slice(0, 24) + "」" + (x.id || x.dataset.bact || x.dataset.act || x.dataset.a || "") + " ＝ 調節計「" + q[0] + "」"); }); } }
      return { out: [...new Set(out)], n };
    }, TAB);
    console.log((r.out.length ? "NG   " : "ok   ") + u + " 押した 自動/手動 " + r.n + " 個、重なり " + r.out.length + (r.out.length ? "\n       " + r.out.join("\n       ") : "")); ng += r.out.length; await p.close();
  } })); await b.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
