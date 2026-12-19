/* 7号機 BN-800: 2 次系 Na 漏えい (もんじゅ 1995 型) — 火災警報 → 約 1 分後に漏えい警報、ГЦН-2 停止後のドレンで漏えいが止まる */
const P = __dirname + '/../js/';
globalThis.PPSFaults = require(P + 'plants/faults.js');
const B = require(P + 'plants/engine-bn800.js');
let ng = 0;
function check(n, ok, i) { console.log((ok ? 'ok ' : 'NG ') + n + (i ? ' (' + i + ')' : '')); if (!ok) ng++; }
const s = B.createSimulator('rated');
function run(sec) { for (let k = 0; k < sec * 2; k++) s.step(0.5); return s.getState(); }
run(30);
s.injectFault({ type: 'na.leak', target: 2, value: 0.05 });
let g = run(5);
check('漏えいの直後に火災警報', !!g.alarms.NA_FIRE && !g.alarms.NA_LEAK2);
g = run(60);
check('約 1 分後に Na 漏えい警報', !!g.alarms.NA_LEAK2);
check('ГЦН-2 運転中はドレンできない', s.loop2Drain(2) === false);
s.pump2Stop(2); g = run(120);
check('ГЦН-2 停止後はドレンできる', s.loop2Drain(2) === true);
const before = g.naLeaked2[2];
g = run(1300);
check('ドレン完了で漏えいが止まり警報が消える', g.loop2Drain[2] >= 1 && !g.alarms.NA_FIRE && !g.alarms.NA_LEAK2, '漏えい量 ' + g.naLeaked2[2].toFixed(0) + ' kg');
const after = run(300).naLeaked2[2];
check('ドレン後は漏えい量が増えない', Math.abs(after - g.naLeaked2[2]) < 1e-6 && g.naLeaked2[2] > before);
s.pump2Start(2);
check('ドレンしたループの ГЦН-2 は起動できない', !s.getState().pump2On[2]);
console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0);
