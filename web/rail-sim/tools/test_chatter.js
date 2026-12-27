/* 警報が短い間に付いたり消えたりしない(チャタリングが無い)ことの検査。画面なし。node tools/test_chatter.js [0|1|2] [時] [模擬の分] [種]
 * 障害「多い」で放っておき、警報ごとに、付いていた長さと、消えてからまた付くまでの長さを測る */
'use strict';
const J = __dirname + '/../js/', World = require(J + 'world.js'), li = +process.argv[2] || 0, h = +process.argv[3] || 7, min = +process.argv[4] || 120, seed = +process.argv[5] || 3, L = [require(J + 'layout.js'), require(J + 'net-jr.js'), require(J + 'net-sanyo.js')][li];
const w = new World(L, { start: h * 3600, fault: 2, seed }), K = {}, R = {}; let prev = new Set(w.alarms.map(a => a.key)), total = 0;
const kind = k => k.replace(/^(pt|lamp|tc|ctc|site|feed|seis|wait|veh|idle).*/, '$1'), hit = (t, k, d, s) => { const r = R[t + kind(k)] = R[t + kind(k)] || { n: 0, min: 1e9, eg: '' }; r.n++; if (d < r.min) { r.min = d; r.eg = s; } };
for (let s = 0; s < min * 60 && !w.over; s++) {
  w.run(1); const now = new Set(w.alarms.map(a => a.key)), t = w.il.now;
  w.alarms.forEach(a => { if (prev.has(a.key)) return; total++; const q = K[a.key] = K[a.key] || {}; if (q.off && t - q.off < 180) hit('消えて再び ', a.key, t - q.off, a.s); q.on = t; q.s = a.s; });
  prev.forEach(k => { if (now.has(k)) return; const q = K[k] = K[k] || {}; if (q.on && t - q.on < 30) hit('短い点灯 ', k, t - q.on, q.s); q.off = t; }); prev = now;
}
const ng = Object.keys(R).length; console.log(L.name, h + '時', '種' + seed, '警報', total + '回', w.over ? '事故で終了 ' + w.over.s : ''); for (const k in R) console.log('  NG', k, R[k].n + '回', '最短', R[k].min + '秒', R[k].eg); console.log(ng ? 'NG' : 'OK'); process.exitCode = ng ? 1 : 0;
