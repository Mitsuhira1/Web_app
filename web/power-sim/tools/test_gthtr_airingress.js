/* 10号機 GTHTR300: 1次系破断の減圧事故と空気侵入 (INL/EXT-08-14840 の成層流、JAEA の燃料 1600 ℃ 以下) */
const P = __dirname + '/../js/';
globalThis.PPSFaults = require(P + 'plants/faults.js');
const E = require(P + 'plants/engine-gthtr300.js');
let ng = 0;
function check(n, ok, i) { console.log((ok ? 'ok ' : 'NG ') + n + (i ? ' (' + i + ')' : '')); if (!ok) ng++; }
const s = E.createSimulator('rated');
function run(sec) { let g; for (let k = 0; k < sec; k++) g = s.step(1, 1); return g; }
let g = run(600);
check('定格は安定 (275 MWe)', Math.abs(g.elecMW - 275) < 2 && !g.scram && !g.alarms.P_LO, g.elecMW.toFixed(1));
s.injectFault({ type: 'he.leak', value: 6.0 });
g = run(20);
check('大漏えいで He 圧力 急減のスクラム', g.scram && /急減/.test(g.scramReason || ''), g.scramReason);
g = run(1200);
check('約 20 分で大気圧まで減圧', g.p < 0.15 && g.depressT > 0, 'p=' + g.p.toFixed(2));
check('タンクの He 注入中は空気が入らない', g.airFrac < 0.01 && g.tank > 0.05, 'air=' + g.airFrac.toFixed(2) + ' tank=' + g.tank.toFixed(2));
let tAir = -1, tMax = 0;
for (let k = 0; k < 60 * 3600; k += 60) { g = run(60); if (tAir < 0 && g.airFrac > 0.1) tAir = g.t; tMax = Math.max(tMax, g.tFuel); }
check('タンクが空になると空気が入る', tAir > 0 && tAir < 3 * 3600, (tAir / 3600).toFixed(2) + ' h');
check('黒鉛が酸化した', g.cOxKg > 1000, g.cOxKg.toFixed(0) + ' kg');
check('格納容器の酸素がなくなると酸化が止まる', g.o2Left <= 0 && g.qOx === 0);
check('燃料温度は 1600 ℃ 以下 (受動除熱)', tMax < 1600, tMax.toFixed(0) + ' ℃');
check('事象記録に減圧・空気侵入・酸化', ['DEPRESS', 'AIR_IN', 'GRAPH_OX'].every(c => s.events.some(e => e.code === c)));
// 小漏えいはタンクで補えるあいだは減圧しない
const s2 = E.createSimulator('rated'); s2.injectFault({ type: 'he.leak', value: 0.2 });
let g2; for (let k = 0; k < 1800; k++) g2 = s2.step(1, 1);
check('小漏えいではスクラムも減圧もしない', !g2.scram && g2.depressT === 0 && g2.airFrac === 0, 'inv=' + g2.inv.toFixed(3));
console.log(ng ? ng + ' 件 NG' : 'すべて ok'); process.exit(ng ? 1 : 0);
