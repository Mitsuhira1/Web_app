/* 図の値を計算で作る → figdata.json(約 2 分)。node tools/manual/bn800/figdata.js
 * az : 定格で АЗ の後の炉入口 Na。auto = 給水調節弁を自動のまま、f3・f5・f8 = 60 秒後に手動 3・5・8 %(給水ポンプ 2 台)。[時間, ℃]
 * p2 : 定格で ГЦН-2 を 1 台止めた時の炉出口 Na。none = 何もしない、ks = 20 秒後に КС「高」で 60 % まで下げ、負荷設定 500 MW。[分, ℃]
 * ks : КС の挿入率と反応度(rodWorthFrac と worthKS)。[%, pcm] */
"use strict";
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../../js/plants/");
const E = require(J + "engine-bn800.js"), mk = () => { const s = E.createSimulator("rated"); s.step(60, 1); return s; }, r1 = v => +v.toFixed(1);
function az(fv) { const s = mk(), A = []; s.scram("手動"); A.push([0, r1(s.tCold)]); for (let t = 60; t <= 4 * 3600; t += 60) { s.step(60, 1); if (t === 60 && fv != null) s.setFeedValve(fv); if (t % 300 === 0 || t < 600) A.push([+(t / 3600).toFixed(3), r1(s.tCold)]); if (s.tHot > 620) break; } return A; }
function p2(ks) { const s = mk(), A = [[0, r1(s.tHot)]]; s.pump2Stop(0); for (let t = 5; t <= 600; t += 5) { s.step(5, 1); if (ks && t === 20) { s.setRodSpeed("fast"); s.commandKS(1); while (s.n > .6) s.step(1, 1), t += 1; s.commandKS(s.ks); s.setLoad(500); } A.push([+(t / 60).toFixed(2), r1(s.tHot)]); if (!ks && s.azActive) break; } return A; }
const sm = x => x * x * (3 - 2 * x), fr = x => { const s = sm(x); return s * s * (3 - 2 * s); }, ks = [];
for (let x = 0; x <= 100; x += 2) ks.push([x, Math.round(-5600 * fr(x / 100))]);
const out = { az: { auto: az(null), f3: az(.03), f5: az(.05), f8: az(.08) }, p2: { none: p2(0), ks: p2(1) }, ks };
fs.writeFileSync(path.join(__dirname, "figdata.json"), JSON.stringify(out).replace(/\],\[/g, "],\n["));
for (const k in out.az) console.log(k, out.az[k][12], out.az[k].at(-1)); console.log(out.p2.none.at(-1), Math.max(...out.p2.ks.map(a => a[1])), out.p2.ks.at(-1));
