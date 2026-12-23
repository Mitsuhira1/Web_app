/* 3号機: モードスイッチ「停止」のスクラム、逆電力、タービンの保護、給水温度(抽気)、故障と修理、初期条件 25%。node tools/test_bwr_protect.js (2026-12-23) */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/bop-common.js", "js/plants/engine-bwr.js", "js/bwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb, { filename: f }));
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) { bad++; process.exitCode = 1; } };
const mk = ic => { const sim = sb.PowerPlantSimBWR.createSimulator(ic || "rated"), b = new sb.BwrBOP.BwrBOP(sim, ic || "rated"); return { sim, b, run: (n, f) => { for (let i = 0; i < n; i++) { b.step(1, 1); if (f && f()) return i + 1; } return n; } }; };
{ const o = mk(); o.run(600); const s = o.sim.getState();
  ok(Math.abs(s.thermalFrac - 1) < 0.005 && Math.abs(s.feedTempC - 216) < 0.5 && !s.turbineTripped, "定格 10 分: 出力 100%、給水 216 ℃、保護は働かない"); }
{ const p = mk(); p.run(20); p.b.act("mode-shutdown"); p.run(3);
  ok(p.sim.scramActive, "モードスイッチ「停止」でスクラム");
  const t = p.run(60, () => p.sim.turbineTripped); ok(t > 10 && t < 45 && !p.sim.breakerClosed, "スクラムの後、逆電力で遮断器が開き、タービンが止まる (" + t + " 秒)");
  p.run(600); ok(p.sim.getState().feedTempC < 50 && p.b._tb.state.rpm < 700, "抽気が無くなり給水が冷え、回転が下がる"); }
{ const o = mk(); o.run(20); const T = []; for (const v of [.9, .8, .7]) { o.sim.setRecircSpeed(v); o.run(400); T.push(o.sim.getState().feedTempC); }
  ok(T[0] < 216 && T[1] < T[0] && T[2] < T[1] && T[2] > 185, "出力を下げると給水温度が下がる (" + T.map(x => x.toFixed(0)).join("→") + " ℃)");
  ok(Math.abs(o.b.feedTempC - o.sim.getState().feedTempC) < 0.01, "指示と炉へ入る水が同じ温度"); }
{ const o = mk(); o.run(20); o.b.act("hph-off"); const t = o.run(300, () => o.sim.scramActive); ok(t > 40 && t < 200, "高圧加熱「切」のまま何もしないと、出力が上がりスクラム (" + t + " 秒)"); }
{ const o = mk(); o.run(20); o.b.act("ehc-stop"); o.run(20); ok(o.sim.turbineTripped, "EHC 制御油の停止でタービントリップ"); }
{ const o = mk(); o.run(20); o.b._tb.state.bowed = 2.5; const t = o.run(120, () => o.sim.turbineTripped); ok(t < 120, "振動 7.1 mm/s でタービントリップ (" + t + " 秒)"); }
{ const o = mk(); o.run(20); o.b.act("sjae-stop-1"); o.b.act("sjae-stop-2"); const t = o.run(3600, () => o.sim.turbineTripped) / 60; ok(t > 25 && t < 50, "空気抽出器の全停止: 約 38 分で真空低トリップ (" + t.toFixed(0) + " 分)"); }
{ const o = mk(); o.run(20); o.b.breakEquip ? o.b.breakEquip("rfp") : o.b._applyBroken("rfp"); o.run(30); const n = o.sim._fsum("feed.capacity"); ok(n > 0, "給水ポンプの故障で容量が下がる");
  const s = o.b.serialize(); const p = mk(); p.b.restore(s); ok(p.b._rfpFault != null, "故障は保存・読込の後も残る"); p.b._healBroken("rfp"); ok(!p.sim._fsum("feed.capacity"), "修理で容量が戻る"); }
{ const o = mk("low_power"); const a = o.sim.getState(); o.run(300); const s = o.sim.getState(); ok(Math.abs(a.thermalFrac - .25) < .01 && Math.abs(s.thermalFrac - .25) < .01, "初期条件「低出力(25%)」は 25% で落ち着く (" + (s.thermalFrac * 100).toFixed(1) + "%)"); }
{ const L = o => o.b.getState().nis.aprm.map(c => (c.hh ? "H" : "") + (c.hi ? "h" : "") + (c.dn ? "d" : "") || "-").join(" "), G = (o, i, g) => { o.b.getState().nis.aprm[i].gain = g; };
  const o = mk(); o.run(20); ok(L(o) === "- - - -", "APRM の灯: 定格では全部消えている (" + L(o) + ")");
  G(o, 1, 1.12); o.run(2); ok(L(o) === "- h - -" && !o.sim.scramActive, "APRM-B だけ 112%: B の高だけ点く (" + L(o) + ")");
  G(o, 1, 1); G(o, 2, 0.01); o.run(2); ok(L(o) === "- - d -", "APRM-C だけ指示が落ちる: C のダウンスケールだけ点く (" + L(o) + ")"); G(o, 2, 1);
  G(o, 0, 1.25); o.run(60); ok(o.sim.scramActive && L(o) === "Hd d d d", "APRM-A の高高でスクラム: A の高高が残り、全部ダウンスケール (" + L(o) + ")");
  G(o, 0, 1); o.sim.resetScram(); o.run(2); ok(L(o) === "d d d d", "スクラムの復帰で高高が消える (" + L(o) + ")");
  const m = mk(); m.run(20); m.b.act("mode-startup"); m.run(5); ok(/H/.test(L(m)) && m.sim.scramActive, "起動モードでは 15% で高高 (" + L(m) + ")"); }
{ const f = dt => { const o = mk(); for (let i = 0; i < 20; i++) o.b.step(1, 1); o.sim.scram(); const r = []; for (let t = 0, k = 0; k < 2; k++) { while (t < [5, 40][k] - 1e-6) { o.b.step(dt, 1); t += dt; } r.push(o.sim.n * 100); } return r; };
  const a = f(1), b = f(0.02); ok(b[0] > 4 && b[0] < 7 && b[1] > 1 && b[1] < 3 && Math.abs(a[0] - b[0]) < 0.1, "スクラム後の出力は刻みによらず遅発中性子でゆっくり下がる (5 秒 " + b[0].toFixed(1) + "%、40 秒 " + b[1].toFixed(1) + "%)"); }
console.log(bad ? bad + " 件 不合格" : "all ok");
