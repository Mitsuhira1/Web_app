/* 図の値を計算で作る → figdata.json(約 5 分)。node tools/manual/rbmk/figdata.js
 * az : 定格で、燃焼の反応度を足して ORM を減らし(引抜阻止・自動 AZ は除外)、AZ-5 を押した時の中性子束。{ORM, 値: [秒, %]}
 * xe : 定格の平衡から AZ-5(trip)と、10 分に 5% ずつ 50% まで下げた時(half)の Xe-135。[時間, 比] */
"use strict";
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js");
const E = require(J + "/engine.js"), B = require(J + "/rbmk-bop.js"); require(J + "/motor-bus.js");
const PUMPS = [1, 1, 1, 0, 1, 1, 1, 0];
function mk() {
  const sim = E.createSimulator("rbmk1000", "rated"), bop = B.create(sim, "rated", { malfunctions: false }), h = { sim, bop, auto: true };
  sim.setPumpsRunning(6); sim.setRodGroup("ALL"); sim.setLar(true); bop.act("sc-auto");
  h.step = dt => { bop.step(dt, PUMPS); if (h.auto) bop.rodAuto(dt); sim.step(dt, 1); };
  h.run = n => { for (let i = 0; i < n; i++) h.step(1); };
  return h;
}
function az(target) {
  const h = mk(); h.run(300); h.bop.act("byp-rodblk-on"); h.bop.act("byp-ascram-on");
  h.auto = false; const hold = () => { const e = Math.log(h.sim.n); h.bop.wk0 += (h.sim._reactivityBreakdown().totalPcm + 40 * e) / 1e4; h.step(1); };
  while (h.sim.orm() > target) { h.sim.moveRods(-.0004, "ALL"); hold(); }
  h.sim.holdRods(); for (let i = 0; i < 300; i++) hold();
  const orm = +h.sim.orm().toFixed(1), A = [[0, +(h.sim.n * 100).toFixed(1)]]; h.sim.az5();
  for (let i = 1; i <= 80; i++) { h.step(.1); A.push([+(i * .1).toFixed(1), +(h.sim.n * 100).toFixed(1)]); }
  return { orm, max: Math.max(...A.map(a => a[1])), damaged: !!h.sim.damaged, d: A };
}
function xe(half) {
  const h = mk(); h.run(120); const x = () => +h.sim.getState().xenon.toFixed(3), A = [[0, x()]]; if (!half) h.sim.az5();
  for (let t = 1; t <= 48 * 3600; t++) { if (half && t % 600 === 1) h.bop.rx.pset = Math.max(50, h.bop.rx.pset - 5); h.step(1); if (t % 1800 === 0) A.push([t / 3600, x()]); }
  return A;
}
const out = { az: [19, 15, 13, 12, 11.4, 10.8].map(az) }; console.log(out.az.map(a => [a.orm, a.max, a.damaged].join("/")).join("  "));
if (process.argv[2] !== "az") { out.xe = { trip: xe(false), half: xe(true) }; fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out)); console.log("figdata.json"); }
