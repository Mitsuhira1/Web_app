/* 3号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/bwr/figdata.js) */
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
  // 格納容器(ドライウェルとサプレッションプール)
  o.push(`<rect x="15" y="105" width="400" height="505" stroke-width="3.2"/><path d="M15 505H415" stroke-width="2.4"/><path d="M17 545H413" stroke-dasharray="8 5"/>`, T(28, 130, "ドライウェル", { a: "start" }), T(28, 532, "サプレッションプール", { a: "start" }));
  // 原子炉圧力容器
  pipe([[240, 190], [240, 60], [665, 60], [665, 122]], S);
  o.push(`<path d="M155 215A65 45 0 0 1 285 215V430A65 45 0 0 1 155 430Z" fill="#fff" stroke-width="2.4"/><rect x="185" y="300" width="70" height="105"/><path d="M157 250H283" stroke-dasharray="6 4"/>`, T(220, 358, "炉心"), T(220, 240, "水面", { s: 15 }));
  // 制御棒(下から)
  [200, 220, 240].forEach(x => pipe([[x, 405], [x, 497]], 1.4)); o.push(T(262, 494, "制御棒", { a: "start", s: 15 }));
  // 再循環(左)
  pipe([[155, 410], [95, 410], [95, 285], [155, 285]], S); pump(95, 345, "u"); arrow(155, 285, "r"); o.push(T(74, 351, "RCP", { a: "end" }));
  // 主蒸気・SRV
  pipe([[330, 60], [330, 575]]); dot(330, 60); valve(330, 170, 1); arrow(330, 577, "d"); o.push(T(346, 176, "SRV", { a: "start" }));
  valve(385, 60); valve(455, 60); o.push(T(420, 42, "MSIV（内側・外側）")); valve(620, 60); o.push(T(612, 90, "加減弁")); arrow(665, 125, "d");
  pipe([[545, 60], [545, 245], [760, 245]]); dot(545, 60); valve(640, 245); arrow(760, 245, "r"); o.push(T(640, 274, "BPV"));
  pipe([[694, 118], [694, 70], [712, 70]], S); pipe([[772, 70], [815, 70], [815, 122]], S); box(712, 52, 60, 36, "MSR"); arrow(815, 131, "d");
  o.push(`<path d="M600 155H990" stroke-width="2.4"/><path d="M640 132L706 114V196L640 178Z" fill="#fff" stroke-width="2.2"/><path d="M770 114L815 132L860 114V196L815 178L770 196Z" fill="#fff" stroke-width="2.2"/><circle cx="930" cy="155" r="34" fill="#fff" stroke-width="2.2"/>`, T(674, 161, "高圧"), T(815, 161, "低圧"), T(930, 161, "発電機", { s: 16 }));
  // 復水・給水
  o.push(L([[778, 196], [778, 222]]), L([[852, 196], [852, 222]])); box(760, 222, 110, 58, "復水器");
  pipe([[960, 238], [870, 238]]); arrow(870, 238, "l"); pipe([[870, 264], [960, 264]]); arrow(962, 264, "r"); o.push(T(966, 257, "海水", { a: "start" }));
  pipe([[848, 280], [848, 312], [902, 312]]); arrow(902, 312, "r"); box(902, 294, 72, 36, "SJAE"); pipe([[974, 312], [990, 312]]); arrow(990, 312, "r"); o.push(T(994, 308, "オフ", { a: "start", s: 15 }), T(994, 326, "ガス", { a: "start", s: 15 }));
  pipe([[815, 280], [815, 380], [470, 380], [470, 270], [285, 270]], S); pump(772, 380, "l"); o.push(T(772, 416, "CP")); box(670, 358, 70, 44, "脱塩器"); box(590, 356, 66, 48, "低圧", "加熱器"); pump(560, 380, "l"); o.push(T(560, 416, "FWP"));
  box(436, 296, 68, 48, "高圧", "加熱器"); valve(436, 270); o.push(T(478, 256, "FCV-101")); arrow(285, 270, "l");
  // RCIC・HPCS・LPCS
  pipe([[600, 470], [375, 470], [375, 290], [285, 290]]); pump(520, 470, "l"); o.push(T(520, 506, "RCIC")); box(600, 450, 64, 40, "CST"); arrow(285, 290, "l");
  pipe([[395, 575], [500, 575], [500, 545], [500, 530], [358, 530], [358, 312], [255, 312]]); pump(450, 575, "r"); arrow(257, 312, "l"); o.push(T(510, 556, "HPCS・LPCS", { a: "start" }));
  // RHR
  pipe([[395, 595], [640, 595], [640, 640], [215, 640], [215, 590]]); pump(560, 595, "r"); o.push(T(582, 587, "RHR", { a: "start" })); box(420, 622, 86, 36, "熱交換器"); arrow(215, 590, "u");
  // SLC
  pipe([[-20, 440], [170, 440]]); box(-84, 420, 64, 40, "SLC"); pump(-2, 440, "r"); arrow(172, 440, "r"); 
  return svg(1130, 668, -92, 0, o.join(""), 160);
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
const spd = () => panels({ w: 900, h: 118, x0: 0, x1: 20, xt: [0, 5, 10, 15, 20], xl: "時間（分）", wmm: 150, P: [
  { t: "炉心流量（%）", y0: 50, y1: 100, yt: [50, 60, 70, 80, 90, 100], S: [{ d: col(D.spd, 2) }] },
  { t: "熱出力（%）", y0: 70, y1: 100, yt: [70, 80, 90, 100], S: [{ d: col(D.spd, 1) }] },
  { t: "電気出力（MWe）", y0: 700, y1: 1100, yt: [700, 800, 900, 1000, 1100], S: [{ d: col(D.spd, 3) }] }] });
