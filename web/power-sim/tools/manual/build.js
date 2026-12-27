#!/usr/bin/env node
/* 手順書を組む(号機ごと)。 node tools/manual/build.js pwr [--html] [綴り...]
 * 英語版は --en(docs/html/<綴り>-<号機>-en.html だけ。PDF は作らない)。訳は tools/manual/en/ の表で、訳の無い文があれば止まる(tools/manual/en.js)。
 * 原稿は tools/manual/<号機>/*.js。Chromium で高さを測って A4 の頁に割り、docs/html/<綴り>-<号機>.html と docs/<綴り>-<号機>.pdf を書く。
 * 要る物: playwright、fonttools+brotli(pyftsubset)、書体 Noto Serif CJK JP(apt: fonts-noto-cjk)。--html を付けると PDF を作らない。 */
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");
const { chromium } = require("playwright");
const ROOT = path.resolve(__dirname, "../.."), DOCS = path.join(ROOT, "docs"), HTML = path.join(DOCS, "html");
const args = process.argv.slice(2), unit = args.find(a => !a.startsWith("-")) || "pwr", EN = args.includes("--en"), htmlOnly = args.includes("--html") || EN, SUF = unit + (EN ? "-en" : "");
const only = args.filter(a => !a.startsWith("-")).slice(1);

// 紙面の決まった語
const W = EN ? {
  step: "Step", op: "Action / Expected condition", ng: "If not as expected", ck: "Check", c: "CAUTION", n: "NOTE", cont: " (continued)", no: "No.", rev: "Rev.", pg: "Page", foot: "For training and research simulation only", next: "Continued on next page: ",
  list: "List of Procedures and Revision History", docs: "Procedures in This Manual", hist: "Revision History", ti: "Title", pages: "Pages", date: "Date", what: "Description",
} : {
  step: "手順", op: "操作 ／ 期待する状態", ng: "期待する状態にならない時", ck: "確認", c: "注意", n: "注記", cont: "（続き）", no: "番号", rev: "改訂", pg: "頁", foot: "教育・研究模擬専用", next: "",
  list: "一覧・改訂履歴", docs: "この綴りの文書", hist: "改訂履歴", ti: "題", pages: "頁数", date: "日付", what: "内容",
};

/* ---- 原稿の書き方(短い書式) ---- */
let bookFile = {};   // 文書番号 → 綴り(ほかの綴りの頁へのつなぎ)
const LET = "abcdefghijklmnopqrstuvwxyz";
const D = {
  h: (t) => ({ k: "h", t }), h3: (t) => ({ k: "b", keep: 1, html: `<h3>${t}</h3>` }),
  p: (t) => ({ k: "b", html: `<div class="p">${t}</div>` }),
  L: (a) => ({ k: "b", html: `<ol class="k">${a.map((x, i) => `<li>(${i + 1})　${x}</li>`).join("")}</ol>` }),
  tbl: (cols, head, rows, o = {}) => ({ k: "t", cols, head, rows, o }),
  raw: (html) => ({ k: "b", html }),
  // 線だけの図(図の中の字は番号のつなぎ・改行止めの対象にしない)
  draw: (svg, cap) => ({ k: "b", html: `<div class="fg">${svg}<p>${cap}</p></div>` }),
  fig: (src, cap) => ({ k: "b", html: `<div class="fg"><img src="img/${src}" alt=""><p>${cap}</p></div>` }),
  S: (t, acts) => ({ s: t, acts }), N: (t) => ({ n: t }), C: (t) => ({ c: t }),
  proc: (rows, o = {}) => ({ k: "proc", rows, o }),
};
const act = (x, i, letters) => {
  if (x == null || x === "") return "";
  const [t, exp] = Array.isArray(x) ? x : [x];
  return `<span class="a">${letters ? LET[i] + (EN ? ".&ensp;" : ".　") : ""}${t}${exp ? `<span class="x">― ${exp}</span>` : ""}</span>`;
};
// 名前だけの行(「分離器圧力 ― 6.9〜7.1 MPa」)は、することが分からない → 「〇〇を確かめる。」にする(2026-12-27 ユーザーの指摘「5c も記述不足」)
const chk = t => !t || (EN ? /[.!?:)]\s*$/.test(t) && /[.!?:]\s*\)?$/.test(t) : /。/.test(t)) ? t : EN ? "Check: " + t : t + (/時$/.test(t) ? "。" : (/[A-Za-z0-9]$/.test(t) ? " " : "") + "を確かめる。");
function procGroups(b) {
  const g = []; let pre = [], no = b.o.from || 0;
  const col = b.o.check ? 3 : 3;
  for (const r of b.rows) {
    if (r.n || r.c) { pre.push(`<tr><td class="w${r.c ? " c" : ""}" colspan="${col}"><b class="h">${r.c ? W.c : W.n}</b>${r.n || r.c}</td></tr>`); continue; }
    no++;
    const rows = [];
    r.acts.forEach((a, i) => {
      const cls = i === r.acts.length - 1 ? ' class="e"' : "";
      const L = act([chk(a[0]), a[1]], i, true), R = b.o.check ? '<i class="ck"></i>' : act(a[2], i, true);
      rows.push(`<tr${cls}><td></td><td>${L}</td><td>${R}</td></tr>`);
    });
    g.push({ no, title: r.s, pre, head: `<tr class="s" id="@@${no}"><td class="n">${no}</td><td>${r.s}</td><td></td></tr>`, cont: `<tr class="s"><td class="n">${no}</td><td>${r.s}${W.cont}</td><td></td></tr>`, rows });
    pre = [];
  }
  if (pre.length) g.push({ no: null, title: "", pre, head: "", cont: "", rows: [] });
  return g;
}

