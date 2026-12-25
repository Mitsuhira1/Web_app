'use strict';
// 電動弁の過トルク保護 (2-3)。node tools/test_torque.js
var path = require('path'); globalThis.window = globalThis;
var R = function (f) { return require(path.join(__dirname, '../js/', f)); }, P = R('plants/pipe-valves.js'), pass = 0, fail = 0;
function ok(c, n, v) { if (c) pass++; else fail++; console.log((c ? 'ok  ' : 'NG  ') + n + (v != null ? ' (' + v + ')' : '')); }
function run(s, n) { for (var i = 0; i < n; i++) s.step(1, 1); }
[['pwr', 'chg'], ['bwr', 'fwpD1'], ['bn800', 'fwpD1'], ['candu6', 'fwpD1'], ['vver1200', 'fwpD1'], ['gthtr300', 'purIn'], ['steam', 'fwStop'], ['gtcc', 'cwD1'], ['hydro', null]].forEach(function (c) {
  var E = R('plants/engine-' + c[0] + '.js'), mk = E.createSimulator || E.createSteamSimulator || E.createHydroSimulator, n = c[0], s = mk('rated'), id = c[1] || Object.keys(s.pv)[0];
  s.step(1, 1); var from = s.pv[id].p > 0.5, go = !from;
  ok(s.faultTypes().indexOf('valve.sticky') >= 0, n + ' 注入の種類に valve.sticky がある');
  s.injectFault({ type: 'valve.sticky', value: id, id: 'T' });
  var tr = 0, e; for (var k = 0; k < 8 && Math.abs(s.pv[id].p - (go ? 1 : 0)) > 0.001; k++) { e = s.valveCmd(id, go); run(s, 60); if (s.pv[id].ot) { tr++; if (k === 0) ok(typeof s.valveCmd(id, go) === 'string' && s.pvInfo(id).ot, n + ' トリップ中は電動で動かない'); s.tqReset(id); } }
  ok(tr >= 3 && Math.abs(s.pv[id].p - (go ? 1 : 0)) < 0.001, n + ' 固着気味: 復帰を繰り返して動かし切る', tr + ' 回');
  s.clearFault('T'); s.valveCmd(id, from); run(s, 60); ok(!s.pv[id].ot && Math.abs(s.pv[id].p - (from ? 1 : 0)) < 0.001, n + ' 正常な弁はトリップしない');
  s.pvStick(id); s.valveCmd(id, go); run(s, 5); ok(s.pv[id].ot, n + ' 固着した弁を動かそうとすると 3 秒でトリップ');
  s.pvUnstick(id); ok(typeof s.valveCmd(id, go) === 'string', n + ' 固着が直っても、復帰するまで動かない'); s.tqReset(id); ok(s.valveCmd(id, go) === null, n + ' 復帰で動く');
});
(function () {   // 前後差圧 (8号機 主蒸気元弁)
  var s = R('plants/engine-steam.js').createSteamSimulator('rated'), dp = 0; s.step(1, 1); s.PV_SPEC.bsv1.dp = function () { return dp; }; s.pv.bsv1.p = 0.1; s.valveCmd('bsv1', true); s.step(1, 1); dp = 3; run(s, 5);
  ok(s.pv.bsv1.ot, '高い差圧のまま動かすとトリップ'); ok(typeof s.tqReset('bsv1') === 'string' && s.pv.bsv1.ot, '差圧が高い間は復帰できない'); dp = 0.1; ok(s.tqReset('bsv1') === null && !s.pv.bsv1.ot, '差圧が下がれば復帰できる');
})();
(function () {   // 1号機
  var B = R('rbmk-bop.js'), E = R('engine.js'), s = E.createSimulator('rbmk1000', 'rated'), z = [1, 1, 1, 0, 1, 1, 1, 0].map(Boolean), b = B.create(s, 'rated', { role: 'op', malfunctions: false }), r = function (n) { for (var i = 0; i < n; i++) { s.step(1); b.step(1, z); } };
  r(2); b.valveStick('fwiso'); b.act('fwiso-close'); r(5); ok(b.getState().vtq.fwiso.ot, 'RBMK 固着した弁を動かそうとすると 3 秒でトリップ'); b.valveUnstick('fwiso'); ok(typeof b.act('fwiso-close') === 'string', 'RBMK 復帰するまで動かない');
  ok(B.alarmsOf(b.getState()).some(function (a) { return a.id === 'VTQ_fwiso'; }), 'RBMK 警報'); b.act('tqrst-fwiso'); ok(b.act('fwiso-close') === true, 'RBMK 復帰で動く'); b.act('fwiso-open'); r(40);
  s.injectFault({ type: 'valve.sticky', value: 'fwvent', id: 'S' }); b.act('fwvent-open'); r(20); ok(b.vtq.fwvent.ot && b.fwVent.p > 0.1 && b.fwVent.p < 0.5, 'RBMK 固着気味は途中でトリップ', b.fwVent.p.toFixed(2)); 
})();
console.log('TORQUE TOTAL: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
