/* 10号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/hydro/figdata.js) */
"use strict";
const fs = require("fs"), path = require("path"), G = require("../figlib.js"), { svg, T, L, kit, panels } = G;
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "figdata.json"), "utf8")), col = (a, i) => a.map(r => [r[0], r[i]]);

function system() {
  const o = [], { pipe, arrow, valve, dot } = kit(o, 2.4), s15 = { s: 15 };
  // 上池・導水路・サージタンク
  o.push(`<path d="M20 70L50 150H190L220 70"/>`, L([[29, 94], [211, 94]], 1.2), T(120, 124, "上池"), T(120, 58, "有効 1,738 万 m³、深さ 28 m", s15));
  pipe([[190, 140], [420, 140]]); valve(240, 140); o.push(T(240, 172, "取水ゲート", s15)); o.push(`<path d="M282 122V158M290 122V158M298 122V158" stroke-width="1.4"/>`, T(300, 112, "除塵機", s15));
  o.push(`<path d="M372 40V140M428 40V140"/>`, L([[372, 82], [428, 82]], 1.2), T(400, 30, "サージタンク")); o.push(T(346, 172, "導水路", s15));
  dot(420, 140);
  // 水圧鉄管 3 本
  const Y = [150, 270, 390], X0 = 420;
  Y.forEach((y, i) => { pipe(i ? [[X0, 140], [X0, y + 0], [560, y]] : [[X0, 140], [480, 140], [480, y], [560, y]]);
    pipe([[560, y], [560, y - 26], [1010, y - 26]]); pipe([[560, y], [560, y + 26], [1010, y + 26]]); dot(560, y);
    o.push(T(500, y - 10 + (i ? 0 : 34), `水圧鉄管 ${i + 1}`, s15));
    [-26, 26].forEach((d, k) => { const n = i * 2 + k + 1, yy = y + d; valve(622, yy); o.push(`<path d="M590 ${yy}V${yy - 18}H654V${yy}" stroke-width="1.4"/>`); o.push(`<path d="M-7 -5L7 5L7 -5L-7 5Z" fill="#fff" transform="translate(622 ${yy - 18})"/>`);
      o.push(`<circle cx="760" cy="${yy}" r="19" fill="#fff" stroke-width="2.2"/>`, T(760, yy + 6, `${n}号`, s15)); valve(900, yy); }); });
  Y.forEach(y => { arrow(700, y - 26, "r"); arrow(700, y + 26, "r"); });
  o.push(T(622, 84, "入口弁・バイパス弁", s15), T(770, 84, "ポンプ水車", s15), T(900, 84, "吸出し管ゲート", s15));
  o.push(`<path d="M1010 96V440H1150V96" />`, L([[1010, 116], [1150, 116]], 1.2), T(1080, 150, "下池"), T(1080, 174, "深さ 26 m", s15));
  o.push(T(760, 468, "1〜4号は定速 303 MW、5・6号は可変速 360 MW、360 rpm", s15));
  o.push(T(20, 300, "落差（定格） 387.5 m", { a: "start", s: 15 }), T(20, 324, "流量（定格発電） 594 m³/s", { a: "start", s: 15 }), T(20, 348, "矢印は発電の向き。揚水では逆に流れる", { a: "start", s: 15 }));
  return svg(1146, 470, 14, 10, o.join(""), 160);
}
// 台数ごとに出してよい範囲(横棒)
function bands() {
  const o = [], w = 900, lx = 74, W = w - lx - 20, X = v => lx + v / 2000 * W, H = 34; let y = 30;
  const full = [340, 676, 1007, 1328, 1637, 1932];
  o.push(`<defs><pattern id="hb" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="#000" stroke-width="2.4"/></pattern></defs>`);
  for (let v = 0; v <= 2000; v += 200) o.push(L([[X(v), 18], [X(v), 18 + 6 * H]], .4), T(X(v), 18 + 6 * H + 20, v.toLocaleString("en-US"), { s: 15 }));
  for (let n = 1; n <= 6; n++) { const b = D.band.filter(r => r[1] === n), lo = Math.min(...b.map(r => r[3])), hi = Math.max(...b.map(r => r[4]));
    o.push(`<rect x="${X(0)}" y="${y - 6}" width="${X(full[n - 1]) - X(0)}" height="18" fill="#fff" stroke-width="1.4"/>`, `<rect x="${X(lo)}" y="${y - 6}" width="${X(hi) - X(lo)}" height="18" fill="url(#hb)" stroke-width="1.4"/>`, T(lx - 10, y + 9, `${n} 台`, { a: "end", s: 15 })); y += H; }
  o.push(T(lx + W / 2, y + 34, "合計出力（MW）。斜線は脈動が大きい帯、棒の右端は上池 75 % の最大出力", { s: 15 }));
  return svg(w, y + 42, 0, 0, o.join(""), 146);
}
const start = () => panels({ w: 900, h: 92, x0: 0, x1: 22, xt: [0, 5, 10, 15, 20], xl: "始めからの時間（分）", wmm: 146, P: [
  { t: "回転速度（rpm）", y0: 0, y1: 400, yt: [0, 100, 200, 300, 400], S: [{ d: col(D.start, 1) }], N: [[2.3, 290, "並列"]] },
  { t: "運転台数（台）", y0: 0, y1: 6.5, yt: [0, 2, 4, 6], S: [{ d: col(D.start, 4) }] },
  { t: "合計出力（MW）", y0: 0, y1: 2000, yt: [0, 500, 1000, 1500, 2000], S: [{ d: col(D.start, 2) }] },
  { t: "脈動指標（%）", y0: 0, y1: 100, yt: [0, 50, 100], S: [{ d: col(D.start, 3) }], N: [[4.4, 80, "2 台で帯を越える"]] }] });
const pump = () => panels({ w: 900, h: 100, x0: 0, x1: 7, xt: [0, 1, 2, 3, 4, 5, 6, 7], xl: "「揚水 起動」を押してからの時間（分）", wmm: 146, P: [
  { t: "回転速度（rpm）", y0: 0, y1: 400, yt: [0, 100, 200, 300, 400], S: [{ d: col(D.pump, 1) }], N: [[1.6, 60, "SFC で昇速"], [4.1, 300, "並列・排気"]] },
  { t: "揚水入力（MW）", y0: 0, y1: 2000, yt: [0, 500, 1000, 1500, 2000], S: [{ d: col(D.pump, 2) }] },
  { t: "揚水の流量（m³/s）", y0: 0, y1: 500, yt: [0, 100, 200, 300, 400, 500], S: [{ d: col(D.pump, 3) }] }] });
const rej = () => panels({ w: 900, h: 130, x0: 0, x1: 120, xt: [0, 20, 40, 60, 80, 100, 120], xl: "遮断器が開いてからの時間（秒）", wmm: 146, P: [
  { t: "回転速度（rpm）", y0: 340, y1: 500, yt: [340, 360, 400, 440, 480], S: [{ d: col(D.rej12, 1) }, { d: col(D.rej6, 1), dash: "9 5" }, { d: col(D.rej3, 1), dash: "2 4" }], N: [[31, 464, "12 秒"], [48, 380, "3.6 秒（点線）", "end"]] },
  { t: "鉄管圧力（MPa）", y0: 0, y1: 8, yt: [0, 2, 4, 6, 8], S: [{ d: col(D.rej12, 2) }, { d: col(D.rej6, 2), dash: "9 5" }, { d: col(D.rej3, 2), dash: "2 4" }], N: [[24, 6.6, "実線 12 秒、破線 6 秒、点線 3.6 秒"]] }] });
module.exports = { system, bands, start, pump, rej, D };
