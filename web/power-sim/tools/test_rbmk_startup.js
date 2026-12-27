// 1号機 RBMK-1000 の物理起動(中性子計を見ながらの手動の臨界起動)の受け入れ確認
// 使い方: node tools/test_rbmk_startup.js
// 1) 冷態停止から、盤の計器(中性子束・反応度計)だけを見て手動で棒を引き、中性子束 4% に届く。行き過ぎは 5% 以下
// 3) 出力 1e-6 でも周期・SUR・計数率が有限の値で出る
// 4) 臨界予測棒位置(ECP)と 1/M(Xe でずれる・予測から外れると警報)/ 保持点・自動は 4% から
// 2) わざと速く引くと、熱出力が上がる前に警報と引抜阻止 / 5) 検出器 1 チャンネルの故障で警報、残りで継続 / レンジの重なり・超過・計数の統計
const E = require('../js/engine.js');
let bad = 0;
function ok(c, m) { console.log((c ? 'ok ' : 'NG ') + m); if (!c) bad++; }

// ---- 1. 冷態停止・高温待機から 4% へ(運転員は表示の値だけを見る) ----
for (const IC of ['cold_shutdown', 'hot_standby']) {
  const ICJ = IC === 'hot_standby' ? '高温待機' : '冷態停止';
  const sim = E.createSimulator('rbmk1000', IC);
  if (IC === 'cold_shutdown') { sim.decayGroups = sim.decayGroups.map(() => 0); sim.decayHeatFrac = 0; }   // 炉物理だけを見る(崩壊熱は停止時冷却が除く。昇温・昇圧は test_bop_coldstart と原作手順の試験で見る)
  if (sim.setRodGroup) sim.setRodGroup('ALL');
  sim.setPumpsRunning(4);   // 手順: 棒を引く前に主循環ポンプを起動(炉心の流量を確保)
  for (let i = 0; i < 120; i++) sim.step(1, 1);
  let t = 0, reached = null, maxFlux = 0, max300 = 0, boilT = null, wait = 0;
  const T_END = 4 * 3600, GOAL = 4.0;
  while (t < T_END) {
    const st = sim.getState(), nu = st.nuclear || {};
    const f = nu.fluxPct, T = nu.periodS;
    if (reached != null && t <= reached + 120) maxFlux = Math.max(maxFlux, f);   // 行き過ぎ = 着いてから 2 分の最大
    if (reached != null) max300 = Math.max(max300, f);
    if (boilT == null && st.voidFrac > 0.005) boilT = t;
    const moving = Math.abs((st.rodTarget != null ? st.rodTarget : st.rodInsertion) - st.rodInsertion) > 1e-5;
    if (wait > 0) wait--;
    else if (!moving) {
      // 反応度計(pcm)を見て、目標に近づくほど反応度を小さくする(4% で 0 になるように)。引いたら指示が落ち着くまで待つ
      const rho = st.reactivity ? st.reactivity.totalPcm : NaN;
      // 冷態(0.1 MPa)では 3〜4% で冷却材が温まり続け、100 ℃ で沸くとボイドの正の反応度が入る。だから周期 60 秒ほどで手早く上げ、
      // 着いたら反応度計を見て、上がってきた分をすぐ入れる
      const want = f >= GOAL ? 0 : (f > 0 ? Math.max(25, Math.min(80, 60 * Math.log(GOAL / f))) : 80);   // 4% に着いたら臨界(0 pcm)にする
      // 遠い時は全棒を速く、臨界の近くからは A 群を遅く(1 回約 9 pcm。中心群は価値が大きい 2026-12-16)
      const grp = rho < -150 ? 'ALL' : 'A', spd = rho < -800 ? 'fast' : rho < -150 ? 'med' : 'slow';
      if (rho > want + 30 || (f >= GOAL && T > 0 && T < 200)) { sim.stepRods(1, 'ALL', T > 0 && T < 30 ? 'med' : 'slow'); wait = 5; }   // 沸騰で周期が短くなったら中速で入れる   // 大きく上がった・4% の上で周期が短い時は全棒で入れる(挿入はいつでもできる)
      else if (rho > want + 5) { sim.stepRods(1, 'A', 'slow'); wait = 8; }
      else if (st.rodBlock) wait = 5;                                    // 引抜阻止の間は待つ
      else if (rho < want - 5) { sim.stepRods(-1, grp, spd); wait = rho < -150 ? 10 : 15; }
    }
    sim.step(1, 1); t++;
    if (process.env.TRACE && t % 10 === 0) { const q = sim.getState(); console.log(t, q.nuclear.fluxPct.toExponential(2), q.nuclear.periodS.toFixed(0), q.reactivity.totalPcm.toFixed(0), q.rodInsertion.toFixed(4), (q.rodTarget || 0).toFixed(4), Object.entries(q.reactivity).filter(e => Math.abs(e[1]) > 1).map(e => e[0].replace('Pcm', '') + ':' + e[1].toFixed(0)).join(' ')); }
    if (reached == null && sim.getState().nuclear.fluxPct >= GOAL) { reached = t; maxFlux = sim.getState().nuclear.fluxPct; }
    if (reached != null && t > reached + 300) break;   // 4% に届いてから 5 分
  }
  const st = sim.getState();
  ok(reached != null, ICJ + 'から手動だけで中性子束 4% に届く(t=' + reached + ' s)');
  ok(maxFlux <= 5.0, ICJ + ': 行き過ぎは 5% 以下(着いてから 2 分の最大 ' + maxFlux.toFixed(3) + ' %、棒 ' + JSON.stringify(Object.fromEntries(Object.entries(st.rodGroups).map(e => [e[0], +e[1].toFixed(4)]))) + ')');
  // 冷態(0.1 MPa)のまま 4% に留まると、冷却材が温まって 100 ℃ で沸き、ボイドの正の反応度で出力が上がる(物理。記録だけする)
  console.log('   参考: 5 分の最大 ' + max300.toFixed(3) + ' %、5 分後 ' + st.nuclear.fluxPct.toFixed(3) + ' %、沸騰の始まり ' + (boilT == null ? 'なし' : (boilT - reached) + ' 秒後') + '、冷却材 ' + st.coolantTempC.toFixed(1) + ' ℃、引抜阻止の回数 ' + sim.events.filter(e => e.type === 'ROD_BLOCK').length);
  ok(!st.azActive, ICJ + ': AZ-5 は作動していない');
}

