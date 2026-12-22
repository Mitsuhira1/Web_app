/* 3号機 BWR-5 の手順書(5 冊)。書式は tools/manual/build.js の D */
"use strict";
module.exports = (D) => ({
  unitName: "3号機<br>BWR-5", unitShort: "3号機",
  binders: [],
  books: ["om", "op", "arp", "eop", "sim"].filter(f => require("fs").existsSync(__dirname + "/" + f + ".js")).map(f => require("./" + f + ".js")(D)),
});
