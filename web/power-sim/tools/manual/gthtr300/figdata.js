/* 図の値を計算で作る → figdata.json(約 1 分)。node tools/manual/gthtr300/figdata.js
 * load : 定格から負荷設定を 10 MW ずつ 3 分ごとに 150 MW まで下げる(slow)、一度に下げる(fast)。[分, 電気出力 MW, 在庫量 %, バイパス弁 %, 炉出口 ℃]
 * cool : 定格からスクラムした後の燃料温度。gt = 4 分後に GT 復帰(60 ℃ で止める)、scs = SCS とバイパス弁 全閉、vcs = 何もしない、loca = 1 次系の破断で何もしない。[時間, ℃]
 * xe   : 定格の平衡から、スクラムした後(trip)と 50% にした後(half)のキセノン。[時間, 比] */
"use strict";
globalThis.window = globalThis;
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js");
globalThis.PPSFaults = require(J + "/plants/faults.js"); const E = globalThis.PowerPlantSimGTHTR = require(J + "/plants/engine-gthtr300.js"); require(J + "/motor-bus.js").install();
const mk = () => { const s = E.createSimulator("rated"); for (let i = 0; i < 60; i++) s.step(1, 1); return s; }, run = (s, n, f) => { for (let i = 0; i < n; i++) { s.step(1, 1); if (f) f(i); } };
function load(fast) {
  const s = mk(), A = []; if (fast) s.setLoad(150);
  for (let t = 0; t <= 60 * 60; t++) { if (t % 30 === 0) { const g = s.getState(); A.push([t / 60, Math.round(g.elecMW), +(g.inv * 100).toFixed(1), +(g.bypass * 100).toFixed(1), Math.round(g.tCoreOut)]); } if (!fast && t % 180 === 0 && s.loadSet > 150) s.setLoad(Math.max(150, s.loadSet - 10)); s.step(1, 1); }
  return A;
}
function cool(m) {
  const s = mk(), A = [[0, Math.round(s.tFuel)]], t0 = s.t; if (m === "loca") s.injectFault({ type: "he.leak", value: 6 }); else s.scramTrip("手動");
  for (let t = 1; t <= 72 * 3600; t++) {
    if (m === "gt" && t === 240) { s.tgReset(); s.setSfc(true); s.setInv(.4); }
    if (m === "gt" && !s.tgTripped && t > 240 && s.tGraph <= 60) { s.tgTrip("手動"); s.setScs(true); s._st = t; }
    if (m === "gt" && s._st && t > s._st && s.rpm < 100 && s.bypass > 0) s.setBypass(0);
    if (m === "gt" && s._st && t > s._st + 3600 && s.tGraph >= 200) { s.setBypassAuto(true); s.tgReset(); s.setSfc(true); }
    if (m === "scs") { if (t === 120) s.setScs(true); if (t > 600 && s.rpm < 100 && s.bypass > 0) s.setBypass(0); }
    s.step(1, 1); if (t % 600 === 0) A.push([+(t / 3600).toFixed(3), Math.round(s.tFuel)]);
  }
  return A;
}
function xe(half) { const s = mk(), A = [[0, 1]]; if (half) s.setLoad(137); else s.scramTrip("手動"); run(s, 48 * 3600, i => { if ((i + 1) % 1800 === 0) A.push([(i + 1) / 3600, +(s.Xe / s.xeNorm).toFixed(3)]); }); return A; }
const out = { load: load(false), fast: load(true), cool: {}, xe: { trip: xe(false), half: xe(true) } };
for (const m of ["gt", "scs", "vcs", "loca"]) { out.cool[m] = cool(m); const q = out.cool[m].filter(a => a[0] > .5), x = q.reduce((a, b) => b[1] > a[1] ? b : a); console.log(m, "最高", x, "終わり", q[q.length - 1]); }
console.log("load 炉出口 最高", Math.max(...out.load.map(a => a[4])), "fast", Math.max(...out.fast.map(a => a[4])));
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
