#!/usr/bin/env node
'use strict';
// 7号機 GTHTR300: 前置冷却器の送風機と圧縮機入口温度。送風機が全部止まると熱を捨てられないので、圧縮機入口温度 高でガスタービンと原子炉が止まる。
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function load(noTrip) {
  var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON, isFinite: isFinite, isNaN: isNaN };
  sb.window = sb; sb.globalThis = sb;
  ['js/plants/faults.js', 'js/plants/holdpoint.js', 'js/plants/engine-gthtr300.js'].forEach(function (rel) {
    var src = fs.readFileSync(path.join(BASE, rel), 'utf8');
    if (noTrip) src = src.replace('this.tCompIn > 60 && !this.byp.comp && !this.tgTripped', 'false');
    vm.runInNewContext(src, sb, { filename: rel });
  });
  return sb.PowerPlantSimGTHTR;
}
function run(s, n) { for (var i = 0; i < n; i++) s.step(1, 1); return s.getState(); }
var E = load(), s, g;
s = E.createSimulator('rated'); g = run(s, 1800);
ok(Math.abs(g.tCompIn - 28) < 0.3 && Math.abs(g.elecMW - 275) < 5, '定格: 圧縮機入口 ' + g.tCompIn.toFixed(1) + ' ℃、' + g.elecMW.toFixed(0) + ' MWe');
[[3, 30, 32], [2, 34, 38], [1, 48, 54]].forEach(function (c) {
  s = E.createSimulator('rated'); s.setFans(c[0]); g = run(s, 1200);
  ok(g.tCompIn > c[1] && g.tCompIn < c[2] && !g.tgTripped && !g.scram, '送風機 ' + c[0] + ' 台: ' + g.tCompIn.toFixed(1) + ' ℃、' + g.elecMW.toFixed(0) + ' MWe で運転は続く');
});
s = E.createSimulator('rated'); s.setFans(0); g = run(s, 60);
ok(g.tgTripped && g.scram && g.elecMW === 0, '送風機 0 台: 1 分以内にガスタービン トリップと原子炉スクラム');
g = run(s, 3600 * 4); ok(g.tFuel < 1300 && g.tCompIn < 60, '停止後 4 時間: 燃料 ' + g.tFuel.toFixed(0) + ' ℃、圧縮機入口 ' + g.tCompIn.toFixed(0) + ' ℃');
// 保護が無いとしたら: 熱が消えずに系統に残り、一定の温度では落ち着かない (熱収支の確かめ)
s = load(true).createSimulator('rated'); s.setFans(0); var a = run(s, 60).tCompIn, b = run(s, 60).tCompIn; ok(b > a + 50, '捨てられない熱で温度が上がり続ける (1 分 ' + a.toFixed(0) + ' ℃ → 2 分 ' + b.toFixed(0) + ' ℃)');
s = E.createSimulator('cold'); g = run(s, 3600); ok(g.tCompIn < 40, '冷態停止 (送風機 停止・停止時冷却系) では冷えたまま (' + g.tCompIn.toFixed(0) + ' ℃)');
