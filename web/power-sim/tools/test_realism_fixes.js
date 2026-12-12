// 「リアルじゃない不具合は全部直して」(2026-12-12)で直した物の試験 (node tools/test_realism_fixes.js)
// - 2号機 PWR: 制御棒の自動は平均温度を基準温度 Tref(タービン負荷から)に合わせる。系統の需要が 0 でも出力を下げない
// - 5号機 GTCC: 並列の前は ST・発電機の出力が 0
// - 6号機 揚水: 発電は水で昇速して自動並列。揚水は止まっている時だけ起動でき、SFC で昇速 → 並列 → 呼び水 → 揚水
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
  sim.startFan(); sim.commandPurge();
  for (var i = 0; i < 600 && sim.getState().seq !== 'crank'; i++) sim.step(1, 1);
  sim.commandIgnite();
  for (i = 0; i < 900 && sim.getState().seq !== 'fsnl'; i++) sim.step(1, 1);
  s = run(sim, 120);
  check('GTCC 並列前: 無負荷定格回転', s.seq === 'fsnl', s.seq);
  check('GTCC 並列前: ST・合計の出力が 0', s.stPowerMW === 0 && s.grossMW === 0, 'ST ' + s.stPowerMW.toFixed(1) + ' 合計 ' + s.grossMW.toFixed(1));
  sim.commandSynchronize(); sim.setLoadDemandMW(840); s = run(sim, 900);
  check('GTCC 並列後: 840 MW まで上がる', s.grossMW > 800, s.grossMW.toFixed(0) + ' MW');
})();

// ---------- 揚水 ----------
(function () {
  var H = J('engine-hydro.js'), sim = H.createHydroSimulator('standby'), s, maxRpm = 0, maxMW = 0, t;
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

console.log(fails ? 'NG ' + fails + ' 件' : 'すべて ok');
process.exit(fails ? 1 : 0);
