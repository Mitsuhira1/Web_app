/* 図の値を計算で作る → figdata.json(約 20 秒)。node tools/manual/hydro/figdata.js
 * start : 待機(上池 50 %)から 4 台で起動し、2 台で帯を越え、6 台まで増やした時(OP-HYDRO-02・03)。[分, 回転速度 rpm, 合計出力 MW, 脈動指標 %, 台数]
 * pump  : 揚水起動(OP-HYDRO-05)。[分, 回転速度 rpm, 入力 MW, 流量 m³/s]
 * rej   : 定格から負荷遮断。閉鎖時間 12・6・3.6 秒の [秒, 回転速度 rpm, 鉄管圧力 MPa]
 * band  : [上池 %, 台数, 最大出力 MW, 帯の下限 MW, 帯の上限 MW]
 * unit  : 上池 75 %・6 台の 1 台あたり [MW, GV %, 流量 m³/s, 水車効率 %, 脈動指標 %] */
"use strict";
globalThis.window = globalThis;
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js");
globalThis.PPBopCommon = require(J + "/bop-common.js"); globalThis.PPSFaults = require(J + "/plants/faults.js"); globalThis.PPValves = require(J + "/plants/pipe-valves.js");
const E = require(J + "/plants/engine-hydro.js"), B = require(J + "/hydro-bop.js");
const R = Math.round, R1 = v => +v.toFixed(1), R2 = v => +v.toFixed(2), V = 17380000;
const mk = ic => { const s = E.createHydroSimulator(ic), b = new B.HydroBOP(s, ic, { malfunctions: false }); return { s, b, g: () => s.getState() }; };
const units = (x, n, m) => { x.s.setUnitsOnline(n); x.b.units.forEach((u, i) => { u.mode = i < n ? m : "stop"; u.ivOpen = true; }); };
const mpa = g => (g.netHeadM + g.surgeHeadM) * 998 * 9.80665 / 1e6;
function start() {
  const x = mk("standby"), A = []; let k = 0;
  const run = (t, f) => { for (let i = 0; i < t * 4; i++) { if (f && f(x.g())) break; x.b.step(.25, 1); if (k++ % 24 === 0) { const g = x.g(); A.push([R2(g.t / 60), R(g.speedRpm), R(g.grossMW), R(g.roughZoneIndex * 100), g.mode === "generate" ? x.s.unitsOnline : 0]); } } };
  const dem = (to) => { let d = x.s.powerDemandMW; while (d < to) { d = Math.min(to, d + 100); x.s.setPowerDemandMW(d); run(30); } };
  run(12); units(x, 4, "gen"); x.s.setPowerDemandMW(100); x.s.setMode("generate"); run(400, g => g.synchronized); run(60);
  units(x, 3, "gen"); run(40); units(x, 2, "gen"); run(40); x.s.setPowerDemandMW(250); run(30); x.s.setPowerDemandMW(400); run(60); dem(600); run(30);
  for (const [n, to] of [[3, 800], [4, 1000], [5, 1200], [6, 1800]]) { units(x, n, "gen"); run(60); dem(to); run(30); } run(60); return A;
}
function pump() { const x = mk("standby"), A = []; units(x, 6, "pump"); x.s.setMode("pump"); for (let i = 0; i <= 1680; i++) { if (i % 16 === 0) { const g = x.g(); A.push([R2(i / 240), R(g.speedRpm), R(g.pumpInputMW), R(Math.abs(g.flowM3s))]); } x.b.step(.25, 1); } return A; }
function rej(tc) { const x = mk("rated"), A = []; for (let i = 0; i < 40; i++) x.b.step(.25, 1); x.s.commandLoadRejection(tc); for (let i = 0; i <= 2400; i++) { if (i % (i < 500 ? 3 : 40) === 0) { const g = x.g(); A.push([R2(i / 20), R(g.speedRpm), R2(mpa(g))]); } x.b.step(.05, 1); } return A; }
function sweep(up, n, f) { const s = E.createHydroSimulator("rated"); s.upperVolumeM3 = V * up; s.lowerVolumeM3 = V * (1 - up); s.unitsOnline = n; const H = s._grossHead(); for (let g = .05; g <= 1.0001; g += .005) { const h = s._hydraulics(g, H); f(g, s._genPowerMW(h), h.q / n, E.helpers.roughZoneIndex(h.q / n / 99, h.hNet / 383.4, 1), h); } }
function band() { const A = []; for (const up of [.9, .75, .5, .25, .1]) for (let n = 1; n <= 6; n++) { let mx = 0; const r = []; sweep(up, n, (g, mw, q, z) => { mx = mw; if (z > .5) r.push(mw); }); A.push([up * 100, n, R(mx), R(r[0]), R(r[r.length - 1])]); } return A; }
function unit() { const A = []; const want = [50, 100, 150, 200, 250, 300, 322]; let i = 0; sweep(.75, 6, (g, mw, q, z, h) => { while (i < want.length && mw / 6 >= want[i] - .5) { A.push([want[i], R(g * 100), R(q), R(E.helpers.turbineEta(q / 99, h.hNet / 383.4, 1) * 100), R(z * 100)]); i++; } }); return A; }
const out = { start: start(), pump: pump(), rej12: rej(12), rej6: rej(6), rej3: rej(3.6), band: band(), unit: unit() };
const mx = k => [Math.max(...out[k].map(a => a[1])), Math.max(...out[k].map(a => a[2]))].join(" rpm "); console.log("遮断", mx("rej12"), "/", mx("rej6"), "/", mx("rej3"), "MPa");
console.log(out.band.map(a => a.join(" ")).join("\n"), "\n" + out.unit.map(a => a.join(" ")).join("\n"), "\n起動", out.start.filter((a, i) => i % 8 === 0).map(a => a.join(",")).join(" "), "\n揚水", out.pump.filter((a, i) => i % 8 === 0).map(a => a.join(",")).join(" "));
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
