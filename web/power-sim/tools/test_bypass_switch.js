#!/usr/bin/env node
'use strict';
// 65-01 のつまみ: 「使用」で保護が働き、「除外」で働かない (2・3・8・9号機。2026-12-25 の点検で、除外しても変わらないつまみがあった)
var fs = require('fs'), path = require('path'), vm = require('vm'), BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function load(u) {
  var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON, isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
  sb.window = sb; sb.globalThis = sb;
  ['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-' + u + '.js', 'js/' + u + '-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
    .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
  return sb;
}
var S = {};
function mk(u, ic, byp) {
  var sb = S[u] || (S[u] = load(u)), N = { pwr: 'Pwr', bwr: 'Bwr', steam: 'Steam', gtcc: 'Gtcc' }[u];
  var E = sb['PowerPlantSim' + { pwr: 'PWR', bwr: 'BWR', steam: 'Steam', gtcc: 'GTCC' }[u]], sim = (E.createSimulator || E.createSteamSimulator || E.createGTCCSimulator || E.createGtccSimulator)(ic);
  var ns = sb[N + 'BOP'], C = ns[N + 'BOP'] || ns, b = new C(sim, ic);
  (b._maint ? b._maint.state : {}).malfunctions = false;
  Object.keys(b.byp).forEach(function (k) { b.byp[k] = false; }); (byp || []).forEach(function (k) { if (!(k in b.byp)) ok(false, u + ' に ' + k + ' が無い'); b.byp[k] = true; });
  run(b, 5); return b;
}
function run(b, s) { for (var i = 0; i < s; i++) b.step(1, 1); return b.sim.getState(); }
function each(u, ic, k, f, want, t) { var a = f(mk(u, ic, [])), z = f(mk(u, ic, [].concat(k))); ok(want(a) && !want(z), t + ' (使用 ' + a + ' / 除外 ' + z + ')'); }
var yes = function (x) { return !!x; };

each('bwr', 'rated', 'msivsc', function (b) { b.sim.injectFault({ type: 'msiv.spuriousClose', value: 4 }); run(b, 30); return JSON.stringify(b.sim.events || b.sim.eventLog || b.sim.log).indexOf('主蒸気隔離弁閉による') >= 0; }, yes, '3号機 MSIV 閉 スクラム');
each('bwr', 'rated', ['ascram', 'msivsc'], function (b) { b.sim.injectFault({ type: 'msiv.spuriousClose', value: 4 }); run(b, 40); return b.sim.scramActive; }, yes, '3号機 自動スクラム (圧力・水位)');
each('pwr', 'rated', 'flow', function (b) { b.sim.injectFault({ type: 'rcp.trip', value: 1 }); run(b, 12); return b.sim.scramActive; }, yes, '2号機 一次流量低 トリップ');

function lit(b) { var s = b.sim; s.startFan('idfA'); s.startFan('idfB'); run(b, 20); s.startFan('fdfA'); s.startFan('fdfB'); run(b, 20); return s.commandIgnite(); }
each('steam', 'cold', 'purge', lit, function (x) { return x === false; }, '8号機 炉内パージ 許諾');
each('steam', 'rated', 'mft', function (b) { b.sim.waterMassKg *= 0.6; for (var i = 0; i < 6; i++) run(b, 1); return !b.sim.burning; }, yes, '8号機 主燃料遮断 MFT (ドラム水位)');
each('steam', 'rated', 'aqcs', function (b) { b.act('scr-man'); b.aqcs.scr.nh3ValvePct = 0; run(b, 3600); return Math.round(b.sim.getState().grossMW); }, function (mw) { return mw < 400; }, '8号機 排ガス規制 保護 (NOx 超過で負荷降下)');

each('gtcc', 'rated', 'sttrip', function (b) { b.act('vb-open'); run(b, 200); return b.sim.stTripped; }, yes, '9号機 ST 自動保護トリップ (真空低)');
each('gtcc', 'rated', 'scr', function (b) { b.act('scr-man'); b.hrsg.scr.nh3ValvePct = 0; run(b, 4200); return Math.round(b.sim.getState().grossMW); }, function (mw) { return mw < 500; }, '9号機 排ガス NOx 保護 (負荷降下)');
each('gtcc', 'cold', 'purge', function (b) { var s = b.sim; s.fuelValveOpen = true; s.valveCmd('fgIso', true); s.valveCmd('fgVent', false); run(b, 60); s.seq = 'crank'; s.speedFrac = 0.2; return s.commandIgnite(); }, function (x) { return x === false; }, '9号機 HRSG パージ 許諾');
each('gtcc', 'rated', ['gttrip', 'lube'], function (b) { b.sim.oilPumpOn[0] = b.sim.oilPumpOn[1] = false; run(b, 20); return b.sim.gtTripped; }, yes, '9号機 潤滑油 保護 (GT)');

// ランバック: 運転員の負荷設定は残し、温度制限が外れたら負荷設定まで戻る
var g = mk('gtcc', 'rated', []), id = g.sim.injectFault({ type: 'sensor', channel: 'exhaustTemp', value: 80 }); run(g, 900);
var lo = g.sim.getState(); ok(lo.grossMW < 800 && Math.round(lo.loadDemandMW) === 840, '9号機 ランバック中も負荷設定は 840 MW のまま (出力 ' + lo.grossMW.toFixed(0) + ' MW)');
(g.sim.clearFault || g.sim.clearFaults).call(g.sim, id); var hi = run(g, 2400); ok(hi.grossMW > 832, '9号機 制限が外れると負荷設定まで戻る (' + hi.grossMW.toFixed(0) + ' MW)');
var n = run(mk('gtcc', 'rated', []), 3600); ok(n.grossMW > 835 && !n.runback, '9号機 定格のままなら下がらない (' + n.grossMW.toFixed(0) + ' MW)');
var w = run(mk('steam', 'rated', []), 3600); ok(w.grossMW > 595, '8号機 定格のままなら下がらない (' + w.grossMW.toFixed(0) + ' MW)');
