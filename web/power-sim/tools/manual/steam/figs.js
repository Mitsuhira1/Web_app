/* 8号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/steam/figdata.js) */
"use strict";
const fs = require("fs"), path = require("path");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "figdata.json"), "utf8"));
const svg = (w, h, x0, y0, body, wmm) => `<svg viewBox="${x0} ${y0} ${w} ${h}" style="width:${wmm}mm;height:${(wmm * h / w).toFixed(1)}mm" fill="none" stroke="#000" stroke-width="1.5" stroke-linejoin="round">${body}</svg>`;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.s || 17}" text-anchor="${o.a || "middle"}" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke">${s}</text>`;
const L = (pts, w, dash) => `<path d="M${pts.map(p => p.join(" ")).join("L")}"${w ? ` stroke-width="${w}"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

function system() {
  const o = [], S = 2.6, W = 1.6;
  const pipe = (p, w = S) => o.push(L(p, w)), dash = (p) => o.push(L(p, W, "8 5"));
  const arrow = (x, y, d) => o.push(`<path d="M0 0L-12 -5.5L-12 5.5Z" fill="#000" stroke="none" transform="translate(${x} ${y})rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]})"/>`);
  const valve = (x, y, v) => o.push(`<path d="M-12 -8L12 8L12 -8L-12 8Z" fill="#fff" transform="translate(${x} ${y})${v ? "rotate(90)" : ""}"/>`);
  const pump = (x, y, d) => o.push(`<circle cx="${x}" cy="${y}" r="15" fill="#fff" stroke-width="2.2"/><path d="M-7 -9L11 0L-7 9Z" fill="#000" stroke="none" transform="translate(${x} ${y})rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]})"/>`);
  const box = (x, y, w, h, ...t) => { o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke-width="2.2"/>`); t.forEach((s, i) => o.push(T(x + w / 2, y + h / 2 + 6 + (i - (t.length - 1) / 2) * 20, s, { s: i ? 15 : 17 }))); };
  // ボイラ
  o.push(`<rect x="60" y="40" width="190" height="52" rx="26" fill="#fff" stroke-width="2.6"/>`, T(155, 72, "蒸気ドラム"));
  box(80, 150, 150, 190, "火炉・水壁", "バーナ 20 本");
  pipe([[100, 92], [100, 150]]); arrow(100, 149, "d"); pipe([[210, 150], [210, 92]]); arrow(210, 93, "u"); o.push(T(155, 128, "自然循環", { s: 15 }));
  box(300, 150, 120, 44, "過熱器 SH"); box(300, 220, 120, 44, "再熱器 RH"); box(300, 290, 120, 44, "節炭器");
  dash([[230, 172], [300, 172]]); dash([[360, 194], [360, 220]]); dash([[360, 264], [360, 290]]);
  // 主蒸気
  pipe([[250, 66], [276, 66], [276, 128], [340, 128], [340, 150]]); arrow(340, 149, "d");
  pipe([[420, 172], [456, 172], [456, 66], [560, 66], [560, 128]]); arrow(560, 128, "d"); valve(508, 66); o.push(T(508, 48, "主蒸気止め弁", { s: 15 }), T(508, 88, "17.2 MPa", { s: 13 }), T(508, 104, "538 ℃", { s: 13 }));
  // タービン
  o.push(L([[536, 170], [1000, 170]], 3));
  const tb = (x, w, t) => o.push(`<path d="M${x} 146L${x + w} 118V222L${x} 194Z" fill="#fff" stroke-width="2.2"/>`, T(x + w / 2 + 4, 176, t));
  tb(548, 74, "高圧"); tb(664, 74, "中圧"); tb(780, 86, "低圧"); o.push(`<circle cx="940" cy="170" r="40" fill="#fff" stroke-width="2.2"/>`, T(940, 176, "発電機"), T(940, 116, "600 MW、3,000 rpm", { s: 15 }));
  pipe([[606, 217], [606, 252], [420, 252]]); arrow(421, 252, "l"); o.push(T(510, 274, "低温再熱", { s: 15 }));
  pipe([[420, 232], [440, 232], [440, 212], [640, 212], [640, 84], [676, 84], [676, 140]]); arrow(676, 140, "d"); o.push(T(646, 76, "再熱 538 ℃", { a: "start", s: 15 }));
  pipe([[722, 124], [722, 100], [796, 100], [796, 138]]); arrow(796, 138, "d");
  // 復水器
  box(770, 270, 170, 56, "復水器", "真空 約 95 kPa"); pipe([[826, 210], [826, 270]]); arrow(826, 269, "d");
  pipe([[1040, 298], [940, 298]], W); arrow(941, 298, "l"); o.push(T(1000, 288, "循環水", { s: 15 }));
  // 復水 → 脱気器 → 給水
  pipe([[855, 326], [855, 440], [600, 440]]); pump(855, 386, "d"); o.push(T(880, 392, "復水ポンプ CEP", { a: "start", s: 15 }));
  box(690, 416, 110, 48, "低圧加熱器"); box(520, 416, 80, 48, "脱気器"); arrow(601, 440, "l");
  pipe([[560, 464], [560, 520], [360, 520], [360, 334]]); arrow(360, 335, "u"); pump(560, 492, "d"); o.push(T(584, 498, "給水ポンプ BFP-A・BFP-B、予備 電動", { a: "start", s: 15 }));
  box(400, 497, 110, 46, "高圧加熱器"); valve(360, 440, 1); o.push(T(378, 446, "給水調節弁", { a: "start", s: 15 }));
  pipe([[300, 312], [262, 312], [262, 76], [246, 76]]); arrow(247, 76, "l");
  // 燃料・空気・排ガス
  box(20, 440, 104, 46, "ミル A〜E"); pipe([[100, 440], [100, 340]], W); arrow(100, 341, "u"); o.push(T(20, 508, "一次空気 PAF", { a: "start", s: 15 }));
  box(166, 440, 92, 46, "GAH"); pipe([[190, 440], [190, 340]], W); arrow(190, 341, "u"); pump(212, 520, "u"); pipe([[212, 505], [212, 486]], W); o.push(T(234, 526, "FDF", { a: "start", s: 15 }));
  dash([[312, 334], [312, 372]]); dash([[280, 406], [280, 422], [240, 422], [240, 440]]); dash([[240, 486], [280, 486], [280, 580], [330, 580]]); arrow(330, 580, "r");
  box(330, 558, 130, 44, "電気集塵機 ESP"); dash([[460, 580], [520, 580]]); pump(500, 580, "r"); o.push(T(500, 616, "IDF", { s: 15 })); dash([[515, 580], [570, 580]]); arrow(570, 580, "r"); box(570, 558, 120, 44, "脱硫 FGD"); dash([[690, 580], [760, 580]]); arrow(760, 580, "r"); box(760, 558, 80, 44, "煙突");
  box(262, 372, 74, 34, "SCR"); o.push(T(870, 586, "破線は燃焼ガスと排ガス", { a: "start", s: 15 }));
  return svg(1050, 606, 10, 30, o.join(""), 160);
}