// ---- 3. 出力 1e-6 でも有限の値 ----
{
  const sim = E.createSimulator('rbmk1000', 'cold_shutdown');
  sim.step(5, 1);
  const nu = sim.getState().nuclear;
  const fin = ['cps', 'fluxPct', 'logFlux', 'surDpm'].every(k => Number.isFinite(nu[k])) && Math.abs(nu.surDpm) < 0.05 && (!Number.isFinite(nu.periodS) || Math.abs(nu.periodS) > 1000);
  ok(fin, '冷態停止(中性子源と釣り合い)で計数率は有限、周期計は ∞・SUR ≈ 0(cps=' + nu.cps + '、flux=' + nu.fluxPct + ' %、LOG=' + nu.logFlux + '、T=' + (nu.periodS && nu.periodS.toFixed(1)) + ' s、SUR=' + (nu.surDpm && nu.surDpm.toFixed(2)) + ' dpm)');
}
// ---- 2. わざと速く引くと、熱出力が上がる前に起動率高・周期短の警報と引抜阻止 ----
{
  const sim = E.createSimulator('rbmk1000', 'cold_shutdown');
  sim.setPumpsRunning(4);
  for (let i = 0; i < 120; i++) sim.step(1, 1);
  const t0 = sim.t, th0 = sim.getState().thermalFrac;
  sim.setRodSpeed('fast');
  // 運転員が「引抜(速)」を押し続ける(阻止が解けるたびに押し直す)。警報・阻止の時刻は記録(イベント)から読む
  let held = 0, heldFrom = null, rodHeld = null, inserted = null, thMax = 0, thAtAl = null;
  for (let t = 1; t <= 900; t++) {
    let st = sim.getState();
    if (inserted == null && !st.rodBlock) sim.commandRods(0, 'ALL');
    sim.step(1, 1); st = sim.getState();
    thMax = Math.max(thMax, st.thermalFrac);
    const al = sim.events.find(e => e.t > t0 && e.type === 'ALARM' && /起動率高|周期短/.test(e.msg));
    if (al && thAtAl == null) thAtAl = st.thermalFrac;
    if (inserted == null) {
      if (st.rodBlock) { if (heldFrom == null) { heldFrom = t; rodHeld = st.rodInsertion; } held++; sim.commandRods(0, 'ALL'); }
      else { heldFrom = null; held = 0; }
      if (held >= 10) {   // 10 秒続けて阻止: その間に押し続けても棒は出ていない
        ok(Math.abs(st.rodInsertion - rodHeld) < 1e-4, '阻止の間は引抜を押しても棒は出ない(10 秒で ' + rodHeld.toFixed(4) + ' → ' + st.rodInsertion.toFixed(4) + '、理由 ' + st.rodBlockWhy.join(' ') + '、中性子束 ' + st.nuclear.fluxPct.toExponential(2) + ' %)');
        inserted = { t: t, x: st.rodInsertion, f: st.nuclear.fluxPct }; sim.setRodSpeed('med'); sim.commandRods(1, 'ALL');
      }
    } else if (t === inserted.t + 30) {
      ok(st.rodInsertion > inserted.x + 0.1 && st.nuclear.fluxPct < inserted.f, '阻止の間も挿入はできる(30 秒で ' + inserted.x.toFixed(3) + ' → ' + st.rodInsertion.toFixed(3) + '、中性子束は下がる)');
      break;
    }
  }
  const ev = sim.events.filter(e => e.t > t0);
  const al = ev.find(e => e.type === 'ALARM' && /起動率高|周期短/.test(e.msg)), blk = ev.find(e => e.type === 'ROD_BLOCK');
  ok(al && blk && blk.t - al.t < 0.5, '速い引抜で警報と引抜阻止(' + (al ? al.msg + ' ' + (al.t - t0).toFixed(1) + ' 秒' : '-') + '、' + (blk ? blk.msg + ' ' + (blk.t - t0).toFixed(1) + ' 秒' : '-') + ')');
  ok(thAtAl != null && thAtAl < 2 * th0 + 1e-6, '警報の時に熱出力はまだ上がっていない(開始 ' + (th0 * 100).toExponential(2) + ' %、警報の秒 ' + (thAtAl * 100).toExponential(2) + ' %)');
  ok(!sim.getState().azActive && inserted != null, 'AZ-5 には至らない(試験中の熱出力の最大 ' + (thMax * 100).toFixed(3) + ' %)');
}