const xe = () => panels({ w: 900, h: 230, x0: 0, x1: 48, xt: [0, 6, 12, 18, 24, 30, 36, 42, 48], xl: "出力を下げてからの時間（時間）", wmm: 140, P: [
  { t: "キセノン（定格の平衡 = 1）", y0: 0, y1: 2, yt: [0, .5, 1, 1.5, 2], f: 1, S: [{ d: D.xe.trip }, { d: D.xe.half, dash: "9 5" }], N: [[17.5, 1.66, "定格からスクラム"], [15, .72, "定格から 50 % へ"]] }] });
// 出力流量マップ(12-12 と同じ線)
function map() {
  const o = [], w = 900, h = 560, l = 74, r = 20, t = 20, b = 60, X = v => +(l + v / 110 * (w - l - r)).toFixed(1), Y = v => +(t + (120 - v) / 120 * (h - t - b)).toFixed(1), P = a => a.map(q => [X(q[0]), Y(q[1])]);
  [20, 40, 60, 80, 100].forEach(v => o.push(L(P([[0, v], [110, v]]), .4), T(l - 9, Y(v) + 5.5, v, { a: "end", s: 15 }))); [0, 20, 40, 60, 80, 100].forEach(v => o.push(L([[X(v), h - b], [X(v), h - b + 5]], 1), T(X(v), h - b + 21, v, { s: 15 })));
  o.push(`<path d="M${P([[24, 45], [42, 45], [42, 82], [24, 70]]).map(q => q.join(" ")).join("L")}Z" stroke-width="1.6"/>`);
  for (let k = 45; k < 100; k += 5) { const a = Math.max(24, 24), seg = []; for (let x = a; x <= 42.01; x += .5) { const y = k - 6 + (x - 24) * 1.1, top = 70 + (x - 24) * 12 / 18; if (y >= 45 && y <= top) seg.push([x, y]); } if (seg.length > 1) o.push(L(P([seg[0], seg[seg.length - 1]]), .6)); }
  const rl = [], sc = []; for (let x = 28; x <= 105; x++) rl.push([x, 32 + .68 * x]); o.push(L(P(rl), 1.2, "4 4"), L(P([[0, 54], [97, 118], [110, 118]]), 1.4, "11 5"));
  o.push(L(P(D.down), 2.4)); const d = D.down, m = (i, s, dx, dy, a) => { const q = P([d[i]])[0]; o.push(`<circle cx="${q[0]}" cy="${q[1]}" r="4.5" fill="#000" stroke="none"/>`, T(q[0] + dx, q[1] + dy, s, { a: a || "start", s: 15 })); };
  const near = (W, Q) => d.reduce((k, q, i) => Math.abs(q[0] - W) + Math.abs(q[1] - Q) < Math.abs(d[k][0] - W) + Math.abs(d[k][1] - Q) ? i : k, 0);
  m(0, "定格", 10, 20); m(near(59.8, 77), "速度 75 %", 12, 18); m(near(57.3, 44.8), "制御棒 3 ノッチ挿入", 12, 6); m(near(24.7, 25.9), "速度 45 %", 12, 16); m(d.length - 1, "低速・5 %", 12, 4);
  o.push(T(X(33), Y(60) + 6, "振動除外", { s: 16 }), T(X(20), Y(75), "スクラム", { s: 15 }), T(X(82), Y(81), "ロードライン 100 %", { s: 15 }));
  o.push(`<rect x="${l}" y="${t}" width="${w - l - r}" height="${h - t - b}" stroke-width="1"/>`, T((l + w - r) / 2, h - 12, "炉心流量（%）", { s: 15 }), `<g transform="translate(18 ${(t + h - b) / 2})rotate(-90)">${T(0, 0, "熱出力（%）", { s: 15 })}</g>`);
  return svg(w, h, 0, 0, o.join(""), 140);
}
module.exports = { system, spd, xe, map };
