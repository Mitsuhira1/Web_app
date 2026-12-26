/* 10号機: 待機 (吸出し管ゲート・バイパス弁・入口弁 全閉) から OP-HYDRO-01 の手順 3 のとおりに水路の弁を開き、発電と揚水を起動できるか。node tools/test_hydro_standby.js
 * 前の手順書は「開いているのを確かめる」だけで、起動が断られた (2026-12-26) */
"use strict";
globalThis.window = globalThis; globalThis.PPBopCommon = require("../js/bop-common.js"); globalThis.PPSFaults = require("../js/plants/faults.js"); globalThis.PPValves = require("../js/plants/pipe-valves.js");
const E = globalThis.PowerPlantSimHydro = require("../js/plants/engine-hydro.js"), HB = require("../js/hydro-bop.js");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
for (const [mode, ja] of [["gen", "発電"], ["pump", "揚水"]]) {
  const s = E.createHydroSimulator("standby"), b = new HB.HydroBOP(s, "standby", { malfunctions: false }), all = (p, v) => [1, 2, 3, 4, 5, 6].every(k => Math.abs(s.pvPos(p + k) - v) < 0.01);
  const run = (n, f) => { let i = 0; for (; i < n && !(f && f()); i++) b.step(1, 1); return i; };
  ok(all("dg", 0) && all("iv", 0) && typeof b.act("grp-1-" + mode) === "string", ja + ": 弁が閉じている間は起動できない");
  b.act("opu-start-2"); b.act("cw-start-2"); run(10); for (let k = 1; k <= 6; k++) s.valveCmd("dg" + k, true);
  const t1 = run(300, () => all("dg", 1)); [0, 1, 2].forEach(i => s.sysValve(i, true)); const t2 = run(300, () => all("iv", 1) && all("byp", 0));
  ok(t1 <= 125 && t2 <= 110, ja + ": 吸出し管ゲート " + t1 + " 秒、入口弁とバイパス弁 " + t2 + " 秒で並び終わる");
  s.setUnitsOnline(2); s.setPowerDemandMW(100); s.setAirAll(true); run(5); const r = b.act("grp-1-" + mode); const t3 = run(400, () => s.synchronized); run(120);
  const g = s.getState(); ok(r === true && s.synchronized && s.mode === (mode === "gen" ? "generate" : "pump"), ja + ": 起動 " + r + "、" + t3 + " 秒で並列、" + (mode === "gen" ? g.grossMW : g.pumpInputMW).toFixed(0) + " MW");
}
console.log(ng ? ng + " 件 NG" : "全部 ok"); process.exit(ng ? 1 : 0);
