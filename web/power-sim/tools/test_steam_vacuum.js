#!/usr/bin/env node
'use strict';
// 8号機 汽力: 復水器の真空・EHC 制御油とタービンの関係。真空を作らないとロールできず、作れば冷態から 600 MW まで上がり、定格と同じ状態に落ち着く。
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/bop-common.js', 'js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/engine-steam.js', 'js/steam-bop.js', 'js/motor-bus.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function mk(ic) { var E = sb.PowerPlantSimSteam, sim = (E.createSimulator || E.createSteamSimulator)(ic); return new sb.SteamBOP.SteamBOP(sim, ic); }
function run(b, sec) { for (var i = 0; i < sec; i++) b.step(1, 1); return b.sim; }
function until(b, f, max) { var n = 0; while (n < max && !f(b.sim)) { b.step(1, 1); n++; } return n < max; }
function acts(b, l) { l.forEach(function (a) { var r = b.act(a); if (r !== true) ok(false, a + ' → ' + r); }); }
function boiler(b) {   // 通風 → パージ → 点火 → ロールの条件まで
  var S = b.sim; ['bfpS1', 'bfpD1', 'bfpS2', 'bfpD2', 'fwStop', 'bsv1', 'bsv2'].forEach(function (v) { S.valveCmd(v, true); });
  acts(b, ['conv-on', 'paf-start-1', 'paf-start-2', 'gah-start-1', 'gah-start-2']);
  S.startFan('idfA'); S.startFan('idfB'); run(b, 30); S.startFan('fdfA'); S.startFan('fdfB'); run(b, 35); S.commandPurge(); run(b, 70); S.commandIgnite();
  until(b, function (s) { return s.drumPressureMPa > 1; }, 1800); S.startBfp(0); S.startBfp(1);
  return until(b, function (s) { return s.mainSteamTempC >= 425 && s.drumPressureMPa >= 8.3; }, 3600);
}
// 1) 真空を作らない
var a = mk('cold'); ok(a.sim.condPressureKPa > 95, '冷態の復水器は大気圧 (' + a.sim.condPressureKPa.toFixed(1) + ' kPa)');
ok(Math.abs(a.sim.turbineCal - mk('rated').sim.turbineCal) < 1e-6, 'タービン出力の較正係数は初期条件によらず同じ');
boiler(a); a.sim.commandRollTurbine(); ok(!a.sim.rolling, '真空が無いとタービンはロールできない');
// 2) 真空を作って 600 MW まで
var b = mk('cold'); ['cwD1', 'cwD2', 'bfpS1', 'bfpD1', 'bfpS2', 'bfpD2', 'fwStop', 'bsv1', 'bsv2'].forEach(function (v) { b.sim.valveCmd(v, true); });
acts(b, ['mu-start-1']); until(b, function () { return b._fc.state.hw.level > -240; }, 3000);
acts(b, ['cp-start-1', 'po4-on', 'avt-on', 'cw-start-1']);   // 脱塩装置は初めから使用。薬注を入れないと、伝熱管が汚れて主蒸気温度が下がる
  run(b, 30); acts(b, ['cw-start-2', 'lube-start', 'ehc-start', 'tdrain-open', 'stator-on']); run(b, 30); acts(b, ['tgear-on']); run(b, 60);
acts(b, ['auxst-open', 'gland-start', 'vb-close', 'vp-start']); ok(until(b, function (s) { return s.condPressureKPa < 12; }, 600), '真空を引くと 10 分以内に 12 kPa 未満');
until(b, function () { return b._fc.state.da.level > 1.5; }, 4000);
ok(boiler(b), 'ロールの条件 (425 ℃・8.3 MPa) まで上がる'); b.sim.commandRollTurbine(); ok(b.sim.rolling, '真空があればロールできる');
until(b, function (s) { return s.speedRpm > 1490; }, 900); run(b, 300); b.sim.releaseSoak(); until(b, function (s) { return s.speedRpm > 2990; }, 1500);
acts(b, ['avr-on', 'tdrain-close']); b.sim.commandSynchronize(); run(b, 10); b.sim.setLoadDemandMW(600);
var m = 2, cp2 = false; ok(until(b, function (s) { if (!cp2 && b._fc.state.hw.level > -300) { cp2 = true; acts(b, ['cp-start-2']); } if (m < 5 && s.fuelFlowKgS > m * 16 - 2.5) acts(b, ['mill-start-' + (++m)]); return s.grossMW > 598; }, 14400), '600 MW に着く');
acts(b, ['oil-off']); var s = run(b, 3600), z = run(mk('rated'), 3600);
ok(Math.abs(s.mainSteamTempC - z.mainSteamTempC) < 3 && Math.abs(s.fuelFlowKgS / z.fuelFlowKgS - 1) < 0.02, '起動後の主蒸気温度・燃料が定格と同じ (' + s.mainSteamTempC.toFixed(0) + ' ℃・' + s.fuelFlowKgS.toFixed(1) + ' kg/s)');
// 3) 運転中に EHC 制御油を失う
acts(b, ['ehc-stop']); s = run(b, 30); ok(s.turbineTripped && s.grossMW < 5, 'EHC 制御油を失うとタービントリップして出力 0');
