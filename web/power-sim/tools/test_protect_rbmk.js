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
{ const o = mk(); run(o, 3); o.bop.da.level = 2.95; run(o, 1);
  ok(o.bop.da.stValve === 0 && o.bop.da.lvValve === 0 && ids(o).includes('DA_HI3'), '脱気器 水位 高高高 で加熱蒸気弁・水位調節弁が閉じる');
  o.bop.da.level = 2.6; run(o, 1); ok(ids(o).includes('DA_HI1') && !ids(o).includes('DA_HI3'), '2.85 m 未満で解け、2.5 m 超は 高 の警報'); }
{ const o = mk(); run(o, 3); o.bop.act('byp-ascram-on'); o.bop.tb.auto = false;
  let opened = -1; for (let k = 0; k < 120 && opened < 0; k++) { o.sim.setTurbineValve(0); run(o, 1); if (!o.bop.tb.brk) opened = k; }
  ok(opened > 15 && !o.sim.turbineTripped, '逆電力が続くと発電機の遮断器が開く (' + opened + ' 秒)'); }
{ const o = mk(); run(o, 1); o.bop.hepa.rad = 4; ok(ids(o).includes('RAD_HH'), '放射線 3 段階 (高高)'); o.bop.hepa.rad = 6; ok(ids(o).includes('RAD_HHH'), '放射線 高高高'); }
{ const o = mk(); run(o, 1800); ok(!o.sim.azActive && !o.sim.turbineTripped && o.bop.tb.brk, '定格で何もしなければ保護は働かない'); }
for (const ic of ['hot_standby', 'low_power_test']) { const o = mk(ic); o.pumps = [1, 1, 1, 1, 1, 1, 1, 1]; let m = ''; run(o, 3600, o => { m += msgs(o); o.bop.msgs.length = 0; });
  ok(!/ECCS 自動|水位 高高高|水位 低低低|逆電力|循環水 ポンプ 停止|ECCS 注入/.test(m), ic + ' で何もしなければ新しい保護は働かない'); }
// 切替の関門: 起動弁へは熱出力 20% 超では戻せない。3 要素・給水主弁・ドレン閉は 80 MW から。タービン主弁は 6.0 MPa から
{ const o = mk(); run(o, 2);
  ok(typeof o.bop.act('tvsel-startup') === 'string' && o.bop.tb.main, '定格ではタービン起動弁へ戻せない');
  ok(typeof o.bop.act('fv-startup') === 'string' && o.bop.lvl.main, '定格では給水起動弁へ戻せない'); }
{ const o = mk('hot_standby'); run(o, 2);
  if (!o.bop.lvl.oneElem) o.bop.lvl.oneElem = true;
  ok(typeof o.bop.act('lvl-3e') === 'string' && o.bop.lvl.oneElem, '並列前は 3 要素へ切り替えられない (' + o.bop.act('lvl-3e') + ')');
  o.bop.lvl.main = false; ok(typeof o.bop.act('fv-main') === 'string' && !o.bop.lvl.main, '並列前は給水主弁へ切り替えられない');
  o.bop.tb.main = false; o.sim.drumPressureMPa = 5; ok(typeof o.bop.act('tvsel-main') === 'string', '6.0 MPa 未満ではタービン主弁へ切り替えられない'); }
// 中心群を選んで自動にすると、中心群は動かず外側(A・B)だけで出力を保つ
{ const o = mk(); o.sim.setRodGroup('C'); const c0 = o.sim.rodGroups.C; const a0 = o.sim.rodGroups.A; o.bop.rx.pset = 90;
  for (let i = 0; i < 900; i++) { o.bop.rodAuto(1); o.bop.step(1, o.pumps); o.sim.step(1, 1); }
  ok(Math.abs(o.sim.rodGroups.C - c0) < 1e-6 && o.sim.rodGroups.A > a0 + 0.005 && Math.abs(o.sim.n - 0.9) < 0.05,
    '中心群選択の自動は外側だけで出力を合わせる (中心 ' + c0.toFixed(3) + '→' + o.sim.rodGroups.C.toFixed(3) + '、A ' + a0.toFixed(3) + '→' + o.sim.rodGroups.A.toFixed(3) + '、出力 ' + (o.sim.n * 100).toFixed(1) + '%)'); }
