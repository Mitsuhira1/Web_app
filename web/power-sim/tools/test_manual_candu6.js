/* 5号機の手順書(docs/html/*-candu6.html)が盤と合っているか。node tools/test_manual_candu6.js
 *  - 警報処置手順書 31 枚の題・並びが、盤の警報窓(candu6/candu6-ui.js の ALARMS)と同じ
 *  - 停止系の信号・設定値(OM-CANDU6-05)が、盤の表(candu6-tabs.js の SD1・SD2)と計算(engine-candu6.js の _protect)に合う
 *  - 文中の盤の番号(NN-NN)が、5号機の画面・部品のどこかにある
 *  - 文書番号のつなぎ先の頁がある・「手順 N」の N がある・手順書の窓に 5号機がある・PDF 5 冊がある */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-candu6.html`)));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/\u00a0|&nbsp;/g, " "), sq = s => s.replace(/\s/g, "");
const ui = rd("candu6/candu6-ui.js"), tabs = rd("candu6/candu6-tabs.js").replace(/PPSHold\.panel\(/g, "/*>13-91<*/ PPSHold.panel("), eng = rd("js/plants/engine-candu6.js"), all = rd("candu6/index.html") + ui + tabs + rd("candu6/candu6-pipe.js") + rd("js/ia-page.js");
// 警報窓
const tile = [...ui.match(/var ALARMS = \[([^]*?)\n {2}\];/)[1].matchAll(/\['([A-Z0-9_]+)', '([^']+)'\]/g)].map(m => sq(m[2]));
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
ok(tile.length === 31 && wd.length === 31, "警報窓 31 枚");
tile.forEach((n, i) => { if (n !== wd[i]) ok(false, `ARP-CANDU6-${String(i + 1).padStart(2, "0")} 盤「${n}」 手順書「${wd[i]}」`); });
// 停止系の盤の警報窓(62-41)
const an2 = [...tabs.match(/ann\('62-41', \[(.*?)\]\]\)/)[1].matchAll(/\['([^']+)', 'an/g)].map(m => sq(m[1])), t25 = sq(txt(H.alarm.slice(H.alarm.indexOf('id="ARP-CANDU6-32"'), H.alarm.indexOf('id="ARP-CANDU6-33"'))));
const l2 = an2.filter(n => !t25.includes(n)); ok(an2.length === 12 && !l2.length, "停止系の盤の警報窓 12 枚 " + l2.join(" "));
// 停止系の設定値
const s5 = sq(txt(H.manual.slice(H.manual.indexOf('id="OM-CANDU6-05"'), H.manual.indexOf('id="OM-CANDU6-06"'))));
const sd = [...tabs.matchAll(/\['[^']+', '([^']+)', '([ab])\d'\]/g)].map(m => sq(m[1])), ls = sd.filter(v => !s5.includes(v));
ok(sd.length === 13 && !ls.length, `停止系の設定値 ${sd.length} 個が OM-CANDU6-05 にある ${ls.join(" ")}`);
const pro = eng.slice(eng.indexOf("prototype._chan1")), num = [[/this\.n \* f > 1\.22\)/, "122%"], [/this\.n \* f > 1\.25\)/, "125%"], [/logRate \* f > 10 && this\.n > 1e-5/, "10%/s"], [/logRate \* f > 15/, "15%/s"], [/htP \* f > 10\.7/, "10.7MPa"], [/htP \* f > 11\.0/, "11.0MPa"], [/htP \/ f < 8\.6/, "8.6MPa"], [/htP \/ f < 7\.0/, "7.0MPa"], [/flowFrac \/ f < 0\.7 /, "70%"], [/x \* f < -1\.2;/, "−1.2m"], [/x \* f < -1\.6;/, "−1.6m"], [/pzrLevel \/ f < 0\.08/, "8%"], [/1\.08 \* nCal/, "108%"], [/1\.04 \* nCal/, "104%"], [/zMax > 0\.95/, "95%"], [/tMod > 75/, "75℃"], [/tMod \* f > 87/, "87℃"]];
const l3 = num.filter(([r, t]) => !r.test(pro) || !s5.includes(t)).map(a => a[1]); ok(!l3.length, `計算の設定値 ${num.length} 個 ${l3.join(" ")}`);
// 盤の番号
const tags = new Map(); for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) tags.set(m[1], k);
// 繰り返しで作る番号(12-3n・13-5n・13-6n・36-1n・36-2n・37-1n)は、画面と同じ数だけ足す
const gen = []; for (let i = 2; i <= 5; i++) gen.push("12-3" + i, "13-6" + i, "36-2" + i, "37-1" + i); for (let i = 2; i <= 8; i++) gen.push("13-5" + i); for (let i = 1; i <= 4; i++) gen.push("36-1" + i);
const miss = [...tags].filter(([t]) => !all.includes(t) && !gen.includes(t)); ok(!miss.length, `盤の番号 ${tags.size} 種が盤にある ${miss.map(m => m.join(":")).join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-candu6\.html)?#([A-Z]+-CANDU6-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
// 「手順 N」の N がある
const steps = {}, D = {}; ["h", "h3", "p", "L", "tbl", "raw", "draw", "fig", "S", "N", "C", "proc"].forEach(k => D[k] = (...a) => ({ k, a }));
const docs = ["op", "arp", "eop", "om", "sim"].flatMap(f => require("./manual/candu6/" + f + ".js")(D).docs);
docs.forEach(d => { steps[d.no] = d.blocks.filter(b => b && b.k === "proc").flatMap(b => b.a[0]).filter(r => r.k === "S").map(r => r.a[1].length); });
const wrong = []; let sn = 0;
docs.forEach(d => {
  const t = JSON.stringify(d.blocks);
  for (const m of t.matchAll(/([A-Z]+-CANDU6-\d\d) の手順 (\d+)/g)) { sn++; if (!steps[m[1]] || steps[m[1]].length < +m[2]) wrong.push(d.no + "→" + m[0]); }
  for (const m of t.matchAll(/(CANDU6-\d\d の)?手順 (\d+)( へ| へ戻る| の |から| は)/g)) if (!m[1] && +m[2] > steps[d.no].length) wrong.push(d.no + "→" + m[0]);
});
ok(sn > 50 && !wrong.length, `手順の番号 ${sn} か所 ${wrong.join(" / ")}`);
// ほかの号機の言葉が残っていない
const other = books.flatMap(k => (txt(H[k]).match(/RBMK|AZ-5|黒鉛|SKALA|ПЭН|MCP|RCP|PORV|SRV|RHR|ECCS|一次系|ホウ素|気水分離器|制御棒/g) || []).map(x => k + ":" + x)); ok(!other.length, "ほかの号機の言葉 " + [...new Set(other)].join(" "));
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"candu6"/.test(rd("js/manwin.js")) && /PROC_KEYS = \{[^}]*candu6: true/.test(rd("js/manuals.js")), "手順書の窓に 5号機が入っている");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-candu6.pdf`))), "PDF 5 冊");
ok(!/engine|\.js\b|模擬エンジン/.test(books.map(k => txt(H[k])).join("")), "プログラムの名前が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
