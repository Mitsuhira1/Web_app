/* 8号機の手順書(docs/html/*-steam.html)が盤と合っているか。node tools/test_manual_steam.js
 *  - 警報処置手順書 01〜16 の題・並びが主操作盤の警報窓(steam/index.html の ALM)と、17〜26 の題・タグが警報履歴(js/steam-bop.js の ALARM_DEF)と同じ
 *  - 文中の盤の番号: 番号だけの物は主操作盤に、盤の名(燃焼・ボイラ・給水・タービン・排煙・系統・記録)が付いた物はその盤にある
 *  - 文中の「 」のボタンの名が画面にある
 *  - 警報・保護の設定値が js/plants/engine-steam.js・js/steam-bop.js・js/bop-common.js の値と同じ。定格を動かした値が仕様の表と合う
 *  - 文書番号のつなぎ先・「手順 N」の指し先・窓とのつなぎ・PDF 5 冊 */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-steam.html`)));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/&nbsp;|\u00a0/g, " "), sq = s => s.replace(/\s/g, "");
const html = rd("steam/index.html"), bop = rd("js/steam-bop.js"), com = rd("js/bop-common.js"), eng = rd("js/plants/engine-steam.js"), pipe = rd("js/steam-pipe.js"), pv = rd("js/plants/pipe-valves.js");
// 警報窓と警報履歴
const alm = [...html.match(/const ALM = \[([^]*?)\n\];/)[1].matchAll(/\{ id: "(\w+)", t: "([^"]+)"/g)].map(m => sq(m[2]));
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
ok(alm.length === 16 && wd.length === 16 && alm.every((n, i) => n === wd[i]), "主操作盤の警報窓 16 枚の題と並び " + alm.filter((n, i) => n !== wd[i]).join(" "));
const docOf = no => { const i = H.alarm.indexOf(`id="ARP-STEAM-${no}"`), j = H.alarm.indexOf(`id="ARP-STEAM-${no + 1}"`); return i < 0 ? "" : sq(txt(H.alarm.slice(i, j < 0 ? undefined : j))); };
const defs = [...bop.match(/ALARM_DEF = \[([^]*?)\n {2}\];/)[1].matchAll(/id: '(\w+)', *ja: '([^']+)'/g)].map(m => [m[1], sq(m[2])]), WIN = ["DRUM_L_HI", "DRUM_L_LO", "DRUM_P_HI", "MS_T_HI", "DRAFT_ABN", "VAC_LO", "TG_TRIP", "MFT_TRIP"];
const own = defs.filter(d => !WIN.includes(d[0])), lost = own.filter((d, i) => { const t = docOf(17 + i); return !t.includes(d[0]) || !t.replace(/／/g, "/").includes(d[1]); });
ok(defs.length === 18 && own.length === 10 && !lost.length, `警報履歴だけの警報 ${own.length} 種 ${lost.join(" ")}`);
// 盤の番号
const view = v => { const i = html.indexOf(`id="view-${v}"`); if (i < 0) throw new Error("盤が無い " + v); const j = html.indexOf('class="bop-view', i + 20); return html.slice(i, j < 0 ? html.indexOf("<script", i) : j); };
const ids = [...html.matchAll(/id="view-(\w+)"/g)].map(m => m[1]), firstBop = html.search(/<section class="bop-view/);
const names = { "燃焼": "31-21", "ボイラ": "35-21", "タービン": "53-01", "排煙": "65-01", "記録": "71-01" }, PAN = {};
Object.entries(names).forEach(([k, no]) => { PAN[k] = ids.map(view).find(s => s.includes(">" + no + "<") && !s.includes('id="alarms"')) || ""; }); PAN["系統"] = pipe + rd("js/ia-page.js");
// 目盛りつきの操作部品は、画面が開いた時に PPSMA.add で盤に入る
const ma = [...html.matchAll(/^PPSMA\.add\(\{ id: "\w+"[^\n]*? tag: "([^"]+)"/gm)].map(m => m[1]); PAN["燃焼"] += ma.filter(t => /^34-/.test(t)); PAN["タービン"] += ma.filter(t => /^53-/.test(t));
const main = html.slice(html.indexOf('id="simStage"'), firstBop) + ma.filter(t => t === "41-02"); let prev = "", end = -1; const seen = new Set(), miss = new Set();
for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(燃焼|ボイラ|タービン|排煙|系統|記録)?( ?)(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) {
  const p = m[1] && m[2] ? m[1] : m.index === end + 1 && /[・〜]/.test(m.input[end]) ? prev : "", src = p ? PAN[p] : main; seen.add(p + m[3]); if (!src.includes(m[3])) miss.add(k + ":" + p + " " + m[3]);
  prev = p; end = m.index + m[0].length;
}
ok(seen.size > 70 && !miss.size, `盤の番号 ${seen.size} 種が、その盤にある ${[...miss].join(" / ")}`);
// 「 」を押す・回すのボタンの名
const ui = sq((html + pipe + rd("js/manwin.js") + rd("js/ctl-plants.js")).replace(/<br\s*\/?>/g, "").replace(/<[^>]*>/g, "§")), btn = new Set(), nob = [];
const all = books.map(k => txt(H[k])).join("\n");
for (const k of ["quickstart", "alarm", "emergency"]) for (const m of txt(H[k]).matchAll(/「([^「」]{1,14})」(?:を(?:\d+ 回|約 \d+ 秒)?押|に回|（\d\d-\d\d）を押)/g)) btn.add(sq(m[1]));
btn.forEach(b => { if (b !== "〇〇" && !ui.includes(b)) nob.push(b); }); ok(btn.size > 20 && !nob.length, `ボタンの名 ${btn.size} 種が画面にある ${nob.join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-steam\.html)?#([A-Z]+-STEAM-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
const noDoc = [...new Set([...all.matchAll(/(?:OM|OP|ARP|EOP|SIM)-STEAM-\d\d/g)].map(m => m[0]))].filter(t => !books.some(k => H[k].includes(`id="${t}"`)));
ok(!noDoc.length, "文中の文書番号が全部ある " + noDoc.join(" "));
// 「手順 N」の指し先
const D = {}, S = {}, wrong = []; ["h", "h3", "p", "L", "tbl", "raw", "draw", "fig", "S", "N", "C", "proc"].forEach(k => D[k] = (...a) => ({ k, a }));
const docs = ["op", "arp", "eop"].flatMap(f => require(`./manual/steam/${f}.js`)(D).docs); let sn = 0;
docs.forEach(d => { S[d.no] = d.blocks.filter(b => b && b.k === "proc").flatMap(b => b.a[0]).filter(r => r.k === "S").length; });
docs.forEach(d => { const t = JSON.stringify(d.blocks).replace(/<[^>]*>/g, "");
  for (const m of t.matchAll(/([A-Z]+-STEAM-\d\d) の手順 (\d+)(?: から (\d+))?/g)) { sn++; if (!(+m[2] <= S[m[1]] && +(m[3] || 1) <= S[m[1]])) wrong.push(d.no + "→" + m[0]); }
  for (const m of t.matchAll(/(STEAM-\d\d の)?手順 (\d+)( へ|へ| へ戻る)/g)) if (!m[1]) { sn++; if (+m[2] > S[d.no]) wrong.push(d.no + "→" + m[0]); } });
