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
console.log(bad ? bad + ' 件 NG' : 'すべて ok');
process.exit(bad ? 1 : 0);
