#!/usr/bin/env node
'use strict';
// 9号機 GTCC: 蒸気側の補機 (給水・復水・循環水・真空・グランド蒸気・制御油) を準備しないと、蒸気タービンの出力は出ない。
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/engine-gtcc.js', 'js/bop-common.js', 'js/gtcc-bop.js', 'js/motor-bus.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function mk(ic) { var sim = sb.PowerPlantSimGTCC.createSimulator(ic); return new sb.GtccBOP.GtccBOP(sim, ic); }
function run(b, sec) { for (var i = 0; i < sec; i++) b.step(1, 1); return b.sim.getState(); }
function msgs(b) { return (b._maint.state.msgs || []).map(function (m) { return m.text; }).join(' | '); }
function gtStart(b) { var S = b.sim; S.valveCmd('fgIso', true); S.startFan(); S.commandPurge(); run(b, 150); S.commandIgnite(); for (var i = 0; i < 900 && S.seq !== 'fsnl'; i++) b.step(1, 1); S.commandSynchronize(); S.setLoadDemandMW(840); }
function acts(b, l) { l.forEach(function (a) { var r = b.act(a); if (r !== true) ok(false, a + ' → ' + r); }); }

// 1) 補機なしの 3 操作 (起動 → 遮断器 → 840 MW)
var a = mk('cold'); ok(a.sim.getState().condPressureKPa > 95, '起動前の復水器は大気圧');
gtStart(a); var s = run(a, 1800);
ok(s.gtPowerMW > 500 && s.stPowerMW < 1 && s.grossMW < 600, '補機なしでは蒸気タービンの出力は 0、合計は GT の分だけ (' + s.grossMW.toFixed(0) + ' MW)');
ok(a.sim.hrsgDry && /空焚き/.test(msgs(a)) && s.hpSteamFlowKgS < 1, '給水が無いので HRSG の水が尽きて蒸気が止まる');

// 2) 正しい順番
var b = mk('cold');
['cwD1', 'cwD2', 'hpSV', 'ipSV', 'lpSV'].forEach(function (v) { b.sim.valveCmd(v, true); });
acts(b, ['ccw-start-1', 'mu-start-1']); for (var i = 0; i < 1800 && b._fc.state.hw.level < -240; i++) b.step(1, 1);
acts(b, ['cp-start-1', 'cw-start-1']); run(b, 20); acts(b, ['cw-start-2', 'lube-start', 'ehc-start', 'tdrain-open', 'tgear-on']); run(b, 60);
acts(b, ['auxst-open', 'gland-start', 'vb-close', 'vp-start', 'avr-on']); s = run(b, 420);
ok(s.condPressureKPa < 12, '真空を引くと 12 kPa 以下 (' + s.condPressureKPa.toFixed(1) + ' kPa)');
acts(b, ['bfp-start-1', 'bfp-start-2', 'cbd-open', 'stack-open', 'fgh-on', 'tca-on']); b.sim.setFwAuto(true); run(b, 60);
gtStart(b); b.sim.setLoadDemandMW(420); s = run(b, 1500);
ok(s.stPowerMW < 1 && Math.abs(s.stRpm - 1000) < 5, '冷えた ST は 1,000 rpm で暖機 (' + s.stRpm.toFixed(0) + ' rpm)');
for (i = 0; i < 3600 && b.sim.getState().stMetalC < 150; i++) b.step(1, 1); acts(b, ['hold-2100']);
for (i = 0; i < 3600 && b.sim.getState().stMetalC < 240; i++) b.step(1, 1); acts(b, ['hold-3000']); run(b, 2700); for (i = 440; i <= 840; i += 20) { b.sim.setLoadDemandMW(i); run(b, 40); } s = run(b, 900);
ok(Math.abs(s.grossMW - 840) < 10 && s.stPowerMW > 275, '正しい手順なら 840 MW (ST ' + s.stPowerMW.toFixed(0) + ' MW)');

// 3) 定格で真空ポンプが止まる: 保護が使用ならトリップ、除外なら出力が下がって翼が傷む
var c = mk('rated'); run(c, 120); c.act('vp-stop'); s = run(c, 2600);   // 1 分に 約 0.8 kPa ずつ悪くなる (2026-12-23)
ok(s.stTripped && !s.gtTripped, '真空低 (65 kPa 未満) で ST トリップ、GT は続く');
var d = mk('rated'); run(d, 120); var p0 = d.sim.getState().stPowerMW; d.byp.vactrip = true; d.act('vp-stop'); s = run(d, 2550);
ok(!s.stTripped && s.stPowerMW < p0 - 30, '保護を除外すると止まらないが、背圧で ST 出力が下がる (' + p0.toFixed(0) + ' → ' + s.stPowerMW.toFixed(0) + ' MW)');
s = run(d, 400); ok(s.stTripped && d.broken.brg, 'そのまま続けると低圧最終段の翼が傷んで止まる');
d.sim.resetST(); s = run(d, 5); ok(s.stTripped, '直すまで ST は回せない');

// 4) 定格で給水ポンプ全停・制御油停止
var e = mk('rated'); run(e, 60); e.act('bfp-stop-1'); e.act('bfp-stop-2'); s = run(e, 240);
ok(s.gtTripped && /水位 低低/.test(msgs(e)), '給水ポンプ全停で HP ドラム水位 低低 → GT トリップ');
var f = mk('rated'); run(f, 60); f.act('ehc-stop'); s = run(f, 30); ok(s.stTripped && !s.gtTripped, '制御油が無くなると ST トリップ');
// 5) 蒸気バイパスを開けたまま: 復水の水位が勝手に上がらない (バイパスの蒸気を二重に数えない)
var g = mk('rated'); run(g, 60); g.sim.bypStep(1); s = run(g, 1200); ok(Math.abs(g._fc.state.hw.level) < 60 && !s.stTripped, 'バイパス 25% でもホットウェル水位は落ち着いている (' + g._fc.state.hw.level.toFixed(0) + ' mm)');
