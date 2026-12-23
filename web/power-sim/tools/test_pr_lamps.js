"use strict";
/* 出力領域の計器 1 台ごとの灯(js/pr-lamps.js。1・2・4〜7号機): 点く条件と、各号機の画面・設定値のつながり */
const fs = require("fs"), path = require("path"), R = path.resolve(__dirname, "..");
global.window = global; require("../js/pr-lamps.js");
let ng = 0; const ok = (c, t) => { console.log((c ? "OK " : "NG ") + t); if (!c) ng++; };
const on = O => Object.keys(O).filter(k => O[k]).join(" ");
let O = {}; const S = (p, sc, by) => { O = {}; PPPrLamps.set(O, p, 104, 110, sc, by); return on(O); };
ok(S([100, 99]) === "", "定格では消えている");
ok(S([104.2, 103.9]) === "pl0b", "設定値を超えた計器だけ「高」");
ok(S([111, 100]) === "pl0h pl0b", "「高高」は「高」と一緒に点く");
ok(S([6, 6], true) === "pl0h", "スクラム中は「高高」が残る");
ok(S([2, 2], true) === "pl0h pl0d pl1d", "3 % 未満で「ダウンスケール」");
ok(S([2, 2], false) === "pl0d pl1d", "スクラム復帰で「高高」が消える");
ok(S([50, 50], true, true) === "pl0h pl1h", "出力 高 が原因のスクラムなら、落ちた後でも「高高」");
S([50, 50], false);
ok(S([50, 50], true, false) === "", "ほかの原因のスクラムでは「高高」は点かない");
const n = { rbmk: 3, pwr: 4, bn800: 4, candu6: 3, vver1200: 3, gthtr300: 3 };
for (const u in n) {
  const f = u === "rbmk" ? "rbmk.html" : u + "/index.html", h = fs.readFileSync(path.join(R, f), "utf8");
  const ui = fs.readFileSync(path.join(R, u === "rbmk" ? "js/rbmk-ui.js" : u === "pwr" ? "pwr/pwr-ui.js" : `${u}/${u}-tabs.js`), "utf8");
  const uiTag = u === "rbmk" ? "rbmk-ui.js" : u === "pwr" ? "pwr-ui.js" : u + "-tabs.js";
  ok(h.indexOf("pr-lamps.js") > 0 && h.indexOf("pr-lamps.js") < h.lastIndexOf(uiTag) && /PPPrLamps\.set\(O/.test(ui), u + ": 部品を画面より先に読み、灯を動かしている");
  if (u === "rbmk" || u === "pwr") { const m = h.match(/data-(bo|o)="pl\d[hbd]"/g) || []; ok(m.length === n[u] * 3, u + ": 灯 " + n[u] * 3 + " 個"); }
  else { const m = ui.match(/PPPrLamps\.html\(\[(.*?)\]\)/); ok(m && m[1].split(",").length === n[u], u + ": 計器 " + n[u] + " 台"); }
}
// 画面に出す設定値が、計算の保護の値と同じか
const E = u => fs.readFileSync(path.join(R, "js/plants/engine-" + u + ".js"), "utf8");
ok(/n > 1\.10\) trip = '出力 110%'/.test(E("bn800")) && /this\.n > 1\.05/.test(E("bn800")), "4号機: 105・110 %");
ok(/this\.n \* f > 1\.22\) return/.test(E("candu6")) && /n > 1\.04 \* nCal/.test(E("candu6")), "5号機: 104・122 %");
ok(/n > 1\.07\) t\.push/.test(E("vver1200")) && /n > 1\.04 \|\|/.test(E("vver1200")), "6号機: 104・107 %");
ok(/n > 1\.10, '中性子出力 高/.test(E("gthtr300")) && /n > 1\.05 \|\|/.test(E("gthtr300")), "7号機: 105・110 %");
ok(/n > 1\.18/.test(E("pwr")) && /n >= 1\.03/.test(E("pwr")), "2号機: 103・118 %");
console.log(ng ? ng + " 件 NG" : "全部合格"); process.exit(ng ? 1 : 0);
