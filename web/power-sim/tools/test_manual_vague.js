#!/usr/bin/env node
/* 手順書に「何が・いくつなら良いか」の無い「確かめる」が入っていないか(全 10 号機)。2026-12-28 ユーザーの指示「曖昧過ぎて論外」。
 * ①原稿の「見る所/値」の行が、say.js でどれも 1 文になる ②文で書いた行の「確かめる」「見る」に、値か状態がある ③場所(番号)の無い計器の名前だけの行が無い
 * ④制御棒の「停止」の押ボタン・「動き続ける」が残っていない。node tools/test_manual_vague.js */
"use strict";
const { rows, UNITS } = require("./manual/rows.js"), SAY = require("./manual/say.js");
let ng = 0; const bad = (u, t, x) => { ng++; console.log("NG " + u + " " + t + ": " + x); };
const OKW = /\d|「[^」]+」|開い|閉じ|運転し|点灯|消灯|消えて|同じ|上がり|下がり|低下|上昇|増え|増加|減って|一定|であること|になっている|止まって|入って|残って|ないこと|している|流れて|合う|合って|一緒に|ともに|縮む|近づいて|が無い|開き|開くこと|変わる|より高い|動いて|動くこと|できた|開いて|下がって|上がって|止まること|下がること|保たれる|があること|大きくなる/;
let n = 0;
for (const u of UNITS) {
  const rs = rows(u); if (rs.err) bad(u, "原稿が読めない", rs.err);
  for (const x of rs) {
    const [t, e, g] = x.a; if (!t) continue; n++;
    let r; try { r = SAY.row(x.a); } catch (err) { bad(u, x.no, err.message); continue; }
    const s = SAY.plain(r[0]);
    if (/がが|はは|がは|をを|はが、|[^。]。。|undefined|null/.test(s)) bad(u, x.no + " 文が崩れている", s);
    if (!/。/.test(t) && !/時$/.test(t) && !/(\d\d|A3)-\d|O[MP]-|盤「|上の帯/.test(t + x.step)) bad(u, x.no + " どこの計器かが無い", t);
    for (const [c, why] of [[s + (r[1] ? " ▸ " + SAY.plain(r[1]) : ""), "期待する状態"], [SAY.plain(g || ""), "ならない時"]]) {
      if (/制御棒|SHR|RR|第 10 群|調整棒|MCA|炉心側|反射体側|順送り/.test(c) && /「停止」[^。]*(を押|まで)/.test(c) && !/補給|ホウ酸|希釈|カバー|RSS|CVCS/.test(c + x.step + rs.filter(y => y.no === x.no && y.step === x.step).map(y => y.a[0]).join())) bad(u, x.no + " 制御棒に「停止」の押ボタンは無い", c);
      c.split(/(?<=。)/).forEach((y, i, l) => { if (/(確かめる|を見る|確認する|監視する)。$/.test(y) && !OKW.test((y + (/を見る。$/.test(y) ? l[i + 1] || "" : "")).replace(/（[^）]*）/g, "")) && !/(OP|EOP|ARP)-/.test(y)) bad(u, x.no + " 良し悪しの基準が無い(" + why + ")", y); });
    }
  }
}
console.log(n + " 行"); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
