/* 10号機 揚水の手順書(5 冊)。書式は tools/manual/build.js の D */
"use strict";
module.exports = (D) => ({
  unitName: "10号機<br>揚水", unitShort: "10号機", binders: [],
  books: ["om", "op", "arp", "eop", "sim"].filter(f => require("fs").existsSync(__dirname + "/" + f + ".js")).map(f => require("./" + f + ".js")(D)),
});
