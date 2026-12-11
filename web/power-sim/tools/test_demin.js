// 1号機 純水製造: 純水タンク・樹脂の寿命と再生・補給ポンプとのつながり
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
const pumps = [1, 1, 1, 0, 1, 1, 1, 0];
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk() { const sim = E.createSimulator('rbmk1000', 'rated'); const bop = B.create(sim, 'rated', { malfunctions: false }); return { sim, bop }; }
function run(o, sec) { for (let i = 0; i < sec; i++) { o.bop.step(1, pumps); o.sim.step(1, 1); } }
{
  const o = mk(); o.bop.dw.tank = 0.5;
  ok(o.bop.act('dw-start') === true, '純水製造を起動');
  run(o, 3600);
  ok(o.bop.dw.tank > 0.53 && o.bop.dw.tank < 0.55, '1 時間で約 80 t 増える (' + (o.bop.dw.tank * 100).toFixed(1) + '%)');
  o.bop.act('dw-stop'); o.bop.act('mu-start-1');
  const t0 = o.bop.dw.tank, c0 = o.bop.cst[0] + o.bop.cst[1];
  run(o, 1800);
  ok(o.bop.dw.tank < t0 && o.bop.cst[0] + o.bop.cst[1] > c0, '補給ポンプは純水タンクから復水貯蔵タンクへ送る');
  o.bop.dw.tank = 0; const w1 = o.bop.money.water;
  run(o, 600);
  ok(o.bop.money.water === w1 && o.bop.dw.tank === 0, '純水タンクが空なら補給できない');
  ok(B.alarmsOf(o.bop.getState()).some(a => a.id === 'DW_LO'), '純水タンク 低 の警報が出る');
}
{
  const o = mk(); o.bop.dw.tank = 0; o.bop.dw.cap = 0.003;
  o.bop.act('dw-start'); run(o, 1800);
  ok(o.bop.dw.cond > 0.5, '樹脂が残り少ないと導電率が上がる (' + o.bop.dw.cond.toFixed(2) + ')');
  ok(B.alarmsOf(o.bop.getState()).some(a => a.id === 'DW_COND'), '導電率 高 の警報が出る');
  run(o, 3 * 3600);
  ok(!o.bop.dw.run && o.bop.dw.cap === 0, '樹脂が尽きると自動で止まる');
  ok(o.bop.act('dw-start') === '樹脂が尽きている', '尽きたままでは起動できない');
  const bal = o.bop.money.bal;
  ok(o.bop.act('dw-regen') === true && o.bop.money.bal < bal, '再生に出すと費用がかかる');
  ok(o.bop.act('dw-start') === '再生中', '再生中は起動できない');
  run(o, 3700);
  ok(o.bop.dw.cap === 1 && o.bop.act('dw-start') === true, '再生が終わると起動できる');
}
{
  const o = mk();
  const save = JSON.parse(JSON.stringify(o.bop.serialize())); delete save.dw;
  const b2 = B.restore(o.sim, save);
  ok(b2.dw && b2.dw.tank === 0.7, '純水製造の無い古い保存データも読める');
}
