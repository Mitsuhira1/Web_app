/* 5号機: 定格から OP-CANDU6-05 の手順 1〜8 のとおりに止めて冷やせるか、EOP-CANDU6-11 で漏えいの後に冷やせるか、OP-CANDU6-01 で SDC の弁を閉じてから昇圧できるか。node tools/test_candu6_op05.js
 * 前の手順書は 200 ℃ で減圧へ進み、SDC 入口・出口弁を開く操作が無く、約 198 ℃ から冷えなかった (2026-12-26) */
"use strict";
globalThis.window = globalThis; globalThis.PPSFaults = require("../js/plants/faults.js"); globalThis.PPValves = require("../js/plants/pipe-valves.js");
const E = require("../js/plants/engine-candu6.js");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const run = (s, n, f) => { let i = 0; for (; i < n && !(f && f()); i++) s.step(1, 1); return i; }, mn = t => (t / 60).toFixed(0) + " 分";
const sdcOpen = s => { s.valveCmd("sdcIn", true); s.valveCmd("sdcOut", true); return run(s, 100, () => s.pvPos("sdcIn") >= 1 && s.pvPos("sdcOut") >= 1); };
{ // OP-05
  const s = E.createSimulator("rated"); run(s, 60);
  s.setLoadRate(0.5); s.setLoad(80); run(s, 3000, () => s.elec <= 82); s.setFeedPumps(1); run(s, 120);
  s.setMode("alternate"); s.breaker(false); s.tgTrip("手動"); run(s, 120); s.setPowerSet(0.01); run(s, 120); s.tripSDS1("手動"); run(s, 60);
  ok(s.valveCmd("sdcIn", true) !== true && s.pvPos("sdcIn") === 0, "熱い間は SDC 入口弁が開かない"); s.valveCmd("sdcIn", false);
  s.setCsdv(0.04); let last = s.tCool, t = 0, dmax = 0, pz = 1;
  while (s.tCool > 175 && t < 14400) { t += run(s, 300, () => { pz = Math.min(pz, s.pzrLevel); return s.tCool <= 175; }); const d = last - s.tCool; last = s.tCool; dmax = Math.max(dmax, d); if (s.tCool > 175) { if (d < 5) s.setCsdv(s.csdv + 0.01); else if (d > 9) s.setCsdv(s.csdv - 0.01); } }
  ok(s.tCool <= 175 && t > 4500 && t < 6300 && dmax < 14 && pz >= 0.15, "手順 4 175 ℃ まで " + mn(t) + "、5 分に最大 " + dmax.toFixed(1) + " ℃、加圧器水位 最低 " + (pz * 100).toFixed(0) + " %");
  s.setHtPAuto(false); t = run(s, 1200, () => s.htP <= 2.4); ok(s.htP <= 2.4 && t < 480 && !s.sds2Tripped, "手順 5 減圧 " + mn(t) + "、SDS2 は作動しない");
  t = sdcOpen(s); ok(t <= 25, "手順 6 SDC の弁 " + t + " 秒で全開"); s.setSdc(true); s.setCsdv(0);
  t = run(s, 20000, () => s.tCool <= 100); ok(t > 3300 && t < 4500, "手順 6 100 ℃ まで " + mn(t)); t += run(s, 20000, () => s.tCool <= 75); ok(t > 7000 && t < 8700, "手順 6 75 ℃ まで " + mn(t));
  s.gssApply(); t = run(s, 9000, () => s.gss); ok(s.gss, "手順 7 保証停止 " + mn(t));
  for (let j = 0; j < 4; j++) { s.pumpStop(j); run(s, 10); } s.setFeedPumps(0); s.setCW(false); run(s, 14400); ok(s.tCool <= 70, "手順 8 4 時間後 " + s.tCool.toFixed(1) + " ℃");
}
{ // EOP-11
  const s = E.createSimulator("rated"); run(s, 60); s.injectFault({ type: "pht.leak", value: 26 }); run(s, 900); s.tripSDS1("手動"); run(s, 300); s.setCsdv(0.04); s.setHtPAuto(false);
  let t = 0; while (s.tCool > 175 && t < 14400) { t += run(s, 300, () => s.tCool <= 175); s.setCsdv(s.csdv + 0.01); }
  ok(s.tCool <= 175 && s.htP <= 2.5, "漏えい 175 ℃ まで " + mn(t) + "、" + s.htP.toFixed(2) + " MPa"); ok(sdcOpen(s) <= 25, "漏えい SDC の弁が開く"); s.setSdc(true); s.setCsdv(0);
  t = run(s, 20000, () => s.tCool <= 100); ok(t > 4000 && t < 6000 && s.pzrLevel >= 0.05, "漏えい 100 ℃ まで " + mn(t));
}
{ // OP-01
  const s = E.createSimulator("cold"); s.setSdc(false); s.valveCmd("sdcIn", false); s.valveCmd("sdcOut", false); run(s, 30); ok(s.pvPos("sdcIn") === 0 && s.pvPos("sdcOut") === 0, "起動の前に SDC の弁を閉じられる");
}
console.log(ng ? ng + " 件 NG" : "全部 ok"); process.exit(ng ? 1 : 0);
