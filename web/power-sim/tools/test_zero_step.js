/* 4〜10号機・2・3号機: 時間が 0 秒しか進まない計算(同じ瞬間に続けて押した時・一時停止)でも、値が NaN にならない。7号機は遮断器の速い切・入も。node tools/test_zero_step.js
 * 7号機で、遮断器を速く切・入すると在庫量の速さを 0 で割り、出力・温度・圧力が全部 NaN になった(2026-12-26) */
"use strict";
globalThis.window = globalThis; globalThis.PPSFaults = require("../js/plants/faults.js"); globalThis.PPValves = require("../js/plants/pipe-valves.js");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const bad = s => { const o = []; (function w(x, p, d) { for (const k in x) { const v = x[k]; if (typeof v === "number" && v !== v) o.push(p + k); else if (v && typeof v === "object" && d < 3 && !/sim|parent/.test(k)) w(v, p + k + ".", d + 1); } })(s, "", 0); return o; };
for (const u of ["pwr", "bwr", "steam", "gtcc", "hydro", "bn800", "candu6", "vver1200", "gthtr300"]) {
  const E = require("../js/plants/engine-" + u + ".js"), f = Object.keys(E).find(k => /^create.*Simulator$/.test(k)), s = E[f]();
  for (let i = 0; i < 20; i++) s.step(0.5, 1); s.step(0, 1); s.step(0.5, 0); for (let i = 0; i < 200; i++) s.step(0.5, 1);
  const b = bad(s); ok(!b.length, u + " 0 秒の計算の後も NaN なし " + b.slice(0, 6).join(" "));
}
{ const s = require("../js/plants/engine-gthtr300.js").createSimulator("rated"); s.syncOn = true; for (let i = 0; i < 20; i++) s.step(0.05, 1);
  for (let k = 0; k < 20; k++) { s.breaker(k % 2 === 1); s.step(0, 1); if (k % 3 === 0) s.step(0.017, 1); } for (let i = 0; i < 2400; i++) s.step(0.5, 1);
  const b = bad(s); ok(!b.length && s.brk && !s.scram, "gthtr300 遮断器 10 往復の後 NaN なし、並列のまま " + (s.n * 100).toFixed(0) + " % " + s.elec.toFixed(0) + " MW " + b.slice(0, 4)); }
console.log(ng ? ng + " 件 NG" : "全部 ok"); process.exit(ng ? 1 : 0);
