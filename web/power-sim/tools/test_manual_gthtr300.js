/* 7号機の手順書(docs/html/*-gthtr300.html)が盤と合っているか。node tools/test_manual_gthtr300.js
 *  - 警報処置手順書 01〜25 の題・並びが主操作盤の警報窓(gthtr300/gthtr300-ui.js の ALARMS)と、26〜33 の表がほかの盤の警報窓(gthtr300-tabs.js の ann)と同じ
 *  - 文中の盤の番号: 番号だけの物は主操作盤に、盤の名(核計装・炉心・再生器・タービン・停止系・記録)が付いた物はその盤にある
 *  - 警報・保護の設定値が js/plants/engine-gthtr300.js を動かした値と同じ
 *  - 文書番号のつなぎ先・「手順 N」の指し先・窓とのつなぎ・PDF 5 冊 */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-gthtr300.html`)));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/&nbsp;|\u00a0/g, " "), sq = s => s.replace(/\s/g, "");
const html = rd("gthtr300/index.html"), ui = rd("gthtr300/gthtr300-ui.js"), tabs = rd("gthtr300/gthtr300-tabs.js").replace(/PPSHold\.panel\(/g, "/*>13-91<*/ PPSHold.panel(");
// 主操作盤の警報窓
const alm = [...ui.match(/var ALARMS = \[([^]*?)\n {2}\];/)[1].matchAll(/\['(\w+)', '([^']+)'\]/g)].map(m => sq(m[2]));
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
ok(alm.length === 25 && wd.length === 25 && alm.every((n, i) => n === wd[i]), "主操作盤の警報窓 25 枚の題と並び " + alm.filter((n, i) => n !== wd[i]).join(" "));
// ほかの盤の警報窓
const docOf = no => { const i = H.alarm.indexOf(`id="ARP-GTHTR300-${no}"`), j = H.alarm.indexOf(`id="ARP-GTHTR300-${+no + 1}"`); return i < 0 ? "" : sq(txt(H.alarm.slice(i, j < 0 ? undefined : j))); };
const anns = [...tabs.matchAll(/ann\('(\d\d-\d\d)', (\[\[[^]*?\]\])\)/g)].map(m => [m[1], eval(m[2]).map(a => sq(a[0]))]), order = ["13-82", "22-41", "34-31", "25-21", "22-31", "52-31", "54-21", "63-12"];
const lost = []; let na = 0;
anns.forEach(([t, w]) => { const d = docOf(26 + order.indexOf(t)); if (!d.includes(t)) lost.push(t); w.forEach(n => { na++;
  const p = n.replace(/高高$/, ""); if (!d.includes(n) && !(/^送風機[1-4]停止$/.test(n) && d.includes("送風機1〜4停止")) && !(p !== n && d.includes(p + "高・高高")) && !d.includes(n.replace(/高$/, "高・高高"))) lost.push(t + n); }); });
ok(anns.length === 8 && !lost.length, `ほかの盤の警報窓 ${anns.length} 面 ${na} 枚 ${lost.join(" ")}`);
// 盤の番号
// 各画面にある欄(tabs.js の LAYOUT)ごとに、欄の原稿(番号の札から次の欄の札まで)を集める
const LAY = eval("(" + tabs.match(/LAYOUT = (\{[^]*?\n  \})/)[1] + ")"), src0 = tabs.slice(0, tabs.indexOf("---- 記録"));
const heads = Object.values(LAY).flat(2).map(t => [t, Math.min(...["'" + t + "'", ">" + t + "<"].map(q => src0.indexOf(q)).filter(i => i >= 0))]).sort((a, b) => a[1] - b[1]);
const view = v => LAY[v].flat().map(t => { const i = heads.findIndex(h => h[0] === t); return src0.slice(heads[i][1], (heads[i + 1] || [])[1]); }).join("\n");
const PAN = { "核計装": view("nis"), "炉心": view("pri"), "タービン": view("tb"), "記録": tabs.slice(tabs.indexOf("var recH"), tabs.indexOf("LAYOUT = ")) };
const main = html + ui + rd("gthtr300/gthtr300-pipe.js") + rd("js/ia-page.js"); let prev = "", end = -1; const seen = new Set(), miss = new Set();
for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(核計装|炉心|タービン|記録)?( ?)(?<![\d-])(\d\d-\d\d|63-1)(?![\d-])/g)) {
  const p = m[1] && m[2] ? m[1] : m.index === end + 1 && m.input[end] === "・" ? prev : "", src = p ? PAN[p] : main; seen.add(p + m[3]); if (!src.includes(m[3])) miss.add(k + ":" + p + " " + m[3]);
  prev = p; end = m.index + m[0].length;   // 「炉心 22-05・22-06」の後ろの番号は、前と同じ盤
}
ok(seen.size > 40 && !miss.size, `盤の番号 ${seen.size} 種が、その盤にある ${[...miss].join(" / ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-gthtr300\.html)?#([A-Z]+-GTHTR300-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
const all = books.map(k => txt(H[k])).join("\n"), noDoc = [...new Set([...all.matchAll(/[A-Z]+-GTHTR300-\d\d/g)].map(m => m[0]))].filter(t => !books.some(k => H[k].includes(`id="${t}"`)));
ok(!noDoc.length, "文中の文書番号が全部ある " + noDoc.join(" "));
// 「手順 N」の指し先
const D = {}, S = {}, wrong = []; ["h", "p", "L", "tbl", "raw", "draw", "fig", "S", "N", "C", "proc"].forEach(k => D[k] = (...a) => ({ k, a }));
const docs = ["op", "arp", "eop"].flatMap(f => require(`./manual/gthtr300/${f}.js`)(D).docs); let sn = 0;
docs.forEach(d => { S[d.no] = d.blocks.filter(b => b && b.k === "proc").flatMap(b => b.a[0]).filter(r => r.k === "S").length; });
docs.forEach(d => { const t = JSON.stringify(d.blocks).replace(/<[^>]*>/g, "");
  for (const m of t.matchAll(/([A-Z]+-GTHTR300-\d\d) の手順 (\d+)(?: から (\d+))?/g)) { sn++; if (!(+m[2] <= S[m[1]] && +(m[3] || 1) <= S[m[1]])) wrong.push(d.no + "→" + m[0]); }
  for (const m of t.matchAll(/(GTHTR300-\d\d の)?手順 (\d+)( へ|へ| へ戻る)/g)) if (!m[1]) { sn++; if (+m[2] > S[d.no]) wrong.push(d.no + "→" + m[0]); } });
ok(sn > 40 && !wrong.length, `手順の番号の指し先 ${sn} か所 ${wrong.join(" / ")}`);
// 設定値(盤と同じ計算の中の数)
const eng = rd("js/plants/engine-gthtr300.js"), om = sq(txt(H.manual));
const V = [["出力高", "105%", /N_HI = this\.n > 1\.05/], ["炉出口高", "870℃", /T_OUT_HI = [^;]*> 870/], ["燃料温度高", "1,250℃", /FUEL_HI = [^;]*> 1250/], ["黒鉛温度高", "1,000℃", /GRAPH_HI = [^;]*> 1000/], ["He圧力高", "7.3MPa", /P_HI = pI > 7\.3/], ["圧縮機入口高", "40℃", /COMP_IN_HI = [^;]*> 40/], ["再生器入口高", "640℃", /REC_HI = [^;]*> 640/], ["過速度", "3,780rpm", /OVSP = this\.rpm > DEF\.rpmRated \* 1\.05/],
  ["炉出口温度高（21-12）", "900℃", /this\.tCoreOut > 900/], ["燃料温度高（21-13）", "1,400℃", /this\.tFuel > 1400/], ["He圧力高（22-11）", "7.6MPa", /this\.p > 7\.6/], ["過速度（51-01）", "3,960rpm", /this\.rpm > R \* 1\.1 /]];
const vb = V.filter(([a, b, r]) => !om.includes(a + b) || !r.test(eng)); ok(!vb.length, `設定値 ${V.length} 種 ${vb.map(v => v[0]).join(" ")}`);
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"gthtr300"/.test(rd("js/manwin.js")) && /PROC_KEYS = \{[^}]*gthtr300: true/.test(rd("js/manuals.js")) && /manuals\.js/.test(html) && /manwin\.js/.test(html), "手順書の窓に 7号機が入っている");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-gthtr300.pdf`))), "PDF 5 冊");
ok(!/engine-gthtr|\.js\b|模擬エンジン|承認/.test(all), "プログラムの名前・承認の欄が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
