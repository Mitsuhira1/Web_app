// 起動成功のウィンドウ(js/startok.js)が、起動・停止手順書どおりに起動した時に出るか: 出す出力(GOAL)が手順書の終わりの出力より低いこと。node tools/test_startok.js
"use strict";
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), src = fs.readFileSync(path.join(B, "js/startok.js"), "utf8");
const tab = n => eval("(" + src.match(new RegExp("var " + n + " = (\\{[^}]*\\})"))[1] + ")"), GOAL = tab("GOAL"), RATED = tab("RATED");
const END = { rbmk: "04", pwr: "04", bwr: "04", steam: "04", bn800: "04", candu6: "04", vver1200: "04", gthtr300: "04", hydro: "03" };   // 出力を定格まで上げる文書。9号機(gtcc)は 420 MW から先が指令 840 MW
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
for (const u of Object.keys(RATED)) {
  let end = RATED[u];
  if (END[u]) {
    const t = fs.readFileSync(path.join(B, `docs/html/quickstart-${u}.html`), "utf8").replace(/<br\s*\/?>|<\/t[dh]>/g, " | ").replace(/<\/tr>/g, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
    const row = t.split("\n").find(l => l.includes(`OP-${u.toUpperCase()}-${END[u]}`) && /[\d,]+\s*MW/.test(l));
    if (!row) { ok(false, u + " 手順書の終わりの出力が読めない"); continue; }
    end = +row.match(/([\d,]+)\s*MW/)[1].replace(/,/g, "");
  }
  ok(GOAL[u] < end && GOAL[u] >= end * 0.95 && GOAL[u] <= RATED[u], `${u} 出す出力 ${GOAL[u]} / 手順書の終わり ${end} / 定格 ${RATED[u]} MW`);
}
process.exit(ng ? 1 : 0);
