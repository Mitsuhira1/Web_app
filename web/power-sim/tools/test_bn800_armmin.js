// 4号機: 出力の自動 (АРМ) の下限 17 %。負荷設定をその下へ下げても炉は 17 % に留まり、余った蒸気は БРУ-К へ。КС を入れて 16 % を切ると手動に切り替わる
globalThis.window = globalThis; globalThis.PPSFaults = require('../js/plants/faults.js');
const P = require('../js/plants/engine-bn800.js');
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'NG   ') + m); if (!c) ng++; };
const s = P.createSimulator('rated'), run = n => { for (let i = 0; i < n; i++) s.step(1); }, keep = () => { while (s.rs > 0.6) { s.ksTarget = s.ks + 0.005; run(15); } };
for (let l = 830; l >= 180; l -= 50) { s.loadSet = l; run(600); keep(); }
ok(s.rsAuto && s.n > 0.172 && s.n < 0.23, '負荷設定 180 MW までは出力が追う (' + (s.n * 100).toFixed(1) + ' %)');
s.loadSet = 60; run(1500); keep(); run(300); const g = s.getState();
ok(s.rsAuto && Math.abs(s.n - 0.17) < 0.005 && !s.azActive, '負荷設定 60 MW でも炉は 17 % に留まる (' + (s.n * 100).toFixed(1) + ' %)');
ok(g.bypass > 0.02 && s.steamP < 15, '余った蒸気は БРУ-К へ (開度 ' + (g.bypass * 100).toFixed(0) + ' %、' + s.steamP.toFixed(1) + ' MPa)');
for (let i = 0; i < 400 && s.rsAuto; i++) { s.ksTarget = Math.min(1, s.ks + 0.01); run(5); }
ok(!s.rsAuto && s.n < 0.161 && s.n > 0.1, 'КС の挿入で 16 % を切ると手動になる (' + (s.n * 100).toFixed(1) + ' %)');
const r = s.rs; s.ksTarget = s.ks; run(60); ok(s.rs === r, '切れた後、РС はその位置に止まる'); s.setRsAuto(true); ok(!s.rsAuto, '17 % 未満では自動に入らない');
console.log(ng ? ng + ' 件 NG' : '全部 ok'); process.exit(ng ? 1 : 0);
