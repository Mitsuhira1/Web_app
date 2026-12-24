// 「リアルじゃない不具合は全部直して」(2026-12-12)で直した物の試験 (node tools/test_realism_fixes.js)
// - 2号機 PWR: 制御棒の自動は平均温度を基準温度 Tref(タービン負荷から)に合わせる。系統の需要が 0 でも出力を下げない
// - 9号機 GTCC: 並列の前は ST・発電機の出力が 0
// - 10号機 揚水: 発電は水で昇速して自動並列。揚水は止まっている時だけ起動でき、SFC で昇速 → 並列 → 呼び水 → 揚水
'use strict';
var path = require('path');
var J = function (f) { return require(path.join(__dirname, '../js/plants', f)); };
var fails = 0;
function check(name, ok, info) { console.log((ok ? 'ok ' : 'NG ') + name + (info ? ' (' + info + ')' : '')); if (!ok) fails++; }
function run(sim, sec) { for (var i = 0; i < sec; i++) sim.step(1, 1); return sim.getState(); }

// ---------- PWR ----------
(function () {
  var sim = J('engine-pwr.js').createSimulator('rated');
  sim.setGridDemandMW(0);                 // 需要が 0 でも
  sim.setRodAuto(true);
  var s = run(sim, 1800);
  check('PWR 自動: 需要 0 でも定格を保つ', s.powerFrac > 0.97 && !s.scramActive, 'n ' + (s.powerFrac * 100).toFixed(1) + '%');
  check('PWR 自動: Tavg が Tref の ±1.5℃', Math.abs(s.tAvgC - s.tRefC) < 1.5, s.tAvgC.toFixed(1) + ' / ' + s.tRefC.toFixed(1));
  // タービン負荷を 70% へ(1 分に 10% ずつ)→ 制御棒が入り、Tavg は Tref へ
  for (var k = 0; k < 30; k++) { sim.setTurbineValve ? sim.setTurbineValve(Math.max(0.7, s.turbineValve - 0.01)) : null; s = run(sim, 6); }
  s = run(sim, 900);
  check('PWR 自動: 負荷 70% で出力が追う', s.powerFrac > 0.6 && s.powerFrac < 0.8 && !s.scramActive, 'n ' + (s.powerFrac * 100).toFixed(1) + '%');
  check('PWR 自動: 負荷 70% で Tavg ≒ Tref', Math.abs(s.tAvgC - s.tRefC) < 1.5, s.tAvgC.toFixed(1) + ' / ' + s.tRefC.toFixed(1));
})();

// ---------- GTCC ----------
(function () {
  var sim = J('engine-gtcc.js').createSimulator('cold'), s;
  ['fgIso', 'hpSV', 'ipSV', 'lpSV', 'cwD1', 'cwD2'].forEach(function (v) { sim.valveCmd(v, true); });
  run(sim, 65);
  sim.startFan(); sim.commandPurge();
  for (var i = 0; i < 600 && sim.getState().seq !== 'crank'; i++) sim.step(1, 1);
  sim.commandIgnite();
  for (i = 0; i < 900 && sim.getState().seq !== 'fsnl'; i++) sim.step(1, 1);
  s = run(sim, 120);
  check('GTCC 並列前: 無負荷定格回転', s.seq === 'fsnl', s.seq);
  check('GTCC 並列前: ST・合計の出力が 0', s.stPowerMW === 0 && s.grossMW === 0, 'ST ' + s.stPowerMW.toFixed(1) + ' 合計 ' + s.grossMW.toFixed(1));
  sim.commandSynchronize(); sim.setLoadDemandMW(420); s = run(sim, 900);
  check('GTCC 並列 15 分後: 冷えた ST は暖機中で出力はわずか', s.stPowerMW < 40, s.stPowerMW.toFixed(0) + ' MW');
  run(sim, 3600); for (i = 440; i <= 840; i += 20) { sim.setLoadDemandMW(i); run(sim, 40); } s = run(sim, 900);   // 暖めながら蒸気加減弁を開いてから負荷を上げる
  check('GTCC 並列後: 840 MW まで上がる', s.grossMW > 800, s.grossMW.toFixed(0) + ' MW');
})();

