#!/usr/bin/env node
'use strict';
/*
 * power-sim / 2・3・8〜10号機 BOP バックエンド統合自動検証スイート (tools/test_all_bop.js)
 * 対象:
 *   - js/bop-common.js (PPBopCommon)
 *   - 2号機 js/pwr-bop.js   (PwrBOP)
 *   - 3号機 js/bwr-bop.js   (BwrBOP)
 *   - 8号機 js/steam-bop.js (SteamBOP)
 *   - 9号機 js/gtcc-bop.js  (GtccBOP)
 *   - 10号機 js/hydro-bop.js (HydroBOP)
 */
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var assert = require('assert');

var BASE = path.resolve(__dirname, '..');
var passed = 0, failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  [PASS]', name);
  } catch (err) {
    failed++;
    console.error('  [FAIL]', name, '\n        ', err && err.stack ? err.stack.split('\n')[0] : err);
  }
}

function loadContext(files) {
  var sb = {
    window: {}, console: console, Math: Math, Number: Number, String: String,
    Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
    isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt,
    Intl: Intl, Set: Set, Map: Map
  };
  sb.window = sb;
  sb.globalThis = sb;
  files.forEach(function (rel) {
    var code = fs.readFileSync(path.join(BASE, rel), 'utf8');
    vm.runInNewContext(code, sb, { filename: rel });
  });
  return sb;
}

function runMaintAndSaveChecks(unitName, bop, eqId) {
  test(unitName + ': 現場報告→作業依頼→修理完了→状態復旧', function () {
    bop.injectMalfunction(eqId, 'テスト異常');
    var s1 = bop.getState();
    assert.strictEqual(!!s1.broken[eqId], true, 'broken flag set');
    assert.ok(s1.reports.length >= 1 && s1.reports[0].st === 'new', 'new report filed');
    var rid = s1.reports[0].id;
    assert.strictEqual(bop.act('work-req-' + rid), true, 'work-req accepted');
    var s2 = bop.getState();
    assert.strictEqual(s2.reports[0].st, 'fixing', 'status becomes fixing');
    // 修理完了まで時間を進める (最大 7200s)
    for (var i = 0; i < 400; i++) bop.step(1, 20);
    var s3 = bop.getState();
    assert.strictEqual(!!s3.broken[eqId], false, 'broken cleared after repair');
    var doneRep = s3.reports.find(function (r) { return r.id === rid; });
    assert.ok(doneRep && doneRep.st === 'done', 'report stamped done');
  });

  test(unitName + ': serialize / restore 往復再現性', function () {
    var snap = bop.serialize();
    var beforeBal = bop.getState().money.bal;
    var firstByp = Object.keys(bop.byp)[0];
    var origByp = bop.byp[firstByp];
    bop.act('byp-' + firstByp + (origByp ? '-off' : '-on'));
    assert.notStrictEqual(bop.byp[firstByp], origByp, 'byp mutated');
    for (var i = 0; i < 15; i++) bop.step(1, 5);
    assert.strictEqual(bop.restore(snap), true, 'restore returns true');
    assert.strictEqual(bop.byp[firstByp], origByp, 'byp restored');
    assert.ok(Math.abs(bop.getState().money.bal - beforeBal) < 1e-6, 'money balance restored');
  });
}