ok(sn > 60 && !wrong.length, `手順の番号の指し先 ${sn} か所 ${wrong.join(" / ")}`);
// 設定値(盤と同じ計算の中の数)
const om = sq(txt(H.manual)), src = html + eng + bop + com;
const V = [["水位高高", "＋200・＋280mm", /LEVEL_HIGH', this\.levelIndicatedMm > 200/], ["水位低低", "−200・−280mm", /LEVEL_LOW', this\.levelIndicatedMm < -200/], ["ドラム水位（21-01）", "＋280mm、−280mm", /levelIndicatedMm < -280 \|\| this\.levelIndicatedMm > 280/],
  ["ドラム圧高", "19.6・20.6MPa", /drumPressureMPa > 20\.6 \? "trip"/], ["電磁逃がし弁開", "ドラム圧力19.6MPa", /pDrum > 19\.6 \? 1/], ["バイパス開（負荷運転中）", "ドラム圧力19.2MPa", /lerp\(18\.65, P\.drumPressureRatedMPa \* 1\.03/], ["過熱器管温高", "600℃", /shMetalTempC > 600/], ["再熱温度高", "552℃", /reheatSteamTempC > 552/],
  ["炉内圧高", "＋60・−140、＋180・−220Pa", /furnaceDraftPa > 180 \|\| bs\.coal\.furnaceDraftPa < -220/], ["炉内圧異常（燃焼32-12）", "＋220Pa、−280Pa", /furnaceDraftPa > 220 \|\| coal\.furnaceDraftPa < -280/], ["給水流量低", "蒸気流量の75%", /steamFlowKgS \* 0\.75/], ["タービン振動高", "4.5・7.1mm/s", /vib > 7\.1[^\n]*vib > 4\.5/],
  ["給水調節弁閉", "ドラム水位＋300mm", /levelIndicatedMm > 300\) this\.feedTripped = true/], ["ミル停止", "ミル出口85℃", /outTempC > 85/], ["BFP-A・BFP-B停止", "脱気器水位0.35m、圧力0.14MPa", /da\.level < 0\.35 \|\| fc\.da\.press < 0\.14/]];
