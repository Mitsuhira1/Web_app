// 修理・燃料交換・保存と読込を、盤のボタンの名前(act)で確かめる
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
let sim = E.createSimulator('rbmk1000', 'rated');
const pumps = [1, 1, 1, 0, 1, 1, 1, 0];   // 各ループ 3 台運転・1 台予備
let bop = B.create(sim, 'rated', { role: 'chief' });
function run(sec) { for (let i = 0; i < sec; i++) { bop.step(1, pumps); sim.step(1, 1); } }
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
// 給水ポンプは脱気器の水位が低いと起動できない
{
  const s0 = E.createSimulator('rbmk1000', 'cold_shutdown'), b0 = B.create(s0, 'cold_shutdown', {});
  const i0 = b0.fw.findIndex(f => !f.run), n0 = i0 + 1;
  b0.fw[i0].inl = true; b0.fw[i0].out = false; b0.da.level = 0.3;
  ok(b0.act('fw-start-' + n0) === '脱気器の水位が低い', '脱気器の水位が低いと給水ポンプは起動できない');
  b0.da.level = 2.1;
  ok(b0.act('fw-start-' + n0) === true, '脱気器の水位があれば給水ポンプは起動できる');
}
// タービンは復水器の真空が無いと復帰できない
{
  const s1 = E.createSimulator('rbmk1000', 'cold_shutdown'), b1 = B.create(s1, 'cold_shutdown', {});
  b1.tb.lube = true; b1.tb.hyd = true; b1.cond.vac = 40;
  ok(b1.tgResetBlock() === '復水器の真空が低い', '真空が低いとタービンは復帰できない');
  b1.cond.vac = 90;
  ok(b1.tgResetBlock() === '', '真空があればタービンは復帰できる');
}
// グランド蒸気はターニング中でないと入れられない
{
  const s2 = E.createSimulator('rbmk1000', 'cold_shutdown'), b2 = B.create(s2, 'cold_shutdown', {});
  b2.tb.gland = false; b2.tb.tgear = false; b2.tb.rpm = 0;
  ok(b2.act('gland-start') === 'ターニングが止まっている', 'ターニングが止まっているとグランド蒸気を入れられない');
  b2.tb.tgear = true;
  ok(b2.act('gland-start') === true, 'ターニング中ならグランド蒸気を入れられる');
}
// 修理: 業者
bop.breakEq('cp2', '軸受 過熱');
let r = bop.reports[0];
ok(bop.act('cp-start-2') !== true, '壊れた復水ポンプは起動できない');
ok(bop.act('fix-con-' + r.id) === true && r.st === 'fixing', '業者に頼む');
run(901);
ok(r.st === 'done' && !bop.broken.cp2, '業者の修理が終わる');
// HEPA の交換(故障していなくても)
ok(bop.act('repair-hepa') === true, 'HEPA を交換に出す');
ok(bop.act('repair-vp') === '故障していない', '壊れていない物は修理に出せない');
// 燃料交換
const ch = bop.cells.findIndex(c => c.b > 15);
ok(bop.act('rzm-connect-' + ch) === true, '接続');
run(21); ok(bop.rzm.st === 'connected', '接続 完了');
ok(bop.act('rzm-load') === '先に抜き取る', '入っている所には装荷できない');
bop.act('rzm-extract'); run(46); ok(bop.cells[ch].b < 0, '抜取 完了');
bop.act('rzm-load'); run(46); ok(bop.cells[ch].b >= 0 && bop.cells[ch].b < 0.05 && bop.newStock === 23, '装荷 完了');
bop.act('rzm-detach'); run(21); ok(bop.rzm.st === 'idle', '離脱');
// 保存と読込
const save = JSON.parse(JSON.stringify({ sim: sim.serialize(), bop: bop.serialize() }));
run(60);
const t1 = sim.t, p1 = sim.drumPressureMPa;
const sim2 = E.restoreSimulator(save.sim), bop2 = B.restore(sim2, save.bop);
ok(Math.abs(sim2.t - (t1 - 60)) < 1e-6, '読込で時刻が戻る');
ok(bop2.cells[ch].b >= 0 && bop2.cells[ch].b < 0.05 && bop2.role === 'chief', '読込で燃料と立場が戻る');
sim = sim2; bop = bop2; run(60);
ok(Math.abs(sim.t - t1) < 1e-6 && Math.abs(sim.drumPressureMPa - p1) < 0.05, '読込の後も同じように動く (' + sim.drumPressureMPa.toFixed(3) + ' / ' + p1.toFixed(3) + ')');
