#!/usr/bin/env node
'use strict';
// 壊れた保存を読まない (PPBopCommon.checkSave)。正しい保存は、初期条件が違っても読める (2026-12-25)
var fs = require('fs'), path = require('path'), vm = require('vm'), BASE = path.resolve(__dirname, '..'), ng = 0;
function ok(c, m) { if (!c) { ng++; console.log('NG', m); } else console.log('ok', m); }
function box(files) {
  var sb = { console: console, Math: Math, Date: Date, JSON: JSON, setTimeout: setTimeout };
  sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
  files.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(BASE, f), 'utf8'), sb, { filename: f }); });
  return sb;
}
var G = { pwr: ['PowerPlantSimPWR', 'PwrBOP', 'rated', 'cold_shutdown'], bwr: ['PowerPlantSimBWR', 'BwrBOP', 'rated', 'cold_shutdown'], steam: ['PowerPlantSimSteam', 'SteamBOP', 'rated', 'cold'],
  gtcc: ['PowerPlantSimGTCC', 'GtccBOP', 'rated', 'cold'], hydro: ['PowerPlantSimHydro', 'HydroBOP', 'rated', 'standby'] };
function judge(u, chk, a, b, other) {
  ok(chk(a, b) && chk(b, a), u + ' 正しい保存は読む (定格⇔停止)');
  var num = /(":)-?[0-9.]+(e-?\d+)?/g;
  ok(!chk(a.slice(0, a.length >> 1), a), u + ' 途中で切れた保存は読まない');
  ok(!chk('{}', a) && !chk('null', a) && !chk('[]', a), u + ' 空の保存は読まない');
  ok(!chk(a.replace(num, '$1"x"'), a), u + ' 数が文字に変わった保存は読まない');
  ok(!chk(a.replace(num, '$11e999'), a), u + ' 数が無限大の保存は読まない');
  if (other) ok(!chk(other, a), u + ' 別の号機の保存は読まない');
}
var prev = null;
Object.keys(G).forEach(function (u) {
  var g = G[u], sb = box(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-' + u + '.js', 'js/' + u + '-bop.js', 'js/motor-bus.js', 'js/op-limits.js']);
  var E = sb[g[0]], mk = E.createSimulator || E.createSteamSimulator || E.createGTCCSimulator || E.createHydroSimulator, C = sb[g[1]][g[1]];
  function snap(ic) { var b = new C(mk(ic), ic); for (var i = 0; i < 30; i++) b.step(1, 1); var s = b.serialize(); return typeof s === 'string' ? s : JSON.stringify(s); }
  var a = snap(g[2]); judge(u, sb.PPBopCommon.checkSave, a, snap(g[3]), prev); prev = a;
});
prev = null;
var CK = box(['js/bop-common.js']).PPBopCommon.checkSave;
['bn800', 'candu6', 'vver1200', 'gthtr300'].forEach(function (u) {
  var E = require('../js/plants/engine-' + u + '.js');
  function snap(ic) { var s = E.createSimulator(ic); for (var i = 0; i < 30; i++) s.step(1, 1); return JSON.stringify(s); }
  var a = snap('rated'); judge(u, CK, a, snap('cold'), prev); prev = a;
});
console.log(ng ? ng + ' 件 NG' : 'すべて ok'); process.exit(ng ? 1 : 0);
