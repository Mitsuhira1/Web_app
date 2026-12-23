/* 5号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/candu6/figdata.js) */
"use strict";
const fs = require("fs"), path = require("path");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "figdata.json"), "utf8"));
const svg = (w, h, x0, y0, body, wmm) => `<svg viewBox="${x0} ${y0} ${w} ${h}" style="width:${wmm}mm;height:${(wmm * h / w).toFixed(1)}mm" fill="none" stroke="#000" stroke-width="1.5" stroke-linejoin="round">${body}</svg>`;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.s || 17}" text-anchor="${o.a || "middle"}" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke">${s}</text>`;
const L = (pts, w, dash) => `<path d="M${pts.map(p => p.join(" ")).join("L")}"${w ? ` stroke-width="${w}"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

function system() {
  const o = [], S = 2.6, W = 1.6;
  const pipe = (p, w = W, d) => o.push(L(p, w, d));
  const arrow = (x, y, d) => o.push(`<path d="M0 0L-11 -5L-11 5Z" fill="#000" stroke="none" transform="translate(${x} ${y})rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]})"/>`);
  const valve = (x, y, v) => o.push(`<path d="M-11 -8L11 8L11 -8L-11 8Z" fill="#fff" transform="translate(${x} ${y})${v ? "rotate(90)" : ""}"/>`);
  const pump = (x, y, d) => o.push(`<g transform="translate(${x} ${y})rotate(${{ r: 0, l: 180, u: 270, d: 90 }[d]})"><circle r="16" fill="#fff"/><path d="M16 0L-8 -13.8L-8 13.8Z"/></g>`);
  const box = (x, y, w, h, t, t2) => { o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>`); const c = x + w / 2, m = y + h / 2; if (t2) o.push(T(c, m - 3, t), T(c, m + 16, t2)); else o.push(T(c, m + 6, t)); };
  const dot = (x, y) => o.push(`<circle cx="${x}" cy="${y}" r="3.2" fill="#000" stroke="none"/>`);
  // カランドリア(横置き)と燃料チャネル
  o.push(`<rect x="110" y="330" width="230" height="150" fill="#fff" stroke-width="2.6"/>`);
  for (let i = 0; i < 5; i++) o.push(`<path d="M92 ${352 + i * 26}H358" stroke-width="2.2"/>`);
  o.push(T(225, 474, "カランドリア（減速材 重水）", { s: 14 }), T(225, 397, "燃料チャネル 380 本", { s: 15 }));
  pipe([[92, 352], [92, 456]], S); pipe([[358, 352], [358, 456]], S);
  // 反応度装置・停止系
  [140, 160, 180].forEach(x => o.push(`<path d="M${x} 296V346" stroke-width="3.4"/>`)); o.push(T(160, 286, "SDS1 停止棒", { s: 15 }));
  [250, 270, 290, 310].forEach((x, i) => o.push(`<path d="M${x} 296V${i < 2 ? 356 : 346}" stroke-width="${i < 2 ? 5 : 2}"/>`)); o.push(T(282, 286, "LZC・調整棒・MCA", { s: 15 }));
  box(2, 500, 48, 44, "SDS2", "毒物"); pipe([[26, 500], [26, 440], [52, 440]]); pipe([[68, 440], [110, 440]]); o.push(`<path d="M52 440A8 8 0 0 1 68 440"/>`); valve(26, 470, 1); arrow(110, 440, "r");
  // 減速材
  pipe([[160, 480], [160, 556], [205, 556]]); pump(180, 556, "r"); box(205, 534, 74, 44, "熱交換器"); pipe([[279, 556], [310, 556], [310, 480]]); arrow(310, 482, "u"); o.push(T(180, 594, "減速材系", { s: 15 }));
  // 1次系
  pipe([[358, 404], [400, 404], [400, 100], [424, 100]], S); arrow(424, 100, "r"); o.push(T(392, 224, "出口", { a: "end", s: 15 }), T(392, 242, "ヘッダ", { a: "end", s: 15 }));
  o.push(`<path d="M424 70Q424 44 452 44Q480 44 480 70V196Q480 206 470 206H434Q424 206 424 196Z" fill="#fff" stroke-width="2.2"/><path d="M430 96H474" stroke-dasharray="6 4"/>`, T(452, 136, "SG"), T(452, 154, "1〜4", { s: 15 }));
  pipe([[452, 206], [452, 610], [60, 610], [60, 404], [92, 404]], S); pump(452, 240, "d"); arrow(92, 404, "r"); o.push(T(476, 238, "HTP-1〜4", { a: "start" }), T(476, 255, "2 ループ × 2 台", { a: "start", s: 14 }), T(56, 396, "", { a: "end" }), T(250, 630, "入口ヘッダへ", { s: 15 }));
  // 加圧器
  o.push(`<rect x="318" y="60" width="44" height="104" rx="20" fill="#fff" stroke-width="2.2"/><path d="M323 112H357" stroke-dasharray="6 4"/>`, T(340, 50, "加圧器")); pipe([[340, 164], [340, 190], [400, 190]]); dot(400, 190);
  // 停止時冷却
  pipe([[400, 270], [530, 270]]); pipe([[530, 270], [530, 450], [452, 450]]); dot(400, 270); dot(452, 450); arrow(454, 450, "l"); pump(530, 300, "d"); box(498, 368, 64, 44, "熱", "交換器"); o.push(T(526, 470, "停止時冷却 SDC", { s: 14 })); o.push(`<rect x="446" y="262" width="12" height="16" fill="#fff" stroke="none"/><path d="M452 260V280" stroke-width="${S}"/><path d="M444 270A8 8 0 0 1 460 270"/>`);
  // 主蒸気・タービン
  pipe([[452, 44], [452, 14], [700, 14], [700, 82]], S); arrow(700, 86, "d"); valve(650, 14); o.push(T(650, 42, "ガバナ弁", { s: 15 }));
  pipe([[520, 14], [520, -20]]); dot(520, 14); valve(520, -4, 1); arrow(520, -24, "u"); o.push(T(536, -8, "ASDV・安全弁", { a: "start", s: 15 }));
  pipe([[580, 14], [580, 208], [760, 208]]); dot(580, 14); valve(660, 208); arrow(760, 208, "r"); o.push(T(660, 236, "CSDV"));
  pipe([[728, 78], [728, 34], [815, 34], [815, 82]], S); arrow(815, 91, "d");
  o.push(`<path d="M630 115H990" stroke-width="2.4"/><path d="M670 92L736 74V156L670 138Z" fill="#fff" stroke-width="2.2"/><path d="M770 74L815 92L860 74V156L815 138L770 156Z" fill="#fff" stroke-width="2.2"/><circle cx="930" cy="115" r="34" fill="#fff" stroke-width="2.2"/>`, T(703, 121, "高圧"), T(815, 121, "低圧"), T(930, 121, "発電機", { s: 16 }));
  // 復水・給水
  o.push(L([[778, 156], [778, 184]]), L([[852, 156], [852, 184]])); box(760, 184, 110, 58, "復水器");
  pipe([[960, 200], [870, 200]]); arrow(870, 200, "l"); pipe([[870, 226], [960, 226]]); arrow(962, 226, "r"); o.push(T(966, 219, "循環水", { a: "start" }));
  pipe([[815, 242], [815, 330], [690, 330]]); pump(775, 330, "l"); o.push(T(788, 366, "CP-1〜3")); arrow(752, 330, "l"); box(690, 306, 62, 48, "復水", "脱塩器"); pipe([[690, 330], [662, 330], [662, 400], [752, 400]]); arrow(752, 400, "r"); box(752, 380, 70, 40, "脱気器");
  pipe([[787, 420], [787, 480], [590, 480], [590, 180], [480, 180]]); pump(730, 480, "l"); o.push(T(730, 516, "給水ポンプ 3 台")); valve(660, 480); o.push(T(650, 462, "給水調節弁", { s: 15 })); arrow(482, 180, "l");
  o.push(`<path d="M582 208H598" stroke="#fff" stroke-width="6"/><path d="M590 200V216" stroke-width="1.6"/><path d="M580 208A10 10 0 0 1 600 208" fill="#fff"/>`);
  box(880, 380, 100, 44, "復水貯蔵", "CST"); pipe([[930, 380], [930, 290], [850, 290], [850, 242]]); arrow(850, 244, "u"); o.push(T(938, 320, "補給", { a: "start", s: 15 }));
  return svg(1050, 680, 0, -36, o.join(""), 150);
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
const col = k => D.htp.map(a => [a[0], a[k]]);
const htp = () => panels({ w: 900, h: 130, x0: 0, x1: 300, xt: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300], xl: "HTP-3 が止まってからの時間（秒）", wmm: 140, P: [
  { t: "中性子出力（%）", y0: 0, y1: 100, yt: [0, 20, 40, 60, 80, 100], S: [{ d: col(1) }] },
  { t: "1次流量（%）", y0: 60, y1: 100, yt: [60, 70, 80, 90, 100], S: [{ d: col(2) }], N: [[8, 71.5, "70 % で SDS1"]] },
  { t: "MCA 挿入（%）", y0: 0, y1: 60, yt: [0, 20, 40, 60], S: [{ d: col(3) }] }] });
const xe = () => panels({ w: 900, h: 150, x0: 0, x1: 48, xt: [0, 6, 12, 18, 24, 30, 36, 42, 48], xl: "出力を下げてからの時間（時間）", wmm: 140, P: [
  { t: "Xe 相対（定格の平衡 = 1）", y0: 0, y1: 1.8, yt: [0, .3, .6, .9, 1.2, 1.5, 1.8], f: 1, S: [{ d: D.xe.trip }, { d: D.xe.p60, dash: "9 5" }, { d: D.xe.p30, dash: "3 4" }], N: [[14.5, 1.6, "停止"], [36, .95, "60 % へ"], [36, .62, "30 % へ"]] }] });
module.exports = { system, htp, xe };
