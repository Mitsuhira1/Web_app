/* 神戸線 運転指令 の取扱書(5 冊)。書式は build.js の D。値は js/ のコードの値、手順は計算の中で障害を入れて通した物 */
"use strict";
module.exports = (D) => ({ unitName: "神戸線<br>運転指令", unitShort: "神戸線 運転指令", binders: [], books: ["om", "st", "op", "arp", "eop"].map(f => require("./" + f + ".js")(D)) });
