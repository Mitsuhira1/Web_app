// 1号機 RBMK-1000 の物理起動(中性子計を見ながらの手動の臨界起動)の受け入れ確認
// 使い方: node tools/test_rbmk_startup.js
// 1) 冷態停止から、中性子計(周期・中性子束)だけを見て手動で棒を引き、中性子束 4% に届く。行き過ぎは 5% 以下
// 3) 出力 1e-6 でも周期・SUR・計数率が有限の値で出る
const E = require('../js/engine.js');
let bad = 0;
function ok(c, m) { console.log((c ? 'ok ' : 'NG ') + m); if (!c) bad++; }

// ---- 1. 冷態停止から 4% へ(運転員は表示の値だけを見る) ----
{
  const sim = E.createSimulator('rbmk1000', 'cold_shutdown');
  if (sim.setRodGroup) sim.setRodGroup('ALL');
  sim.setPumpsRunning(4);   // 手順: 棒を引く前に主循環ポンプを起動(炉心の流量を確保)
  for (let i = 0; i < 120; i++) sim.step(1, 1);
  let t = 0, reached = null, maxFlux = 0, wait = 0;
  const T_END = 4 * 3600, GOAL = 4.0;
  while (t < T_END) {
    const st = sim.getState(), nu = st.nuclear || {};
    const f = nu.fluxPct, T = nu.periodS;
    if (reached != null) maxFlux = Math.max(maxFlux, f);
    const moving = Math.abs((st.rodTarget != null ? st.rodTarget : st.rodInsertion) - st.rodInsertion) > 1e-5;
    if (wait > 0) wait--;
    else if (!moving) {
      if (f >= GOAL * 0.85) {
        // 4% の手前から: 周期が正なら少し入れて止める。3.4〜4% の間は引かない
        if (T > 0 && T < 900) { sim.stepRods(1, 'ALL', 'slow'); wait = 15; }
      } else {
        // 未臨界の間は反応度計(pcm)を見て、臨界に近づくほどゆっくり引く。臨界を越えたら周期を見る
        const rho = st.reactivity ? st.reactivity.totalPcm : NaN;
        const want = f < 1 ? 60 : f < 2 ? 400 : 900;   // 1% を越えたら、周期が長いまま(ゆっくり)上げる
        if (f < 1e-3 && rho < 0) {   // 起動レンジ(未臨界)
          const spd = rho < -800 ? 'fast' : rho < -150 ? 'med' : 'slow';
          sim.stepRods(-1, 'ALL', spd); wait = rho < -150 ? 10 : 40;   // 引いたら、指示が落ち着くまで待つ
        } else if (!(T > 0) || T > want * 1.5) { sim.stepRods(-1, 'ALL', 'slow'); wait = f > 2 ? 30 : 60; }
        else if (T > 0 && T < want * 0.5) { sim.stepRods(1, 'ALL', 'slow'); wait = 20; }
      }
    }
    sim.step(1, 1); t++;
    if (process.env.TRACE && t % 10 === 0) { const q = sim.getState(); console.log(t, q.nuclear.fluxPct.toExponential(2), q.nuclear.periodS.toFixed(0), q.reactivity.totalPcm.toFixed(0), q.rodInsertion.toFixed(4), (q.rodTarget || 0).toFixed(4), Object.entries(q.reactivity).filter(e => Math.abs(e[1]) > 1).map(e => e[0].replace('Pcm', '') + ':' + e[1].toFixed(0)).join(' ')); }
    if (reached == null && sim.getState().nuclear.fluxPct >= GOAL) { reached = t; maxFlux = sim.getState().nuclear.fluxPct; }
    if (reached != null && t > reached + 300) break;   // 4% に届いてから 5 分
  }
  const st = sim.getState();
  ok(reached != null, '冷態停止から手動だけで中性子束 4% に届く(t=' + reached + ' s)');
  ok(maxFlux <= 5.0, '行き過ぎは 5% 以下(最大 ' + maxFlux.toFixed(3) + ' %、5 分後 ' + st.nuclear.fluxPct.toFixed(3) + ' %、ρ=' + st.reactivity.totalPcm.toFixed(1) + ' pcm、棒 ' + JSON.stringify(st.rodGroups) + ')');
  ok(!st.azActive, 'AZ-5 は作動していない');
}

// ---- 3. 出力 1e-6 でも有限の値 ----
{
  const sim = E.createSimulator('rbmk1000', 'cold_shutdown');
  sim.step(5, 1);
  const nu = sim.getState().nuclear;
  const fin = ['cps', 'fluxPct', 'logFlux', 'periodS', 'doublingTimeS', 'surDpm'].every(k => Number.isFinite(nu[k]));
  ok(fin, '冷態停止で周期・SUR・計数率が有限(cps=' + nu.cps + '、flux=' + nu.fluxPct + ' %、LOG=' + nu.logFlux + '、T=' + (nu.periodS && nu.periodS.toFixed(1)) + ' s、SUR=' + (nu.surDpm && nu.surDpm.toFixed(2)) + ' dpm)');
}
console.log(bad ? bad + ' 件 NG' : 'すべて ok');
process.exit(bad ? 1 : 0);
