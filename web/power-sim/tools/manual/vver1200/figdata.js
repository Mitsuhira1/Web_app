/* 図の値を計算で作る → figdata.json(約 2 分)。node tools/manual/vver1200/figdata.js
 * heat : 冷態停止で ГЦН 4 台を起動し、余熱除去を切った後(OP-VVER1200-02)。[秒, 冷却材 平均 ℃, 1 次圧 MPa, 主蒸気圧 MPa]
 * load : 定格から負荷設定を 6 分ごとに 100 MW ずつ 890 MW まで下げる。補給はしない。[秒, 電気出力 MWe, 第 10 群 %, 主蒸気圧 MPa]
 * xe   : 定格の平衡から、出力 0・50% にした後のキセノン(engine-vver1200.js と同じ式・定数)。[時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), BASE = path.join(__dirname, "../../..");
const P = require(path.join(BASE, "js/plants/engine-vver1200.js"));
const src = fs.readFileSync(path.join(BASE, "js/plants/engine-vver1200.js"), "utf8"), num = n => +src.match(new RegExp("[ ,]" + n + " = ([-\\d.e]+)"))[1];
const run = (s, n) => { for (let i = 0; i < n; i++) s.step(1, 1); };
function heat() {
  const s = P.createSimulator("cold"), A = []; run(s, 120); for (let i = 0; i < 4; i++) s.pumpStart(i); s.setRhr(false); s.setFeedPumps(1); s.setCW(true); const t0 = s.t;
  while (s.t - t0 <= 5 * 3600) { A.push([Math.round(s.t - t0), +s.tCool.toFixed(1), +s.p1.toFixed(2), +s.steamP.toFixed(2)]); run(s, 300); } return A;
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
out.xe.N = [[mx(out.xe.trip)[0] + 5, mx(out.xe.trip)[1] - .05, "定格から АЗ"], [15, +(out.xe.half[30][1] - .28).toFixed(2), "定格から 50 % へ"]];
console.log("xe max", mx(out.xe.trip), mx(out.xe.half), "0h", out.xe.trip[48], "heat", out.heat.filter((a, i) => i % 6 === 0).join(" | "), "load", out.load.filter((a, i) => i % 12 === 0).join(" | "));
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
