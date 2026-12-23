#!/usr/bin/env node
'use strict';
// 2号機 PWR: 制御群 A〜D の重なり運転、逃がし弁と元弁、圧力低 安全注入の阻止 (P-11)、SG ごとの圧力、ほう酸タンクの減り方
const fs = require('fs'), path = require('path'), vm = require('vm'), BASE = path.resolve(__dirname, '..');
let ng = 0; const ok = (c, m) => { if (!c) { ng++; console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); };
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js', 'js/motor-bus.js'].forEach(r => vm.runInNewContext(fs.readFileSync(path.join(BASE, r), 'utf8'), sb, { filename: r }));
const C = sb.PwrBOP.PwrBOP || sb.PwrBOP, mk = ic => { const s = sb.PowerPlantSimPWR.createSimulator(ic); const b = new C(s, ic); return { s, b, run: (n, f) => { for (let i = 0; i < n; i++) { b.step(1, 1); if (f) f(i); } return s.getState(); } }; };
const B = o => { const b = o.s.getState().rodBanks; return ['A', 'B', 'C', 'D'].map(k => Math.round(b[k])); }, eq = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
// 1) 定格: D 群 171。全挿入すると 0 まで入る。重なりは 100 step
let o = mk('rated'); o.run(5); ok(eq(B(o), [228, 228, 228, 171]), '定格 ' + B(o));
{ const s = sb.PowerPlantSimPWR.createSimulator('rated'); s.setFeedbackEnabled(false); s.az5 = () => {}; s.commandRods(1); let c = null; for (let i = 0; i < 1000; i++) { s.step(1); const b = s.banks; if (c == null && b.C < 227.5) c = b.D; } ok(Math.abs(c - 100) < 2, 'C 群の動き始め D ' + c.toFixed(0)); ok(Object.values(s.banks).every(v => v < 1) && s.rodX > 0.999, '全部入れると 4 群とも 0 step'); s.commandRods(0); for (let i = 0; i < 1000; i++) s.step(1); ok(Object.values(s.banks).every(v => v > 227), '全部引くと 4 群とも 228 step'); }
{ const p = mk('rated'); p.run(5); p.b.act('bank-B'); const x = p.s.rodX; for (let i = 0; i < 10; i++) { p.s.moveRods(1 / 228); p.run(3); } ok(eq(B(p), [228, 218, 228, 171]) && p.s.rodX > x, 'B 群だけを選ぶと B 群だけが動く ' + B(p)); p.b.act('bank-D'); p.s.moveRods(1 / 228); p.run(3); ok(eq(B(p), [228, 218, 228, 170]), '1 回押すと 1 step ' + B(p));
  const q = mk('rated'), j = JSON.parse(p.b.serialize()); q.b.restore(JSON.stringify(j)); ok(eq(B(q), B(p)), '保存と読込で群の位置が同じ'); delete j.core.banks; delete j.core.sgP4; delete j.core.pv.arvB1; q.b.restore(JSON.stringify(j)); q.run(5); ok(isFinite(q.s.n) && q.s.getState().sgP4.length === 4 && q.s.pv.arvB1.p === 1, '古い保存も読める'); }
{ const p = mk('rated'); p.run(5); p.s.az5(); p.run(4); ok(eq(B(p), [0, 0, 0, 0]), 'トリップで 4 群とも 0'); }
// 2) 逃がし弁: 元弁を閉じると流れが止まる
{ const p = mk('rated'); p.run(5); p.s.valveCmd('porv1', true); p.run(8); const t = p.b.prt.pressKPa; ok(p.s.porvFlow > 0.9 && t > 125, '逃がし弁を開くと流れ、逃がしタンクの圧力が上がる'); p.s.valveCmd('porvB1', false); p.run(12); ok(p.s.porvFlow === 0, '元弁を閉じると止まる'); const u = p.b.prt.pressKPa; p.run(20); ok(p.b.prt.pressKPa <= u, '逃がしタンクの圧力はもう上がらない'); }
// 3) 圧力低 安全注入の阻止
{ const go = blk => { const p = mk('rated'); p.run(5); p.s.az5(); p.run(300); let r = null; p.s.setHeaterMan(0); p.s.setSprayMan(0.6); for (let i = 0; i < 3000 && p.s.primaryPressureMPa > 11; i++) { p.run(1); if (blk && r == null) { const a = p.b.act('si-blk'); if (a === true) r = p.s.primaryPressureMPa; } } return { p, r }; };
  const a = go(0), c = go(1); ok(a.p.s.siCmd, '阻止しないと 12.6 MPa で起動'); ok(c.r != null && c.r <= 13.8 && c.r > 13.6 && !c.p.s.siCmd, '13.8 MPa 以下で阻止でき、起動しない (' + (c.r || 0).toFixed(2) + ')'); c.p.s.setSprayMan(0); c.p.s.setHeaterMan(1); c.p.s.primaryPressureMPa = 13.9; c.p.run(2); ok(!c.p.s.siBlock, '13.8 MPa を超えると自動で解除'); }
// 4) ほう酸タンク: 740 ppm の濃縮で 約 17 %
{ const p = mk('rated'); p.run(5); p.s.az5(); p.run(60); const l = p.b.cvcs.batLevel, b0 = p.s.boronPpm; p.s.setBoronMode('borate'); p.run(9000, () => { if (p.s.boronPpm - b0 >= 740) p.s.setBoronMode('none'); }); const dl = l - p.b.cvcs.batLevel; ok(dl > 14 && dl < 20 && p.s.boronPpm - b0 > 735, '740 ppm の濃縮で BAT が ' + dl.toFixed(1) + ' % 減る'); }
// 5) SG ごとの圧力: 閉じた SG だけ別の圧力。元弁を閉じた SG は逃がし弁で下がらない
{ const p = mk('rated'); p.run(5); p.s.az5(); p.run(300); p.s.valveCmd('msiv1', false); p.s.valveCmd('arvB1', false); p.s.valveCmd('msiv2', false); p.run(30); p.s.setArvAuto(false); p.s.setArv(0.5); const g = p.run(900), P = g.sgP4; ok(P[0] > P[2] + 2, '元弁を閉じた SG-1 は圧力を保つ ' + P.map(x => x.toFixed(2))); ok(Math.abs(P[2] - P[3]) < 1e-9, 'つながった SG は同じ圧力'); }
console.log(ng ? 'NG ' + ng : 'すべて ok');
