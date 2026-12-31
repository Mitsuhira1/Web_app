/* 4〜7号機 定格から始めて 10 分、主な値が動かないこと。node tools/test_rated0.js */
'use strict';
globalThis.window = globalThis; const R = require('path').join(__dirname, '..');
globalThis.PPSFaults = require(R + '/js/plants/faults.js'); globalThis.PPBopCommon = require(R + '/js/bop-common.js');
let ng = 0; const L = [['bn800', 'PowerPlantSimBN800'], ['candu6', 'PowerPlantSimCANDU6'], ['vver1200', 'PowerPlantSimVVER1200'], ['gthtr300', 'PowerPlantSimGTHTR']];
for (const [u, g] of L) { const m = require(R + '/js/plants/engine-' + u + '.js'); if (!globalThis[g]) globalThis[g] = m; }
require(R + '/js/plants/rated0.js');
for (const [u, g] of L) {
  const s = globalThis[g].createSimulator('rated'), q = () => { const x = s.getState(); return [x.powerFrac * 100, x.thermalMW, x.elecMW, x.steamP || x.tCoreOut]; };
  if (u === 'candu6') { s.daP = 0.46; s.daLevel = 2.1; } if (u === 'bn800') s.daLevel = 2.1;
  s.step(5, 1); const a = q(); let w = a.map(() => 0);
  for (let i = 0; i < 600; i++) { s.step(1, 1); q().forEach((v, j) => { w[j] = Math.max(w[j], Math.abs(v - a[j]) / a[j] * 100); }); }
  const ok = w.every(x => x < 1.3); if (!ok) ng++; console.log((ok ? 'ok ' : 'NG ') + u + ' 10 分の動き ' + w.map(x => x.toFixed(2) + ' %').join(' ') + ' (出力・熱・電気・圧力/温度) ' + a.map(x => x.toFixed(1)).join(' '));
}
process.exit(ng ? 1 : 0);