// ---------- 揚水 ----------
(function () {
  var H = J('engine-hydro.js'), sim = H.createHydroSimulator('standby'), s, maxRpm = 0, maxMW = 0, t;
  for (var vk = 1; vk <= 6; vk++) sim.valveCmd('dg' + vk, true); run(sim, 125);
  for (vk = 1; vk <= 6; vk++) sim.valveCmd('byp' + vk, true); run(sim, 22);
  for (vk = 1; vk <= 6; vk++) sim.valveCmd('iv' + vk, true); run(sim, 62);
  for (vk = 1; vk <= 6; vk++) sim.valveCmd('byp' + vk, false); run(sim, 22);
  sim.setMode('generate');
  for (t = 0; t < 300 && !sim.getState().synchronized; t++) { sim.step(1, 1); maxRpm = Math.max(maxRpm, sim.getState().speedRpm); if (!sim.getState().synchronized) maxMW = Math.max(maxMW, sim.getState().grossMW); }
  s = sim.getState();
  check('揚水 発電起動: 水で昇速して自動並列(1〜3 分)', s.synchronized && t > 40 && t < 180, t + ' 秒');
  check('揚水 発電起動: 行き過ぎ 3% 以内', maxRpm < 360 * 1.03, maxRpm.toFixed(0) + ' rpm');
  check('揚水 発電起動: 並列前の出力は 0', maxMW === 0, maxMW.toFixed(1) + ' MW');
  check('揚水 発電中は揚水へ切り替えられない', sim.setMode('pump') === false && sim.getState().mode === 'generate');
  sim.setMode('standby'); s = run(sim, 10);
  check('揚水 停止直後は回っていて揚水起動できない', s.speedRpm > 100 && sim.setMode('pump') === false, s.speedRpm.toFixed(0) + ' rpm');
  for (t = 0; t < 900 && sim.getState().speedRpm > 0; t++) sim.step(1, 1);
  check('揚水 停止: 惰性とブレーキで止まる(3〜10 分)', t > 180 && t < 600, t + ' 秒');
  check('揚水 止まったら揚水起動できる', sim.setMode('pump') === true);
  s = run(sim, 120);
  check('揚水 起動中(SFC)は流れない・並列していない', !s.synchronized && Math.abs(s.flowM3s) < 1 && s.starting === 'pump-sfc', s.starting + ' ' + s.speedRpm.toFixed(0) + ' rpm');
  check('揚水 起動中は発電へ切り替えられない', sim.setMode('generate') === false);
  s = run(sim, 240);
  check('揚水 SFC で並列 → 呼び水 → 揚水(約 4.5 分)', s.synchronized && s.mode === 'pump' && s.flowM3s < -50, s.starting + ' Q ' + s.flowM3s.toFixed(0));
  // 出力指令を変えても運転は切り替わらない
  sim.setPowerDemandMW(1000);
  check('揚水 出力指令を変えても揚水のまま', sim.getState().mode === 'pump');
})();

