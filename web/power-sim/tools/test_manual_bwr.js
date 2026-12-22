/* 3号機の手順書(docs/html/*-bwr.html)が盤と合っているか。node tools/test_manual_bwr.js
 *  - 警報処置手順書 01〜12 の題・並びが盤の警報窓(bwr/index.html の ANN)と、13〜22 の題が警報履歴だけの警報(js/bwr-bop.js の ALARM_DEF)と同じ
 *  - 文中の盤の番号(NN-NN)が、3号機の画面・部品のどこかにある。同じ番号が 2 つ以上の盤にある物は、盤の名(安全系・炉心・配管・保守)が前に付いている
 *  - 文書番号のつなぎ先の頁がある・警報窓から手順書へのつなぎ(js/difficulty.js・js/manwin.js) */
"use strict";
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = rd(`docs/html/${k}-bwr.html`));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/\u00a0/g, " "), sq = s => s.replace(/\s/g, "");
const src = rd("bwr/index.html"), bop = rd("js/bwr-bop.js"), all = src + bop + rd("bwr/bwr-ui.js") + rd("js/bwr-pipe.js") + rd("js/bwr-sysdiag.js") + rd("js/plant-pipe.js");
// 警報
const ann = [...src.match(/const ANN = \[([^]*?)\n\];/)[1].matchAll(/\["(\w+)","([^"]+)","[ct]"\]/g)].map(m => sq(m[2]));
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
ok(ann.length === 12 && wd.length === 22, "警報窓 12 枚・履歴だけの警報 10 種");
ann.forEach((n, i) => { if (n !== wd[i]) ok(false, `ARP-BWR-${String(i + 1).padStart(2, "0")} 盤「${n}」 手順書「${wd[i]}」`); });
const def = [...bop.match(/var ALARM_DEF = \[([^]*?)\n {2}\];/)[1].matchAll(/ja: '([^']+)'/g)].map(m => sq(m[1])), rest = wd.slice(12);
ok(rest.every(n => def.includes(n)), "履歴だけの警報の名前 " + rest.filter(n => !def.includes(n)).join(" "));
// 盤の番号
const cnt = {}; for (const m of src.matchAll(/class="(?:tagplate|tno)">(\d\d-\d\d)</g)) cnt[m[1]] = (cnt[m[1]] || 0) + 1;
for (const t of ["61-21", "62-21", "63-21", "64-21"]) cnt[t] = (cnt[t] || 0) + 1;   // 配管操作の区画
const main = src.slice(src.indexOf('id="mainView"'), src.indexOf('id="view-nis"'));   // 主操作盤の番号は、重なっていてもそのまま
const tags = new Map(), bare = [];
for (const k of books) {
  const t = txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "");
  for (const m of t.matchAll(/(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) tags.set(m[1], k);
  if (k === "emergency" || k === "quickstart" || k === "alarm") for (const m of t.matchAll(/（(\d\d-\d\d)）/g)) if (cnt[m[1]] > 1 && !main.includes(m[1])) bare.push(k + ":" + m[1]);
}
const miss = [...tags].filter(([t]) => !all.includes(t)); ok(!miss.length, `盤の番号 ${tags.size} 種が盤にある ${miss.join(" ")}`);
ok(!bare.length, `重なる番号に盤の名が付いている ${[...new Set(bare)].join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-bwr\.html)?#([A-Z]+-BWR-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
// 「EOP-BWR-NN の手順 k」の手順がある
const S = {}, D = {}; ["h", "p", "L", "tbl", "raw", "draw", "fig", "S", "N", "C", "proc"].forEach(k => D[k] = (...a) => ({ k, a }));
const bk = f => require("./manual/bwr/" + f + ".js")(D), wrong = [];
const docs = ["op", "arp", "eop"].flatMap(f => bk(f).docs);
docs.forEach(d => { S[d.no] = d.blocks.filter(b => b && b.k === "proc").flatMap(b => b.a[0]).filter(r => r.k === "S").map(r => r.a[1].length); });
docs.forEach(d => { const t = JSON.stringify(d.blocks); for (const m of t.matchAll(/((?:EOP|ARP|OP)-BWR-\d\d)[^、。"]{0,6}?の手順 (\d+)/g)) if (!S[m[1]] || S[m[1]].length < +m[2]) wrong.push(d.no + "→" + m[0]); for (const m of t.matchAll(/(BWR-\d\d の)?手順 (\d+)( へ| へ戻る)/g)) if (!m[1] && +m[2] > S[d.no].length) wrong.push(d.no + "→" + m[0]); });
ok(!wrong.length, "手順の番号の指し先がある " + wrong.join(" "));
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"bwr"/.test(rd("js/manwin.js")) && /PROC_KEYS = \{[^}]*bwr: true/.test(rd("js/manuals.js")), "手順書の窓に 3号機が入っている");
ok(!/"ARP-PWR-"/.test(rd("js/difficulty.js")), "警報窓のつなぎが 2号機だけに固定されていない");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-bwr.pdf`))), "PDF 5 冊");
ok(!/engine-bwr|\.js\b|模擬エンジン/.test(books.map(k => txt(H[k])).join("")), "プログラムの名前が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
