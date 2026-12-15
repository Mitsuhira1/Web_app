// 修理・燃料交換・保存と読込を、盤のボタンの名前(act)で確かめる
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
let sim = E.createSimulator('rbmk1000', 'rated');
const pumps = [1, 1, 1, 0, 1, 1, 1, 0];   // 各ループ 3 台運転・1 台予備
// 偶然の故障(_randomFault)は止める。止めないと 900 秒の間に空気抽出器などが壊れて「壊れていない物は修理に出せない」がたまに失敗し、読込の後の比べっこもずれる(2026-12-11)
let bop = B.create(sim, 'rated', { role: 'chief', malfunctions: false });
function run(sec) { for (let i = 0; i < sec; i++) { bop.step(1, pumps); sim.step(1, 1); } }
// 冷態停止はインターロックがすべて除外の所から始まる(2026-12-12)。この試験は保護が効く時の動きを見るので、作った後に 65-01 をすべて使用へ戻す
const _create = B.create;
B.create = function (s, ic, o) { const b = _create(s, ic, o); ['ascram', 'rodblk', 'mcp', 'fp', 'cp', 'vactrip', 'tgreset', 'hold', 'dump', 'tgear', 'sync', 'lube'].forEach(k => b.act('byp-' + k + '-off')); b.msgs.length = 0; return b; };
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
  ok(b1.tgResetBlock() === 'グランド蒸気が入っていない', 'グランド蒸気が無いとタービンは復帰できない (原作)');
  b1.tb.gland = true;
  ok(b1.tgResetBlock() === '', '真空とグランド蒸気があればタービンは復帰できる');
}
// グランド蒸気はターニング中でないと入れられない
{
  const s2 = E.createSimulator('rbmk1000', 'cold_shutdown'), b2 = B.create(s2, 'cold_shutdown', {});
  b2.tb.gland = false; b2.tb.tgear = false; b2.tb.rpm = 0; b2.tb.auxSt = true;
  ok(b2.act('gland-start') === 'ターニングが止まっている', 'ターニングが止まっているとグランド蒸気を入れられない');
  b2.tb.tgear = true;
  ok(b2.act('gland-start') === true, 'ターニング中ならグランド蒸気を入れられる');
}
// 空気抽出器は復水が流れていないと起動できない(抽出器の冷却器)
{
  const s3 = E.createSimulator('rbmk1000', 'cold_shutdown'), b3 = B.create(s3, 'cold_shutdown', {});
  b3.cp.forEach(c => { c.run = false; }); b3.cond.vp = false; b3.tb.auxSt = true;
  ok(b3.act('vp-start') === '復水ポンプが止まっている', '復水ポンプが止まっていると空気抽出器は起動できない');
  b3.cp[0].run = true;
  ok(b3.act('vp-start') === true && b3.cond.vp, '復水ポンプが動いていれば空気抽出器は起動できる');
}
// 空気抽出器とグランド蒸気は所内蒸気で動く。受入弁が閉だと入れられず、運転中に閉めると真空が落ちる(2026-12-11)
{
  const s6 = E.createSimulator('rbmk1000', 'cold_shutdown'), b6 = B.create(s6, 'cold_shutdown', {});
  ok(b6.tb.auxSt === false, '冷態停止は所内蒸気の受入弁が閉から');
  b6.cp[0].run = true; b6.tb.tgear = true; b6.cond.vp = false; b6.tb.gland = false;
  ok(b6.act('vp-start') === '所内蒸気が来ていない', '所内蒸気が無いと空気抽出器は起動できない');
  ok(b6.act('gland-start') === '所内蒸気が来ていない', '所内蒸気が無いとグランド蒸気は入れられない');
  ok(b6.act('auxst-open') === true && b6.tb.auxSt, '所内蒸気の受入弁を開けられる');
  ok(b6.act('vp-start') === true && b6.act('gland-start') === true, '所内蒸気があれば空気抽出器とグランド蒸気を入れられる');
  const s7 = E.createSimulator('rbmk1000', 'rated'), b7 = B.create(s7, 'rated', { malfunctions: false });
  const v0 = b7.cond.vac; b7.act('auxst-close');
  for (let i = 0; i < 300; i++) { b7.step(1, pumps); s7.step(1, 1); }
  ok(v0 > 90 && b7.cond.vac < v0 - 10, '運転中に所内蒸気を閉めると真空が落ちる(' + v0.toFixed(0) + '→' + b7.cond.vac.toFixed(0) + ')');
  const bs = B.restore(E.createSimulator('rbmk1000', 'rated'), Object.assign(b7.serialize(), {}));
  ok(bs.tb.auxSt === false, '所内蒸気の受入弁は保存・読込で残る');
}
// 主循環ポンプは入口弁が閉まっていると起動しない
{
  const s4 = E.createSimulator('rbmk1000', 'cold_shutdown'), b4 = B.create(s4, 'cold_shutdown', {});
  const p4 = [0, 0, 0, 0, 0, 0, 0, 0];
  b4.mcp[0].inl = false; b4.mcp[0].out = false; p4[0] = 1;
  b4.step(1, p4);
  ok(p4[0] === 0 && !b4.broken.mcp1, '入口弁が閉まった主循環ポンプは起動しない(壊れもしない)');
  b4.act('mcp-in-open-1'); for (let i = 0; i < 120 && !b4.mcp[0].inl; i++) b4.step(1, p4);
  p4[0] = 1; b4.step(1, p4);
  ok(p4[0] === 1, '入口弁が開いていれば主循環ポンプは起動する');
}
// 冷えたタービンは保持点を上げられない(車室の温まり・伸び差)。下げるのはいつでもよい
{
  const s5 = E.createSimulator('rbmk1000', 'cold_shutdown'), b5 = B.create(s5, 'cold_shutdown', {});
  ok(b5.tb.hold === 750, '冷態停止の保持点は 750 rpm から');
  b5.tb.metalT = 100; b5.tb.dexp = 1;
  ok(b5.act('hold-1500') === '車室の温まりが足りない', '車室が冷えていると 1500 rpm へ上げられない');
  b5.tb.metalT = 210; b5.tb.dexp = 2.5;
  ok(b5.act('hold-3000') === '伸び差が大きい', '伸び差が大きいと上げられない');
  b5.tb.dexp = 1;
  ok(b5.act('hold-3000') === true && b5.tb.hold === 3000, '温まって伸び差が落ち着けば 3000 rpm へ上げられる');
  b5.tb.metalT = 40;
  ok(b5.act('hold-750') === true, '保持点を下げるのはいつでもできる');
}
// 修理: 作業依頼(運転員は依頼を出すだけ。直すのは保修。失敗はしない)
bop.breakEq('cp2', '軸受 過熱');
let r = bop.reports[0];
ok(bop.act('cp-start-2') !== true, '壊れた復水ポンプは起動できない');
ok(bop.act('work-req-' + r.id) === true && r.st === 'fixing', '作業依頼');
run(1801);
ok(r.st === 'done' && !bop.broken.cp2, '保修の修理が終わる');
// 報告が 12 件を超えて消えても、一覧の窓を押せば報告を作り直せる
bop.breakEq('gen', '冷却 異常');
bop.reports = bop.reports.filter(x => x.eq !== 'gen');
ok(bop.act('rep-open-gen') === true && bop.reports.some(x => x.eq === 'gen' && x.st === 'new'), '消えた報告を作り直す');
ok(bop.act('rep-open-vp') === true && !bop.reports.some(x => x.eq === 'vp'), '壊れていない物は報告を作らない');
// 古い保存・マルチの古い版のための操作も残っている
bop.breakEq('tgear', '破損');
const r2 = bop.reports[0];
ok(bop.act('fix-con-' + r2.id) === true && r2.st === 'fixing', '古い操作 fix-con も動く');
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
// 非常用ディーゼル: 押してすぐは回らない。0.5 秒で空気で回り始め、約 3.5 秒で定格の回転、10 秒で遮断器が入ってから注水する(起動の音と同じ時間。2026-12-12)
{
  const s2 = E.createSimulator('rbmk1000', 'rated'), b2 = B.create(s2, 'rated', { malfunctions: false });
  const d = b2.eccs.d, rec = {};
  ok(b2.act('eccs-start-d') === true, 'DG を起動できる');
  for (let i = 1; i <= 120; i++) { b2.step(0.1, pumps); s2.step(0.1, 1); const t = Math.round(i) / 10; rec[t.toFixed(1)] = { rpm: d.rpm, brk: d.brk, flow: b2.eccs.flow }; }
  ok(rec['0.4'].rpm === 0, '押して 0.4 秒はまだ回らない (' + rec['0.4'].rpm + ')');
  ok(rec['1.0'].rpm > 0 && rec['1.0'].rpm < 200, '1 秒は空気で回している (' + rec['1.0'].rpm.toFixed(0) + ' rpm)');
  ok(rec['4.0'].rpm > 0.95 * 1500, '4 秒で定格の回転 (' + rec['4.0'].rpm.toFixed(0) + ' rpm)');
  ok(!rec['9.5'].brk, '9.5 秒は遮断器がまだ切');
  ok(rec['10.5'].brk, '10.5 秒で遮断器が入っている');
  ok(b2.act('eccs-stop-d') === true && (b2.step(0.1, pumps), !d.brk), '止めると遮断器が切れる');
}
