/* 9号機の手順書(docs/html/*-gtcc.html)が盤と合っているか。node tools/test_manual_gtcc.js
 *  - 警報処置手順書 01〜12 の題・並びが主操作盤の警報窓(gtcc/index.html の #annunGrid)と、13〜23 の題・タグが警報履歴(js/gtcc-bop.js の ALARM_DEF)と同じ
 *  - 文中の盤の番号: 番号だけの物は主操作盤に、盤の名(吸気・HRSG・ST・系統・記録)が付いた物はその盤にある
 *  - 文中の「 」のボタンの名が画面にある
 *  - 警報・保護の設定値が計算の中の値と同じ。動かした値が仕様・負荷の表・トリップまでの時間と合う
 *  - 文書番号のつなぎ先・「手順 N」の指し先・窓とのつなぎ・PDF 5 冊 */
"use strict";
const fs = require("fs"), path = require("path"), B = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(B, f), "utf8");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const books = ["manual", "quickstart", "alarm", "emergency", "guide"], H = {}; books.forEach(k => H[k] = rd(`docs/html/${k}-gtcc.html`));
const txt = h => h.replace(/<br\s*\/?>/g, "").replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, "").replace(/&nbsp;|\u00a0/g, " "), sq = s => s.replace(/\s/g, "");
const html = rd("gtcc/index.html"), bop = rd("js/gtcc-bop.js"), com = rd("js/bop-common.js"), eng = rd("js/plants/engine-gtcc.js"), pipe = rd("js/gtcc-pipe.js"), ext = rd("js/gtcc-ext-ui.js");
// 警報窓と警報履歴
const alm = [...html.slice(html.indexOf('id="annunGrid"'), html.indexOf('id="stripSect"')).matchAll(/id="al\w+"[^>]*>([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
const wd = [...H.alarm.matchAll(/<div class="wd">([^]*?)<\/div>/g)].map(m => sq(txt(m[1])));
ok(alm.length === 12 && wd.length === 12 && alm.every((n, i) => n === wd[i]), "主操作盤の警報窓 12 枚の題と並び " + alm.length + " " + alm.filter((n, i) => n !== wd[i]).join(" "));
const docOf = no => { const i = H.alarm.indexOf(`id="ARP-GTCC-${no}"`), j = H.alarm.indexOf(`id="ARP-GTCC-${no + 1}"`); return i < 0 ? "" : sq(txt(H.alarm.slice(i, j < 0 ? undefined : j))); };
const defs = [...bop.match(/ALARM_DEF = \[([^]*?)\n {2}\];/)[1].matchAll(/id: '(\w+)', *ja: '([^']+)'/g)].map(m => [m[1], sq(m[2])]), WIN = ["EXH_T_HI", "HP_LVL_ABN", "VAC_LO", "ST_TRIP", "GT_TRIP"];
const own = defs.filter(d => !WIN.includes(d[0])), lost = own.filter((d, i) => { const t = docOf(13 + i); return !t.includes(d[0]) || !t.includes(d[1]); });
ok(defs.length === 16 && own.length === 11 && !lost.length, `警報履歴だけの警報 ${own.length} 種 ${lost.join(" ")}`);
// 盤の番号
const view = v => { const i = html.indexOf(`id="view-${v}"`); if (i < 0) throw new Error("盤が無い " + v); const j = html.indexOf('id="view-', i + 20); return html.slice(i, j < 0 ? html.indexOf("<script", i) : j); };
const PAN = { "吸気": view("air"), "HRSG": view("hrsg") + ext.match(/tag: '45-06'/), "ST": view("turb"), "記録": view("aux"), "系統": pipe + rd("js/ia-page.js") };
// 欄は、HTML に書いた所と違うタブに並ぶことがある(gtcc-board.js の割り付け)。割り付けに出てくるタブへ移して調べる
{ const G = rd("gtcc/gtcc-board.js"), T = { "吸気": "air", "HRSG": "hrsg", "ST": "turb", "記録": "aux" };
  const on = t => new Set([...G.matchAll(new RegExp(`^ {6}${t}: \\[\\[.*`, "gm"))].flatMap(m => m[0].match(/\d\d-\d\d/g) || []));
  const tag = x => `<span class="tagplate">${x}</span>`;
  for (const a in T) for (const x of on(T[a])) for (const b in T) if (b !== a && PAN[b].includes(tag(x)) && !PAN[a].includes(tag(x)) && !on(T[b]).has(x)) { PAN[a] += tag(x); PAN[b] = PAN[b].replace(tag(x), ""); } }
const main = html.slice(html.indexOf('id="mainView"'), html.indexOf('id="extView"')) + html.match(/const STRIPS=\[[^]*?\n\];/)[0] + html.match(/PPSMA\.add\(\{id:"load"[^\n]*/)[0]; let prev = "", end = -1; const seen = new Set(), miss = new Set();
for (const k of books) for (const m of txt(H[k]).replace(/20\d\d-\d\d-\d\d/g, "").matchAll(/(吸気|HRSG|ST|系統|記録)?( ?)(?<![\d-])(\d\d-\d\d)(?![\d-])/g)) {
  const p = m[1] && m[2] ? m[1] : m.index === end + 1 && /[・〜]/.test(m.input[end]) ? prev : "", src = p ? PAN[p] : main; seen.add(p + m[3]); if (!src.includes(m[3])) miss.add(k + ":" + p + " " + m[3]);
  prev = p; end = m.index + m[0].length;
}
ok(seen.size > 60 && !miss.size, `盤の番号 ${seen.size} 種が、その盤にある ${[...miss].join(" / ")}`);
// 「 」を押す・回すのボタンの名
const ui = sq((html + pipe + ext + rd("js/manwin.js") + rd("js/ctl-plants.js")).replace(/<br\s*\/?>/g, "").replace(/<[^>]*>/g, "§")) + "下げ上げ閉開", btn = new Set(), nob = [];
const all = books.map(k => txt(H[k])).join("\n");
for (const k of ["quickstart", "alarm", "emergency"]) for (const m of txt(H[k]).matchAll(/「([^「」]{1,14})」(?:を(?:\d+ 回|続けて|約 \d+ 秒)?押|に回|（\d\d-\d\d）を押)/g)) btn.add(sq(m[1]));
btn.forEach(b => { if (!ui.includes(b)) nob.push(b); }); ok(btn.size > 15 && !nob.length, `ボタンの名 ${btn.size} 種が画面にある ${nob.join(" ")}`);
// 文書番号のつなぎ
let n = 0; const bad = []; for (const k of books) for (const m of H[k].matchAll(/href="(?:([a-z]+)-gtcc\.html)?#([A-Z]+-GTCC-\d\d)"/g)) { n++; if (!H[m[1] || k].includes(`id="${m[2]}"`)) bad.push(k + ":" + m[2]); }
ok(n > 50 && !bad.length, `文書番号のつなぎ ${n} か所 ${bad.join(" ")}`);
const noDoc = [...new Set([...all.matchAll(/(?:OM|OP|ARP|EOP|SIM)-GTCC-\d\d/g)].map(m => m[0]))].filter(t => !books.some(k => H[k].includes(`id="${t}"`)));
ok(!noDoc.length, "文中の文書番号が全部ある " + noDoc.join(" "));
// 「手順 N」の指し先
const D = {}, S = {}, wrong = []; ["h", "h3", "p", "L", "tbl", "raw", "draw", "fig", "S", "N", "C", "proc"].forEach(k => D[k] = (...a) => ({ k, a }));
const docs = ["op", "arp", "eop"].flatMap(f => require(`./manual/gtcc/${f}.js`)(D).docs); let sn = 0;
docs.forEach(d => { S[d.no] = d.blocks.filter(b => b && b.k === "proc").flatMap(b => b.a[0]).filter(r => r.k === "S").length; });
docs.forEach(d => { const t = JSON.stringify(d.blocks).replace(/<[^>]*>/g, "");
  for (const m of t.matchAll(/([A-Z]+-GTCC-\d\d) の手順 (\d+)(?: から (\d+))?/g)) { sn++; if (!(+m[2] <= S[m[1]] && +(m[3] || 1) <= S[m[1]])) wrong.push(d.no + "→" + m[0]); }
  for (const m of t.matchAll(/(GTCC-\d\d の)?手順 (\d+)( へ|へ| へ戻る)/g)) if (!m[1]) { sn++; if (+m[2] > S[d.no]) wrong.push(d.no + "→" + m[0]); } });
ok(sn > 60 && !wrong.length, `手順の番号の指し先 ${sn} か所 ${wrong.join(" / ")}`);
// 設定値(盤と同じ計算の中の数)
const om = sq(txt(H.manual)), src = html + eng + bop + com;
const V = [["排ガス温度高", "780℃", /'EXH_HIGH', this\.cycle\.exhaustTempC > 780/], ["排ガス温度高高", "800℃", /exhaustTempLimitC: 800/], ["TIT高", "1,645℃", /titC > d\.titLimitC - 5/], ["HP水位低低", "−200mm", /alLvlLo:st\.hpLevelMm<-200/], ["HP水位高高", "＋200mm", /alLvlHi:st\.hpLevelMm>200/],
  ["HP圧力高", "17.5MPa", /alPrsHi:st\.hpSteamPressureMPa>17\.5/], ["主蒸気温度低", "480℃", /hpSteamTempC<480/], ["復水器真空低", "12kPa", /'COND_VAC_LOW', this\.condPressureKPa > 12/], ["燃料ガス圧低", "3.0MPa", /alFuelLo:fuelP<3\.0/],
  ["HPドラム水位低低", "−450mm以下が2秒", /hpLevelMm <= -450/], ["HPドラム水位高高", "＋350mm以上が2秒", /hpLevelMm >= 350/], ["ランバック", "負荷設定に42MW以上届かず90秒", /stPowerMW > 42/], ["1段動翼メタル（吸気33-03）", "945℃", /bladeTempC > 945/], ["燃焼振動（吸気32-02）", "9.5kPa", /combDynKPa > 9\.5/], ["サージ余裕（吸気22-06）", "3.5%", /surgeMarginPct < 3\.5/], ["過速度", "3,360rpm", /speedFrac > 1\.12/],
  ["復水器真空低（HRSG55-02）", "65kPa", /cond\.vac < 65/], ["抽気弁開（吸気22-11）", "約2,640rpm未満", /spdF < 0\.88/], ["CEP停止（HRSG56-01）", "ホットウェル−340mm", /hw\.level < -340/]];
const vb = V.filter(([a, b, r]) => !om.includes(a + b) || !r.test(src)); ok(!vb.length, `設定値 ${V.length} 種 ${vb.map(v => v[0]).join(" ")}`);
const ar = [[13, "905℃超、930℃超", /bladeTempC > 930[^\n]*bladeTempC > 905/], [14, "1.3kPa超、2.2kPa超", /inletDpKPa > 2\.2[^\n]*> 1\.3/], [15, "9%未満、5%未満", /surgeMarginPct < 5[^\n]*< 9/], [16, "4.5kPa超、8kPa超", /combDynKPa > 8[^\n]*> 4\.5/], [17, "250℃超、320℃超", /tcaOutTempC > 320[^\n]*> 250/], [18, "±150mm超", /ipLevelMm\) > 150/], [19, "NOx10ppm超、15ppm超", /noxOutPpm > 15[^\n]*> 10/], [21, "0.45µS超", /secCond > 0\.45/], [22, "CCW50℃超", /ccwTempC > 50/]];
const ab = ar.filter(([n, s, r]) => !docOf(n).includes(s) || !r.test(bop)); ok(!ab.length, `警報履歴の設定値 ${ar.length} 種 ${ab.map(a => a[0]).join(" ")}`);
// 修理の時間
const eo = sq(txt(H.emergency)), rt = Object.fromEntries([...bop.match(/REPAIR_T = \{([^]*?)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(m => [m[1], +m[2] / 60])), RN = { inletf: "吸気フィルタ装置", tca: "冷却空気冷却器TCA", fgh: "燃料ガス加熱器", dln: "DLN燃焼器ノズル", bfp: "HRSG給水ポンプ", cep: "復水ポンプCEP", scr: "HRSG脱硝SCR", vp: "復水器真空ポンプ", ccw: "閉回路冷却水CCW", brg: "蒸気タービン軸受・低圧翼" };
const rb = Object.entries(RN).filter(([k, n]) => !eo.includes(n + rt[k] + "分")); ok(!rb.length, `修理の時間 ${Object.keys(RN).length} 種 ${rb.map(r => r[0]).join(" ")}`);
// 動かした値
globalThis.window = globalThis; globalThis.PPBopCommon = require("../js/bop-common.js"); globalThis.PPSFaults = require("../js/plants/faults.js"); globalThis.PPValves = require("../js/plants/pipe-valves.js");
const E = globalThis.PowerPlantSimGTCC = require("../js/plants/engine-gtcc.js"), GB = globalThis.GtccBOP = require("../js/gtcc-bop.js");
const mk = (ic = "rated") => { const s = E.createSimulator(ic), b = new GB.GtccBOP(s, ic); return { s, b, run: t => { for (let i = 0; i < t * 2; i++) b.step(.5, 1); return s.getState(); } }; };
const lim = (v, a, b) => v >= a && v <= b, r = mk().run(600);
ok(lim(r.grossMW, 837, 843) && lim(r.gtPowerMW, 552, 560) && lim(r.stPowerMW, 280, 288) && lim(r.fuelFlowKgS, 25.5, 26.5) && lim(r.hpSteamFlowKgS * 3.6, 459, 469) && lim(r.exhaustTempC, 648, 656), `定格 ${r.grossMW.toFixed(0)} MW(GT ${r.gtPowerMW.toFixed(0)}・ST ${r.stPowerMW.toFixed(0)})、燃料 ${r.fuelFlowKgS.toFixed(1)} kg/s、排ガス ${r.exhaustTempC.toFixed(0)} ℃`);
const LD = require("./manual/gtcc/figdata.json").load, x4 = mk("load50").run(1500), l4 = LD.find(a => a[0] === 420); ok(lim(x4.titC, l4[3] - 5, l4[3] + 5) && lim(x4.stPowerMW, l4[2] - 2, l4[2] + 2), `420 MW の表 TIT ${x4.titC.toFixed(0)}・ST ${x4.stPowerMW.toFixed(0)}`);
const tm = (f, st) => { const x = mk(); x.run(60); f(x); let t = 0; while (t < 3000) { t += .5; x.b.step(.5, 1); const g = x.s.getState(); if (st ? g.stTripped : g.gtTripped) break; } return t; };
const T = [["燃料ガス元弁 閉", "GT", 3, x => x.s.valveCmd("fgIso", false)], ["真空破壊弁 開", "ST", 4, x => x.b.act("vb-open")], ["循環水ポンプ 2 台 停止", "ST", 24, x => { x.b.act("cw-stop-1"); x.b.act("cw-stop-2"); }], ["GT の潤滑油ポンプ 停止", "GT", 11, x => x.s.stopOilPump(0)], ["グランド蒸気 停止", "ST", 36, x => x.b.act("gland-stop")],
  ["復水ポンプ 停止、または給水ポンプ 2 台 停止", "GT", 62, x => x.b.act("cp-stop-1")], ["真空ポンプ 停止", "ST", 2400, x => x.b.act("vp-stop")], ["TCA 停止、または CCW 2 台 停止", "GT", 57, x => x.b.act("tca-off")]];
const tr = T.map(([a, u, sec, f]) => [a, u, sec, tm(f, u === "ST")]), tb = tr.filter(([a, u, sec, t]) => Math.abs(t - sec) > Math.max(2, sec * .02) || !om.includes(sq(a) + u + (sec < 600 ? `約${sec}秒` : `約${sec / 60}分`))); ok(!tb.length, "トリップまでの時間 " + tr.map(x => `${x[3]} 秒`).join("、") + tb.map(x => " " + x[0]).join(""));
{ const x = mk(); x.run(60); x.b.act("cp-stop-1"); x.run(30); x.b.act("cp-start-2"); let lo = 0; for (let i = 0; i < 600; i++) lo = Math.min(lo, x.run(1).hpLevelMm); const g = x.s.getState(); ok(!g.gtTripped && lim(lo, -260, -235) && Math.abs(g.hpLevelMm) < 50, `30 秒後に CEP-2 を起動 最低 ${lo.toFixed(0)} mm`); }
{ const x = mk(); x.run(60); x.b.act("tca-off"); x.run(40); x.s.setLoadDemandMW(588); const g = x.run(400); ok(!g.gtTripped && lim(x.b.gt.bladeTempC, 885, 900), `TCA 停止 40 秒後に 588 MW 翼 ${x.b.gt.bladeTempC.toFixed(0)} ℃`); }
{ const x = mk(); x.run(60); x.s.tripST(); x.s.setLoadDemandMW(420); const g = x.run(300); ok(lim(g.grossMW, 415, 425) && !g.titLimitActive, `GT だけで ${g.grossMW.toFixed(0)} MW`); }
// 画面とのつなぎ
ok(/PROC_UNITS = \[[^\]]*"gtcc"/.test(rd("js/manwin.js")) && /PROC_KEYS = \{[^}]*gtcc: true/.test(rd("js/manuals.js")) && /manuals\.js/.test(html) && /manwin\.js/.test(html), "手順書の窓に 9号機が入っている");
ok(books.every(k => fs.existsSync(path.join(B, `docs/${k}-gtcc.pdf`))), "PDF 5 冊");
ok(!/engine-gtcc|\.js\b|模擬エンジン|承認/.test(all), "プログラムの名前・承認の欄が本文に無い");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
