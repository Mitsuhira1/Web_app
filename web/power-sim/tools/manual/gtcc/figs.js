/* 9号機の図(白黒の線だけ)。線図の値は figdata.json(計算の値。作り直しは node tools/manual/gtcc/figdata.js) */
"use strict";
const fs = require("fs"), path = require("path");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "figdata.json"), "utf8"));
const svg = (w, h, x0, y0, body, wmm) => `<svg viewBox="${x0} ${y0} ${w} ${h}" style="width:${wmm}mm;height:${(wmm * h / w).toFixed(1)}mm" fill="none" stroke="#000" stroke-width="1.5" stroke-linejoin="round">${body}</svg>`;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.s || 17}" text-anchor="${o.a || "middle"}" fill="#000" stroke="#fff" stroke-width="4" paint-order="stroke">${s}</text>`;
const L = (pts, w, dash) => `<path d="M${pts.map(p => p.join(" ")).join("L")}"${w ? ` stroke-width="${w}"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

function system() {
  const o = [], S = 2.6, W = 1.6;
  const pipe = (p, w = S) => o.push(L(p, w)), dash = (p) => o.push(L(p, 2, "9 5"));
  const arrow = (x, y, d) => o.push(`<path d="M0 0L-12 -5.5L-12 5.5Z" fill="#000" stroke="none" transform="translate(${x} ${y})rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]})"/>`);
  const valve = (x, y, v) => o.push(`<path d="M-12 -8L12 8L12 -8L-12 8Z" fill="#fff" transform="translate(${x} ${y})${v ? "rotate(90)" : ""}"/>`);
  const pump = (x, y, d) => o.push(`<circle cx="${x}" cy="${y}" r="15" fill="#fff" stroke-width="2.2"/><path d="M-7 -9L11 0L-7 9Z" fill="#000" stroke="none" transform="translate(${x} ${y})rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]})"/>`);
  const box = (x, y, w, h, ...t) => { o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke-width="2.2"/>`); t.forEach((s, i) => o.push(T(x + w / 2, y + h / 2 + 6 + (i - (t.length - 1) / 2) * 20, s, { s: i ? 15 : 17 }))); };
  // 軸: 圧縮機 - タービン - 発電機 - SSS - 蒸気タービン
  o.push(L([[150, 190], [900, 190]], 3));
  pipe([[40, 190], [150, 190]]); arrow(149, 190, "r"); o.push(T(28, 176, "吸気", { a: "start" }), T(28, 216, "975 kg/s", { a: "start", s: 15 }));
  o.push(`<path d="M150 134L250 160V220L150 246Z" fill="#fff" stroke-width="2.2"/>`, T(200, 196, "圧縮機"));
  o.push(`<path d="M330 160L430 134V246L330 220Z" fill="#fff" stroke-width="2.2"/>`, T(382, 196, "タービン"));
  pipe([[236, 157], [236, 92], [256, 92]]); arrow(256, 92, "r"); box(256, 66, 90, 52, "燃焼器"); pipe([[346, 92], [366, 92], [366, 150]]); arrow(366, 150, "d"); o.push(T(376, 118, "1,618 ℃", { a: "start", s: 15 }));
  pipe([[301, 14], [301, 66]], W); arrow(301, 65, "d"); valve(301, 38, 1); o.push(T(318, 28, "燃料ガス 26 kg/s", { a: "start", s: 15 }), T(318, 48, "元弁・燃料ガス弁・燃料調節弁 FCV-61", { a: "start", s: 15 }));
  box(212, 268, 84, 40, "TCA"); pipe([[226, 226], [226, 268]], W); pipe([[296, 288], [350, 288], [350, 226]], W); arrow(350, 226, "u"); o.push(T(212, 328, "翼を冷やす空気 205 ℃", { s: 15 }));
  o.push(`<circle cx="520" cy="190" r="40" fill="#fff" stroke-width="2.2"/>`, T(520, 196, "発電機"), T(520, 136, "840 MW、3,000 rpm", { s: 15 }));
  box(594, 170, 56, 40, "SSS"); o.push(T(622, 230, "クラッチ", { s: 15 }));
  const tb = (x, w, t) => o.push(`<path d="M${x} 166L${x + w} 138V242L${x} 214Z" fill="#fff" stroke-width="2.2"/>`, T(x + w / 2 + 4, 196, t));
  tb(690, 70, "高圧"); tb(800, 100, "中圧・低圧");
  // HRSG
  dash([[430, 236], [452, 236], [452, 440], [500, 440]]); arrow(500, 440, "r"); o.push(T(440, 392, "排ガス", { a: "end" }), T(440, 412, "652 ℃", { a: "end", s: 15 }));
  o.push(`<rect x="500" y="380" width="420" height="120" fill="#fff" stroke-width="2.6"/>`, T(710, 522, "排熱回収ボイラ HRSG"));
  box(514, 404, 88, 72, "高圧 HP", "16.1 MPa"); box(612, 404, 130, 72, "中圧 IP・再熱", "3.1 MPa"); box(752, 404, 60, 72, "SCR", "脱硝"); box(822, 404, 88, 72, "低圧 LP", "0.51 MPa");
  dash([[920, 440], [966, 440], [966, 380]]); arrow(966, 380, "u"); box(936, 330, 62, 50, "煙突", "85 ℃");
  pipe([[568, 404], [568, 336], [704, 336], [704, 222]]); arrow(704, 222, "u"); valve(620, 336); o.push(T(560, 356, "600 ℃", { a: "end", s: 15 }), T(620, 322, "主蒸気止め弁", { s: 15 }));
  pipe([[748, 238], [748, 366], [660, 366], [660, 404]]); arrow(660, 404, "d"); o.push(T(742, 300, "低温再熱", { a: "end", s: 15 }));
  pipe([[708, 404], [708, 384], [776, 384], [776, 282], [812, 282], [812, 220]]); arrow(812, 220, "u"); o.push(T(784, 312, "再熱", { a: "start", s: 15 }));
  pipe([[875, 404], [875, 350], [850, 350], [850, 232]]); arrow(850, 232, "u"); o.push(T(884, 366, "306 ℃", { a: "start", s: 15 }));
  // 復水器・給水
  pipe([[890, 238], [890, 262], [1040, 262], [1040, 440]]); arrow(1040, 440, "d"); box(1000, 440, 100, 60, "復水器", "4.9 kPa");
  pipe([[1150, 470], [1100, 470]], W); arrow(1101, 470, "l"); o.push(T(1128, 458, "循環水", { s: 15 }));
  pipe([[1050, 500], [1050, 572], [568, 572], [568, 476]]); arrow(568, 477, "u"); pump(960, 572, "l"); o.push(T(960, 608, "復水ポンプ CEP-1・2", { s: 15 })); pump(720, 572, "l"); o.push(T(720, 608, "給水ポンプ BFP-A・B", { s: 15 })); valve(620, 572); o.push(T(606, 608, "給水弁", { s: 15 }));
  o.push(T(30, 572, "破線は排ガス。圧力・温度は定格の値", { a: "start", s: 15 }));
  return svg(1150, 620, 10, 4, o.join(""), 160);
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
const start = () => panels({ w: 900, h: 92, x0: 0, x1: 92, xt: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90], xl: "始めからの時間（分）", wmm: 146, P: [
  { t: "回転数（rpm）", y0: 0, y1: 3300, yt: [0, 1000, 2000, 3000], S: [{ d: col(D.start, 1) }, { d: col(D.start, 6), dash: "9 5" }], N: [[11.5, 2250, "GT", "end"], [37, 1500, "ST"]] },
  { t: "排ガス温度（℃）", y0: 0, y1: 900, yt: [0, 300, 600, 900], S: [{ d: col(D.start, 2) }], N: [[7, 250, "点火", "start"]] },
  { t: "HP 蒸気圧力（MPa）", y0: 0, y1: 20, yt: [0, 5, 10, 15, 20], S: [{ d: col(D.start, 3) }] },
  { t: "出力（MW）", y0: 0, y1: 900, yt: [0, 300, 600, 900], S: [{ d: col(D.start, 5) }, { d: col(D.start, 4), dash: "9 5" }], N: [[69, 690, "合計", "end"], [73, 330, "GT"], [14.5, 260, "並列", "end"]] }] });
const trip = () => panels({ w: 900, h: 104, x0: 0, x1: 60, xt: [0, 10, 20, 30, 40, 50, 60], xl: "トリップからの時間（分）", wmm: 146, P: [
  { t: "回転数（rpm）", y0: 0, y1: 3300, yt: [0, 1000, 2000, 3000], S: [{ d: col(D.trip, 1) }, { d: col(D.trip, 2), dash: "9 5" }], N: [[11, 2150, "GT（61-01）"], [4.2, 700, "ST（ST 53-01）"]] },
  { t: "HP 蒸気圧力（MPa）", y0: 0, y1: 20, yt: [0, 5, 10, 15, 20], S: [{ d: col(D.trip, 3) }] },
  { t: "HP 水位（mm）", y0: -200, y1: 300, yt: [-200, -100, 0, 100, 200, 300], S: [{ d: col(D.trip, 4) }] }] });
const fw = () => panels({ w: 900, h: 190, x0: 0, x1: 120, xt: [0, 20, 40, 60, 80, 100, 120], xl: "復水ポンプの停止からの時間（秒）", wmm: 146, P: [
  { t: "HP 水位（mm）", y0: -500, y1: 100, yt: [-500, -400, -300, -200, -100, 0, 100], S: [{ d: D.fw }, { d: D.fw2, dash: "9 5" }], N: [[64, -455, "そのままにした時。約 62 秒で GT トリップ"], [72, -150, "30 秒後に CEP-2 を起動した時"]] }] });
module.exports = { system, start, trip, fw, D };
