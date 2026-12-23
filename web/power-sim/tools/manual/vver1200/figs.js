/* 6号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/vver1200/figdata.js) */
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
  // 格納容器
  o.push(`<path d="M40 620V170A260 110 0 0 1 560 170V620Z" stroke-width="3.2"/>`, T(500, 604, "格納容器"));
  // 主蒸気(SG の上から)
  pipe([[470, 300], [470, 120], [850, 120], [850, 158]], S);
  // 1 次系: 高温側 → SG → ГЦН → 低温側
  pipe([[174, 330], [345, 330], [345, 380], [395, 380], [395, 356]], S); arrow(395, 358, "u");
  pipe([[515, 356], [515, 500], [180, 500]], S); 
  o.push(`<path d="M85 320A45 35 0 0 1 175 320V500A45 35 0 0 1 85 500Z" fill="#fff" stroke-width="2.4"/><rect x="103" y="385" width="54" height="80"/>`, T(130, 432, "炉心"));
  pipe([[180, 500], [175, 500]], S); arrow(176, 500, "l"); pump(400, 500, "l"); o.push(T(400, 538, "ГЦН"));
  o.push(`<rect x="365" y="300" width="175" height="56" rx="28" fill="#fff" stroke-width="2.4"/>`, T(452, 334, "SG（横置き）"));
  [112, 130, 148].forEach(x => pipe([[x, 235], [x, 385]], 1.4)); o.push(T(130, 226, "制御棒", { s: 15 }));
  // 加圧器
  pipe([[275, 270], [275, 330]]); dot(275, 330); pipe([[235, 500], [235, 142], [275, 142], [275, 165]]); dot(235, 500); valve(235, 420, 1); o.push(T(250, 425, "スプレイ弁", { a: "start", s: 15 }));
  o.push(`<rect x="250" y="165" width="50" height="105" rx="22" fill="#fff" stroke-width="2.2"/><path d="M251 222H299" stroke-dasharray="5 4"/>`, T(308, 226, "加圧器", { a: "start" }));
  // ГЕ・高圧注入・補給・余熱除去
  pipe([[62, 290], [62, 345], [86, 345]]); box(45, 250, 34, 40, "ГЕ"); arrow(87, 345, "r");
  pipe([[-30, 395], [86, 395]]); box(-110, 375, 80, 40, "高圧注入"); pump(8, 395, "r"); arrow(87, 395, "r");
  pipe([[-30, 470], [86, 470]]); box(-110, 450, 80, 40, "補給 ТК"); valve(8, 470); arrow(87, 470, "r");
  pipe([[200, 500], [200, 566], [335, 566], [335, 500]]); dot(200, 500); dot(335, 500); pump(236, 566, "r"); box(262, 548, 60, 36, "冷却器"); o.push(T(344, 572, "余熱除去", { a: "start", s: 15 }));
  // СПОТ
  pipe([[430, 300], [430, 36], [610, 36]]); valve(520, 36); box(610, 16, 90, 40, "СПОТ"); pipe([[655, 56], [655, 78], [500, 78], [500, 300]], 1.2); arrow(500, 298, "d"); arrow(608, 36, "r");
  // БРУ-А・安全弁・БЗОК・БРУ-К
  pipe([[590, 120], [590, 180]]); dot(590, 120); valve(590, 152, 1); arrow(590, 184, "d"); o.push(T(568, 204, "БРУ-А・安全弁", { a: "start", s: 15 }));
  valve(640, 120); o.push(T(640, 104, "БЗОК")); pipe([[720, 120], [720, 300], [930, 300]]); dot(720, 120); valve(720, 220, 1); o.push(T(736, 226, "БРУ-К", { a: "start" })); arrow(930, 300, "r"); valve(790, 120); o.push(T(790, 104, "調速弁"));
  arrow(850, 160, "d");
  o.push(`<path d="M810 190H1130" stroke-width="2.4"/><path d="M825 168L885 150V230L825 212Z" fill="#fff" stroke-width="2.2"/><path d="M910 150L955 168L1000 150V230L955 212L910 230Z" fill="#fff" stroke-width="2.2"/><circle cx="1070" cy="190" r="34" fill="#fff" stroke-width="2.2"/>`, T(857, 196, "高圧"), T(955, 196, "低圧"), T(1070, 196, "発電機", { s: 16 }));
  pipe([[885, 158], [910, 158]]);
  o.push(L([[918, 230], [918, 270]]), L([[992, 230], [992, 270]])); box(930, 270, 96, 60, "復水器"); o.push(L([[918, 270], [930, 270]]), L([[992, 270], [992, 270]]));
  pipe([[1096, 288], [1026, 288]]); arrow(1026, 288, "l"); pipe([[1026, 314], [1096, 314]]); arrow(1098, 314, "r"); o.push(T(1102, 307, "循環水", { a: "start" }));
  // 復水・給水
  pipe([[978, 330], [978, 440], [590, 440], [590, 332], [540, 332]], S); arrow(540, 332, "l");
  pump(978, 385, "d"); o.push(T(1002, 391, "CP", { a: "start" })); box(890, 420, 66, 40, "脱塩器"); box(790, 414, 80, 52, "脱気器"); pump(740, 440, "l"); o.push(T(740, 478, "給水ポンプ")); valve(655, 440); o.push(T(655, 470, "給水弁"));
  pipe([[620, 500], [620, 440]]); dot(620, 440); arrow(620, 444, "u"); box(580, 500, 90, 38, "補助給水");
  return svg(1290, 640, -115, 0, o.join(""), 165);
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
const col = (a, i, k = 60) => a.map(r => [r[0] / k, r[i]]);
// 冷態停止からの昇温(OP-VVER1200-02)
const heat = () => panels({ w: 900, h: 130, x0: 0, x1: 18, xt: [0, 3, 6, 9, 12, 15, 18], xl: "ГЦН-1 を起動してからの時間（時間）", wmm: 140, P: [
  { t: "冷却材 平均（℃）", y0: 0, y1: 300, yt: [0, 100, 200, 300], S: [{ d: col(D.heat, 1, 3600) }] },
  { t: "1 次圧（MPa）", y0: 0, y1: 18, yt: [0, 6, 12, 18], S: [{ d: col(D.heat, 2, 3600) }] },
  { t: "主蒸気圧（MPa）", y0: 0, y1: 8, yt: [0, 2, 4, 6, 8], S: [{ d: col(D.heat, 3, 3600) }] }] });
