/* 運転指令の取扱書(5 冊)。書式は build.js の D。値は js/ のコードの値、手順は計算の中で障害を入れて通した物。
 * 山陽新幹線は、車内信号・き電・地震の手順が違うので、5 冊とも別の原稿(sanyo/)。JR神戸線は、規程(om)と駅構内図(st)を別の原稿(jr/)に、手順の 3 冊は同じ原稿の中で D.J により書き分ける */
"use strict";
const code = c => { const f = x => typeof x === "string" ? x.replace(/-KB/g, c).replace(/号線/g, "番線") : Array.isArray(x) ? x.map(f) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)])) : x; return f; }, jr = code("-JK"), sn = code("-SN");
module.exports = (D) => D.SN
  ? { unitName: "山陽新幹線<br>運転指令", unitShort: "山陽新幹線 運転指令", binders: [], books: sn(["om", "st", "op", "arp", "eop"].map(f => require("./sanyo/" + f + ".js")(D))) }
  : D.J
  ? { unitName: "JR神戸線<br>運転指令", unitShort: "JR神戸線 運転指令", binders: [], books: jr(["jr/om", "jr/st", "op", "arp", "eop"].map(f => require("./" + f + ".js")(D))) }
  : { unitName: "神戸線<br>運転指令", unitShort: "神戸線 運転指令", binders: [], books: ["om", "st", "op", "arp", "eop"].map(f => require("./" + f + ".js")(D)) };