// ---- 5. 検出器 1 チャンネルの故障: 警報が出て、残りのチャンネルで運転を続けられる ----
{
  // 起動レンジ SR-A が自分で分かる故障(信号が消える)→ 検出器故障の警報。SR-B で続けて、冷態停止から 4% まで上げられる
  const sim = E.createSimulator('rbmk1000', 'cold_shutdown');
  sim.injectFault({ type: 'nis', channel: 'SR-A', mode: 'fail_low' });
  sim.step(2, 1);
  let st = sim.getState(), nis = st.nuclear.nis;
  ok(st.alarms.some(a => a.id === 'DET_FAIL') && !st.rodBlockWhy.some(w => /^DET/.test(w)), 'SR-A 故障: 検出器故障の警報、引抜阻止にはしない(SR は ' + nis.ranges.SR.nTrusted + ' 本で継続)');
  // 起動レンジ SR-B が止まる(stuck: 自分では分からない)→ 出力が上がると偏差大。中間レンジと比べて SR-B だけを外す
  const s2 = E.createSimulator('rbmk1000', 'cold_shutdown'); s2.setPumpsRunning(4); for (let i = 0; i < 120; i++) s2.step(1, 1);
  s2.injectFault({ type: 'nis', channel: 'SR-B', mode: 'stuck' });
  s2.commandRods(0.778, 'ALL'); let devT = null;
  for (let t = 1; t <= 900 && devT == null; t++) { s2.step(1, 1); if (s2.getState().alarms.some(a => a.id === 'DET_DEV')) devT = t; }
  st = s2.getState(); nis = st.nuclear.nis;
  const srB = nis.channels.find(c => c.id === 'SR-B'), srA = nis.channels.find(c => c.id === 'SR-A');
  ok(devT != null && srB.dev && !srA.dev && !st.rodBlockWhy.some(w => /^DET/.test(w)), 'SR-B 固着: 偏差大の警報(' + devT + ' 秒)。外すのは SR-B だけで、SR-A で継続(計数率 ' + nis.cps.toFixed(0) + ' cps、SR-B ' + srB.cps.toFixed(0) + ' cps)');
  // 出力レンジ PR-B の感度が 0.7 倍(定格): 偏差大。3 本の中央値で外し、阻止なし
  const s3 = E.createSimulator('rbmk1000', 'rated'); s3.injectFault({ type: 'nis', channel: 'PR-B', mode: 'gain', value: 0.7 }); s3.step(5, 1);
  st = s3.getState(); nis = st.nuclear.nis;
  ok(st.alarms.some(a => a.id === 'DET_DEV') && !st.rodBlock && Math.abs(st.nuclear.fluxPct - 100) < 1.5, 'PR-B 感度 0.7: 偏差大の警報、中性子束は残り 2 本で ' + st.nuclear.fluxPct.toFixed(1) + ' %、引抜阻止なし');
  // 起動レンジの 2 本とも故障(起動中): 運転に使うレンジが見えないので引抜阻止
  const s4 = E.createSimulator('rbmk1000', 'cold_shutdown'); s4.setPumpsRunning(4); for (let i = 0; i < 60; i++) s4.step(1, 1);
  s4.injectFault({ type: 'nis', channel: 'SR-A', mode: 'fail_low' }); s4.injectFault({ type: 'nis', channel: 'SR-B', mode: 'fail_high' }); s4.step(2, 1);
  st = s4.getState();
  ok(st.rodBlock && st.rodBlockWhy.includes('DET_FAIL'), '起動レンジ 2 本とも故障: 引抜阻止(' + st.rodBlockWhy.join(' ') + ')');
  const id = s4.getFaults()[0].id; s4.clearFault(id); s4.step(2, 1);
  ok(!s4.getState().rodBlockWhy.includes('DET_FAIL'), '1 本を直すと阻止が解ける');
}

