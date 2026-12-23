/* 3号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/bwr/figdata.js) */
"use strict";
const fs = require("fs"), path = require("path"), D = JSON.parse(fs.readFileSync(path.join(__dirname, "figdata.json"), "utf8"));
const { svg, T, L, kit, panels, col } = require("../figlib.js");

function system() {
  const o = [], S = 2.6, { pipe, over, arrow, valve, pump, box, dot } = kit(o);
  // 格納容器・サプレッションプール
  o.push(`<rect x="15" y="95" width="385" height="520" stroke-width="3.2"/>`, T(28, 119, "格納容器", { a: "start" }));
  o.push(`<path d="M15 520H400" stroke-width="2.2"/><path d="M15 546H400" stroke-dasharray="6 4"/>`, T(110, 590, "サプレッションプール"));
  // 原子炉圧力容器
  o.push(`<path d="M130 200A50 44 0 0 1 230 200V420A50 36 0 0 1 130 420Z" fill="#fff" stroke-width="2.4"/><rect x="152" y="318" width="56" height="84"/><path d="M130 262H230" stroke-dasharray="6 4"/>`, T(180, 366, "炉心", { s: 15 }), T(180, 222, "原子炉", { s: 15 }), T(180, 242, "圧力容器", { s: 15 }));
  // 再循環
  pipe([[130, 410], [70, 410], [70, 300], [130, 300]], S); pump(70, 360, "u"); arrow(130, 300, "r"); o.push(T(70, 440, "RCP-A・B"));
  // 主蒸気・SRV
  pipe([[180, 156], [180, 60], [665, 60], [665, 122]], S); pipe([[300, 60], [300, 568]]); dot(300, 60); valve(300, 150, 1); arrow(300, 572, "d"); o.push(T(314, 156, "SRV", { a: "start" }));
  valve(355, 60); valve(445, 60); o.push(T(400, 40, "MSIV（内側・外側）")); valve(610, 60); o.push(T(610, 90, "加減弁")); arrow(665, 125, "d");
  pipe([[545, 60], [545, 245], [760, 245]]); dot(545, 60); valve(640, 245); arrow(760, 245, "r"); o.push(T(640, 274, "バイパス弁"));
  pipe([[694, 118], [694, 70], [712, 70]], S); pipe([[772, 70], [815, 70], [815, 122]], S); box(712, 52, 60, 36, "MSR"); arrow(815, 131, "d");
  o.push(`<path d="M600 155H990" stroke-width="2.4"/><path d="M640 132L706 114V196L640 178Z" fill="#fff" stroke-width="2.2"/><path d="M770 114L815 132L860 114V196L815 178L770 196Z" fill="#fff" stroke-width="2.2"/><circle cx="930" cy="155" r="34" fill="#fff" stroke-width="2.2"/>`, T(674, 161, "高圧"), T(815, 161, "低圧"), T(930, 161, "発電機", { s: 16 }));
  // 復水・給水
  o.push(L([[778, 196], [778, 222]]), L([[852, 196], [852, 222]])); box(760, 222, 110, 58, "復水器");
  pipe([[960, 238], [870, 238]]); arrow(870, 238, "l"); pipe([[870, 264], [960, 264]]); arrow(962, 264, "r"); o.push(T(966, 257, "海水", { a: "start" }));
  pipe([[870, 230], [905, 230], [905, 205], [960, 205]]); arrow(962, 205, "r"); o.push(T(966, 211, "空気抽出器", { a: "start" }));
  pipe([[815, 280], [815, 350], [430, 350]]); pipe([[430, 350], [430, 285], [230, 285]]); over([[310, 285], [290, 285]]); pump(772, 350, "l"); o.push(T(772, 386, "CP")); box(676, 330, 64, 40, "脱塩器"); box(586, 326, 66, 48, "低圧", "加熱器"); pump(545, 350, "l"); o.push(T(545, 386, "FWP")); box(446, 326, 66, 48, "高圧", "加熱器");
  valve(415, 285); o.push(T(424, 270, "給水調節弁", { a: "start" })); arrow(230, 285, "l");
  // RCIC(CST から給水管へ)
  pipe([[680, 425], [430, 425], [430, 350]]); dot(430, 350); pump(560, 425, "l"); o.push(T(560, 460, "RCIC")); box(680, 404, 64, 42, "CST");
  // 非常用炉心冷却(S/P から)
  pipe([[400, 562], [560, 562], [560, 490], [345, 490], [345, 325], [230, 325]]); over([[310, 325], [290, 325]]); pump(470, 562, "r"); o.push(T(470, 542, "HPCS・LPCS")); arrow(230, 325, "l");
  pipe([[400, 600], [600, 600]]); pump(470, 600, "r"); o.push(T(470, 634, "RHR-A・B")); box(600, 576, 84, 48, "RHR", "熱交換器"); pipe([[684, 600], [740, 600]]); arrow(742, 600, "r"); o.push(T(748, 606, "原子炉・プール・スプレイ", { a: "start" }));
  // SLC・制御棒
  pipe([[-44, 490], [150, 490], [150, 447]]); arrow(150, 447, "u"); pump(-14, 490, "r"); o.push(T(-14, 526, "SLC")); box(-128, 469, 84, 42, "ほう酸水");
  [172, 188, 204].forEach(x => o.push(L([[x, 330], [x, 480]], 2))); o.push(T(214, 482, "制御棒", { a: "start", s: 15 }));
  return svg(1200, 654, -134, -4, o.join(""), 170);
}

