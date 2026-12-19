#!/usr/bin/env node
'use strict';
// 2号機 PWR の運転上の制限 (js/op-limits.js): 負荷変化率 (5%/分・ステップ 10%) と 1次系 昇温・降温率 (Waterford 3 TS 3/4.4.8)
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function load(files) {
  var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
    isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
  sb.window = sb; sb.globalThis = sb;
  files.forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
  return sb;
}
var sb = load(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']);
function mk() { return new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'); }
function msgs(b) { return b.msgs.map(function (m) { return m.msg; }).join(' | '); }
// 1) 5%/分 以内でゆっくり下げる → 超過なし
var b = mk(); b.sim.setRodAuto(true);
for (var i = 0; i < 120; i++) b.step(1, 1);
var v0 = b.sim.turbineValve;
for (i = 0; i < 600; i++) { b.sim.setTurbineValve(Math.max(0.6, v0 - 0.0006 * i)); b.step(1, 1); }
ok(b._ol && b._ol.ldCount === 0, 'ゆっくりの負荷変化 (約 3%/分) は超過にならない (' + (b._ol && b._ol.ldExcess.toFixed(1)) + '%) ' + (b.sim.getState().electricMW|0) + ' MWe');
// 2) 一気に 25% まで絞る → 超過
var b2 = mk(); b2.sim.setRodAuto(true);
for (i = 0; i < 120; i++) b2.step(1, 1);
b2.sim.setTurbineValve(0.25);
for (i = 0; i < 300; i++) b2.step(1, 1);
ok(b2._ol.ldCount >= 1 && /負荷変化率 超過/.test(msgs(b2)), '一気の負荷変化は「負荷変化率 超過」(超過 ' + b2._ol.ldExcess.toFixed(0) + '%)');
// 3) 昇温率: 低温側温度を 1 時間で 40 ℃ 上げたことにする → 逸脱
var L = sb.PPOpLimits;
ok(Math.abs(L.heatLimC(150) - 50 * 5 / 9) < 1e-9 && Math.abs(L.heatLimC(80) - 30 * 5 / 9) < 1e-9 && Math.abs(L.coolLimC(100) - 100 * 5 / 9) < 1e-9, '許容量: 150℃ 27.8 ℃/h、80℃ 16.7 ℃/h、降温 55.6 ℃/h');
var b3 = mk(), real = b3.sim.getState.bind(b3.sim), fake = 120, tA = b3.sim.t;
b3.sim.getState = function () { var s = real(); s.tColdC = fake; return s; };
for (i = 0; i < 3000; i++) { fake = 120 + 40 * (b3.sim.t - tA) / 3600; b3.step(1, 1); }
ok(/昇温率 制限逸脱/.test(msgs(b3)), '低温側 120→140 ℃ を 40 ℃/h で 50 分続けると昇温率逸脱 (1 時間の許容 27.8 ℃ を超える)');
var b4 = mk(), real4 = b4.sim.getState.bind(b4.sim), f4 = 120, t4 = b4.sim.t;
b4.sim.getState = function () { var s = real4(); s.tColdC = f4; return s; };
for (i = 0; i < 3600; i++) { f4 = 120 + 20 * (b4.sim.t - t4) / 3600; b4.step(1, 1); }
ok(!/昇温率 制限逸脱/.test(msgs(b4)), '20 ℃/h の昇温は逸脱しない');
