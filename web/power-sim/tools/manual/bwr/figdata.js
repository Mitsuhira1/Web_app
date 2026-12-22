/* 図の値を計算で作る → figdata.json(約 1 分)。node tools/manual/bwr/figdata.js
 * spd : 定格から再循環速度を 100→75% へ 1 分に 5% で下げる。[秒, 熱出力%, 炉心流量%, 電気出力 MWe]
 * map : OP-BWR-05 の停止(down)の運転点。[炉心流量%, 熱出力%]
 * xe  : 定格の平衡から、出力 0・50% にした後のキセノン(engine-bwr.js と同じ式・定数)。[時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "../../..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/bop-common.js", "js/plants/engine-bwr.js", "js/bwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb, { filename: f }));
const mk = () => new sb.BwrBOP.BwrBOP(sb.PowerPlantSimBWR.createSimulator("rated"), "rated");
function spd() {
  const b = mk(), s = b.sim, A = []; let v = 1;
  for (let i = 0; i < 600; i++) b.step(1, 1);
  for (let t = 0; t <= 1200; t++) {
    if (t % 60 === 0 && t >= 60 && v > 0.751) { v -= 0.05; s.setRecircSpeed(v); }
    const g = s.getState(); if (t % 5 === 0) A.push([t, +(g.thermalFrac * 100).toFixed(1), +(g.flowFrac * 100).toFixed(1), Math.round(b.getState().core.electricMW)]); b.step(1, 1);
  }
  return A;
}
function down() {
  const b = mk(), s = b.sim, A = [], w = n => { for (let i = 0; i < n; i++) { if (i % 10 === 0) { const g = s.getState(); A.push([+(g.flowFrac * 100).toFixed(1), +(g.thermalFrac * 100).toFixed(1)]); } b.step(1, 1); } }, rod = n => { while (n--) { s.moveRods(1 / 48); w(60); } };
  w(60); for (let v = .95; v >= .749; v -= .05) { s.setRecircSpeed(v); w(60); } rod(3);
  b.act("rfp-stop-2"); b.act("cp-stop-2");
  for (let v = .7; v >= .449; v -= .05) { s.setRecircSpeed(v); w(60); } rod(1);
  b.act("recirc-slow-1"); w(60); b.act("recirc-slow-2"); w(60); rod(3); w(60);
  return A;
}
const src = fs.readFileSync(path.join(BASE, "js/plants/engine-bwr.js"), "utf8"), P = sb.PowerPlantSimBWR, E = { LN2: Math.LN2 };
["LAMBDA_I", "LAMBDA_XE", "GAMMA_I", "GAMMA_XE"].forEach(n => { E[n] = Function(...Object.keys(E), "return " + src.match(new RegExp("[ ,]" + n + " = ([^;,]+)[;,]"))[1])(...Object.values(E)); });
const find = (o, k, d = 0) => { if (!o || typeof o !== "object" || d > 3) return; if (typeof o[k] === "number") return o[k]; for (const q in o) { const r = find(o[q], k, d + 1); if (r) return r; } };
E.XE_BURN_RATED = find(P, "XE_BURN_RATED");
function xe(n) {
  const wI = E.GAMMA_I / (E.GAMMA_I + E.GAMMA_XE), wX = 1 - wI, l = E.LAMBDA_XE, b = E.XE_BURN_RATED, A = []; let I = 1, X = 1;
  for (let t = 0; t <= 48 * 3600; t += 10) { if (t % 1800 === 0) A.push([t / 3600, +X.toFixed(2)]); I += E.LAMBDA_I * (n - I) * 10; X += ((l + b) * (wX * n + wI * I) - (l + b * n) * X) * 10; }
  return A;
}
const out = { spd: spd(), down: down(), xe: { trip: xe(0), half: xe(0.5) } };
console.log("burn", E.XE_BURN_RATED, "xe max", Math.max(...out.xe.trip.map(a => a[1])), out.xe.trip.find(a => a[1] === Math.max(...out.xe.trip.map(x => x[1]))), "xe half max", Math.max(...out.xe.half.map(a => a[1])));
console.log(out.spd.filter((a, i) => i % 12 === 0).map(a => a.join("/")).join(" ")); console.log(out.down.filter((a, i) => i % 6 === 0).map(a => a.join("/")).join(" "));
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
