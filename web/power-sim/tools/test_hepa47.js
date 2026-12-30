/* 4〜7号機の排気 HEPA。node tools/test_hepa47.js */
'use strict';
globalThis.window = globalThis; const R = require('path').join(__dirname, '..'); globalThis.PPSFaults = require(R + '/js/plants/faults.js');
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) ng++; }, run = (s, n) => { for (let i = 0; i < n; i++) s.step(1, 1); };
const L = [['bn800', 'PowerPlantSimBN800', { type: 'na.leak', target: 0, value: 0.05 }], ['candu6', 'PowerPlantSimCANDU6', { type: 'pht.leak', value: 5 }], ['vver1200', 'PowerPlantSimVVER1200', null], ['gthtr300', 'PowerPlantSimGTHTR', { type: 'he.leak', value: 0.2 }]];
for (const [u, g] of L) { const m = require(R + '/js/plants/engine-' + u + '.js'); if (!globalThis[g]) globalThis[g] = m; } require(R + '/js/plants/hepa47.js');
for (const [u, g, f] of L) {
  const s = globalThis[g].createSimulator('rated'); run(s, 3600); ok(s.vent.dp > 0.82 && s.vent.dp < 0.84 && s.vent.rad < 0.3, `${u} 1 時間で差圧 ${s.vent.dp.toFixed(3)} kPa・放射線 ${s.vent.rad.toFixed(2)}`);
  ok(/閉じるか/.test(s.ventCmd('change')), u + ' 通している間は取替できない');
  s.ventCmd('close'); run(s, 300); const c = s.vent.rad; s.ventCmd('open'); run(s, 400); ok(c > 3.5 && s.vent.rad < 0.4, `${u} ダンパ閉で ${c.toFixed(1)} へ上がり、開けると戻る`);
  if (u === 'vver1200') s.setLoca(0.2); else s.injectFault(f); const d0 = s.vent.dp, r0 = s.vent.rad; run(s, 200); const dd = s.vent.dp - d0, dr = s.vent.rad - r0; ok(u === 'bn800' ? dd > 0.05 : dr > 0.1, `${u} 漏えいで差圧 +${dd.toFixed(3)}・放射線 +${dr.toFixed(2)}`);
  s.vent.dp = 2.31; run(s, 1); ok(s.vent.byp, u + ' 差圧 2.3 kPa でバイパス 自動 開'); s.ventCmd('change'); run(s, 1201); ok(s.vent.dp < 0.45 && !s.vent.left, u + ' 取替で差圧が戻る');
}
console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0);