/* ---- 頁に割る(ブラウザの中で動く) ---- */
function layout({ doc, cfg }) {
  const out = [], W = cfg.W, EN = cfg.EN; let pg, bd, limit;
  const el = (h, tag = "div") => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  function page() {
    pg = el(`<div class="page"><div class="in"><table class="hd"><colgroup><col style="width:33mm"><col><col style="width:17mm"><col style="width:36mm"></colgroup><tr><td rowspan="3">${cfg.unitName}</td><td>${cfg.binder}</td><td>${W.no}</td><td>${doc.no}</td></tr><tr><td rowspan="2" class="ttl${doc.title.length > (EN ? 34 : 17) ? " l" : ""}">${doc.title}</td><td>${W.rev}</td><td>${doc.rev}</td></tr><tr><td>${W.pg}</td><td>@PG@</td></tr></table><div class="bd"></div><div class="ft"><span>${W.foot}</span><span>${doc.no}　${W.rev} ${doc.rev}</span></div></div></div>`);
    document.body.appendChild(pg); out.push(pg); bd = pg.querySelector(".bd");
    limit = bd.getBoundingClientRect().bottom - 30;   // 測る書体と同梱の書体の差で脚の線に触れないように
  }
  const used = () => bd.lastElementChild ? bd.lastElementChild.getBoundingClientRect().bottom : bd.getBoundingClientRect().top;
  const over = (res = 0) => used() > limit - res;
  const full = () => (used() - bd.getBoundingClientRect().top) / (limit - bd.getBoundingClientRect().top);
  page();
  let hn = 0, keep = [];
  const MM = 96 / 25.4, GO = 8 * MM;
  function flushKeep() { const k = keep; keep = []; return k; }
  function put(e) {   // 見出しは次の物と離さない
    const ks = flushKeep(); ks.forEach(x => bd.appendChild(x)); bd.appendChild(e);
    if (over()) { if (bd.children.length > ks.length + 1) { [...ks, e].forEach(x => x.remove()); page(); [...ks, e].forEach(x => bd.appendChild(x)); } if (over()) throw new Error(doc.no + ": 1 頁に入らない物 " + e.textContent.slice(0, 40)); }
  }
  for (const b of doc.blocks) {
    if (b.k === "h") { hn++; keep.push(el(`<h2>${hn}.${EN ? "&ensp;" : "　"}${b.t}</h2>`)); continue; }
    if (b.k === "b") { const e = el(b.html); if (b.keep) keep.push(e); else put(e); continue; }
    if (b.k === "t") {
      const cg = `<colgroup>${b.cols.map(c => c ? `<col style="width:${c}mm">` : "<col>").join("")}</colgroup>`;
      const mk = () => el(`<table class="t" style="table-layout:fixed">${cg}${b.head ? `<thead><tr>${b.head.map(x => `<th>${x}</th>`).join("")}</tr></thead>` : ""}<tbody></tbody></table>`);
      const row = (r) => { const t = document.createElement("tbody"); t.innerHTML = Array.isArray(r) ? `<tr${r.id ? ` id="${r.id}"` : ""}>${r.map((x, i) => `<td${(b.o.mid || []).includes(i) ? ' class="m"' : ""}>${x}</td>`).join("")}</tr>` : `<tr><td colspan="${b.cols.length}"><b>${r.g}</b></td></tr>`; return t.firstElementChild; };
      if (b.o.whole) { const w = mk(); b.rows.forEach(r => w.tBodies[0].appendChild(row(r))); put(w); continue; }
      let ks = flushKeep(); let t = mk(); ks.forEach(x => bd.appendChild(x)); bd.appendChild(t);
      const rows = b.rows.map(r => ({ e: row(r), g: !Array.isArray(r) }));
      rows.forEach((r, i) => {
        const tb = t.tBodies[0]; tb.appendChild(r.e); const probe = rows.slice(i + 1, i + 1 + (r.g ? 1 : i === 0 ? 2 : 0)).map(x => x.e.cloneNode(true));   // 区切りの行と、表の初めの 1・2 行だけを頁の終わりに残さない
        probe.forEach(x => tb.appendChild(x)); const o = over(); probe.forEach(x => x.remove());
        if (o) {
          r.e.remove(); const empty = !tb.children.length;
          if (empty) { t.remove(); ks.forEach(x => x.remove()); }
          page(); if (empty) ks.forEach(x => bd.appendChild(x));
          t = mk(); bd.appendChild(t); t.tBodies[0].appendChild(r.e);
          if (over()) throw new Error(doc.no + ": 表の行が入らない " + r.e.textContent.slice(0, 40));
        }
        ks = tb.children.length ? [] : ks;
      });
      continue;
    }
    if (b.k === "proc") {
      const o = b.o, h3 = o.check ? W.ck : W.ng;
      const mk = () => el(`<table class="st"><colgroup><col style="width:11mm"><col${o.check ? "" : ' style="width:86mm"'}><col${o.check ? ' style="width:14mm"' : ""}></colgroup><tbody><tr><th>${W.step}</th><th>${W.op}</th><th>${h3}</th></tr></tbody></table>`);
      const add = (t, h) => { const x = document.createElement("tbody"); x.innerHTML = h; const r = x.firstElementChild; t.tBodies[0].appendChild(r); return r; };
      let ks = flushKeep(); let t = mk(); ks.forEach(x => bd.appendChild(x)); bd.appendChild(t);
      const go = (s) => bd.appendChild(el(`<div class="go">${EN ? W.next + s : `次頁　${s}へ`}</div>`));
      b.groups.forEach((g, gi) => {
        const last = gi === b.groups.length - 1, res = last ? 0 : GO;
        const all = [...g.pre, g.head, ...g.rows].filter(Boolean);
        let rs = all.map(h => add(t, h));
        if (!over(res)) { ks = []; return; }
        rs.forEach(r => r.remove());
        const first = t.rows.length === 1, f = full();
        // この手順をまるごと次頁へ送ると頁が空きすぎる時は、手順の途中で分ける
        const headN = g.pre.length + (g.head ? 1 : 0) + 1;
        let split = 0;
        if (f < 0.62) { rs = []; for (let i = 0; i < all.length; i++) { rs.push(add(t, all[i])); if (over(GO)) { rs.pop().remove(); break; } } split = rs.length; if (split < headN) { rs.forEach(r => r.remove()); split = 0; } }
        if (split) {
          const l = "abcdefghijklmnopqrstuvwxyz"[split - headN + 1]; go(EN ? `Step ${g.no} ${l}.` : `手順 ${g.no}「${g.title}」の ${l}.`);
          page(); t = mk(); bd.appendChild(t); add(t, g.cont); all.slice(split).forEach(h => add(t, h)); ks = [];
        } else {
          if (first) { t.remove(); ks.forEach(x => x.remove()); page(); ks.forEach(x => bd.appendChild(x)); }
          else { if (g.no) go(EN ? `Step ${g.no}` : `手順 ${g.no}「${g.title}」`); page(); }
          t = mk(); bd.appendChild(t); all.forEach(h => add(t, h)); ks = [];
        }
        if (over(res)) throw new Error(doc.no + ": 手順 " + g.no + " が 1 頁に入らない");
      });
      continue;
    }
  }
  const n = out.length;
  out.forEach((p, i) => { if (i === 0) p.id = doc.id; });
  document.querySelectorAll("[id^='@@']").forEach(e => { e.id = doc.id + "-" + e.id.slice(2); });
  const html = out.map((p, i) => p.outerHTML.replace("@PG@", EN ? `${i + 1} of ${n}` : `${i + 1}／${n}`)).join("\n");
  out.forEach(p => p.remove());
  return { html, n };
}

