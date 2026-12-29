#!/usr/bin/env node
/* 遮断器などの開閉器(入切のスイッチ)の持ち手の軸が、銘板の真ん中にあるか(全 10 号機・全タブ・PC とスマホ)。
 * 2026-12-28 ユーザーの指摘「レバーが下にズレてない？」: 絵の名前 .pk が、画面を詰める CSS(css/pack.css の .pk{height:100%})とぶつかり、軸が 13px 下がっていた。
 *   python3 -m http.server -d web 8400 を動かしてから node tools/test_pistol_center_browser.js */
"use strict";
const { chromium } = require("playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const U = { rbmk: "rbmk.html", pwr: "pwr/", bwr: "bwr/", bn800: "bn800/", candu6: "candu6/", vver1200: "vver1200/", gthtr300: "gthtr300/", steam: "steam/", gtcc: "gtcc/", hydro: "hydro/" };
let ng = 0, n = 0;
(async () => {
  const b = await chromium.launch(), Q = []; Object.keys(U).forEach(u => [[1600, 1000], [1280, 1024], [390, 844]].forEach(s => Q.push([u, s])));
  await Promise.all([0, 1, 2, 3].map(async () => { let q; while ((q = Q.shift())) {
    const [u, [width, height]] = q, p = await b.newPage({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500 }); p.on("pageerror", e => { ng++; console.log("NG", u, e.message); });
    await p.goto(BASE + U[u] + "?noprofile=1&ic=cold"); await p.waitForTimeout(1500);
    const r = await p.evaluate(async () => {
      const O = {}, T = [...document.querySelectorAll("button.tabbtn,[role=tab],button[data-tab],button[data-view]")];
      const look = () => document.querySelectorAll(".pps-pistol").forEach((h, i) => { if (!h.offsetWidth || O[i]) return; const q = e => h.querySelector(e).getBoundingClientRect(), a = q(".esc"), k = q(".pps-pk"), H = q(".pk-h"), z = a.width / 60;
        O[i] = { dx: (k.x + k.width / 2 - a.x - a.width / 2) / z, dy: (k.y + k.height / 2 - a.y - a.height / 2) / z, out: (H.bottom - a.bottom) / z }; });
      look(); for (const t of T) { if (!t.offsetWidth) continue; t.click(); await new Promise(r => setTimeout(r, 250)); look(); } return Object.values(O); });
    n += r.length; const bad = r.filter(o => Math.abs(o.dx) > 0.6 || Math.abs(o.dy) > 0.6 || o.out > 1); if (bad.length) { ng++; console.log("NG", u, width, JSON.stringify(bad.slice(0, 3))); }
    await p.close();
  } }));
  await b.close(); console.log(n + " 個"); console.log(ng || !n ? ng + " 件 NG" : "すべて ok"); process.exit(ng || !n ? 1 : 0);
})();