// ---------- 2 回目 (2026-12-12「他の号機もリアルじゃない所が無いか全部調べて」) ----------
function maxOf(sim, sec, f) { var m = -Infinity; for (var i = 0; i < sec; i++) { sim.step(1, 1); m = Math.max(m, f(sim.getState())); } return m; }
(function () {
  var E = require(path.join(__dirname, '../js/engine.js'));
  // 1号機 RBMK
  var r = E.createSimulator('rbmk1000', 'rated');
  check('RBMK 定格の初めの出力 = 落ち着いた値', Math.abs(r.getState().electricMW - run(r, 60).electricMW) < 5, r.getState().electricMW.toFixed(0) + ' MW');
  r = E.createSimulator('rbmk1000', 'rated'); r.tripTurbine(); var s = run(r, 3);
  check('RBMK TG 2 台停止で自動 AZ', s.azActive);
  check('RBMK トリップ 2 秒後の電気出力は 1 割未満', s.electricMW < 100, s.electricMW.toFixed(0) + ' MW');
  r = E.createSimulator('rbmk1000', 'rated'); r.ext.autoScram = false; r.tripTurbine(); s = run(r, 3);
  check('RBMK 自動 AZ を除外すると TG 停止で AZ しない', !s.azActive);
  // 2号機 PWR
  var p = J('engine-pwr.js').createSimulator('rated'); p.az5(); s = run(p, 2);
  check('PWR スクラム 2 秒後の電気出力は小さい', s.electricMW < 300, s.electricMW.toFixed(0) + ' MW');
  s = run(p, 15);
  check('PWR スクラム後 逆電力で遮断器が開く', !s.breakerClosed && s.electricMW === 0);
  p = J('engine-pwr.js').createSimulator('rated'); p.tripTurbine(); s = run(p, 1);
  check('PWR 遮断器が開けば電気出力は 0', !s.breakerClosed && s.electricMW === 0, s.electricMW.toFixed(0));
  p = J('engine-pwr.js').createSimulator('rated'); p.setPumpsRunning(0); s = run(p, 12);
  check('PWR RCP 全停止: 12 秒で流量 約半分 (はずみ車)', s.flowFrac > 0.4 && s.flowFrac < 0.65, s.flowFrac.toFixed(2));
  // 3号機 BWR
  var B = J('engine-bwr.js'), b = B.createSimulator('bwr1100', 'rated'); b.tripTurbine(); s = run(b, 1);
  check('BWR タービントリップ(出力 30% 超)で主蒸気止め弁 閉 スクラム', s.scramActive);
  check('BWR 遮断器が開けば電気出力は 0', s.electricMW === 0);
  b = B.createSimulator('bwr1100', 'rated'); b.stopFeedPump(0); b.stopFeedPump(1); b.stopFeedPump(2);
  var lmax = 0; for (var i = 0; i < 1500; i++) { b.step(1, 1); lmax = Math.max(lmax, b.getState().waterLevelM); }
  check('BWR 水位高 L8 で注水が止まり、水位は上がり続けない', lmax < 2.0, '最高 ' + lmax.toFixed(2) + ' m');
  // 8号機 汽力
  var st = J('engine-steam.js').createSteamSimulator('rated'); st.tripTurbine(); s = run(st, 5);
  check('汽力 タービントリップでボイラトリップ (MFT)', !s.burning);
  check('汽力 MFT 後 5 秒で燃料はほぼ 0', s.fuelFlowKgS < 61 * 0.1, s.fuelFlowKgS.toFixed(1) + ' kg/s');
  for (var tt = 0; tt < 3600 && st.getState().speedRpm > 0; tt++) st.step(1, 1);
  check('汽力 タービンの惰性 10〜30 分', tt > 600 && tt < 1800, (tt / 60).toFixed(0) + ' 分');
  // 9号機 GTCC
  var G = J('engine-gtcc.js'), g = G.createSimulator('rated'); g.tripGT();
  var titMax = maxOf(g, 10, function (x) { return x.titC; }); s = g.getState();
  check('GTCC GT トリップ: 燃料はすぐ 0、入口温度は上がらない', s.fuelFlowKgS === 0 && titMax < 1650, 'TIT 最高 ' + titMax.toFixed(0));
  check('GTCC GT トリップ: 回っている間は空気が流れる', s.airFlowKgS > 400, s.airFlowKgS.toFixed(0) + ' kg/s');
  check('GTCC GT トリップ: 一軸なので ST もトリップ', s.stTripped && s.stPowerMW < 5);
  g = G.createSimulator('rated'); g.tripST(); s = run(g, 3);
  check('GTCC ST トリップ 3 秒で ST 出力ほぼ 0', s.stPowerMW < 30, s.stPowerMW.toFixed(0) + ' MW');
  g = G.createSimulator('rated'); var p0 = g.getState().hpSteamPressureMPa; g.openBreaker();
  var dpMax = 0, pPrev = p0; for (i = 0; i < 60; i++) { g.step(1, 1); var pn = g.getState().hpSteamPressureMPa; dpMax = Math.max(dpMax, Math.abs(pn - pPrev)); pPrev = pn; }
  check('GTCC HP 蒸気圧力は 1 秒で 0.5 MPa 以上飛ばない', dpMax < 0.5, dpMax.toFixed(2) + ' MPa/s');
  g = G.createSimulator('rated'); g.openBreaker(); var ovs = maxOf(g, 30, function (x) { return x.speedRpm; }); s = g.getState();
  check('GTCC 負荷遮断: 一時的に行き過ぎて回り(+3〜+9%)、無負荷へ戻る', ovs > 3090 && ovs < 3270 && Math.abs(s.speedRpm - 3000) < 5 && s.fuelFlowKgS < 6, ovs.toFixed(0) + ' rpm');
  // 10号機 揚水
  var hy = J('engine-hydro.js').createHydroSimulator('pumping'); hy.commandTrip(); s = run(hy, 60);
  check('揚水 揚水中の遮断: 電力は入らず、水も上げない', s.pumpInputMW === 0 && Math.abs(s.flowM3s) < 1 && s.mode === 'standby', s.mode + ' Q ' + s.flowM3s.toFixed(1));
})();

console.log(fails ? 'NG ' + fails + ' 件' : 'すべて ok');
process.exit(fails ? 1 : 0);
