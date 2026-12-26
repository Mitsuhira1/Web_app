#!/usr/bin/env node
'use strict';
// 3号機 BWR: 冷態で、水位計が低い時に自動で給水できる。復水ポンプが止まっていれば給水ポンプは吸込圧力低で止まる (2026-12-26)
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-bwr.js', 'js/bwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function run(b, s) { for (var i = 0; i < s; i++) b.step(1, 1); return b.sim.getState(); }
function mk() {
  var s = sb.PowerPlantSimBWR.createSimulator('cold_shutdown'), b = new sb.BwrBOP.BwrBOP(s, 'cold_shutdown'); run(b, 30);
  ['fwpS3', 'fwpD3', 'fwL1', 'fwL2', 'fwVent'].forEach(function (v) { s.valveCmd(v, true); }); return b;
}
var a = mk(); run(a, 240); a.act('rfp-start-3'); var s = run(a, 60);
ok(!s.feedPumpOn[2] && s.feedFlowKgS === 0, '復水ポンプが止まっていると FWP-C は吸込圧力低で止まる');
var b = mk(); b.act('dw-start'); b.act('mu-start-1'); run(b, 900); b.sim.valveCmd('fwVent', false); run(b, 40);
b.act('cp-start-1'); b.act('pol-0-use'); s = run(b, 60); var l0 = s.waterLevelM;
b.act('rfp-start-3'); s = run(b, 30); ok(l0 < -0.4 && s.feedFlowKgS > 20, '水位計 ' + l0.toFixed(2) + ' m で、自動のまま給水が入る (' + s.feedFlowKgS.toFixed(0) + ' kg/s)');
s = run(b, 1200); ok(Math.abs(s.waterLevelM) < 0.02 && s.feedFlowKgS < 1, '水位計 0 で止まり、入れ過ぎない (' + s.waterLevelM.toFixed(3) + ' m)');
