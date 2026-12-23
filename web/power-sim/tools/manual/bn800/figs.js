/* 4号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/bn800/figdata.js) */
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
  const pump = (x, y, d) => o.push(`<g transform="translate(${x} ${y})rotate(${{ r: 0, l: 180, u: 270, d: 90 }[d]})"><circle r="16" fill="#fff"/><path d="M16 0L-8 -13.8L-8 13.8Z"/></g>`);
  const box = (x, y, w, h, t, t2) => { o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>`); const c = x + w / 2, m = y + h / 2; if (t2) { o.push(T(c, m - 3, t), T(c, m + 16, t2)); } else o.push(T(c, m + 6, t)); };
  const dot = (x, y) => o.push(`<circle cx="${x}" cy="${y}" r="3.2" fill="#000" stroke="none"/>`);
  // 炉容器(プール)
  o.push(`<path d="M20 90V430Q20 500 90 500H270Q340 500 340 430V90Z" fill="#fff" stroke-width="2.8"/><path d="M20 128H340" stroke-dasharray="6 4"/>`, T(180, 114, "カバーガス Ar", { s: 15 }), T(180, 80, "原子炉容器"));
  o.push(L([[20, 330], [92, 330]], 2), L([[180, 330], [340, 330]], 2));   // 高温側と低温側の仕切り
  o.push(`<rect x="92" y="290" width="88" height="110" fill="#fff" stroke-width="2.4"/>`, T(136, 351, "炉心"), T(136, 158, "高温の Na", { s: 15 }), T(74, 470, "低温の Na", { s: 15 }));
  arrow(136, 262, "u"); o.push(L([[136, 288], [136, 268]]));
  o.push(`<rect x="246" y="190" width="56" height="170" fill="#fff" stroke-width="2.2"/>`, T(274, 180, "中間熱交換器", { s: 14 }), T(274, 282, "IHX", { s: 15 }));
  o.push(L([[222, 215], [240, 215]])); arrow(244, 215, "r"); o.push(L([[274, 362], [274, 384]])); arrow(274, 390, "d");
  pump(212, 440, "l"); o.push(L([[268, 440], [228, 440]]), L([[196, 440], [136, 440], [136, 408]])); arrow(136, 404, "u"); o.push(T(250, 474, "ГЦН-1-1〜3", { s: 15 }));
  // 2 次ナトリウム
  pipe([[302, 214], [560, 214], [560, 250]], S); arrow(560, 254, "d"); o.push(T(480, 206, "2 次 Na（高温）", { s: 15 }));
  pipe([[560, 400], [560, 440], [390, 440], [390, 336], [302, 336]], S); arrow(306, 336, "l"); pump(470, 440, "l"); o.push(T(470, 474, "ГЦН-2-1〜3", { s: 15 }));
  o.push(`<rect x="524" y="254" width="72" height="146" fill="#fff" stroke-width="2.4"/>`, T(560, 322, "蒸気"), T(560, 342, "発生器"), T(560, 246, "", {}));
  pipe([[430, 214], [430, 244]]); dot(430, 214); box(396, 244, 68, 46, "AHX", "空気"); pipe([[430, 290], [430, 336], [390, 336]]); dot(390, 336);
  o.push(T(470, 312, "ループ 1・2", { a: "middle", s: 13 }));
  pipe([[390, 440], [390, 494]]); dot(390, 440); valve(390, 466, 1); box(350, 494, 90, 40, "ドレン槽"); o.push(T(395, 554, "1 ループに 1 台、3 ループ", { s: 14 }));
  // 蒸気・タービン
  pipe([[596, 280], [640, 280], [640, 60], [716, 60], [716, 112]], S); arrow(716, 116, "d"); o.push(T(630, 170, "主蒸気", { a: "end", s: 15 })); pipe([[640, 80], [600, 80], [600, 40]]); valve(600, 62, 1); arrow(600, 34, "u"); dot(640, 80); o.push(T(588, 66, "安全弁", { a: "end", s: 15 }));
  valve(690, 60); o.push(T(700, 88, "蒸気加減弁", { a: "end", s: 14 })); o.pop(); o.push(T(690, 42, "蒸気加減弁", { a: "start", s: 14 }));
  pipe([[640, 236], [800, 236]]); dot(640, 236); valve(690, 236); arrow(800, 236, "r"); o.push(T(690, 264, "БРУ-К"));
  o.push(`<path d="M680 145H1030" stroke-width="2.4"/><path d="M696 124L756 106V184L696 166Z" fill="#fff" stroke-width="2.2"/><path d="M800 106L845 122L890 106V184L845 168L800 184Z" fill="#fff" stroke-width="2.2"/><circle cx="970" cy="145" r="34" fill="#fff" stroke-width="2.2"/>`, T(726, 151, "高圧"), T(845, 151, "低圧"), T(970, 151, "発電機", { s: 16 }));
  pipe([[745, 108], [745, 74], [845, 74], [845, 118]], S); arrow(845, 121, "d");
  o.push(L([[808, 184], [808, 212]]), L([[882, 184], [882, 212]])); box(800, 212, 90, 58, "復水器");
  pipe([[960, 228], [890, 228]]); arrow(890, 228, "l"); pipe([[890, 254], [960, 254]]); arrow(962, 254, "r"); o.push(T(968, 247, "循環水", { a: "start" }));
  pipe([[845, 270], [845, 400], [790, 400]]); pump(845, 336, "d"); o.push(T(872, 342, "CP-1〜3", { a: "start" })); arrow(790, 400, "l"); box(712, 380, 78, 40, "脱気器");
  pipe([[751, 420], [751, 480], [640, 480], [640, 376], [596, 376]]); pump(700, 480, "l"); o.push(T(716, 516, "給水ポンプ 3 台")); valve(640, 430, 1); o.push(T(656, 446, "給水調節弁", { a: "start", s: 14 })); o.pop(); o.push(T(628, 420, "給水", { a: "end", s: 14 }), T(628, 438, "調節弁", { a: "end", s: 14 })); arrow(600, 376, "l");
  return svg(1070, 556, 0, 14, o.join(""), 150);
}

// 縦に並べた線図(1 面に 1 つの量)
function panels({ w, h, x0, x1, xt, xl, P, wmm, gap = 36 }) {
  const lx = 74, rx = 14, o = [], X = v => lx + (v - x0) / (x1 - x0) * (w - lx - rx); let y = 26;
  P.forEach((p, pi) => {
    const Y = v => y + h - (v - p.y0) / (p.y1 - p.y0) * h, end = pi === P.length - 1;
    o.push(T(lx, y - 8, p.t, { a: "start", s: 16 }));
    p.yt.forEach(v => { if (v > p.y0 && v < p.y1) o.push(L([[lx, Y(v)], [w - rx, Y(v)]], .4)); o.push(L([[lx - 5, Y(v)], [lx, Y(v)]], 1), T(lx - 9, Y(v) + 5.5, v.toFixed(p.f || 0).replace("-", "−"), { a: "end", s: 15 })); });
    xt.forEach(v => { o.push(L([[X(v), y + h], [X(v), y + h + 5]], 1)); if (end) o.push(T(X(v), y + h + 21, String(v), { s: 15 })); });
    o.push(`<rect x="${lx}" y="${y}" width="${w - lx - rx}" height="${h}" stroke-width="1"/>`);
    p.S.forEach(s => { o.push(L(s.d.filter(a => a[0] >= x0 && a[0] <= x1).map(a => [X(a[0]).toFixed(1), Y(a[1]).toFixed(1)]), 2, s.dash)); });
    (p.N || []).forEach(n => o.push(T(X(n[0]), Y(n[1]), n[2], { a: n[3] || "start", s: 15 })));
    y += h + gap + (end ? 0 : 0);
  });
  o.push(T(lx + (w - lx - rx) / 2, y + 16, xl, { s: 15 }));
  return svg(w, y + 22, 0, 0, o.join(""), wmm);
}
const az = () => panels({ w: 900, h: 260, x0: 0, x1: 4, xt: [0, 1, 2, 3, 4], xl: "АЗ からの時間（時間）", wmm: 140, P: [
  { t: "炉入口 Na（℃）", y0: 200, y1: 600, yt: [200, 250, 300, 350, 400, 450, 500, 550, 600], S: [{ d: D.az.auto.filter(a => a[1] <= 600) }, { d: D.az.f3, dash: "9 5" }, { d: D.az.f5, dash: "3 4" }, { d: D.az.f8 }],
    N: [[1.2, 512, "給水調節弁 自動のまま", "end"], [2.55, 411, "手動 3 %"], [2.55, 326, "手動 5 %"], [0.95, 264, "手動 8 %", "end"]] }] });
const p2 = () => panels({ w: 900, h: 220, x0: 0, x1: 10, xt: [0, 2, 4, 6, 8, 10], xl: "ГЦН-2 が 1 台止まってからの時間（分）", wmm: 140, P: [
  { t: "炉出口 Na（℃）", y0: 480, y1: 600, yt: [480, 500, 520, 540, 560, 580, 600], S: [{ d: D.p2.none }, { d: D.p2.ks, dash: "9 5" }], N: [[2.1, 585, "何もしない（575 ℃ で АЗ）"], [3, 525, "20 秒後に КС「高」で 60 % まで下げる"]] }] });
const ks = () => panels({ w: 900, h: 220, x0: 0, x1: 100, xt: [0, 20, 40, 60, 80, 100], xl: "КС 挿入（%）", wmm: 140, P: [
  { t: "КС の反応度（pcm）", y0: -6000, y1: 0, yt: [-6000, -5000, -4000, -3000, -2000, -1000, 0], S: [{ d: D.ks }] }] });
module.exports = { system, az, p2, ks };
