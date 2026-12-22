#!/usr/bin/env node
'use strict';
// 2号機 PWR: SG 水位高の警報・P-14 (タービントリップ・主給水隔離)・満水の結末・補助給水の冷たい水による冷却と水源 (復水貯蔵タンク)
var fs = require('fs'), path = require('path'), vm = require('vm'), BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function mk() { var b = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'); run(b, 60); return b; }
function run(b, sec, op) { for (var i = 0; i < sec; i++) { b.step(1, 1); if (op) op(b); } return b.sim.getState(); }
function ev(b, re) { return b.sim.events.some(function (e) { return re.test(e.msg || ''); }); }
function lv(b, id) { return b.collectAlarms().filter(function (a) { return a.id === id; })[0].lv; }
var b, s;
// 給水弁が開きすぎで固着 (蒸気の 115%)
b = mk(); s = b.sim.getState(); ok(lv(b, 'SG_LVL_HI') === 0 && Math.abs(s.sgLevelFrac - 1) < 0.02 && s.electricMW > 1140, '定格: 水位 100%・警報なし');
b.sim.injectFault({ type: 'valve.feedStuck', value: 1.15 });
var tAl = 0, tP = 0; s = run(b, 900, function (x) { if (!tAl && lv(x, 'SG_LVL_HI') === 1) tAl = x.sim.t; if (!tP && x.sim.p14) tP = x.sim.t; });
ok(tAl > 0 && tP > tAl, '水位高の警報 → P-14 (' + (tAl / 60).toFixed(1) + ' → ' + (tP / 60).toFixed(1) + ' 分)');
ok(s.turbineTripped && s.scramActive && !s.mfwCmd[0] && !s.mfwCmd[1] && b.sim.pvF('fiv1') === 0, 'P-14: タービントリップ・原子炉トリップ・主給水ポンプ停止・主給水隔離弁 全閉');
ok(s.sgLevelFrac < 1.4 && s.mslWaterKg === 0, '満水になる前に止まる (' + (s.sgLevelFrac * 100).toFixed(0) + '%)');
// 保護を除外 (65-01) すると、水がタービンまで行く
b = mk(); b.byp.atrip = true; b.sim.injectFault({ type: 'valve.feedStuck', value: 1.15 }); s = run(b, 1500);
ok(!ev(b, /P-14/) && ev(b, /主蒸気管に水が流入/) && s.turbineTripped, '除外中は満水になり、水が主蒸気管からタービンへ (振動高でトリップ)');
// 外部電源喪失: 補助給水を入れっぱなし
b = mk(); b.sim.injectFault({ type: 'grid.loss' }); s = run(b, 3600);
ok(ev(b, /主蒸気管に水が流入/) && ev(b, /逃がし弁・安全弁から水が噴出/) && s.sgSpillKgS > 10, '補助給水を絞らないと満水 → 逃がし弁から水 (' + s.sgSpillKgS.toFixed(0) + ' kg/s)');
ok(s.afwTsWet && s.afwFlowFrac < 0.035, 'タービン動補助給水ポンプは駆動蒸気の水で停止');
var c0 = b.cst[0]; s = run(b, 4 * 3600); ok(b.cst[0] < c0 - 0.2, '入れた分だけ復水貯蔵タンクが減る (' + (c0 * 100).toFixed(0) + ' → ' + (b.cst[0] * 100).toFixed(0) + '%)');
// 絞れば水位も一次系の温度も保てる
b = mk(); b.sim.injectFault({ type: 'grid.loss' }); var hold = null;
s = run(b, 4 * 3600, function (x) { var L = x.sim.sgMassKg / x.sim.def.sgInventoryRatedKg, o = L > 1.1 ? false : L < 0.95 ? true : null; if (o != null && o !== hold) { hold = o; for (var k = 1; k <= 4; k++) x.sim.valveCmd('afwD' + k, o); } });
ok(s.sgLevelFrac > 0.85 && s.sgLevelFrac < 1.2 && s.tAvgC > 280 && s.tAvgC < 295 && !ev(b, /満水/), '出口弁で絞ると 4 時間後も水位 ' + (s.sgLevelFrac * 100).toFixed(0) + '%・平均温度 ' + s.tAvgC.toFixed(0) + ' ℃');
ok(lv(b, 'BUS_LO') === 1 && lv(b, 'RX_TRIP') === 2, '母線電圧 低・原子炉トリップの窓');
