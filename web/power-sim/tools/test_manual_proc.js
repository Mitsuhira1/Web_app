/* 新しい書式の手順書(docs/html/*-<号機>.html)が盤と合っているか。node tools/test_manual_proc.js [号機…]
 *  - 警報処置手順書の題・並び・枚数が、盤の警報窓と同じ
 *  - 文中の盤の番号(NN-NN)が、その号機の画面・部品のどこかにある
 *  - 文書番号のつなぎ先の頁がある・マニュアルの窓とメニューに入っている・PDF がある
 *  - ほかの号機の文書番号、プログラムの名前が本文に無い */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"];
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/\u00a0/g, " ");
// 盤の警報窓の字(置いてある順)
const UNITS = {
  pwr: { js: ["pwr-bop", "pwr-pipe", "pwr-sysdiag"], ann(src, bop) { const name = {}; for (const m of bop.matchAll(/id: '([A-Z_]+)'[^}\n]*?\bja: '([^']+)'/g)) name[m[1]] = m[2]; const o = src.match(/ALM_ORD="([A-Z_ ]+)"/)[1].split(" "); return [...["FUEL_TEMP_HIGH", "MFP_DAMAGE", "WATER_HAMMER", "XE_HIGH"], ...o].map(k => name[k]); } }, // ALM_ORD に無い 4 枚は、盤では先に並ぶ
  bwr: { js: ["bwr-bop", "bwr-pipe", "bwr-sysdiag"], ann: src => [...src.match(/const ANN = \[([^]*?)\n\];/)[1].matchAll(/\["\w+","([^"]+)","\w"\]/g)].map(m => m[1]) }
};
const listed = (f, re) => (rd(f).match(re) || ["", ""])[1], win = listed("js/manwin.js", /PROC_UNITS = \[([^\]]*)\]/), men = listed("js/manuals.js", /PROC_KEYS = \{([^}]*)\}/);
for (const u of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(UNITS)) {
  const D = UNITS[u], K = u.toUpperCase(), H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-${u}.html`))); console.log("== " + u);
  const src = rd(u + "/index.html"), bop = rd(`js/${D.js[0]}.js`), all = src + D.js.concat("trouble-plant", "plant-pipe", "ia-page").map(f => rd(`js/${f}.js`)).join("") + ["pwr/pwr-pipe-ext.js"].filter(f => f.startsWith(u + "/")).map(rd).join("");
  const ann = D.ann(src, bop), sp = s => (s || "").replace(/\s/g, ""), wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sp(txt(m[1])));
  const dif = ann.map((n, i) => sp(n) === wd[i] ? "" : `ARP-${K}-${String(i + 1).padStart(2, "0")} 盤「${n}」 手順書「${wd[i]}」`).filter(Boolean);
  ok(ann.length >= 12 && ann.length === wd.length && !dif.length, `警報窓 ${ann.length} 枚 ${dif.join(" ")}`);
  const tags = new Map(); for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) tags.set(m[1], k);
  const miss = [...tags].filter(([t]) => !all.includes(t)); ok(tags.size > 30 && !miss.length, `盤の番号 ${tags.size} 種が盤にある ${miss.join(" ")}`);
  let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(new RegExp(`href="(?:([a-z]+)-${u}\\.html)?#([A-Z]+-${K}-\\d\\d)"`, "g"))) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
  ok(n > 40 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
  const oth = books.flatMap(k => [...txt(H[k].replace(/<\/t[dh]>/g, " ")).matchAll(/\b(?:EOP|OP|ARP|OM|SIM)-([A-Z0-9]+)/g)].filter(m => m[1] !== K).map(m => k + ":" + m[0])); ok(!oth.length, "ほかの号機の文書番号が無い " + oth.join(" "));
  ok(win.includes(`"${u}"`) && new RegExp(`\\b${u}: true`).test(men), "マニュアルの窓とメニューに入っている");
  ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-${u}.pdf`))), "PDF 5 冊");
  ok(!/engine-|\.js\b|模擬エンジン/.test(books.map(k => txt(H[k])).join("")), "プログラムの名前が本文に無い");
}
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
