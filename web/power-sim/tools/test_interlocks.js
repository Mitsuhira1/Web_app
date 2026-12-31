// 1号機 インターロック(局所出力タブ 65-01): 使用の時は保護が止め、除外すると止めなくなって、結果が物理どおりに出る(壊れる)
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk(ic) { const sim = E.createSimulator('rbmk1000', ic || 'rated'); const bop = B.create(sim, ic || 'rated', { malfunctions: false }); return { sim, bop, pumps: [1, 1, 1, 0, 1, 1, 1, 0] }; }
function run(o, sec, each) { for (let i = 0; i < sec; i++) { if (each) each(o); o.bop.step(1, o.pumps); o.sim.step(1, 1); } }
const str = r => typeof r === 'string';

// 切替そのもの
{
  const o = mk();
  ok(B.REPAIR_LIST.indexOf('brg') >= 0 && B.REPAIR_LIST.indexOf('tgear') >= 0, '軸受・ターニング装置は修理に出せる');
  ok(o.bop.act('byp-dump-on') === true && o.bop.byp.dump === true, '除外にできる');
  ok(o.bop.act('byp-dump-on') === false, '既に除外の時は何も起きない');
  ok(o.bop.act('byp-dump-off') === true && o.bop.byp.dump === false, '使用に戻せる');
  ok(o.bop.act('byp-ascram-on') === true && o.bop.rx.ascram === false && o.sim.ext.autoScram === false, '自動 AZ の除外 = 保護系の自動 AZ が切れる');
  o.bop.act('byp-ascram-off');
  ok(o.bop.rx.ascram === true, '自動 AZ を使用に戻す');
  ok(o.bop.act('byp-xxx-on') === false, '知らない名前は無効');
  const save = JSON.parse(JSON.stringify(o.bop.serialize())); delete save.byp;   // インターロックより前の保存データ
  const b2 = B.restore(o.sim, save);
  ok(b2.byp && b2.byp.dump === false && b2.act('byp-dump-on') === true, 'インターロックの無い古い保存データも読める');
  ok(o.bop.getState().byp && o.bop.getState().byp.dump === false, '画面用の値に byp がある');
}
// 主蒸気ダンプ: 真空が低い・循環水が止まっている時は開かない。除外すると開き、循環水が無いまま流すと破裂板が割れる
{
  const o = mk();
  o.pumps = [1, 1, 1, 0, 1, 1, 1, 0];
  o.bop.act('byp-ascram-on');   // 循環水が止まると負荷 60% 超ではタービン トリップ(→ 自動 AZ)。炉を止めずに続けるため自動 AZ を除外
  o.bop.act('cw-stop-1'); o.bop.act('cw-stop-2');
  run(o, 2);
  ok(o.bop.dumpAvail === false && str(o.bop.act('cv-dump-open')), '循環水が止まっているとダンプは開かない (' + o.bop.act('cv-dump-open') + ')');
  o.bop.act('byp-dump-on'); run(o, 1);
  ok(o.bop.dumpAvail === true && o.bop.act('cv-dump-open') === true, '除外するとダンプを開ける');
  o.bop.act('cv-stop'); o.bop.act('dump-auto');
  o.bop.act('byp-ascram-on');   // TG 停止の自動 AZ も除外 (炉を止めずに蒸気をダンプへ流し続ける)
  o.sim.tripTurbine();
  run(o, 1800);
  ok(o.bop.broken.disk === true, '循環水の無い復水器へ流し続けると破裂板が割れる');
  const n = mk(); n.bop.act('cw-stop-1'); n.bop.act('cw-stop-2'); n.bop.act('dump-auto'); n.sim.tripTurbine(); run(n, 1800);
  ok(!n.bop.broken.disk, '使用なら、ダンプは開かず破裂板は割れない');
}
// 主循環ポンプ: 分離器の水位が低い時は起動しない。除外すると起動し、水位が低いままだとキャビテーションで壊れる
{
  const o = mk();
  o.bop.mcp[3].out = false; o.bop.mcp[3].outP = 0; o.bop.mcp[3].inl = true;
  const low = x => { x.sim.drumLevel = -0.6; x.sim.swell = 0; };
  o.pumps[3] = 1; run(o, 1, low);
  ok(o.pumps[3] === 0 && !o.bop.broken.mcp4, '水位が低いと P-4 は起動しない');
  o.bop.act('byp-mcp-on');
  o.pumps[3] = 1; run(o, 5, low);
  ok(o.bop.broken.mcp4 === true, '除外して起動すると P-4 がキャビテーションで壊れる');
}
// 給水ポンプ: 脱気器の水位が低い・入口弁が閉の時は起動しない。運転中は脱気器 水位 低 でトリップ。除外すると回り続け、空になると壊れる
{
  const o = mk();
  const f = o.bop.fw[4]; f.run = false; f.inl = true; f.out = false; f.outP = 0;
  o.bop.da.level = 0.4;
  ok(str(o.bop.act('fw-start-5')), '脱気器の水位が低いと ПЭН-5 は起動しない');
  o.bop.act('byp-fp-on');
  ok(o.bop.act('fw-start-5') === true, '除外すると起動できる');
  run(o, 60, x => { x.bop.da.level = 0.1; });
  ok(o.bop.fw.some(x => x.run) || Object.keys(o.bop.broken).some(k => /^fw/.test(k)), '除外中は脱気器 水位 低 でトリップしない');
  ok(o.bop.broken.fw5 === true, '脱気器が空のまま回すとキャビテーションで壊れる');
}
// 復水ポンプ: ホットウェルの水位が低い時は起動しない。除外すると回り、空になると壊れる
{
  const o = mk();
  const k = o.bop.cp.findIndex(c => !c.run);
  o.bop.hw.level = -260;
  ok(k >= 0 && str(o.bop.act('cp-start-' + (k + 1))), 'ホットウェルの水位が低いと復水ポンプは起動しない');
  o.bop.act('byp-cp-on');
  ok(o.bop.act('cp-start-' + (k + 1)) === true, '除外すると起動できる');
  run(o, 40, x => { x.bop.hw.level = -390; });
  ok(o.bop.broken['cp' + (k + 1)] === true, 'ホットウェルが空のまま回すとキャビテーションで壊れる');
}
// 真空 低 トリップ: 使用ならトリップ。除外すると回り続け、真空が無いまま流すと破裂板が割れる
{
  const n = mk(); run(n, 3, x => { x.bop.cond.vac = 50; });
  ok(n.sim.turbineTripped === true, '使用なら真空 低 でタービンはトリップ');
  const o = mk(); o.bop.act('byp-vactrip-on');
  run(o, 3, x => { x.bop.cond.vac = 50; });
  ok(o.sim.turbineTripped === false, '除外すると真空 低 でもトリップしない');
  run(o, 60, x => { x.bop.cond.vac = 20; });
  ok(o.bop.broken.disk === true, '真空が無いまま蒸気を流すと破裂板が割れる');
}
// TG 復帰: 潤滑油・真空は除外できる。制御油は除外できない(弁が開かない)
{
  const o = mk(); o.bop.act('byp-ascram-on'); o.sim.tripTurbine(); o.bop.cond.vac = 50;   // AZ 中は復帰できないので、自動 AZ を除外して TG だけ止める
  ok(str(o.bop.tgResetBlock()), '真空が低いと TG は復帰しない');
  o.bop.act('byp-tgreset-on');
  ok(o.bop.tgResetBlock() === '', '除外すると復帰できる');
  o.bop.tb.hyd = false;
  ok(str(o.bop.tgResetBlock()), '制御油が止まっていれば除外していても復帰しない');
}
// 保持回転数: 車室が冷たいと上げられない。除外すると上げられる
{
  const o = mk('hot_standby'); o.bop.tb.metalT = 40;
  ok(str(o.bop.act('hold-1500')), '車室が冷たいと保持点を上げられない');
  o.bop.act('byp-hold-on');
  ok(o.bop.act('hold-1500') === true && o.bop.tb.hold === 1500, '除外すると上げられる');
}
// ターニング: 回転中は入らない。除外して入れると歯車が壊れる
{
  const o = mk();
  ok(str(o.bop.act('tgear-on')), '回転中はターニングを入れられない');
  o.bop.act('byp-tgear-on');
  o.bop.act('tgear-on');
  ok(o.bop.broken.tgear === true && o.bop.tb.tgear === false, '除外して入れるとターニング装置が壊れる');
  ok(str(o.bop.act('tgear-on')), '壊れたターニング装置は入らない');
}
// 同期: 回転数が低いと投入しない。除外して投入すると非同期投入で発電機が壊れる
{
  const o = mk(); o.bop.act('brk-open'); o.bop.tb.rpm = 2000;
  ok(str(o.bop.act('brk-close')), '回転数が低いと遮断器は入らない');
  o.bop.act('byp-sync-on'); o.bop.act('brk-close');
  ok(o.bop.broken.gen === true, '除外して投入すると発電機が壊れる (非同期 投入)');
}
// 潤滑油: 回転中は止められない。除外して止めるとトリップせず、軸受が焼けて壊れる
{
  const o = mk();
  ok(str(o.bop.act('lube-stop')), '回転中は潤滑油を止められない');
  o.bop.act('byp-lube-on');
  ok(o.bop.act('lube-stop') === true, '除外すると止められる');
  run(o, 20);
  ok(o.sim.turbineTripped === false, '除外中は潤滑油 圧力 低 でトリップしない');
  run(o, 900);
  ok(o.bop.broken.brg === true && o.sim.turbineTripped === true, '油が無いまま回すと軸受が焼けてタービンが止まる');
  ok(str(o.bop.tgResetBlock()), '軸受が壊れている間は TG を復帰できない');
}
// 制御棒 引抜阻止: 除外すると阻止が働かない
{
  const o = mk('cold_shutdown'); o.pumps = [0, 0, 0, 0, 0, 0, 0, 0];
  ok(Object.keys(o.bop.byp).every(k => k === 'rodblk' ? !o.bop.byp[k] : o.bop.byp[k]) && o.bop.rx.ascram === false, '冷態停止は制御棒の引抜阻止だけ使用、ほかのインターロックは除外(自動 AZ も切)');
  const h = mk('hot_standby');
  ok(Object.keys(h.bop.byp).every(k => !h.bop.byp[k]) && h.bop.rx.ascram === true, '高温待機・定格はすべて使用');
  o.bop.act('byp-rodblk-off');
  run(o, 5);
  ok(o.sim.rodBlock === true, '主循環流量が無いと引抜阻止');
  o.bop.act('byp-rodblk-on'); run(o, 2);
  ok(o.sim.rodBlock === false, '除外すると引抜阻止が働かない');
}
