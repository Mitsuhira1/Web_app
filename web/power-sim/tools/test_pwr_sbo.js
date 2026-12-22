#!/usr/bin/env node
'use strict';
// 2号機 PWR: 外部電源喪失 (LOOP) と全交流電源喪失 (SBO)。母線の無電圧で補機が止まり、EDG が自動起動・負荷投入、
// EDG が起動しないと蓄電池 (8 時間, 推定) が尽きるまでタービン動補助給水で除熱、尽きると SG が乾いて 1 次系が昇温する
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function mk() { var b = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'); for (var i = 0; i < 60; i++) b.step(1, 1); return b; }
function msgs(b) { return b.msgs.map(function (m) { return m.msg; }).join(' | '); }
function run(b, sec) { for (var i = 0; i < sec; i++) b.step(1, 1); return b.sim.getState(); }
// LOOP
var a = mk(); a.sim.injectFault({ type: 'grid.loss' });
var s = run(a, 60);
ok(s.scramActive && s.pumpsRunning === 0, '外部電源喪失で RCP 停止・原子炉トリップ');
ok(a.safe.edg[0].brk && a.safe.edg[1].brk, '非常用ディーゼル A・B が自動起動して並列');
ok(a.safe.ccw[0].run && a.safe.sw[0].run && s.chgPumpOn, '非常用母線の補機を負荷投入');
ok(s.afwOn && s.afwElecRun[0] && s.afwElecRun[1], '補助給水が自動起動 (電動 A・B も運転)');
s = run(a, 3600);
ok(!a.broken.seal && s.sgLevelFrac > 0.5 && s.tAvgC < 300, 'LOOP 1 時間: シール健全、SG 水位を保ち除熱 (Tavg ' + s.tAvgC.toFixed(0) + ' ℃)');
// SBO
var b = mk(); b.sim.injectFault({ type: 'grid.loss' }); b.sim.injectFault({ type: 'edg.fail', value: 2 });
s = run(b, 60);
ok(!b.safe.edg[0].brk && !b.safe.edg[1].brk && /全交流電源喪失/.test(msgs(b)), 'EDG が起動せず全交流電源喪失');
ok(s.afwOn && !s.afwElecRun[0] && !s.afwElecRun[1], '電動補助給水は止まり、タービン動だけ');
ok(!s.chgPumpOn && b.safe.ccw.every(function (p) { return !p.run; }), '充てん・補機冷却水が止まる');
// 運転員: タービン動補助給水の出口弁を、SG 水位 115% で閉め、90% で開ける (入れっぱなしだと満水になり、主蒸気管に水が入ってポンプが止まる)
function hold(b, sec) { for (var i = 0; i < sec; i++) { b.step(1, 1); var L = b.sim.sgMassKg / b.sim.def.sgInventoryRatedKg, o = L > 1.15 ? false : L < 0.90 ? true : null; if (o != null && b._hold !== o) { b._hold = o; for (var k = 1; k <= 4; k++) b.sim.valveCmd('afwD' + k, o); } } return b.sim.getState(); }
s = hold(b, 4 * 3600);
ok(Math.abs(b.safe.battPct - 50) < 3, '4 時間で蓄電池 約 50% (' + b.safe.battPct.toFixed(0) + '%)');
ok(s.sgLevelFrac > 0.5 && s.tAvgC < 300, '蓄電池が残るあいだはタービン動補助給水で除熱 (SG 水位 ' + (s.sgLevelFrac * 100).toFixed(0) + '%)');
ok(b.cst[0] > 0.2, '復水貯蔵タンクは残っている (' + (b.cst[0] * 100).toFixed(0) + '%)');
s = hold(b, 4 * 3600 + 60);
ok(b.safe.battPct === 0 && s.dcLost !== false && /直流電源 枯渇/.test(msgs(b)), '8 時間で直流電源 枯渇');
var t0 = s.tAvgC; s = run(b, 6 * 3600);
ok(/SG ドライアウト/.test(msgs(b)) && s.tAvgC > t0 + 50, 'SG が乾いて 1 次系が昇温 (' + t0.toFixed(0) + ' → ' + s.tAvgC.toFixed(0) + ' ℃)');
// 復旧: 故障を外すと外部電源が戻る
var c = mk(); var f = c.sim.injectFault({ type: 'grid.loss' }); run(c, 120); c.sim.clearFault(f); run(c, 5);
ok(!c.safe.loopLost && /外部電源 復旧/.test(msgs(c)), '外部電源の復旧');
