/* 3号機: 停止時冷却 (RHR の SDC) で低温停止まで冷える計算と、LPCI・バイパス弁・水位高 L8 の試験 (約 30 秒)。node tools/test_bwr_sdc.js
 * 前は SDC にしても炉水が冷えず、LPCI は S/P の水が減るだけで炉に入らなかった (2026-12-22) */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/bop-common.js", "js/plants/engine-bwr.js", "js/bwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb, { filename: f }));
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const mk = ic => new sb.BwrBOP.BwrBOP(sb.PowerPlantSimBWR.createSimulator(ic), ic), run = (b, n, f) => { for (let i = 0; i < n; i++) { b.step(1, 1); if (f) f(b.sim); } };
const msg = (b, re) => (b._maint.state.msgs || []).some(m => re.test(m.text));

// 1) 停止 → 圧力設定で 1.0 MPa まで → バイパス弁で 0.95 MPa 以下 → SDC で低温停止
const b = mk("rated"), s = b.sim; s.manualScram("A"); s.manualScram("B"); s.tripTurbine(); run(b, 600); s.resetScram();
ok(b.act("rhr-mode-sdc") !== true, "定格の圧力では SDC にできない");
let bpMin = 1, bpMax = 0; run(b, 300, x => { bpMin = Math.min(bpMin, x.bpvPos); bpMax = Math.max(bpMax, x.bpvPos); });
ok(bpMax - bpMin < 0.03 && bpMin > 0.02, "停止中のバイパス弁は開け閉めを繰り返さない (" + (bpMin * 100).toFixed(1) + "〜" + (bpMax * 100).toFixed(1) + " %)");
let mx = 0, t = 0; const H = [s.coolantTempC], rec = () => { t++; if (t % 60 === 0) { H.push(s.coolantTempC); if (H.length > 60) mx = Math.max(mx, H[H.length - 61] - s.coolantTempC); } };
const goal0 = s.coolantTempC; while (s.pressureSetMPa > 1.001 && t < 5 * 3600) { run(b, 30, rec); while (s.pressureSetMPa > 1.001 && s._satAt(s.pressureSetMPa).tsatC > goal0 - t * 50 / 3600) b.act("ehc-p-dn"); }
run(b, 300, rec); while (s.pressureMPa > 0.94 && t < 6 * 3600) { if (s.bpvPos < 0.35) b.act("bpv-up"); run(b, 15, rec); }
ok(s.pressureMPa <= 0.94, "圧力設定とバイパス弁で 0.95 MPa 以下まで " + (t / 3600).toFixed(1) + " 時間");
ok(b.act("rhr-mode-sdc") === true && b.act("rhr-start-1") === true, "0.95 MPa 以下で SDC にできる"); run(b, 30, rec); while (s.bpvMan >= 0) b.act("bpv-dn");
let t93 = 0, lo = 9, hi = -9; while (t < 9 * 3600 && s.coolantTempC > 60) { run(b, 60, rec); lo = Math.min(lo, s.getState().waterLevelM); hi = Math.max(hi, s.getState().waterLevelM); if (!t93 && s.coolantTempC <= 93) t93 = t; }
ok(t93 > 0 && t93 < 6 * 3600 && s.coolantTempC <= 60, "低温停止 (93 ℃) まで " + (t93 / 3600).toFixed(1) + " 時間、60 ℃ まで " + (t / 3600).toFixed(1) + " 時間");
ok(mx > 40 && mx <= 56, "降温は最大で 1 時間 " + mx.toFixed(1) + " ℃"); ok(lo > -0.45 && hi < 0.45, "水位 " + (lo * 1000).toFixed(0) + "〜" + (hi * 1000).toFixed(0) + " mm"); ok(s.pressureMPa < 0.11, "大気圧 (" + s.pressureMPa.toFixed(2) + " MPa)");
{ const g = s.getState(); ok(Math.abs(g.sdcMW / (0.67 * s.sdcV * (g.coolantTempC - s.sdcSinkC)) - 1) < 0.05 && s.sdcV <= 1, "除熱 " + g.sdcMW.toFixed(1) + " MW は炉水と補機冷却水の温度差に比例"); }

