// 1号機: 原作(SimGenics『Chernobyl: The Legacy Continues』)の説明書にあって足りなかった制限・連動(2026-12-16)
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk(ic) { const sim = E.createSimulator('rbmk1000', ic || 'rated'); const bop = B.create(sim, ic || 'rated', { malfunctions: false }); return { sim, bop, pumps: [1, 1, 1, 0, 1, 1, 1, 0] }; }
function run(o, sec, each) { for (let i = 0; i < sec; i++) { if (each) each(o); o.bop.step(1, o.pumps); o.sim.step(1, 1); } }
const ids = o => B.alarmsOf(o.bop.getState()).map(a => a.id);
// 1. タービン未復帰で 2% 超は引抜阻止
{ const o = mk(); o.bop.act('byp-ascram-on'); run(o, 3); o.sim.tripTurbine(); run(o, 3);
  ok(o.sim.rodBlock && (o.sim.rodBlockWhy || []).indexOf('TG_RESET') >= 0, 'タービンがトリップしていて出力 2% 超なら引抜阻止');
  o.bop.act('byp-rodblk-on'); run(o, 2); ok(!o.sim.rodBlock, '引抜阻止を除外すると阻止しない'); }
// 2. タービン復帰にグランド蒸気
{ const o = mk('cold_shutdown'); const b = o.bop; b.tb.lube = true; b.tb.hyd = true; b.cond.vac = 90; b.tb.gland = false; b.byp.tgreset = false;
  ok(b.tgResetBlock() === 'グランド蒸気が入っていない', 'グランド蒸気が無いとタービンは復帰できない'); }
// 3. ダンプの設定 2.4 MPa まで・容量 30%
{ const o = mk(); for (let i = 0; i < 200; i++) o.bop.act('dumpset-minus'); ok(Math.abs(o.bop.dump.set - 2.4) < 1e-9, 'ダンプの圧力設定は 2.4 MPa まで下げられる');
  run(o, 30); ok(o.sim.dumpFrac <= 0.3 + 1e-9, 'ダンプは定格の 30% まで (' + o.sim.dumpFrac.toFixed(2) + ')'); }
// 4. 給水ポンプ 1 台 70%、母管が昇圧されていれば出口弁 開でも起動できる
{ const o = mk(); run(o, 3); const b = o.bop; const i = b.fw.findIndex(f => !f.run);
  b.fw[i].inl = true; b.fw[i].out = true; b.fw[i].inP = 1; b.fw[i].outP = 1;
  ok(b.act('fw-start-' + (i + 1)) === true, '母管が昇圧されている時は出口弁 開でも給水ポンプを起動できる'); }
{ const o = mk('cold_shutdown'); const b = o.bop; const i = 0; b.fw.forEach(f => { f.run = false; }); b.da.level = 2.1;
  b.fw[i].inl = true; b.fw[i].out = true;
  ok(b.act('fw-start-1') === '出口弁を閉めてから起動する', '母管が低圧の時は出口弁を閉めて起動する');
  b.fw[i].out = false; b.fw[i].outP = 0; b.act('fw-start-1'); b.fw[i].out = true; b.fw[i].inP = 1; b.fw[i].outP = 1; b.fw[i].inl = true; b.fwiso.open = true; b.fwiso.p = 1; b.fill.a = 0;   /* 給水管は満水 */ run(o, 2);
  ok(b.feedCap > 0.6 && b.feedCap <= 0.71, '給水ポンプ 1 台で約 70% (' + b.feedCap.toFixed(2) + ')'); }
// 6. 停止時冷却ポンプ: 入口 開・出口 閉で起動
{ const o = mk('cold_shutdown'); const b = o.bop; b.sdc[0].run = false; b.sdc[0].inl = false; b.sdc[0].out = false; b.sdc[0].inP = 0; b.sdc[0].outP = 0;
  ok(b.act('sdc-start-1') === '入口弁が閉まっている', '停止時冷却: 入口弁 閉では起動しない');
  b.sdc[0].inl = true; b.sdc[0].out = true; ok(b.act('sdc-start-1') === '出口弁を閉めてから起動する', '停止時冷却: 出口弁 開では起動しない');
  b.sdc[0].out = false; ok(b.act('sdc-start-1') === true, '停止時冷却: 入口 開・出口 閉で起動できる'); }
