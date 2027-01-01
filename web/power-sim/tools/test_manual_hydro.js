/* 10号機の手順書(docs/html/*-hydro.html)が盤と合っているか。node tools/test_manual_hydro.js
 *  - 警報処置手順書 01〜16 の題・並びが主操作盤の警報窓(hydro/index.html の ALMS)と、17〜23 の題・タグが警報履歴(js/hydro-bop.js の ALARM_DEF)と同じ
 *  - 文中の盤の番号: 番号だけの物は主操作盤に、盤の名(水路・号機・補機・系統・記録)が付いた物はその盤にある
 *  - 文中の「 」のボタンの名が画面にある
 *  - 警報・保護の設定値が計算の中の値と同じ。動かした値が仕様・台数と出力の表・負荷遮断・停止までの時間と合う
 *  - 文書番号のつなぎ先・「手順 N」の指し先・窓とのつなぎ・PDF 5 冊 */
"use strict";
const PL = require("./manual/places.js");   // 紙面の場所の名前(タブ › 欄)を、原稿の番号に戻して調べる
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = PL.back(rd(`docs/html/${k}-hydro.html`)));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/&nbsp;|\u00a0/g, " "), sq = s => s.replace(/\s/g, "");
const html = rd("hydro/index.html"), bop = rd("js/hydro-bop.js"), com = rd("js/bop-common.js"), eng = rd("js/plants/engine-hydro.js"), pipe = rd("js/hydro-pipe.js");
// 警報窓と警報履歴
const alm = [...html.match(/const ALMS=\[([^]*?)\n\];/)[1].matchAll(/\["(\w+)", *"([^"]+)"/g)].map(m => sq(m[2]));
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
ok(alm.length === 16 && wd.length === 16 && alm.every((n, i) => n === wd[i]), "主操作盤の警報窓 16 枚の題と並び " + alm.length + " " + alm.filter((n, i) => n !== wd[i]).join(" "));
const docOf = no => { const i = H.alarm.indexOf(`id="ARP-HYDRO-${no}"`), j = H.alarm.indexOf(`id="ARP-HYDRO-${no + 1}"`); return i < 0 ? "" : sq(txt(H.alarm.slice(i, j < 0 ? undefined : j))); };
// 窓と同じ物 9 種は文書を作らない
const defs = [...bop.match(/ALARM_DEF = \[([^]*?)\n {2}\];/)[1].matchAll(/id: '(\w+)', *ja: '([^']+)'/g)].map(m => [m[1], sq(m[2])]), WIN = ["UP_RES_LIM", "LO_RES_LIM", "SURGE_HI", "OVERSPD", "CAV_ROUGH", "BRG_T_HI", "OPU_P_LO", "UNIT_TRIP", "EMER_STOP"];
const own = defs.filter(d => !WIN.includes(d[0])), lost = own.filter((d, i) => { const t = docOf(17 + i); return !t.includes(d[0]) || !t.includes(d[1]); });
ok(defs.length === 16 && own.length === 7 && !lost.length, `警報履歴だけの警報 ${own.length} 種 ${lost.join(" ")}`);
// 盤の番号
const view = v => { const i = html.indexOf(`id="view-${v}"`); if (i < 0) throw new Error("盤が無い " + v); const j = html.indexOf('id="view-', i + 20); return html.slice(i, j < 0 ? html.indexOf("<script", i) : j); };
const PAN = { "水路": view("waterway"), "号機": view("units"), "記録": view("aux"), "系統": pipe };
const i0 = html.indexOf('id="viewMain"'), main = html.slice(i0, html.indexOf('id="view-', i0)) + html.slice(html.indexOf('id="desk"'), html.indexOf("<script", html.indexOf('id="desk"'))) + html.slice(html.indexOf('$("stripsLeft").innerHTML')) + "31-01 31-02 31-03"; let prev = "", end = -1; const seen = new Set(), miss = new Set();
for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(水路|号機|系統|記録)?( ?)(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) {
  const p = m[1] && m[2] ? m[1] : m.index === end + 1 && /[・〜、]/.test(m.input[end]) ? prev : "", src = p ? PAN[p] : main; seen.add(p + m[3]); if (!src.includes(m[3])) miss.add(k + ":" + p + " " + m[3]);
  prev = p; end = m.index + m[0].length;
}
ok(seen.size > 30 && !miss.size, `盤の番号 ${seen.size} 種が、その盤にある ${[...miss].join(" / ")}`);
// 「 」を押す・回すのボタンの名
const ui = sq((html + pipe + rd("js/manwin.js") + rd("js/ctl-plants.js") + rd("js/mastation.js")).replace(/<br\s*\/?>/g, "").replace(/<[^>]*>/g, "§")) + "下げ上げ閉開", btn = new Set(), nob = [];
const all = books.map(k => txt(H[k])).join("\n");
for (const k of ["quickstart", "alarm", "emergency"]) for (const m of txt(H[k]).matchAll(/「([^「」]{1,14})」(?:を(?:\d+ 回|続けて|約 \d+ 秒)?押|に回|（(?:号機 |水路 )?\d\d-\d\d）を押)/g)) btn.add(sq(m[1]));
btn.forEach(b => { if (b !== "〇〇" && !ui.includes(b)) nob.push(b); }); ok(btn.size > 15 && !nob.length, `ボタンの名 ${btn.size} 種が画面にある ${nob.join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-hydro\.html)?#([A-Z]+-HYDRO-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
const noDoc = [...new Set([...all.matchAll(/(?:OM|OP|ARP|EOP|SIM)-HYDRO-\d\d/g)].map(m => m[0]))].filter(t => !books.some(k => H[k].includes(`id="${t}"`)));
ok(!noDoc.length, "文中の文書番号が全部ある " + noDoc.join(" "));
// 「手順 N」の指し先
const D = {}, S = {}, wrong = []; ["h", "h3", "p", "L", "tbl", "raw", "draw", "fig", "S", "N", "C", "proc"].forEach(k => D[k] = (...a) => ({ k, a }));
const docs = ["op", "arp", "eop"].flatMap(f => require(`./manual/hydro/${f}.js`)(D).docs); let sn = 0;
docs.forEach(d => { S[d.no] = d.blocks.filter(b => b && b.k === "proc").flatMap(b => b.a[0]).filter(r => r.k === "S").length; });
docs.forEach(d => { const t = JSON.stringify(d.blocks).replace(/<[^>]*>/g, "");
  for (const m of t.matchAll(/([A-Z]+-HYDRO-\d\d) の手順 (\d+)(?: から (\d+))?/g)) { sn++; if (!(+m[2] <= S[m[1]] && +(m[3] || 1) <= S[m[1]])) wrong.push(d.no + "→" + m[0]); }
  for (const m of t.matchAll(/(HYDRO-\d\d の)?手順 (\d+)( へ|へ| へ戻る)/g)) if (!m[1]) { sn++; if (+m[2] > S[d.no]) wrong.push(d.no + "→" + m[0]); } });
ok(sn > 60 && !wrong.length, `手順の番号の指し先 ${sn} か所 ${wrong.join(" / ")}`);
// 設定値(盤と同じ計算の中の数)
const om = sq(txt(H.manual)), src = html + eng + bop + com;
const V = [["鉄管圧高", "5.0MPa", /press > 5\.0\) \? "y"/], ["鉄管圧高高", "5.8MPa", /press > 5\.8 \? "r"/], ["振動高", "脈動指標72%", /roughZoneIndex >= 0\.72/], ["振動領域", "脈動指標50%", /roughZoneIndex >= 0\.50/], ["キャビテーション", "余裕1.0", /cav\.margin < 1\.0/], ["上池低水位", "3%", /upperFrac < 0\.03/],
  ["上池高水位", "97%", /upperFrac > 0\.97/], ["下池高水位", "94%", /lowerLevelFrac > 0\.94/], ["過速度", "403rpm", /ratedSpeedRpm \* 1\.12/], ["軸受温高", "72℃・82℃", /maxBrg > 82 \? "r" : \(maxBrg > 72/], ["上池空", "3%", /upperLevelFrac < 0\.03/], ["揚水不可", "空気槽0.50MPa", /pressMPa < 0\.50/],
  ["圧油圧低（号機41-01）", "2.8MPa", /opu\.pressMPa < 2\.8/], ["スラスト軸受の温度（水路33-01）", "85℃", /thrustBrgC > 85/], ["地下サンプ（号機41-02）", "90%", /levelPct > 90/], ["排水1起動・停止（号機41-02）", "65%・25%", /levelPct > 65[^]{0,90}< 25/], ["排水2起動・停止（号機41-02）", "80%・35%", /levelPct > 80[^]{0,90}< 35/]];
const vb = V.filter(([a, b, r]) => !om.includes(a + b) || !r.test(src)); ok(!vb.length, `設定値 ${V.length} 種 ${vb.map(v => v[0]).join(" ")}`);
const ar = [[17, "7.5kPa超、12kPa超", /trashRackDpKPa > 12[^\n]*> 7\.5/], [16, "3.5MPa未満", /opu\.pressMPa < 3\.0[^\n]*< 3\.5/], [18, "0.60MPa未満、0.50MPa未満", /air\.pressMPa < 0\.50[^\n]*< 0\.60/], [19, "34℃超、42℃超", /tempC > 42[^\n]*> 34/], [20, "70%超、85%超", /levelPct > 85[^\n]*> 70/]];
const ab = ar.filter(([n, s, r]) => !docOf(n).includes(s) || !r.test(bop)); ok(!ab.length, `警報履歴の設定値 ${ar.length} 種 ${ab.map(a => a[0]).join(" ")}`);
// 修理の時間
const eo = sq(txt(H.emergency)), rt = Object.fromEntries([...bop.match(/REPAIR_T = \{([^]*?)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(m => [m[1], +m[2] / 60])), EQ = Object.fromEntries([...bop.match(/EQUIP = \{([^]*?)\}/)[1].matchAll(/(\w+): *'([^']+)'/g)].map(m => [m[1], sq(m[2]).replace(/\(.*\)/, "")]));
const rb = Object.entries(EQ).filter(([k, n]) => !eo.includes(n + rt[k] + "分")); ok(Object.keys(EQ).length === 10 && !rb.length, `修理の時間 ${Object.keys(EQ).length} 種 ${rb.map(r => r.join(rt[r[0]])).join(" ")}`);
// 動かした値
globalThis.window = globalThis; globalThis.PPBopCommon = require("../js/bop-common.js"); globalThis.PPSFaults = require("../js/plants/faults.js"); globalThis.PPValves = require("../js/plants/pipe-valves.js");
const E = require("../js/plants/engine-hydro.js"), HB = require("../js/hydro-bop.js"), FD = require("./manual/hydro/figdata.json");
const mk = (ic = "rated") => { const s = E.createHydroSimulator(ic), b = new HB.HydroBOP(s, ic, { malfunctions: false }); return { s, b, run: (t, f) => { let i = 0; for (; i < t * 4; i++) { if (f && f(s.getState())) break; b.step(.25, 1); } return i / 4; }, g: () => s.getState(), n: (n, m) => { s.setUnitsOnline(n); } }; };
const lim = (v, a, b) => v >= a && v <= b;
{ const x = mk(); x.run(60); const r = x.g(); ok(lim(r.grossMW, 1925, 1937) && lim(r.flowM3s, 590, 598) && lim(r.plantEfficiency * 100, 85, 87), `定格 ${r.grossMW.toFixed(0)} MW、${r.flowM3s.toFixed(0)} m³/s、効率 ${(r.plantEfficiency * 100).toFixed(1)} %`); }
{ const x = mk("pumping"); x.run(120); const r = x.g(); ok(lim(r.pumpInputMW, 1860, 1880) && lim(Math.abs(r.flowM3s), 445, 453), `揚水 ${r.pumpInputMW.toFixed(0)} MW、${Math.abs(r.flowM3s).toFixed(0)} m³/s`); }
const hydroLineup = x => { for (let k = 1; k <= 6; k++) x.s.valveCmd("dg" + k, true); x.run(125); for (let k = 1; k <= 6; k++) x.s.valveCmd("byp" + k, true); x.run(22); for (let k = 1; k <= 6; k++) x.s.valveCmd("iv" + k, true); x.run(62); for (let k = 1; k <= 6; k++) x.s.valveCmd("byp" + k, false); x.run(22); x.b.syncUnits(); };
{ // 起動: 台数に関係なく約 2 分で並列する
  const t = n => { const x = mk("standby"); hydroLineup(x); x.run(10); x.n(n); x.s.setPowerDemandMW(100); x.b.act("grp-1-gen"); const v = x.run(300, g => g.synchronized); x.run(60); return [v, x.g().grossMW, x.b.units.filter(u => u.mode === "gen").length]; }, a = [1, 2, 6].map(t);
  ok(a.every((v, i) => lim(v[0], 105, 120) && lim(v[1], 97, 103) && v[2] === [1, 2, 6][i]), `1・2・6 台の起動 ${a.map(v => v[0] + " 秒").join("、")}で並列`); }
{ // 保護: 過速度・振動・上池・下池・水が来ない台
  const x = mk(); x.run(10); x.s.injectFault({ type: "gv.stuck" }); x.s.commandLoadRejection(12); let m = 0; x.run(100, g => { m = Math.max(m, g.speedRpm); }); ok(x.s.tripCause === "過速度" && m < 516 && x.s.pvPos("iv1") === 0, `固着+遮断 ${m.toFixed(0)} rpm、入口弁 閉`);
  const y = mk("load50"); y.n(6); let t = 0; for (; t < 3600 && y.s.mode === "generate"; t++) y.b.step(1, 1); ok(lim(t / 60, 39, 44) && !y.s.coverFail, `帯の中で ${(t / 60).toFixed(0)} 分で保護停止`);
  const V = 17380000, z = mk(); z.s.upperVolumeM3 = V * .03; z.s.lowerVolumeM3 = V * .97; t = z.run(1200, g => g.mode !== "generate" || g.isolated); ok(lim(t / 60, 9, 12) && z.s.tripCause, `上池 3 % から ${(t / 60).toFixed(0)} 分で停止`);
  const w = mk(); w.run(5); w.b.act("unit-2-iv-close"); t = w.run(90, () => w.b.units[1].mode === "stop"); ok(lim(t, 35, 55) && w.b.units[0].mode === "gen", `運転中の 2号の入口弁を閉じると ${t} 秒で 2号だけ止まる`); }
{ // 負荷遮断から並列し直す
  const x = mk(); x.run(10); x.s.commandLoadRejection(12); const t = x.run(300, g => g.speedRpm < 366 && g.t > 30); x.b.act("resync"); const u = x.run(60, g => g.synchronized); ok(lim(t, 100, 125) && u < 20, `${t} 秒で 366 rpm、投入から ${u} 秒で並列`); }
{ const x = mk("standby"); hydroLineup(x); x.n(6); x.s.setMode("pump"); const t = x.run(400, g => g.synchronized); ok(lim(t, 235, 245), `揚水は ${t} 秒で並列`); }
{ // 出してよい出力の表: 全水位で帯に入らない
  const T = [...txt(H.quickstart.slice(H.quickstart.indexOf("台数ごとの出してよい出力"))).matchAll(/(\d) 台\s*([\d,]+)(?:〜([\d,]+))? MW(?: 以上)?/g)].slice(0, 6).map(m => [+m[1], +m[2].replace(",", ""), m[3] ? +m[3].replace(",", "") : 9999]);
  const bad = T.filter(([n, lo, hi]) => FD.band.some(r => r[1] === n && (lo < r[4] || (hi < 9999 && hi > r[2])))); ok(T.length === 6 && !bad.length, `台数ごとの保ってよい出力 ${T.map(a => a.join("-")).join(" ")} ${bad.length ? "NG " + bad.join("/") : ""}`); }
{ const f = (tc, R, P) => { const x = mk(); x.run(10); x.s.commandLoadRejection(tc); let n = 0, p = 0; for (let i = 0; i < 1000; i++) { x.b.step(.04, 1); const g = x.g(); n = Math.max(n, g.speedRpm); p = Math.max(p, (g.netHeadM + g.surgeHeadM) * 998 * 9.80665 / 1e6); } return [Math.abs(n - R) < 5 && Math.abs(p - P) < .1, `${tc} 秒 ${n.toFixed(0)} rpm・${p.toFixed(2)} MPa`]; }, r = [[12, 482, 4.8], [6, 458, 5.9], [3.6, 443, 7.4]].map(a => f(...a)); ok(r.every(a => a[0]), "負荷遮断 " + r.map(a => a[1]).join("、")); }
const tr = [["軸受冷却水ポンプ2台約32秒", 32, "cw-stop-"], ["圧油ポンプ2台約42秒", 42, "opu-stop-"]].map(([t, sec, a]) => { const x = mk(); x.run(60); x.b.act(a + 1); x.b.act(a + 2); return [t, sec, x.run(200, g => g.isolated)]; });
ok(tr.every(([t, s, v]) => om.includes(t) && Math.abs(v - s) <= 2), "全機停止までの時間 " + tr.map(t => t[2] + " 秒").join("、"));
{ const x = mk(); x.run(60); x.b.act("cw-stop-1"); x.b.act("cw-stop-2"); x.run(16); x.b.act("cw-start-1"); x.b.act("cw-start-2"); x.run(180); ok(!x.g().isolated && x.b.units[0].thrustBrgC < 65, `冷却水を 16 秒後に戻す 軸受 ${x.b.units[0].thrustBrgC.toFixed(0)} ℃`); }
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"hydro"/.test(rd("js/manwin.js")) && /PROC_KEYS = \{[^}]*hydro: true/.test(rd("js/manuals.js")) && /manuals\.js/.test(html) && /manwin\.js/.test(html), "手順書の窓に 10号機が入っている");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-hydro.pdf`))), "PDF 5 冊");
ok(!/engine-hydro|\.js\b|模擬エンジン|承認/.test(all), "プログラムの名前・承認の欄が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
