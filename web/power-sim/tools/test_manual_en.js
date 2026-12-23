/* 手順書の英語版: 訳の抜け・数字の食い違い・文書の番号と改訂が日本語版と同じか・画面から英語版が開く号機の組み忘れ。 node tools/test_manual_en.js */
"use strict";
const fs = require("fs"), path = require("path"), R = path.resolve(__dirname, ".."), H = path.join(R, "docs/html");
const { load, num } = require("./manual/en.js");
let ng = 0; const ok = (c, m) => { if (!c) { ng++; console.log("NG " + m); } else console.log("ok " + m); };
const id = t => t, D = { h: id, h3: id, p: id, L: id, tbl: id, raw: id, draw: id, fig: id, S: (s, acts) => ({ s, acts }), N: id, C: id, proc: id };
const units = [...fs.readFileSync(path.join(R, "js/manuals.js"), "utf8").match(/EN_KEYS = \{([^}]*)\}/)[1].matchAll(/(\w+): true/g)].map(m => m[1]);
for (const u of units) {
  const { missing } = load(D, u); ok(!missing.length, `${u}: 訳の無い文 ${missing.length}`);
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, "manual/en", u + ".json"), "utf8")), bad = Object.keys(d).filter(k => !/^(win|fig|th):/.test(k) && num(k) !== num(d[k]));
  ok(!bad.length, `${u}: 日本語と英語の数字`); bad.forEach(k => console.log("  " + k + "\n  " + d[k]));
  const jp = Object.keys(d).filter(k => /[぀-ヿ㐀-鿿]/.test(d[k])); ok(!jp.length, `${u}: 英語の中に日本語が無い ` + jp.join(" "));
  for (const b of ["manual", "quickstart", "alarm", "emergency", "guide"]) {
    const f = s => { const p = path.join(H, `${b}-${u}${s}.html`); return fs.existsSync(p) ? [...new Set([...fs.readFileSync(p, "utf8").matchAll(/<div class="ft"><span>[^<]*<\/span><span>([A-Z0-9-]+)　(?:改訂|Rev\.) (\d+)</g)].map(m => m[1] + " " + m[2]))].join() : "無い"; };
    const e = fs.existsSync(path.join(H, `${b}-${u}-en.html`)) ? fs.readFileSync(path.join(H, `${b}-${u}-en.html`), "utf8") : "";
    ok(f("") === f("-en"), `${u} ${b}: 文書の番号と改訂が日本語版と同じ`);
    ok(e && !/[぀-ヿ㐀-鿿]/.test(e) && !/src="img\/[a-z0-9]+-\d+\.webp"/.test(e) && [...e.matchAll(/src="(img\/[^"]+)"/g)].every(m => fs.existsSync(path.join(H, m[1]))), `${u} ${b}: 紙面に日本語が残っていない・図がある（盤の写真は英語）`);
  }
}
console.log(ng ? ng + " 件 NG" : `すべて合格(${units.length} 基)`); process.exitCode = ng ? 1 : 0;