// ---- レンジの重なり・レンジ超過・計数の統計 ----
{
  const sim = E.createSimulator('rbmk1000', 'cold_shutdown'); sim.setPumpsRunning(4); for (let i = 0; i < 60; i++) sim.step(1, 1);
  sim.commandRods(0.776, 'ALL');
  let worstSI = 0, worstIP = 0, seenSI = 0, seenIP = 0;
  for (let t = 1; t <= 2400; t++) {
    sim.step(1, 1);
    const r = sim.getState().nuclear.nis.ranges, n = sim.n;
    if (n > 1e-7 && n < 5e-4) { worstSI = Math.max(worstSI, Math.abs(Math.log10(r.SR.n / r.IR.n))); seenSI++; }
    if (n > 0.012 && n < 1.2) { worstIP = Math.max(worstIP, Math.abs(Math.log10(r.PR.n / r.IR.n))); seenIP++; }
    if (n > 0.03) sim.commandRods(sim.getState().rodInsertion + 0.01, 'ALL');
  }
  ok(seenSI > 30 && worstSI < 0.05, '起動と中間の重なり(1e-7〜5e-4)で指示が合う(差の最大 ' + worstSI.toFixed(3) + ' 桁、' + seenSI + ' 点)');
  const r2 = E.createSimulator('rbmk1000', 'rated'); r2.step(30, 1);
  const st = r2.getState(), R = st.nuclear.nis.ranges;
  ok(Math.abs(Math.log10(R.PR.n / R.IR.n)) < 0.02, '中間と出力の重なり(定格)で指示が合う(PR ' + (R.PR.n * 100).toFixed(1) + ' %、IR ' + (R.IR.n * 100).toFixed(1) + ' %)');
  ok(R.SR.ovr && st.nuclear.nis.channels.filter(c => c.range === 'SR').every(c => c.ovr) && st.nuclear.cps === 1e5, '定格では起動レンジがレンジ超過(上限 100000 cps に張り付き)');
  // 計数時間: 冷態停止の約 14 cps で、1 秒と 100 秒のばらつき
  function spread(tau, seedRuns) {
    const s = E.createSimulator('rbmk1000', 'cold_shutdown'); s.decayGroups = s.decayGroups.map(() => 0); s.decayHeatFrac = 0; s.setCountTime(tau);   // 計数の統計だけを見る(崩壊熱の昇温で中性子が動かないように) for (let i = 0; i < 400; i++) s.step(1, 1);
    const v = []; for (let i = 0; i < seedRuns; i++) { s.step(tau, 1); v.push(s.getState().nuclear.nis.channels[0].cps); }
    const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length);
    return { m, rel: sd / m, v };
  }
  const a1 = spread(1, 200), a100 = spread(100, 30);
  ok(a1.rel > 0.15 && a100.rel < 0.06, '計数の統計: 計数時間 1 秒のばらつき ' + (a1.rel * 100).toFixed(1) + ' %(平均 ' + a1.m.toFixed(1) + ' cps)、100 秒 ' + (a100.rel * 100).toFixed(1) + ' %');
  const b1 = spread(1, 200);
  ok(JSON.stringify(a1.v) === JSON.stringify(b1.v), '乱数はシード付き(同じ操作なら同じばらつき)');
}

