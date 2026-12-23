/* 図の値を計算で作る → figdata.json(約 2 分)。node tools/manual/vver1200/figdata.js
 * heat : OP-VVER1200-02 のとおりの昇温。ГЦН 1 台で 110 ℃、その後 4 台と БРУ-К 手動で 1 時間 20 ℃ 以内。[秒, 冷却材 平均 ℃, 1 次圧 MPa, 主蒸気圧 MPa]
 * load : 定格から負荷設定を 6 分ごとに 100 MW ずつ 890 MW まで下げる。補給はしない。[秒, 電気出力 MWe, 第 10 群 %, 主蒸気圧 MPa]
 * xe   : 定格の平衡から、出力 0・50% にした後のキセノン(engine-vver1200.js と同じ式・定数)。[時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), BASE = path.join(__dirname, "../../..");
const P = require(path.join(BASE, "js/plants/engine-vver1200.js"));
const src = fs.readFileSync(path.join(BASE, "js/plants/engine-vver1200.js"), "utf8"), num = n => +src.match(new RegExp("[ ,]" + n + " = ([-\\d.e]+)"))[1];
const run = (s, n) => { for (let i = 0; i < n; i++) s.step(1, 1); };
function heat() {
  const s = P.createSimulator("cold"), A = []; run(s, 120); s.setCW(true); s.pumpStart(0); run(s, 60); s.setRhr(false); s.setFeedPumps(1); const t0 = s.t;
  // 開度の目安(手順書の表)を直線でつなぎ、10 分ごとの上昇が 2.5〜3.2 ℃ を外れたら少し直す
  const G = [[110, 30], [125, 24], [140, 16], [155, 10], [170, 8], [185, 5], [200, 3.5], [220, 2.5], [240, 1.5], [250, 1], [300, 1]], g = T => { let i = 1; while (i < G.length - 1 && T > G[i][0]) i++; const a = G[i - 1], b = G[i]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (T - a[0]) / (b[0] - a[0]))); };
  let four = 0, k = 1, last = s.tCool, mx = 0;
  for (let t = 0; t <= 26 * 3600; t += 600) {
    const T = s.tCool, d = T - last; last = T; A.push([Math.round(s.t - t0), +T.toFixed(1), +s.p1.toFixed(2), +s.steamP.toFixed(2)]);
    if (s.steamP > 7.0) break;
    if (s.p1 > 6.5) s.geIso = false;
    if (four) { mx = Math.max(mx, d); if (d > 3.2) k *= 1.12; else if (d < 2.5) k *= 0.88; }
    if (!four && T >= 110) { four = 1; s.setBruK(0.3); run(s, 60); for (let i = 1; i < 4; i++) { s.pumpStart(i); run(s, 60); } k = 1; last = s.tCool; t += 240; }
    if (four) s.setBruK(Math.max(0.005, k * g(s.tCool) / 100));
    if (four && T >= 250 && s.makeup === "off" && s.boron > 8) { s.setMakeup("dilute"); }
    run(s, 600);
  }
  console.log("昇温 1 時間の最大", Math.max(...A.map((a, i) => i > 5 && A[i - 6][1] > 111 ? a[1] - A[i - 6][1] : 0)).toFixed(1), "10 分の最大", mx.toFixed(2), "4 台からの時刻と温度", A.filter((a, i) => i % 6 === 0).map(a => (a[0] / 3600).toFixed(1) + "h " + a.slice(1)).join(" | ")); return A;
}
function load() {
  const s = P.createSimulator("rated"), A = []; run(s, 300); const t0 = s.t; let L = 1190; s.setLoad(L);
  for (let t = 0; t <= 1800; t += 10) { if ([120, 480, 840].includes(t)) s.setLoad(L -= 100); A.push([t, Math.round(s.elec), +(s.rod[9] * 100).toFixed(1), +s.steamP.toFixed(3)]); run(s, 10); } return A;
}
function xe(n) {
  const lI = num("L_I"), lX = num("L_XE"), yI = num("Y_I"), yX = num("Y_XE"), sp = num("SIG_PHI"), eq = (yI + yX) / (lX + sp), A = []; let I = yI / lI, X = eq;
  for (let t = 0; t <= 48 * 3600; t += 10) { if (t % 1800 === 0) A.push([t / 3600, +(X / eq).toFixed(3)]); I += (yI * n - lI * I) * 10; X += (yX * n + lI * I - lX * X - sp * n * X) * 10; } return A;
}
const out = { heat: heat(), load: load(), xe: { trip: xe(0), half: xe(0.5) } };
const mx = a => a.reduce((p, q) => q[1] > p[1] ? q : p);
out.xe.N = [[mx(out.xe.trip)[0] + 5, mx(out.xe.trip)[1] - .05, "定格から АЗ"], [33, 1.0, "定格から 50 % へ"]];
console.log("xe max", mx(out.xe.trip), mx(out.xe.half), "0h", out.xe.trip[48], "heat", out.heat.filter((a, i) => i % 6 === 0).join(" | "), "load", out.load.filter((a, i) => i % 12 === 0).join(" | "));
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
