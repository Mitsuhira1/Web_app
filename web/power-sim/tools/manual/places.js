/* 原稿の中の盤の番号(53-01 など)を、手順書では「どのタブの、どの欄か」の名前にして出す(2026-12-27 ユーザーの指示「弁の番号書いてるけど意味なくね？」)。
 * 原稿は番号のまま書く(試験が、盤にある番号かを確かめる)。名前の表は places.json(番号 → [タブ, 欄, 英, 英, 物の名, 英] の候補)。
 * [6]〜[9] は今の盤のタブと欄の名前(盤のタブをまとめ直したら node tools/manual/places-now.js で書き直す。[0]〜[5] は原稿の「系統 21-21」などの語と照らす時の名前)。同じ番号が 2 つの盤にある時は、番号の前の語(「系統 21-21」)か、すぐ前の文の語で選ぶ。 */
"use strict";
const fs = require("fs"), path = require("path"), ALL = JSON.parse(fs.readFileSync(path.join(__dirname, "places.json"), "utf8"));
const PRE = { 主操作盤: "主操作盤", 系統盤: "系統盤", 系統: "系統盤", 核計装: "核計装", Na系: "Na系", 安全系: "安全系", 炉心: "炉心・", タービン: "タービン", 記録: "記録", 水路: "水路", 号機: "6台機", 燃焼: "運炭", ボイラ: "ボイラ", 排煙: "排煙", 吸気: "吸気", HRSG: "HRSG", ST: "ST", 保護: "*",
  "MAIN CONTROL": "", CONTROL: "", MAIN: "", "SYSTEM BOARD": "", System: "", SYSTEM: "", MIMIC: "", NIS: "", SAFETY: "", SODIUM: "", PROT: "", CORE: "", TURB: "", LOG: "", Records: "", WATERWAY: "", UNITS: "", COAL: "", BOILER: "", AQCS: "", INLET: "" };
