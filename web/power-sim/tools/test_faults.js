// 2〜6号機の故障の仕組みの試験 (node tools/test_faults.js)
// 故障を入れると「式から」起きるはずのことが起き、計器故障では指示値と真値が分かれることを確かめる。
'use strict';
var path = require('path');
var J = function (f) { return require(path.join(__dirname, '../js/plants', f)); };
var PWR = J('engine-pwr.js'), BWR = J('engine-bwr.js'), STM = J('engine-steam.js'), GT = J('engine-gtcc.js'), HY = J('engine-hydro.js');
var fails = 0;
function check(name, ok, info) { console.log((ok ? 'ok ' : 'NG ') + name + (info ? ' (' + info + ')' : '')); if (!ok) fails++; }
function run(sim, sec, each) { var st; for (var t = 1; t <= sec; t++) { if (each) each(sim, t); st = sim.step(1, 1); } return st; }

// ---- 2号機 PWR
(function () {
  var s = PWR.createSimulator('rated'), st = run(s, 120);
  check('PWR 故障なしで定格を保つ', Math.abs(st.powerFrac - 1) < 0.01 && !st.scramActive && st.faults.length === 0);
  s = PWR.createSimulator('rated'); s.injectFault({ type: 'rcp.trip', value: 2 }); st = run(s, 60);
  check('PWR RCP 1台トリップで一次冷却材流量低スクラム', st.scramActive && st.pumpsRunning === 3, 'flow ' + st.flowFrac.toFixed(2));
  s = PWR.createSimulator('rated'); s.injectFault({ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.002 }); st = run(s, 300);
  check('PWR 圧力計ドリフト: 指示は上がり、制御が誤ってスプレイして真の圧力が下がる',
    st.primaryPressureMPa > 15.7 && st.trueValues.primaryPressureMPa < 15.3 && st.instruments.pressure === 'drift');
  s = PWR.createSimulator('rated'); s.injectFault({ type: 'boron.dilution', value: 3 }); var b0 = s.getState().boronPpm; st = run(s, 600);
  check('PWR 希釈でホウ素が下がり出力が上がる', st.boronPpm < b0 - 15 && st.maxPowerFrac > 1.005, 'B ' + st.boronPpm.toFixed(0));
  s = PWR.createSimulator('rated'); s.injectFault({ type: 'pump.trip', target: 'feed' }); st = run(s, 150);
  check('PWR 主給水ポンプ 1 台停止を放置すると SG 水位異常低でスクラムし補助給水が起動', st.scramActive && st.afwOn);
  s = PWR.createSimulator('rated'); s.injectFault({ type: 'pump.trip', target: 'feed' }); var x0 = s.getState().rodInsertion;
  st = run(s, 300, function (sm, t) { if (t === 5) { sm.setTurbineValve(0.5); sm.commandRods(x0 + 0.07); } });
  check('PWR 給水ポンプ停止でもタービンを 50% に下げ、棒を入れて出力を合わせればスクラムしない', !st.scramActive, 'SG ' + st.sgLevelFrac.toFixed(2));
  s = PWR.createSimulator('rated'); var id = s.injectFault({ type: 'valve.turbineStuck' }); s.setTurbineValve(0.3); st = run(s, 30);
  check('PWR タービン弁固着: 指令が効かない', Math.abs(st.turbineValve - 1) < 0.02 || st.turbineValve > 0.9);
  s.clearFault(id); s.setTurbineValve(0.6); st = run(s, 5);
  check('PWR 固着を解くと指令が効く', Math.abs(st.turbineValve - 0.6) < 0.01 && s.getFaults().length === 0);
})();

// ---- 3号機 BWR
(function () {
  var s = BWR.createSimulator('rated'), st = run(s, 120);
  check('BWR 故障なしで定格を保つ', Math.abs(st.powerFrac - 1) < 0.01 && !st.scramActive);
  s = BWR.createSimulator('rated'); s.injectFault({ type: 'recirc.trip' }); st = run(s, 120);
  check('BWR 再循環ポンプ 1 台停止で炉心流量と出力が下がる (スクラムしない)', st.flowFrac < 0.6 && st.powerFrac < 0.8 && !st.scramActive && st.recircLoopsRunning === 1);
  s = BWR.createSimulator('rated'); s.injectFault({ type: 'feed.heaterLoss', value: 30 }); st = run(s, 60);
  check('BWR 給水加熱喪失で給水温度が下がり出力が上がる', st.feedTempC < 205 && st.powerFrac > 1.03, 'n ' + st.powerFrac.toFixed(3));
  s = BWR.createSimulator('rated'); s.injectFault({ type: 'feed.heaterLoss', value: 30 });
  st = run(s, 600, function (sm, t) { if (t === 30) sm.setRecircSpeed(0.8); });
  check('BWR 給水加熱喪失は再循環流量を下げればスクラムしない', !st.scramActive && st.powerFrac < 1.05, 'n ' + st.powerFrac.toFixed(3));
  s = BWR.createSimulator('rated'); s.injectFault({ type: 'msiv.spuriousClose', value: 1 }); st = run(s, 60);
  check('BWR 隔離弁 1 系列の誤閉はスクラムしない', !st.scramActive && st.msivLinesOpen === 3);
  s = BWR.createSimulator('rated'); s.injectFault({ type: 'msiv.spuriousClose', value: 4 }); st = run(s, 10);
  check('BWR 隔離弁全閉でスクラム', st.scramActive);
  s = BWR.createSimulator('rated'); s.injectFault({ type: 'rod.scramFail', value: 0.9 });
  st = run(s, 30, function (sm, t) { if (t === 2) sm.scram(); });
  check('BWR スクラム失敗 (ATWS): 棒が入り切らず出力が残る', st.rodInsertion < 0.7 && st.powerFrac > 0.3, 'n ' + st.powerFrac.toFixed(2));
  st = run(s, 200, function (sm, t) { if (t === 1) { sm.tripRecircPumps(); sm.commandRods(1); } });
  check('BWR ATWS: 再循環ポンプを止め、棒を手で入れると止まる', st.rodInsertion > 0.99 && st.powerFrac < 0.02);
  s = BWR.createSimulator('rated'); s.injectFault({ type: 'sensor', channel: 'level', mode: 'drift', value: 0.003 }); st = run(s, 200);
  check('BWR 水位計ドリフト: 給水制御が指示に従い真の水位が下がる', st.waterLevelTrueM < -0.4 && Math.abs(st.waterLevelM) < 0.1);
})();