const shell = (title, body) => `<!doctype html><html lang="${EN ? "en" : "ja"}"><head><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="proc.css"><script src="proc.js"></script></head><body>\n${body}\n</body></html>\n`;
// 盤の番号・文書番号・機器の番号(PCV-21 など)・数値と単位を行の途中で切らない
function nobr(html) {
  return html.replace(/(<svg[^]*?<\/svg>|<[^>]*>)|((?<![\w-])[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+(?![\w-])|(?<![\d-])\d\d-\d\d(?![\d-]))|(\d) (?=(?:%|℃|MPa|kPa|MWe|MWt|MW|ppm|step|基|台|分|秒|時間|mm|m³|m\/|m |t\/h|kV|rpm|頁|kg|L\/|dpm|cps|Hz|pcm|系統|時間|日|°C|hours?\b|minutes?\b|seconds?\b|steps?\b|pumps?\b|km³))/g,
    (m, tag, no, d) => tag ? tag : no ? `<span class="q">${no}</span>` : d + "\u00a0").replace(/(class="wd">)([^]*?<\/div>)/g, (m, h, t) => h + t.replace(/<span class="q">([^<]*)<\/span>/g, "$1"));   // 警報窓の題は並べて置く箱なので、中を分けない(空白が消える)
}
// 文中の文書番号(EOP-PWR-03 など)に、その頁へのつなぎを付ける(見た目は変えない)
function link(html, book) {
  return html.replace(/(<svg[^]*?<\/svg>|<[^>]*>)|((?:EOP|ARP|OP|OM|SIM)-[A-Z0-9]+-\d\d)/g, (m, tag, no) => {
    if (tag) return tag; const f = bookFile[no]; if (!f) return no;
    return f.key === book.key ? `<a href="#${no}">${no}</a>` : `<a data-book="${f.kind}" href="${f.file}.html#${no}">${no}</a>`;
  });
}

(async () => {
  let U;
  if (EN) { const e = require("./en.js").load(D, unit); if (e.missing.length) { console.log(`英訳が無い文 ${e.missing.length}(node tools/manual/en.js ${unit})`); console.log(e.missing.slice(0, 10).join("\n")); process.exit(1); } U = e.U; }
  else { const w = require("./places.js").wrap(D, unit), t0 = w.D.tbl; U = require("./" + unit + "/index.js")(w.D); if (w.D.tbl !== t0) D.tbl = w.D.tbl;   // 号機が表の幅を変えた時は、文書の一覧にも効かせる
    if (args.includes("--places")) console.log(w.log.join("\n")); }
  const books = U.books;
  for (const b of books) for (const d of b.docs) { d.id = d.id || d.no; if (bookFile[d.no]) throw new Error("番号が重なる " + d.no); bookFile[d.no] = { key: b.key, kind: b.kind, file: b.key + "-" + SUF }; }
  const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 900, height: 1200 } });
  const tmp = path.join(HTML, `_build-${SUF}.html`);
  const todo = books.filter(b => !only.length || only.includes(b.key));
  for (const b of todo) {
    // 組む時は手元の Noto Serif CJK JP(同梱の書体と同じ字)で測る
    fs.writeFileSync(tmp, shell("x", "").replace("</head>", '<style>body{font-family:"Noto Serif CJK JP",serif!important;padding:0!important}</style></head>').replace('<script src="proc.js"></script>', ""));
    await pg.goto("file://" + tmp); await pg.evaluate(() => document.fonts.ready);
    const sup = (x) => x.replace(/10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (m, e) => "10<sup>" + [...e].map(c => c === "⁻" ? "−" : "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).join("") + "</sup>").replace(/[₀-₉]/g, (c) => "<sub>" + "₀₁₂₃₄₅₆₇₈₉".indexOf(c) + "</sub>");   // 指数・下付きの字の大きさをそろえる(書体に小さい数字が無い)
    const nb = (x) => typeof x === "string" ? nobr(sup(x)) : Array.isArray(x) ? x.map(nb) : x && x.g ? { ...x, g: nobr(x.g) } : x;
    const one = (x) => x.k === "proc" ? { ...x, groups: procGroups(x).map(g => ({ ...g, pre: nb(g.pre), head: nb(g.head), cont: nb(g.cont), rows: nb(g.rows), title: nb(g.title) })) }
      : x.k === "t" ? { ...x, head: nb(x.head), rows: x.rows.map(r => Array.isArray(r) ? Object.assign(nb(r), r.id ? { id: r.id } : {}) : nb(r)) } : x.k === "h" ? { ...x, t: nb(x.t) } : { ...x, html: nb(x.html) };
    const prep = (d) => ({ id: d.id, no: d.no, rev: d.rev, title: d.title, blocks: d.blocks.map(one) });
    const cfg = { unitName: U.unitName, binder: b.name, W, EN };
    const res = [];
    for (const d of b.docs) {
      const imgs = JSON.stringify(d.blocks).match(/img\/[^"\\]+/g);
      if (imgs) await pg.evaluate((l) => Promise.all(l.map(s => new Promise(r => { const i = new Image(); i.onload = () => r(); i.onerror = () => r(s); i.src = s; }))).then(x => x.filter(Boolean)), imgs).then(x => { if (x.length) throw new Error(d.no + ": 図が無い " + x.join(" ")); });
      res.push({ d, ...(await pg.evaluate(layout, { doc: prep(d), cfg })) });
    }
    // 一覧(綴りの初めの頁)
    const list = res.map(r => [r.d.no, `<a href="#${r.d.id}">${r.d.title}</a>`, String(r.d.rev), String(r.n)]);
    const cover = { id: "top", no: b.no, rev: b.rev, title: W.list, blocks: [
      ...(b.noList ? [] : [D.h(W.docs), D.tbl([W.pages === "Pages" ? 34 : 30, 0, 14, 14], [W.no, W.ti, W.rev, W.pages], list, { mid: [0, 2, 3] })]),
      D.h(W.hist), D.tbl([14, 26, 0], [W.rev, W.date, W.what], b.history, { mid: [0, 1] }), ...(b.front || [])] };
    const c = await pg.evaluate(layout, { doc: prep(cover), cfg });
    const html = shell(`${U.unitShort} ${b.name}`, [c.html, ...res.map(r => r.html)].map(h => link(h, b)).join("\n"));
    b.pages = c.n + res.reduce((s, r) => s + r.n, 0);
    fs.writeFileSync(path.join(HTML, `${b.key}-${SUF}.html`), html);
    console.log(`${b.key}-${SUF}: ${b.docs.length} 文書 ${b.pages} 頁`);
  }
  fs.unlinkSync(tmp);
  // 使う字だけの書体
  const files = fs.readdirSync(HTML).filter(f => f.endsWith(".html") && !f.startsWith("_build") && fs.readFileSync(path.join(HTML, f), "utf8").includes('href="proc.css"'));
  const chars = new Set(); for (const f of files) for (const ch of fs.readFileSync(path.join(HTML, f), "utf8")) if (ch > "\u001f") chars.add(ch);
  for (let i = 0x20; i < 0x7f; i++) chars.add(String.fromCharCode(i));
  // 今の書体に入っている字は proc-chars.txt に書いてある。新しい字が無ければ書体を書き直さない(号機を 1 つ組むたびに共通の書体が変わらないように)
  const txt = path.join(__dirname, "proc-chars.txt"), had = fs.existsSync(txt) ? fs.readFileSync(txt, "utf8") : "", woff = w => path.join(HTML, "font", `proc-${w}.woff2`);
  const add = [...chars].filter(ch => !had.includes(ch));
  if (add.length) { for (const ch of had) chars.add(ch); fs.writeFileSync(txt, [...chars].sort().join("")); console.log("書体に足す字", add.length); }
  if (add.length || !fs.existsSync(woff("400")) || !fs.existsSync(woff("700"))) for (const [w, f] of [["400", "Regular"], ["700", "Bold"]])
    cp.execFileSync("pyftsubset", [`/usr/share/fonts/opentype/noto/NotoSerifCJK-${f}.ttc`, "--font-number=0", "--text-file=" + txt, "--flavor=woff2", "--layout-features=kern", `--output-file=${woff(w)}`]);
  // 同梱の書体で開き直して、はみ出しと頁の数を確かめる → PDF
  let ng = 0;
  for (const b of todo) {
    const f = path.join(HTML, `${b.key}-${SUF}.html`);
    await pg.goto("file://" + f); await pg.evaluate(() => document.fonts.ready);
    const r = await pg.evaluate(() => { document.body.style.zoom = 1; const bad = []; document.querySelectorAll(".page").forEach(p => { const bd = p.querySelector(".bd"), l = bd.lastElementChild, ft = p.querySelector(".ft").getBoundingClientRect(); if (l && l.getBoundingClientRect().bottom > ft.top + 0.5) bad.push(p.querySelector(".hd").textContent.slice(0, 60)); p.querySelectorAll("td,th,.wd").forEach(c => { if (c.scrollWidth > c.clientWidth + 2) bad.push("幅 " + c.textContent.slice(0, 30)); }); }); return { bad, fonts: [...document.fonts].map(x => x.weight + x.status).join() }; });
    if (r.bad.length) { ng++; console.log("はみ出し", b.key, r.bad); }
    // PDF の中の写真は JPEG で入れる(webp のままだと展開されて 8 MB を超える)
    if (!htmlOnly) {
      const list = [...new Set((fs.readFileSync(f, "utf8").match(/img\/[\w-]+\.webp/g) || []))].map(n => [n, fs.readFileSync(path.join(HTML, n)).toString("base64")]);
      if (list.length) await pg.evaluate(async (l) => { for (const [n, b64] of l) { const i = new Image(); i.src = "data:image/webp;base64," + b64; await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext("2d").drawImage(i, 0, 0); const j = c.toDataURL("image/jpeg", 0.86); for (const e of document.querySelectorAll('img[src="' + n + '"]')) { e.src = j; await e.decode(); } } }, list);
    }
    if (!htmlOnly) await pg.pdf({ path: path.join(DOCS, `${b.key}-${unit}.pdf`), preferCSSPageSize: true, printBackground: true });
  }
  // つなぎ先が無い番号
  for (const b of todo) { const t = fs.readFileSync(path.join(HTML, `${b.key}-${SUF}.html`), "utf8"); for (const m of new Set(t.match(/(?:EOP|ARP|OP|OM|SIM)-[A-Z0-9]+-\d\d/g) || [])) if (!bookFile[m] && !U.binders.includes(m)) { ng++; console.log("無い番号", b.key, m); } }
  await br.close(); if (ng) process.exitCode = 1;
})();
