/* メニュー画面の構造図(js/menu-graphics.js)の検査。全 10 基を日英で調べる。
 *  - 配管の端が、機器の接続口かほかの配管の上にある(宙に浮いていない)
 *  - 名前の札どうしが重ならない・枠の外へ出ない
 *  - 計算の失敗(NaN・undefined)が無い、CSS / SVG の filter を使っていない(Edge の固まり防止。CLAUDE.md)
 *  - 描いてあるクレーンの全部に名前の札がある
 *  - 図の数字が、メニューの仕様(js/menu.js の出力)と合っている
 * 使い方: node web/power-sim/tools/test_menu_graphics.js */
"use strict";
const path = require("path");
global.window = {};
require(path.join(__dirname, "../js/menu-graphics.js"));
const MW = { rbmk: "500×2", pwr: "1150", bwr: "1098", steam: "600", gtcc: "840", hydro: "1932", bn800: "880", candu6: "728", vver1200: "1200", gthtr300: "275" };
const CRANES = { rbmk: 2, pwr: 3, bwr: 2, steam: 1, gtcc: 1, hydro: 1, bn800: 2, candu6: 1, vver1200: 2, gthtr300: 1 }; // 図の中のクレーンの数(燃料交換機・燃料取替機は別)
let ng = 0;
for (const id of Object.keys(MW)) for (const lang of ["ja", "en"]) {
  const svg = window.PPSMenuGraphic(id, lang), bad = window.PPSMenuGraphic.check(id, lang);
  if (/NaN|undefined|Infinity/.test(svg)) bad.push("座標の計算が失敗している");
  if (/filter/.test(svg)) bad.push("filter を使っている");
  if (!svg.includes(">" + MW[id] + "<")) bad.push("電気出力 " + MW[id] + " が出ていない");
  const nc = (svg.match(lang === "ja" ? /クレーン</g : /CRANE</g) || []).length;
  if (nc !== CRANES[id]) bad.push("クレーンの名前の札が " + nc + " 枚(" + CRANES[id] + " 枚のはず)");
  if (!/viewBox="0 0 1000 330"/.test(svg)) bad.push("viewBox が 1000×330 でない");
  console.log((bad.length ? "NG " : "OK ") + id + " " + lang + (bad.length ? "\n   " + bad.join("\n   ") : ""));
  ng += bad.length;
}
console.log(ng ? "失敗 " + ng + " 件" : "全部 OK");
process.exit(ng ? 1 : 0);
