/* 運転指令の取扱書(5 冊)。書式は build.js の D。値は js/ のコードの値、手順は計算の中で障害を入れて通した物。
 * JR神戸線は、規程(om)と駅構内図(st)を別の原稿(jr/)に、手順の 3 冊は同じ原稿の中で D.J により書き分ける */
"use strict";
const jr = x => typeof x === "string" ? x.replace(/-KB/g, "-JK").replace(/号線/g, "番線") : Array.isArray(x) ? x.map(jr) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, jr(v)])) : x;
module.exports = (D) => D.J
  ? { unitName: "JR神戸線<br>運転指令", unitShort: "JR神戸線 運転指令", binders: [], books: jr(["jr/om", "jr/st", "op", "arp", "eop"].map(f => require("./" + f + ".js")(D))) }
  : { unitName: "神戸線<br>運転指令", unitShort: "神戸線 運転指令", binders: [], books: ["om", "st", "op", "arp", "eop"].map(f => require("./" + f + ".js")(D)) };
