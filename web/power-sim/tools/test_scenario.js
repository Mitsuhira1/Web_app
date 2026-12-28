// シナリオの進め方(js/scenario.js)の試験。node tools/test_scenario.js
const fs = require('fs'), path = require('path');
const SC = require('../js/scenario.js');
const E = require('../js/engine.js'), PWR = require('../js/plants/engine-pwr.js');
const load = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '../scenarios', n), 'utf8'));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) bad++; };

// RBMK を 1 秒ずつ回す。op(t, sim, run) で運転員の操作をまねる
function runRbmk(def, op, opts = {}) {
  const sim = E.createSimulator('rbmk1000', def.initial.ic); sim.setPumpsRunning(6);
  const ev = [];
  const run = SC.create(def, { plant: 'rbmk', sim, seed: opts.seed, onEvent: (e) => ev.push(e) });
  for (let t = 0; t < (opts.sec || def.maxSimSec) && run.status === 'running'; t++) {
    if (op) op(t, sim, run);
    sim.step(1, 1); run.tick(1);
  }
  return { run, ev, sim };
}

// 0) 声は計器・トラブルの読み上げだけ(2026-12-08 ユーザーの指示「了解〇〇しますとかは要らない」)
{
  const dir = path.join(__dirname, '../scenarios'), bad = [];
  fs.readdirSync(dir).filter(f => /\.json$/.test(f) && f !== 'schema.json' && f !== 'index.json').forEach(f => {
    const txt = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/"readback"|"role": *"SS"|了解/.test(txt)) bad.push(f);
    (JSON.parse(txt).objectives || []).forEach(o => { if (o.say) bad.push(f + ' ' + o.id); });
  });
  ok(!bad.length, 'シナリオの声に了解・復唱・当直長が無い ' + bad.join(' '));
}
// 1号機の盤 (rbmk-bop.js) と一緒に回す (主循環ポンプの遮断器・АЗ-1/АЗ-5・流量低下の故障は盤の側)
function runRbmkBop(def, op, opts = {}) {
  const B = require('../js/rbmk-bop.js');
  const sim = E.createSimulator('rbmk1000', def.initial.ic), bop = B.create(sim, def.initial.ic, { malfunctions: false });
  const pumps = [1, 1, 1, 0, 1, 1, 1, 0]; bop.act('sc-auto');
  const ev = [];
  const run = SC.create(def, { plant: 'rbmk', sim, seed: opts.seed, onEvent: (e) => ev.push(e) });
  for (let t = 0; t < (opts.sec || def.maxSimSec) && run.status === 'running'; t++) {
    if (op) op(t, sim, run, bop, pumps);
    bop.step(1, pumps); bop.rodAuto(1); sim.step(1, 1); run.tick(1);
  }
  return { run, ev, sim, bop };
}
// 1) 何もしない運転員: 1 台目は АЗ-1 が受け止めるが、同じループの 2 台目の流量が下がって АЗ-5 になり失敗
{
  const { run, ev } = runRbmkBop(load('rbmk.mcp-trip.json'), null);
  ok(run.status === 'fail' && run.result.reason && run.result.reason.limit === 'az5', 'MCP トリップ後に流量低下を放置すると АЗ-5 で失敗 (' + run.status + ' ' + JSON.stringify(run.result && run.result.reason && run.result.reason.limit) + ' t=' + Math.round(run.t) + ')');
  ok(ev.some(e => e.type === 'say' && /トリップ/.test(e.text.ja)), '中央制御室の報告が出る');
  ok(ev.some(e => e.type === 'say' && /流量 低下中/.test(e.text.ja)), '2 台目の流量低下を読み上げる');
  ok(ev.some(e => e.type === 'annunciate' && e.id === 'FLOW_LOW'), '警報窓の点灯が出る');
}
// 2) 正しい運転員: 流量の下がり始めに予備ポンプ (P-4) を起動し、出口弁を開ける
{
  let seen = -1;
  const { run, ev } = runRbmkBop(load('rbmk.mcp-trip.json'), (t, sim, run, bop, pumps) => {
    const g = run.ad.signals(sim, {});
    if (seen < 0 && g['mcp.flowMin'] < 0.9) seen = t;
    if (seen >= 0 && t === seen + 10) { pumps[3] = 1; run.action('pump:on:4'); }
    if (seen >= 0 && t === seen + 15) { bop.act('mcp-out-open-4'); run.action('act:mcp-out-open-4'); }
  });
  ok(run.status === 'success', '予備ポンプを起動すると成功 (' + run.status + ' t=' + Math.round(run.t) + ')');
  ok(ev.filter(e => e.type === 'say').every(e => e.role === 'RO' && !/了解/.test(e.text.ja)), '声は運転員の読み上げだけ(操作への返事・了解は無い)');
}
// 2b) AZ-5 を押すと、押した事への返事でなく炉の状態(全制御棒 挿入中)を読み上げる
{
  const { ev } = runRbmkBop(load('rbmk.mcp-trip.json'), (t, sim, run) => { if (t === 40) { sim.az5(); run.action('act:az5'); } }, { sec: 60 });
  ok(ev.filter(e => e.type === 'say' && /AZ-5/.test(e.text.ja)).length === 1, 'AZ-5 の作動を 1 回読み上げる');
}
// 3) 必要な物が無い号機では始めない(足りない物を返す)
{
  const sim = require('../js/plants/engine-bwr.js').createSimulator('rated');
  const run = SC.create(Object.assign(load('pwr.porv-stuck-open.json'), { plants: ['bwr'] }), { plant: 'bwr', sim });
  ok(run.status === 'unsupported' && run.result.missing.indexOf('fault:valve.porvStuck') >= 0, '故障の無い号機では未対応として止まる: ' + run.result.missing.join(', '));
}
// 4) 訓練モード: 同じ seed なら同じ故障が同じ時刻に入る
{
  const def = load('common.training-random.json');
  const a = runRbmk(def, null, { seed: 7, sec: 2400 }), b = runRbmk(def, null, { seed: 7, sec: 2400 });
  const fa = a.ev.filter(e => e.type === 'fault').map(e => Math.round(e.t) + ':' + e.spec.type), fb = b.ev.filter(e => e.type === 'fault').map(e => Math.round(e.t) + ':' + e.spec.type);
  ok(fa.length >= 2, '訓練モードで故障が入る: ' + fa.join(' '));
  ok(JSON.stringify(fa) === JSON.stringify(fb), '同じ seed で同じ順番');
}
// 5) 条件の式: for(続いた時間)・dev(計器の食い違い)・rate(変化の速さ)
{
  const sim = E.createSimulator('rbmk1000', 'rated'); sim.setPumpsRunning(6);
  const def = { schema: 'pps-scenario/1', id: 't', initial: { ic: 'rated' }, timeline: [
    { id: 'drift', at: 10, do: [{ fault: { type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.002 } }] },
    { id: 'seen', when: { dev: ['rcs.pressureMPa', 'ind.rcs.pressureMPa'], op: '>', value: 0.1, for: 5 }, do: [{ mark: 'disagree' }] }] };
  const run = SC.create(def, { plant: 'rbmk', sim });
  for (let t = 0; t < 120; t++) { sim.step(1, 1); run.tick(1); }
  ok(run.marks.disagree > 60 && run.marks.disagree < 80, '圧力計のドリフトを、本当の値との食い違い 0.1 MPa が 5 秒続いた所で捉える (t=' + Math.round(run.marks.disagree) + ')');
}