// 2) 保存と読込 / 補機冷却水の停止 / 圧力高で自動隔離
const sv = b.serialize(), c = mk("rated"); c.restore(sv); run(b, 600); run(c, 600); ok(Math.abs(b.sim.coolantTempC - c.sim.coolantTempC) < 0.05, "保存を読み込んでも同じ (" + b.sim.coolantTempC.toFixed(2) + " / " + c.sim.coolantTempC.toFixed(2) + " ℃)");
["rcw-stop-1", "rcw-stop-2"].forEach(a => c.act(a)); const T0 = c.sim.coolantTempC; run(c, 900); ok(c.sim.sdcMW === 0 && c.sim.coolantTempC > T0, "補機冷却水が止まると冷えない (" + T0.toFixed(1) + " → " + c.sim.coolantTempC.toFixed(1) + " ℃)");
b.sim.pressureMPa = 1.1; b.sim.coolantTempC = b.sim._satAt(1.1).tsatC; run(b, 2); ok(!b.sim.sdcPumps && msg(b, /停止時冷却 SDC 自動隔離 \(原子炉圧力/), "0.95 MPa を超えると自動で隔離する");

// 3) 冷態停止は 35 ℃ で落ち着く
{ const k = mk("cold_shutdown"); run(k, 7200); const x = k.sim.getState(); ok(Math.abs(x.coolantTempC - 35) < 2 && x.pressureMPa < 0.11, "冷態停止は " + x.coolantTempC.toFixed(1) + " ℃ で落ち着く"); }

// 4) LPCI は炉に入り、S/P の水が同じだけ減る。2 MPa 以上では入らない
{ const k = mk("cold_shutdown"), z = k.sim; run(k, 30); ["rhr-stop-1", "rhr-stop-2"].forEach(a => k.act(a)); k.act("rhr-mode-lpci"); k.act("rhr-start-1"); const L0 = z.getState().waterLevelTrueM, S0 = k.pcv.spLevelM; run(k, 20); const g = z.getState();
  ok(g.lpciKgS > 100 && g.waterLevelTrueM > L0 + 0.05 && k.pcv.spLevelM < S0, "LPCI 1 台 " + g.lpciKgS.toFixed(0) + " kg/s が炉に入り、水位 " + ((g.waterLevelTrueM - L0) * 1000).toFixed(0) + " mm 上昇"); }
{ const k = mk("rated"); run(k, 5); k.act("rhr-mode-lpci"); k.act("rhr-start-1"); run(k, 20); ok(k.sim.getState().lpciKgS === 0, "定格の圧力では LPCI は入らない"); }

// 5) 水位高 L8 (+0.85 m): タービンと給水ポンプが一緒に止まる。65-01 で除外の時は止まらない
{ const k = mk("rated"); run(k, 5); k.sim.setFeedValve(1); let n = 0; while (!k.sim.turbineTripped && n < 300) { run(k, 1); n++; } const g = k.sim.getState(); ok(k.sim.turbineTripped && k.sim.l8Trip && g.waterLevelM < 1.0 && msg(k, /水位高 L8/), "L8 で タービン・給水ポンプが止まる (" + n + " 秒、水位 " + (g.waterLevelM * 1000).toFixed(0) + " mm)"); run(k, 5); ok(k.sim.feedFlowKgS < 1, "給水が止まる"); }
{ const k = mk("rated"); run(k, 5); k.act("byp-l8trip-on"); k.sim.setFeedValve(1); run(k, 45); ok(!k.sim.l8Trip && k.sim.getState().waterLevelM > 0.9, "65-01 で除外すると L8 は働かない"); }

// 6) 前の形の保存
{ const o = JSON.parse(mk("rated").serialize()); ["bpvPos", "sdcV", "sdcMW", "sdcRate", "sdcPumps", "sdcSinkC", "lpciPumps", "lpciKgS", "l8SetM"].forEach(k => { delete (o.core || o.sim || o)[k]; }); const d = mk("cold_shutdown"); d.restore(JSON.stringify(o)); run(d, 120); const x = d.sim.getState(); ok(Math.abs(x.powerFrac - 1) < 0.01 && Math.abs(x.pressureMPa - 7.07) < 0.02, "前の形の保存も定格のまま (" + (x.powerFrac * 100).toFixed(1) + " %・" + x.pressureMPa.toFixed(2) + " MPa)"); }
console.log(ng ? ng + " 件 NG" : "全部合格"); process.exit(ng ? 1 : 0);