// ---- 4. 臨界予測棒位置(ECP)と 1/M: Xe があると ECP がずれ、1/M の外挿もそこを指す。予測から外れると ECP_DEV ----
{
  const CM = 700;
  // 1/M で臨界に近づく(運転員の手順): 基準をとり、外挿した臨界位置までの残りの半分ずつ引き、落ち着いてから記録
  function approach(sim, label) {
    const st0 = sim.getState();
    let prevPred = null, steps = 0;
    for (let k = 0; k < 14; k++) {
      const s = sim.getState().startup;
      if (s.invM != null && s.invM < 0.12) break;
      const x = sim.getState().rodInsertion * CM;
      const dx = s.predCm == null ? 50 : Math.max(5, 0.5 * (x - s.predCm));
      sim.commandRods((x - dx) / CM, 'ALL');
      for (let w = 0; w < 900; w++) { sim.step(1, 1); const q = sim.getState(); if (!q.rodBlock && Math.abs(q.rodTarget - q.rodInsertion) < 1e-6 && w > 30) break; if (q.rodBlock && Math.abs(q.rodTarget - q.rodInsertion) > 1e-6) sim.holdRods(); }
      for (let w = 0; w < 300; w++) sim.step(1, 1);   // 計数が落ち着くまで(計数時間 100 秒の 3 回)
      if (!sim.startupRecord()) break;
      steps++;
    }
    return { st: sim.getState().startup, steps };
  }
  function prep(xe) {
    const sim = E.createSimulator('rbmk1000', 'cold_shutdown');
    sim.xenon = xe; sim.setPumpsRunning(4); sim.setCountTime(100); sim.setStartupMode(true);   // 手順: 物理起動「入」
    for (let i = 0; i < 400; i++) sim.step(1, 1);
    return sim;
  }
  const a = prep(0); a.startupRef(); const ra = approach(a, 'Xe 0');
  const b = prep(1.0); b.startupRef(); const rb = approach(b, 'Xe 1');
  ok(rb.st.ecpRefCm < ra.st.ecpRefCm - 50, 'Xe があると ECP がずれる(Xe 0: ' + ra.st.ecpRefCm.toFixed(0) + ' cm、Xe 1.0: ' + rb.st.ecpRefCm.toFixed(0) + ' cm。挿入の長さ)');
  ok(ra.st.predCm != null && Math.abs(ra.st.predCm - ra.st.ecpRefCm) < 25, '1/M の外挿が ECP を指す(Xe 0: 外挿 ' + (ra.st.predCm || 0).toFixed(0) + ' cm、ECP ' + ra.st.ecpRefCm.toFixed(0) + ' cm、1/M ' + (ra.st.invM || 0).toFixed(3) + '、' + ra.steps + ' 回記録)');
  ok(rb.st.predCm != null && Math.abs(rb.st.predCm - rb.st.ecpRefCm) < 25, '1/M の外挿が ずれた ECP を指す(Xe 1.0: 外挿 ' + (rb.st.predCm || 0).toFixed(0) + ' cm、ECP ' + rb.st.ecpRefCm.toFixed(0) + ' cm、1/M ' + (rb.st.invM || 0).toFixed(3) + '、' + rb.steps + ' 回記録)');
  ok(!ra.st.dev && !rb.st.dev && !a.getState().alarms.some(x => x.id === 'ECP_DEV'), '予測どおりなら ECP 偏差は出ない');
  // 基準をとってから 6 時間止めたまま: Xe が減って(半減期 9.1 時間)臨界が早くなる → 1/M の外挿が帯の外 → ECP_DEV
  const c = prep(1.0); c.startupRef(); const ref = c.getState().startup;
  for (let i = 0; i < 6 * 360; i++) c.step(10, 1);
  const rc = approach(c, 'Xe 減衰');
  const al = c.getState().alarms.some(x => x.id === 'ECP_DEV');
  ok(rc.st.dev && al && rc.st.predCm > ref.bandCm[0], '基準の後に Xe が減ると ECP 偏差(基準の ECP ' + ref.ecpRefCm.toFixed(0) + ' cm、帯 ' + ref.bandCm[0].toFixed(0) + '〜' + ref.bandCm[1].toFixed(0) + ' cm、1/M の外挿 ' + (rc.st.predCm || 0).toFixed(0) + ' cm、今の ECP ' + rc.st.ecpNowCm.toFixed(0) + ' cm、Xe ' + c.xenon.toFixed(2) + ')');
}

