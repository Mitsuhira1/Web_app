/* 4号機の手順書(docs/html/*-bn800.html)が盤と合っているか。node tools/test_manual_bn800.js
 *  - 警報処置手順書 39 枚の題・並びが、盤の警報窓(bn800/bn800-ui.js の ALARMS)と同じ。赤・黄の別が HEAVY と同じ
 *  - 文中の盤の番号が、4号機の画面のどこかにある。同じ番号が違う物に付いている時は、主操作盤の物か、盤の名(核計装・Na系・安全系)が前に付いている
 *  - 警報・АЗ の設定値が計算(engine-bn800.js)と同じ(窓が点く境目を計算で確かめる)
 *  - 文書番号のつなぎ先の頁がある・「手順 N」の N がある・PDF 5 冊・画面とのつなぎ */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-bn800.html`)));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/\u00a0/g, " "), sq = s => s.replace(/\s/g, "");
const ui = rd("bn800/bn800-ui.js"), tabs = rd("bn800/bn800-tabs.js").replace(/PPSHold\.panel\(/g, "/*>13-91<*/ PPSHold.panel("), html = rd("bn800/index.html"), nam = rd("bn800/bn800-turbmimic.js") + rd("bn800/bn800-namimic.js");
// 警報窓
const ann = [...ui.match(/var ALARMS = \[([^]*?)\n {2}\];/)[1].matchAll(/\['(\w+)', '([^']+)'\]/g)].map(m => [m[1], sq(m[2])]);
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1]))), heavy = ui.match(/var HEAVY = \{([^}]*)\}/)[1];
ok(ann.length === 39 && wd.length === 39, "警報窓 39 枚");
const page = i => { const s = H.alarm.indexOf(`id="ARP-BN800-${String(i + 1).padStart(2, "0")}"`), e = H.alarm.indexOf(`id="ARP-BN800-${String(i + 2).padStart(2, "0")}"`); return txt(H.alarm.slice(s, e < 0 ? undefined : e)); };
ann.forEach(([id, n], i) => { if (n !== wd[i]) ok(false, `ARP-BN800-${i + 1} 盤「${n}」 手順書「${wd[i]}」`); const red = new RegExp("\\b" + id + ":").test(heavy), t = page(i); if (!new RegExp("設定値" + (red ? "赤" : "黄")).test(sq(t))) ok(false, `ARP-BN800-${i + 1} ${n} の色`); });
// 盤の番号。主操作盤 = index.html の mainTab と ui.js の STRIPS・調節計、ほかの盤 = tabs.js
const main = html.slice(html.indexOf('id="mainTab"'), html.indexOf('id="nisTab"')) + ui.slice(ui.indexOf("var STRIPS"), ui.indexOf("var stripEls")), ma = [...ui.matchAll(/tag: '(\d\d-\d\d)'/g)].map(m => m[1]).concat([...(rd("bn800/bn800-pipe.js") + rd("js/ia-page.js")).matchAll(/[pP]late: "(\d\d-\d\d)"/g)].map(m => m[1]), ["31-31", "31-32", "31-33", "32-31", "32-32", "32-33", "62-02", "62-03", ...["61-01", "65-01"].filter(t => (rd("js/fix-page.js") + rd("js/ops47.js")).includes(t))]);
// 各画面にある欄(tabs.js の LAYOUT)ごとに、欄の原稿(番号の札から次の欄の札まで)を集める
const LAY = eval("(" + tabs.match(/LAYOUT = (\{[^]*?\n  \})/)[1] + ")"), src0 = tabs.slice(0, tabs.indexOf("---- 記録"));
const heads = Object.values(LAY).flat(2).map(t => [t, Math.min(...["'" + t + "'", ">" + t + "<"].map(q => src0.indexOf(q)).filter(i => i >= 0))]).sort((a, b) => a[1] - b[1]);
const view = v => LAY[v].flat().map(t => { const i = heads.findIndex(h => h[0] === t); return src0.slice(heads[i][1], (heads[i + 1] || [])[1]); }).join("\n");
const parts = { "核計装": view("nis"), "Na系": view("pri"), "タービン": view("tb"), "安全系": view("saf"), "記録": tabs.slice(tabs.indexOf("---- 記録"), tabs.indexOf("古い中身")) + rd("js/ops47.js") };
const has = (s, t) => s.includes("'" + t + "'") || s.includes(">" + t + "<") || (/^(13-2[2-5]|62-2[4-6]|62-5[2-4])$/.test(t) && s.includes("'" + t.slice(0, 4)));
const seen = new Set(), miss = [], bare = [];
for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(Na系|核計装|安全系|主操作盤)?[ 　]?(?<![\dA-Z-])((?:\d\d|A3)-\d\d?)(?![\d-])/g)) {
  const [, w, t] = m; seen.add((w ? w + " " : "") + t);
  if (w && w !== "主操作盤") { if (!has(parts[w], t) && !ma.includes(t)) miss.push(k + ":" + w + " " + t); continue; }
  const inMain = has(main, t) || ma.includes(t), n = Object.values(parts).filter(s => has(s, t)).length;
  if (!inMain && !n) miss.push(k + ":" + t); if (!inMain && n > 1 && !/^(33-01|56-|32-|37-|A3-)/.test(t)) bare.push(k + ":" + t);
}
ok(!miss.length, `盤の番号 ${seen.size} 種が盤にある ${[...new Set(miss)].join(" ")}`); ok(!bare.length, "重なる番号に盤の名が付いている " + [...new Set(bare)].join(" "));
// 設定値: 計算の状態を境目の前後に置き、窓・АЗ が変わるか
const E = require("../js/plants/engine-bn800.js");
const chk = (id, set, lo, hi, say) => { const f = v => { const s = E.createSimulator("rated"); s.step(1, 1); set(s, v); s.azActive = false; s._protect(0.1); return id === "SCRAM" ? s.azActive : !!s.alarms[id]; }; ok(f(lo) !== f(hi), `設定値 ${say}`); };
[["N_HI", (s, v) => s.n = v, 1.069, 1.071, "出力 高 107 %"], ["SCRAM", (s, v) => s.n = v, 1.099, 1.101, "АЗ 110 %"], ["PERIOD", (s, v) => s.period = v, 19.9, 20.1, "周期 短 20 秒"], ["SCRAM", (s, v) => s.period = v, 9.9, 10.1, "АЗ 周期 10 秒"],
  ["T_OUT_HI", (s, v) => s.tHot = v, 559.9, 560.1, "炉出口 560 ℃"], ["SCRAM", (s, v) => s.tHot = v, 574.9, 575.1, "АЗ 炉出口 575 ℃"], ["T_IN_HI", (s, v) => s.tCold = v, 374.9, 375.1, "炉入口 375 ℃"], ["FLOW_LO", (s, v) => { s.n = 1; s.flowFrac = v; }, .89, .91, "1次流量 90 %"], ["SCRAM", (s, v) => { s.n = 1; s.flowFrac = v; }, .59, .61, "АЗ 流量 60 %"],
  ["NA_LVL_LO", (s, v) => s.naLevel = s.naLevelProg - v, 149, 151, "Na 液位 150 mm"], ["SCRAM", (s, v) => s.naLevel = s.naLevelProg - v, 299, 301, "АЗ Na 液位 300 mm"], ["NA_LVL_HI", (s, v) => s.naLevel = v, 199, 201, "Na 液位 ＋200 mm"], ["COVER_HI", (s, v) => s.coverGas = v, .0899, .0901, "カバーガス 90 kPa"],
  ["SG_H2", (s, v) => s.h2Sg[1] = v, .29, .31, "SG 水素 0.3 ppm"], ["SCRAM", (s, v) => s.h2Sg[1] = v, 1.49, 1.51, "АЗ SG 水素 1.5 ppm"], ["STEAM_P_HI", (s, v) => s.steamP = v, 14.9, 15.1, "主蒸気 15 MPa"], ["STEAM_P_LO", (s, v) => s.steamP = v, 10.9, 11.1, "主蒸気 11 MPa"],
  ["VAC_LO", (s, v) => s.vacuum = v, 79.9, 80.1, "真空 80"], ["NA_FREEZE", (s, v) => s.tCold = v, 149.9, 150.1, "Na 150 ℃"]].forEach(a => chk(...a));
{ const mk = () => { const s = E.createSimulator("rated"); s.step(60, 1); return s; }, go = (s, t, f) => { for (let i = 0; i < t; i += 30) { s.step(30, 1); if (f) f(); } };
  let s = mk(), m = 0, mp = 0; s.scram("手動"); go(s, 3600, () => { m = Math.max(m, s.tCold); mp = Math.max(mp, s.steamP); }); ok(m > 410 && m < 425 && s.tCold > 367 && s.tCold < 375 && mp < 16, `АЗ の後、自動のままで炉入口は最高約 420 ℃・1 時間で約 370 ℃ (${m.toFixed(0)}・${s.tCold.toFixed(0)})、安全弁は開かない`);
  s.setFeedAuto(false); s.setFeedValve(.03); const u = s.tCold; go(s, 3600); ok(u - s.tCold > 40 && u - s.tCold < 70, `2 台 3 % で 1 時間に 40〜70 ℃ 下がる (${(u - s.tCold).toFixed(0)})`);
  s = mk(); m = 0; s.pump2Stop(0); go(s, 1800, () => m = Math.max(m, s.tHot)); ok(!s.azActive && m < 560 && s.tCold < 375 && Math.round(s.loadSet) === 484, "ГЦН-2 1 台停止は АП 55 %・484 MW で、АЗ にならない");
  s = mk(); s.feedPumps(1); s.setLoad(420); go(s, 1800); ok(!s.azActive && s.feedValve < 1 && s.tCold < 375, "給水ポンプ 1 台・420 MW で落ち着く");
  s = mk(); s.tgTrip("x"); go(s, 5400); ok(!s.azActive && s.n > .22 && s.n < .3 && s.tCold < 375, "タービントリップの後、並列しなくても 約 27 % で落ち着く"); }
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-bn800\.html)?#([A-Z]+-BN800-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
// 「手順 N」
const S = {}, D = {}; ["h", "p", "L", "tbl", "raw", "draw", "fig", "N", "C"].forEach(k => D[k] = () => 0); D.S = (t, a) => ({ s: a }); D.proc = r => ({ r });
const docs = ["op", "arp", "eop"].flatMap(f => require(`./manual/bn800/${f}.js`)(D).docs), wrong = []; let sn = 0;
docs.forEach(d => { const q = d.blocks.find(b => b && b.r); S[d.no] = q ? q.r.filter(x => x && x.s).map(x => x.s.length) : []; });
docs.forEach(d => { const t = JSON.stringify(d.blocks); for (const m of t.matchAll(/((?:EOP|ARP|OP)-BN800-\d\d)?( の)?手順 (\d+)(?: の ([a-z])\.)?/g)) { sn++; const s = S[m[1] || d.no]; if (!s[+m[3] - 1] || (m[4] && m[4].charCodeAt(0) - 96 > s[+m[3] - 1])) wrong.push(d.no + "→" + m[0]); } });
for (const f of ["om", "sim"]) for (const m of rd(`tools/manual/bn800/${f}.js`).matchAll(/((?:EOP|ARP|OP)-BN800-\d\d) の手順 (\d+)/g)) { sn++; if (!S[m[1]][+m[2] - 1]) wrong.push(f + "→" + m[0]); }
ok(sn > 40 && !wrong.length, `手順の番号 ${sn} か所 ${wrong.join(" / ")}`);
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"bn800"/.test(rd("js/manwin.js")) && /PROC_KEYS = \{[^}]*bn800: true/.test(rd("js/manuals.js")) && /js\/manuals\.js/.test(html) && /js\/manwin\.js/.test(html), "手順書の窓に 4号機が入っている");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-bn800.pdf`))), "PDF 5 冊");
ok(!/\bengine\b|\.js\b|模擬エンジン/.test(books.map(k => txt(H[k])).join("")), "プログラムの名前が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
