// 9号機: 失火・点火の失敗と、再点火の前のパージのやり直し
const P = require('../js/plants/engine-gtcc.js');
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'NG   ') + m); if (!c) ng++; };
const run = (s, n, f) => { let i = 0; for (; i < n && !(f && f(s)); i++) s.step(1, 1); return i; }, last = (s, k) => s.events ? s.events.some(e => e.id === k || e.code === k || e.type === k) : null;
const mk = () => { const s = P.createSimulator('rated'); run(s, 20); return s; };
{ // 惰性で回っている間に、残ったパージ完了で点火できてはいけない
  const s = mk(); s.tripGT(); ok(!s.purgeDone, 'トリップでパージの完了が消える'); run(s, 4000, x => x.speedFrac < 0.3);
  ok(s.speedFrac > 0.12 && s.speedFrac < 0.35 && !s.commandIgnite() && !s.ignited, '点火できる回転数を通っても、パージなしでは点火しない (' + (s.speedFrac * 3000).toFixed(0) + ' rpm)');
  s.startFan(); ok(s.commandPurge(), 'パージをやり直せる'); run(s, 400, x => x.purgeDone); ok(s.purgeDone && s.seq === 'crank', 'パージ完了');
  s.injectFault({ type: 'ign.fail', value: 1 }); s.commandIgnite(); run(s, 5); ok(!s.ignited && s.getState().fuelFlowKgS > 1, '点火の途中は燃料が流れ、火炎はまだ無い');
  run(s, 8); ok(s.gtTripped && !s.ignited && !s.purgeDone && s.getState().fuelFlowKgS === 0, '10 秒で火炎を検出しないと燃料を止めてトリップ'); ok(!s.commandIgnite(), '続けての点火はできない');
  s.commandPurge(); const t = run(s, 400, x => x.purgeDone); ok(t >= 60, 'もう一度パージ (' + t + ' 秒)'); s.commandIgnite(); run(s, 2); ok(!s.ignited, '炎が見えるまで約 3 秒'); run(s, 3); ok(s.ignited && s.seq === 'accel', '2 回目は点火する');
  ok(run(s, 1200, x => x.seq === 'fsnl') < 900, '定格回転に着く'); }
{ // 供給圧の低下: 出力が下がり、失火してトリップ。圧力が戻るまで点火しない
  const s = mk(), m0 = s.getState().grossMW, id = s.injectFault({ type: 'fuel.press', value: 0 }); let mid = null, k = 0;
  while (!s.gtTripped && k < 260) { k++; s.setFaultValue(id, 0.98 * Math.min(1, k / 240)); s.step(1, 1); if (k === 200) mid = s.getState().grossMW; }
  ok(mid != null && mid < m0 * 0.75, '圧力が下がると出力が下がる (' + m0.toFixed(0) + ' → ' + mid.toFixed(0) + ' MW)'); ok(s.gtTripped && !s.ignited && k > 200, '下がり切ると失火して GT トリップ (' + k + ' 秒)');
  run(s, 600, x => x.speedFrac < 0.2); s.startFan(); s.commandPurge(); run(s, 400, x => x.purgeDone); s.commandIgnite(); run(s, 15); ok(s.gtTripped && !s.ignited, '圧力が無いままでは点火に失敗する');
  s.clearFault(id); s.commandPurge(); run(s, 400, x => x.purgeDone); s.commandIgnite(); run(s, 5); ok(s.ignited, '圧力が戻り、パージすれば点火する'); }
{ const s = mk(); s.shutdown(); run(s, 2400, x => x.seq === 'stopped'); ok(!s.purgeDone, '通常停止の後もパージからやり直す'); }
console.log(ng ? ng + ' 件 NG' : '全部 ok'); process.exit(ng ? 1 : 0);