/* ================= 2号機 PWR 412型 ================= */
console.log('\n=== 2号機 PWR 412型 (js/pwr-bop.js) ===');
(function () {
  var sb = loadContext(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js']);
  var sim = sb.PowerPlantSimPWR.createSimulator('rated');
  var bop = new sb.PwrBOP.PwrBOP(sim, 'rated');

  test('PWR 定格600秒安定運転 (警報0・定格出力維持)', function () {
    for (var i = 0; i < 120; i++) bop.step(1, 5);
    var s = bop.getState();
    assert.ok(s.core.electricMW > 1100 && s.core.electricMW < 1200, 'electricMW=' + s.core.electricMW);
    assert.strictEqual(s.alarms.filter(function (a) { return a.lv > 0; }).length, 0, '0 active alarms');
    assert.ok(s.dnbr > 1.5, 'DNBR safe');
    assert.ok(s.money.sales > 0, 'revenue accumulated');
  });

  test('PWR PORV開で加圧器逃がしタンク PRT 昇温・昇圧', function () {
    var t0 = bop.getState().prt.tempC, p0 = bop.getState().prt.pressKPa;
    bop.sim.valveCmd('porv1', true);
    for (var i = 0; i < 20; i++) bop.step(1, 2);
    var s = bop.getState();
    assert.ok(s.prt.tempC > t0 + 5, 'PRT heated: ' + t0 + '->' + s.prt.tempC);
    assert.ok(s.prt.pressKPa > p0 + 40, 'PRT pressurized: ' + p0 + '->' + s.prt.pressKPa);
    bop.sim.valveCmd('porv1', false);
  });

  test('PWR SG伝熱管リークで主蒸気 N-16 上昇 & HEPA取替で差圧回復', function () {
    var n0 = bop.getState().vent.n16Rad;
    bop.injectMalfunction('tube', 'SG 伝熱管微少漏えい');
    for (var i = 0; i < 20; i++) bop.step(1, 2);
    assert.ok(bop.getState().vent.n16Rad > n0 + 1.0, 'N-16 spiked');
    bop.vent.hepaDpKPa = 2.1;
    bop.act('hepa-replace');
    for (i = 0; i < 40; i++) bop.step(1, 2);   // 取替は約 1 分
    assert.ok(bop.getState().vent.hepaDpKPa <= 0.4, 'HEPA dp reset');
  });

  test('PWR LOOP 外部電源喪失 → EDG 起動で非常用母線回復', function () {
    bop.act('loop-lost');
    bop.step(1, 1);
    assert.strictEqual(bop.getState().safe.loopLost, true);
    bop.act('edg-start-1');
    for (var i = 0; i < 12; i++) bop.step(1, 1);
    assert.strictEqual(bop.getState().safe.edg[0].brk, true, 'EDG-A closed');
    bop.act('loop-ok');
  });

  runMaintAndSaveChecks('PWR', new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'), 'vp');
})();

/* ================= 3号機 BWR-5 Mark-II ================= */
console.log('\n=== 3号機 BWR-5 Mark-II (js/bwr-bop.js) ===');
(function () {
  var sb = loadContext(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-bwr.js', 'js/bwr-bop.js']);
  var sim = sb.PowerPlantSimBWR.createSimulator('rated');
  var bop = new sb.BwrBOP.BwrBOP(sim, 'rated');

  test('BWR-5 定格600秒安定運転 (警報0・MCPR健全・脱気器なし)', function () {
    for (var i = 0; i < 120; i++) bop.step(1, 5);
    var s = bop.getState();
    assert.ok(s.core.electricMW > 1050 && s.core.electricMW < 1150, 'electricMW=' + s.core.electricMW);
    assert.strictEqual(s.alarms.filter(function (a) { return a.lv > 0; }).length, 0, '0 alarms');
    assert.ok(s.coreMap.mcpr > 1.30, 'MCPR=' + s.coreMap.mcpr);
    assert.strictEqual(bop._fc.state.da, null, 'direct cycle BWR has no deaerator');
  });

  test('BWR-5 水素水化学 HWC 切で主蒸気 N-16 低下', function () {
    var onVal = bop.getState().og.n16Rad;
    bop.act('hwc-off');
    for (var i = 0; i < 30; i++) bop.step(1, 2);
    assert.ok(bop.getState().og.n16Rad < onVal * 0.5, 'N-16 dropped without HWC');
    bop.act('hwc-on');
  });

  test('BWR-5 ADS作動→サプレッションプール昇温→RHR SPC冷却', function () {
    bop.act('ads-act');
    for (var i = 0; i < 20; i++) bop.step(1, 2);
    var hotSp = bop.getState().pcv.spTempC;
    // 3,000 t のプールに 40 秒のブローダウンで約 3℃ (4 弁 × 定格の 6% ≒ 420 kg/s、蒸気 1 kg で約 2.6 MJ)
    assert.ok(hotSp > 29 && hotSp < 45, 'S/P heated to ' + hotSp);
    bop.act('ads-reset');
    bop.pcv.spTempC = 80; hotSp = 80;
    bop.act('rhr-mode-spc'); bop.act('rhr-start-1'); bop.act('rhr-start-2');
    for (var j = 0; j < 60; j++) bop.step(60, 1);
    assert.ok(bop.getState().pcv.spTempC < hotSp - 10, 'RHR SPC cooled S/P to ' + bop.getState().pcv.spTempC);
  });

  test('BWR-5 冷態停止初期は全インターロック除外・IRM レンジ操作・Div-III EDG-H', function () {
    var simC = sb.PowerPlantSimBWR.createSimulator('cold_shutdown');
    var bopC = new sb.BwrBOP.BwrBOP(simC, 'cold_shutdown');
    assert.strictEqual(bopC.byp.ascram, true, 'cold start bypasses active');
    assert.strictEqual(bopC.getState().nis.mode, 'shutdown');
    bopC.act('mode-startup');
    var r0 = bopC.getState().nis.irmRange;
    bopC.act('irm-rng-up');
    assert.strictEqual(bopC.getState().nis.irmRange, Math.min(10, r0 + 1));
    bopC.act('edg-start-3');
    for (var i = 0; i < 12; i++) bopC.step(1, 1);
    assert.strictEqual(bopC.getState().safe.edg[2].brk, true, 'HPCS dedicated EDG-H online');
  });

  runMaintAndSaveChecks('BWR-5', new sb.BwrBOP.BwrBOP(sb.PowerPlantSimBWR.createSimulator('rated'), 'rated'), 'ogrec');
})();

/* ================= 8号機 汽力火力 N600 ================= */
console.log('\n=== 8号機 汽力火力 600MW (js/steam-bop.js) ===');
(function () {
  var sb = loadContext(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/bop-common.js', 'js/plants/engine-steam.js', 'js/steam-bop.js']);
  var sim = sb.PowerPlantSimSteam.createSteamSimulator('rated');
  var bop = new sb.SteamBOP.SteamBOP(sim, 'rated');

  test('STEAM 定格600秒安定運転 (警報0・炉内圧-50Pa・AQCS基準内)', function () {
    for (var i = 0; i < 120; i++) bop.step(1, 5);
    var s = bop.getState();
    assert.ok(s.core.grossMW > 590 && s.core.grossMW < 610, 'grossMW=' + s.core.grossMW);
    assert.strictEqual(s.alarms.filter(function (a) { return a.lv > 0; }).length, 0, '0 alarms: ' + JSON.stringify(s.alarms.filter(function (a) { return a.lv > 0; })));
    assert.ok(Math.abs(s.coal.furnaceDraftPa - (-50)) < 15, 'balanced draft ~ -50 Pa');
    assert.ok(s.aqcs.scr.noxOutPpm < 45 && s.aqcs.fgd.soxOutPpm < 25 && s.aqcs.esp.dustOutMgM3 < 10, 'AQCS compliant');
  });

  test('STEAM SCR/FGD/ESP 停止で NOx/SOx/ばいじん がそれぞれ急上昇', function () {
    bop.act('scr-man');
    for (var i = 0; i < 20; i++) bop.act('scr-nh3-dn');
    bop.act('fgd-cp-stop-1'); bop.act('fgd-cp-stop-2');
    bop.act('esp-field-1-off'); bop.act('esp-field-2-off'); bop.act('esp-field-3-off');
    for (var j = 0; j < 25; j++) bop.step(1, 2);
    var s = bop.getState();
    assert.ok(s.aqcs.scr.noxOutPpm > 120, 'NOx=' + s.aqcs.scr.noxOutPpm);
    assert.ok(s.aqcs.fgd.soxOutPpm > 300, 'SOx=' + s.aqcs.fgd.soxOutPpm);
    assert.ok(s.aqcs.esp.dustOutMgM3 > 100, 'Dust=' + s.aqcs.esp.dustOutMgM3);
    assert.strictEqual(s.aqcs.envPenaltyActive, true);
  });

  test('STEAM スートブロワがコアエンジン sim.fouling を直接低減', function () {
    sim.fouling = 0.16;
    bop.act('soot-wall');
    for (var i = 0; i < 40; i++) bop.step(1, 2);
    assert.ok(sim.fouling < 0.05, 'fouling cleaned to ' + sim.fouling);
  });

  test('STEAM IDF全停止による正圧パフで MFT 主燃料遮断', function () {
    var sim2 = sb.PowerPlantSimSteam.createSteamSimulator('rated');
    var bop2 = new sb.SteamBOP.SteamBOP(sim2, 'rated');
    bop2.act('idf-stop-A'); bop2.act('idf-stop-B');
    for (var i = 0; i < 15; i++) bop2.step(1, 2);
    assert.ok(bop2.getState().coal.furnaceDraftPa > 200 || !bop2.getState().core.burning, 'furnace overpressure MFT triggered');
    assert.strictEqual(bop2.getState().core.burning, false, 'MFT extinguished boiler');
  });

  runMaintAndSaveChecks('STEAM', new sb.SteamBOP.SteamBOP(sb.PowerPlantSimSteam.createSteamSimulator('rated'), 'rated'), 'scr');
})();

/* ================= 9号機 GTCC M701JAC ================= */
console.log('\n=== 9号機 GTCC M701JAC 840MW (js/gtcc-bop.js) ===');
(function () {
  var sb = loadContext(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/bop-common.js', 'js/plants/engine-gtcc.js', 'js/gtcc-bop.js']);
  var sim = sb.PowerPlantSimGTCC.createSimulator('rated');
  var bop = new sb.GtccBOP.GtccBOP(sim, 'rated');

  test('GTCC 定格600秒安定運転 (警報0・840MW・DLN予混合・SCR<=10ppm)', function () {
    for (var i = 0; i < 120; i++) bop.step(1, 5);
    var s = bop.getState();
    assert.ok(s.core.grossMW > 820 && s.core.grossMW < 860, 'grossMW=' + s.core.grossMW);
    assert.strictEqual(s.alarms.filter(function (a) { return a.lv > 0; }).length, 0, '0 alarms');
    assert.strictEqual(s.gt.dlnMode, 'premix');
    assert.ok(s.hrsg.scr.noxOutPpm < 10, 'NOx=' + s.hrsg.scr.noxOutPpm);
    assert.strictEqual(s.sss.engaged, true, 'SSS clutch engaged');
  });

  test('GTCC 夏季35℃吸気フォギングで吸気冷却＋出力回復', function () {
    bop.act('amb-temp-35');
    for (var i = 0; i < 10; i++) bop.step(1, 2);
    var mwHot = bop.getState().core.grossMW, tHot = bop.getState().core.tInC;
    bop.act('fog-on');
    for (var j = 0; j < 10; j++) bop.step(1, 2);
    var mwFog = bop.getState().core.grossMW, tFog = bop.getState().core.tInC;
    assert.ok(tFog < tHot - 3, 'inlet cooled: ' + tHot + '->' + tFog);
    assert.ok(mwFog > mwHot + 8, 'output boosted: ' + mwHot + '->' + mwFog);
    bop.act('fog-off'); bop.act('amb-temp-15');
  });

  test('GTCC TCA 冷却喪失で1段動翼過熱 (>945℃) 保護トリップ', function () {
    var sim2 = sb.PowerPlantSimGTCC.createSimulator('rated');
    var bop2 = new sb.GtccBOP.GtccBOP(sim2, 'rated');
    bop2.act('tca-off');
    for (var i = 0; i < 60; i++) bop2.step(1, 2);
    assert.strictEqual(bop2.getState().core.gtTripped, true, 'GT tripped on blade overtemp');
  });

  test('GTCC 低負荷で DLN 予混合強制→燃焼振動/LBO トリップ', function () {
    var sim3 = sb.PowerPlantSimGTCC.createSimulator('load50');
    var bop3 = new sb.GtccBOP.GtccBOP(sim3, 'load50');
    sim3.setLoadDemandMW(220);
    for (var i = 0; i < 15; i++) bop3.step(1, 2);
    bop3.act('dln-premix');
    for (var j = 0; j < 20; j++) bop3.step(1, 2);
    assert.strictEqual(bop3.getState().core.gtTripped, true, 'GT tripped on LBO dynamics');
  });

  runMaintAndSaveChecks('GTCC', new sb.GtccBOP.GtccBOP(sb.PowerPlantSimGTCC.createSimulator('rated'), 'rated'), 'tca');
})();

/* ================= 10号機 揚水式水力 奥多々良木型 ================= */
console.log('\n=== 10号機 揚水式水力 奥多々良木型 1,932MW (js/hydro-bop.js) ===');
(function () {
  var sb = loadContext(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/bop-common.js', 'js/plants/engine-hydro.js', 'js/hydro-bop.js']);
  var sim = sb.PowerPlantSimHydro.createHydroSimulator('rated');
  var bop = new sb.HydroBOP.HydroBOP(sim, 'rated');

  test('HYDRO 定格発電600秒安定運転 (警報0・4定速+2可変速・売電収支)', function () {
    for (var i = 0; i < 120; i++) bop.step(1, 5);
    var s = bop.getState();
    assert.ok(s.core.grossMW > 1880 && s.core.grossMW < 1960, 'grossMW=' + s.core.grossMW);
    assert.strictEqual(s.alarms.filter(function (a) { return a.lv > 0; }).length, 0, '0 alarms');
    assert.strictEqual(s.units.filter(function (u) { return u.adjustable; }).length, 2, '2 DFIM adjustable units');
    assert.ok(s.money.sales > 5000, 'peak tariff sales accumulated');
  });

  test('HYDRO 負荷遮断でサージタンク2次質量振動が発生', function () {
    bop.act('load-rej');
    var maxLvl = 0;
    for (var i = 0; i < 20; i++) { bop.step(1, 1); maxLvl = Math.max(maxLvl, Math.abs(bop.getState().waterway.surgeLevelM)); }
    assert.ok(maxLvl > 3.0, 'surge tank oscillated: max=' + maxLvl);
  });

  test('HYDRO 入口弁均圧インターロック (BYP未開で阻止→BYP開で許可) & 可変速揚水調整', function () {
    var simS = sb.PowerPlantSimHydro.createHydroSimulator('standby');
    var bopS = new sb.HydroBOP.HydroBOP(simS, 'standby');
    bopS.act('byp-presseq-off');
    var blk;
    bopS.act('unit-1-iv-close'); for (var w = 0; w < 50; w++) bopS.step(1, 1);
    simS.valveCmd('dg1', true); for (w = 0; w < 125; w++) bopS.step(1, 1);   // 待機初期は吸出し管ゲート閉→先に全開
    blk = bopS.act('unit-1-iv-open'); assert.strictEqual(typeof blk, 'string', 'IV blocked before BYP equalization');
    bopS.act('unit-1-byp-open'); for (w = 0; w < 25; w++) bopS.step(1, 1);   // バイパス弁は 20 秒で全開
    assert.strictEqual(bopS.act('unit-1-iv-open'), true, 'IV opened after BYP equalization');

    // 可変速5号機 揚水入力設定変更ですべり角が変化
    var simP = sb.PowerPlantSimHydro.createHydroSimulator('pumping');
    var bopP = new sb.HydroBOP.HydroBOP(simP, 'pumping');
    bopP.act('dfim-5-up'); bopP.act('dfim-5-up'); bopP.act('dfim-5-up');
    for (var i = 0; i < 20; i++) bopP.step(1, 1);
    assert.ok(bopP.getState().units[4].dfimSlipPct > 3.0, 'DFIM slip adjusted for pump power');
  });

  test('HYDRO OPU圧油喪失 (<2.8 MPa) で保護停止', function () {
    var simO = sb.PowerPlantSimHydro.createHydroSimulator('rated');
    var bopO = new sb.HydroBOP.HydroBOP(simO, 'rated');
    bopO.act('opu-stop-1'); bopO.act('opu-stop-2');
    for (var i = 0; i < 80; i++) bopO.step(1, 2);
    assert.strictEqual(bopO.getState().units[0].mode, 'stop', 'units tripped on OPU low pressure');
  });

  runMaintAndSaveChecks('HYDRO', new sb.HydroBOP.HydroBOP(sb.PowerPlantSimHydro.createHydroSimulator('rated'), 'rated'), 'opu');
})();

console.log('\n========================================');
console.log('TOTAL: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
