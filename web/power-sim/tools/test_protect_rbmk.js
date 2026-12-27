// 1号機: 原作にあった自動動作・段階警報(2026-12-15)。循環水 1 台喪失・分離器 水位 高高高/低低低・ECCS 自動起動と注入スクラム・
// 脱気器 水位 高高高・逆電力・放射線の段階
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk(ic) { const sim = E.createSimulator('rbmk1000', ic || 'rated'); const bop = B.create(sim, ic || 'rated', { malfunctions: false }); return { sim, bop, pumps: [1, 1, 1, 0, 1, 1, 1, 0] }; }
function run(o, sec, each) { for (let i = 0; i < sec; i++) { if (each) each(o); o.bop.step(1, o.pumps); o.sim.step(1, 1); } }
const ids = o => B.alarmsOf(o.bop.getState()).map(a => a.id);
const msgs = o => o.bop.msgs.map(m => m.msg).join(' / ');
{ const o = mk(); run(o, 5); o.bop.act('cw-stop-1'); run(o, 2);
  ok(o.sim.turbineTripped && o.sim.azActive, '定格で循環水ポンプ 1 台が止まると TG トリップと AZ'); }
{ const o = mk(); run(o, 5); o.bop.act('cw-stop-1'); o.bop.act('cw-start-1'); run(o, 1);
  o.sim.setTurbineValve(0.3); }
{ const o = mk(); run(o, 3); run(o, 4, o => { o.sim.drumLevel = 0.6; });
  ok(o.sim.turbineTripped && o.sim.azActive, '分離器 水位 高高高 で TG トリップと AZ (' + msgs(o).slice(0, 80) + ')'); }
{ const o = mk(); run(o, 3); o.sim.drumLevel = 0.3; run(o, 1, o => { o.sim.drumLevel = 0.3; });
  ok(ids(o).some(i => /^LVL_HI/.test(i)) && !o.sim.turbineTripped, '水位 高 は警報だけ'); }
{ const o = mk(); run(o, 3); o.bop.act('byp-ascram-on'); run(o, 4, o => { o.sim.drumLevel = -0.8; });
  ok(!o.sim.azActive, '自動 AZ を除外すると 低低低 でも AZ しない');
  ok(o.bop.eccs.p.every(q => q.run) && o.bop.eccs.d.run, '自動の ECCS は 水位 低低 でポンプとディーゼルが起動する'); }
{ const o = mk(); run(o, 3); run(o, 4, o => { o.sim.drumLevel = -0.8; });
  ok(o.sim.azActive, '分離器 水位 低低低 で AZ'); }
{ const o = mk(); run(o, 3); o.bop.act('eccs-v-open'); o.bop.act('eccs-start-1'); run(o, 15);
  ok(o.sim.azActive, 'ECCS 注入で AZ (' + o.bop.eccs.flow.toFixed(3) + ')');
  ok(ids(o).includes('ECCS_MAN'), 'ECCS が自動でないと警報'); }
{ const o = mk(); run(o, 3); run(o, 10, o => { o.bop.da.level = 2.95; });   // 弁は約 8 秒かけて閉じる
  ok(o.bop.da.stValve === 0 && o.bop.da.lvValve === 0 && ids(o).includes('DA_HI3'), '脱気器 水位 高高高 で加熱蒸気弁・水位調節弁が閉じる');
  o.bop.da.level = 2.6; run(o, 1); ok(ids(o).includes('DA_HI1') && !ids(o).includes('DA_HI3'), '2.85 m 未満で解け、2.5 m 超は 高 の警報'); }
{ const o = mk(); run(o, 3); o.bop.act('byp-ascram-on'); o.bop.tb.auto = false;
  let opened = -1; for (let k = 0; k < 120 && opened < 0; k++) { o.sim.setTurbineValve(0); run(o, 1); if (!o.bop.tb.brk) opened = k; }
  ok(opened > 15 && !o.sim.turbineTripped, '逆電力が続くと発電機の遮断器が開く (' + opened + ' 秒)'); }
{ const o = mk(); run(o, 1); o.bop.hepa.rad = 4; ok(ids(o).includes('RAD_HH'), '放射線 3 段階 (高高)'); o.bop.hepa.rad = 6; ok(ids(o).includes('RAD_HHH'), '放射線 高高高'); }
{ const o = mk(); run(o, 1800); ok(!o.sim.azActive && !o.sim.turbineTripped && o.bop.tb.brk, '定格で何もしなければ保護は働かない'); }
for (const ic of ['hot_standby', 'low_power_test']) { const o = mk(ic); o.pumps = [1, 1, 1, 1, 1, 1, 1, 1]; let m = ''; run(o, 3600, o => { m += msgs(o); o.bop.msgs.length = 0; });
  ok(!/ECCS 自動|水位 高高高|水位 低低低|逆電力|循環水 ポンプ 停止|ECCS 注入/.test(m), ic + ' で何もしなければ新しい保護は働かない'); }
