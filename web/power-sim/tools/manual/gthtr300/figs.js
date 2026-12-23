/* 7号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/gthtr300/figdata.js) */
"use strict";
const fs = require("fs"), path = require("path");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "figdata.json"), "utf8"));
const svg = (w, h, x0, y0, body, wmm) => `<svg viewBox="${x0} ${y0} ${w} ${h}" style="width:${wmm}mm;height:${(wmm * h / w).toFixed(1)}mm" fill="none" stroke="#000" stroke-width="1.5" stroke-linejoin="round">${body}</svg>`;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.s || 17}" text-anchor="${o.a || "middle"}" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke">${s}</text>`;
const L = (pts, w, dash) => `<path d="M${pts.map(p => p.join(" ")).join("L")}"${w ? ` stroke-width="${w}"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

function system() {
  const o = [], S = 2.6, W = 1.6;
  const pipe = (p, w = S) => o.push(L(p, w));
  const arrow = (x, y, d) => o.push(`<path d="M0 0L-12 -5.5L-12 5.5Z" fill="#000" stroke="none" transform="translate(${x} ${y})rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]})"/>`);
  const valve = (x, y, v) => o.push(`<path d="M-12 -8L12 8L12 -8L-12 8Z" fill="#fff" transform="translate(${x} ${y})${v ? "rotate(90)" : ""}"/>`);
  const dot = (x, y) => o.push(`<circle cx="${x}" cy="${y}" r="3.2" fill="#000" stroke="none"/>`);
  const box = (x, y, w, h, ...t) => { o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke-width="2.2"/>`); t.forEach((s, i) => o.push(T(x + w / 2, y + h / 2 + 6 + (i - (t.length - 1) / 2) * 20, s, { s: i ? 15 : 17 }))); };
  // 炉容器冷却系と原子炉
  o.push(`<rect x="36" y="126" width="188" height="280" stroke-dasharray="7 5"/>`, T(130, 116, "炉容器冷却系 VCS（受動）", { s: 15 }));
  o.push(`<rect x="66" y="156" width="128" height="220" fill="#fff" stroke-width="2.6"/><rect x="92" y="206" width="76" height="116"/>`, T(130, 258, "炉心"), T(130, 280, "600 MW", { s: 15 }));
  [104, 130, 156].forEach(x => o.push(L([[x, 188], [x, 236]], 2.2))); o.push(T(130, 178, "制御棒 30 対", { s: 14 }), T(130, 346, "原子炉", { s: 16 }));
  // 炉出口 → タービン
  pipe([[194, 346], [286, 346], [286, 120], [420, 120]]); arrow(420, 120, "r"); o.push(T(300, 108, "炉出口 850 ℃", { a: "start", s: 15 }));
  // 軸
  o.push(L([[400, 160], [980, 160]], 3), `<path d="M422 142L520 104V216L422 178Z" fill="#fff" stroke-width="2.2"/>`, T(474, 166, "タービン"), `<path d="M610 104L708 142V178L610 216Z" fill="#fff" stroke-width="2.2"/>`, T(657, 166, "圧縮機"), `<circle cx="860" cy="160" r="42" fill="#fff" stroke-width="2.2"/>`, T(860, 166, "発電機"));
  o.push(T(560, 92, "1 本の軸、3,600 rpm", { s: 15 }), T(860, 104, "275 MW。起動の時は SFC で回す", { s: 15 }));
  // タービン出口 → 再生器 高温側 → 前置冷却器 → 圧縮機
  pipe([[506, 212], [506, 300]]); arrow(506, 300, "d"); o.push(T(498, 262, "614 ℃", { a: "end", s: 15 }));
  box(400, 300, 190, 86, "再生器", "温度効率 95 %");
  pipe([[506, 386], [506, 470], [690, 470]]); arrow(690, 470, "r"); o.push(T(498, 430, "150 ℃", { a: "end", s: 15 }));
  box(690, 430, 170, 80, "前置冷却器", "送風機 4 台（空冷）");
  pipe([[860, 470], [930, 470], [930, 250], [624, 250], [624, 210]]); arrow(624, 211, "u"); o.push(T(938, 372, "28 ℃", { a: "start", s: 15 }));
  // 圧縮機出口 → 再生器 低温側 → 原子炉
  pipe([[694, 184], [694, 330], [590, 330]]); arrow(590, 330, "l"); o.push(T(702, 286, "125 ℃", { a: "start", s: 15 }));
  pipe([[400, 330], [330, 330], [330, 396], [250, 396], [250, 180], [194, 180]]); o.pop(); pipe([[400, 360], [344, 360], [344, 440], [130, 440], [130, 376]]); arrow(130, 377, "u"); o.push(T(240, 432, "炉入口 590 ℃", { s: 15 }));
  // バイパス
  dot(694, 300); pipe([[694, 300], [775, 300], [775, 430]], W); valve(775, 360, 1); arrow(775, 429, "d"); o.push(T(792, 366, "バイパス弁", { a: "start", s: 15 }));
  // 貯蔵タンク
  box(980, 292, 112, 66, "He 貯蔵", "タンク"); dot(930, 325); pipe([[930, 325], [980, 325]], W); valve(955, 325);
  o.push(T(1036, 380, "インベントリ", { s: 15 }));
  // 停止時冷却系
  dot(240, 346); pipe([[240, 346], [240, 540], [276, 540]], W); box(276, 512, 150, 56, "停止時冷却系", "SCS（15 kg/s）"); dot(400, 440); o.pop(); pipe([[426, 540], [470, 540], [470, 480], [160, 480], [160, 440]], W); dot(160, 440); arrow(160, 441, "u");
  return svg(1080, 506, 24, 72, o.join(""), 160);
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
const col = (a, i) => a.map(r => [r[0], r[i]]), two = i => [{ d: col(D.load, i) }, { d: col(D.fast, i), dash: "9 5" }];
const load = () => panels({ w: 900, h: 104, x0: 0, x1: 60, xt: [0, 10, 20, 30, 40, 50, 60], xl: "時間（分）", wmm: 146, P: [
  { t: "電気出力（MW）", y0: 140, y1: 280, yt: [150, 200, 250], S: two(1), N: [[17, 236, "10 MW ずつ"], [4, 172, "一度に下げる"]] },
  { t: "在庫量（%）", y0: 50, y1: 100, yt: [50, 60, 70, 80, 90, 100], S: two(2) },
  { t: "バイパス弁（%）", y0: 0, y1: 50, yt: [0, 10, 20, 30, 40, 50], S: two(3) },
  { t: "炉出口 温度（℃）", y0: 840, y1: 880, yt: [840, 850, 860, 870, 880], S: two(4), N: [[30, 872, "870 ℃ … 警報・引抜阻止"]] }] });
