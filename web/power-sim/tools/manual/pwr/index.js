/* 2号機 PWR 412型 の手順書(5 冊)。書式は tools/manual/build.js の D */
"use strict";
module.exports = (D) => ({
  unitName: "2号機<br>PWR 412型", unitShort: "2号機",
  binders: [],
  books: ["om", "op", "arp", "eop", "sim"].filter(f => require("fs").existsSync(__dirname + "/" + f + ".js")).map(f => require("./" + f + ".js")(D)),
});
