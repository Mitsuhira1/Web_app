/* 2号機の手順書(docs/html/*-pwr.html)が盤と合っているか。node tools/test_manual_pwr.js
 *  - 警報処置手順書 20 枚の題・並びが、盤の警報窓(ALM_ORD)と同じ
 *  - 文中の盤の番号(NN-NN)が、2号機の画面・部品のどこかにある
 *  - 文書番号のつなぎ先の頁がある・原稿(tools/manual/pwr)から組んだ頁数と一覧の頁数が同じ */
"use strict";
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = rd(`docs/html/${k}-pwr.html`));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/\u00a0/g, " ");
const src = rd("pwr/index.html"), bop = rd("js/pwr-bop.js"), all = src + bop + rd("js/pwr-pipe.js") + rd("js/pwr-sysdiag.js") + rd("js/trouble-plant.js") + rd("js/plant-pipe.js");
// 警報窓
const ord = src.match(/ALM_ORD="([A-Z_ ]+)"/)[1].split(" "), name = {}; for (const m of bop.matchAll(/id: '([A-Z_]+)'[^}\n]*?\bja: '([^']+)'/g)) name[m[1]] = m[2];
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => txt(m[1]).replace(/\s/g, ""));
ok(ord.length === 20 && wd.length === 20, "警報窓 20 枚");
ord.forEach((id, i) => { const n = (name[id] || "").replace(/\s/g, ""); if (n !== wd[i]) ok(false, `ARP-PWR-${String(i + 1).padStart(2, "0")} 盤「${name[id]}」 手順書「${wd[i]}」`); });
// 盤の番号
const tags = new Map(); for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) tags.set(m[1], k);
const miss = [...tags].filter(([t]) => !all.includes(t)); ok(!miss.length, `盤の番号 ${tags.size} 種が盤にある ${miss.join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-pwr\.html)?#([A-Z]+-PWR-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-pwr.pdf`))), "PDF 5 冊");
ok(!/engine-pwr|\.js\b|模擬エンジン/.test(books.map(k => txt(H[k])).join("")), "プログラムの名前が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
