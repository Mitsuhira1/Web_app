// スカルの丸い札の絵(100×100)。版木で刷った厚紙に見えるように、平らなインクの色と彫り跡だけで描く(光・ぼかし・金の縁は使わない)。
// 花 = 紙の地に赤い花、どくろ = 墨の地に白いどくろ、裏 = 席の色の地に紙の色の模様。下に敷く布の絵(assets/skull/)は tools/build_skull_cloth.py。
(() => {
'use strict';
const INK = '#2B2420', PAPER = '#F1E7D2', RED = '#A8432F', DEEP = '#7E2E22', OCHRE = '#CF9A45', LEAF = '#55704F';
// 席の色(裏の色と布の色)。横の欄の頭文字の色と同じ並びで、少し落ち着かせた色
const COLORS = ['#A4582F', '#456088', '#6C5382', '#8E4257', '#4B7060', '#98773A'];
const n2 = (v) => +v.toFixed(1);
// 毎回同じ形になる、手で彫ったような小さなずれ
const jit = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
const rot = (a, s) => `<g transform="rotate(${n2(a)} 50 50)">${s}</g>`;
const disc = (ground, inner) => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="${PAPER}"/><circle cx="50" cy="50" r="46" fill="${ground}"/>${inner}</svg>`;

// 花: 外から 3 重の花びら。花びらの先は少し割れて、根もとから彫り跡が 3 本
const petal = (i, ring, r0, r1, w, fill) => {
  const a = jit(i, ring) * 1.6, R = r1 + jit(i, ring + 5) * 1.1, W = w * (1 + jit(i, ring + 9) * .07), y = (r) => n2(50 - r), m = r0 + (R - r0) * .62;
  const d = `M50 ${y(r0)}C${n2(50 - W * .5)} ${y(r0 + 2)} ${n2(50 - W)} ${y(m - 3)} ${n2(50 - W)} ${y(m)}C${n2(50 - W)} ${y(R - 1)} ${n2(50 - W * .42)} ${y(R + .6)} ${n2(50 - W * .1)} ${y(R - 1.4)}L50 ${y(R - 2.6)} ${n2(50 + W * .14)} ${y(R - 1.2)}C${n2(50 + W * .5)} ${y(R + .4)} ${n2(50 + W)} ${y(R - 1.4)} ${n2(50 + W)} ${y(m)}C${n2(50 + W)} ${y(m - 3)} ${n2(50 + W * .5)} ${y(r0 + 2)} 50 ${y(r0)}Z`;
  const cut = (x, a0, a1, t) => `M${n2(50 + x - t)} ${y(a0)}L${n2(50 + x * 1.25)} ${y(a1)} ${n2(50 + x + t)} ${y(a0)}Z`;
  const L = R - r0;
  return `<g transform="rotate(${n2(a)} 50 50)"><path d="${d}" fill="${fill}" stroke="${PAPER}" stroke-width="1.3" stroke-linejoin="round"/><path d="${cut(0, r0 + L * .34, r0 + L * .82, .75)}${cut(-W * .42, r0 + L * .38, r0 + L * .72, .6)}${cut(W * .42, r0 + L * .38, r0 + L * .74, .6)}" fill="${PAPER}"/></g>`;
};
const ringOf = (n, off, ...p) => Array.from({ length: n }, (_, i) => rot(off + i * 360 / n, petal(i, ...p))).join('');
const leaf = (a) => rot(a, `<path d="M50 24C43 17 42 9.500 50 4.200 58 9.500 57 17 50 24Z" fill="${LEAF}"/><path d="M49.500 22L50 6.500 50.500 22ZM49.700 15.500L45.800 11.800 49.700 13.800ZM50.300 15.500L54.200 11.800 50.300 13.800Z" fill="${PAPER}"/>`);
const flower = disc(PAPER, [18, 90, 162, 234, 306].map(leaf).join('') +
  ringOf(10, 0, 1, 12, 37.5, 10.2, RED) + ringOf(8, 20, 2, 8, 25.5, 8.4, DEEP) + ringOf(6, 8, 3, 3, 15.2, 6.4, RED) +
  `<circle cx="50" cy="50" r="5.600" fill="${OCHRE}" stroke="${PAPER}" stroke-width="1.200"/>` +
  Array.from({ length: 6 }, (_, i) => rot(i * 60, '<circle cx="50" cy="47" r=".9" fill="' + INK + '"/>')).join(''));

// どくろ: 左半分を描いて、右は裏返す
const half = (s) => `${s}<g transform="translate(100 0) scale(-1 1)">${s}</g>`;
const chips = Array.from({ length: 26 }, (_, i) => { const r0 = 40.5 + jit(i, 3) * 1.2, r1 = 44.6; return rot(i * 360 / 26 + jit(i, 7) * 2.5, `<path d="M49.200 ${n2(50 - r1)}L50 ${n2(50 - r0)} 50.800 ${n2(50 - r1)}Z" fill="${PAPER}"/>`); }).join('');
const skull = disc(INK, chips +
  half(`<path d="M50.300 13.500C33 13.500 22.500 24.500 22.500 39.500 22.500 46 24.300 50.500 26.300 54 27 56.500 25.200 59 26.200 62 27.300 65.200 32.500 65.600 35.300 67.200 36.500 70 36.200 76 37.200 80 38.200 83.800 44 85 50.300 85Z" fill="${PAPER}"/>`) +
  // 目・鼻
  half(`<path d="M46 46.500C44.500 40.800 38 38.800 32.800 41 27.900 43.100 27.300 49.600 30.200 54 33 58 39.800 58.200 43.400 55 45.800 52.800 46.900 49.900 46 46.500Z" fill="${INK}"/><path d="M50.200 55.500C47.400 58.500 45.300 62.700 45.900 65.200 46.700 67.400 49 66.300 50.200 64.900Z" fill="${INK}"/>`) +
  // 歯
  half(`<path d="M37.600 73.200C41 74.600 46 75.200 50.200 75.200V76.700C46 76.700 41.300 76.200 37.800 74.900Z" fill="${INK}"/><path d="M49.300 70.500H50.200V82H49.300ZM44.400 70.300L45.900 70.500 45.900 81.500 44.700 81.300ZM40.200 69.600L41.500 69.900 42 80.200 41 79.900Z" fill="${INK}"/>`) +
  // 彫り跡: こめかみ・ほお・ひび
  half(`<path d="M25.800 40C25.600 34.500 27 29.800 29.600 26.300 28 30.600 27.200 35 27.400 40ZM29.200 38.800C29.200 34.900 30.200 31.300 32 28.600 31 32 30.600 35.300 30.800 38.600ZM29.300 60.900C31.500 62.700 34.400 63.200 37 62.600 34.600 64.500 31 64 29.300 60.900Z" fill="${INK}"/>`) +
  `<path d="M57.500 14.700L56 21.500 59.600 25.300 57.600 30.800 61 27 57.900 22 59.600 15.300Z" fill="${INK}"/>`);

// 裏: 版木の幾何学の模様。花にもどくろにも見えない形
const wedge = (n, r0, r1, w, f, off = 0) => Array.from({ length: n }, (_, i) => rot(off + i * 360 / n, `<path d="M${50 - w} ${n2(50 - r0)}L50 ${n2(50 - r1)} ${50 + w} ${n2(50 - r0)}Z" fill="${f}"/>`)).join('');
const back = COLORS.map((c) => disc(c, wedge(24, 36.5, 43.5, 3.2, PAPER) +
  `<circle cx="50" cy="50" r="33" fill="none" stroke="${PAPER}" stroke-width="1.800"/>` +
  wedge(12, 29, 17, 5.4, PAPER) + wedge(12, 17.5, 26.5, 2.1, PAPER, 15) +
  `<circle cx="50" cy="50" r="13.500" fill="${PAPER}"/><circle cx="50" cy="50" r="10.200" fill="${c}"/><path d="M50 43.500L56.500 50 50 56.500 43.500 50Z" fill="${PAPER}"/>`));

// メニューの絵(画像は tools/build_game_icons.cjs で作る): 布の上に、花の札とどくろの札
const put = (s, x, y, d) => `<g filter="url(#xSh)">${s.replace('<svg ', `<svg x="${x}" y="${y}" width="${d}" height="${d}" `)}</g>`;
AR.skull = I('<rect width="100" height="100" fill="#5A7466"/><rect width="100" height="100" filter="url(#xNo)" opacity=".25"/>', put(flower, 6, 36, 50) + put(skull, 33, 12, 58));
window.SkullArt = { face: [flower, skull], back, COLORS };
})();