const cool = () => panels({ w: 900, h: 300, x0: 0, x1: 72, xt: [0, 12, 24, 36, 48, 60, 72], xl: "スクラムからの時間（時間）", wmm: 146, P: [
  { t: "燃料 温度（℃）", y0: 0, y1: 1600, yt: [0, 200, 400, 600, 800, 1000, 1200, 1400, 1600], S: [{ d: D.cool.gt }, { d: D.cool.scs, dash: "14 5" }, { d: D.cool.vcs, dash: "6 5" }, { d: D.cool.loca, dash: "2 4" }],
    N: [[30, 1455, "1 次系の破断、操作なし"], [42, 1190, "VCS だけ"], [44, 740, "SCS、バイパス弁 全閉"], [30, 250, "ガスタービンの回転（黒鉛 60〜200 ℃ で繰り返す）"]] }] });
const xe = () => panels({ w: 900, h: 200, x0: 0, x1: 48, xt: [0, 6, 12, 18, 24, 30, 36, 42, 48], xl: "出力を下げてからの時間（時間）", wmm: 140, P: [
  { t: "キセノン（定格の平衡 = 1）", y0: 0, y1: 1.4, yt: [0, .2, .4, .6, .8, 1, 1.2, 1.4], f: 1, S: [{ d: D.xe.trip }, { d: D.xe.half, dash: "9 5" }], N: [[25, .64, "定格からスクラム"], [30, .93, "定格から 137 MW へ"]] }] });
module.exports = { system, load, cool, xe };
