/* タービンの回転: 2号機のターニング、4号機の調速・過速度トリップ、7号機の SCS 逆流の警報。node tools/test_turbine_speed.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "..");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
{ // 2号機: 冷態停止 (タービンはトリップ中) でもターニングが軸を回す
  const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
  ["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/plants/engine-pwr.js", "js/pwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb));
  const b = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator("cold_shutdown"), "cold_shutdown"); b.act("lube-start"); b.act("tgear-on");
  for (let i = 0; i < 20; i++) b.step(1, 1); const r20 = b.tb.rpm; for (let i = 0; i < 40; i++) b.step(1, 1);
  ok(b.sim.turbineTripped && r20 > 1 && r20 < 3 && Math.abs(b.tb.rpm - 4) < 0.05, `2号機 ターニング 0→4 rpm (20 秒 ${r20.toFixed(1)}、60 秒 ${b.tb.rpm.toFixed(1)})`);
}
{ // 4号機
  const E = require("../js/plants/engine-bn800.js"), low = () => { const s = E.createSimulator("rated"); s.tgTrip("x"); for (let i = 0; i < 400; i++) s.step(5, 1); s.tgReset(); s.setTV(0); return s; };
  let s = low(), mx = 0; s.setSpeedTarget(1000); for (let i = 0; i < 200; i++) s.step(1, 1); ok(Math.abs(s.rpm - 1000) < 5, "4号機 保持回転数 1000 で保つ");
  s.setSpeedTarget(3000); for (let i = 0; i < 300; i++) { s.step(1, 1); mx = Math.max(mx, s.rpm); } ok(Math.abs(s.rpm - 3000) < 5 && mx < 3015, "4号機 3000 rpm で保つ (最高 " + mx.toFixed(0) + ")");
  s.syncOn = true; s.breaker(true); ok(s.brk, "4号機 並列できる"); ok(s.setSpeedTarget(1000) === false, "4号機 並列中は保持回転数を受け付けない");
  s = low(); s.setTV(0.05); mx = 0; for (let i = 0; i < 3000 && !s.tgTripped; i++) { s.step(0.2, 1); mx = Math.max(mx, s.rpm); } ok(s.tgTripped && mx >= 3300 && mx < 3400, "4号機 弁を手動で 5 % 開けたままだと 3,300 rpm で過速度トリップ");
  s = E.createSimulator("rated"); s.step(10, 1); s.breaker(false); mx = 0; for (let i = 0; i < 600; i++) { s.step(0.5, 1); mx = Math.max(mx, s.rpm); } ok(!s.tgTripped && mx > 3030 && mx < 3300 && Math.abs(s.rpm - 3000) < 5, "4号機 定格から遮断器を開いても 3000 rpm へ戻る (最高 " + mx.toFixed(0) + ")");
}
{ // 7号機: 弁が開いたまま昇速 → 自動閉、閉じ終われば警報が消える
  const s = require("../js/plants/engine-gthtr300.js").createSimulator("rated"); s.step(5, 1); let on = false; s.pv.scsIn.p = s.pv.scsOut.p = s.pv.scsIn.t = s.pv.scsOut.t = 1;
  for (let i = 0; i < 60; i++) { s.step(1, 1); on = on || s.getState().alarms.SCS_REVFLOW; } ok(on && !s.getState().alarms.SCS_REVFLOW && s.pvPos("scsIn") < 0.05, "7号機 SCS 逆流は弁が閉じ終わると消える");
}
process.exit(ng ? 1 : 0);
