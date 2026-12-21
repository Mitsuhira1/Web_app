#!/usr/bin/env node
'use strict';
// 8〜10号機の負荷変化率の目安 (NREL/USAID 2020: 石炭 1〜4%/分、コンバインドサイクル 2〜4% (最新鋭 8〜10%)/分、水力 10〜30%/分)
// 号機の BOP の代わりに、出力だけを動かす小さな模型で op-limits.js の監視を確かめる
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function Fake() { this.sim = { t: 0, gross: 0, mode: 'generate', getState: function () { return { grossMW: this.gross, mode: this.mode }; } }; this.msgs = []; }
Fake.prototype.step = function (dt) { this.sim.t += dt; };
Fake.prototype._msg = function (t) { this.msgs.push(t); };
var sb = { console: console, Math: Math, Object: Object, Array: Array };
sb.window = sb; sb.globalThis = sb;
['SteamBOP', 'GtccBOP', 'HydroBOP'].forEach(function (k) { function C() { Fake.call(this); } C.prototype = Object.create(Fake.prototype); C.prototype.constructor = C; sb[k] = {}; sb[k][k] = C; });
vm.runInNewContext(fs.readFileSync(path.join(BASE, 'js/op-limits.js'), 'utf8'), sb, { filename: 'op-limits.js' });
function ramp(K, rated, pctPerMin, minutes) {
  var b = new sb[K][K](); b.sim.gross = 0.8 * rated;
  for (var i = 0; i < 90; i++) b.step(1);   // 並列後の待ち 60 秒
  for (i = 0; i < minutes * 60; i++) { b.sim.gross = Math.max(0.1 * rated, b.sim.gross - rated * pctPerMin / 100 / 60); b.step(1); }
  return b;
}
ok(ramp('SteamBOP', 600, 3, 5).msgs.length === 0, '8号機 3%/分は目安内');
ok(/石炭火力/.test(ramp('SteamBOP', 600, 6, 3).msgs.join()), '8号機 6%/分で超過');
ok(ramp('GtccBOP', 840, 7, 3).msgs.length === 0, '9号機 7%/分は目安内');
ok(/コンバインドサイクル/.test(ramp('GtccBOP', 840, 12, 3).msgs.join()), '9号機 12%/分で超過');
ok(ramp('HydroBOP', 1950, 25, 2).msgs.length === 0, '10号機 25%/分は目安内');
ok(/水力/.test(ramp('HydroBOP', 1950, 40, 1.5).msgs.join()), '10号機 40%/分で超過');
var h = new sb.HydroBOP.HydroBOP(); h.sim.mode = 'pump'; h.sim.gross = 1000; for (var i = 0; i < 200; i++) { h.sim.gross = 1000 - i * 5; h.step(1); }
ok(h.msgs.length === 0, '10号機 揚水中は数えない');
