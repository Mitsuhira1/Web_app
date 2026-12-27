/* 設定で切った障害が起きないこと、切らない物は起きること。node tools/test_conf.js [0〜4 のどれか] */
const World = require('../js/world.js'), L = require('../js/layout.js'), G = { tc: 'equip', pt: 'equip', lamp: 'equip', ctc: 'equip', train: 'train', sick: 'sick', intrude: 'intrude', body: 'body' };
[{}, { equip: 1 }, { body: 1, wind: 1 }, { train: 1, sick: 1, intrude: 1 }, { equip: 1, train: 1, sick: 1, intrude: 1, body: 1, wind: 1 }].filter((o, i) => !process.argv[2] || i === +process.argv[2]).forEach(off => {
  const n = {}; let wind = 0; [1, 2, 3].forEach(seed => { const w = new World(L, { start: 36000, seed, fault: 2, off }); w.fail = k => { n[G[k]] = (n[G[k]] || 0) + 1; }; for (let i = 0; i < 90; i++) { w.run(60); wind = Math.max(wind, w.windGoal); } });
  const bad = Object.keys(n).filter(k => off[k]), tot = Object.values(n).reduce((a, b) => a + b, 0); console.log(JSON.stringify(off), JSON.stringify(n), '風', wind.toFixed(1));
  if (bad.length || (off.wind && wind > 11) || (Object.keys(off).length < 5 && tot < 5)) { console.log('NG', bad); process.exitCode = 1; }
});
