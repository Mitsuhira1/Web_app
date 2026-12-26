/* 3号機: IC-03 (高温ゼロ出力) から OP-BWR-04 の手順 1・5 のとおりに引き抜けるか。node tools/test_bwr_hotzero.js
 * 前は IRM のレンジ切替が手動で、最初の 1 ノッチで IRM 高高スクラムになった (2026-12-26) */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), BASE = path.join(__dirname, "..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map }; sb.window = sb; sb.globalThis = sb;
["js/plants/faults.js", "js/plants/pipe-valves.js", "js/nuke-inst.js", "js/bop-common.js", "js/plants/engine-bwr.js", "js/bwr-bop.js", "js/motor-bus.js", "js/op-limits.js"].forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, f), "utf8"), sb, { filename: f }));
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const s = sb.PowerPlantSimBWR.createSimulator("hot_zero"), b = new sb.BwrBOP.BwrBOP(s, "hot_zero"), run = n => { for (let i = 0; i < n * 2; i++) b.step(0.5, 1); };
let g = 1; const pull = (n, dt) => { for (let i = 0; i < n && !s.scramActive; i++) { s.selectRodGroup(g); g = 3 - g; s.moveRods(-1 / 48); run(dt); } }, pct = () => s.n * 100;
ok(b.nis.irmAutoRange && !s.pumpFast[0] && !s.pumpFast[1] && Math.abs((1 - s.rodX) * 48 - 11) < 0.5, "IC-03: IRM レンジ 自動、RCP 低速、約 11 ノッチ");
run(120); ok(pct() > 0.05 && pct() < 0.2 && !s.scramActive, "触らなければ 0.1 % のまま (" + pct().toFixed(2) + " %)");
pull(4, 120); ok(!s.scramActive && pct() >= 5 && pct() <= 7, "A群・B群を交互に 4 回で APRM 5〜7 % (" + pct().toFixed(1) + " %)");
ok(b.act("mode-run") === true, "運転モードにできる"); pull(2, 120); ok(!s.scramActive && pct() > 8.5 && pct() < 11, "さらに 2 回で約 10 % (" + pct().toFixed(1) + " %)");
b.act("avr-on"); b.act("rate-2"); b.act("hold-600"); ok(b.act("tg-reset") === true, "TG の復帰ができる");
for (const h of [600, 1200, 1800]) { b.act("hold-" + h); run(200); } ok(b._tb.state.rpm > 1795, "1,800 rpm まで昇速");
for (let i = 0; i < 900 && !s.breakerClosed; i++) { if (Math.abs(b._tb.state.phase) < 10) b.act("brk-close"); b.step(0.2, 1); } run(120); ok(s.breakerClosed && s.electricMW > 40, "並列 (" + s.electricMW.toFixed(0) + " MWe)");
["cp-start-2", "cw-start-2", "lvl-3e", "lph-on", "hph-on", "msr-on"].forEach(n => b.act(n)); s.startFeedPump(1); run(180); pull(7, 90);
ok(s.setRecircPumpFast(0, true) && s.setRecircPumpFast(1, true) && !s.scramActive, "7 回引き抜くと、RCP を高速にできる (" + pct().toFixed(0) + " %)");
console.log(ng ? ng + " 件 NG" : "全部 ok"); process.exit(ng ? 1 : 0);
