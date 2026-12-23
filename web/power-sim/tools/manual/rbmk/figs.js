/* 1号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/rbmk/figdata.js) */
"use strict";
const fs = require("fs"), path = require("path");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "figdata.json"), "utf8"));
const svg = (w, h, x0, y0, body, wmm) => `<svg viewBox="${x0} ${y0} ${w} ${h}" style="width:${wmm}mm;height:${(wmm * h / w).toFixed(1)}mm" fill="none" stroke="#000" stroke-width="1.5" stroke-linejoin="round">${body}</svg>`;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.s || 17}" text-anchor="${o.a || "middle"}" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke">${s}</text>`;
const L = (pts, w, dash) => `<path d="M${pts.map(p => p.join(" ")).join("L")}"${w ? ` stroke-width="${w}"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

function system() {
  const o = [], S = 2.6, W = 1.6;
  const pipe = (p, w = W) => o.push(L(p, w));
  const arrow = (x, y, d) => o.push(`<path d="M0 0L-11 -5L-11 5Z" fill="#000" stroke="none" transform="translate(${x} ${y})rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]})"/>`);
  const valve = (x, y, v) => o.push(`<path d="M-11 -8L11 8L11 -8L-11 8Z" fill="#fff" transform="translate(${x} ${y})${v ? "rotate(90)" : ""}"/>`);
  const pump = (x, y, d) => o.push(`<g transform="translate(${x} ${y})rotate(${{ r: 0, l: 180, u: 270 }[d]})"><circle r="16" fill="#fff"/><path d="M16 0L-8 -13.8L-8 13.8Z"/></g>`);
  const box = (x, y, w, h, t, t2) => { o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>`); const c = x + w / 2, m = y + h / 2; if (t2) { o.push(T(c, m - 3, t), T(c, m + 16, t2)); } else o.push(T(c, m + 6, t)); };
  const dot = (x, y) => o.push(`<circle cx="${x}" cy="${y}" r="3.2" fill="#000" stroke="none"/>`);
  // 炉心(黒鉛と燃料チャンネル)
  o.push(`<rect x="150" y="270" width="190" height="180" fill="#fff" stroke-width="2.6"/>`);
  for (let i = 0; i < 6; i++) o.push(`<path d="M${170 + i * 30} 250V470" stroke-width="2.2"/>`);
  o.push(T(245, 366, "炉心（黒鉛）"), T(245, 246, "燃料チャンネル 1,661 本", { s: 15 }));
  pipe([[170, 470], [320, 470]], S); pipe([[170, 250], [320, 250]], S);
  // 分離器・主循環
  o.push(`<rect x="196" y="110" width="150" height="58" rx="28" fill="#fff" stroke-width="2.2"/><path d="M202 146H340" stroke-dasharray="6 4"/>`, T(271, 135, "気水分離器"));
  pipe([[170, 250], [130, 250], [130, 139], [196, 139]], S); arrow(196, 139, "r"); o.push(T(122, 200, "水と蒸気", { a: "end", s: 15 }));
  pipe([[330, 162], [380, 162], [380, 540], [245, 540], [245, 470]], S); pump(380, 330, "u"); o.push(`<rect x="360" y="310" width="40" height="40" fill="#fff" stroke="none"/><g transform="translate(380 330)rotate(90)"><circle r="16" fill="#fff"/><path d="M16 0L-8 -13.8L-8 13.8Z"/></g>`, T(404, 316, "主循環", { a: "start", s: 16 }), T(404, 334, "ポンプ", { a: "start", s: 16 }), T(404, 351, "P-1〜P-8", { a: "start", s: 14 }));
  arrow(245, 474, "u"); o.push(T(400, 562, "1 ループに 4 台、2 ループ", { s: 15 }));
  // 主蒸気・タービン
  pipe([[271, 110], [271, 50], [665, 50], [665, 112]], S); pipe([[330, 50], [330, 10]]); valve(330, 28, 1); arrow(330, 4, "u"); dot(330, 50); o.push(T(346, 24, "安全弁", { a: "start" }));
  valve(450, 50); o.push(T(450, 80, "主蒸気隔離弁")); valve(610, 50); o.push(T(610, 80, "タービン弁")); arrow(665, 116, "d");
  pipe([[530, 50], [530, 236], [760, 236]]); dot(530, 50); valve(630, 236); arrow(760, 236, "r"); o.push(T(630, 265, "主蒸気ダンプ БРУ-К"));
  pipe([[694, 108], [694, 60], [815, 60], [815, 112]], S); arrow(815, 121, "d");
  o.push(`<path d="M600 145H990" stroke-width="2.4"/><path d="M640 122L706 104V186L640 168Z" fill="#fff" stroke-width="2.2"/><path d="M770 104L815 122L860 104V186L815 168L770 186Z" fill="#fff" stroke-width="2.2"/><circle cx="930" cy="145" r="34" fill="#fff" stroke-width="2.2"/>`, T(674, 151, "高圧"), T(815, 151, "低圧"), T(930, 151, "発電機", { s: 16 }));
  // 復水・給水
  o.push(L([[778, 186], [778, 212]]), L([[852, 186], [852, 212]])); box(760, 212, 110, 58, "復水器");
  pipe([[960, 228], [870, 228]]); arrow(870, 228, "l"); pipe([[870, 254], [960, 254]]); arrow(962, 254, "r"); o.push(T(966, 247, "循環水", { a: "start" }));
  pipe([[815, 270], [815, 345], [610, 345]]); pump(772, 345, "l"); o.push(T(772, 381, "КЭН-1〜3")); box(642, 321, 74, 48, "復水", "浄化"); arrow(610, 345, "l"); box(548, 325, 62, 40, "脱気器");
  pipe([[579, 365], [579, 430], [475, 430], [475, 196], [310, 196], [310, 168]]); pump(530, 430, "l"); o.push(T(545, 466, "ПЭН-1〜5")); valve(475, 304, 1); o.push(T(491, 310, "給水調節弁", { a: "start" })); arrow(310, 170, "u");
  // 水源・ECCS・停止時冷却
  box(850, 398, 100, 42, "復水貯蔵", ""); o.pop(); o.pop(); o.push(`<rect x="860" y="396" width="110" height="46" fill="#fff"/>`, T(915, 425, "タンク A・B")); pipe([[915, 396], [915, 300], [860, 300], [860, 270]]); arrow(860, 272, "u"); o.push(T(925, 340, "補給", { a: "start", s: 15 }));
  pipe([[915, 442], [915, 510], [285, 510], [285, 470]]); pump(680, 510, "l"); o.push(T(690, 546, "ECCS（電動 2 台・ディーゼル 1 台）")); valve(480, 510); o.push(T(480, 536, "注入弁")); arrow(285, 474, "u");
  pipe([[400, 240], [60, 240]]); o.pop();
  pipe([[130, 250], [60, 250], [60, 500], [205, 500], [205, 470]]); dot(130, 250); pump(60, 330, "u"); o.push(`<rect x="40" y="310" width="40" height="40" fill="#fff" stroke="none"/><g transform="translate(60 330)rotate(90)"><circle r="16" fill="#fff"/><path d="M16 0L-8 -13.8L-8 13.8Z"/></g>`); box(28, 390, 64, 46, "熱", "交換器"); arrow(205, 474, "u"); o.push(T(66, 528, "停止時冷却 1・2"));
  return svg(1070, 570, -22, -2, o.join(""), 150);
}

