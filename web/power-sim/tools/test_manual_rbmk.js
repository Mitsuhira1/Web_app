/* 1号機の手順書(docs/html/*-rbmk.html)が盤と合っているか。node tools/test_manual_rbmk.js
 *  - 警報処置手順書 21 枚の題・並びが、盤の警報窓(js/app.js の TILEDEF)と同じ
 *  - 文中の盤の番号(NN-NN)が、1号機の画面・部品のどこかにある
 *  - 警報履歴だけに出る警報(ARP-RBMK-22)が、js/rbmk-bop.js の警報を落としていない
 *  - 文書番号のつなぎ先の頁がある・「手順 N へ」の N がある・PDF 5 冊がある */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-rbmk.html`)));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/\u00a0/g, " ");
const app = rd("js/app.js"), bop = rd("js/rbmk-bop.js"), all = rd("rbmk.html") + app + bop + ["rbmk-pipe", "rbmk-ui", "rbmk-sysdiag", "rbmk-turbmimic", "ctl-plants", "trouble-ui", "ia-page", "instr-sound"].map(f => rd(`js/${f}.js`)).join("") + [...rd("js/rbmk-pipe.js").matchAll(/plate: "(\d\d-2)1"/g)].map(m => " " + m[1] + "5").join("");   // 配管操作の調節弁の札は、区画の札の末尾を 5 にした物
// 警報窓
const tile = [...app.match(/TILEDEF=\[([^]*?)\]\];/)[0].matchAll(/\['([A-Z0-9_]+)','([^']+)'\]/g)].map(m => [m[1], m[2]]);
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => txt(m[1]).replace(/\s/g, ""));
const grp = tile.splice(21); ok(tile.length === 21 && wd.length === 21 && grp.length === 14, "警報窓 21 枚と、系統ごとの窓 14 枚");
tile.forEach(([, n], i) => { if (n.replace(/\s/g, "") !== wd[i]) ok(false, `ARP-RBMK-${String(i + 1).padStart(2, "0")} 盤「${n}」 手順書「${wd[i]}」`); });
// 盤の番号
const tags = new Map(); for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) tags.set(m[1], k);
const miss = [...tags].filter(([t]) => !all.includes(t)); ok(!miss.length, `盤の番号 ${tags.size} 種が盤にある ${miss.join(" ")}`);
// 履歴だけの警報: 盤の札の番号が ARP-RBMK-22 にある
const iH = H.alarm.indexOf('id="ARP-RBMK-22"'), tH = txt(H.alarm.slice(iH)), his = [...bop.slice(bop.indexOf("function alarmsOf")).matchAll(/add\('([A-Z0-9_]+)', '(\d\d-\d\d)[^']*', '([^']+)'/g)].filter(m => !tile.some(t => t[0] === m[1])).map(m => [m[2], m[3]]);
const alias = { "43-02": "43-01", "40-05": "補給水ポンプ 起動失敗", "61-02": "61-01", "61-03": "61-01" };
const lost = his.filter(([t]) => !tH.includes(alias[t] || t)); ok(iH > 0 && his.length > 25 && !lost.length, `警報履歴だけの警報 ${his.length} 種 ${lost.join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-rbmk\.html)?#([A-Z]+-RBMK-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
// 「文書番号 の手順 N」の N が、その文書の手順の数の中にある
const steps = {}; const D = { h: () => 0, p: () => 0, L: () => 0, tbl: () => 0, raw: () => 0, draw: () => 0, fig: () => 0, N: () => 0, C: () => 0, S: (t, a) => ({ s: a }), proc: r => ({ n: r.filter(x => x && x.s).length }) };
for (const f of ["op", "arp", "eop"]) require(`./manual/rbmk/${f}.js`)(D).docs.forEach(d => { const q = d.blocks.find(b => b && b.n); if (q) steps[d.no] = q.n; });
const sb = []; let sn = 0; for (const k of books) for (const m of txt(H[k]).matchAll(/([A-Z]+-RBMK-\d\d) の手順 ?(\d+)(?: から (\d+))?/g)) { sn++; if (!(+m[2] <= steps[m[1]] && +(m[3] || 1) <= steps[m[1]])) sb.push(m[0]); }
ok(sn > 20 && !sb.length, `手順の番号 ${sn} か所 ${sb.join(" / ")}`);
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-rbmk.pdf`))), "PDF 5 冊");
ok(!/\bengine\b|\.js\b|模擬エンジン/.test(books.map(k => txt(H[k])).join("")), "プログラムの名前が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
