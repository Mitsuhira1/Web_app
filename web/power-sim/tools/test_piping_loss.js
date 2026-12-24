'use strict';
// 配管の損失・摩耗・漏れ・逆流 (1-4)。号機の名前を付けると、その号機だけを試す: node tools/test_piping_loss.js pwr
var path = require('path'), BASE = path.join(__dirname, '..'), pass = 0, fail = 0;
global.window = global;
global.PPSFaults = require(path.join(BASE, 'js/plants/faults.js')); global.PPValves = require(path.join(BASE, 'js/plants/pipe-valves.js'));
function ok(c, name, v) { if (c) pass++; else fail++; console.log((c ? 'ok  ' : 'NG  ') + name + (v != null ? ' (' + v + ')' : '')); }

// ============================================================================
// 開けっ放しの損失・絞りの摩耗・弁座の漏れ・逆止弁の不良 (1-4)
// ============================================================================
console.log('=== 開けっ放し・摩耗・漏れ・逆流 ===');
(function () {
  function mk(f) { var E = require(path.join(BASE, 'js/plants/engine-' + f + '.js')); return (E.createSimulator || E.createSteamSimulator || E.createHydroSimulator)('rated'); }
  var P = require(path.join(BASE, 'js/plants/pipe-valves.js')), L = P.LOSS;
  // [ファイル, ドレン弁, ミニマムフロー弁, 主蒸気の弁, 給水ポンプの名, 給水量, 蒸気量, 電力, 止めたポンプを作る]
  var C = [
    ['pwr', 'msDrn', ['mfv1', 'mfv2'], ['msiv1', 'msiv2', 'msiv3', 'msiv4'], 'mfw', function (s) { return s.getState().feedFlowFrac; }, function (s) { return s.getState().electricMW; }, function (s) { s.mfwCmd[1] = false; }, 'mfw2'],
    ['bwr', 'msDrn', ['mfv'], ['msivI1', 'msivI2', 'msivI3', 'msivI4'], 'fwp', function (s) { return s.getState().feedFlowFrac; }, function (s) { return s.getState().electricMW; }, function (s) { s.feedPumpOn = [true, true, false]; }, 'fwp3'],
    ['bn800', 'msDrn', ['mfv'], ['msv'], 'fwp', function (s) { return s.feedFlow / 876; }, function (s) { return s.elec; }, function (s) { s.feedOn = 2; }, 'fwp3'],
    ['candu6', 'msDrn', ['mfv'], ['msiv1', 'msiv2', 'msiv3', 'msiv4'], 'fwp', function (s) { return s.feedFlow / 1040; }, function (s) { return s.elec; }, function (s) { s.feedPumps = 2; }, 'fwp3'],
    ['vver1200', 'msDrn', ['mfv'], ['bzok1', 'bzok2', 'bzok3', 'bzok4'], 'fwp', function (s) { return s.feedFlow / 1780; }, function (s) { return s.elec; }, function (s) { s.feedPumps = 2; }, 'fwp3'],
    ['steam', 'bsvDrn', ['mfv'], ['bsv1', 'bsv2'], 'bfp', function (s) { return s.getState().feedFlowKgS / 530; }, function (s) { return s.getState().grossMW; }, function (s) { s.bfpCmd = [true, false]; }, 'bfp2'],
    ['gtcc', 'stDrn', [], ['hpSV'], '', null, function (s) { return s.getState().stPowerMW; }, null, null]];
  function run(s, sec) { for (var t = 0; t < sec; t++) s.step(1, 1); }
  var ONLY = process.argv[2];
  C.filter(function (c) { return !ONLY || c[0] === ONLY; }).forEach(function (c) {
    var n = c[0].toUpperCase(), a = mk(c[0]), b = mk(c[0]); run(a, 5); run(b, 5);
    // ドレン弁: 開けたままにすると電力が減る (同じ時刻の、閉めたままの運転と比べる)
    b.pv[c[1]].p = 1; b.pv[c[1]].t = null; run(a, 900); run(b, 900);
    var ea = c[6](a), eb = c[6](b), lost = P.drnFrac(b, c[1], b._pw.ms.pDn || 1);
    ok(lost > 0.014 && lost < 0.0151, n + ' ドレン弁 全開で定格蒸気の 1.5 % が抜ける', lost.toFixed(4));
    ok(P.drnFrac(a, c[1], 1) === 0, n + ' ドレン弁 全閉なら抜けない');
    ok(eb < ea * 0.997 || c[0] === 'steam' && b.getState().fuelFlowKgS > a.getState().fuelFlowKgS * 1.005 || c[5] && c[5](b) > c[5](a) * 1.008, n + ' ドレン開放で電力が減るか、給水・燃料が余分に要る', ea.toFixed(1) + ' → ' + eb.toFixed(1) + ' MW');
    // ミニマムフロー弁
    if (c[2].length) { ok(P.mfvF(a, c[2][0]) === 1, n + ' ミニマムフロー弁 全閉なら能力そのまま'); ok(Math.abs(P.mfvF((b.pv[c[2][0]].p = 1, b), c[2][0]) - 0.7) < 1e-9, n + ' ミニマムフロー弁 全開で能力 7 割'); }
    // 弁座の漏れ: 主蒸気の弁を全部閉めても、下流の圧力がじわじわ上がる
    var w = { warm: 1, pDn: 0, dp: 7, hammer: 0, tempC: 285 }, s = { pv: {}, _pw: { ms: w } };
    var o = { pUp: 7, tSteam: 285, byp: 0, drn: 0, main: 0, name: 'x' }, i;
    s.pv[c[3][0]] = { p: 0, lk: 0 }; for (i = 0; i < 3600; i++) P.stepWarm(s, 'ms', 1, o); var p0 = s._pw.ms.pDn;
    s.pv[c[3][0]].lk = 0.03; for (i = 0; i < 60; i++) P.stepWarm(s, 'ms', 1, o); var p1 = s._pw.ms.pDn; for (i = 0; i < 1800; i++) P.stepWarm(s, 'ms', 1, o); var p2 = s._pw.ms.pDn;
    ok(p0 < 0.01 && p1 > p0 && p1 < p2 && p2 > 2, n + ' 弁座の漏れ: 全閉でも下流の圧力が上がる', [p0, p1, p2].map(function (x) { return x.toFixed(2); }).join(' → '));
    o.drn = 1; for (i = 0; i < 1800; i++) P.stepWarm(s, 'ms', 1, o); ok(s._pw.ms.pDn < p2 * 0.6, n + ' ドレンを開けると漏れた分が抜ける', s._pw.ms.pDn.toFixed(2));
    // 注入 → 30 分で見つかる → 修理で止まる
    var g = mk(c[0]), v = c[3][0]; g.injectFault({ type: 'valve.leak', value: v, dur: null }); for (i = 0; i < 1700; i++) g._pvWear(1);
    var f0 = g.pvFaults().length; for (i = 0; i < 200; i++) g._pvWear(1);
    var f1 = g.pvFaults(); ok(f0 === 0 && f1.length === 1 && f1[0].kind === 'leak', n + ' 弁座の漏れは 30 分で見つかる');
    g.pvRepair(v); for (i = 0; i < 2000; i++) g._pvWear(1); ok(!g.pvFaults().length && !g.pv[v].lk, n + ' 修理で漏れが止まる');
    // 摩耗: 吐出弁を中間の開度で使い続ける
    if (c[4]) {
      var id = Object.keys(g.pv).filter(function (k) { return /^(fwp|bfp)D1$/.test(k); })[0]; g.step(1, 1); g.pv[id].p = 0.3; g.pv[id].t = null;
      for (i = 0; i < 3600 * 5; i += 10) g._pvWear(10); var l5 = g.pv[id].lk || 0; for (i = 0; i < 3600 * 3; i += 10) g._pvWear(10);
      ok(!l5 && g.pv[id].lk > 0.009 && g.pv[id].w > 1, n + ' 中間開度 6 時間あまりで弁座が傷む', id + ' w=' + g.pv[id].w.toFixed(2));
      var h = mk(c[0]); h.step(1, 1); for (i = 0; i < 3600 * 9; i += 10) h._pvWear(10); ok(!Object.keys(h.pv).some(function (k) { return h.pv[k].w > 0 || h.pv[k].lk > 0; }), n + ' 全開・全閉なら傷まない');
      // 逆止弁の不良: 止めたポンプが逆に回って壊れる。吐出弁を閉めれば止まる
      var r = mk(c[0]), key = c[8]; run(r, 3); c[7](r); run(r, 3); ok(!r._pg[key].rev, n + ' 逆止弁が良ければ逆流しない');
      r.injectFault({ type: 'check.stuck', value: key, dur: null }); run(r, 20); ok(r._pg[key].rev && P.revN(r, c[4]) === 0.4, n + ' 逆止弁 不良: 止めたポンプへ逆流');
      ok(r.pvFaults().some(function (x) { return x.kind === 'chk'; }), n + ' 逆止弁 不良が起票の対象になる');
      var dv = r.pv[c[4] === 'bfp' ? 'bfpD2' : 'fwpD' + key.slice(-1)]; dv.p = 0; dv.t = null; run(r, 2); ok(!r._pg[key].rev && !r._pg[key].broken, n + ' 吐出弁を閉めれば逆流が止まる');
      dv.p = 1; run(r, 95); ok(r._pg[key].broken, n + ' 90 秒の逆転で壊れる');
      r.pvRepair('chk-' + key); run(r, 2); ok(!r._pg[key].rev, n + ' 逆止弁の修理で逆流が止まる');
    }
  });
  if (ONLY && ONLY !== 'rbmk') return;
  // 1 号機
  var E = require(path.join(BASE, 'js/engine.js')), B1 = require(path.join(BASE, 'js/rbmk-bop.js')), z = [1, 1, 1, 0, 1, 1, 1, 0];
  function rb() { var s = E.createSimulator('rbmk1000', 'rated'), b = B1.create(s, 'rated', { role: 'op', malfunctions: false }); return { s: s, b: b, run: function (sec) { for (var i = 0; i < sec; i++) { s.step(1); b.step(1, z); } } }; }
  var x = rb(), y = rb(); x.run(5); y.run(5); y.b.msDrn.p = 1; y.b.msDrn.t = null; x.run(600); y.run(600);
  ok(Math.abs(y.s.ext.drnFrac - 0.015) < 1e-3 && x.s.ext.drnFrac === 0, 'RBMK ドレン弁 全開で定格蒸気の 1.5 %', y.s.ext.drnFrac.toFixed(4));
  ok(y.s.electricMW < x.s.electricMW || y.b.mkFlow > x.b.mkFlow + 40, 'RBMK ドレン開放で電力か補給水を失う', x.s.electricMW.toFixed(0) + ' → ' + y.s.electricMW.toFixed(0) + ' MW, 補給 ' + x.b.mkFlow.toFixed(0) + ' → ' + y.b.mkFlow.toFixed(0) + ' t/h');
  var e0 = x.b.fwEff; x.b.fwMfv.p = 1; x.run(2); ok(Math.abs(x.b.fwEff - e0 * 0.7) < 0.05, 'RBMK ミニマムフロー弁 全開で能力 7 割', e0.toFixed(2) + ' → ' + x.b.fwEff.toFixed(2)); x.b.fwMfv.p = 0;
  var st = x.b.fw.map(function (f, k) { return f.run ? -1 : k; }).filter(function (k) { return k >= 0; })[0]; if (st == null) { st = 4; x.b.fw[4].run = false; }
  x.b._vRef('fi' + st); x.b.fw[st].inP = 1; x.b.fw[st].outP = 1; x.b.fw[st].inl = x.b.fw[st].out = true; x.run(20); var ek = 'fw' + (st + 1); ok(!x.b.broken[ek] && !x.b.fw[st].revT, 'RBMK 逆止弁が良ければ逆流しない');
  x.s.injectFault({ type: 'check.stuck', value: ek }); x.run(20); ok(x.b.fw[st].revT > 10 && x.b.broken['c-' + ek], 'RBMK 逆止弁 不良: 逆流・起票'); x.run(90); ok(x.b.broken[ek], 'RBMK 90 秒の逆転で壊れる');
  var rr = x.b.reports.filter(function (r) { return r.eq === 'c-' + ek; })[0]; ok(x.b.act('work-req-' + rr.id) === true, 'RBMK 逆止弁の作業依頼'); rr.left = 1; x.run(4); ok(!x.b.chk[ek] && !x.b.broken['c-' + ek], 'RBMK 逆止弁の修理');
  x.s.injectFault({ type: 'valve.leak', value: 'fwiso' }); x.run(5); ok(x.b._leak('fwiso') > 0 && !x.b.broken['v-fwiso'], 'RBMK 弁座の漏れ'); x.b.vwr.fwiso.lkT = 1800; x.run(2); ok(x.b.broken['v-fwiso'], 'RBMK 漏れが見つかり起票');
  x.b._valveFixed('fwiso'); x.run(2); ok(!x.b._leak('fwiso') && !x.b.broken['v-fwiso'], 'RBMK 漏れの修理');
  y.b._vRef('fo0'); var fr = y.b.fw.map(function (f, k) { return f.run ? k : -1; }).filter(function (k) { return k >= 0; })[0]; y.b.fw[fr].outP = 0.3; y.b.fw[fr].outT = null; for (var i = 0; i < 3600 * 7; i += 10) y.b._wearStep(10); ok(y.b.vwr['fo' + fr] && y.b._leak('fo' + fr) > 0.009, 'RBMK 中間開度 7 時間で弁座が傷む');
  P.tr && ok(P.tr('弁座 漏れ', 'en') !== '弁座 漏れ', '英語の言葉がある');
})();

console.log('PIPING LOSS TOTAL: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