// ---- 保持点と自動の許可 ----
{
  const sim = E.createSimulator('rbmk1000', 'cold_shutdown'); ok(!sim.getState().startup.on, '冷態停止では物理起動は切で始まる'); sim.setStartupMode(true); sim.setPumpsRunning(4); for (let i = 0; i < 400; i++) sim.step(1, 1);
  sim.commandRods(0.70, 'ALL');
  let holdAt = null, holdLv = null, released = null;
  for (let t = 0; t < 1500 && released == null; t++) {
    sim.step(1, 1); const s = sim.getState();
    if (holdAt == null && s.rodBlockWhy.indexOf('HOLD') >= 0) { holdAt = t; holdLv = s.startup.hold.level; }
    if (holdAt != null && !s.startup.hold.active) released = t;
    if (s.rodBlock) sim.holdRods();
  }
  ok(holdAt != null, '桁を越えると保持点で引抜阻止(' + (holdLv != null ? holdLv.toExponential(0) : '—') + ' で ' + holdAt + ' 秒)');
  ok(released != null && released - holdAt >= 30, '周期が 30 秒落ち着くと保持が解ける(' + (released - holdAt) + ' 秒後)');
  ok(!sim.autoPermit(), '中性子束 4% より下では制御棒の自動を入れられない');
  const r = E.createSimulator('rbmk1000', 'rated'); r.step(5, 1);
  ok(r.autoPermit() && !r.getState().startup.on, '定格では自動を入れられる・物理起動は切');
}