const P = "(?:(" + Object.keys(PRE).sort((a, b) => b.length - a.length).join("|") + ")(?:の)?[ 　\u00a0]?)?", N = "(?<![\\dA-Z-])((?:\\d\\d|A3)-(?:\\d[A-L]|\\d\\d?))(?![\\d-])";
const RUN = new RegExp("(?<![A-Za-z一-鿿ァ-ヶ])" + P + N + "(?:(?:〜|・|、|, | and | to |–|-)" + P + N + ")*|" + N, "g"), ONE = new RegExp(P + N, "g");
const sq = s => s.replace(/<[^>]*>/g, "").replace(/[\s　・()（）]/g, "");
function hit(q, ctx) {   // すぐ前の文と、欄の名・物の名の重なり
  let b = 0; const c = sq(ctx); for (const w of [q[1], q[4]]) { const s = sq(w || ""); for (let i = 0; i < s.length - 1; i++) if (c.includes(s.slice(i, i + 2))) b++; } return b;
}
function make(unit) {
  const T = ALL[unit] || {}, log = [];
  const cand = (pre, t, ctx) => {
    const l = T[t]; if (!l) { log.push("表に無い " + t + " " + ctx.slice(-14)); return null; }
    if (pre && PRE[pre]) { const k = PRE[pre], r = l.find(q => q[0].includes(k)) || l.find(q => q[1] === "警報窓"); if (r) return r; log.push("盤が合わない " + pre + " " + t); }
    if (l.length === 1) return l[0];
    const s = l.map((q, i) => [hit(q, ctx) * 10 - i, q]).sort((a, b) => b[0] - a[0]); log.push("選んだ " + t + " " + ctx.slice(-16) + " → " + s[0][1][0] + "›" + s[0][1][1]); return s[0][1];
  };
  // 日本語の文から、番号ごとに「どの候補か・欄の名を省くか」を決める
  const picks = ja => { const m = {}; ja.replace(RUN, (run, ...a) => { const at = a[a.length - 2], ctx = ja.slice(0, at).replace(/<[^>]*>/g, "").slice(-22);
    run.replace(ONE, (x, pre, t) => { const q = cand(pre, t, ctx); if (q) (m[t] = m[t] || []).push([q, !(q[8] || q[1]) || (q[0] !== "系統盤" && sq(ctx).includes(sq(q[8] || q[1])))]); }); }); return m; };
  const put = (s, m, en) => { const used = {}; return s.replace(RUN, run => { const seen = new Map(); 
    run.replace(ONE, (x, pre, t) => { const l = m[t]; if (!l) return; const [q, short] = l[Math.min(used[t] = used[t] == null ? 0 : used[t] + 1, l.length - 1)], tab = en ? q[7] || q[2] : q[6] || q[0], sec = en ? q[9] || q[3] : q[8] || q[1];
      const k = tab + "|" + (short ? "" : sec); if (!seen.has(k)) seen.set(k, short || !sec ? tab : tab + " › " + sec); });
    if (!seen.size) return run; let v = [...seen.values()]; if (v.length > 1) v = v.filter(a => !v.some(b => b !== a && b.startsWith(a + " › ")));
    return `<span class="pl" data-t="${run}">${v.join(en ? "; " : "、")}</span>`; }); };
  const ok = s => !/^\d\d<br>|data-t=|<svg/.test(s);
  const dir = s => typeof s === "string" && ok(s) ? s.replace(/(<style[^]*?<\/style>|<[^>]*>)|([^<]+)/g, (m, tag, t) => tag ? tag : put(t, picks(t), false)) : s;
  return { picks, put, dir, log };
}
// 日本語の原稿を読む時の D(文ごとに置き換える)
function wrap(D0, unit) {
  const D = { ...D0 }, m = make(unit), T = m.dir, deep = x => typeof x === "string" ? T(x) : Array.isArray(x) ? Object.assign(x.map(deep), x.id ? { id: x.id } : {}) : x && x.g ? { ...x, g: T(x.g) } : x;
  return { log: m.log, D: { ...D, h: t => D.h(T(t)), h3: t => D.h3(T(t)), p: t => D.p(T(t)), L: a => D.L(a.map(T)), tbl: (c, h, r, o) => D.tbl(c, deep(h), deep(r), o), raw: h => D.raw(T(h)), fig: (s, c) => D.fig(s, T(c)), draw: (s, c) => D.draw(s, T(c)),
    S: (t, a) => D.S(T(t), a.map(x => deep(require("./say.js").row(x)))), N: t => D.N(T(t)), C: t => D.C(T(t)) } };
}
// 組んだ紙面を、番号の付いた文に戻す(試験が使う)
const back = html => html.replace(/<span class="pl" data-t="([^"]*)">[^<]*<\/span>/g, "$1");
// 場所の名前にし忘れた番号(日付・図の中を除く)
const left = html => [...new Set(html.replace(/<svg[^]*?<\/svg>|<style[^]*?<\/style>|<[^>]*>/g, " ").replace(/20\d\d-\d\d-\d\d/g, "").match(new RegExp(N, "g")) || [])];
// 盤の構成(OM の表): 今のタブの名前と、そのタブにある欄。主操作盤が先、記録・保守が最後。[日のタブ, 日の欄, 英のタブ, 英の欄]
function tabs(unit) {
  const o = new Map(); for (const l of Object.values(ALL[unit])) for (const q of l) { if (!q[6] || q[6] === "系統盤") continue; if (!o.has(q[6])) o.set(q[6], [q[7], new Map()]); if (q[8] && q[8] !== "警報窓") o.get(q[6])[1].set(q[8], q[9]); }
  const rank = k => k === "主操作盤" ? 0 : /^記録/.test(k) ? 9 : /核|炉心|水路|HRSG|運炭/.test(k) ? 4 : 5;
  return [...o].sort((a, b) => rank(a[0]) - rank(b[0])).map(([k, [e, m]]) => [k, [...m.keys()].join("、"), e, [...new Set(m.values())].join(", ")]);
}
// OM の「盤の構成」の行。sys: 系統盤の行の文
const rows = (unit, sys) => { const t = tabs(unit).map(r => [r[0], r[1]]); return [...t.slice(0, -1), ["系統盤", sys], t[t.length - 1]]; };
module.exports = { make, wrap, back, left, tabs, rows };
