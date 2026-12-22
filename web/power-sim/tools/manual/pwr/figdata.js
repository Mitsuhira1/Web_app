/* 図の値を計算で作る → figdata.json(約 1 分)。node tools/manual/pwr/figdata.js
 * gov: 定格からガバナ弁を 100→70% へ 1 分に 5% で閉じる(制御棒 自動・手動)。[秒, 熱出力%, 平均温度, SG圧力]
 * xe : 定格の平衡から、出力 0・50% にした後のキセノン(engine-pwr.js と同じ式・定数)。[時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "../../..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/plants/engine-pwr.js", "js/pwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb, { filename: f }));
function gov(auto) {
  const b = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator("rated"), "rated"), s = b.sim, A = []; let v = 1;
  for (let i = 0; i < 90; i++) b.step(1, 1); if (auto) s.setRodAuto(true); for (let i = 0; i < 120; i++) b.step(1, 1);
  for (let t = 0; t <= 1200; t++) {
    if (v > 0.7001) { v = Math.max(0.7, v - 0.05 / 60); s.setTurbineValve(v); }
    const g = s.getState(); if (t % 10 === 0) A.push([t, +(g.powerFrac * 100).toFixed(1), +g.tAvgC.toFixed(2), +g.sgPressureMPa.toFixed(3)]); b.step(1, 1);
  }
  return A;
}
const src = fs.readFileSync(path.join(BASE, "js/plants/engine-pwr.js"), "utf8"), E = { LN2: Math.LN2 };
["LAMBDA_I", "LAMBDA_XE", "GAMMA_I", "GAMMA_XE", "SIGMA_XE_CM2", "PHI_RATED", "XE_BURN_RATED"].forEach(n => { E[n] = Function(...Object.keys(E), "return " + src.match(new RegExp("[ ,]" + n + " = ([^;,]+)[;,]"))[1])(...Object.values(E)); });
function xe(n) {
  const wI = E.GAMMA_I / (E.GAMMA_I + E.GAMMA_XE), wX = 1 - wI, l = E.LAMBDA_XE, b = E.XE_BURN_RATED, A = []; let I = 1, X = 1;
  for (let t = 0; t <= 48 * 3600; t += 10) { if (t % 1800 === 0) A.push([t / 3600, +X.toFixed(2)]); I += E.LAMBDA_I * (n - I) * 10; X += ((l + b) * (wX * n + wI * I) - (l + b * n) * X) * 10; }
  return A;
}
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify({ gov: { auto: gov(true), man: gov(false) }, xe: { trip: xe(0), half: xe(0.5) } }).replace(/\],\[/g, "],\n["));
