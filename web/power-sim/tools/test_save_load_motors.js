#!/usr/bin/env node
'use strict';
// 保存の読込: 冷態で動かしていた画面へ運転中の保存を読み込んでも、回っている電動機を「いま一斉に起動した」と数えない
// (2026-12-22: js/motor-bus.js が読込の前の電動機の状態を持ったままで、母線の不足電圧 (27) が働き、2号機は 0 MW になった)
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-pwr.js', 'js/plants/engine-bwr.js', 'js/plants/engine-steam.js', 'js/plants/engine-gtcc.js', 'js/plants/engine-hydro.js',
  'js/pwr-bop.js', 'js/bwr-bop.js', 'js/steam-bop.js', 'js/gtcc-bop.js', 'js/hydro-bop.js', 'js/motor-bus.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk(p, ic) {
  var E = sb[p.E], sim = (E.createSimulator || E.createSteamSimulator || E.createHydroSimulator)(ic), b = new sb[p.B][p.B](sim, ic);
  if (sim.icId !== ic && !(sim.ic && sim.ic.id === ic)) throw new Error(p.B + ': 初期条件 ' + ic + ' が無い');   // 名前が違うと定格で始まる号機がある
  return b;
}
function run(b, sec) { for (var i = 0; i < sec; i++) b.step(1, 1); }
function mw(b) { var s = b.sim.getState(); var v = [s.electricMW, s.grossMW, s.activeMW, s.outputMW, s.powerMW].filter(function (x) { return x != null; })[0]; if (v == null) throw new Error('出力の値が無い: ' + Object.keys(s).filter(function (k) { return /MW/.test(k); })); return v; }
function onList(b) { return b._mb.list.filter(function (m) { return m.on(b); }).map(function (m) { return m.id; }); }
function uv(b) { return (b._maint ? b._maint.state.msgs : b.msgs || []).filter(function (m) { return /不足電圧/.test(m.text || m); }).length; }

[{ n: '2号機', E: 'PowerPlantSimPWR', B: 'PwrBOP', cold: 'cold_shutdown' }, { n: '3号機', E: 'PowerPlantSimBWR', B: 'BwrBOP', cold: 'cold_shutdown' }, { n: '8号機', E: 'PowerPlantSimSteam', B: 'SteamBOP', cold: 'cold' },
  { n: '9号機', E: 'PowerPlantSimGTCC', B: 'GtccBOP', cold: 'cold' }, { n: '10号機', E: 'PowerPlantSimHydro', B: 'HydroBOP', cold: 'standby' }].forEach(function (p) {
  var a = mk(p, 'rated'); run(a, 30); var save = a.serialize(), m0 = mw(a), on0 = onList(a);
  var c = mk(p, p.cold); run(c, 10); var saveCold = c.serialize(), offN = onList(c).length;
  c.restore(save); var u0 = uv(c); run(c, 60);
  ok(Math.abs(mw(c) - m0) < 0.02 * Math.abs(m0), p.n + ': 冷態の画面へ定格の保存を読み込んでも出力を保つ (' + Math.round(m0) + ' → ' + Math.round(mw(c)) + ' MW)');
  ok(onList(c).join() === on0.join() && uv(c) === u0, p.n + ': 電動機 ' + on0.length + ' 台が回ったまま・不足電圧なし');
  c.restore(saveCold); run(c, 10);
  ok(onList(c).length === offN, p.n + ': 定格の画面へ冷態の保存を読み込むと、止まっている電動機は止まったまま');
});
// 冷態の保存を定格の画面で読み込んでも、そのまま起動できる (起動用の中性子源が働き、制御棒を引くと中性子が増える)
[{ n: '2号機', E: 'PowerPlantSimPWR', B: 'PwrBOP' }, { n: '3号機', E: 'PowerPlantSimBWR', B: 'BwrBOP' }].forEach(function (p) {
  var a = mk(p, 'cold_shutdown'); run(a, 60); var c = mk(p, 'rated'); run(c, 10); c.restore(a.serialize()); run(a, 1800); run(c, 1800);
  var x = a.sim.getState(), y = c.sim.getState();
  ok(x.powerFrac > 0 && Math.abs(y.powerFrac / x.powerFrac - 1) < 0.02, p.n + ': 冷態の保存を定格の画面で読み込んでも、中性子の値が同じ (' + x.powerFrac.toExponential(2) + ' / ' + y.powerFrac.toExponential(2) + ')');
});
// 2号機の 2026-12-22 より前の保存(制御棒の基準位置などが入っていない形)も、冷態の画面で読み込める
var OLD = 'icId t n C decay iodine xenon promethium samarium rodX rodTarget sbX sbTarget rodSel scramActive scramLatched boronPpm boronMode pumpsCommanded flowFrac tAvgC fuelTempC primaryPressureMPa primaryPressureSetMPa pressurizerLevelFrac sgPressureMPa sgSetMPa sgMassKg steamFlowFrac feedFlowFrac feedAuto turbineValve turbineTripped breakerClosed tgSpeedFrac tgRoll electricMW gridDemandMW mfwCmd afwCmd chgPumpOn ltdOpen htrMan sprMan rodAuto msvOpen bpvMan siCmd rhrCmd cvsCmd cvTempC cvPressureKPa cvSteamKg cvWallC reactivityOffsetPcm damaged pv'.split(' ');
var W = { E: 'PowerPlantSimPWR', B: 'PwrBOP' }, w = mk(W, 'rated'); run(w, 30); var os = JSON.parse(w.serialize()), oc = {}; OLD.forEach(function (k) { oc[k] = os.core[k]; }); os.core = oc; delete os.bop.rodX0; delete os.bop.bankBaseTotal; delete os.bop.condLeakTph;
var o1 = mw(w), o2 = mk(W, 'cold_shutdown'); run(o2, 10); o2.restore(JSON.stringify(os)); run(o2, 60);
ok(Math.abs(mw(o2) - o1) < 0.02 * o1, '2号機: 前の形の保存も読み込める (' + Math.round(o1) + ' → ' + Math.round(mw(o2)) + ' MW)');
// 読み込んだ後でも、これから起動する電動機には始動電流がある (母線の電圧が下がる)
var P = { E: 'PowerPlantSimBWR', B: 'BwrBOP' }, r = mk(P, 'rated'); run(r, 10); r.sim.stopFeedPump(2); run(r, 60); var sv = r.serialize();
var q = mk(P, 'cold_shutdown'); run(q, 5); q.restore(sv); run(q, 5); var v0 = sb.PPMotorBus.busV(q); q.sim.startFeedPump(2); q.step(1, 1);
ok(sb.PPMotorBus.busV(q) < v0 - 0.01, '読み込んだ後に起動した給水ポンプ C では母線の電圧が下がる (' + v0.toFixed(3) + ' → ' + sb.PPMotorBus.busV(q).toFixed(3) + ')');
