/* 図の値を計算で作る → figdata.json。node tools/manual/candu6/figdata.js
 * htp : 定格で HTP を 1 台止めた時の [秒, 中性子出力 %, 1次流量 %, MCA %]
 * xe  : 定格の平衡から停止(trip)・60 %(p60)・30 %(p30)にした時の Xe 相対 [時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js");
const E = require(J + "/plants/engine-candu6.js");
const mk = () => { const s = E.createSimulator("rated"); s.step(60, 1); return s; };
const h = mk(), H = [[0, 100, 100, 0]]; h.pumpStop(2);
for (let t = 1; t <= 600; t++) { h.step(1, 1); if (t <= 30 || t % 5 === 0) H.push([t, +(h.n * 100).toFixed(1), +(h.flowFrac * 100).toFixed(1), +(h.mca[0] * 100).toFixed(0)]); }
// Xe・I の式と定数は engine-candu6.js と同じ(出力はすぐ p になるとする。停止の後の最大 1.72・8 時間は、計算の炉で通した値と同じ)
const LI = 2.87e-5, LX = 2.09e-5, YI = .0639, YX = .00237, SP = 6.5e-5, X0 = (YI + YX) / (LX + SP);
function xe(p) {
  let I = YI / LI, X = X0; const A = [[0, 1]];
  for (let t = 10; t <= 48 * 3600; t += 10) { I += (YI * p - LI * I) * 10; X += (YX * p + LI * I - LX * X - SP * p * X) * 10; if (t % 1800 === 0) A.push([t / 3600, +(X / X0).toFixed(3)]); }
  return A;
}
const out = { htp: H, xe: { trip: xe(0), p60: xe(.6), p30: xe(.3) } };
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out));
console.log("最大", ...Object.keys(out.xe).map(k => k + " " + Math.max(...out.xe[k].map(a => a[1]))), "最低出力", Math.min(...H.map(a => a[1])));