// 線が下がりながら値 v を通る所(引出線の先)
const at = (d, v) => { for (let i = d.length - 1; i > 0; i--) { const [a, b] = [d[i - 1], d[i]]; if (a[1] >= v && b[1] <= v) return a[0] + (b[0] - a[0]) * (a[1] - v) / ((a[1] - b[1]) || 1); } return d[0][0]; };
// 縦に並べた線図(1 面に 1 つの量)
function panels({ w, h, x0, x1, xt, xl, P, wmm, gap = 36 }) {
  const lx = 74, rx = 14, o = [], X = v => lx + (v - x0) / (x1 - x0) * (w - lx - rx); let y = 26;
  P.forEach((p, pi) => {
    const Y = v => y + h - (v - p.y0) / (p.y1 - p.y0) * h, end = pi === P.length - 1;
    o.push(T(lx, y - 8, p.t, { a: "start", s: 16 }));
    p.yt.forEach(v => { if (v > p.y0 && v < p.y1) o.push(L([[lx, Y(v)], [w - rx, Y(v)]], .4)); o.push(L([[lx - 5, Y(v)], [lx, Y(v)]], 1), T(lx - 9, Y(v) + 5.5, v.toFixed(p.f || 0), { a: "end", s: 15 })); });
    xt.forEach(v => { o.push(L([[X(v), y + h], [X(v), y + h + 5]], 1)); if (end) o.push(T(X(v), y + h + 21, String(v), { s: 15 })); });
    o.push(`<rect x="${lx}" y="${y}" width="${w - lx - rx}" height="${h}" stroke-width="1"/>`);
    p.S.forEach(s => { o.push(L(s.d.filter(a => a[0] >= x0 && a[0] <= x1).map(a => [X(a[0]).toFixed(1), Y(a[1]).toFixed(1)]), 2, s.dash)); });
    (p.R || []).forEach(r => o.push(`<path d="M${X(r[0]).toFixed(1)} ${Y(r[1]).toFixed(1)}L${X(r[2]).toFixed(1)} ${Y(r[3]).toFixed(1)}" fill="none" stroke="#000" stroke-width="0.8"/>`));   // 引出線
    (p.N || []).forEach(n => o.push(T(X(n[0]), Y(n[1]), n[2], { a: n[3] || "start", s: 15 })));
    y += h + gap + (end ? 0 : 0);
  });
  o.push(T(lx + (w - lx - rx) / 2, y + 16, xl, { s: 15 }));
  return svg(w, y + 22, 0, 0, o.join(""), wmm);
}
const N = D.az;
const az = () => panels({ w: 900, h: 260, x0: 0, x1: 8, xt: [0, 1, 2, 3, 4, 5, 6, 7, 8], xl: "AZ-5 を押してからの時間（秒）", wmm: 140, P: [
  { t: "中性子束（%）", y0: 0, y1: 300, yt: [0, 50, 100, 150, 200, 250, 300], S: [{ d: N[0].d }, { d: N[2].d, dash: "9 5" }, { d: N[3].d, dash: "3 4" }, { d: N[4].d }], R: [[4.65, 225, at(N[4].d, 225), 225], [4.65, 175, at(N[3].d, 175), 175], [4.65, 125, at(N[2].d, 125), 125]], N: [[4.7, 220, `ORM ${N[4].orm} 本（燃料 損傷）`], [4.7, 170, `ORM ${N[3].orm} 本`], [4.7, 120, `ORM ${N[2].orm} 本`], [.12, 22, `ORM ${N[0].orm} 本`]] }] });
const xe = () => panels({ w: 900, h: 210, x0: 0, x1: 48, xt: [0, 6, 12, 18, 24, 30, 36, 42, 48], xl: "出力を下げ始めてからの時間（時間）", wmm: 140, P: [
  { t: "Xe-135（定格の平衡 = 1）", y0: 0, y1: 1.4, yt: [0, .2, .4, .6, .8, 1, 1.2, 1.4], f: 1, S: [{ d: D.xe.trip }, { d: D.xe.half, dash: "9 5" }], N: [[28, .62, "定格からの AZ-5"], [30, .84, "定格から 50 % へ"]] }] });
module.exports = { system, az, xe };