// 7. ECCS で満水 → 安全弁 破損
{ const o = mk(); run(o, 3); o.bop.act('eccs-v-open'); o.bop.eccs.p.forEach(q => { q.run = true; }); run(o, 20, o => { o.sim.drumLevel = 1.8; });
  ok(o.bop.broken.sv, 'ECCS で満水にすると安全弁が壊れる'); ok(ids(o).indexOf('EQ_sv') >= 0, '安全弁の故障が警報に出る'); }
// 8. ディーゼル ECCS: 回転が低いと流量が急に減る・回転 高の警報・過回転で破損
{ const o = mk(); const b = o.bop; b.act('eccs-v-open'); b.act('eccs-start-d'); run(o, 30);
  const f0 = b.eccs.flow; for (let i = 0; i < 6; i++) b.act('eccs-d-minus'); run(o, 20);
  ok(b.eccs.d.set === 1200 && b.eccs.flow < f0 * 0.2, '回転を下げると流量が急に減る (' + f0.toFixed(3) + ' → ' + b.eccs.flow.toFixed(3) + ')');
  for (let i = 0; i < 12; i++) b.act('eccs-d-plus'); run(o, 3); ok(ids(o).indexOf('DG_OVSP') >= 0, '回転 高 (1,600 rpm 超) の警報');
  run(o, 20); ok(b.broken.eccsd, '1,700 rpm を超えて回し続けるとディーゼルが壊れる'); }
// 9. ホットウェル 水位 高 → 真空低下 → タービン トリップ
{ const o = mk(); run(o, 3); run(o, 900, o => { o.bop.hw.level = 380; });
  ok(o.sim.turbineTripped, 'ホットウェル 水位 高で細管が浸かり、真空が下がってタービン トリップ (真空 ' + o.bop.cond.vac.toFixed(0) + ')'); }
// 10. 脱気器 冠水 → HEPA
{ const o = mk(); run(o, 3); run(o, 5, o => { o.bop.da.level = 3.2; }); ok(o.bop.broken.hepa, '脱気器が冠水すると HEPA が壊れる'); }
// 11. ベント弁で HEPA の差圧が増す
{ const a = mk(), c = mk(); c.bop.da.vent = 1; c.bop.da.ventP = 1; const d0 = a.bop.hepa.dp; run(a, 600); run(c, 600);
  ok(c.bop.hepa.dp - d0 > (a.bop.hepa.dp - d0) * 3, '脱気器のベント弁を開くと HEPA の差圧が早く上がる'); }
// 12. pH 8.5 以下の警報
{ const o = mk(); run(o, 2); o.bop.conductivity = 1.3; ok(ids(o).indexOf('PH_LO') >= 0, '導電率 1.3 (pH 8.4) で pH 低 の警報'); }
// 13. 補給水ポンプ 起動失敗
{ const o = mk(); run(o, 2); o.bop.dw.tank = 0.01; o.bop.mu.forEach(u => { u.run = false; });
  ok(o.bop.act('mu-start-1') === '純水タンクの水位が低い', '純水タンクが空だと補給水ポンプは起動しない'); ok(ids(o).indexOf('MU_FAIL') >= 0, '補給水ポンプ 起動失敗 の警報'); }
// 14. 遮断器 投入で圧力設定を引き継ぐ (コールドスタートの試験 test_bop_coldstart で確認)
// 15. 出力設定 0.5% と 5%
{ const o = mk(); const b = o.bop; b.rx.pset = 50; b.act('pset-plus'); ok(b.rx.pset === 50.5, '出力設定 上げ 0.5'); b.act('pset-minus5'); ok(b.rx.pset === 45.5, '出力設定 下げ 5'); }
// 5. ECCS 電動ポンプ: 吸込弁 開、炉が 3.4 MPa 未満なら吐出弁 閉で起動
{ const o = mk('cold_shutdown'); const b = o.bop; run(o, 1); const q = b.eccs.p[0];
  ok(q.inl && q.out, 'ECCS ポンプの弁は待機で両方 開');
  ok(b.act('eccs-start-1') === '吐出弁を閉めてから起動する', '炉が低圧の時は吐出弁 開では起動しない');
  b.act('eccs-out-close-1'); run(o, 25); ok(!q.out, '吐出弁が閉まる');
  b.act('eccs-in-close-1'); run(o, 25); ok(b.act('eccs-start-1') === '吸込弁が閉まっている', '吸込弁 閉では起動しない');
  b.act('eccs-in-open-1'); run(o, 25); ok(b.act('eccs-start-1') === true, '吸込 開・吐出 閉で起動できる');
  b.act('eccs-v-open'); run(o, 15); ok(b.eccs.flow < 0.03, '吐出弁 閉の間は流れない (' + b.eccs.flow.toFixed(3) + ')');
  b.act('eccs-out-open-1'); run(o, 25); ok(b.eccs.flow > 0.03, '吐出弁を開くと注入する (' + b.eccs.flow.toFixed(3) + ')'); }
{ const o = mk(); run(o, 2); o.bop.eccs.p.forEach(q => { q.run = false; }); o.bop.act('byp-ascram-on'); run(o, 4, o => { o.sim.drumLevel = -0.8; });
  ok(o.bop.eccs.p.every(q => q.run), '自動起動は弁の条件を見ない'); }
