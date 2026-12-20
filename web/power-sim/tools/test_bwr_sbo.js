#!/usr/bin/env node
'use strict';
// 3号機 BWR: 外部電源喪失 (LOOP) と全交流電源喪失 (SBO)。RPS 母線の無電圧でスクラム・MSIV 閉、EDG 自動起動、
// EDG が起動しないと RCIC だけで注水し、蓄電池 (8 時間, 推定) が尽きると RCIC が止まって炉心が露出する
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.resolve(__dirname, '..');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-bwr.js', 'js/bwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
  .forEach(function (rel) { vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }); });
function mk() { var sim = sb.PowerPlantSimBWR.createSimulator('rated'), b = new sb.BwrBOP.BwrBOP(sim, 'rated'); for (var i = 0; i < 60; i++) b.step(1, 1); return b; }
function msgs(b) { return (b._maint.state.msgs || []).map(function (m) { return m.text; }).join(' | '); }
function run(b, sec) { for (var i = 0; i < sec; i++) b.step(1, 1); return b.sim.getState(); }
var a = mk(); a.sim.injectFault({ type: 'grid.loss' });
var s = run(a, 60);
ok(s.scramActive && a.sim.msivOpen < 0.05, '外部電源喪失でスクラム・MSIV 閉');
ok(a.safe.edg.every(function (g) { return g.brk; }), '非常用ディーゼル A・B・H が自動起動して並列');
ok(!/全交流電源喪失/.test(msgs(a)), 'ディーゼルが並列すれば全交流電源喪失ではない');
// 崩壊熱 (ANS-5.1 に近い値)
var d1 = a.sim.getState().decayHeatFrac; s = run(a, 3600); var d2 = s.decayHeatFrac;
ok(d2 > 0.008 && d2 < 0.016, '崩壊熱 停止 1 時間で約 1% (' + (d2 * 100).toFixed(2) + '%)');
var b = mk(); b.sim.injectFault({ type: 'grid.loss' }); b.sim.injectFault({ type: 'edg.fail', value: 3 });
s = run(b, 120);
ok(/全交流電源喪失/.test(msgs(b)) && !b.safe.edg.some(function (g) { return g.brk; }), 'EDG が起動せず全交流電源喪失');
var hp = 0, rc = 0; for (var i = 0; i < 4 * 3600; i++) { b.step(1, 1); var g = b.sim.getState(); if (g.hpcsKgS > 0 || g.lpcsKgS > 0) hp++; if (g.rcicRun) rc++; }
s = b.sim.getState();
ok(hp === 0 && rc > 600, 'HPCS・LPCS は使えず RCIC だけで注水 (RCIC ' + Math.round(rc / 60) + ' 分)');
ok(s.waterLevelTrueM > -4.5 && !s.damaged, '蓄電池が残るあいだは炉心が露出しない');
s = run(b, 4 * 3600 + 60);
ok(b.safe.battPct === 0 && /直流電源 枯渇/.test(msgs(b)), '8 時間で直流電源 枯渇、RCIC 停止');
var tU = null; for (i = 0; i < 6 * 3600; i++) { b.step(1, 1); if (tU == null && b.sim.getState().waterLevelTrueM < -4.5) tU = i; }
s = b.sim.getState();
ok(tU != null && s.damaged, '注水がなくなり炉心が露出・損傷 (燃料上端を下回るのは枯渇の ' + (tU / 60).toFixed(0) + ' 分後)');
