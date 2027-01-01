/* 手順書の英語版。日本語の原稿(<号機>/*.js)はそのまま使い、文ごとの英訳(en/common.json・en/<号機>.json)に置き換えた D を渡す。
 * 訳が無い文は missing に集め、build.js --en が止まる(日本語を直した時に、英訳の直し忘れが分かる)。
 *   node tools/manual/en.js <号機>            訳の無い文を番号付きで出す
 *   node tools/manual/en.js <号機> <ファイル>  「番号<TAB>英語」の行を読み、en/<号機>.json に足す(番号は原稿の順で、訳を足しても変わらない) */
"use strict";
const fs = require("fs"), path = require("path"), DIR = path.join(__dirname, "en");
const JA = /[぀-ヿ㐀-鿿々〆〜、。「」（）［］｛｝：；！？％＋]/;
const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch (e) { if (e.code === "ENOENT") return {}; throw e; } };
function make(D, unit) {
  const dict = Object.assign(rd("common.json"), rd(unit + ".json")), all = [], missing = [], TB = require("./places.js").tabs(unit), miss = s => { if (!missing.includes(s)) missing.push(s); return s; };
  for (const r of TB) { if (!dict[r[0]]) dict[r[0]] = r[2]; dict[r[1]] = r[3]; }   // OM の「盤の構成」は、盤の英語の画面の字をそのまま使う
  const seen = s => { if (!all.includes(s)) all.push(s); };
  const has = k => Object.prototype.hasOwnProperty.call(dict, k);   // "th:〇〇" は表の見出しだけの訳(幅が狭い所)
  // 盤の英語の画面と同じにする字: "win:〇〇"=警報窓、"fig:〇〇"=系統図の中の短い字。無ければふつうの訳
  let ctx = "";
  const fix = s => s.replace(/℃/g, "°C").replace(/ … /g, ": ").replace(/\s*／\s*/g, ", ").replace(/(\d) step(?![\w])/g, (m, d, i, a) => (/(?:^|[^\d.])1$/.test(a.slice(0, i + 1)) ? m : d + " steps"));
  const PL = require("./places.js").make(unit), pl = (e, s) => ctx === "fig:" ? e : PL.put(e, PL.picks(s), true);   // 盤の番号 → タブ・欄の名前(どちらの盤かは、日本語の文で決める)
  const WN = /^主操作盤 (\d\d-\d\d)　(\d+) 番目の窓(?:（([赤黄])）)?$/;   // 警報窓の場所(arppos.js)
  const one = s => { const m = WN.exec(s); return m ? pl(`Main control panel ${m[1]}, window ${m[2]}${m[3] ? m[3] === "赤" ? " (red)" : " (yellow)" : ""}`, s) : one0(s); };
  const one0 = s => (seen(s), pl(fix(ctx && has(ctx + s) ? dict[ctx + s] : has(s) ? dict[s] : miss(s)), s));
  const inCtx = (c, f) => { ctx = c; try { return f(); } finally { ctx = ""; } };
  const T = s => {
    if (typeof s !== "string") return s;
    s = s.replace(/img\/([\w-]+)\.webp/g, (m, n) => fs.existsSync(path.join(__dirname, "../../docs/html/img", n + "-en.webp")) ? `img/${n}-en.webp` : m);
    if (!JA.test(s)) return /<|^\d\d$/.test(s) ? fix(s) : pl(fix(s), s);
    if (/<br>/.test(s) && /class="wd"/.test(s)) s = s.replace(/(class="wd">)([^<]+(?:<br>[^<]+)+)/g, (m, a, t) => a + inCtx("win:", () => one(t.replace(/<br>/g, " "))));   // 警報窓は 1 枚の字をまとめて訳す
    if (!/</.test(s) || has(s)) return one(s);
    return s.replace(/(<style[^]*?<\/style>|<[^>]*>)|([^<]+)/g, (m, tag, t) => { if (tag || !JA.test(t)) return m; const a = t.match(/^\s*/)[0], z = t.match(/\s*$/)[0]; return a + one(t.trim()) + z; });
  };
  const deep = x => typeof x === "string" ? (/^\d\d<br>/.test(x) ? inCtx("win:", () => T(x)) : T(x)) : Array.isArray(x) ? Object.assign(x.map(deep), x.id ? { id: x.id } : {}) : x && x.g ? { ...x, g: T(x.g) } : x;
  const E = {
    h: t => D.h(T(t)), h3: t => D.h3(T(t)), p: t => D.p(T(t)), L: a => ({ k: "b", html: `<ol class="k">${a.map((x, i) => `<li>(${i + 1})&ensp;${T(x)}</li>`).join("")}</ol>` }),
    tbl: (c, h, r, o) => D.tbl(c, h && h.map(x => has("th:" + x) ? dict["th:" + x] : T(x)), deep(r), o), raw: h => D.raw((/class="t am2?"/.test(h) || /[>"]01<br>/.test(h)) ? inCtx("win:", () => T(h)) : T(h)), draw: (s, c) => D.draw(inCtx("fig:", () => T(s)), T(c)),
    fig: (s, c) => { const e = s.replace(/\.webp$/, "-en.webp"); return D.fig(fs.existsSync(path.join(__dirname, "../../docs/html/img", e)) ? e : s, T(c)); },
    S: (t, a) => D.S(T(t), a.map(x => require("./say.js").row(x, T))), N: t => D.N(T(t)), C: t => D.C(T(t)), proc: D.proc,
  };
  return { D: E, T, deep, inCtx, missing, all };
}
function load(D, unit) {   // 号機の原稿を英語で読む
  const m = make(D, unit), U = require("./" + unit + "/index.js")(m.D);
  U.unitName = m.T(U.unitName); U.unitShort = m.T(U.unitShort);
  for (const b of U.books) { b.name = m.T(b.name); b.history = m.deep(b.history); for (const d of b.docs) d.title = d.alarm ? m.inCtx("win:", () => m.T(d.title)) : m.T(d.title); }
  return { U, missing: m.missing, all: m.all };
}
// 数字(1〜4 は once・each・both などの語で書くので、2 桁以上・小数・5 以上だけを比べる)
const num = s => (s.normalize("NFKC").replace(/([\d,]+) ?万/g, (m, x) => String(x.replace(/,/g, "") * 1e4)).replace(/([\d.]+) million/g, (m, x) => String(Math.round(x * 1e6))).replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) || []).filter(x => x.length > 1 || +x > 4).sort().join(" ");
module.exports = { load, num };
if (require.main === module) {
  const [unit, file] = process.argv.slice(2), h = t => t, D = { h, h3: h, p: h, L: h, tbl: h, raw: h, draw: h, fig: h, S: (s, acts) => ({ s, acts }), N: n => ({ n }), C: c => ({ c }), proc: h };
  const { missing, all } = load(D, unit);
  if (!file) { all.forEach((s, i) => missing.includes(s) && console.log(i + 1 + "\t" + s.replace(/\n/g, "\\n"))); return; }
  const out = rd(unit + ".json"); let n = 0;
  for (const l of fs.readFileSync(file, "utf8").split("\n")) { const m = l.match(/^(\d+)\t(.+)$/); if (!m) { if (l.trim()) console.log("読めない行", l); continue; } const ja = all[m[1] - 1]; if (!ja) { console.log("番号が無い", l); continue; }
    if (num(ja) !== num(m[2])) console.log("数字が違う " + m[1] + "\n  " + ja + "\n  " + m[2]);
    out[ja] = m[2]; n++; }
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, unit + ".json"), JSON.stringify(out, null, 0 || 1).replace(/^ "/gm, "\"") + "\n"); console.log(n + " 文を足した。残り " + (missing.filter(s => !out[s]).length));
}
