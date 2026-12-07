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

// 1) 何もしない運転員: ポンプが止まると正のボイド係数で出力が上がり、物理の限界で失敗
{
  const { run, ev } = runRbmk(load('rbmk.mcp-trip.json'), null);
  ok(run.status === 'fail', 'MCP トリップを放置すると失敗 (' + run.status + ' ' + JSON.stringify(run.result && run.result.reason && run.result.reason.limit) + ' t=' + Math.round(run.t) + ')');
  ok(ev.some(e => e.type === 'say' && /トリップ/.test(e.text.ja)), '中央制御室の報告が出る');
  ok(ev.some(e => e.type === 'annunciate' && e.id === 'FLOW_LOW'), '警報窓の点灯が出る');
}
// 2) 正しい運転員: トリップの 5 秒後から棒を少しずつ入れて出力を 100% 以下に保つ
{
  const { run, ev } = runRbmk(load('rbmk.mcp-trip.json'), (t, sim, run) => {
    if (t >= 35 && t % 5 === 0) {
      const p = sim.getState().trueValues.powerFrac;
      if (p > 0.97) { sim.moveRods(0.01); run.action('act:rod-in'); }
    }
  });
  ok(run.status === 'success', '棒を入れて出力を抑えると成功 (' + run.status + ' t=' + Math.round(run.t) + ')');
  ok(ev.some(e => e.type === 'say' && e.readback), '操作の復唱が出る');
}
// 3) 必要な物が無い号機では始めない(足りない物を返す)
{
  const sim = PWR.createSimulator('rated');
  const run = SC.create(load('pwr.porv-stuck-open.json'), { plant: 'pwr', sim });
  ok(run.status === 'unsupported' && run.result.missing.indexOf('fault:valve.porvStuck') >= 0, 'PWR の PORV 開固着は未対応として止まる: ' + run.result.missing.join(', '));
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

// ---- 2〜6号機のシナリオ: 何もしない運転員は物理の限界で失敗し、正しい運転員は成功する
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
  let x0 = null;
  r = runPlant('pwr', 'pwr.boron-dilution.json', (t, sim, run, call) => {
    const st = sim.getState();
    if (x0 == null && run.marks.dil != null && st.powerFrac > 1.012) { x0 = t; call('setBoronMode', 'none'); }
    if (x0 != null && t % 10 === 0 && st.powerFrac > 1.0) call('moveRods', 0.003);
  });
  ok(r.run.status === 'success', 'PWR 希釈: 補給を止め棒を少し入れると成功 (' + why(r.run) + ')');
  ok(r.ev.some(e => e.readback), 'PWR 希釈: 復唱が出る');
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
// BWR 給水加熱喪失
{
  let r = runPlant('bwr', 'bwr.feed-heater-loss.json');
  ok(r.run.status === 'fail', 'BWR 給水加熱喪失を放置すると失敗 (' + why(r.run) + ')');
  r = runPlant('bwr', 'bwr.feed-heater-loss.json', (t, sim, run, call) => {
    const st = sim.getState();
    if (t > 50 && t % 10 === 0 && st.powerFrac > 1.0) call('setRecircSpeed', st.recircPumpCmd - 0.03);
  });
  ok(r.run.status === 'success', 'BWR 給水加熱喪失: 再循環流量を下げると成功 (' + why(r.run) + ')');
  ok(r.ev.filter(e => e.readback).length < r.run.actions.length, 'BWR: 続けた操作の復唱はまとめる (' + r.ev.filter(e => e.readback).length + ' 回 / 操作 ' + r.run.actions.length + ')');
}
// 汽力 給水ポンプ停止(ランバック不動作)
{
  let r = runPlant('steam', 'steam.bfp-trip-runback-fail.json');
  ok(r.run.status === 'fail' && r.run.result.reason.limit === 'mft', '汽力 ランバック不動作を放置すると MFT で失敗 (' + why(r.run) + ')');
  r = runPlant('steam', 'steam.bfp-trip-runback-fail.json', (t, sim, run, call) => { if (t === 40) call('setLoadDemandMW', 450); });
  ok(r.run.status === 'success', '汽力 すぐ負荷を 450 MW に下げると成功 (' + why(r.run) + ')');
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
console.log(bad ? bad + ' 件 NG' : 'すべて ok');
process.exit(bad ? 1 : 0);
