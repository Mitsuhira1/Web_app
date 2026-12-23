// 4〜7号機 全交流電源喪失 (js/plants/sbo.js)。引数で号機を選べる: node tools/test_sbo47.js [bn800|candu6|vver1200|gthtr300]
const fs = require('fs'), vm = require('vm'), B = __dirname + '/../js/';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) bad++; };
const N = { bn800: 'PowerPlantSimBN800', candu6: 'PowerPlantSimCANDU6', vver1200: 'PowerPlantSimVVER1200', gthtr300: 'PowerPlantSimGTHTR' };
const T = require(B + 'trouble.js');
const go = (u, v, sec, act) => { const sb = { console, Math, Date, JSON }; sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
  ['plants/faults.js', 'plants/holdpoint.js', 'plants/engine-' + u + '.js', 'plants/sbo.js'].forEach(x => vm.runInContext(fs.readFileSync(B + x, 'utf8'), sb, { filename: x }));
  const s = sb[N[u]].createSimulator('rated'); let g; for (let i = 0; i < 60; i++) s.step(1);
  T.TROUBLES.filter(t => t.plants.includes(u)).forEach(d => ok(d.faults.every(f => s.faultTypes().includes(f.type)), u + ' ' + d.id + ' は号機の知っている故障'));
  s.injectFault({ type: 'sbo', value: v }); for (let t = 1; t <= sec; t++) { if (t === 600 && act) act(s); g = s.step(1); } return { s, g }; };
const R = {
  bn800: () => { const a = go('bn800', 1, 5400), b = go('bn800', 1, 5400, s => [0, 1].forEach(i => { s.ahxSet(i, true); s.ahxDamperSet(i, 1); }));
    ok(a.g.azActive && !a.g.pumpOn.some(Boolean) && a.g.feedOn === 0, '4号機 АЗ・ポンプ・給水 停止'); ok(b.g.tOut < a.g.tOut - 40, '4号機 AHX で温度が抑えられる (' + a.g.tOut.toFixed(0) + ' → ' + b.g.tOut.toFixed(0) + ' ℃)'); },
  candu6: () => { const a = go('candu6', 1, 5400), b = go('candu6', 1, 5400, s => s.setMssv(true));
    ok(a.g.sds1Tripped && a.g.sgLevel[0] < -1.4, '5号機 放置で SG 水位が下がる (' + a.g.sgLevel[0].toFixed(2) + ' m)'); ok(b.g.tOut < 230 && a.g.tOut > 280, '5号機 MSSV の減圧と落差給水で冷える (' + a.g.tOut.toFixed(0) + ' → ' + b.g.tOut.toFixed(0) + ' ℃)'); },
  vver1200: () => { const a = go('vver1200', 1, 5400), b = go('vver1200', 2, 5400);
    ok(a.g.spot && !b.g.spot, '6号機 СПОТ は値 1 で自動、値 2 で開かない'); ok(a.g.subcool > 20 && a.g.sgLevel[0] > b.g.sgLevel[0] + 0.3, '6号機 СПОТ で SG の水が残る (' + a.g.sgLevel[0].toFixed(2) + ' / ' + b.g.sgLevel[0].toFixed(2) + ' m)'); ok(!a.g.hpi && !b.g.hpi, '6号機 高圧注入は動かない'); },
  gthtr300: () => { const a = go('gthtr300', 1, 7200); ok(a.g.scram && a.g.tgTripped && a.g.precoolFans === 0 && a.g.tFuel < 1200, '7号機 VCS だけで燃料は健全 (' + a.g.tFuel.toFixed(0) + ' ℃)'); }
};
(process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(R)).forEach(u => R[u]());
process.exit(bad ? 1 : 0);
