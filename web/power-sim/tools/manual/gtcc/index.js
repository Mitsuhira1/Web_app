/* 9号機 GTCC の手順書(5 冊)。書式は tools/manual/build.js の D */
"use strict";
module.exports = (D) => ({
  unitName: "9号機<br>GTCC", unitShort: "9号機", binders: [],
  books: ["om", "op", "arp", "eop", "sim"].filter(f => require("fs").existsSync(__dirname + "/" + f + ".js")).map(f => require("./" + f + ".js")(D)),
});
