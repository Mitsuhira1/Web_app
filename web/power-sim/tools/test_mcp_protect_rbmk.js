// 1号機: 主循環ポンプの停止・流量低による АЗ-5 / АЗ-1 (チェルノブイリ原子力発電所 КМПЦ 運転規程 p.54-55)
const E = require('../js/engine.js'), B = require('../js/rbmk-bop.js');
function ok(c, m) { if (!c) { console.log('NG', m); process.exitCode = 1; } else console.log('ok', m); }
function mk(ic) { const sim = E.createSimulator('rbmk1000', ic || 'rated'); const bop = B.create(sim, ic || 'rated', { malfunctions: false }); return { sim, bop, pumps: [1, 1, 1, 0, 1, 1, 1, 0] }; }
function run(o, sec, auto) { for (let i = 0; i < sec; i++) { o.bop.step(1, o.pumps); if (auto) o.bop.rodAuto(1); o.sim.step(1, 1); } }
const ev = o => (o.sim.events || []).map(e => e.msg || e.text || JSON.stringify(e)).join(' / ');
// 定格 3+3: 1 台停止 (3 台中 1 台) → АЗ-1、出力 60% まで下がって止まる
{ const o = mk(); o.bop.act('sc-auto'); run(o, 40, true); o.pumps[0] = 0; run(o, 120, true);
  ok(!o.sim.azActive && o.sim.n < 0.66 && o.sim.n > 0.5, '3 台中 1 台停止で АЗ-1、出力 ' + (o.sim.n * 100).toFixed(0) + '% (AZ-5 なし)');
  ok(o.bop.rx.pset <= 60, '自動の出力設定も 60% へ (' + o.bop.rx.pset + ')');
  run(o, 600, true); ok(!o.sim.azActive && Math.abs(o.sim.n - 0.6) < 0.06, '10 分後も 60% 付近で運転継続 (' + (o.sim.n * 100).toFixed(0) + '%)'); }
// 3 台中 2 台が止まる → АЗ-5
{ const o = mk(); run(o, 40); o.pumps[0] = 0; o.pumps[1] = 0; run(o, 3);
  ok(o.sim.azActive, '3 台中 2 台停止で АЗ-5'); }
// 2 台運転 (60% 以下) から 1 台停止 → АЗ-5
{ const o = mk(); run(o, 40); o.pumps[2] = 0; run(o, 30); const az1 = o.sim.azActive; o.pumps[1] = 0; run(o, 3);
  ok(!az1 && o.sim.azActive, '2 台中 1 台停止で АЗ-5'); }
// 出口弁を絞って 1 台の流量を 5000 m3/h 未満にする → 3 台中 1 台で АЗ-1
{ const o = mk(); o.bop.act('sc-auto'); run(o, 60, true); o.bop.act('mcp-out-close-1'); run(o, 120, true);
  ok(/流量低 1\/3/.test(ev(o)) && !o.sim.azActive && o.sim.n < 0.75, '出口弁を閉めて流量低 1/3 で АЗ-1 (' + (o.sim.n * 100).toFixed(0) + '%)'); }
// 自動 AZ を除外すると働かない
{ const o = mk(); run(o, 5); o.bop.act('byp-ascram-on'); o.pumps[0] = 0; o.pumps[1] = 0; run(o, 3);
  ok(!o.sim.azActive && !o.sim.az1Active, '自動 AZ 除外中は働かない'); }
// 何もしなければ働かない
{ const o = mk(); run(o, 600); ok(!o.sim.azActive && !o.sim.az1Active && !/АЗ|AZ-1/.test(ev(o)), '定格で何もしなければ働かない'); }
// 60% 超で 2 台のループ → 記録
{ const o = mk(); o.pumps = [1, 1, 0, 0, 1, 1, 0, 0]; const m = []; run(o, 3);
  ok(o.bop.msgs.some(x => /各ループ 3 台/.test(x.msg)) || /各ループ 3 台/.test(o.bop.msgs.map(x=>x.msg).join()), '60% 超で 2 台のループがあると運転規程の記録'); }
// 故障の pump.trip は遮断器を開く (トラブル M1: 1 台 → АЗ-1、L1: 4 台 → 2 台ずつ止まり АЗ-5)
{ const o = mk(); o.bop.act('sc-auto'); run(o, 30, true); o.sim.injectFault({ type: 'pump.trip', value: 1, id: 'T1' }); run(o, 60, true);
  ok(o.pumps.filter(x => x).length === 5 && o.bop.broken.mcp1 && !o.sim.azActive && o.sim.n < 0.75, 'pump.trip 1 台: P-1 の遮断器が開き АЗ-1 (' + (o.sim.n * 100).toFixed(0) + '%)'); }
{ const o = mk(); run(o, 30); o.sim.injectFault({ type: 'pump.trip', value: 4, id: 'T4' }); run(o, 3);
  ok(o.pumps.filter(x => x).length === 2 && o.sim.azActive, 'pump.trip 4 台: 各ループ 2 台ずつ止まり АЗ-5'); }
// 限界出力 (バーンアウト): 定格の余裕 約 1.11。自動 AZ を除外して各ループ 1 台で定格を続けると乾いて燃料温度が上がる
{ const o = mk(); run(o, 60); ok(o.sim.cpr > 1.08 && o.sim.cpr < 1.15, '定格の限界出力余裕 ' + o.sim.cpr.toFixed(3)); }
{ const o = mk(); o.bop.act('byp-ascram-on'); o.bop.act('sc-auto'); o.pumps = [1, 0, 0, 0, 1, 0, 0, 0]; let mx = 0;
  for (let i = 0; i < 300; i++) { o.bop.step(1, o.pumps); o.bop.rodAuto(1); o.sim.step(1, 1); mx = Math.max(mx, o.sim.fuelTempC + o.sim.dryAddC); }
  ok(mx > 1150 && /バーンアウト/.test(ev(o)), '流量不足のまま定格を続けるとバーンアウトで燃料温度 ' + mx.toFixed(0) + ' ℃'); }
