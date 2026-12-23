/* 2号機: 余熱除去で低温停止まで冷える計算の試験 (約 30 秒)。node tools/test_pwr_rhr.js
 * 除熱は一次系と補機冷却水の温度差に比例し、降温は 1 時間 50 ℃ までに絞られる。前は温度を直に引き下げていて、水位と圧力が乱れ、120〜148 ℃ で止まっていた */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/plants/engine-pwr.js", "js/pwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb, { filename: f }));
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const mk = ic => new sb.PwrBOP.PwrBOP(sb.PowerPlantSimPWR.createSimulator(ic), ic), run = (b, n) => { for (let i = 0; i < n; i++) b.step(1, 1); };

// 崩壊熱: ANS-5.1 の公称値 (%) に合う
{ const s = mk("rated").sim, f = [0.03049, 0.01896, 0.01205, 0.00427, 0.00423]; ok(s.decay.length === 5 && s.decay.every((v, i) => Math.abs(v - f[i]) < 1e-6) && Math.abs(f.reduce((a, x) => a + x, 0) - 0.07) < 1e-9, "崩壊熱の群の合計は 7.0 %");
  const src = fs.readFileSync(path.join(BASE, "js/plants/engine-pwr.js"), "utf8"), G = Function("return " + src.match(/DECAY_GROUPS = (\[[\s\S]*?\n  \]);/)[1])(), at = t => 100 * G.reduce((a, g) => a + g.frac * Math.exp(-g.lambda * t), 0);
  ok([[10, 4.95], [100, 3.3], [1000, 1.98], [3600, 1.4], [10000, 1.0], [86400, 0.52], [864000, 0.22]].every(x => Math.abs(at(x[0]) / x[1] - 1) < 0.06), "崩壊熱: 1 時間後 " + at(3600).toFixed(2) + " %、1 日後 " + at(86400).toFixed(2) + " %"); }

// 起動の条件
const b = mk("rated"), s = b.sim; s.az5(); run(b, 300); s.boronPpm = 1500;
ok(/200℃/.test(b.act("rhr-start")) && !s.rhrCmd, "平均温度 " + s.tAvgC.toFixed(0) + " ℃ では起動できない");
s.tAvgC = 190; s.fuelTempC = 194; s.sgPressureMPa = 1.25; s.primaryPressureMPa = 3.4; s.setHeaterMan(0); s.siAutoDone = true; b.act("acc-close"); b.act("smfp-start"); s.stopMfw(0); s.stopMfw(1);
ok(/2\.8 MPa/.test(b.act("rhr-start")) && !s.rhrCmd, "一次圧力 3.4 MPa では起動できない");
s.primaryPressureMPa = 2.6; ok(b.act("rhr-start") === true && s.rhrCmd, "190 ℃・2.6 MPa で起動できる");

// 60 ℃ まで冷やす。圧力はスプレイとヒータで 2.4〜2.7 MPa に保つ
const H = []; let t = 0, mx = 0, lo = 1, hi = 0, pj = 0, t93 = 0, t60 = 0;
while (t < 6 * 3600 && !t60) {
  const p0 = s.primaryPressureMPa; b.step(1, 1); t++; pj = Math.max(pj, Math.abs(s.primaryPressureMPa - p0));
  const p = s.primaryPressureMPa; if (p > 2.7) s.setSprayMan(1); else if (p < 2.55) s.setSprayMan(0); s.setHeaterMan(p < 2.4 ? 1 : p > 2.55 ? 0 : s.htrMan || 0);
  if (t % 60 === 0) { H.push(s.tAvgC); if (H.length > 60) mx = Math.max(mx, H[H.length - 61] - s.tAvgC); }
  lo = Math.min(lo, s.pressurizerLevelFrac); hi = Math.max(hi, s.pressurizerLevelFrac);
  if (!t93 && s.tAvgC <= 93) t93 = t; if (s.tAvgC < 80 && s.pumpsCommanded > 1) { b.loopRcpOn = [true, false, false, false]; s.setPumpsRunning(1); } if (s.tAvgC <= 60) t60 = t;
}
ok(t93 > 0 && t93 < 3 * 3600, "低温停止 (93 ℃) まで " + (t93 / 3600).toFixed(1) + " 時間"); ok(t60 > 0, "60 ℃ まで " + (t60 / 3600).toFixed(1) + " 時間");
ok(mx > 40 && mx < 55, "降温は最大で 1 時間 " + mx.toFixed(1) + " ℃ (制限 55 ℃)"); ok(lo > 0.4 && hi < 0.65, "加圧器水位 " + (lo * 100).toFixed(0) + "〜" + (hi * 100).toFixed(0) + " %"); ok(pj < 0.05, "一次圧力が跳ねない (1 秒に最大 " + pj.toFixed(3) + " MPa)");
const g = s.getState(); ok(Math.abs(g.rhrMW / (1.06 * (s.tAvgC - b.safe.ccwTempC)) - 1) < 0.1 && g.rhrOutletC < s.tAvgC && g.rhrOutletC > b.safe.ccwTempC, "除熱 " + g.rhrMW.toFixed(0) + " MW は温度差に比例、出口 " + g.rhrOutletC.toFixed(0) + " ℃");
ok(Math.abs(g.sgWaterC - s.tAvgC) < 5, "SG 二次側の水も一緒に冷える (" + g.sgWaterC.toFixed(0) + " ℃)"); ok(g.reactivity.totalPcm < -1000, "未臨界 (" + g.reactivity.totalPcm.toFixed(0) + " pcm)");

// 保存して読み込んでも続く / 補機冷却水が止まると冷えない / 圧力が上がると自動で止まる
const sv = b.serialize(), c = mk("rated"); c.restore(sv); run(b, 600); run(c, 600); ok(Math.abs(b.sim.tAvgC - c.sim.tAvgC) < 0.05 && c.sim.rhrCmd, "保存を読み込んでも同じ (" + b.sim.tAvgC.toFixed(2) + " / " + c.sim.tAvgC.toFixed(2) + " ℃)");
const T0 = c.sim.tAvgC; c.safe.ccw.forEach(p => { p.run = false; }); run(c, 900); ok(c.sim.rhrMW === 0 && c.sim.tAvgC > T0, "補機冷却水が止まると冷えない (" + T0.toFixed(1) + " → " + c.sim.tAvgC.toFixed(1) + " ℃)");
b.sim.primaryPressureMPa = 4.9; run(b, 2); ok(!b.sim.rhrCmd && b.msgs.some(m => /4\.7 MPa/.test(m.msg)), "一次圧力 4.7 MPa を超えると自動で止まる");
// 2026-12-22 より前の保存
{ const o = JSON.parse(mk("rated").serialize()); ["sgLinked", "sgSubK", "rhrV", "rhrMW", "rhrRate"].forEach(k => { delete o.core[k]; }); o.core.decay = [0.022, 0.020, 0.010, 0.010, 0.008]; const d = mk("cold_shutdown"); d.restore(JSON.stringify(o)); run(d, 120); const x = d.sim.getState(); ok(d.sim.sgLinked && Math.abs(x.powerFrac - 1) < 0.01 && Math.abs(d.sim.decay[4] - 0.00423) < 1e-5, "前の形の保存も定格のまま (" + (x.powerFrac * 100).toFixed(1) + " %)"); }
console.log(ng ? ng + " 件 NG" : "全部合格"); process.exit(ng ? 1 : 0);