// 負荷を下げた時
const load = () => panels({ w: 900, h: 118, x0: 0, x1: 30, xt: [0, 5, 10, 15, 20, 25, 30], xl: "時間（分）", wmm: 150, P: [
  { t: "電気出力（MWe）", y0: 800, y1: 1200, yt: [800, 900, 1000, 1100, 1200], S: [{ d: col(D.load, 1) }] },
  { t: "第 10 群（引抜 %）", y0: 0, y1: 100, yt: [0, 25, 50, 75, 100], S: [{ d: col(D.load, 2) }] },
  { t: "主蒸気圧（MPa）", y0: 6.6, y1: 7.4, yt: [6.6, 6.8, 7.0, 7.2, 7.4], f: 1, S: [{ d: col(D.load, 3) }] }] });
const xe = () => panels({ w: 900, h: 230, x0: 0, x1: 48, xt: [0, 6, 12, 18, 24, 30, 36, 42, 48], xl: "出力を下げてからの時間（時間）", wmm: 140, P: [
  { t: "キセノン（定格の平衡 = 1）", y0: 0, y1: 2.5, yt: [0, .5, 1, 1.5, 2, 2.5], f: 1, S: [{ d: D.xe.trip }, { d: D.xe.half, dash: "9 5" }], N: D.xe.N }] });
module.exports = { system, heat, load, xe };
