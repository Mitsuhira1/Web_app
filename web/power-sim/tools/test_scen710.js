// 7〜10号機の訓練シナリオ: 何もしないと目標に届かない (または自動で済む基本の物) こと、適切な操作で成功することを確かめる
globalThis.window = globalThis;
const P = __dirname + '/../js/';
globalThis.PPSFaults = require(P + 'plants/faults.js');
const E = { bn800: ['engine-bn800.js', 'PowerPlantSimBN800'], candu6: ['engine-candu6.js', 'PowerPlantSimCANDU6'], vver1200: ['engine-vver1200.js', 'PowerPlantSimVVER1200'], gthtr300: ['engine-gthtr300.js', 'PowerPlantSimGTHTR'] };
for (const k in E) globalThis[E[k][1]] = require(P + 'plants/' + E[k][0]);
require(P + 'motor-bus.js').install();
const SC = require(P + 'scenario.js'), fs = require('fs');
function go(file, ops) {
  const def = JSON.parse(fs.readFileSync(__dirname + '/../scenarios/' + file + '.json'));
  const plant = def.plants[0], sim = globalThis[E[plant][1]].createSimulator(def.initial.ic);
  const r = SC.create(def, { plant, sim, seed: 1, diff: 0 });
  if (r.status !== 'running') return 'unsupported';
  for (let t = 0.5; r.status === 'running' && t < def.maxSimSec + 5; t += 0.5) { sim.step(0.5, 1); r.tick(0.5); if (ops) ops(sim, r, t); }
  return r.result ? r.result.result : r.status;
}
const cases = [
  ['bn800.gcn1-trip', null, 'success'],
  ['bn800.sg-leak', null, 'fail'],
  ['bn800.sg-leak', (s) => { if (s.getState().alarms.SG_H2 && !s._d) { s._d = 1; s.sgIsolate(1); s.setLoad(560); } }, 'success'],
  ['candu6.htp-trip', null, 'success'],
  ['candu6.feed-pump-trip', null, 'timeout'],
  ['candu6.feed-pump-trip', (s, r, t) => { if (t === 55) s.setFeedPumps(s.feedPumps + 1); }, 'success'],
  ['vver1200.gcn-trip', null, 'success'],
  ['vver1200.boron-dilution', null, 'timeout'],
  ['vver1200.boron-dilution', (s, r, t) => { if (t === 400) { s.setMakeup('borate', 0.0003); r.action('call:setMakeup:borate,0.0003'); } }, 'success'],
  ['gthtr300.precool-fan-loss', null, 'timeout'],
  ['gthtr300.precool-fan-loss', (s, r, t) => { if (t === 60) s.setLoad(150); }, 'success']
];
let bad = 0;
for (const [f, op, want] of cases) { const got = go(f, op); const ok = got === want; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + f + (op ? ' (操作あり)' : ' (操作なし)') + ': ' + got); }
if (bad) process.exit(1);
