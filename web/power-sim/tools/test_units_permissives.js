#!/usr/bin/env node
'use strict';
// 2・3・8・9号機: 1号機と同じ現実の運転条件(2026-12-16)
//  グランド蒸気はターニング中だけ / タービン復帰にグランド蒸気 / 補給水ポンプは純水タンクが空だと起動しない /
//  空気抽出器は復水ポンプ運転中だけ / 復水ポンプはホットウェル水位が低いと起動しない /
//  ホットウェル水位 高で真空が下がる / 脱気器 水位 高で水位調整弁を自動で閉める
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
var F = ['js/plants/faults.js', 'js/plants/pipe-valves.js'];
var units = [
  { name: '3号機 BWR', files: F.concat(['js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-bwr.js', 'js/bwr-bop.js']), mk: function (sb, ic) { return new sb.BwrBOP.BwrBOP(sb.PowerPlantSimBWR.createSimulator(ic), ic); } },
  { name: '8号機 火力', files: F.concat(['js/bop-common.js', 'js/plants/engine-steam.js', 'js/steam-bop.js']), mk: function (sb, ic) { return new sb.SteamBOP.SteamBOP(sb.PowerPlantSimSteam.createSteamSimulator(ic), ic); } },
  { name: '9号機 GTCC', files: F.concat(['js/bop-common.js', 'js/plants/engine-gtcc.js', 'js/gtcc-bop.js']), mk: function (sb, ic) { return new sb.GtccBOP.GtccBOP(sb.PowerPlantSimGTCC.createSimulator(ic), ic); } }
];
units.forEach(function (u) {
  var sb = load(u.files);
  var b = u.mk(sb, 'rated'), tb = b._tb.state, fc = b._fc.state;
  tb.gland = false; tb.tgear = false; tb.rpm = 0; tb.auxSt = true;
  ok(b.act('gland-start') === 'ターニングが止まっている', u.name + ': ターニングが止まっているとグランド蒸気を入れられない');
  tb.tgear = true; ok(b.act('gland-start') === true, u.name + ': ターニング中ならグランド蒸気を入れられる');
  fc.dw.tank = 0.01; fc.mu.forEach(function (x) { x.run = false; });
  ok(b.act('mu-start-1') === '純水タンクの水位が低い', u.name + ': 純水タンクが空だと補給水ポンプは起動しない');
  fc.cp.forEach(function (c) { c.run = false; }); fc.cond.vp = false;
  ok(b.act('vp-start') === '復水ポンプが止まっている', u.name + ': 復水ポンプが止まっていると空気抽出器は起動できない');
  fc.hw.level = -360; ok(b.act('cp-start-1') === 'ホットウェルの水位が低い', u.name + ': ホットウェル水位が低いと復水ポンプは起動しない');
  fc.hw.level = 0; ok(b.act('cp-start-1') === true && b.act('vp-start') === true, u.name + ': 水位があれば復水ポンプ、続いて空気抽出器を起動できる');
  // ホットウェル 水位 高 → 真空低下
  var b2 = u.mk(sb, 'rated'), v0 = b2._fc.state.cond.vac; b2._fc.state.hw.auto = false; b2._fc.state.hw.valve = 0;
  for (var i = 0; i < 240; i++) { b2._fc.state.hw.level = 380; b2.step(1, 1); }
  ok(b2._fc.state.cond.vac < v0 - 15, u.name + ': ホットウェル水位が高いと細管が浸かって真空が下がる (' + v0.toFixed(0) + '→' + b2._fc.state.cond.vac.toFixed(0) + ' kPa)');
  if (b2._fc.state.da) {
    var b3 = u.mk(sb, 'rated'); b3._fc.state.da.level = 2.95; b3.step(1, 1);
    ok(b3._fc.state.da.lvValve === 0, u.name + ': 脱気器 水位 高 (2.9 m) で水位調整弁を自動で閉める');
  }
});
// タービン復帰にグランド蒸気 (BWR・火力。GTCC の蒸気タービンは自動の起動順序)
[units[0], units[1]].forEach(function (u) {
  var sb = load(u.files), b = u.mk(sb, 'rated'), tb = b._tb.state;
  tb.rolling = false; tb.brk = false; tb.gland = false; tb.lube = true; tb.ehc = true;
  var r = b.act('tg-reset');
  ok(r === 'グランド蒸気が入っていない' || (typeof r === 'string' && r !== true && r.indexOf('グランド') >= 0), u.name + ': グランド蒸気が無いとタービンは復帰できない (' + r + ')');
});
// 2号機 PWR
(function () {
  var sb = load(F.concat(['js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js']));
  var b = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'), tb = b.tb;
  tb.gland = false; tb.tgear = false; tb.rpm = 0; tb.auxSt = true;
  ok(b.act('gland-start') === 'ターニングが止まっている', '2号機 PWR: ターニングが止まっているとグランド蒸気を入れられない');
  tb.tgear = true; ok(b.act('gland-start') === true, '2号機 PWR: ターニング中ならグランド蒸気を入れられる');
  b.dw.tank = 0.01; ok(b.act('mu-start-1') === '純水タンクの水位が低い', '2号機 PWR: 純水タンクが空だと補給水ポンプは起動しない');
  var b2 = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated');
  b2.tb.rolling = false; b2.tb.brk = false; b2.tb.gland = false;
  var r = b2.act('tg-reset'); ok(r === 'グランド蒸気が入っていない', '2号機 PWR: グランド蒸気が無いとタービンは復帰できない (' + r + ')');
  var b3 = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'), v0 = b3.cond.vac; b3.hw.auto = false;
  for (var i = 0; i < 300; i++) { b3.hw.level = 380; b3.step(1, 1); }
  ok(b3.cond.vac < v0 - 15, '2号機 PWR: ホットウェル水位が高いと真空が下がる (' + v0.toFixed(0) + '→' + b3.cond.vac.toFixed(0) + ' kPa)');
  var b4 = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'); b4.da.lvAuto = false; b4.da.lvValve = 0.8; b4.da.level = 2.95; b4.step(1, 1);
  ok(b4.da.lvValve === 0, '2号機 PWR: 脱気器 水位 高で水位調整弁を自動で閉める');
})();