// 縦に並べた線図(1 面に 1 つの量)
function panels({ w, h, x0, x1, xt, xl, P, wmm, gap = 36 }) {
  const lx = 74, rx = 14, o = [], X = v => lx + (v - x0) / (x1 - x0) * (w - lx - rx); let y = 26;
  P.forEach((p, pi) => {
    const Y = v => y + h - (v - p.y0) / (p.y1 - p.y0) * h, end = pi === P.length - 1;
    o.push(T(lx, y - 8, p.t, { a: "start", s: 16 }));
    p.yt.forEach(v => { if (v > p.y0 && v < p.y1) o.push(L([[lx, Y(v)], [w - rx, Y(v)]], .4)); o.push(L([[lx - 5, Y(v)], [lx, Y(v)]], 1), T(lx - 9, Y(v) + 5.5, v.toFixed(p.f || 0), { a: "end", s: 15 })); });
    xt.forEach(v => { o.push(L([[X(v), y + h], [X(v), y + h + 5]], 1)); if (end) o.push(T(X(v), y + h + 21, String(v), { s: 15 })); });
    o.push(`<rect x="${lx}" y="${y}" width="${w - lx - rx}" height="${h}" stroke-width="1"/>`);
    p.S.forEach(s => { o.push(L(s.d.filter(a => a[0] >= x0 && a[0] <= x1).map(a => [X(a[0]).toFixed(1), Y(Math.max(p.y0, Math.min(p.y1, a[1]))).toFixed(1)]), 2, s.dash)); });
    (p.N || []).forEach(n => o.push(T(X(n[0]), Y(n[1]), n[2], { a: n[3] || "start", s: 15 })));
    y += h + gap;
  });
  o.push(T(lx + (w - lx - rx) / 2, y + 16, xl, { s: 15 }));
  return svg(w, y + 22, 0, 0, o.join(""), wmm);
}
const col = (a, i) => a.map(r => [r[0], r[i]]);
const start = () => panels({ w: 900, h: 96, x0: 0, x1: 3.5, xt: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], xl: "始めからの時間（時間）", wmm: 146, P: [
  { t: "ドラム圧力（MPa）", y0: 0, y1: 20, yt: [0, 5, 10, 15, 20], S: [{ d: col(D.start, 1) }] },
  { t: "主蒸気温度（℃）", y0: 0, y1: 600, yt: [0, 200, 400, 600], S: [{ d: col(D.start, 2) }] },
  { t: "回転数（rpm）", y0: 0, y1: 3200, yt: [0, 1500, 3000], S: [{ d: col(D.start, 3) }], N: [[.74, 1750, "暖機 約 27 分"]] },
  { t: "電気出力（MW）", y0: 0, y1: 640, yt: [0, 200, 400, 600], S: [{ d: col(D.start, 4) }], N: [[1.33, 90, "並列", "end"]] }] });
const mft = () => panels({ w: 900, h: 190, x0: 0, x1: 5, xt: [0, 1, 2, 3, 4, 5], xl: "MFT からの時間（分）", wmm: 146, P: [
  { t: "ドラム水位（mm）", y0: -400, y1: 1000, yt: [-400, -200, 0, 200, 400, 600, 800, 1000], S: [{ d: col(D.mft, 1) }, { d: col(D.mft, 2), dash: "9 5" }], N: [[1.5, 50, "指示（21-01）"], [1.5, 660, "保有（ボイラ 35-21）"]] }] });
const elem = () => panels({ w: 900, h: 150, x0: 0, x1: 40, xt: [0, 10, 20, 30, 40], xl: "時間（分）", wmm: 146, P: [
  { t: "ドラム水位 指示（mm）", y0: -50, y1: 250, yt: [-50, 0, 50, 100, 150, 200, 250], S: [{ d: col(D.e3, 1) }, { d: col(D.e1, 1), dash: "9 5" }], N: [[27, 208, "1 要素"], [27, 60, "3 要素"]] }] });
module.exports = { system, start, mft, elem };