// 出力・流量の運転マップ
function map() {
  const W = 900, H = 520, x = v => 70 + v / 115 * 800, y = v => 470 - v / 125 * 440, o = [], P = a => a.map(p => [x(p[0]).toFixed(1), y(p[1]).toFixed(1)]);
  for (let v = 0; v <= 120; v += 20) o.push(L([[x(0), y(v)], [x(115), y(v)]], .4), T(x(0) - 9, y(v) + 5.5, v, { a: "end", s: 15 }));
  for (let v = 0; v <= 100; v += 20) o.push(L([[x(v), y(0)], [x(v), y(0) + 6]], 1), T(x(v), y(0) + 24, v, { s: 15 }));
  const line = (a, b, w0, w1) => P([[w0, a * w0 + b], [w1, a * w1 + b]]);
  o.push(L(P([[0, 54], [(118 - 54) / .66, 118], [115, 118]]), 2.2), L(P([[0, 42], [(108 - 42) / .66, 108], [115, 108]]), 1.6, "9 5"));
  o.push(L(line(.68, 32, 28, 100), 2.2)); [.8, .6, .4].forEach(k => o.push(L(line(.68 * k, 32 * k, 28, 100), .9, "3 4")));
  const z = P([[24, 45], [42, 45], [42, .66 * 42 + 54], [24, .66 * 24 + 54]]); o.push(`<path d="M${z.map(p => p.join(" ")).join("L")}Z" fill="url(#hz)" stroke-width="1.6"/>`);
  o.push(`<circle cx="${x(100)}" cy="${y(100)}" r="5" fill="#000" stroke="none"/>`, T(x(100) - 8, y(100) + 22, "定格", { a: "end", s: 15 }));
  o.push(T(x(33), y(63), "振動域", { s: 16 }), T(x(48), y(92.5), "スクラム", { a: "end", s: 15 }), T(x(88), y(94) - 14, "", {}), T(x(76), y(.66 * 76 + 42) - 9, "引抜阻止", { a: "end", s: 15 }), T(x(70), y(69.5), "ロードライン 100 %", { s: 15 }), T(x(86), y((.68 * 86 + 32) * .8) + 22, "80 %", { s: 15 }), T(x(86), y((.68 * 86 + 32) * .6) + 22, "60 %", { s: 15 }), T(x(86), y((.68 * 86 + 32) * .4) + 22, "40 %", { s: 15 }));
  o.push(`<rect x="${x(0)}" y="${y(125)}" width="${x(115) - x(0)}" height="${y(0) - y(125)}" stroke-width="1"/>`, T(x(0), y(125) - 8, "熱出力（%）", { a: "start", s: 15 }), T(x(57.5), y(0) + 46, "炉心流量（%）", { s: 15 }));
  return svg(W, H, 0, 0, `<defs><pattern id="hz" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke-width="1"/></pattern></defs>` + o.join(""), 135);
}

const flow = () => panels({ w: 900, h: 150, x0: 0, x1: 10, xt: [0, 2, 4, 6, 8, 10], xl: "時間（分）", wmm: 145, P: [
  { t: "炉心流量（%）", y0: 60, y1: 105, yt: [60, 80, 100], S: [{ d: col(D.flow, 2) }] },
  { t: "熱出力（%）", y0: 70, y1: 105, yt: [70, 80, 90, 100], S: [{ d: col(D.flow, 1) }] }] });
const xe = () => panels({ w: 900, h: 230, x0: 0, x1: 48, xt: [0, 6, 12, 18, 24, 30, 36, 42, 48], xl: "出力を下げてからの時間（時間）", wmm: 140, P: [
  { t: "キセノン（定格の平衡 = 1）", y0: 0, y1: 2, yt: [0, .5, 1, 1.5, 2], f: 1, S: [{ d: D.xe.trip }, { d: D.xe.half, dash: "9 5" }], N: [[19, 1.62, "定格からスクラム"], [37, .98, "定格から 50 % へ"]] }] });
module.exports = { system, map, flow, xe };
