/* 7号機 GTHTR300 の手順書(5 冊)。書式は tools/manual/build.js の D */
"use strict";
module.exports = (D) => {
  // 文書番号(EOP-GTHTR300-00)が長いので、一覧の「番号」の欄だけ 30 → 33 mm にする(build.js はほかの号機と共通なので変えない)
  const tbl = D.tbl; D.tbl = (cols, head, ...r) => tbl(cols[0] === 30 && head && head[3] === "頁数" ? [33, ...cols.slice(1)] : cols, head, ...r);
  return {
    unitName: "7号機<br>GTHTR300", unitShort: "7号機", binders: [],
    books: ["om", "op", "arp", "eop", "sim"].filter(f => require("fs").existsSync(__dirname + "/" + f + ".js")).map(f => require("./" + f + ".js")(D)),
  };
};