// 起動手順の照合(2026-12-16): 原作の 48 手順どおりに進めて止まった所
// a. タービン主弁は並列・80 MW なら圧力に関係なく切り替えられる
{ const o = mk(); run(o, 2); o.bop.tb.main = false; o.sim.drumPressureMPa = 5;
  ok(o.bop.act('tvsel-main') === true && o.bop.tb.main, '並列・80 MW 以上なら 5 MPa でもタービン主弁へ切り替えられる'); }
// b. 冷態停止: 停止時冷却が回っていて崩壊熱がある。止めると圧力が上がる
{ const o = mk('cold_shutdown'); ok(o.bop.sdc[0].run && o.sim.decayHeatFrac > 0.005, '冷態停止では停止時冷却が運転中で崩壊熱がある (' + (o.sim.decayHeatFrac * 100).toFixed(2) + '%)');
  run(o, 1800); ok(o.sim.coolantTempC < 40, '停止時冷却が回っている間は冷えたまま (' + o.sim.coolantTempC.toFixed(0) + ' ℃)');
  o.bop.sdc[0].run = false; run(o, 6 * 3600); ok(o.sim.drumPressureMPa > 1, '停止時冷却を止めると崩壊熱で昇圧する (' + o.sim.drumPressureMPa.toFixed(2) + ' MPa)'); }
// c. 中心群だけ引き抜いて臨界に届く
{ const o = mk('cold_shutdown'); const s = o.sim; s.decayGroups = s.decayGroups.map(() => 0); s.decayHeatFrac = 0; o.bop.sdc[0].run = false;
  o.bop.byp.rodblk = true;   // 冷態でも引抜阻止は働くので、試験では除外する (2026-12-31)
  s.setRodGroup('C'); s.commandRods(0, 'C'); const n0 = s.n; let tot = null;
    for (let i = 0; i < 900; i++) { o.bop.step(1, o.pumps); s.step(1, 1); if (s.rodGroups.C < 0.001 && tot === null) tot = 1; }
  ok(s.n > n0 * 100 || s.azActive === false && s.n > 1e-4, '中心群だけを全部引き抜くと臨界を超える (' + n0.toExponential(1) + ' → ' + s.n.toExponential(1) + ')'); }
// d. 自動は臨界前でも入れておける。外側だけで出力を合わせ、群を揃えない
{ const o = mk(); const s = o.sim; s.rodGroups.C = 0.66; s.rodGroups.A = 0.56; s.rodGroups.B = 0.56; run(o, 1); const a0 = s.rodGroups.A, c0 = s.rodGroups.C; s.setRodGroup('ALL'); o.bop.rx.pset = 85;
  for (let i = 0; i < 300; i++) { o.bop.rodAuto(1); o.bop.step(1, o.pumps); s.step(1, 1); }
  ok(!s.azActive && Math.abs(s.rodGroups.C - c0) > 0.002 && Math.abs(s.rodGroups.C - s.rodGroups.A) > 0.05 && Math.abs((s.rodGroups.A - a0) - (s.rodGroups.C - c0)) < 0.01, '全群の自動は各群を同じだけ動かし、揃えない (A ' + a0.toFixed(2) + '→' + s.rodGroups.A.toFixed(2) + '、C ' + c0.toFixed(2) + '→' + s.rodGroups.C.toFixed(2) + ')'); }