// 切替の関門: 起動弁へは熱出力 20% 超では戻せない。3 要素・給水主弁・ドレン閉は 80 MW から。タービン主弁も並列・80 MW から(圧力の条件なし)
{ const o = mk(); run(o, 2);
  ok(typeof o.bop.act('tvsel-startup') === 'string' && o.bop.tb.main, '定格ではタービン起動弁へ戻せない');
  ok(typeof o.bop.act('fv-startup') === 'string' && o.bop.lvl.main, '定格では給水起動弁へ戻せない'); }
{ const o = mk('hot_standby'); run(o, 2);
  if (!o.bop.lvl.oneElem) o.bop.lvl.oneElem = true;
  ok(typeof o.bop.act('lvl-3e') === 'string' && o.bop.lvl.oneElem, '並列前は 3 要素へ切り替えられない (' + o.bop.act('lvl-3e') + ')');
  o.bop.lvl.main = false; ok(typeof o.bop.act('fv-main') === 'string' && !o.bop.lvl.main, '並列前は給水主弁へ切り替えられない');
  o.bop.tb.main = false; o.sim.drumPressureMPa = 5; ok(typeof o.bop.act('tvsel-main') === 'string' && !o.bop.tb.main, '並列前はタービン主弁へ切り替えられない'); }
// 中心群を選んで自動にすると、中心群は動かず外側(A・B)だけで出力を保つ
{ const o = mk(); o.sim.setRodGroup('C'); const c0 = o.sim.rodGroups.C; const a0 = o.sim.rodGroups.A; o.bop.rx.pset = 90;
  for (let i = 0; i < 900; i++) { o.bop.rodAuto(1); o.bop.step(1, o.pumps); o.sim.step(1, 1); }
  ok(Math.abs(o.sim.rodGroups.C - c0) < 1e-6 && o.sim.rodGroups.A > a0 + 0.001 && Math.abs(o.sim.n - 0.9) < 0.05,
    '中心群選択の自動は外側だけで出力を合わせる (中心 ' + c0.toFixed(3) + '→' + o.sim.rodGroups.C.toFixed(3) + '、A ' + a0.toFixed(3) + '→' + o.sim.rodGroups.A.toFixed(3) + '、出力 ' + (o.sim.n * 100).toFixed(1) + '%)'); }
// 原作の部品: 励磁(AVR)・同期検定器・HEPA バイパス・DG 速度設定
{ const o = mk(); run(o, 60);
  ok(o.bop.tb.exc > 4000 && o.bop.tb.exc < 5500 && Math.abs(o.bop.tb.kv - 20) < 1, '定格では AVR 自動で励磁 約 4,800 A・電圧 20 kV (' + o.bop.tb.exc.toFixed(0) + ' A, ' + o.bop.tb.kv.toFixed(1) + ' kV)');
  o.bop.act('avr-man'); for (let i = 0; i < 25; i++) o.bop.act('exc-minus'); run(o, 8);
  ok(!o.bop.tb.brk && o.sim.turbineTripped, '手動で励磁を下げすぎると界磁喪失で遮断器が開く'); }
{ const o = mk(); run(o, 2); o.bop.tb.brk = false;
  ok(o.bop.act('brk-close') === '同期検定器が切', '同期検定器が切では遮断器を投入できない'); }
{ const o = mk(); run(o, 2); o.bop.hepa.dp = 2.35; run(o, 1);
  ok(o.bop.hepa.byp && B.alarmsOf(o.bop.getState()).some(a => a.id === 'HEPA_BYP'), 'HEPA 差圧 2.3 kPa 超でバイパス弁が自動で開く'); }
{ const o = mk(); o.bop.act('eccs-d-plus'); o.bop.act('eccs-start-d'); run(o, 30);
  ok(o.bop.eccs.d.set === 1550 && Math.abs(o.bop.eccs.d.rpm - 1550) < 10, 'ディーゼルの速度設定を上げると回転数が設定に従う (' + o.bop.eccs.d.rpm.toFixed(0) + ')'); }
