// 2号機 SG 伝熱管破断 (SGTR): 漏えい・加圧器圧力低トリップ・安全注入・主給水隔離・破損 SG の隔離と減圧で漏えいが止まる
const P = __dirname + '/../js/';
globalThis.PPSFaults = require(P + 'plants/faults.js');
const E = require(P + 'plants/engine-pwr.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) bad++; };
const s = E.createSimulator('rated'); for (let i = 0; i < 60; i++) s.step(1);
s.injectFault({ type: 'sgtr', value: 40 });
s.step(1); let g = s.getState();
ok(g.sgtrKgS > 35 && g.sgtrKgS < 45, '定格差圧で約 40 kg/s 漏れる (' + g.sgtrKgS.toFixed(1) + ')');
let tTrip = 0, tSi = 0;
for (let t = 2; t <= 600; t++) { s.step(1); g = s.getState(); if (!tTrip && g.scramActive) tTrip = t; if (!tSi && g.siCmd) tSi = t; }
ok(tTrip > 60 && tTrip < 400, '加圧器圧力低で原子炉トリップ (' + tTrip + ' 秒)');
ok(tSi > 0 && tSi < 600, '安全注入が自動起動 (' + tSi + ' 秒)');
ok(!g.mfwCmd[0] && !g.mfwCmd[1], '安全注入信号で主給水隔離');
ok(g.sgtrBias > 0.1, '破損 SG の水位が他より上がる (+' + (g.sgtrBias * 100).toFixed(0) + '%)');
// 隔離・冷却・減圧
s.valveCmd('arvB1', false); s.valveCmd('msiv1', false); s.valveCmd('fiv1', false); s.valveCmd('afwD1', false); s.arvAuto = false; s.setArv(0.6);
for (let t = 601; t <= 1500; t++) s.step(1);
s.setArv(0.15);
for (let t = 1501; t <= 1800; t++) s.step(1);
g = s.getState();
ok(g.sgtrPsg > 6, '隔離した破損 SG は圧力を保つ (' + g.sgtrPsg.toFixed(2) + ' MPa)');
s.stopSafety('si'); s.valveCmd('porv1', true);
for (let t = 1801; t <= 2100; t++) s.step(1);
g = s.getState();
ok(g.primaryPressureMPa < g.sgtrPsg && g.sgtrKgS < 0.5, '一次系を破損 SG より下げると漏えいが止まる (' + g.primaryPressureMPa.toFixed(2) + ' < ' + g.sgtrPsg.toFixed(2) + ' MPa)');
ok(g.fuelTempC < 1100, '燃料は健全 (' + g.fuelTempC.toFixed(0) + ' ℃)');
// 盤の表示 (pwr-bop): 主蒸気 N-16 の上昇と破損 SG の水位
{
  const fs = require('fs'), path = require('path'), vm = require('vm'), BASE = path.resolve(__dirname, '..');
  const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map };
  sb.window = sb; sb.globalThis = sb;
  ['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js', 'js/motor-bus.js', 'js/op-limits.js']
    .forEach(rel => vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }));
  const b = new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator('rated'), 'rated');
  for (let i = 0; i < 120; i++) b.step(1, 1);
  const n0 = b.vent.n16Rad;
  b.sim.injectFault({ type: 'sgtr', value: 40 });
  for (let i = 0; i < 90; i++) b.step(1, 1);
  ok(b.vent.n16Rad > n0 + 1.5, '主蒸気 N-16 が上がる (' + n0.toFixed(2) + ' → ' + b.vent.n16Rad.toFixed(2) + ' µSv/h)');
  for (let i = 0; i < 300; i++) b.step(1, 1);
  ok(b.loops[0].sgLevelPct > b.loops[1].sgLevelPct + 10, 'SG-1 の水位だけが上がる (' + b.loops[0].sgLevelPct.toFixed(0) + '% / ' + b.loops[1].sgLevelPct.toFixed(0) + '%)');
  ok(b.vent.n16Rad < 1.0, 'トリップ後は N-16 が消える (' + b.vent.n16Rad.toFixed(2) + ')');
}
process.exit(bad ? 1 : 0);
