// 3号機 BWR: 再循環ポンプの低速 ⇔ 高速(2026-12-12)の試験 (node tools/test_bwr_recirc_speed.js)
// - 起動はいつも低速 25%(速度指令によらず一定)
// - 高速へは、低速で回り上がった後・給水流量 20% 以上・速度指令 25% 以上の時だけ
// - 高速にすると速度指令まで回り上がり、低速に戻すと 25% へ下がる。止めると次の起動はまた低速
// - 定格などの初期条件は高速で、今までと同じに動く。低速/高速の無い古い保存データは、回っているポンプを高速とする
'use strict';
var path = require('path');
var B = require(path.join(__dirname, '../js/plants/engine-bwr.js'));
var fails = 0;
function check(name, ok, info) { console.log((ok ? 'ok ' : 'NG ') + name + (info ? ' (' + info + ')' : '')); if (!ok) fails++; }
function run(sim, sec) { for (var i = 0; i < sec; i++) sim.step(1, 1); return sim.getState(); }
function last(sim) { var e = sim.events || []; return e.length ? e[e.length - 1].msg : ''; }

(function () {
  var s = B.createSimulator('bwr1100', 'cold_shutdown'), st;
  ['rcS1', 'rcD1', 'rcS2', 'rcD2', 'fwpS1', 'fwpD1', 'fwpS2', 'fwpD2', 'fwpS3', 'fwpD3', 'fwL1', 'fwL2', 'msivI1', 'msivO1', 'msivI2', 'msivO2', 'msivI3', 'msivO3', 'msivI4', 'msivO4']
    .forEach(function (v) { s.valveCmd(v, true); });
  run(s, 65);
  s.setRecircSpeed(0.45); s.startRecircPump(0); s.startRecircPump(1); s.startFeedPump(2);
  st = run(s, 60);
  check('起動は低速 25%(速度指令 45% によらない)', Math.abs(st.recircLoopSpeed[0] - 0.25) < 0.01 && !st.recircPumpFast[0], st.recircLoopSpeed.map(function (v) { return v.toFixed(2); }).join('/'));
  check('給水流量 20% 未満では高速にできない', s.setRecircPumpFast(0, true) === false && /給水流量/.test(last(s)), last(s));
  // 臨界 → 昇温昇圧 → タービン → 並列 → 給水流量 20% まで(低速のまま)
  while (s.getState().powerFrac < 0.001) { s.moveRods(-1 / 48); run(s, 120); }
  while (s.getState().pressureMPa < 6.8) { st = s.getState(); if (st.powerFrac < 0.003) s.moveRods(-1 / 48); else if (st.powerFrac > 0.008) s.moveRods(1 / 48); run(s, 30); }   // 加熱出力 約 0.5% で昇温 (55 ℃/h 以内、約 4 時間)
  s.resetTurbine(); run(s, 240); s.closeBreaker(); s.startFeedPump(0); s.startFeedPump(1); s.setGridDemandMW(1100); run(s, 30);
  for (var k = 0; k < 400 && s.getState().feedFlowFrac < 0.21; k++) { if (!s.getState().rodBlock) s.moveRods(-1 / 48); run(s, 60); }
  st = s.getState();
  check('低速のまま給水流量 20% まで上げられる(スクラムしない)', st.feedFlowFrac >= 0.2 && !st.scramActive, 'FW ' + (st.feedFlowFrac * 100).toFixed(0) + '%・出力 ' + (st.powerFrac * 100).toFixed(0) + '%');
  check('低速の間はずっと 25%', Math.abs(st.recircLoopSpeed[0] - 0.25) < 0.01 && Math.abs(st.recircLoopSpeed[1] - 0.25) < 0.01);
  var f0 = st.flowFrac;
  check('給水流量 20% 以上で高速にできる', s.setRecircPumpFast(0, true) && s.setRecircPumpFast(1, true));
  st = run(s, 40);
  check('高速にすると速度指令(45%)まで回り上がり、炉心流量が増える', Math.abs(st.recircLoopSpeed[0] - 0.45) < 0.02 && st.flowFrac > f0 + 0.03 && !st.scramActive, st.recircLoopSpeed[0].toFixed(2) + '・流量 ' + f0.toFixed(2) + '→' + st.flowFrac.toFixed(2));
  check('高速の間は速度指令に従う', (s.setRecircSpeed(0.6), Math.abs(run(s, 60).recircLoopSpeed[0] - 0.6) < 0.02));
  check('低速へ戻すと 25% へ下がる', s.setRecircPumpFast(1, false) && Math.abs(run(s, 90).recircLoopSpeed[1] - 0.25) < 0.02);
  s.stopRecircPump(0); run(s, 120); s.startRecircPump(0); st = run(s, 60);
  check('止めて起動し直すと、また低速から', !st.recircPumpFast[0] && Math.abs(st.recircLoopSpeed[0] - 0.25) < 0.02);
  s.setRecircSpeed(0.2); run(s, 5);
  check('速度指令が 25% 未満の時は高速にできない', s.setRecircPumpFast(0, true) === false && /速度指令/.test(last(s)), last(s));
})();

(function () {
  var a = B.createSimulator('bwr1100', 'rated'), st = run(a, 300);
  check('定格の初期条件は高速で、定格を保つ', st.recircPumpFast[0] && st.recircPumpFast[1] && Math.abs(st.powerFrac - 1) < 0.02 && Math.abs(st.recircLoopSpeed[0] - 1) < 0.01, 'n ' + st.powerFrac.toFixed(3));
  var o = B.createSimulator('bwr1100', 'rated'); delete o.pumpFast; st = run(o, 60);
  check('低速/高速の無い古い保存データは、回っているポンプを高速とする', st.recircPumpFast[0] && Math.abs(st.recircLoopSpeed[0] - 1) < 0.01);
  var c = B.createSimulator('bwr1100', 'cold_shutdown'); st = c.getState();
  check('冷態停止の初期条件は低速(止まっている)', !st.recircPumpFast[0] && !st.recircPumpFast[1]);
  check('止まっているポンプは速度を切り替えられない', c.setRecircPumpFast(0, true) === false);
})();

console.log(fails ? 'NG ' + fails + ' 件' : 'すべて ok');
process.exit(fails ? 1 : 0);