// ---- 4号機 汽力
(function () {
  var s = STM.createSteamSimulator('rated'), st = run(s, 120);
  check('汽力 故障なしで定格を保つ', Math.abs(st.grossMW - 600) < 5 && st.burning);
  s = STM.createSteamSimulator('rated'); s.injectFault({ type: 'pump.trip', target: 'feed' }); st = run(s, 300);
  check('汽力 給水ポンプ停止: 予備ポンプ起動とランバックで燃焼を続ける', st.burning && st.mdbfpRunning && st.grossMW < 520 && st.grossMW > 450);
  s = STM.createSteamSimulator('rated'); s.injectFault({ type: 'pump.trip', target: 'feed' }); s.injectFault({ type: 'runback.fail' }); st = run(s, 90);
  check('汽力 ランバック失敗を放置するとドラム水位低で MFT', !st.burning);
  s = STM.createSteamSimulator('rated'); s.injectFault({ type: 'pump.trip', target: 'feed' }); s.injectFault({ type: 'runback.fail' });
  st = run(s, 300, function (sm, t) { if (t === 8) sm.setLoadDemandMW(450); });
  check('汽力 ランバック失敗でも手で負荷を下げれば続く', st.burning, 'L ' + st.drumLevelIndicatedMm.toFixed(0));
  s = STM.createSteamSimulator('rated'); s.injectFault({ type: 'fan.trip' }); st = run(s, 300);
  check('汽力 送風機 1 台停止: クロスリミットとランバックで O2 が戻る', st.burning && st.excessO2Pct > 2 && st.grossMW < 350);
  s = STM.createSteamSimulator('rated'); s.injectFault({ type: 'mill.trip' }); st = run(s, 300);
  check('汽力 ミル 1 台停止: 4 台で出せる所まで下がって続く', st.burning && st.millsRunning === 4 && st.grossMW < 600);
  s = STM.createSteamSimulator('rated'); s.injectFault({ type: 'leak.tube', value: 20 }); st = run(s, 300);
  check('汽力 水壁管の漏れ: 給水が蒸気より多くなる (漏れの分)', st.feedFlowKgS - st.steamFlowKgS > 12, (st.feedFlowKgS - st.steamFlowKgS).toFixed(0) + ' kg/s');
})();

// ---- 5号機 GTCC
(function () {
  var s = GT.createSimulator('rated'), st = run(s, 120);
  check('GTCC 故障なしで定格を保つ', Math.abs(st.grossMW - 840) < 5);
  s = GT.createSimulator('rated'); s.injectFault({ type: 'st.trip' }); st = run(s, 200);
  check('GTCC 蒸気タービントリップ: GT だけになり、戻せない', st.stTripped && st.stPowerMW < 5 && s.resetST() === false);
  s = GT.createSimulator('rated'); s.injectFault({ type: 'inlet.clog', value: 3 }); st = run(s, 200);
  check('GTCC 吸気フィルタ詰まり: 同じ出力に燃料と TIT が上がる', st.titC > 1630 && st.inletDpKPa > 2.9);
  s = GT.createSimulator('rated'); s.setLoadDemandMW(900); s.injectFault({ type: 'sensor', channel: 'exhaustTemp', mode: 'bias', value: -20 }); st = run(s, 200);
  check('GTCC 排気温度計が低く読むと、温度制御が燃やしすぎる (本当の TIT が上限を超える)', st.trueValues.titC > 1660, 'TIT ' + st.trueValues.titC.toFixed(0));
  s = GT.createSimulator('rated'); s.injectFault({ type: 'igv.stuck' }); s.setLoadDemandMW(400); st = run(s, 200);
  check('GTCC IGV 固着: 部分負荷でも IGV が開いたまま', st.igvFrac > 0.99);
})();

// ---- 6号機 揚水
(function () {
  var s = HY.createHydroSimulator('rated'), st = run(s, 30);
  check('揚水 故障なしで定格を保つ', st.grossMW > 1900 && st.unitsOnline === 6);
  s = HY.createHydroSimulator('rated'); s.injectFault({ type: 'unit.trip', target: 3 }); st = run(s, 30);
  check('揚水 1 台トリップ: 5 台になり水撃が出る', st.unitsOnline === 5 && st.surgePeakM > 50 && st.grossMW < 1700);
  s.setUnitsOnline(6); check('揚水 トリップした台は並べられない', s.getState().unitsOnline === 5);
  s = HY.createHydroSimulator('rated'); s.injectFault({ type: 'gv.stuck' }); s.setPowerDemandMW(1000); st = run(s, 60);
  check('揚水 ガイドベーン固着: 出力指令に応じない', st.grossMW > 1800);
})();

console.log(fails ? ('NG ' + fails + ' 件') : 'すべて ok');
process.exit(fails ? 1 : 0);
