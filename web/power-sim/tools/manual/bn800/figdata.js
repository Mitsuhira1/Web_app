/* 図の値を計算で作る → figdata.json(約 2 分)。node tools/manual/bn800/figdata.js
 * az : 定格で EP の後の炉入口 Na。auto = 給水調節弁を自動のまま、f0 = 給水ポンプ全台停止、f3・f5 = 1 時間後に手動 3・5 %(給水ポンプ 2 台)。[時間, ℃]
 * p2 : 定格で MCP-2 を 1 台止めた時の 1 次 Na(RB が 55 % に下げる)。out = 炉出口、in = 炉入口。[分, ℃]
 * ks : SHR の挿入率と反応度(rodWorthFrac と worthKS)。[%, pcm] */
"use strict";
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js/plants/");
const E = require(J + "engine-bn800.js"), mk = () => { const s = E.createSimulator("rated"); s.step(60, 1); return s; }, r1 = v => +v.toFixed(1);
function az(fv) { const s = mk(), A = []; s.scram("手動"); if (fv === 0) s.feedPumps(0); A.push([0, r1(s.tCold)]); for (let t = 60; t <= 4 * 3600; t += 60) { s.step(60, 1); if (t === 3600 && fv) s.setFeedValve(fv); if (t % 300 === 0 || t < 600) A.push([+(t / 3600).toFixed(3), r1(s.tCold)]); } return A; }
function p2() { const s = mk(), A = [[0, r1(s.tHot)]], B = [[0, r1(s.tCold)]]; s.pump2Stop(0); for (let t = 5; t <= 1800; t += 5) { s.step(5, 1); if (t < 600 || t % 30 === 0) { A.push([+(t / 60).toFixed(2), r1(s.tHot)]); B.push([+(t / 60).toFixed(2), r1(s.tCold)]); } } return { out: A, in: B }; }
const sm = x => x * x * (3 - 2 * x), fr = x => { const s = sm(x); return s * s * (3 - 2 * s); }, ks = [];
for (let x = 0; x <= 100; x += 2) ks.push([x, Math.round(-5600 * fr(x / 100))]);
const out = { az: { auto: az(null), f0: az(0), f3: az(.03), f5: az(.05) }, p2: p2(), ks };
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
for (const k in out.az) console.log(k, out.az[k][12], out.az[k].at(-1)); for (const k in out.p2) console.log(k, Math.max(...out.p2[k].map(a => a[1])), out.p2[k].at(-1));
