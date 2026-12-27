// 4〜7号機: 起動の保持点(js/plants/holdpoint.js)。node tools/test_holdpoint.js [号機]
"use strict";
if (!process.argv[2]) { const cp = require("child_process"); Promise.all(["bn800", "candu6", "vver1200", "gthtr300"].map(u => new Promise(r => cp.spawn(process.execPath, [__filename, u], { stdio: "inherit" }).on("close", r)))).then(a => process.exit(a.some(Boolean) ? 1 : 0)); return; }
const U = process.argv[2], X = { bn800: { L: [.4, .7], full: 880, low: 250, T: "tHot" }, candu6: { L: [.6, .8], full: 728, low: 330, T: "tOut" }, vver1200: { L: [.4, .75], full: 1200, low: 360, T: "tOut" }, gthtr300: { L: [.5, .75], full: 275, low: 100, T: "tCoreOut" } }[U];
let ng = 0; const ok = (c, t) => { console.log((c ? "ok " : "NG ") + U + " " + t); if (!c) ng++; };
const E = require("../js/plants/engine-" + U + ".js"), s = E.createSimulator("rated"), dt = .25, log = !!process.env.LOG;
let hz = 0, up = 0, upT = 0;
const ops = () => {   // 運転員の役: 炉心を保つ操作だけ
  if (U === "bn800") { if (s.rs > .6) hz = 1; if (s.rs < .4) hz = -1; if (hz && (s.rs - .5) * hz <= 0) { hz = 0; s.commandKS(s.ks); } if (hz) s.commandKS(hz > 0 ? 1 : 0); }
  if (up && !s.hold.on && s.loadSet < X.full && s.t - upT > 600) { upT = s.t; s.setLoad(Math.min(X.full, s.loadSet + 50)); }   // 4号機は 10 分に 50 MW
  if (U === "vver1200") { const g = s.rod[9]; if (g > .75) hz = 1; if (g < .4) hz = -1; if (hz && (g - .6) * hz <= 0) hz = 0; s.setMakeup(hz > 0 ? "dilute" : hz < 0 ? "borate" : "off", .001); }
};
// 6号機の下限が広いのは、自動制御とホウ酸の入れ切りの揺れの底が、始めの加減弁の開度を 0.1 % 変えるだけで 68.0〜71.5 % にばらつくため(12 通りで測った)
const run = (t, f) => { const t0 = s.t; while (s.t - t0 < t) { s.step(dt, 1); if (Math.floor(s.t) % 5 === 0) ops(); if (log && Math.floor(s.t / 600) !== Math.floor((s.t - dt) / 600)) console.log(U, (s.t / 60).toFixed(0), "n", s.n.toFixed(3), "MW", s.elec.toFixed(0), "ref", (s.loadRef || 0).toFixed(0), JSON.stringify(s.hold), "T", s[X.T].toFixed(1), "P", (s.steamP || s.p).toFixed(2)); if (f && f()) return true; } return !f; };
ok(s.hold.i === 2 && s.getState().alarms !== undefined, "定格の初期条件では、保持点を通り過ぎている");
if (U === "bn800") for (let l = 830; l > X.low; l -= 50) { s.setLoad(l); run(600); } else s.setLoadRate(U === "gthtr300" ? .05 : .5); s.setLoad(X.low);
ok(run(9000, () => s.elec < X.low * 1.03 && s.n < X.L[0] - .06), "出力を下げた " + s.elec.toFixed(0) + " MW n " + s.n.toFixed(3)); run(600);
{ const n = s.n; s.setLoad(X.low + 30); run(60); ok(!s.hold.on, "定格から下げて上げ直す時は止まらない"); }
s.hold.i = 0; if (U === "bn800") up = X.low; else s.setLoad(X.full); if (U !== "bn800") s.setLoadRate(U === "gthtr300" ? 1 : .5);   // ここからは起動の時と同じ
for (const [i, L] of X.L.entries()) {
  ok(run(9000, () => s.hold.on) && s.hold.i === i, `${L * 100} %: 保持に入る`);
  s.holdRelease(); ok(s.hold.on && s.hold.i === i, "条件が成立するまで解除できない"); const t0 = s.t; let mx = 0, mn = 9;
  const met = run(14400, () => { mx = Math.max(mx, s.n); mn = Math.min(mn, s.n); return s.hold.t >= 1800; }), T = (s.t - t0) / 60;
  run(1200, () => { mx = Math.max(mx, s.n); mn = Math.min(mn, s.n); return false; }); ok(met && T > 29.9 && T < 120 && mx < L + (U === "gthtr300" ? .1 : .05) && mn > L - (U === "vver1200" ? .08 : .065), `${L * 100} %: 条件成立まで ${T.toFixed(0)} 分、その間の出力 ${(mn * 100).toFixed(1)}〜${(mx * 100).toFixed(1)} %`);
  s.holdRelease(); ok(!s.hold.on && s.hold.i === i + 1, "解除で上昇を再開");
}
ok(run(14400, () => s.n > .97), "定格まで上がる n " + s.n.toFixed(3));
const c = JSON.parse(JSON.stringify(s.hold)); ok(c.i === 2 && c.t === 0, "保存できる形");
console.log(ng ? ng + " 件 NG" : "すべて ok " + U); process.exit(ng ? 1 : 0);
