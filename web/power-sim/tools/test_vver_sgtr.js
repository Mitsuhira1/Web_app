// 6号機 SG の 1 次側から 2 次側への漏えい (sgtr): 1 本の破断は補給で追いつく / コレクタの漏えいは АЗ、隔離・冷却・減圧で止まる
const fs = require('fs'), vm = require('vm'), B = __dirname + '/../js/';
const sb = { console, Math, Date, JSON }; sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
['plants/faults.js', 'plants/holdpoint.js', 'plants/engine-vver1200.js', 'plants/sbo.js', 'trouble.js'].forEach(f => vm.runInContext(fs.readFileSync(B + f, 'utf8'), sb, { filename: f }));
const E = sb.PowerPlantSimVVER1200; let bad = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) bad++; };
const mk = v => { const s = E.createSimulator('rated'); for (let i = 0; i < 60; i++) s.step(1); s.injectFault({ type: 'sgtr', value: v, target: 1 }); return s; };
{ const s = mk(10); let g; for (let t = 0; t < 2400; t++) g = s.step(1);
  ok(!g.scram && g.pzrLevel > 0.45 && g.pzrLevel < 0.55, '1 本の破断: 補給で追いつき АЗ にならない (水位 ' + (g.pzrLevel * 100).toFixed(0) + '%)');
  ok(s.events.some(e => e.code === 'SG_RAD'), '主蒸気 放射能 高 が記録に出る'); }
{ const s = mk(40); let g, tAz = 0, stop = 0;
  for (let t = 1; t <= 2700; t++) { g = s.step(1); if (!tAz && g.scram) tAz = t;
    if (t === 900) s.setMsiv(1, false);
    if (t > 900) s.setBruK(g.steamP > 4.6 ? 0.15 : 0.03);
    if (t > 1500) s.setPzrSpray(g.p1 > g.sgtrP - 0.15 && g.subcool > 15 ? 1 : 0);
    if (!stop && t > 1500 && g.sgtrKgS < 0.5) stop = t; }
  ok(tAz > 200 && tAz < 900, '加圧器 水位 低で АЗ (' + tAz + ' 秒)');
  ok(stop && g.sgtrKgS < 0.5, '隔離・冷却・減圧で漏えいが止まる (' + stop + ' 秒)');
  ok(g.sgLevel[1] > 0.6 && g.sgLevel[1] < 1.9 && g.sgLevel[0] < 0.2, '破損 SG の水位だけが高い (' + g.sgLevel[1].toFixed(2) + ' m)');
  ok(g.subcool > 5 && g.tOut < 270, 'サブクールを保って冷えている (' + g.subcool.toFixed(0) + ' ℃)'); }
{ const s = mk(40); let g; for (let t = 0; t < 4200; t++) { g = s.step(1); if (t === 900) s.setMsiv(1, false); }
  ok(s.events.some(e => e.code === 'SG_FULL'), '隔離だけして 1 次系を下げないと破損 SG が満水になる');
  ok(g.sgtrRel, '蒸気を大気へ放出する'); }
{ const TS = sb.TroubleSystem || sb.PPTrouble || Object.values(sb).find(x => x && x.TROUBLES);
  TS.TROUBLES.filter(t => t.plants.includes('vver1200')).forEach(d => { const s = E.createSimulator('rated'), y = s.faultTypes();
    ok(d.faults.every(f => y.includes(f.type)), d.id + ' は号機の知っている故障'); }); }
process.exit(bad ? 1 : 0);
