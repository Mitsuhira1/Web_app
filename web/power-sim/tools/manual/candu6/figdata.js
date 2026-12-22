/* 図の値を計算で作る → figdata.json(約 5 分)。node tools/manual/candu6/figdata.js
 * htp : 定格で HTP を 1 台止めた時の [秒, 中性子出力 %, 1次流量 %, MCA %]
 * xe  : 定格の平衡から停止(trip)・60 %(p60)・30 %(p30)にした時の Xe 相対 [時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js");
const E = require(J + "/plants/engine-candu6.js");
const mk = () => { const s = E.createSimulator("rated"); s.step(60, 1); return s; };
const h = mk(), H = [[0, 100, 100, 0]]; h.pumpStop(2);
for (let t = 1; t <= 600; t++) { h.step(1, 1); if (t <= 30 || t % 5 === 0) H.push([t, +(h.n * 100).toFixed(1), +(h.flowFrac * 100).toFixed(1), +(h.mca[0] * 100).toFixed(0)]); }
function xe(p) {
  const s = mk(), x = () => +(s.Xe / s.xeNorm).toFixed(3), A = [[0, x()]];
  if (p) { s.setMode("alternate"); s.setPowerSet(p); } else s.tripSDS1("");
  for (let t = 1; t <= 96; t++) { s.step(1800, 1); A.push([t / 2, x()]); }
  return A;
}
const out = { htp: H, xe: { trip: xe(0), p60: xe(.6), p30: xe(.3) } };
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out));
console.log("最大", ...Object.keys(out.xe).map(k => k + " " + Math.max(...out.xe[k].map(a => a[1]))), "最低出力", Math.min(...H.map(a => a[1])));
