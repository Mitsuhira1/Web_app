/* 3号機: 主蒸気隔離弁は隔離の信号で弁そのものが閉じ、信号が消えても運転員が開けるまで閉じたまま。
 * 給水加熱器が外れると給水温度の指示(45-24)も下がる。(2026-12-23) */
"use strict";
const B = require("../js/plants/engine-bwr.js"), Q = require("../js/bwr-bop.js");
let bad = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) { bad++; process.exitCode = 1; } };
const mk = () => { const sim = B.createSimulator("bwr", "rated"), bop = new Q.BwrBOP(sim); return { sim, bop, run: n => { for (let i = 0; i < n; i++) bop.step(1, 1); } }; };
const pos = s => [1, 2, 3, 4].map(k => Math.min(s.pvPos("msivI" + k), s.pvPos("msivO" + k)));
{ const { sim, run } = mk(); run(20);
  sim.injectFault({ type: "msiv.spuriousClose", value: 1 }); run(20);
  ok(sim.getState().msivLinesOpen === 3 && pos(sim)[0] === 0 && pos(sim)[1] === 1, "1 系列の誤閉で、その系列の弁が閉じる");
  ok(typeof sim.valveCmd("msivI1", true) === "string" && sim.pvPos("msivI1") === 0, "信号がある間は開かない");
  sim.clearAllFaults(); run(60); ok(sim.getState().msivLinesOpen === 3, "信号が消えても閉じたまま");
  sim.valveCmd("msivI1", true); sim.valveCmd("msivO1", true); run(35); ok(sim.getState().msivLinesOpen === 4 && !sim.scramActive, "運転員が開けると約 30 秒で 4/4 開"); }
{ const { sim, bop, run } = mk(); run(20); bop.act("loop-lost"); run(10);
  ok(sim.getState().msivLinesOpen === 0 && sim.getState().msivOpenFrac === 0, "外部電源喪失で 0/4 開"); bop.act("loop-ok"); run(60);
  ok(sim.getState().msivLinesOpen === 0, "復電だけでは開かない"); }
{ const { sim, run } = mk(); run(20); [1, 2, 3].forEach(k => sim.valveCmd("msivI" + k, false)); run(3); ok(sim.scramActive, "手で 3 系列閉じるとスクラム"); }
{ const { sim, bop, run } = mk(); run(20); sim.injectFault({ type: "feed.heaterLoss", value: 35 }); run(350);   // 約 8 分で水位低スクラムになり、その後は抽気が無くなって 42 ℃ まで下がる
  ok(Math.abs(bop.feedTempC - 183) < 1.5 && Math.abs(bop.feedTempC - sim.getState().feedTempC) < 1.5, "加熱器の喪失で給水温度の指示が 183 ℃ に下がる (" + bop.feedTempC.toFixed(1) + ")"); }
{ const { sim, bop, run } = mk(); run(20); bop.act("hph-off"); bop.act("hph-off"); run(1); ok(sim._fsum("feed.heaterLoss") === 55, "高圧加熱「切」を続けて押しても、低下は 1 回分"); }
console.log(bad ? bad + " 件 不合格" : "全部合格");
