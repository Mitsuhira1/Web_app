/* 4〜7号機の外部電源喪失と非常用ディーゼル。node tools/test_edg47.js */
'use strict';
globalThis.window = globalThis; const R = require('path').join(__dirname, '..');
globalThis.PPSFaults = require(R + '/js/plants/faults.js'); const B = require(R + '/js/bop-common.js'); globalThis.PPBopCommon = globalThis.PPBopCommon || B;
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) ng++; };
const L = [['bn800', 'PowerPlantSimBN800', 3], ['candu6', 'PowerPlantSimCANDU6', 2], ['vver1200', 'PowerPlantSimVVER1200', 4], ['gthtr300', 'PowerPlantSimGTHTR', 2]];
for (const [u, g] of L) { const m = require(R + '/js/plants/engine-' + u + '.js'); if (!globalThis[g]) globalThis[g] = m; }
require(R + '/js/plants/sbo.js'); require(R + '/js/plants/edg47.js');
const run = (s, n) => { for (let i = 0; i < n; i++) s.step(1, 1); };
for (const [u, g, n] of L) {
  const E = globalThis[g], c = globalThis.PPEdg.U[g];
  let s = E.createSimulator('rated'); run(s, 30); ok(s.edg.length === n && !s.edg.some(e => e.run), u + ' 平常は待機');
  s.injectFault({ type: 'grid.loss' }); run(s, 3); const trip = s.scram || s.azActive || s.sds1 || s.trip || /外部電源喪失/.test(s.events.map(e => e.msg).join('|'));
  ok(trip && s.loopLost && s.acLost, u + ' 外部電源喪失で停止、母線は無電圧'); run(s, c.up + 5);
  ok(s.edg.every(e => e.brk) && !s.acLost, `${u} ${c.up} 秒で全台が受電 (${s.edg.map(e => e.rpm.toFixed(0))} rpm)`); run(s, 60);
  const ld = s.edg[0].loadPct, m = s.events.map(e => e.msg).join('|'); ok(ld > 10 && ld <= 100 && !/全交流電源喪失/.test(m), `${u} 1 台の負荷 ${ld.toFixed(0)} %、全交流電源喪失にはならない`);
  run(s, 1800); const g1 = s.getState(); ok(Object.values(g1).every(v => typeof v !== 'number' || isFinite(v)), `${u} 30 分後 炉出口 ${(g1.tOut || g1.tCoreOut || 0).toFixed(0)} ℃・熱 ${g1.thermalMW.toFixed(1)} MW`);
  s.clearFaultByType('grid.loss'); run(s, 2); ok(!s.loopLost && s.edgCmd(0, false) === null, u + ' 復旧の後は止められる');
  s = E.createSimulator('rated'); run(s, 30); s.injectFault({ type: 'edg.fail', value: 1 }); s.injectFault({ type: 'grid.loss' }); run(s, c.up + 20); ok(!s.edg[0].brk && s.edg[1].brk && !s.acLost && s.edg[1].loadPct > ld, `${u} 1 台失敗、残りが受け持つ (${s.edg[1].loadPct.toFixed(0)} %)`);
  s = E.createSimulator('rated'); run(s, 30); s.injectFault({ type: 'edg.fail', value: n }); s.injectFault({ type: 'grid.loss' }); run(s, c.lim + 20); ok(s._fhas('sbo') && /全交流電源喪失/.test(s.events.map(e => e.msg).join('|')), u + ' 全台失敗で全交流電源喪失');
}
console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0);