const vb = V.filter(([a, b, r]) => !om.includes(a + b) || !r.test(src)); ok(!vb.length, `設定値 ${V.length} 種 ${vb.map(v => v[0]).join(" ")}`);
// 定格を 10 分動かして、仕様・特性の値と比べる
globalThis.window = globalThis; globalThis.PPBopCommon = require("../js/bop-common.js"); globalThis.PPSFaults = require("../js/plants/faults.js"); globalThis.PPValves = require("../js/plants/pipe-valves.js");
const E = globalThis.PowerPlantSimSteam = require("../js/plants/engine-steam.js"), SB = require("../js/steam-bop.js");
const mk = () => { const s = E.createSteamSimulator("rated"); s.step(1e-4, 1); const b = new SB.SteamBOP(s, "rated"); return { s, b, run: t => { for (let i = 0; i < t * 2; i++) b.step(.5, 1); return b.getState().core; } }; };
const lim = (v, a, b) => v >= a && v <= b, r = mk().run(600);
ok(lim(r.grossMW, 595, 605) && lim(r.fuelFlowKgS * 3.6, 215, 227) && lim(r.steamFlowKgS * 3.6, 1870, 1930) && lim(r.reheatSteamTempC, 536, 544), `定格 ${r.grossMW.toFixed(0)} MW、石炭 ${(r.fuelFlowKgS * 3.6).toFixed(0)} t/h、蒸気 ${(r.steamFlowKgS * 3.6).toFixed(0)} t/h、再熱 ${r.reheatSteamTempC.toFixed(0)} ℃`);
const tm = (f, max) => { const x = mk(); x.run(60); f(x.s, x.b); let t = 0; while (t < max && x.run(1).burning) t++; return t; };
const T = [["給水ポンプ 2 台 停止", 21, (s, b) => { b.act("bfp-stop-1"); b.act("bfp-stop-2"); }], ["主蒸気止め弁 閉", 21, s => s.toggleMsv()], ["グランド蒸気 停止", 31, (s, b) => b.act("gland-stop")], ["給水ポンプ 1 台 停止、ランバック 不動作", 135, s => { s.injectFault({ type: "runback.fail" }); s.injectFault({ type: "pump.trip", target: "feed" }); }], ["「BPV 開」を押した", 180, s => s.toggleBpv()],
  ["ドラム水位計のずれ（1 分に 18 mm）", 16 * 60, s => s.injectFault({ type: "sensor", channel: "level", mode: "drift", value: 0.3 })], ["復水ポンプ 1 台 停止", 19 * 60, (s, b) => b.act("cp-stop-1")], ["真空ポンプ 停止", 38 * 60, (s, b) => b.act("vp-stop")]];
const word = s => s < 600 ? `約${s}秒` : `約${s / 60}分`, tr = T.map(([a, sec, f]) => [a, sec, tm(f, sec * 1.3)]), tb = tr.filter(([a, sec, t]) => Math.abs(t - sec) > Math.max(3, sec * .05) || !om.includes(sq(a) + word(sec))); ok(!tb.length, "MFT までの時間 " + tr.map(x => `${x[2]} 秒`).join("、") + tb.map(x => " " + x[0]).join(""));
// 予備が起動しない時・元弁 1 台の閉は MFT にならず、書いてある出力で落ち着く
const lv = f => { const x = mk(); x.run(60); f(x.s, x.b); return x.run(600); }, K = [["予備が起動しない", 336, s => { s.injectFault({ type: "pump.failStart" }); s.injectFault({ type: "pump.trip", target: "feed" }); }], ["予備あり", 499, s => s.injectFault({ type: "pump.trip", target: "feed" })], ["元弁 1 台 閉", 330, s => s.valveCmd("bsv1", false)], ["送風機 1 台", 330, s => s.injectFault({ type: "fan.trip" })], ["ミル 1 台", 567, s => s.injectFault({ type: "mill.trip" })], ["固定子冷却", 150, (s, b) => b.act("stator-off")]].map(([a, mw, f]) => [a, mw, lv(f)]), kb = K.filter(([a, mw, g]) => !g.burning || Math.abs(g.grossMW - mw) > 4);
ok(!kb.length, "落ち着く出力 " + K.map(k => `${k[0]} ${k[2].grossMW.toFixed(0)} MW`).join("、"));
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"steam"/.test(rd("js/manwin.js") + rd("js/ctl-plants.js")) && /PROC_KEYS = \{[^}]*steam: true/.test(rd("js/manuals.js")) && /manuals\.js/.test(html) && /manwin\.js/.test(html), "手順書の窓に 8号機が入っている");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-steam.pdf`))), "PDF 5 冊");
ok(!/engine-steam|\.js\b|模擬エンジン|承認/.test(all), "プログラムの名前・承認の欄が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
