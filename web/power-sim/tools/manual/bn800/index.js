/* 4号機 BN-800 の手順書(5 冊)。書式は tools/manual/build.js の D */
"use strict";
module.exports = (D) => ({
  unitName: "4号機<br>BN-800", unitShort: "4号機",
  binders: [],
  books: ["om", "op", "arp", "eop", "sim"].filter(f => require("fs").existsSync(__dirname + "/" + f + ".js")).map(f => require("./" + f + ".js")(D)),
});