// 配管操作の部品(2026-12-15): 設定器・オーバーフロー弁・ベント弁・給水隔離弁
{ const o = mk(); run(o, 2); o.bop.hw.level = 160; run(o, 15);
  ok(o.bop.hw.ovf > 0.9, 'ホットウェル 設定 +130 mm 超でオーバーフロー弁が開く (' + o.bop.hw.ovf.toFixed(2) + ')');
  run(o, 300); ok(o.bop.hw.level < 130 && o.bop.hw.ovf < 0.1, '水位が戻るとオーバーフロー弁が閉じる (' + o.bop.hw.level.toFixed(0) + ' mm)'); }
{ const o = mk(); run(o, 2); o.bop.da.level = 2.7; run(o, 15);
  ok(o.bop.da.ovf > 0.9, '脱気器 設定 +0.5 m 超でオーバーフロー弁が開く'); }
{ const o = mk(); run(o, 2); for (let i = 0; i < 6; i++) o.bop.act('daset-minus'); run(o, 900);
  ok(Math.abs(o.bop.da.level - 1.8) < 0.15, '脱気器 水位設定 1.8 m に水位が従う (' + o.bop.da.level.toFixed(2) + ')'); }
{ const o = mk(); run(o, 2); for (let i = 0; i < 9; i++) o.bop.act('dapset-minus'); run(o, 600);
  ok(Math.abs(o.bop.da.press - 0.60) < 0.04, '脱気器 圧力設定 0.60 MPa に圧力が従う (' + o.bop.da.press.toFixed(2) + ')'); }
{ const o = mk(); run(o, 2); for (let i = 0; i < 10; i++) o.bop.act('hwset-plus'); run(o, 900);
  ok(Math.abs(o.bop.hw.level - 100) < 40, '復水器 水位設定 +100 mm に水位が従う (' + o.bop.hw.level.toFixed(0) + ')'); }
{ const o = mk(); run(o, 2); o.bop.act('cv-davent-open'); run(o, 30); o.bop.act('cv-stop');
  ok(o.bop.da.vent > 0.9, 'ベント弁は押している間だけ開く'); }
{ const o = mk(); run(o, 2); for (let i = 0; i < 4; i++) o.bop.act('drset-minus'); ok(o.bop.drain.set === 30, '炉ドレン設定は 5 mm 刻み (30)');
  o.bop.act('fwiso-close'); run(o, 15); ok(o.bop.fwiso.p > 0.4 && o.bop.fwiso.p < 0.6, '給水隔離弁は 30 秒で動く');
  run(o, 30); ok(o.bop.fwiso.p === 0 && o.bop.feedCap === 0, '給水隔離弁 全閉で給水が止まる'); }
{ const sim = E.createSimulator('rbmk1000', 'rated'); const b0 = B.create(sim, 'rated', { malfunctions: false }); const sv = b0.serialize();
  delete sv.fwiso; delete sv.hw.set; delete sv.hw.ovf; delete sv.da.set; delete sv.da.pset; delete sv.da.vent; delete sv.drain.set;
  const b = B.restore(sim, sv); for (let i = 0; i < 60; i++) { b.step(1, [1, 1, 1, 0, 1, 1, 1, 0]); sim.step(1, 1); }
  ok(b.fwiso.p === 1 && Math.abs(b.da.level - 2.1) < 0.2 && !sim.azActive, '設定器の無い古い保存データも読める'); }
