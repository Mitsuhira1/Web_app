/* 図の値を計算で作る → figdata.json(約 5 秒)。node tools/manual/gtcc/figdata.js
 * start : 冷態から OP-GTCC-01〜03 のとおりに操作した時。[分, GT 回転数 rpm, 排ガス温度 ℃, HP 蒸気圧力 MPa, GT 出力 MW, 合計出力 MW, ST 回転数 rpm, 車室温度 ℃]
 * hot   : 定格から GT トリップし、10 分後に OP-GTCC-06 のとおりに再起動した時。[分, GT rpm, ST rpm, HP MPa, ST MW, 合計 MW]
 * trip  : 定格から GT トリップした時。[分, GT 回転数 rpm, ST 回転数 rpm, HP 蒸気圧力 MPa, HP 水位 mm]
 * fw・fw2 : 定格で復水ポンプが止まった時の HP 水位 [秒, mm]。fw2 は 30 秒後に予備を起動した時
 * load  : 負荷ごとに 25 分保った時の値 */
"use strict";
globalThis.window = globalThis;
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js");
globalThis.PPBopCommon = require(J + "/bop-common.js"); globalThis.PPSFaults = require(J + "/plants/faults.js"); globalThis.PPValves = require(J + "/plants/pipe-valves.js");
const E = globalThis.PowerPlantSimGTCC = require(J + "/plants/engine-gtcc.js"), B = globalThis.GtccBOP = require(J + "/gtcc-bop.js"); const mb = require(J + "/motor-bus.js"); if (mb.install) mb.install();
const mk = ic => { const s = E.createSimulator(ic), b = new B.GtccBOP(s, ic); return { s, b, g: () => s.getState(), a: (...n) => n.forEach(k => { const r = b.act(k); if (r !== true) console.log("!!", k, r); }) }; };
const R = v => Math.round(v), R1 = v => +v.toFixed(1), R2 = v => +v.toFixed(2);
function start() {
  const x = mk("cold"), { s, b, a } = x, A = [], M = []; let n = 0, tit = [];
  const run = (t, f) => { for (let i = 0; i < t * 2; i++) { b.step(.5, 1); const g = x.g(); if (n++ % 30 === 0) A.push([R2(g.t / 60), R(g.speedRpm), R(g.exhaustTempC), R2(g.hpSteamPressureMPa), R(g.gtPowerMW), R(g.grossMW), R(g.stRpm), R(g.stMetalC)]); if (g.synchronized && g.alarms.some(q => q.id === "TIT_HIGH")) tit.push(g.t); if (f && f(g, b)) return; } if (f) console.log("!! 条件にならない"); };
  const mark = l => { const g = x.g(); M.push(`${l} ${R1(g.t / 60)} 分 ${R(g.grossMW)} MW HP ${R1(g.hpSteamPressureMPa)} 水位 ${R(g.hpLevelMm)} 真空 ${R1(b._fc.state.cond.vac)} ${R1(g.condPressureKPa)} kPa GT ${R(g.gtPowerMW)} ST ${R(g.stPowerMW)} ${R(g.stRpm)} rpm 車室 ${R(g.stMetalC)} 開 ${R2(g.stAdm)} EX ${R(g.exhaustTempC)} TIT ${R(g.titC)} [${g.alarms.map(q => q.id)}|${(b.getAlarms ? b.getAlarms() : []).map(q => q.id || q)}]`); };
  const load = (to, per) => { let d = x.g().loadDemandMW; while (d < to) { d = Math.min(to, d + 10); s.setLoadDemandMW(d); run(600 / per); } };
  a("lube-start", "ehc-start", "tdrain-open", "auxst-open", "tgear-on"); run(45); a("gland-start", "cw-start-1"); run(20); a("cw-start-2"); run(20); a("cp-start-1"); run(5); a("vb-close", "vp-start");
  mark("真空ポンプ"); run(900, g => g.condPressureKPa < 12); mark("12 kPa"); run(900, g => g.condPressureKPa < 6); mark("6 kPa");
  a("bfp-start-1", "ccw-start-2", "tca-on", "fgh-on", "cbd-open", "stack-open"); "gttrip sttrip purge titlim surge dln hrsglvl vactrip sss sync lube scr".split(" ").forEach(k => a(`byp-${k}-off`)); run(20);
  a("sfc-on"); mark("起動"); s.commandPurge(); run(200, g => g.purgeDone); s.commandIgnite(); mark("点火"); run(900, g => g.seq === "fsnl"); mark("定格回転"); a("sfc-off", "avr-on"); run(60); s.commandSynchronize(); mark("並列"); a("tdrain-close"); run(300); mark("並列5分");
  run(1800, g => g.hpSteamPressureMPa > 4); mark("HP 4 MPa"); run(900, g => g.stRpm >= 999); mark("1000 rpm"); run(3600, g => g.stMetalC >= 150); mark("車室150"); a("hold-2100"); run(900, g => g.stRpm >= 2099); mark("2100 rpm"); run(3600, g => g.stMetalC >= 240); mark("車室240"); a("hold-3000"); run(900, g => g.stCoupled); mark("結合");
  load(420, 60); mark("420"); run(7200, g => g.stAdm >= .995); mark("加減弁 全開"); run(300); mark("420+5分"); load(700, 60); mark("700"); run(300); mark("700+5分"); load(840, 30); mark("840指令"); run(900, g => g.grossMW >= 839); mark("840"); run(480); mark("終わり"); console.log(M.join("\n"), "\nTIT 高", tit.length ? [R1(tit[0] / 60), R1(tit[tit.length - 1] / 60)] : "なし");
  return A;
}
function hot() {
  const x = mk("rated"), { s, b, a } = x, A = [], M = []; let n = 0;
  const run = (t, f) => { for (let i = 0; i < t * 2; i++) { b.step(.5, 1); const g = x.g(); if (n++ % 30 === 0) A.push([R2(g.t / 60), R(g.speedRpm), R(g.stRpm), R2(g.hpSteamPressureMPa), R(g.stPowerMW), R(g.grossMW)]); if (f && f(g)) return; } if (f) console.log("!! 条件にならない"); };
  const mark = l => { const g = x.g(); M.push(`再起動 ${l} ${R1(g.t / 60 - 1)} 分 ${R(g.grossMW)} MW HP ${R1(g.hpSteamPressureMPa)} 水位 ${R(g.hpLevelMm)} ${R1(g.condPressureKPa)} kPa GT ${R(g.gtPowerMW)} ST ${R(g.stPowerMW)} ${R(g.stRpm)} rpm 車室 ${R(g.stMetalC)} 開 ${R2(g.stAdm)}`); };
  const load = (to, per) => { let d = x.g().loadDemandMW; while (d < to) { d = Math.min(to, d + 10); s.setLoadDemandMW(d); run(600 / per); } };
  run(60); s.tripGT(); run(330); a("tgear-on"); run(270); mark("起動"); s.resetGT(); s.setLoadDemandMW(420); s.startFan(); s.commandPurge(); run(400, g => g.purgeDone); s.commandIgnite(); mark("点火"); run(900, g => g.seq === "fsnl"); mark("定格回転"); s.resetST(); run(20); s.commandSynchronize(); mark("並列"); run(120, g => g.grossMW >= 419); mark("420 MW"); run(1800, g => g.stCoupled); mark("結合"); run(3600, g => g.stAdm >= .995); mark("加減弁 全開"); run(300); mark("+5分"); load(700, 60); run(300); load(840, 30); run(900, g => g.grossMW >= 839); mark("840"); run(480); mark("終わり");
  console.log(M.join("\n")); return A;
}
function trip() { const x = mk("rated"), A = []; for (let i = 0; i < 120; i++) x.b.step(.5, 1); x.s.tripGT(); for (let i = 0; i <= 7200; i++) { if (i % (i < 600 ? 8 : 80) === 0) { const g = x.g(); A.push([R2(i / 120), R(g.speedRpm), R(x.b._tb.state.rpm), R2(g.hpSteamPressureMPa), R(g.hpLevelMm)]); } x.b.step(.5, 1); } return A; }
function fw(t2) { const x = mk("rated"), A = []; for (let i = 0; i < 120; i++) x.b.step(.5, 1); x.a("cp-stop-1"); for (let i = 0; i <= 240; i++) { if (t2 && i === t2 * 2) x.a("cp-start-2"); if (i % 4 === 0) A.push([i / 2, R(x.g().hpLevelMm)]); x.b.step(.5, 1); if (!t2 && x.g().gtTripped) { A.push([(i + 1) / 2, R(x.g().hpLevelMm)]); break; } } return A; }
function load() { const x = mk("rated"), A = []; for (const m of [840, 700, 588, 500, 420, 300, 210]) { x.s.setLoadDemandMW(m); for (let i = 0; i < 3000; i++) x.b.step(.5, 1); const g = x.g(), b = x.b; A.push([m, R(g.gtPowerMW), R(g.stPowerMW), R(g.titC), R(g.exhaustTempC), R(g.igvFrac * 100), R1(g.fuelFlowKgS), R1(g.hpSteamPressureMPa), R(g.hpSteamFlowKgS * 3.6), R1(b.hrsg.scr.noxOutPpm), R1(g.ccEta * 100), R(b.gt.bladeTempC)]); } return A; }
const out = { start: start(), hot: hot(), trip: trip(), fw: fw(0), fw2: fw(30), load: load() };
console.log(out.load.map(r => r.join(" ")).join("\n"));
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
