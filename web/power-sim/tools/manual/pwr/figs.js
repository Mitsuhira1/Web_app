/* 2号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/pwr/figdata.js) */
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
  // 格納容器
  o.push(`<rect x="15" y="100" width="385" height="500" stroke-width="3.2"/>`, T(28, 124, "格納容器", { a: "start" }));
  // 一次系
  pipe([[120, 390], [305, 390], [305, 340]], S); pipe([[335, 340], [335, 445], [120, 445]], S); pipe([[190, 300], [190, 390]]); dot(190, 390);
  o.push(`<path d="M60 370A30 28 0 0 1 120 370V470A30 28 0 0 1 60 470Z" fill="#fff" stroke-width="2.2"/><rect x="72" y="400" width="36" height="54"/>`, T(90, 432, "炉心", { s: 15 }), T(90, 525, "原子炉容器"));
  o.push(`<path d="M170 215A20 16 0 0 1 210 215V285A20 16 0 0 1 170 285Z" fill="#fff" stroke-width="2.2"/><path d="M170 243H210"/>`, T(216, 262, "加圧器", { a: "start" }));
  o.push(`<path d="M278 190A42 34 0 0 1 362 190V235L350 260V322A30 22 0 0 1 290 322V260L278 235Z" fill="#fff" stroke-width="2.2"/><path d="M290 318H350M320 318V343M305 318V275A15 15 0 0 1 335 275V318" /><path d="M278 215H362" stroke-dasharray="6 4"/>`, T(320, 206, "SG"));
  pump(262, 445, "l"); o.push(T(262, 482, "RCP")); arrow(230, 390, "r"); arrow(208, 445, "l");
  o.push(T(152, 382, "高温側", { s: 15 }), T(205, 438, "低温側", { s: 15 }));
  pipe([[190, 199], [190, 172], [110, 172]]); valve(152, 172); arrow(112, 172, "l"); o.push(T(152, 158, "PORV")); box(46, 152, 64, 40, "PRT");
  // 主蒸気・タービン
  pipe([[320, 156], [320, 60], [665, 60], [665, 122]], S); pipe([[440, 60], [440, 14]]); valve(440, 36, 1); arrow(440, 8, "u"); dot(440, 60); o.push(T(456, 34, "PCV-21（大気へ）", { a: "start" }));
  valve(490, 60); o.push(T(490, 90, "MSIV")); valve(610, 60); o.push(T(610, 90, "ガバナ弁")); arrow(665, 125, "d");
  pipe([[545, 60], [545, 245], [760, 245]]); dot(545, 60); valve(640, 245); arrow(760, 245, "r"); o.push(T(640, 274, "ダンプ弁"));
  pipe([[694, 118], [694, 70], [712, 70]], S); pipe([[772, 70], [815, 70], [815, 122]], S); box(712, 52, 60, 36, "MSR"); arrow(815, 131, "d");
  o.push(`<path d="M600 155H990" stroke-width="2.4"/><path d="M640 132L706 114V196L640 178Z" fill="#fff" stroke-width="2.2"/><path d="M770 114L815 132L860 114V196L815 178L770 196Z" fill="#fff" stroke-width="2.2"/><circle cx="930" cy="155" r="34" fill="#fff" stroke-width="2.2"/>`, T(674, 161, "高圧"), T(815, 161, "低圧"), T(930, 161, "発電機", { s: 16 }));
  // 復水・給水
  o.push(L([[778, 196], [778, 222]]), L([[852, 196], [852, 222]])); box(760, 222, 110, 58, "復水器");
  pipe([[960, 238], [870, 238]]); arrow(870, 238, "l"); pipe([[870, 264], [960, 264]]); arrow(962, 264, "r"); o.push(T(966, 257, "海水", { a: "start" }));
  pipe([[815, 280], [815, 350], [610, 350]]); pump(772, 350, "l"); o.push(T(772, 386, "CP")); box(642, 326, 74, 48, "低圧", "加熱器"); arrow(610, 350, "l"); box(548, 330, 62, 40, "脱気器");
  pipe([[579, 370], [579, 430], [430, 430], [430, 235], [362, 235]]); pump(545, 430, "l"); o.push(T(560, 474, "MFP・S-MFP")); box(442, 406, 74, 48, "高圧", "加熱器"); valve(430, 320, 1); o.push(T(446, 326, "FIV", { a: "start" })); arrow(362, 235, "l");
  // 補助給水・安全注入
  pipe([[620, 505], [415, 505], [415, 270], [350, 270]]); pump(545, 505, "l"); o.push(T(545, 541, "AFW")); box(620, 484, 64, 42, "CST"); arrow(350, 270, "l");
  pipe([[620, 575], [180, 575], [180, 445]]); pump(545, 575, "l"); o.push(T(545, 611, "安全注入")); box(620, 554, 64, 42, "RWST"); arrow(180, 447, "u");
  o.push(`<path d="M216 510A20 14 0 0 1 256 510V546A20 14 0 0 1 216 546Z" fill="#fff" stroke-width="2.2"/>`, T(262, 535, "ACC", { a: "start" })); pipe([[236, 560], [236, 575]]); dot(236, 575);
  // CVCS
  pipe([[138, 445], [138, 540], [-32, 540], [-32, 470], [-48, 470]]); dot(138, 445); arrow(-48, 470, "l"); pipe([[-82, 490], [-82, 562], [158, 562], [158, 445]]); dot(158, 445);
  box(-116, 450, 68, 40, "VCT"); pump(-44, 562, "r"); o.push(T(-44, 598, "充填ポンプ")); pipe([[-82, 392], [-82, 450]]); arrow(-82, 450, "d"); box(-122, 344, 80, 48, "ホウ酸水", "純水"); o.push(T(-8, 532, "抽出", { s: 15 }));
  return svg(1140, 624, -126, -4, o.join(""), 170);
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
    p.S.forEach(s => { o.push(L(s.d.filter(a => a[0] >= x0 && a[0] <= x1).map(a => [X(a[0]).toFixed(1), Y(a[1]).toFixed(1)]), 2, s.dash)); });
    (p.N || []).forEach(n => o.push(T(X(n[0]), Y(n[1]), n[2], { a: n[3] || "start", s: 15 })));
    y += h + gap + (end ? 0 : 0);
  });
  o.push(T(lx + (w - lx - rx) / 2, y + 16, xl, { s: 15 }));
  return svg(w, y + 22, 0, 0, o.join(""), wmm);
}
const col = (a, i) => a.map(r => [r[0] / 60, r[i]]);
const gov = () => panels({ w: 900, h: 118, x0: 0, x1: 20, xt: [0, 5, 10, 15, 20], xl: "時間（分）", wmm: 150, P: [
  { t: "熱出力（%）", y0: 60, y1: 100, yt: [60, 70, 80, 90, 100], S: [{ d: col(D.gov.auto, 1) }, { d: col(D.gov.man, 1), dash: "9 5" }], N: [[14, 72.5, "制御棒 自動"], [14, 88, "制御棒 手動"]] },
  { t: "平均温度（℃）", y0: 298, y1: 310, yt: [298, 302, 306, 310], S: [{ d: col(D.gov.auto, 2) }, { d: col(D.gov.man, 2), dash: "9 5" }], N: [[14, 302.4, "制御棒 自動"], [14, 308, "制御棒 手動"]] },
  { t: "SG 圧力（MPa）", y0: 6.8, y1: 7.4, yt: [6.8, 7, 7.2, 7.4], f: 1, S: [{ d: col(D.gov.auto, 3) }, { d: col(D.gov.man, 3), dash: "9 5" }], N: [[14, 6.91, "制御棒 自動"], [14, 7.215, "制御棒 手動"]] }] });
const xe = () => panels({ w: 900, h: 230, x0: 0, x1: 48, xt: [0, 6, 12, 18, 24, 30, 36, 42, 48], xl: "出力を下げてからの時間（時間）", wmm: 140, P: [
  { t: "キセノン（定格の平衡 = 1）", y0: 0, y1: 3.5, yt: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], f: 1, S: [{ d: D.xe.trip }, { d: D.xe.half, dash: "9 5" }], N: [[19.4, 2.58, "定格からトリップ"], [16, .62, "定格から 50 % へ"]] }] });
module.exports = { system, gov, xe };
