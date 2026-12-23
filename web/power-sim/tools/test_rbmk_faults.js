// 1号機: 2026-12-23 に直した計算の試験(制御棒の反応度の向き・黒鉛の先端・全交流電源喪失・配管の漏えい・棒の固着・真空・振動・計器の下限・古い保存)
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js'); require('../js/motor-bus.js');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk(ic) {
  const sim = E.createSimulator('rbmk1000', ic || 'rated'), bop = B.create(sim, ic || 'rated', { malfunctions: false }), pumps = bop.mcp.map(m => m.prev ? 1 : 0);
  const o = { sim, bop, pumps, auto: true, adv(dt) { bop.step(dt, pumps); if (o.auto && bop.rodAutoOn !== false) bop.rodAuto(dt); sim.step(dt, 1); }, run(n, f) { for (let i = 0; i < n; i++) { if (f) f(o); o.adv(1); } return o; } };
  return o;
}
const ids = o => B.alarmsOf(o.bop.getState()).map(a => a.id), rep = (o, eq) => o.bop.reports.find(r => r.eq === eq);
const azPeak = o => { let m = 0; o.auto = false; o.sim.az5(); for (let i = 0; i < 300; i++) { o.adv(.1); m = Math.max(m, o.sim.n); } return m; };

{ const s = mk().sim; let bad = 0, p = s._rodNetPcm(0); for (let x = .01; x <= 1.0001; x += .01) { const q = s._rodNetPcm(x); if (q > p + 1e-6) bad++; p = q; }
  ok(!bad, '制御棒は、どの位置でも入れれば反応度が減り、引けば増える'); }
{ const o = mk(), m = azPeak(o); ok(m < 1.02 && !o.sim.damaged, '定格(ORM 19 本)の AZ-5 で出力は上がらない ' + (m * 100).toFixed(1) + '%'); }
{ const o = mk('low_power_test'), m = azPeak(o); ok(m > .2 && !o.sim.damaged, 'IC-02(ORM 6.5 本)で、すぐ AZ-5 を押すと出力が跳ねるが壊れない ' + (m * 100).toFixed(0) + '%'); }
{ const o = mk('low_power_test'); o.auto = false; o.bop.act('byp-rodblk-on'); o.bop.act('byp-ascram-on');
  for (const k of [0, 1, 4, 5]) o.pumps[k] = 0; o.run(36); const m = azPeak(o);
  ok(o.sim.damaged, 'IC-02 でポンプ 4 台が惰走して 36 秒後の AZ-5 では燃料が壊れる ' + (m * 100).toFixed(0) + '%'); }
{ const o = mk('low_power_test'); o.auto = false; let m = 0; for (let i = 0; i < 400; i++) { o.sim.moveRods(1 / 480, 'ALL'); o.adv(1); m = Math.max(m, o.sim.n); }
  ok(m < .07 && !o.sim.damaged && o.sim.orm() > 15, '少しずつ入れると出力は上がらず、ORM が 15 本を超える ' + (m * 100).toFixed(1) + '% ' + o.sim.orm().toFixed(1) + '本'); }
{ const o = mk(); o.run(60); o.sim.injectFault({ type: 'power.loss' }); o.run(30);
  ok(o.bop.acOff && ids(o).includes('AC_LOSS') && o.bop.eccs.d.run, '全交流電源喪失で警報が出て、ディーゼルが起動する');
  o.run(20); ok(!(o.bop.act('fw-start-1') === true && o.bop.fw[0].run), '受電が無い間は電動の給水ポンプを起動できない');
  const r = rep(o, 'grid'); ok(!!r, '所内電源の現場報告が出る'); if (r) { o.bop.act('work-req-' + r.id); o.run(4600); ok(!o.bop.acOff && !ids(o).includes('AC_LOSS'), '作業を依頼すると約 75 分で受電が戻る'); } }
{ const o = mk(); o.run(60); o.sim.injectFault({ type: 'rod.stuck', value: .72 }); o.run(200); const r = rep(o, 'rod'); ok(!!r, '制御棒の固着の現場報告が出る');
  if (r) { o.bop.act('work-req-' + r.id); o.run(3700); ok(o.sim.faultState.rodStuckMaxInsertion == null, '駆動装置の修理で固着が直る'); } }
{ const o = mk(); o.run(60); o.sim.injectFault({ type: 'leak.steam', value: .15 }); o.run(700); const r = rep(o, 'pipe'); ok(!!r, '配管の漏えいの現場報告が出る');
  if (r) { o.bop.act('work-req-' + r.id); o.run(5); ok(rep(o, 'pipe').st !== 'work' && !rep(o, 'pipe').left, '運転中(7 MPa)は配管の修理を始められない'); } }
{ const v = []; const o = mk(); o.run(300); o.bop.act('vp-stop'); for (let i = 0; i < 20; i++) { o.run(60); v.push(o.bop.cond.vac); }
  ok(v.every((x, i) => !i || x <= v[i - 1] + .2) && v[4] > 87 && v[19] > 65 && v[19] < 85, '空気抽出器を止めると真空はゆっくり下がる 5分 ' + v[4].toFixed(0) + ' 20分 ' + v[19].toFixed(0) + ' kPa'); }
{ const o = mk(); o.run(30); ok(o.bop.mcpVib < 2.5 && !ids(o).includes('MCP_VIB'), '平常の振動は警報の値より低い'); o.sim.injectFault({ type: 'mcp.vib', value: 4 }); o.run(40); ok(o.bop.mcpVib > 4.5 && ids(o).includes('MCP_VIB'), '軸受の異常で振動の警報 ' + o.bop.mcpVib.toFixed(1)); }
{ const o = mk(); o.run(30); o.sim.az5(); o.auto = false; o.run(20000); const s = o.sim.getState(), low = Object.entries(s).filter(([k, x]) => /MPa|flow|MW|Level(?!Mm)/.test(k) && typeof x === 'number' && x < 0 && !/level|drum/i.test(k)); ok(!low.length, '長い停止の後も圧力・流量・出力の指示が 0 を下回らない ' + low); }
{ const o = mk(); o.run(120); const old = JSON.parse(JSON.stringify(o.sim.serialize())), now = E.restoreSimulator(old); now.step(1, 1);
  ok(Math.abs(now.n - o.sim.n) < .01, '保存して読み直しても出力が変わらない');
  // 2026-12-23 より前の保存は rodModel が無く、反応度の相殺は前の表し方でつり合っている
  delete old.s.rodModel; const s = E.restoreSimulator(old), add = s.reactivityOffsetPcm - old.s.reactivityOffsetPcm;
  ok(s.rodModel === 2 && isFinite(add), '前の形の保存を読むと、棒の表し方の差 ' + add.toFixed(0) + ' pcm を相殺に入れる'); }
