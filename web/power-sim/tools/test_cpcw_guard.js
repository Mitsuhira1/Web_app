'use strict';
// 復水ポンプ・循環水ポンプの締切運転・キャビテーション保護 (2-4)。node tools/test_cpcw_guard.js
var path = require('path'); globalThis.window = globalThis;
var R = function (f) { return require(path.join(__dirname, '../js/', f)); }, C = null, pass = 0, fail = 0;
R('plants/pipe-valves.js'); C = globalThis.PPBopCommon || R('bop-common.js'); if (!C.createFeedCond) C = globalThis.PPBopCommon;
function ok(c, n, v) { if (c) pass++; else fail++; console.log((c ? 'ok  ' : 'NG  ') + n + (v != null ? ' (' + v + ')' : '')); }
// 4〜6号機: 吐出弁つき (画面の *-tabs.js と同じ渡し方)
[['bn800', 3], ['candu6', 3], ['vver1200', 4]].forEach(function (u) {
  var s = R('plants/engine-' + u[0] + '.js').createSimulator('rated'), n = u[0], fc = C.createFeedCond({ flowRatedTph: 5000, cpCount: 3, cpRated: 2, cwCount: u[1], cwRated: u[1] === 4 ? 4 : 2, daRatedP: 0.69 });
  var go = function (k) { for (var i = 0; i < k; i++) { s.step(1, 1); fc.step(1, { sim: s, cwGuard: true, steamFlowTph: 5000, feedFlowTph: 5000, auxSt: true }); } };
  go(60); ok(!Object.keys(s._pg).some(function (k) { return /^c[pw]\d/.test(k) && (s._pg[k].broken || s._pg[k].deadT > 0 || s._pg[k].cavT > 0); }), n + ' 定格では何も起きない');
  s.valveCmd('cpD1', false); s.valveCmd('cwD1', false); go(100); ok(s._pg.cp1.deadWarn && fc.state.cp[0].run, n + ' 吐出弁を閉じると先に締切運転の警報');
  go(70); ok(s._pg.cp1.broken && !fc.state.cp[0].run && s._pg.cw1.broken && !fc.state.cond.cw[0].run, n + ' 続けると CP・CW が過熱で壊れて止まる');
  ok(typeof fc.act('cp-start-1') === 'string', n + ' 修理するまで起動できない');
  ok(s.pvFaults().some(function (f) { return f.id === 'cp1'; }), n + ' 現場報告に出る'); s.pvRepair('cp1'); s.pvRepair('cw1');
  ok(fc.act('cp-start-1') === true, n + ' 修理で起動できる'); go(60); ok(s.pv.cpD1.p > 0.98 && !s._pg.cp1.broken, n + ' 起動に連動して吐出弁が開く');
  s.valveCmd('cpD1', false); s.valveCmd('cpD2', false); s.valveCmd('cpD3', false); go(25); ok(fc.state.cpFlowTph < 1, n + ' 吐出弁を閉じると復水が流れない');
});
// 3・8・9号機と、保護をバイパスした時: ホットウェル極低水位
['bwr', 'steam', 'gtcc'].forEach(function (n) {
  var E = R('plants/engine-' + n + '.js'), s = (E.createSimulator || E.createSteamSimulator)('rated'), fc = C.createFeedCond({ flowRatedTph: 2000, cpCount: 3, cpRated: 2 }), i;
  for (i = 0; i < 30; i++) { s.step(1, 1); fc.step(1, { sim: s, steamFlowTph: 2000, feedFlowTph: 2000 }); } ok(!s._pg.cp1.broken && !s._pg.cp1.cavT, n + ' 定格では何も起きない');
  fc.state.hw.auto = false; fc.state.hw.valve = 0; for (i = 0; i < 30; i++) { fc.state.hw.level = -390; fc.step(1, { sim: s, bypCp: true, steamFlowTph: 0, feedFlowTph: 2000 }); } ok(s._pg.cp1.broken && !fc.state.cp[0].run, n + ' ホットウェルが空のまま回すとキャビテーションで壊れる');
});
(function () {   // 2号機
  var s = R('plants/engine-pwr.js').createSimulator('rated'), P = (R('nuke-inst.js'), R('pwr-bop.js')), b = new P.PwrBOP(s, 'rated');
  var go = function (k) { for (var i = 0; i < k; i++) b.step(1); };
  go(5); b.xv.cp1 = 0; b.xvT.cp1 = null; go(130); ok(s._pg.cp1.broken && !b.cp[0].run, 'pwr 吐出弁を閉じたまま回すと CP が壊れる'); ok(typeof b.act('cp-start-1') === 'string', 'pwr 修理するまで起動できない'); s.pvRepair('cp1'); ok(b.act('cp-start-1') === true, 'pwr 修理で起動できる');
})();
(function () {   // 1号機
  var B = R('rbmk-bop.js'), E = R('engine.js'), mk = function () { var s = E.createSimulator('rbmk1000', 'rated'), b = B.create(s, 'rated', { role: 'op', malfunctions: false }); return { s: s, b: b, r: function (n) { for (var i = 0; i < n; i++) { s.step(1); b.step(1, [1, 1, 1, 0, 1, 1, 1, 0].map(Boolean)); } } }; }, x = mk();
  x.r(30); ok(!x.b.broken.cp1 && x.b.valvePos('co0') === 1 && x.b.valvePos('co2') === 0, 'RBMK 定格: 運転機の吐出弁は開、待機機は閉');
  x.b.act('cp-start-3'); x.r(30); ok(x.b.valvePos('co2') === 1 && x.b.cp[2].run, 'RBMK 起動に連動して吐出弁が開く');
  x.b.act('cp-out-close-1'); x.r(70); ok(x.b.cp[0].dW && x.b.cp[0].run, 'RBMK 締切運転の警報'); x.r(90); ok(x.b.broken.cp1 && !x.b.cp[0].run, 'RBMK 続けると過熱で壊れる');
  x = mk(); x.r(5); x.b.act('cw-out-close-1'); x.r(170); ok(x.b.broken.cw1, 'RBMK 循環水ポンプも同じ');
})();
console.log('CP/CW TOTAL: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
