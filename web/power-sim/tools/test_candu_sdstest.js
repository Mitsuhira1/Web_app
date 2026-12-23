// 5号機: 停止系の運転中の試験(チャネル D〜J、停止棒の部分落下)。node tools/test_candu_sdstest.js
"use strict";
const E = require("../js/plants/engine-candu6.js"); let ng = 0; const ok = (c, t) => { console.log((c ? "ok " : "NG ") + t); if (!c) ng++; };
const mk = ic => { const s = E.createSimulator(ic || "rated"); s.run = (t, f) => { for (let i = 0; i < t * 10; i++) { s.step(.1, 1); if (f && f(s)) return true; } return !f; }; return s; };
let s = mk(); s.run(60); const n0 = s.n;
for (const [sys, L] of [[1, "DEF"], [2, "GHJ"]]) for (let k = 0; k < 3; k++) { s.testChannel(sys, k); s.run(20); const on = s["ch" + sys].map(x => +x).join(""); s.testChannel(sys, k); s.run(5);
  ok(on === [0, 1, 2].map(i => +(i === k)).join("") && !s["ch" + sys].some(Boolean) && !s.sds1Tripped && !s.sds2Tripped, `${L[k]} 試験: そのチャネルだけ作動し、終わると戻る。停止しない`); }
s.testChannel(1, 0); s.run(1); s.testChannel(1, 1); s.run(3); ok(s.sds1Tripped && !s.sds2Tripped && s.sds1 > .99 && s.sds1Cause === "チャネル 試験", "D の試験中に E も押すと 2 out of 3 で SDS1 作動");
s = mk(); s.testChannel(2, 0); s.run(1); s.testChannel(2, 2); s.run(2); ok(s.sds2Tripped && s.sds2 > .99 && !s.sds1Tripped, "G の試験中に J も押すと SDS2 作動");
// 試験中は、残り 1 チャネルで落ちる(少し早い)。ふだんは設定値のまま
const at = t => { const x = mk(); x.run(5); if (t >= 0) { x.testChannel(1, t); x.run(1); } let v = null; for (let p = 87 - .6; p < 87.6; p += .02) { x.tMod = p; x._protect(.1); if (x.sds1Tripped) { v = p; break; } } return v; };
const a = at(-1), b = at(0), c = at(2); ok(Math.abs(a - 87.01) < .05 && b < a - .1 && Math.abs(c - a) < .05, `減速材 温度 高 87 ℃: ふだん ${a.toFixed(2)}、D 試験中 ${b.toFixed(2)}、F 試験中 ${c.toFixed(2)} ℃`);
// 停止棒 28 本を 1 本ずつ
s = mk(); s.run(30); let mx = 0, lo = 9, hi = 0, T = 0; for (let i = 0; i < 28; i++) { s.testRod(); const t0 = s.t; s.run(60, q => { mx = Math.max(mx, q.rodPos); lo = Math.min(lo, q.n); hi = Math.max(hi, q.n); return !q.rodDrop && q.rodPos === 0; }); T = s.t - t0; if (s.rodSel !== i + 1) ng++; s.selectRod(1); }
ok(s.rodSel === 1 && Math.abs(mx - .1) < .001 && T > 10 && T < 15 && !s.sds1Tripped && lo > .985 && hi < 1.015, `停止棒 28 本 部分落下: 最大 ${(mx * 100).toFixed(0)} %、1 本 ${T.toFixed(0)} 秒、出力 ${(lo * 100).toFixed(1)}〜${(hi * 100).toFixed(1)} %`);
s.testRod(); s.run(.1); s.selectRod(1); ok(s.rodSel === 1, "落下中は選び直せない"); s.tripSDS1("手動"); s.run(3); ok(s.sds1 > .99 && s.rodPos === 0 && s.ch1.every(Boolean), "試験中でも SDS1 は全部の棒を落とす"); s.testRod(); s.testChannel(1, 0); ok(!s.rodDrop && s.chTest1 === -1, "停止系作動中は試験できない");
s.run(600); s.resetSDS1(); s.run(1); ok(!s.sds1Tripped && !s.ch1.some(Boolean), "復帰でチャネルも戻る");
s = mk("cold"); ok(s.ch1.every(Boolean), "冷態停止は SDS1 作動のまま");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
