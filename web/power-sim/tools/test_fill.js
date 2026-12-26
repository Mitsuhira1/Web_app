'use strict';
// 給水系の満水 (2-2): 水張り・空気抜き・空気噛み。node tools/test_fill.js
var path = require('path'); globalThis.window = globalThis;
var R = function (f) { return require(path.join(__dirname, '../js/', f)); }, P = R('plants/pipe-valves.js'), pass = 0, fail = 0;
function ok(c, n, v) { if (c) pass++; else fail++; console.log((c ? 'ok  ' : 'NG  ') + n + (v != null ? ' (' + v + ')' : '')); }
function run(f, sec, o) { var lo = 9, hi = 0, ev = 0; o.event = function () { ev++; }; for (var i = 0; i < sec; i++) { P.stepFill(f, 1, o); var k = P.fillF(f); lo = Math.min(lo, k); hi = Math.max(hi, k); } return { lo: lo, hi: hi, ev: ev }; }
var f = P.fillInit(true), r;
ok(f.a > 0.3 && P.fillInit(false).a === 0, '冷態は空気が残り、運転中は満水', f.a);
run(f, 240, { vent: 1, wet: true, run: false }); ok(f.a === 0, '吸込弁とベント弁を開けると 4 分以内に満水');
r = run(f, 60, { vent: 0, wet: true, run: true }); ok(r.lo === 1 && !r.ev, '満水なら脈動しない');
f = P.fillInit(true); run(f, 240, { vent: 1, wet: false, run: false }); ok(f.a === 0.35, '吸込弁が閉じたままでは、水は増えも減りもしない', f.a.toFixed(2));
f = P.fillInit(true); r = run(f, 60, { vent: 0, wet: true, run: true }); ok(r.ev === 1 && r.hi - r.lo > 0.15 && r.hi < 0.8, '未満水で回すと流量が落ちて脈動する', r.lo.toFixed(2) + '〜' + r.hi.toFixed(2));
run(f, 900, { vent: 0, wet: true, run: true }); ok(f.a === 0 && !f.bind, '回し続けると空気は抜けて落ち着く');
['pwr', 'bwr', 'bn800', 'candu6', 'vver1200', 'steam'].forEach(function (u) {
  var E = R('plants/engine-' + u + '.js'), mk = function (ic) { return u === 'pwr' || u === 'bwr' ? new E.Simulator(E.INITIAL_CONDITIONS[ic === 'cold' ? 'cold_shutdown' : ic]) : (E.createSimulator || E.createSteamSimulator)(ic); }, s = mk('cold'), h = mk('rated'), i;
  ok(s._fill.a > 0.3 && h._fill.a === 0, u + ' 冷態は未満水・定格は満水');
  s.valveCmd('fwVent', true); s.valveCmd(u === 'steam' ? 'bfpS1' : 'fwpS1', true); for (i = 0; i < 300; i++) s.step(1, 1);
  ok(s._fill.a === 0 && s.pvPos('fwVent') === 1, u + ' ベント弁と吸込弁で満水になる');
  h.step(1, 1); var key = Object.keys(h._pg).filter(function (k) { return /^(mfw|fwp|bfp)\d/.test(k); });
  h._fill.a = 0.35; for (i = 0; i < 10; i++) h.step(1, 1); ok(h._fill.bind && key.length > 1, u + ' 空気が残ったまま運転すると空気噛み'); h._fill.a = 0.95; for (i = 0; i < 25; i++) h.step(1, 1);
  ok(key.some(function (k) { return h._pg[k].broken; }), u + ' 半分以上が空気なら、キャビテーションで壊れる');
});
console.log('FILL TOTAL: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
