#!/usr/bin/env node
'use strict';
// 3号機 BWR: 主蒸気隔離弁の全閉 + スクラム不動作 (B-L1)。
//  放置: タービン駆動の給水ポンプは駆動蒸気を失って止まり、電動の C は復水が戻らないのでホットウェルが空になって止まる。
//        逃し安全弁の蒸気でプールが熱くなり、格納容器が限界圧力 (620 kPa[gage]) を超えて破損 → ECCS を失い炉心損傷。
//  正しい操作 (2 分で再循環ポンプ停止、3 分で SLC、5 分で RHR の S/P 冷却): 損傷も破損もしない。
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-bwr.js', 'js/bwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function mk() { var sim = sb.PowerPlantSimBWR.createSimulator('rated'), b = new sb.BwrBOP.BwrBOP(sim, 'rated'); run(b, 60); return b; }
function run(b, sec) { for (var i = 0; i < sec; i++) b.step(1, 1); return b.sim.getState(); }
function atws(b) { b.sim.injectFault({ type: 'rod.scramFail', value: 0.9 }); b.sim.injectFault({ type: 'msiv.spuriousClose', value: 4 }); }
function msgs(b) { return (b._maint.state.msgs || []).map(function (m) { return m.text; }).join(' | '); }

var a = mk(), n0 = a.pcv.n2Kpa; atws(a);
var s = run(a, 20);
ok(!a.sim.feedPumpOn[0] && !a.sim.feedPumpOn[1] && a.sim.feedPumpOn[2], '隔離弁が閉じるとタービン駆動の給水ポンプ A・B が止まり、電動の C は残る');
ok(a.sim.startFeedPump(0) === false && !a.sim.feedPumpOn[0], '駆動蒸気が無い間は A を起動できない');
s = run(a, 10 * 60);
ok(!a.sim.feedPumpOn[2] && !a._fc.state.cp.some(function (c) { return c.run; }), '復水が戻らず、ホットウェル水位低で復水ポンプ・給水ポンプ C が止まる');
ok(s.powerFrac > 0.05, '棒が入らず出力が残る (' + (s.powerFrac * 100).toFixed(0) + '%)');
var tF = null, tD = null, pMax = 0;
for (var i = 0; i < 80 * 60; i++) {
  a.step(1, 1); pMax = Math.max(pMax, a.pcv.dwPressKPa);
  if (tF == null && a.pcv.failed) tF = i / 60 + 10.3;
  if (tD == null && a.sim.damaged) { tD = i / 60 + 10.3; }
  if (tD != null && tF != null) break;
}
ok(tF != null && tF > 12 && tF < 60, '放置すると格納容器が過圧で破損 (' + (tF || 0).toFixed(0) + ' 分)');
ok(tD != null && tD > tF, 'ECCS を失って炉心損傷 (' + (tD || 0).toFixed(0) + ' 分)');
s = run(a, 60); ok(s.hpcsKgS === 0 && s.lpcsKgS === 0 && !s.rcicRun && a.sim.toggleHpcs() === false, '破損後は HPCS・LPCS・RCIC が使えない');
ok(/過圧破損/.test(msgs(a)), 'お知らせに破損が出る');
run(a, 60 * 60); ok(a.pcv.dwPressKPa < 400 && a.pcv.spTempC < 140, '破損口から蒸気が抜けて圧力とプール水温が下がる (' + a.pcv.dwPressKPa.toFixed(0) + ' kPa, ' + a.pcv.spTempC.toFixed(0) + ' ℃)');

var b = mk(); atws(b);
run(b, 120); b.sim.tripRecircPumps(); run(b, 60); b.act('slc-toggle'); run(b, 120);
['rhr-mode-spc', 'rhr-start-1', 'rhr-start-2'].forEach(function (x) { b.act(x); });
var lv = 0; for (i = 0; i < 90 * 60; i++) { b.step(1, 1); lv = Math.min(lv, b.sim.getState().waterLevelTrueM); }
s = b.sim.getState();
ok(!s.damaged && !b.pcv.failed && s.powerFrac < 0.01, '正しい操作で炉心も格納容器も守れる (S/P ' + b.pcv.spTempC.toFixed(0) + ' ℃、水位の最低 ' + lv.toFixed(1) + ' m)');

// 盤の「挿入」で、入り残った制御棒を 1 ノッチずつ入れられる
var e = mk(); atws(e); run(e, 20); var x0 = e.sim.rodX; e.sim.moveRods(1 / 48); run(e, 30);
ok(e.sim.rodX > x0 + 0.015 && e.sim.rodX < x0 + 0.03, '「挿入」1 回で 1 ノッチ入る (' + (48 * x0).toFixed(1) + ' → ' + (48 * e.sim.rodX).toFixed(1) + ')');
for (i = 0; i < 40; i++) e.sim.moveRods(1 / 48); run(e, 300);
ok(e.sim.rodX > 0.99 && e.sim.getState().powerFrac < 0.02, '続けて押すと全部入り、出力が下がる');

// 手動で開けた逃し安全弁の熱を二重に数えない: プールの昇温が、入った蒸気の熱と合う
var c = mk(), T0 = c.pcv.spTempC, m = 0; c.act('ads-act');
for (i = 0; i < 120; i++) { c.step(1, 1); m += c.sim.getState().reliefKgS; }
var dT = m * 2.56e6 / (3.0e6 * 4186);
ok(Math.abs((c.pcv.spTempC - T0) - dT) < 0.25 * dT, 'プールの昇温は入った蒸気の熱と合う (' + (c.pcv.spTempC - T0).toFixed(1) + ' / ' + dT.toFixed(1) + ' ℃)');

// 普通の運転・普通のトリップでは変わらない
var d = mk(); run(d, 1800); s = d.sim.getState();
ok(d.sim.feedPumpOn.every(Boolean) && Math.abs(d._fc.state.hw.level) < 100 && Math.abs(s.waterLevelM) < 0.2, '定格運転では給水・ホットウェルが落ち着いている');