// ---- 局所中性子束(8 領域)と局所自動制御 ----
{
  const r = E.createSimulator('rbmk1000', 'rated');
  for (let i = 0; i < 120; i++) r.step(1, 1);
  let L = r.getState().local;
  ok(L && L.ok && L.rel.length === 8 && L.ao < 0, '定格で 8 領域の指示があり、棒が上から入っているので下部が高い(軸方向 ' + L.ao.toFixed(1) + '%)');
  r.setLar(false);                                         // 定格の初期状態は局所自動 入。偏りを見るため切る
  r.rodTargets.A = 0.57; r.rodTargets.B = 0.63;           // A 群を引き B 群を入れる(全体はほぼ同じ)
  r.step(1, 1); const lag0 = r.getState().local.radDev;
  for (let i = 0; i < 299; i++) r.step(1, 1);
  L = r.getState().local;
  ok(lag0 < 0.5 && L.radDev > 2, '検出器は遅れて読む(1 秒後 ' + lag0.toFixed(2) + '%・5 分後 ' + L.radDev.toFixed(2) + '%)。A 群の象限 I・III が高い: ' + L.rel.slice(0, 4).map(v => v.toFixed(1)).join(' '));
  r.setLar(true);
  for (let i = 0; i < 600; i++) r.step(1, 1);
  const L2 = r.getState().local;
  ok(L2.act && L2.radDev < 0.5 && L2.trim[0] < 0 && L2.trim[1] > 0, '局所自動制御が偏りを打ち消す(10 分後 ' + L2.radDev.toFixed(2) + '%、局所棒 ' + L2.trim.map(v => v.toFixed(1)).join(' ') + '%)');
  const c = E.createSimulator('rbmk1000', 'cold_shutdown'); c.setLar(true);
  for (let i = 0; i < 60; i++) c.step(1, 1);
  const Lc = c.getState().local;
  ok(!Lc.act && !Lc.ok && Lc.trim.every(v => v === 0), '冷態(中性子束 10% 未満)では局所自動は働かず、検出器に信号が無い');
}

// ---- 局所の Xe 振動 ----
{
  const q = E.createSimulator('rbmk1000', 'rated');
  const L0 = (q.step(1, 1), q.getState().local);
  for (let i = 0; i < 24 * 360; i++) q.step(10, 1);
  const L1 = q.getState().local;
  ok(Math.abs(L1.ao - L0.ao) < 0.5 && L1.radDev < 0.2, '定格でそのままなら領域の Xe は釣り合っていて形は変わらない(24 時間: 軸方向 ' + L0.ao.toFixed(1) + ' → ' + L1.ao.toFixed(1) + '%、径方向 ' + L1.radDev.toFixed(2) + '%)');
  // 領域の Xe に偏りを入れる(炉全体の Xe は同じ)→ 形の振動を見る
  const run = (lar, kick) => {
    const s = E.createSimulator('rbmk1000', 'rated'); s.setLar(lar); s.step(1, 1);
    const X = s.lfd.X; for (let i = 0; i < 8; i++) X[i] += kick[i];
    const rad = [], ao = [];
    for (let h = 0; h < 96; h++) { for (let k = 0; k < 360; k++) s.step(10, 1); const L = s.getState().local; rad.push(L.radDev); ao.push(L.ao); }
    return { rad, ao, n: s.n };
  };
  const kr = [0.05, -0.05, 0.05, -0.05, 0.05, -0.05, 0.05, -0.05], ka = [0.05, 0.05, 0.05, 0.05, -0.05, -0.05, -0.05, -0.05];
  const off = run(false, kr), on = run(true, kr), ax = run(true, ka);
  const mx = (a, i, j) => Math.max(...a.slice(i, j)), w = (a, i, j) => Math.max(...a.slice(i, j)) - Math.min(...a.slice(i, j));
  ok(mx(off.rad, 72, 96) > mx(off.rad, 0, 24), '局所自動 切: 径方向の Xe 振動が定格でゆっくり育つ(1 日目の最大 ' + mx(off.rad, 0, 24).toFixed(2) + '% → 4 日目 ' + mx(off.rad, 72, 96).toFixed(2) + '%)');
  ok(mx(on.rad, 6, 96) < 0.2, '局所自動 入: 径方向の振動を抑える(7 時間目からの最大 ' + mx(on.rad, 6, 96).toFixed(2) + '%)');
  const base = -5, hi = mx(ax.ao, 0, 48) - base, lo = base - Math.min(...ax.ao.slice(0, 48));
  ok(hi > 1 && lo > 1 && w(ax.ao, 72, 96) < w(ax.ao, 0, 24) / 2, '軸方向の Xe 振動は上下に振れて減衰(1 日目の幅 ' + w(ax.ao, 0, 24).toFixed(1) + '% → 4 日目 ' + w(ax.ao, 72, 96).toFixed(1) + '%、全体の出力 ' + (ax.n * 100).toFixed(1) + '%)');
}

console.log(bad ? bad + ' 件 NG' : 'すべて ok');
process.exit(bad ? 1 : 0);
