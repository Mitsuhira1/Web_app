#!/usr/bin/env node
'use strict';
// 3号機 BWR: 給水ポンプ A・B は蒸気タービン駆動、C は電動。蒸気が無い冷態では A・B を起動できず、減圧すると止まる (2026-12-22)
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-bwr.js', 'js/bwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk(ic) { var sim = sb.PowerPlantSimBWR.createSimulator(ic), b = new sb.BwrBOP.BwrBOP(sim, ic); for (var i = 0; i < 30; i++) b.step(1, 1); return b; }
function run(b, sec, until) { for (var i = 0; i < sec; i++) { b.step(1, 1); if (until && until(b.sim)) break; } return b.sim.getState(); }

var a = mk('cold_shutdown'), r = [1, 2].map(function (n) { return a.act('rfp-start-' + n); });
ok(!a.sim.feedPumpOn[0] && !a.sim.feedPumpOn[1], '冷態 (' + a.sim.pressureMPa.toFixed(2) + ' MPa) では A・B を起動できない');
ok(r.every(function (t) { return typeof t === 'string' && /駆動蒸気なし \(原子炉圧力 1\.0 MPa 未満\)/.test(t); }), '断る理由が盤に出る (' + r[0] + ')');
ok(a.act('rfp-start-3') === true && a.sim.feedPumpOn[2], '電動の C は冷態で起動できる');

var c = mk('rated');
ok(c.sim.feedPumpOn[0] && c.sim.feedPumpOn[1], '定格では A・B が回っている');
c.act('rfp-stop-2'); ok(!c.sim.feedPumpOn[1], 'B を止める');
ok(c.act('rfp-start-2') === true && c.sim.feedPumpOn[1], '圧力があれば B を起動し直せる');
c.sim.injectFault({ type: 'msiv.spuriousClose', value: 4 }); run(c, 20);
ok(!c.sim.feedPumpOn[0] && !c.sim.feedPumpOn[1], '主蒸気隔離弁を閉じると A・B が止まる');
ok(/主蒸気隔離弁 閉/.test(String(c.act('rfp-start-1'))), '隔離弁が閉じている間は A を起動できない');

// 隔離弁を開けたままの減圧 (自動減圧系を手動で作動): 原子炉圧力 0.7 MPa で A・B が止まり、電動の C は動ける
var d = mk('rated'); d.sim.startFeedPump(2); d.act('ads-act');
var pStop = null; run(d, 1800, function (s) { if (pStop == null && !s.feedPumpOn[0]) pStop = s.pressureMPa; return s.pressureMPa < 0.5; });
ok(d.sim.pressureMPa < 0.7 && !d.sim.feedPumpOn[0] && !d.sim.feedPumpOn[1], '減圧で A・B が止まる (止まった時 ' + (pStop == null ? '-' : pStop.toFixed(2)) + ' MPa)');
