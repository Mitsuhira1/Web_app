// 1号機 カバーガス(黒鉛ブロックのヘリウム・窒素): 黒鉛の温度・ヘリウムの割合・循環機・湿分(燃料チャンネルの漏れ)
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
const pumps = [1, 1, 1, 0, 1, 1, 1, 0];
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk() { const sim = E.createSimulator('rbmk1000', 'rated'); const bop = B.create(sim, 'rated', { malfunctions: false }); return { sim, bop }; }
function run(o, sec) { for (let i = 0; i < sec; i++) { o.bop.step(1, pumps); o.bop.rodAuto(1); o.sim.step(1, 1); } }
{
  const o = mk();
  run(o, 3600);
  const t = o.bop.cg.tgr;
  ok(t > 580 && t < 690, '定格で黒鉛は 600 ℃台 (' + t.toFixed(0) + ' ℃)');
  ok(!B.alarmsOf(o.bop.getState()).some(a => a.id === 'GR_TEMP'), '定格では黒鉛温度の警報は出ない');
  for (let i = 0; i < 6; i++) o.bop.act('cg-he-minus');
  run(o, 30); ok(Math.abs(o.bop.cg.he - 0.3) < 1e-6, 'ヘリウムの割合は 30% で止まる');
  o.bop.act('cg-stop');
  run(o, 7200);
  ok(o.bop.cg.tgr > t + 50, 'ヘリウムを減らし循環機を止めると黒鉛が熱くなる (' + o.bop.cg.tgr.toFixed(0) + ' ℃)');
  ok(B.alarmsOf(o.bop.getState()).some(a => a.id === 'GR_TEMP'), '黒鉛温度 高 の警報が出る');
  o.bop.act('cg-start'); for (let i = 0; i < 12; i++) o.bop.act('cg-he-plus');
  run(o, 30); ok(Math.abs(o.bop.cg.he - 0.9) < 1e-6, 'ヘリウムの割合は 90% で止まる');
  const hi = o.bop.cg.tgr; run(o, 3600);
  ok(o.bop.cg.tgr < hi - 50, '循環機を回しヘリウムを増やすと冷える (' + o.bop.cg.tgr.toFixed(0) + ' ℃)');
}
{
  const o = mk();
  o.bop.breakEq('chan', '破損');
  run(o, 900);
  ok(o.bop.cg.moist > 1.0, '燃料チャンネルが漏れるとカバーガスの湿分が上がる (' + o.bop.cg.moist.toFixed(2) + ')');
  ok(B.alarmsOf(o.bop.getState()).some(a => a.id === 'CG_MOIST'), '湿分 高 の警報が出る');
}
{
  const o = mk();
  o.bop.breakEq('cg', 'モーター 故障');
  ok(B.REPAIR_LIST.indexOf('cg') >= 0 && o.bop.act('repair-cg') === true, '循環機の故障は修理に出せる');
  const save = JSON.parse(JSON.stringify(o.bop.serialize()));
  delete save.cg;   // カバーガスより前に保存したデータ
  const b2 = B.restore(o.sim, save);
  ok(b2.cg && b2.cg.he === 0.6, 'カバーガスの無い古い保存データも読める');
}
