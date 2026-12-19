#!/usr/bin/env node
'use strict';
// 2号機 PWR: 復水配管 破断 (美浜 3号 2004 型)。根拠: 原子力委員会 定例会議 2005 資料 1-1 (美浜発電所 3号機 2次系配管破損事故 報告)
// 経過: 15:22 火災報知器 → 15:26 緊急負荷降下 → 15:28「3A SG 給水<蒸気流量不一致トリップ」で原子炉自動停止 → 補助給水ポンプ自動起動
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function mk() { return new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated'); }
function msgs(b) { return b.msgs.map(function (m) { return m.msg; }).join(' | '); }
function evs(b) { return (b.sim.events || []).map(function (e) { return e.msg; }).join(' | '); }
var b = mk(), i;
for (i = 0; i < 120; i++) b.step(1, 1);
var da0 = b.da.level;
b.sim.injectFault({ type: 'cond.rupture' });
var tTrip = null;
for (i = 0; i < 1800; i++) { b.step(1, 1); if (tTrip == null && b.sim.scramActive) { tTrip = i; break; } }
ok(/火災報知器/.test(msgs(b)), '火災報知器の動作が出る');
ok(b.da.level < da0, '脱気器水位が下がる (' + da0.toFixed(2) + ' → ' + b.da.level.toFixed(2) + ' m)');
ok(tTrip != null && tTrip < 1200, '原子炉が自動停止 (' + tTrip + ' s): ' + (evs(b).match(/[^|]*自動スクラム[^|]*/) || [''])[0]);
for (i = 0; i < 300; i++) b.step(1, 1);
ok(b.sim.afwOn, '補助給水ポンプ 自動起動');
ok((b.condLeakT || 0) > 50, '流出量 ' + Math.round(b.condLeakT) + ' t');
var c = mk(); for (i = 0; i < 120; i++) c.step(1, 1); c.sim.injectFault({ type: 'cond.rupture' }); for (i = 0; i < 30; i++) c.step(1, 1);
c.cp.forEach(function (x) { x.run = false; }); var l0 = c.condLeakT; for (i = 0; i < 60; i++) c.step(1, 1);
ok(c.condLeakT - l0 < 1, '復水ポンプを止めると流出が止まる');
var d = mk(); for (i = 0; i < 1200; i++) d.step(1, 1);
ok(!d.sim.scramActive, '破断なしでは止まらない');
var e = mk(); for (i = 0; i < 60; i++) e.step(1, 1);
e.sim.valveCmd('afwD1', false); e.sim.valveCmd('afwD3', false); for (i = 0; i < 30; i++) e.step(1, 1);
e.sim.injectFault({ type: 'afw.valveStuck' }); e.sim.valveCmd('afwD1', true); e.sim.valveCmd('afwD3', true);
e.sim.afwOn = true; for (i = 0; i < 60; i++) e.step(1, 1);
ok(e.sim._afwStuckPos && e.sim._afwStuckPos[0] < 0.05, '出口弁 固着: A・C は閉のまま (指令は開)');
