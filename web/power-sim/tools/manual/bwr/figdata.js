/* 図の値を計算で作る → figdata.json(約 10 秒)。node tools/manual/bwr/figdata.js
 * flow: 定格から再循環速度を 100→80% へ 30 秒ごとに 5% 下げる。[秒, 熱出力%, 炉心流量%, 圧力 MPa, 水位 mm]
 * xe : 定格の平衡から、出力 0・50% にした後のキセノン(engine-bwr.js の計算)。[時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "../../..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/bop-common.js", "js/plants/engine-bwr.js", "js/bwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb, { filename: f }));
const b = new sb.BwrBOP.BwrBOP(sb.PowerPlantSimBWR.createSimulator("rated"), "rated"), s = b.sim, flow = [];
for (let i = 0; i < 120; i++) b.step(1, 1);
for (let t = 0; t <= 600; t++) { if (t >= 60 && t < 180 && t % 30 === 0) s.setRecircSpeed(s.pumpCmd - 0.05); const g = s.getState(); if (t % 5 === 0) flow.push([t, +(g.thermalFrac * 100).toFixed(1), +(g.flowFrac * 100).toFixed(1), +g.pressureMPa.toFixed(3), Math.round(g.waterLevelM * 1000)]); b.step(1, 1); }
const src = fs.readFileSync(path.join(BASE, "js/plants/engine-bwr.js"), "utf8"), E = { LN2: Math.LN2 };
["LAMBDA_I", "LAMBDA_XE", "GAMMA_I", "GAMMA_XE"].forEach(n => { E[n] = Function(...Object.keys(E), "return " + src.match(new RegExp("[ ,]" + n + " = ([^;,]+)[;,]"))[1])(...Object.values(E)); });
E.XE_BURN_RATED = sb.PowerPlantSimBWR.XE_BURN_RATED;
function xe(n) {
  const wI = E.GAMMA_I / (E.GAMMA_I + E.GAMMA_XE), wX = 1 - wI, l = E.LAMBDA_XE, k = E.XE_BURN_RATED, A = []; let I = 1, X = 1;
  for (let t = 0; t <= 48 * 3600; t += 10) { if (t % 1800 === 0) A.push([t / 3600, +X.toFixed(2)]); I += E.LAMBDA_I * (n - I) * 10; X += ((l + k) * (wX * n + wI * I) - (l + k * n) * X) * 10; }
  return A;
}
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify({ flow, xe: { trip: xe(0), half: xe(0.5) } }).replace(/\],\[/g, "],\n["));