// ---- 2・3・8〜10号機のシナリオ: 何もしない運転員は物理の限界で失敗し、正しい運転員は成功する
const MK = { pwr: () => PWR.createSimulator('rated'), bwr: () => require('../js/plants/engine-bwr.js').createSimulator('rated'),
  steam: () => require('../js/plants/engine-steam.js').createSteamSimulator('rated'), gtcc: () => require('../js/plants/engine-gtcc.js').createSimulator('rated') };
function runPlant(plant, file, op) {
  const def = load(file), sim = MK[plant](), ev = [];
  const run = SC.create(def, { plant, sim, onEvent: (e) => ev.push(e) });
  // 画面の操作と同じく、運転員の操作は関数を呼び、call:<関数>:<値> で記録する
  const call = (name, ...args) => { sim[name](...args); run.action('call:' + name + (args.length ? ':' + args.map(a => typeof a === 'number' ? +a.toFixed(3) : String(a)).join(',') : '')); };
  for (let t = 0; t < def.maxSimSec && run.status === 'running'; t++) { if (op) op(t, sim, run, call); sim.step(1, 1); run.tick(1); }
  return { run, ev, sim };
}
const why = (r) => r.status + (r.result && r.result.reason && r.result.reason.limit ? ' ' + r.result.reason.limit : '') + ' t=' + Math.round(r.t);
const says = (ev) => ev.filter(e => e.type === 'say').length;
// PWR ホウ素希釈
{
  let r = runPlant('pwr', 'pwr.boron-dilution.json');
  ok(r.run.status === 'fail', 'PWR 希釈を放置すると失敗 (' + why(r.run) + ')');
  ok(r.ev.some(e => e.type === 'say' && /102%/.test(e.text.ja)), 'PWR 希釈: 出力の読み上げが出る');
  let x0 = null;
  r = runPlant('pwr', 'pwr.boron-dilution.json', (t, sim, run, call) => {
    const st = sim.getState();
    if (x0 == null && run.marks.dil != null && st.powerFrac > 1.012) { x0 = t; call('setBoronMode', 'none'); }
    if (x0 != null && t % 10 === 0 && st.powerFrac > 1.0) call('moveRods', 0.003);
  });
  ok(r.run.status === 'success', 'PWR 希釈: 補給を止め棒を少し入れると成功 (' + why(r.run) + ')');
}
// PWR 主給水ポンプ停止
{
  let r = runPlant('pwr', 'pwr.mfw-pump-trip.json');
  ok(r.run.status === 'fail', 'PWR 給水ポンプ停止を放置するとスクラムで失敗 (' + why(r.run) + ')');
  let x0 = null;
  r = runPlant('pwr', 'pwr.mfw-pump-trip.json', (t, sim, run, call) => {
    if (t === 40) { x0 = sim.getState().rodInsertion; call('setTurbineValve', 0.5); call('commandRods', x0 + 0.07); }
  });
  ok(r.run.status === 'success', 'PWR 給水ポンプ停止: タービン 50%・棒挿入で成功 (' + why(r.run) + ')');
}
// PWR 加圧器逃がし弁の開固着 (TMI 型)
{
  let r = runPlant('pwr', 'pwr.porv-stuck-open.json');
  ok(r.run.status !== 'success', 'PWR 逃がし弁 開固着: 元弁を閉じなければ成功しない (' + why(r.run) + ')');
  r = runPlant('pwr', 'pwr.porv-stuck-open.json', (t, sim, run, call) => { if (t > 400 && sim.siCmd) call('stopSafety', 'si'); });
  ok(r.run.status !== 'success' && r.sim.getState().rcsVoidM3 > 40, 'PWR 逃がし弁 開固着: 安全注入を止めると沸騰する (' + why(r.run) + ')');
  r = runPlant('pwr', 'pwr.porv-stuck-open.json', (t, sim, run, call) => { if (t === 400) call('valveCmd', 'porvB1', false); });
  ok(r.run.status === 'success', 'PWR 逃がし弁 開固着: 元弁を閉じて注入を続けると成功 (' + why(r.run) + ')');
}
// BWR 給水加熱喪失
{
  let r = runPlant('bwr', 'bwr.feed-heater-loss.json');
  ok(r.run.status === 'fail', 'BWR 給水加熱喪失を放置すると失敗 (' + why(r.run) + ')');
  r = runPlant('bwr', 'bwr.feed-heater-loss.json', (t, sim, run, call) => {
    const st = sim.getState();
    if (t > 50 && t % 10 === 0 && st.powerFrac > 1.0) call('setRecircSpeed', st.recircPumpCmd - 0.03);
  });
  ok(r.run.status === 'success', 'BWR 給水加熱喪失: 再循環流量を下げると成功 (' + why(r.run) + ')');
  ok(r.ev.filter(e => e.type === 'say').length <= 2, 'BWR: 操作しても声は増えない (' + r.ev.filter(e => e.type === 'say').length + ' 回 / 操作 ' + r.run.actions.length + ')');
}
// 汽力 給水ポンプ停止(ランバック不動作)
{
  let r = runPlant('steam', 'steam.bfp-trip-runback-fail.json');
  ok(r.run.status === 'fail' && r.run.result.reason.limit === 'mft', '汽力 ランバック不動作を放置すると MFT で失敗 (' + why(r.run) + ')');
  r = runPlant('steam', 'steam.bfp-trip-runback-fail.json', (t, sim, run, call) => { if (t === 40) call('setLoadDemandMW', 450); });
  ok(r.run.status === 'fail', '汽力 負荷設定を下げるだけでは変化率が効いて MFT で失敗 (' + why(r.run) + ')');
  r = runPlant('steam', 'steam.bfp-trip-runback-fail.json', (t, sim, run, call) => { if (t === 40) call('setFuelFlow', 45); });
  ok(r.run.status === 'success', '汽力 すぐボイラマスタを手動にして燃料を下げると成功 (' + why(r.run) + ')');
  ok(r.ev.some(e => e.type === 'say' && /電動/.test(e.text.ja)), '汽力 予備ポンプ起動の報告が出る');
}
// GTCC 排気温度計の低め指示
{
  let r = runPlant('gtcc', 'gtcc.exhaust-tc-low.json');
  ok(r.run.status === 'fail' && r.run.result.reason.limit === 'hot-section', 'GTCC 熱電対の低め指示を放置すると過温度で失敗 (' + why(r.run) + ')');
  let tSpread = null;
  r = runPlant('gtcc', 'gtcc.exhaust-tc-low.json', (t, sim, run, call) => {
    if (tSpread == null && run.log.some(e => e.type === 'annunciate' && e.id === 'EXH_TC_SPREAD')) { tSpread = t; call('setLoadDemandMW', 820); }
  });
  ok(r.run.status === 'success', 'GTCC 偏差の警報で負荷を 820 MW に下げると成功 (' + why(r.run) + ', 警報 t=' + tSpread + ')');
}
// ---- 難易度(js/difficulty.js の 1〜4): 訓練のランダム故障の選び方と、審査の厳しさ
{
  const RANDOM = { 1: { everySec: [900, 1800], sev: [1, 1], sensor: false, pairChance: 0 }, 2: { everySec: [600, 1200], sev: [1, 2], sensor: false, pairChance: 0 },
    3: { everySec: [300, 900], sev: [2, 3], sensor: true, pairChance: 0.3 }, 4: { everySec: [300, 600], sev: [3, 3], sensor: true, pairChance: 1 } };
  const def = load('common.training-random.json'), pool = def.random.pool;
  for (const plant of ['pwr', 'gtcc']) for (const lv of [1, 2, 3, 4]) {
    const seen = []; let first = [];
    for (let seed = 1; seed <= 120; seed++) {
      const run = SC.create(def, { plant, sim: { faultTypes: () => [] }, seed, diff: lv, diffRandom: RANDOM[lv] });
      const sw = run.def.random.stableWhen; run.eval = (c) => c === sw; run.def.limits = [];
      run.ad = { signals: () => ({}), demand() {}, setFault() {}, caps: [] };
      const picks = []; run._do = (a) => picks.push(pool.find(p => JSON.stringify(p.do) === JSON.stringify(a)));
      run.tick(1); first.push(run._nextRandom); run.t = run._nextRandom; run.tick(0.01);
      seen.push(picks);
    }
    const flat = seen.flat(), R = RANDOM[lv];
    ok(seen.every(x => x.length >= 1) && first.every(t => t >= R.everySec[0] && t <= R.everySec[1] + 1), '難易度 ' + lv + ' ' + plant + ': 間隔 ' + R.everySec.join('〜') + ' 秒で故障が入る');
    if (!R.sensor) ok(flat.every(p => p.do[0].fault.type !== 'sensor'), '難易度 ' + lv + ' ' + plant + ': 計器の故障は出ない');
    else ok(flat.some(p => p.do[0].fault.type === 'sensor'), '難易度 ' + lv + ' ' + plant + ': 計器の故障も出る');
    if (lv <= 2) ok(flat.every(p => p.sev >= R.sev[0] && p.sev <= R.sev[1]) && seen.every(x => x.length === 1), '難易度 ' + lv + ' ' + plant + ': 重さ ' + R.sev.join('〜') + ' の物が 1 つずつ');
    if (lv === 4) ok(seen.every(x => x.length === 2 && x[0] !== x[1]), '難易度 4 ' + plant + ': いつも 2 つ同時(別の物)');
    if (lv === 3) { const n = seen.filter(x => x.length === 2).length; ok(n > 15 && n < 60, '難易度 3 ' + plant + ': 重なるのは 3 割ほど (' + n + '/120)'); }
  }
  // 審査: 限界までの余裕が 1 割小さくなる。何もしない運転員は、ふつうより早く失敗し、定格で何も起きていない時は限界を越えない
  const r0 = runPlant('pwr', 'pwr.boron-dilution.json');
  const def2 = load('pwr.boron-dilution.json'), sim2 = PWR.createSimulator('rated');
  const run2 = SC.create(def2, { plant: 'pwr', sim: sim2, strict: 0.1 });
  for (let t = 0; t < def2.maxSimSec && run2.status === 'running'; t++) { sim2.step(1, 1); run2.tick(1); }
  ok(run2.tightenedCount > 0 && run2.status === 'fail' && run2.t < r0.run.t, '審査: 希釈を放置すると、ふつう (t=' + Math.round(r0.run.t) + ') より早く失敗 (' + why(run2) + ', 縮めた限界 ' + run2.tightenedCount + ')');
  const def3 = load('common.training-random.json'); def3.random.everySec = [99999, 99999];
  for (const plant of ['pwr', 'bwr', 'steam', 'gtcc']) {
    const sim3 = MK[plant](), run3 = SC.create(def3, { plant, sim: sim3, strict: 0.1 });
    for (let t = 0; t < 600 && run3.status === 'running'; t++) { sim3.step(1, 1); run3.tick(1); }
    ok(run3.status === 'running' && !Object.values(run3.limitOn).some(Boolean), '審査 ' + plant + ': 故障の無い定格運転では限界を越えない');
  }
}
{ // BWR: 定格で制御棒を引くと、APRM 高の引抜阻止(108%)で止まり、スクラム(118%)しない。挿入はできる。手動スクラムは A・B の両方で
  const s = MK.bwr(); s.step(5, 1);
  for (let k = 0; k < 10; k++) { s.moveRods(-1 / 48); s.step(3, 1); }
  let mx = 0; for (let i = 0; i < 300; i++) { s.step(1, 1); mx = Math.max(mx, s.getState().powerFrac); }
  ok(!s.getState().scramActive && mx < 1.18, 'BWR 定格で 10 ノッチ引いてもスクラムしない(最大 ' + mx.toFixed(3) + ')');
  ok((s.events || []).some(e => /引抜阻止/.test(e.msg)), 'BWR 引抜阻止の警報が出る');
  const x0 = s.getState().rodInsertion; s.moveRods(1 / 48); s.step(10, 1);
  ok(s.getState().rodInsertion > x0, 'BWR 引抜阻止の間も挿入はできる');
  s.manualScram('A'); s.step(1, 1); ok(!s.getState().scramActive && s.getState().rpsHalfA, 'BWR 手動スクラム A だけでは片系トリップ');
  s.manualScram('B'); s.step(1, 1); ok(s.getState().scramActive, 'BWR 手動スクラム A・B の両方でスクラム');
}
// 全号機共通: 給電指令による出力降下と復帰(2026-12-29)。何もしないと目標に届かず、正しく下げて戻すと成功
{
  const def = load('common.load-follow.json');
  const mk = { pwr: () => PWR.createSimulator('rated'), bwr: () => require('../js/plants/engine-bwr.js').createSimulator('rated') };
  const op = { pwr: (t, s, r) => { if (t === 60) s.setTurbineValve(0.8); if (r.marks.up != null && !r._u) { r._u = 1; s.setTurbineValve(1); } },
               bwr: (t, s, r) => { if (t === 60) s.setRecircSpeed(0.72); if (r.marks.up != null && !r._u) { r._u = 1; s.setRecircSpeed(1); } } };
  ok(def.plants.length === 10, '負荷追従は全 10 号機で選べる');
  Object.keys(mk).forEach(k => {
    let sim = mk[k](), run = SC.create(def, { plant: k, sim, seed: 1 });
    for (let t = 0; t < 1200 && run.status === 'running'; t++) { sim.step(1, 1); run.tick(1); }
    ok(run.status === 'running' && !Object.keys(run.objDone).length, k + ' 何もしないと目標に届かない');
    sim = mk[k](); run = SC.create(def, { plant: k, sim, seed: 1 });
    for (let t = 0; t < def.maxSimSec && run.status === 'running'; t++) { op[k](t, sim, run); sim.step(1, 1); run.tick(1); }
    ok(run.status === 'success', k + ' 80% に下げて 5 分保ち、定格に戻すと成功 (' + run.status + ' t=' + Math.round(run.t) + ')');
  });
}
// 10号機 揚水: 上池の水位計が低く指示(Taum Sauk 2005 型)。放っておくと越流で失敗、揚水を止めると成功
{
  const H = require('../js/plants/engine-hydro.js'), def = load('hydro.upper-level-sensor.json');
  const go = (op) => { const sim = H.createHydroSimulator(def.initial.ic), run = SC.create(def, { plant: 'hydro', sim, seed: 1 });
    for (let t = 0; t < def.maxSimSec && run.status === 'running'; t++) { if (op) op(t, sim); sim.step(1, 1); run.tick(1); } return run; };
  let run = go(null);
  ok(run.status === 'fail' && run.result.reason && /overtop|breach/.test(run.result.reason.limit), '揚水 水位計が低いまま放っておくと越流で失敗 (' + run.status + ')');
  run = go((t, s) => { if (t === 300) s.setMode('standby'); });
  ok(run.status === 'success', '揚水 満水の前に揚水を止めると成功 (' + run.status + ' t=' + Math.round(run.t) + ')');
}
// 全号機に、その号機のみのシナリオが 1 つ以上ある(2026-12-29 ユーザーの指示「その号機のみのものを選択可」)
{
  const idx = JSON.parse(fs.readFileSync(path.join(__dirname, '../scenarios/index.json'), 'utf8')).files.map(load);
  const miss = ['rbmk', 'pwr', 'bwr', 'steam', 'gtcc', 'hydro', 'bn800', 'candu6', 'vver1200', 'gthtr300'].filter(k =>
    !idx.some(d => !/^common\./.test(d.id) && d.plants.indexOf(k) >= 0 && (d.status === 'ready' || d.status === 'ready-' + k)));
  ok(!miss.length, '全号機に専用のシナリオがある ' + miss.join(' '));
}
console.log(bad ? bad + ' 件 NG' : 'すべて ok');
process.exit(bad ? 1 : 0);
