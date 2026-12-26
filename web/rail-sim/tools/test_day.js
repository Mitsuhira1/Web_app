/* 障害なしで、PRC だけでダイヤどおり走るか。node tools/test_day.js 始めの時 時間数 [v] */
const World = require('../js/world.js'), L = require('../js/layout.js'), H = +process.argv[2] || 7, N = +process.argv[3] || 1, f = s => new Date(s * 1000).toISOString().slice(11, 19);
let c0 = Date.now(); const w = new World(L, { start: H * 3600, seed: 3, fault: 0 }); console.log('準備', Date.now() - c0, 'ms 在線', w.trains.length); c0 = Date.now();
const wt = {}; let late = [], seen = new Set();
for (let i = 0; i < N * 3600 && !w.over; i++) { w.run(1); w.alarms.forEach(a => { if (!wt[a.s]) wt[a.s] = f(w.il.now); }); }
for (const p of w.trips) if (p.type !== '入換') for (const s of p.steps) if (s.ad && s.ad > H * 3600 && s.dep) late.push([s.ad - s.dep, p.no + ' ' + p.type + ' ' + (s.s === undefined ? '' : L.stations[s.s].name)]);
late.sort((a, b) => b[0] - a[0]); const avg = late.reduce((a, b) => a + b[0], 0) / late.length;
if (process.argv[4]) { w.logs.forEach(l => console.log(f(l.t), l.k, l.s)); w.calls.forEach(c => console.log('無線', f(c.t), c.from, c.s)); }
console.log('計算', Date.now() - c0, 'ms 終了', f(w.il.now), '在線', w.trains.length, '記録', late.length, '平均遅れ', Math.round(avg), '秒 最大', late.slice(0, 4).map(x => Math.round(x[0]) + ':' + x[1]).join(' / ')); console.log('警報', Object.entries(wt).slice(0, 12).map(x => x.join(' ')).join(' | '));
const bad = w.over || late[0][0] > 240 || w.logs.some(l => l.k === '重大'); console.log(bad ? 'NG ' + JSON.stringify(w.over) : 'OK'); process.exit(bad ? 1 : 0);
