/* 6号機の手順書(docs/html/*-vver1200.html)が盤と合っているか。node tools/test_manual_vver1200.js
 *  - 警報処置手順書 01〜31 の題・並び・窓の位置が主操作盤の警報窓(vver1200/vver1200-ui.js の ALARMS)と、32〜34 の題がほかの盤の警報窓と同じ
 *  - 文中の盤の番号が、6号機の画面・部品のどこかにある(部品が 1 から数えて作る番号も含む)
 *  - 文書番号のつなぎ先の頁・「手順 k」の指し先がある・6号機の盤が手順書の窓を読み込んでいる */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-vver1200.html`)));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/\u00a0/g, " "), sq = s => s.replace(/\s/g, "");
const src = rd("vver1200/index.html"), ui = rd("vver1200/vver1200-ui.js"), tabs = rd("vver1200/vver1200-tabs.js").replace(/PPSHold\.panel\(/g, "/*>13-91<*/ PPSHold.panel("), all = src + ui + tabs + rd("vver1200/vver1200-pipe.js") + rd("js/ia-page.js");
// 警報
const ann = [...ui.match(/var ALARMS = \[([^]*?)\n  \];/)[1].matchAll(/\['(\w+)', '([^']+)'\]/g)].map(m => sq(m[2]));
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
ok(ann.length === 31 && wd.length === 34, `主操作盤の警報窓 ${ann.length} 枚・手順書 ${wd.length} 文書`);
const dif = ann.map((n, i) => n === wd[i] ? "" : `ARP-VVER1200-${String(i + 1).padStart(2, "0")} 盤「${n}」 手順書「${wd[i]}」`).filter(Boolean); ok(!dif.length, "警報窓の題と並び " + dif.join(" "));
const at = txt(H.alarm).match(/主操作盤 12-01\s*\d 段 \d 列/g) || [], pos = at.slice(0, 31).map((s, i) => { const m = s.match(/(\d) 段 (\d) 列/); return (m[1] - 1) * 7 + +m[2] === i + 1; }); ok(pos.length === 31 && pos.every(Boolean), "警報窓の位置(7 列)");
const rest = wd.slice(31).flatMap(s => s.split("・")), nm = sq(all); ok(rest.every(n => nm.includes(n)), "ほかの盤の警報の名前 " + rest.filter(n => !nm.includes(n)).join(" "));
// 盤の番号。部品が「'13-4' + (j + 2)」の形で作る番号は、頭が合えばよい
const pre = [...all.matchAll(/'(\d\d-\d)' ?\+/g)].map(m => m[1]), tags = new Map();
for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(?<![\dA-Z-])(\d\d-(?:\d[A-L]|\d\d?))(?![\d-])/g)) tags.set(m[1], k);
const miss = [...tags].filter(([t]) => !new RegExp("(^|[^\\d-])" + t + "(?![\\dA-Z-])").test(all) && !pre.includes(t.slice(0, 4))).map(a => a.join(":")); ok(tags.size > 60 && !miss.length, `盤の番号 ${tags.size} 種が盤にある ${miss.join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-vver1200\.html)?#([A-Z]+-VVER1200-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
// 「EOP-VVER1200-NN の手順 k」の手順がある
const S = {}, D = {}; ["h", "p", "L", "tbl", "raw", "draw", "fig", "S", "N", "C", "proc"].forEach(k => D[k] = (...a) => ({ k, a }));
const bk = f => require("./manual/vver1200/" + f + ".js")(D), wrong = [];
const docs = ["op", "arp", "eop"].flatMap(f => bk(f).docs);
docs.forEach(d => { S[d.no] = d.blocks.filter(b => b && b.k === "proc").flatMap(b => b.a[0]).filter(r => r.k === "S").map(r => r.a[1].length); });
docs.forEach(d => { const t = JSON.stringify(d.blocks); for (const m of t.matchAll(/((?:EOP|ARP|OP)-VVER1200-\d\d)[^、。"]{0,6}?の手順 (\d+)/g)) if (!S[m[1]] || S[m[1]].length < +m[2]) wrong.push(d.no + "→" + m[0]); for (const m of t.matchAll(/(VVER1200-\d\d の)?手順 (\d+)( へ| へ戻る)/g)) if (!m[1] && +m[2] > S[d.no].length) wrong.push(d.no + "→" + m[0]); });
ok(!wrong.length, "手順の番号の指し先がある " + wrong.join(" "));
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"vver1200"/.test(rd("js/manwin.js")) && /PROC_KEYS = \{[^}]*vver1200: true/.test(rd("js/manuals.js")), "手順書の窓に 6号機が入っている");
ok(!/"ARP-PWR-"/.test(rd("js/difficulty.js")), "警報窓のつなぎが 2号機だけに固定されていない");
ok(/js\/manuals\.js/.test(src) && /js\/manwin\.js/.test(src), "6号機の盤が手順書の窓を読み込んでいる");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-vver1200.pdf`))), "PDF 5 冊");
ok(!/engine-vver|\.js\b|模擬エンジン/.test(books.map(k => txt(H[k])).join("")), "プログラムの名前が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
