// 5号機 CANDU 6: 燃焼 (約 0.4 mk/全出力日) と運転中燃料交換 (1 日 2 チャネル) の釣り合い
globalThis.window = globalThis;
const P = __dirname + '/../js/';
globalThis.PPSFaults = require(P + 'plants/faults.js');
const C = require(P + 'plants/engine-candu6.js');
let ok = 0, ng = 0;
function check(c, m) { if (c) { ok++; console.log('ok  ' + m); } else { ng++; console.log('NG  ' + m); } }
function run(sim, sec) { for (let t = 0; t < sec; t += 10) sim.step(10, 1); }
const a = C.createSimulator('rated');
run(a, 3 * 86400);
const sa = a.getState();
const fm = a.events.filter(e => e.code === 'FM_END').length;
check(fm >= 5 && fm <= 7, '3 日で燃料交換 ' + fm + ' チャネル');
check(Math.abs(a.burnMk) < 0.3, '燃焼と燃料交換が釣り合う (残り ' + a.burnMk.toFixed(3) + ' mk)');
check(sa.elecMW > 700, '出力を保つ ' + sa.elecMW.toFixed(0) + ' MWe');
const b = C.createSimulator('rated');
b.step(1, 1); b.fmT = -1e9;   // 燃料交換機 停止
run(b, 3 * 86400);
check(b.burnMk > 1.1, '燃料交換しないと 3 日で ' + b.burnMk.toFixed(2) + ' mk 失う');
check(b.lzc < a.lzc - 0.1, '液体ゾーン水位が下がって補う (' + (a.lzc * 100).toFixed(0) + '% → ' + (b.lzc * 100).toFixed(0) + '%)');
console.log(ng ? 'NG ' + ng : 'all ok (' + ok + ')');
process.exit(ng ? 1 : 0);
