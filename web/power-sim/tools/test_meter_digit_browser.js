/* 横長の指示計・調節計の針(棒)と、その横の 7 セグの値が合っているか(2026-12-28 ユーザーの指摘「7セグとメータが同期されてない致命的欠陥」)。全号機・全タブ。
 * 針の位置を目盛の範囲から値に直し、7 セグの値と比べる(差が目盛の 2.5 % か、LED の素子 1 個の幅まで。振り切れは端に張り付いていればよい)。落ち着いた時と、出力を下げている途中の両方。
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_meter_digit_browser.js [号機:初期条件 …] */
"use strict";
const { chromium } = require("playwright"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const U = ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], J = process.argv.slice(2).length ? process.argv.slice(2) : U.flatMap(u => [u + ":rated", u + ":trip", u + ":cold"]);
let ng = 0;
(async () => {
  const b = await chromium.launch(), Q = J.slice();
  await Promise.all([0, 1, 2, 3].map(async () => { let j; while ((j = Q.shift())) {
    let [u, ic] = j.split(":"); const trip = ic === "trip", c = ic === "cold" ? (/pwr|bwr|rbmk/.test(u) ? "cold_shutdown" : u === "hydro" ? "standby" : "cold") : "rated";
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); await p.addInitScript(() => localStorage.setItem("pps-snd", "0"));
    await p.goto(B + (u === "rbmk" ? "rbmk.html?noprofile=1" : u + "/?noprofile=1&ic=" + c), { timeout: 90000 }); await p.waitForTimeout(2000);
    if (u === "rbmk") { await p.evaluate(c => { const e = document.querySelector('[data-ic="' + c + '"]'); if (e) e.click(); }, c); await p.waitForTimeout(1000); }
    const r = await p.evaluate(async ([trip, u]) => {
      document.querySelectorAll(".ppf-ov").forEach(o => o.remove()); const vis = e => e && e.getClientRects().length > 0, wait = ms => new Promise(r => setTimeout(r, ms)), out = []; let n = 0;
      const num = s => { const v = parseFloat(String(s || "").replace(/[−‒–]/g, "-").replace(/[^\d.+\-eE]/g, "")); return isFinite(v) ? v : null; };
      if (trip) { const e = [...document.querySelectorAll('button[data-bact="tg-trip"],button[data-act="tg-trip"],#tripBtn,#rejBtn,button[data-bact="trip"]')][0]; if (e) e.click(); await wait(2500); }
      for (const t of [...document.querySelectorAll("#tabs button,.dcs-tab,.tabbtn")].filter(vis)) {
        t.click(); await wait(1800); const tab = t.textContent.trim(), L = [];
        document.querySelectorAll(".strip,.logstrip,.bandbar,.gstrip,.srow").forEach(e => {
          const bar = e.querySelector(".bar.em,.scale.em,.track.em,.gauge.em"), nd = bar && bar.querySelector(".mk,.ptr,.needle"), sr = e.querySelector(".seg7sr"); if (!vis(bar) || !nd || !sr) return;
          const rg = (bar.dataset.range || "").split(",").map(Number); let lo = rg[0], hi = rg[1];
          if (!(hi > lo)) { const v = [...bar.querySelectorAll(".tk,.sc,.scl,.tv")].map(x => num(x.textContent)).filter(x => x !== null); if (v.length < 2) return; lo = Math.min(...v); hi = Math.max(...v); }
          L.push([e, () => { const q = bar.getBoundingClientRect(), m = nd.getBoundingClientRect(); return [num(sr.textContent), lo + (hi - lo) * ((+(/(-?[\d.]+)%/.exec(nd.style.left) || [0, 0])[1]) / 100 + (parseFloat(nd.style.translate) || 0) / bar.clientWidth), lo, hi]; }, (e.querySelector(".nm,.lab,.lbl") || {}).textContent || e.innerText.slice(0, 20) + "#" + nd.id, 2 / bar.clientWidth]);
        });
        document.querySelectorAll(".ma").forEach(e => {
          if (!vis(e)) return; const sr = e.querySelector(".ma-dig .seg7sr"), tx = [...e.querySelectorAll("svg.ma-m text")].map(x => [num(x.textContent), +x.getAttribute("y") - 2.875]).filter(x => x[0] !== null && /^[\d,.\-−]+$/.test("" + x[0]) || x[0] === 0); if (!sr || tx.length < 2) return;
          const a = tx[0], z = tx[tx.length - 1], lo = Math.min(a[0], z[0]), hi = Math.max(a[0], z[0]), at = c => { const g = e.querySelector(c); if (!g || g.getAttribute("display") === "none") return null; const y = +/([-\d.]+)\)/.exec(g.getAttribute("transform") || "0)")[1]; return a[0] + (y - a[1]) / (z[1] - a[1]) * (z[0] - a[0]); };
          L.push([e, () => { const v = num(sr.textContent), c = [at(".ma-cmd"), at(".ma-n")].filter(x => x !== null); return [v, c.sort((x, y) => Math.abs(x - v) - Math.abs(y - v))[0], lo, hi]; }, e.textContent.trim().slice(0, 14)]);
        });
        n += L.length; const bad = new Map();
        for (let k = 0; k < (trip ? 10 : 6); k++) { L.forEach(([e, f, nm, px]) => { const [v, w, lo, hi] = f(); if (v === null || w === undefined) return; const cv = Math.max(lo, Math.min(hi, v)), d = Math.abs(cv - w) / (hi - lo); if (d > Math.max(trip ? .06 : .025, px || 0)) (bad.get(e) || bad.set(e, []).get(e)).push(`${nm} 7セグ ${v} / 針 ${w.toFixed(2)}(${lo}〜${hi})`); }); await wait(250); }
        for (const [e, l] of bad) if (l.length >= (trip ? 10 : 4)) out.push(tab + " › " + l[l.length - 1]);
      } return [n, out];
    }, [trip, u]);
    ng += r[1].length; console.log((r[1].length ? "NG   " : "ok   ") + j + " 見た組 " + r[0] + (r[1].length ? "\n       " + r[1].join("\n       ") : "")); await p.close();
  } })); await b.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
