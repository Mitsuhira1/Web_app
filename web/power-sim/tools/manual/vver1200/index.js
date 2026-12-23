/* 6号機 VVER-1200 の手順書(5 冊)。書式は tools/manual/build.js の D */
"use strict";
module.exports = (D) => {
  // 文書番号(ARP-VVER1200-01)が 30 mm に入らないので、綴りの一覧の番号の欄だけ 35 mm にする
  const tbl = D.tbl; D.tbl = (cols, ...a) => tbl(cols.join() === "30,0,14,14" ? [35, 0, 14, 14] : cols, ...a);
  return {
    unitName: "6号機<br>VVER-1200", unitShort: "6号機",
    binders: [],
    books: ["om", "op", "arp", "eop", "sim"].filter(f => require("fs").existsSync(__dirname + "/" + f + ".js")).map(f => require("./" + f + ".js")(D)),
  };
};
