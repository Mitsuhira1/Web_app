/* 手順書の「操作する場所」。node tools/test_manual_places.js [号機…]
 *  - 紙面に、盤の番号(53-01 など)が残っていない。場所の名前がどの号機も出ている
 *  - 原稿の番号が、場所の表(manual/places.json)に全部ある。盤の名(「系統 21-21」など)が合う
 *  - 日本語版と英語版で、場所の数が同じ
 *  - 1 行の操作に、別の場所の「を押す・を開く・を閉じる」が 2 つ入っていない(ユーザーの指示 2026-12-27) */
"use strict";
const fs = require("fs"), path = require("path"), PL = require("./manual/places.js"), H = path.join(__dirname, "../docs/html");
const U = process.argv[2] ? process.argv.slice(2) : ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], books = ["manual", "quickstart", "alarm", "emergency", "guide"];
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
for (const u of U) {
  const n = { "": 0, "-en": 0 }, l = [];
  for (const k of books) for (const e of ["", "-en"]) { const h = fs.readFileSync(path.join(H, `${k}-${u}${e}.html`), "utf8"); n[e] += (h.match(/class="pl"/g) || []).length; PL.left(h).forEach(t => l.push(k + e + ":" + t)); }
  ok(!l.length, `${u} 番号が残っていない ${l.slice(0, 20).join(" ")}`); ok(n[""] > 60 && Math.abs(n[""] - n["-en"]) <= n[""] * .03, `${u} 場所の名前 日 ${n[""]}・英 ${n["-en"]}`);
  for (const e of ["", "-en"]) { const a = fs.readFileSync(path.join(H, `alarm-${u}${e}.html`), "utf8"), w = (a.match(/class="wd"/g) || []).length, i = a.indexOf('class="t am2"'), r = i < 0 ? "" : a.slice(i, a.indexOf("</table>", i)); ok((r.match(/ARP-/g) || []).length >= 12 && w >= 12, `${u}${e} 窓の一覧の表がある`); }
  const h = t => t, D0 = { h, h3: h, p: h, L: h, tbl: h, raw: h, draw: h, fig: h, S: h, N: h, C: h, proc: h }, w = PL.wrap(D0, u); require(`./manual/${u}/index.js`)(w.D);
  const bad = [...new Set(w.log.filter(x => !/^選んだ/.test(x)))]; ok(!bad.length, `${u} 番号が場所の表にある ${bad.join(" / ")}`);
  const two = []; const D1 = { ...D0, S: (t, a) => { a.forEach(r => { const t = PL.make(u).dir(r[0]).replace(/^.*(?:達した|達した健全な|たら|なら|時は?|まで|間に?|ごとに|…|が、|ように)[、　 ]/, ""), pl = [...t.matchAll(/class="pl"[^>]*>([^<]*)</g)].map(m => m[1]);   // 「〜たら、」の条件は除く
    if (new Set(pl).size > 1 && /を押|にする|する。$|開く|閉じる|下げる|上げる/.test(t) && !/(比べる|記録する|読む)。$/.test(t)) two.push(r[0]); }); } };
  require(`./manual/${u}/index.js`)(D1); ok(!two.length, `${u} 1 行に 1 つの場所の操作 ${two.join(" / ")}`);
}
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
