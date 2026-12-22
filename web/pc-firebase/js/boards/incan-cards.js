// インカの黄金の札の絵(100×140)。版木で刷った札に見えるように、平らなインクの色と彫り跡だけで描く(光・ぼかし・色のぼかし変わりは使わない)。
// 宝石の札 = 石積みの部屋に、数字と同じ数の石 / 障害の札 = 赤土の地に、出てくる物 / 遺物の札 = 黄土の地に、5 種類の宝物。
// 木の駒と宝石は 3D で描いた画像(assets/board/explorer-*.webp・stone-*.webp。tools/board_art/items.mjs)。見た目は css/twelve.css の .ig3-
(() => {
'use strict';
const INK = '#2B2420', PAPER = '#F1E7D2', STONE = '#A9A48C', STONE2 = '#98947D', JOINT = '#6E6A58', CLAY = '#A4502F', DEEP = '#6E2F1E', OCHRE = '#CF9A45', TURQ = '#3C8C84', TURQ2 = '#2A6660', LEAF = '#55704F', DARK = '#33463C';
// 席の色(テントの札・木の駒)。横の欄の頭文字の色と同じ並びで、少し落ち着かせた色(スカルの布と同じ)
const COLORS = ['#A4582F', '#456088', '#6C5382', '#8E4257', '#4B7060', '#98773A'];
const n1 = (v) => +v.toFixed(1);
// 毎回同じ形になる、手で彫ったような小さなずれ(-1〜1)
const jit = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
const poly = (p, f, more = '') => `<path d="M${p.map((q) => q.map(n1).join(' ')).join('L')}Z" fill="${f}"${more}/>`;

// 石積みの壁: 隙間なく組んだ、大きさの違う石。石ごとに少し色を変え、角を落とす
function wall(x0, y0, x1, y1, rows, seed, tones = [STONE, STONE2], joint = JOINT) {
  let out = `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${joint}"/>`;
  const H = (y1 - y0) / rows, ys = Array.from({ length: rows + 1 }, (_, r) => y0 + r * H + (r && r < rows ? jit(r, seed) * H * .1 : 0));
  for (let r = 0; r < rows; r++) {
    let x = x0 - (r % 2 ? H * .7 : H * .15) + jit(r, seed + 3) * 3, k = 0;
    while (x < x1) {
      const w = H * (1.25 + jit(r * 7 + k, seed + 1) * .35), a = ys[r] + .55, b = ys[r + 1] - .55, l = x + .55, R = x + w - .55, c = 1.5, t = jit(r * 5 + k, seed + 9);
      const X = (v) => Math.max(x0, Math.min(x1, v)), s = jit(r + k * 3, seed + 6) * 1.1;
      out += poly([[X(l + c), a], [X(R - c + s), a], [X(R + s), a + c], [X(R), b - c], [X(R - c), b], [X(l + c), b], [X(l), b - c], [X(l), a + c]], tones[t > .1 ? 0 : 1]);
      if (t > .5 && R < x1 - 3 && l > x0 + 3) out += `<path d="M${n1(l + 3)} ${n1(b - 2.6)}h${n1(w * .3)}M${n1(l + 5)} ${n1(b - 4.4)}h${n1(w * .16)}" stroke="${joint}" stroke-width=".7"/>`;
      x += w; k++;
    }
  }
  return out;
}
// 札の土台: 紙のふち + 刷った絵(ふちで切る)+ 細い枠の線
const card = (inner, top = '') => `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="6" fill="${PAPER}"/><svg x="5" y="5" width="90" height="130" viewBox="5 5 90 130">${inner}</svg>${top}<rect x="5" y="5" width="90" height="130" fill="none" stroke="${INK}" stroke-width=".9"/></svg>`;
const num = (s, x, y, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="Bevan,serif" fill="${fill}">${s}</text>`;

// 刷った宝石 1 つ(中心 x, y・半径 r)。角の数と向きを少しずつ変え、明るい面と暗い面を平らに塗り分ける
function gem(x, y, r, i) {
  const n = 6 + (i % 2), a0 = jit(i, 2) * .5, P = Array.from({ length: n }, (_, k) => { const a = a0 + k * Math.PI * 2 / n; const q = r * (1 + jit(i * 9 + k, 4) * .12); return [x + Math.cos(a) * q, y + Math.sin(a) * q * .92]; });
  const c = P.map(([px, py]) => [x + (px - x) * .48 - r * .06, y + (py - y) * .48 - r * .1]);
  let out = poly(P, TURQ, ` stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"`);
  for (let k = 0; k < n; k++) { const m = (k + 1) % n, a = Math.atan2(P[k][1] + P[m][1] - 2 * y, P[k][0] + P[m][0] - 2 * x), lit = Math.cos(a + 2.3); if (lit < -.25) out += poly([P[k], P[m], c[m], c[k]], TURQ2); else if (lit > .72) out += poly([P[k], P[m], c[m], c[k]], '#8FC4B8'); }
  return out + poly(c, '#5FA79C');
}
// 数字と同じ数の石を、床に積んだ形に並べる(下の段から)
function heap(v) {
  const rows = v <= 3 ? [v] : v <= 5 ? [v - 2, 2] : v <= 7 ? [4, v - 4] : v === 9 ? [5, 4] : v === 11 ? [5, 4, 2] : v === 13 ? [6, 4, 3] : v === 14 ? [6, 5, 3] : v === 15 ? [6, 5, 4] : [7, 6, 4];
  const r = v <= 3 ? 10.5 : v <= 5 ? 9.6 : v <= 7 ? 8.6 : v <= 9 ? 7.8 : v <= 11 ? 7.8 : v <= 15 ? 6.7 : 5.9; let out = '', i = v * 3;
  const list = []; rows.forEach((c, q) => { for (let k = 0; k < c; k++) list.push([50 + (k - (c - 1) / 2) * r * 1.9 + jit(i, 1) * r * .12, 125 - r - q * r * 1.42 + jit(i, 5) * r * .14, i++, q]); });
  list.sort((a, b) => b[3] - a[3]).forEach(([x, y, k]) => { out += gem(x, y, r, k); });
  return out;
}
const floor = (f, l) => `<path d="M0 118H100V140H0Z" fill="${f}"/><path d="M0 118H100M0 124.500H34M52 126H100M12 131H60" stroke="${l}" stroke-width="1"/>`;
const gemCard = (v) => card(wall(5, 5, 95, 119, 6, 11, ['#B7B199', '#A8A38B'], '#858069') + `<path d="M22 119V30L30 16H70L78 30V119Z" fill="${INK}"/><path d="M26.500 119V32L32.500 20.500H67.500L73.500 32V119Z" fill="${DARK}"/>` + floor('#857F68', '#5F5A49') + heap(v),
  num(v, 50, 70, v > 9 ? 42 : 48, PAPER));

// ------------------------------------------------------------------ 障害の札
const lab = (s) => `<path d="M5 116H95V135H5Z" fill="${PAPER}"/><path d="M5 116H95" stroke="${INK}" stroke-width=".9"/><text class="ig3-lab" x="50" y="130" font-size="13" text-anchor="middle" fill="${INK}" letter-spacing="1.500">${s}</text>`;
// 太さの変わる線(中心の点の列と、それぞれの太さ)を 1 つの形にする
function limb(P, W, f, more = '') {
  const L = [], R = []; P.forEach(([x, y], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; L.push([x + nx * W[i], y + ny * W[i]]); R.unshift([x - nx * W[i], y - ny * W[i]]); });
  return poly([...L, ...R], f, more);
}
const curve = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const snake = (() => {
  // とぐろ 3 段(奥から手前へ重ねる)と、持ち上げた首
  const ring = (cx, cy, rx, ry, w, seed) => {
    const P = curve((t) => { const a = Math.PI * 2 * t; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; }, 56), out = limb(P, P.map(() => w), PAPER, ` stroke="${INK}" stroke-width="1.6"`);
    let s = ''; const N = Math.round(rx * .62); for (let k = 0; k < N; k++) { const a = (k + .5) / N * Math.PI * 2 + seed, c = Math.cos(a), q = Math.sin(a), x = cx + c * rx, y = cy + q * ry, tx = -q * rx, ty = c * ry, l = Math.hypot(tx, ty), ux = tx / l, uy = ty / l, h = w * .62, d = w * .5; s += poly([[x + ux * d, y + uy * d], [x - uy * h, y + ux * h], [x - ux * d, y - uy * d], [x + uy * h, y - ux * h]], k % 2 ? DEEP : INK); }
    return out + s;
  };
  const neck = curve((t) => [44 + 25 * Math.sin(t * 3.0) - 8 * t, 84 - 54 * t], 30), nw = neck.map((_, i) => 6.6 - i * .055);
  let bands = ''; for (let i = 3; i < 28; i += 4) { const [x, y] = neck[i], [a, b] = neck[i + 1], l = Math.hypot(a - x, b - y), ux = (a - x) / l, uy = (b - y) / l, h = 4, d = 3.4; bands += poly([[x + ux * d, y + uy * d], [x - uy * h, y + ux * h], [x - ux * d, y - uy * d], [x + uy * h, y - ux * h]], (i >> 2) % 2 ? DEEP : INK); }
  const [hx, hy] = neck[30];
  const head = `<g transform="translate(${n1(hx)} ${n1(hy)}) rotate(-14)"><path d="M-23.500 8.500L-35 6.500-30 11-36 14.500-23 11Z" fill="${INK}"/><path d="M9 6C10-3 4-10.500-5-11-14-11.300-22-5-25.500 3-26.500 6-25 8.500-21.500 9.500-12 12.500 2 13.500 9 6Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.600"/><path d="M-24 6.500C-16 8.500-8 7.500-2 3.500-7 9.500-15 11-22.500 8.800Z" fill="${DEEP}"/><path d="M-20.500 8.600L-19 14 -17.200 9.300ZM-14.500 9.200L-13.300 13.300-11.700 9Z" fill="${PAPER}" stroke="${INK}" stroke-width=".8"/><path d="M-15.500-3.500Q-11.500-8-7-4.500-10.500-.5-15.500-3.500Z" fill="${OCHRE}" stroke="${INK}" stroke-width="1"/><path d="M-11.600-6L-10.700-6-10.700-2.200-11.600-2.200Z" fill="${INK}"/><path d="M-3-7.500L3-6 6-1 1-2.500Z" fill="${DEEP}"/></g>`;
  const tail = limb(curve((t) => [80 + 10 * t, 100 - 2 * t - 26 * t * t], 16), curve((t) => 5.2 * (1 - t) + .4, 16), PAPER, ` stroke="${INK}" stroke-width="1.6"`);
  return tail + ring(50, 100, 33, 9.5, 6.8, .2) + ring(50, 91, 25, 7, 6.4, .5) + ring(48, 83, 16.500, 4.500, 5.8, .1) + limb(neck, nw, PAPER, ` stroke="${INK}" stroke-width="1.6"`) + bands + head;
})();
const spider = (() => {
  let legs = '';
  const L = [[[8, 52], [22, 30], [31, 14]], [[10, 57], [29, 45], [40, 30]], [[10, 63], [30, 66], [41, 84]], [[7, 68], [22, 84], [30, 107]]];
  for (const s of [-1, 1]) L.forEach((q, i) => {
    const P = curve((t) => { const [a, b, c] = q, u = 1 - t; const bx = b[0] * 1.12, by = b[1] + (i < 2 ? -7 : 7) * .6; return [50 + s * (u * u * a[0] + 2 * u * t * bx + t * t * c[0]), u * u * a[1] + 2 * u * t * by + t * t * c[1]]; }, 22);
    legs += limb(P, P.map((_, k) => 3.6 - k * .125), INK);
    for (let k = 3; k < 21; k += 2) { const [x, y] = P[k], [x2, y2] = P[k + 1], l = Math.hypot(x2 - x, y2 - y), nx = -(y2 - y) / l, ny = (x2 - x) / l, w = 3.6 - k * .125; for (const e of [-1, 1]) legs += `<path d="M${n1(x + nx * w * e)} ${n1(y + ny * w * e)}L${n1(x + nx * (w + 2.6) * e + (x2 - x) * .9)} ${n1(y + ny * (w + 2.6) * e + (y2 - y) * .9)}" stroke="${INK}" stroke-width=".9"/>`; }
    for (const k of [7, 14]) { const [x, y] = P[k], [x2, y2] = P[k + 2]; legs += `<path d="M${n1(x)} ${n1(y)}L${n1(x2)} ${n1(y2)}" stroke="${OCHRE}" stroke-width="${k === 7 ? 4 : 3}"/>`; }
  });
  const hair = Array.from({ length: 34 }, (_, i) => { const a = i / 34 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return `<path d="M${n1(50 + c * 14.500)} ${n1(82 + s * 17.500)}L${n1(50 + c * 17.800)} ${n1(82 + s * 21)}" stroke="${INK}" stroke-width="1"/>`; }).join('');
  return `${legs}${hair}<ellipse cx="50" cy="82" rx="15" ry="18" fill="${INK}"/><path d="M50 68L55 75 50 81 45 75ZM50 83L56.500 89 50 96 43.500 89Z" fill="${CLAY}"/><path d="M39 78Q37 84 40 90M61 78Q63 84 60 90" stroke="${PAPER}" stroke-width="1" fill="none"/><path d="M39.500 58C39.500 50 44 46 50 46S60.500 50 60.500 58 56 67 50 67 39.500 65 39.500 58Z" fill="${INK}"/><path d="M45 47L43.500 39.500 48.500 45ZM55 47L56.500 39.500 51.500 45Z" fill="${INK}"/><path d="M50 53V64M50 58L43.500 55M50 58L56.500 55M50 60L44 63M50 60L56 63" stroke="${OCHRE}" stroke-width="1.100"/><circle cx="46.500" cy="49.800" r="1.500" fill="${PAPER}"/><circle cx="53.500" cy="49.800" r="1.500" fill="${PAPER}"/>`;
})();
const mummy = (() => {
  // 布で巻いた頭と肩。目の穴は墨、すき間からのぞく歯。前に伸ばした手
  const body = 'M50 13C65 13 73 23 73 39 73 50 70 57 67 63L70 70C82 73 89 82 91 97L93 118H7L9 97C11 82 18 73 30 70L33 63C30 57 27 50 27 39 27 23 35 13 50 13Z';
  let wraps = ''; for (let i = 0; i < 17; i++) { const y = 17 + i * 6.2, d = jit(i, 3) * 5 + (i % 2 ? 4 : -4); wraps += `<path d="M0 ${n1(y - d)}Q50 ${n1(y + 3.5 + jit(i, 6) * 3)} 100 ${n1(y + d)}" stroke="${INK}" stroke-width="1.3" fill="none"/>`; }
  let shade = ''; for (let i = 0; i < 17; i += 2) { const y = 17 + i * 6.2; shade += `<path d="M${61 + jit(i, 4) * 5} ${n1(y + 1.8)}L100 ${n1(y + 3)}V${n1(y + 5)}Z" fill="#B9A987"/>`; }
  return `<clipPath id="ig3m"><path d="${body}"/></clipPath><path d="${body}" fill="${PAPER}"/><g clip-path="url(#ig3m)">${shade}${wraps}</g><path d="${body}" fill="none" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M32 37C36 31.500 44 32 47 37.500 46.500 45 42 48.500 37 47.500 33 46 31.300 42 32 37Z" fill="${INK}"/><path d="M68 37C64 31.500 56 32 53 37.500 53.500 45 58 48.500 63 47.500 67 46 68.700 42 68 37Z" fill="${INK}"/><circle cx="41" cy="40.500" r="2.200" fill="${OCHRE}"/><circle cx="59.500" cy="40.500" r="2.200" fill="${OCHRE}"/>` +
    `<path d="M47.500 52L50 47.500 52.500 52 50 53.500Z" fill="${INK}"/><path d="M39.500 57Q50 54.500 60.500 57L58.500 64.500Q50 67 41.500 64.500Z" fill="${INK}"/><path d="M42 58.200L45 57.700 44.800 61 42.600 61ZM46.500 57.500L49.300 57.300 49.200 60.700 46.800 60.700ZM50.800 57.300L53.600 57.500 53.300 60.700 51 60.700ZM55 57.700L58 58.200 57.400 61 55.200 61Z" fill="${PAPER}"/>` +
    `<path d="M71 20L84 13 80 17 90 17 78 22ZM73 30L88 31 80 33 86 38 73 34Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.200"/>`;
})();
const fire = (() => {
  const tongue = (cx, base, w, h, lean, f, more = '') => `<path d="M${n1(cx - w)} ${base}C${n1(cx - w * 1.15)} ${n1(base - h * .32)} ${n1(cx - w * .35)} ${n1(base - h * .42)} ${n1(cx - w * .5 + lean * .3)} ${n1(base - h * .68)}C${n1(cx - w * .5 + lean * .5)} ${n1(base - h * .82)} ${n1(cx - w * .1 + lean * .8)} ${n1(base - h * .9)} ${n1(cx + lean)} ${n1(base - h)}C${n1(cx + lean + w * .1)} ${n1(base - h * .8)} ${n1(cx + w * .75)} ${n1(base - h * .68)} ${n1(cx + w * .7)} ${n1(base - h * .5)}C${n1(cx + w * .7)} ${n1(base - h * .4)} ${n1(cx + w * 1.2)} ${n1(base - h * .3)} ${n1(cx + w)} ${base}Z" fill="${f}"${more}/>`;
  const st = ` stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`;
  return tongue(20, 122, 17, 72, 5, CLAY, st) + tongue(81, 122, 17, 80, -4, CLAY, st) + tongue(50, 122, 24, 106, 3, CLAY, st) + tongue(20, 122, 11, 44, 3, OCHRE) + tongue(81, 122, 11, 50, -2, OCHRE) + tongue(50, 122, 16, 76, 3, OCHRE) + tongue(50, 122, 9, 44, 2, PAPER) + tongue(20, 122, 5.5, 22, 1, PAPER) + tongue(81, 122, 5.5, 25, -1, PAPER) +
    '<path d="M31 32l2.500-5 1.500 5.500-2.500 3zM68 24l2-4.500 2 5-2.200 2.800zM15 38l1.500-4 1.800 4-1.700 2.500zM88 34l1.200-3.500 1.600 3.500-1.500 2.200z" fill="' + OCHRE + '"/>';
})();
const rock = (() => {
  const boulder = (cx, cy, r, i) => {
    const n = 8, P = Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2 + jit(i, 1) * .4, q = r * (1 + jit(i * 5 + k, 2) * .16); return [cx + Math.cos(a) * q, cy + Math.sin(a) * q * .94]; }), c = [cx - r * .12, cy - r * .16], m = P.map(([x, y]) => [c[0] + (x - c[0]) * .5, c[1] + (y - c[1]) * .52]);
    let o = poly(P, STONE, ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`);
    for (let k = 0; k < n; k++) { const q = (k + 1) % n, a = Math.atan2(P[k][1] + P[q][1] - 2 * cy, P[k][0] + P[q][0] - 2 * cx), d = Math.cos(a + 2.2); if (d < -.1) o += poly([P[k], P[q], m[q], m[k]], d < -.6 ? '#5E5A4B' : '#7E7A67'); else if (d > .7) o += poly([P[k], P[q], m[q], m[k]], '#D3CCB4'); }
    return o + `<path d="M${n1(m[1][0])} ${n1(m[1][1])}L${n1(m[1][0] - r * .22)} ${n1(m[1][1] - r * .2)} ${n1(m[1][0] - r * .3)} ${n1(m[1][1] - r * .42)}" stroke="${INK}" stroke-width="1" fill="none"/>`;
  };
  const fall = [[24, 14, 40], [37, 8, 26], [58, 10, 30], [70, 8, 44], [82, 10, 34], [15, 10, 22], [50, 50, 66]].map(([x, a, b]) => `<path d="M${x} ${a}L${x + .9} ${b} ${x - .9} ${b}Z" fill="${PAPER}"/>`).join('');
  const chip = (x, y, r) => poly([[x - r, y + r * .3], [x - r * .2, y - r], [x + r, y - r * .2], [x + r * .3, y + r]], STONE, ` stroke="${INK}" stroke-width="1"`);
  return fall + boulder(35, 91, 25, 3) + boulder(69, 58, 20, 7) + boulder(77, 101, 13.5, 5) + boulder(30, 42, 13, 9) + chip(52, 34, 4.5) + chip(13, 62, 4) + chip(56, 104, 4.500) + chip(90, 80, 3.600) + chip(50, 78, 3) + chip(87, 28, 3.600);
})();
const HZ = { snake: ['毒蛇', '#7B8A5E', snake], spider: ['毒蜘蛛', '#B98A5A', spider], mummy: ['ミイラ', '#5C4A42', mummy], fire: ['炎', '#3A2A26', fire], rock: ['落石', '#8C5A3C', rock] };
const hazCard = (k) => { const [name, bg, art] = HZ[k]; return card(`<rect width="100" height="140" fill="${bg}"/>${art}`, lab(name) + `<path d="M5 5H95V135H5Z" fill="none" stroke="${CLAY}" stroke-width="3.400"/>`); };

// ------------------------------------------------------------------ 遺物の札(5 種類。遺物の番号で決まる)
const mir = (s) => `${s}<g transform="translate(99.700 0) scale(-1 1)">${s}</g>`;
const G = ` stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`;
// トゥミ(儀式のナイフ): 冠をかぶった顔と、半月の刃
const tumi = mir(`<path d="M50.300 14C36 14 24 23 21 36L31 40C33 32 41 26 50 26" fill="${PAPER}"${G}/><path d="M46.500 15.500L47.500 24.500M39 17.500L42 26M32 22L37 29M26.500 28.500L33 33.500" stroke="${INK}" stroke-width="1.200"/><path d="M24.500 40L31 42.500 30 53 25.500 53Z" fill="${TURQ}"${G}/><path d="M50.300 28C41 28 34.500 33 34 41L36 53C38 58 43 60.500 50 60.500" fill="${PAPER}"${G}/><path d="M37.500 42.500Q41.500 38.500 46 42.500 41.500 46 37.500 42.500Z" fill="${INK}"/><path d="M50 30.500C43 30.500 38.500 33.500 37.300 38L50 36Z" fill="${TURQ}"/><path d="M44.500 54.500H50V56.300H44.500Z" fill="${INK}"/><path d="M50.300 60H43V84H50" fill="${PAPER}"${G}/><path d="M45.500 64L50 68.500V72.500L45.500 68ZM45.500 73L50 77.500V81.500L45.500 77Z" fill="${TURQ}"/><path d="M50.300 83H24C20 83 17.500 86.500 18.500 92 21.500 107.500 34.500 119 50 119" fill="${PAPER}"${G}/><path d="M25 92C28 103.500 38 112 50 112V109.500C40 109.500 31 102.500 28 92Z" fill="${INK}"/>`) + `<path d="M50 40L46.800 50.500H53.200Z" fill="${INK}"/><path d="M50 28.500V60" stroke="${PAPER}" stroke-width="1.800"/><path d="M50 40L46.800 50.500H53.200Z" fill="${INK}"/>`;
// 仮面: 羽の冠・耳飾り・四角い口
const mask = Array.from({ length: 9 }, (_, i) => { const a = -72 + i * 18; return `<g transform="rotate(${a} 50 62)"><path d="M50 40C44.500 31 45 20 50 11 55 20 55.500 31 50 40Z" fill="${i % 2 ? TURQ : PAPER}"${G}/><path d="M50 38V18" stroke="${INK}" stroke-width="1"/></g>`; }).join('') +
  mir(`<path d="M50.300 40H28L25 47V58H50" fill="${CLAY}"${G}/><path d="M50.300 52H29L27 82C28 98 38 110 50 114" fill="${PAPER}"${G}/><circle cx="21.500" cy="78" r="7" fill="${TURQ}"${G}/><circle cx="21.500" cy="78" r="2.600" fill="${PAPER}"/><path d="M33 66H46.500V76H37Z" fill="${INK}"/><path d="M38.500 69H43.500V73H38.500Z" fill="${OCHRE}"/><path d="M29.500 83L38 86 30.500 89ZM31.500 92L39 93.500 34 97Z" fill="${CLAY}"/><path d="M50 95H39V103H50Z" fill="${INK}"/><path d="M41 95H44.500V98.500H41ZM46.500 95H50V98.500H46.500ZM43 103V99.700H46.800V103Z" fill="${PAPER}"/>`) +
  `<path d="M50 60L44.500 89H55.500Z" fill="${CLAY}"${G}/><path d="M32 44H36L38 49 34 53 30 49ZM48 44H52L54 49 50 53 46 49ZM64 44H68L70 49 66 53 62 49Z" fill="${PAPER}"/>`;
// リャマの像: 段々の模様の鞍
const llama = `<path d="M24 116V84C20 80 18.500 72 21 66 25 58.500 36 57 46 58.500 52 59.500 56 58 57.500 52L60 28 57 24.500 60 12.500 64.500 21.500 67.500 12 70 23C76 25 83 28.500 86 32.500 87.500 36.500 84.500 40 79 40.500L73 41C74.500 54 75 70 71 82L72 116H63.500L61 90H38L33.500 116Z" fill="${PAPER}"${G}/><path d="M21 67C15.500 64 14 71 16.500 77L21.500 74Z" fill="${PAPER}"${G}/><circle cx="72" cy="30" r="1.900" fill="${INK}"/><path d="M80 36.500L86 35.500" stroke="${INK}" stroke-width="1.400"/><path d="M58.500 44.500L73.500 47V52L57.500 49.500Z" fill="${CLAY}"${G}/><path d="M29 58.500H53V63L53 86H29Z" fill="${CLAY}"${G}/><path d="M29 65H53M29 79.500H53" stroke="${PAPER}" stroke-width="1.800"/><path d="M32 77V73H35V70H38V67.500H44V70H47V73H50V77Z" fill="${TURQ}"/><path d="M31 86V93M35.500 86V93M41 86V93M46.500 86V93M51 86V93" stroke="${CLAY}" stroke-width="1.800"/><path d="M64 60L67 64 64 68 61 64ZM66 73L69 77 66 81 63 77Z" fill="${INK}"/><path d="M24.500 104H36M63 104H72" stroke="${INK}" stroke-width="1.300"/>`;
// つぼ(アリバロ): 長い首・とがった底・取っ手
const vase = mir(`<path d="M50.300 13H38.500L36.500 18 43 23.500V40C31 44 22.500 56 22.500 70 22.500 91 38 110 50 118" fill="${PAPER}"${G}/><path d="M50 26H43V30.500H50ZM50 34.500H43V38H50Z" fill="${CLAY}"/><path d="M23.500 64Q14 64 14 72.500 14 81 25 81" fill="none"${G}/><path d="M23 60C21.500 66 22 74 23.700 80H50V60Z" fill="${CLAY}"/><path d="M27 95Q38 98 50 98V102.500Q39 102.500 30 100Z" fill="${CLAY}"/>`) +
  `<path d="M22.800 60H77.200M23.700 80H76.300" stroke="${INK}" stroke-width="1.200"/>` + [32, 50, 68].map((x) => `<path d="M${x} 62.500L${x + 7.500} 70 ${x} 77.500 ${x - 7.500} 70Z" fill="${PAPER}"/><path d="M${x} 66L${x + 4} 70 ${x} 74 ${x - 4} 70Z" fill="${TURQ}"/>`).join('') + `<path d="M34 51L38 47.500 42 51 38 54.500ZM46 51L50 47.500 54 51 50 54.500ZM58 51L62 47.500 66 51 62 54.500Z" fill="${INK}"/><path d="M36 88L40 84.500 44 88 40 91.500ZM56 88L60 84.500 64 88 60 91.500Z" fill="${INK}"/>`;
// 太陽の円盤: 長短の光と、顔
const sun = Array.from({ length: 16 }, (_, i) => `<g transform="rotate(${i * 22.5} 50 66)">${i % 2 ? `<path d="M47 36C45 31 53 28 50 21 56.500 27 52 31 53.500 36Z" fill="${CLAY}"${G}/>` : `<path d="M45 37L50 15.500 55 37Z" fill="${PAPER}"${G}/>`}</g>`).join('') +
  `<circle cx="50" cy="66" r="29" fill="${PAPER}"${G}/><circle cx="50" cy="66" r="24.500" fill="${CLAY}"/>${Array.from({ length: 20 }, (_, i) => `<circle cx="${n1(50 + 26.8 * Math.cos(i * Math.PI / 10))}" cy="${n1(66 + 26.8 * Math.sin(i * Math.PI / 10))}" r="1" fill="${INK}"/>`).join('')}<circle cx="50" cy="66" r="21" fill="${PAPER}"${G}/>` +
  mir(`<path d="M50 47.500C42 47.500 35.500 51 32 57L42 58.500 50 55Z" fill="${TURQ}"/><path d="M36 63.500Q41 58.500 46 63.500 41 67.500 36 63.500Z" fill="${INK}"/><path d="M32.500 70L39 72 33.500 75Z" fill="${CLAY}"/><path d="M41.500 76.500Q46 79.500 50 79.500V82.500Q44 82.500 41.500 76.500Z" fill="${INK}"/>`) + `<path d="M50 57L46.800 73.500H53.200Z" fill="${INK}"/>`;
const ART = [mask, tumi, llama, vase, sun], ART_BG = ['#D9AC5A', '#4C7E77', '#D9AC5A', '#4C7E77', '#D9AC5A'];
// 上下に段々の模様の帯
const steps = (y, dir) => Array.from({ length: 9 }, (_, i) => `<path d="M${5 + i * 10} ${y}h10v${dir * 2.4}h-2.500v${dir * 2.4}h-2.500v${dir * 2.4}h-2.500v${-dir * 2.4}h-2.500z" fill="${DEEP}"/>`).join('');
const artCard = (no) => { const i = ((no || 1) - 1) % 5; return card(`<rect width="100" height="140" fill="${ART_BG[i]}"/>${steps(5, 1)}${steps(135, -1)}<g transform="translate(5.500 9) scale(.89)">${ART[i]}</g>`); };

// ------------------------------------------------------------------ 裏・遺跡の入口・テント・選ぶ札
// 裏: 段のある十字(チャカナ)
const chak = (cx, cy, u, f) => `<path d="M${cx - u} ${cy - 3 * u}H${cx + u}V${cy - 2 * u}H${cx + 2 * u}V${cy - u}H${cx + 3 * u}V${cy + u}H${cx + 2 * u}V${cy + 2 * u}H${cx + u}V${cy + 3 * u}H${cx - u}V${cy + 2 * u}H${cx - 2 * u}V${cy + u}H${cx - 3 * u}V${cy - u}H${cx - 2 * u}V${cy - 2 * u}H${cx - u}Z" fill="${f}"/>`;
const back = card(`<rect width="100" height="140" fill="${DARK}"/>${chak(50, 70, 12.4, PAPER)}${chak(50, 70, 10.2, DARK)}${chak(50, 70, 7.6, OCHRE)}${chak(50, 70, 5, DARK)}<circle cx="50" cy="70" r="4.600" fill="${PAPER}"/>` +
  mir(`<path d="M11 11H29V17H23V23H17V29H11ZM11 129H29V123H23V117H17V111H11Z" fill="${OCHRE}"/>`) + `<path d="M8 8H92V132H8Z" fill="none" stroke="${PAPER}" stroke-width="1"/>`);
// 入口: 上がせまい石の門。奥へ続く段
const gate = card(wall(5, 5, 95, 112, 6, 4) + `<path d="M23 112L30 40H70L77 112Z" fill="${INK}"/><path d="M29 112L35 46H65L71 112Z" fill="${DARK}"/><path d="M38 112L41 78H59L62 112Z" fill="${INK}"/><path d="M20 26H80L83 41H17Z" fill="#C9C1A6"${G}/>${chak(50, 33.500, 1.900, CLAY)}<path d="M26 33.500H40M60 33.500H74" stroke="${CLAY}" stroke-width="2.200"/>` +
  `<path d="M5 112H95V135H5Z" fill="#857F68"/><path d="M22 112H78L81 119H19Z" fill="#C9C1A6"${G}/><path d="M16 119H84L88 127H12Z" fill="#B7B199"${G}/><path d="M9 127H91L95 135H5Z" fill="${STONE}"${G}/>` +
  mir(`<path d="M5 60C11 57 14 63 10 67 16 68 15 76 9 76 12 82 8 86 5 85Z" fill="${LEAF}"${G}/>`));
// テント(席の色): 布の合わせ目から中が見える。数字は下の紙の所に出す
const tent = (c, w = 100) => `<path d="M50 20L${w - 8} 92H8Z" fill="${c}"${G}/><path d="M50 20L35 92H18L46 26Z" fill="${INK}" opacity=".2"/><path d="M50 40L62 92H38Z" fill="${INK}"/><path d="M50 40L38 92 30 92C40 78 47 60 50 40ZM50 40L62 92 70 92C60 78 53 60 50 40Z" fill="${PAPER}"${G}/><path d="M50 20L45.500 12M50 20L54.500 12" stroke="${INK}" stroke-width="2.400" stroke-linecap="round"/><path d="M8 92L3 97M92 92L97 97" stroke="${INK}" stroke-width="1.500"/>`;
const tentArt = COLORS.map((c) => `<svg viewBox="0 6 100 92" aria-hidden="true">${tent(c)}</svg>`);
// 選ぶ札: 進む = たいまつ、帰る = テント
const torch = `<path d="M44 74H56L53 122H47Z" fill="${CLAY}"${G}/><path d="M41 66H59L56.500 78H43.500Z" fill="${OCHRE}"${G}/><path d="M44.500 86H55.500M45 92H55" stroke="${INK}" stroke-width="1.600"/><path d="M50 14C54 25 68 32 67 49 66.500 60 59 66 50 66S33.500 60 33 49C32.500 41 38 37 39 29 43 32 44 36 44.500 39 48.500 32 51 24 50 14Z" fill="${CLAY}"${G}/><path d="M51 34C53 41 60 45 59 53 58.500 60 55 63.500 50 63.500S41 60 41.500 53C42 48 46 47 46.500 42.500 48.500 41 50.500 38 51 34Z" fill="${OCHRE}"/><path d="M50.500 47C51.500 51 54.500 53 54 57 53.500 60.500 52 62.500 50 62.500S46 60.500 46.500 57C47 53.500 49.500 51.500 50.500 47Z" fill="${PAPER}"/>`;
const goCard = card(`<rect width="100" height="140" fill="${DARK}"/>${torch}`), homeCard = card(`<rect width="100" height="140" fill="#D9C79A"/><path d="M5 104H95V135H5Z" fill="#A98F5E"/><g transform="translate(9 27) scale(.82)">${tent('#A4582F')}</g>`);

// メニューの絵(画像は tools/build_game_icons.cjs で作る): 重ねた札。宝石の札が一番上
const put = (s, x, y, w, a) => `<g transform="rotate(${a} ${x + w / 2} ${y + w * .7})"><g filter="url(#xSh)">${s.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${w * 1.4}" `)}</g></g>`;
AR.incangold = I('<rect width="100" height="100" fill="#8C6F52"/><rect width="100" height="100" filter="url(#xNo)" opacity=".25"/>', put(hazCard('snake'), 7, 17, 42, -13) + put(artCard(1), 51, 17, 42, 13) + put(gemCard(5), 27, 15, 48, 0));
const memo = (f) => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, f(k)); return m.get(k); }; };
// 席の前に置く、持ち帰った遺物の小さい札
const relic = card(`<rect width="100" height="140" fill="${ART_BG[0]}"/>${chak(50, 70, 12, INK)}${chak(50, 70, 9, PAPER)}${chak(50, 70, 5, CLAY)}`);
window.IncanArt = { relic, gem: memo(gemCard), haz: memo((k) => HZ[k] ? hazCard(k) : back), art: memo(artCard), back, gate, tent: tentArt, go: goCard, home: homeCard, COLORS };
})();
