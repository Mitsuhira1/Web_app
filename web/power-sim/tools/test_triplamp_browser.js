/* トリップ・停止の押ボタン(カバー付き)は、作動している間 光る。全 10 号機。使い方: 8400 で配信してから node tools/test_triplamp_browser.js [号機…] */
"use strict";
const { chromium } = require("playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", U = ["rbmk", "pwr", "bwr", "steam", "gtcc", "hydro", "bn800", "candu6", "vver1200", "gthtr300"];
let ng = 0; const only = process.argv.slice(2);
(async () => {
  const br = await chromium.launch(), L = U.filter(u => !only.length || only.includes(u)); let k = 0;
  const work = async () => { while (k < L.length) { const u = L[k++], url = BASE + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&ic=rated", p = await br.newPage({ viewport: { width: 1600, height: 1000 } });
    let n = 1; for (let i = 0; i < n; i++) {
      await p.goto(url); await p.waitForTimeout(1200);
      const r = await p.evaluate(async i => {
        const B = [...document.querySelectorAll(".pps-guard:not(.pps-mate) .gb,.azguard:not(.clear):not(.plain) .azwell button")], g = B[i], h = g.closest(".azguard"), lit = () => { const s = getComputedStyle(g.querySelector("span") && g.classList.contains("gb") ? g.querySelector("span") : g); return s.backgroundImage + s.backgroundColor; };
        const a = lit(); h.querySelector(".azcover").click(); await new Promise(r => setTimeout(r, 800)); const b = lit(); g.disabled = false; g.click(); await new Promise(r => setTimeout(r, 1500));
        return { n: B.length, name: g.getAttribute("aria-label") || g.textContent, off: !/255, 106, 80/.test(a), on: /255, 106, 80/.test(lit()) };
      }, i); n = r.n; const good = r.off && r.on; if (!good) ng++; console.log((good ? "ok   " : "NG   ") + u + " " + r.name + ": 押す前 " + (r.off ? "消灯" : "点灯") + "、作動中 " + (r.on ? "点灯" : "消灯"));
    } await p.close(); } };
  await Promise.all([1, 2, 3, 4].map(work)); await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
