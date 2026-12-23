/* 図の値を計算で作る → figdata.json(約 20 秒)。node tools/manual/steam/figdata.js
 * start : 冷態から OP-STEAM-01〜04 のとおりに操作した時。[時間, ドラム圧力 MPa, 主蒸気温度 ℃, 回転数 rpm, 電気出力 MW]
 * mft   : 定格から MFT にした時。[分, ドラム水位 指示 mm, 保有 mm, ドラム圧力 MPa, 回転数 rpm]
 * e3・e1: 600 → 500 MW を 5 MW/min で下げた時の 3 要素・1 要素。[分, ドラム水位 指示 mm, 給水 − 蒸気 t/h] */
"use strict";
globalThis.window = globalThis;
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js");
globalThis.PPBopCommon = require(J + "/bop-common.js"); globalThis.PPSFaults = require(J + "/plants/faults.js"); globalThis.PPValves = require(J + "/plants/pipe-valves.js");
const E = globalThis.PowerPlantSimSteam = require(J + "/plants/engine-steam.js"), B = globalThis.SteamBOP = require(J + "/steam-bop.js"); const mb = require(J + "/motor-bus.js"); if (mb.install) mb.install();
const mk = ic => { const s = E.createSteamSimulator(ic); if (s.ic.started) s.step(1e-4, 1); const b = new B.SteamBOP(s, ic); return { s, b, g: () => s.getState(), a: (...n) => n.forEach(k => { const r = b.act(k); if (r !== true) console.log("!!", k, r); }) }; };
const R = v => Math.round(v), R1 = v => +v.toFixed(1), R2 = v => +v.toFixed(2);
function start() {
  const x = mk("cold"), { s, b, a } = x, A = []; let n = 0;
  const run = (t, f) => { for (let i = 0; i < t * 2; i++) { b.step(.5, 1); if (n++ % 240 === 0) { const g = x.g(); A.push([+(g.t / 3600).toFixed(3), R2(g.drumPressureMPa), R(g.mainSteamTempC), R(g.speedRpm), R(g.grossMW)]); } if (f && f(x.g(), b)) return; } if (f) console.log("!! 条件にならない"); };
  a("lube-start", "ehc-start", "tdrain-open", "auxst-open", "tgear-on"); run(60); a("gland-start", "cw-start-1"); run(20); a("cw-start-2"); run(20); a("cp-start-1"); run(15); a("vb-close", "vp-start"); run(900, (g, q) => q._fc.state.cond.vac > 95 && g.condPressureKPa < 12);
  a("po4-on", "avt-on", "cbd-open", "cbd-up", "cbd-up", "cbd-up", "esp-field-1-on", "esp-field-2-on", "esp-field-3-on", "esp-field-4-on", "fgd-cp-start-1", "fgd-cp-start-2", "fgd-ox-on"); "mft purge flame draft bfp vactrip hold sync lube millt aqcs".split(" ").forEach(k => a(`byp-${k}-off`));
  for (const f of ["idf-start-A", "idf-start-B", "fdf-start-A", "fdf-start-B"]) { a(f); run(30); } a("gah-start-1", "gah-start-2", "paf-start-1"); run(20); a("paf-start-2", "conv-on"); run(20);
  a("purge"); run(120, g => g.purgeDone); a("ignite"); run(3600, g => g.drumPressureMPa >= 1.05); a("bfp-start-1"); run(7200, g => g.drumPressureMPa >= 8 && g.mainSteamTempC >= 420);
  s.toggleBpv(); s.setFuelFlow(.21 * 75); a("tdrain-close", "hold-600", "tg-reset"); run(900, g => g.speedRpm >= 599); run(1800, (g, q) => q._tb.state.metalT >= 160 && Math.abs(q._tb.state.dexp) <= 2); a("hold-1500"); run(900, g => g.speedRpm >= 1499); run(7200, g => !g.soakActive);
  a("hold-2400"); run(900, g => g.speedRpm >= 2399); a("hold-3000"); run(900, g => g.speedRpm >= 2999); a("avr-on"); s.toggleBpv(); s.setFuelFlow(.31 * 75); run(3600, g => g.drumPressureMPa >= 17); a("bfp-start-2"); run(600, (g, q) => Math.abs(q._tb.state.phase) < 8); a("brk-close"); s.setLoadDemandMW(600);
  run(9000, g => g.grossMW >= 200); a("mill-start-3", "cp-start-2"); run(9000, g => g.grossMW >= 300); a("mill-start-4"); run(9000, g => g.grossMW >= 400); a("mill-start-5"); run(9000, g => g.grossMW >= 599); run(600);
  return A;
}
function mft() { const x = mk("rated"), A = []; for (let i = 0; i < 120; i++) x.b.step(.5, 1); x.s.mft(); for (let i = 0; i <= 1200; i++) { if (i % (i < 240 ? 4 : 20) === 0) { const g = x.g(); A.push([+(i / 120).toFixed(3), R(g.drumLevelIndicatedMm), R(g.drumLevelTrueMm), R2(g.drumPressureMPa), R(g.speedRpm)]); } x.b.step(.5, 1); } return A; }
function el(m) { const x = mk("rated"), A = []; for (let i = 0; i < 1200; i++) x.b.step(.5, 1); if (m === 1) x.a("lvl-1e"); x.s.setLoadDemandMW(500); for (let i = 0; i <= 4800; i++) { if (i % 60 === 0) { const g = x.g(); A.push([i / 120, R(g.drumLevelIndicatedMm), R((g.feedFlowKgS - g.steamFlowKgS) * 3.6)]); } x.b.step(.5, 1); } return A; }
const out = { start: start(), mft: mft(), e3: el(3), e1: el(1) };
console.log("起動 終わり", out.start[out.start.length - 1], "MFT 指示の最低", Math.min(...out.mft.map(a => a[1])), "1要素 最高", Math.max(...out.e1.map(a => a[1])), "3要素 最高", Math.max(...out.e3.map(a => a[1])));
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
