// 2号機: 軸方向出力偏差 AFD の時間制限 (目標 ±5 %。50 % 以上は 1 分を 1 分、15〜50 % は 0.5 分、24 時間で 1 時間まで。90 % 以上は 15 分以内) と、推定臨界点 ECP
const fs = require('fs'), path = require('path'), vm = require('vm'), BASE = path.resolve(__dirname, '..');
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'NG   ') + m); if (!c) ng++; };
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js', 'js/motor-bus.js'].forEach(r => vm.runInNewContext(fs.readFileSync(path.join(BASE, r), 'utf8'), sb, { filename: r }));
const mk = ic => { const s = sb.PowerPlantSimPWR.createSimulator(ic), b = new sb.PwrBOP.PwrBOP(s, ic); return { s, b, run: n => { for (let i = 0; i < n; i++) b.step(1, 1); }, lv: () => b.collectAlarms().find(x => x.id === 'AFD_DEV').lv }; };
{ const o = mk('rated'); o.run(1200); ok(o.b.afdPenMin === 0 && o.lv() === 0, '定格では外れない (ΔI ' + o.b.afdPct.toFixed(1) + ' %)'); }
{ // D 群を下げ、希釈で温度を保つ
  const o = mk('rated'), T = () => o.s.getState().tAvgC, go = n => { for (let i = 0; i < n; i += 5) { o.run(5); o.s.setBoronMode(T() < 304 ? 'dilute' : T() > 305.4 ? 'borate' : 'none'); } };
  for (let i = 0; i < 50; i++) { o.s.moveRods(1 / 228); go(45); }
  ok(!o.s.scramActive && o.b.afdPct < -7.5, 'D 群を 50 step 下げると帯の外へ出る (ΔI ' + o.b.afdPct.toFixed(1) + ' %)');
  o.b.afdOutMin = 0; o.b.afdPen = []; go(600); ok(Math.abs(o.b.afdPenMin - 10) < 0.2 && o.lv() === 1, '定格では 1 分を 1 分と数える。10 分は黄');
  go(330); ok(o.b.afdOutMin > 15 && o.lv() === 2, '90 % 以上で 15 分を超えると赤');
  const q = mk('rated'); q.b.restore(o.b.serialize()); ok(Math.abs(q.b.afdPenMin - o.b.afdPenMin) < 0.01 && q.b.afdPen.length === o.b.afdPen.length, '保存と読込で数えた時間が残る');
  const gs = o.s.getState.bind(o.s), at = pf => { o.s.getState = () => { const g = gs(); g.powerFrac = pf; return g; }; };   // 出力の区分だけを確かめる
  at(0.4); let a = o.b.afdPenMin; o.run(120); ok(Math.abs(o.b.afdPenMin - a - (Math.abs(o.b.afdPct - o.b.afdTarget) > 5 ? 1 : 0)) < 0.1, '15〜50 % は 0.5 分と数える'); ok(o.b.afdOutMin === 0, '90 % 未満では 15 分の方は数えない');
  at(0.1); a = o.b.afdPenMin; o.run(120); ok(o.b.afdPenMin === a, '15 % 未満は数えない');
  o.b.afdPen = [[Math.floor(o.s.t / 600), 61]]; at(0.6); o.run(1); ok(o.lv() === 2, '合計が 1 時間を超えたまま 50 % 以上なら赤'); at(0.45); o.run(1); ok(o.lv() < 2, '50 % 未満に下げれば赤は消える');
  o.s.t += 86400; o.run(1); ok(o.b.afdPenMin < 1, '24 時間たてば数えた時間は消える');
}
const crit = (o, n) => { let t = 0; o.s.setBoronMode('dilute'); while (t < n && o.s.getState().reactivity.totalPcm < 0) { o.run(5); t += 5; } return t; };
{ const o = mk('hot_zero_power'); ok(o.b.nis.ecpBoron == null, '基準を取るまで ECP は出ない'); o.s.boronPpm += 100; o.run(300); o.b.act('su-ref'); const e = o.b.nis.ecpBoron; crit(o, 3600);
  ok(o.b.nis.ecpBoron === e, '希釈しても ECP は動かない (控えた値)'); ok(Math.abs(e - o.s.boronPpm) < 10, '条件が変わらなければ ECP で臨界になる (' + e.toFixed(0) + ' / ' + o.s.boronPpm.toFixed(0) + ' ppm)'); }
{ // トリップの後: キセノンが増える分、ECP より低いホウ素でないと臨界にならない
  const o = mk('rated'); o.run(5); o.s.az5(); o.run(3600); o.s.resetAZ(); o.b.act('bank-S'); for (let i = 0; i < 230; i++) { o.s.moveRods(-1 / 228); o.run(2); } o.b.act('bank-D'); for (let i = 0; i < 700 && o.b.banks.D < 150; i++) { o.s.moveRods(-1 / 228); o.run(1); } o.s.stopRods(); o.run(60);
  o.b.act('su-ref'); const e = o.b.nis.ecpBoron, t = crit(o, 7200); ok(e - o.s.boronPpm > 15, 'トリップの後は、キセノンの分だけ ECP より低くないと臨界にならない (' + (e - o.s.boronPpm).toFixed(0) + ' ppm、' + (t / 60).toFixed(0) + ' 分)'); }
console.log(ng ? ng + ' 件 NG' : '全部 ok'); process.exit(ng ? 1 : 0);
