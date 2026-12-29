/* 人生すごろくの盤の形(2026-12-28)。道の線・マスの場所・土地の境目と、盤に刷る絵(canvas)。立体(t3-life.mjs)と平面(life.mjs)の両方が使う。
 * 盤の座標: x = 右、z = 手前(1 = マス 1 個のおよそ 2/3)。縦長の画面では、盤を 90 度回して見るので、マスの絵だけ向きを変えて刷る(turn)。 */
import { TILES, START, GOAL } from '../../core/games/life-data.mjs';
import { INK, paint, tintOf } from './life-art.mjs';
export const CX = 1.5, CZ = 1.62, W = 20.7, D = 15.6, RW = 1.3, GAP = .07; // 盤の大きさ・道の幅・マスの間
export const at = (c, r) => [(c - 6) * CX, (r - 4) * CZ];
// ---- 道: 通る点(列, 行)。角は丸める。[点, 角の丸み]
const LINES = {
  work: [[0, 8], [6, 8]], college: [[0, 8], [0, 6], [6, 6], [6, 8]], town: [[6, 8], [12, 8]], coast: [[12, 8], [12, 6], [8, 6], [8, 4], [10.6, 4]],
  sea: [[10.6, 4], [12, 4], [12, 0], [4.6, 0]], field: [[10.6, 4], [10.6, 2], [4.6, 2], [4.6, 0]], hill: [[4.6, 0], [0, 0], [0, 1.75]], sunset: [[0, 1.75], [0, 4], [3.35, 4], [3.35, 2.35], [1.95, 2.35]],
};
function polyline(list, r = 1.05) { // 細かい点の列 [x, z]
  const P = list.map(([c, q]) => at(c, q)), out = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), k = Math.min(r, lu * .5, lv * .5), A = [b[0] - u[0] / lu * k, b[1] - u[1] / lu * k], C = [b[0] + v[0] / lv * k, b[1] + v[1] / lv * k];
    if (Math.abs(u[0] * v[1] - u[1] * v[0]) / (lu * lv) < .05) { out.push(b); continue; }
    for (let s = 0; s <= 14; s++) { const t = s / 14, w = 1 - t; out.push([w * w * A[0] + 2 * w * t * b[0] + t * t * C[0], w * w * A[1] + 2 * w * t * b[1] + t * t * C[1]]); }
  }
  out.push(P[P.length - 1]); const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { p: out, L, len: L[L.length - 1] };
}
export function along(line, s) { // 長さ s の所の点と向き
  s = Math.max(0, Math.min(line.len, s)); let i = 1; while (i < line.L.length - 1 && line.L[i] < s) i++; const a = line.p[i - 1], b = line.p[i], d = line.L[i] - line.L[i - 1] || 1, t = (s - line.L[i - 1]) / d; const h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / h, (b[1] - a[1]) / h];
}
export const ROAD = {}; for (const k in LINES) ROAD[k] = polyline(LINES[k]);
// 道ごとのマス。from = 前の道の終わりのマスから始まる(その分だけ 1 つ多く割る)
const SEG = { work: ['work', 1], college: ['college', 1], town: ['town', 0], coast: ['coast', 1], sea: ['sea', 1], field: ['field', 1], hill: ['hill', 0], sunset: ['sunset', 1] };
/** SPOT[id] = { x, z, tx, tz, road, s, h }: 真ん中・進む向き・道の中の長さ・マスの半分の長さ */
export const SPOT = TILES.map(() => null);
{
  const by = {}; for (const t of TILES) (by[t.road] = by[t.road] || []).push(t.id);
  for (const k in SEG) { const [name, joined] = SEG[k], L = ROAD[name], ids = by[k], ends = k === 'work' || k === 'college' || k === 'sea' || k === 'field' ? 1 : 0, n = ids.length - 1 + joined + ends, st = L.len / n; ids.forEach((id, i) => { const s = (i + joined) * st, [x, z, tx, tz] = along(L, s); SPOT[id] = { x, z, tx, tz, road: name, s, h: st / 2 }; }); }
  const [x, z, tx, tz] = along(ROAD.work, 0); SPOT[START] = { x, z, tx, tz, road: 'work', s: 0, h: .72 };
}
/** 隣のマスへ行く道の点(車が走る線)。from → to は 1 マス */
export function leg(a, b, n = 14) {
  const A = SPOT[a], B = SPOT[b]; let L, s0, s1; if (A.road === B.road && a !== START) { L = ROAD[A.road]; s0 = A.s; s1 = B.s; } else if (B.s >= 0 && TILES[b].id > a) { L = ROAD[B.road]; s0 = 0; s1 = B.s; if (Math.hypot(L.p[0][0] - A.x, L.p[0][1] - A.z) > .05) { L = ROAD[A.road]; s0 = A.s; s1 = L.len; } } else { const r = leg(b, a, n); return r.reverse().map(([x, z, tx, tz]) => [x, z, tx, tz]); }
  return Array.from({ length: n + 1 }, (_, i) => along(L, s0 + (s1 - s0) * i / n));
}
/** マスの形(上から見た輪郭)。g = まわりを縮める量 */
export function shapeOf(id, g = 0) {
  const o = SPOT[id], L = ROAD[o.road], h = o.h - GAP / 2 - g, w = RW / 2 - g, N = 8, a = [], b = [];
  if (id === GOAL) { const r = 1.02 - g; return Array.from({ length: 40 }, (_, i) => { const t = i / 40 * Math.PI * 2; return [o.x + Math.cos(t) * r, o.z + Math.sin(t) * r]; }); }
  if (id === START) return [[o.x - .82 + g, o.z - w], [o.x + .72 - g, o.z - w], [o.x + .72 - g, o.z + w], [o.x - .82 + g, o.z + w]];
  for (let i = 0; i <= N; i++) { let s = o.s - h + 2 * h * i / N, e = 0; if (s < 0) { e = s; s = 0; } if (s > L.len) { e = s - L.len; s = L.len; } const [x, z, tx, tz] = along(L, s); a.push([x + tx * e - tz * w, z + tz * e + tx * w]); b.push([x + tx * e + tz * w, z + tz * e - tx * w]); }
  return a.concat(b.reverse());
}

// ================================================================ 土地
/** なめらかな線(通る点 → 細かい点) */
export function smooth(P, closed = true, n = 10) { const o = [], N = P.length, q = (i) => (closed ? P[(i + N) % N] : P[Math.max(0, Math.min(N - 1, i))]); for (let i = 0; i < (closed ? N : N - 1); i++) { const [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } if (!closed) o.push(P[N - 1]); return o; }
const hw = W / 2, hd = D / 2;
// 海岸の線(右の端 → 上の端)
export const COAST = smooth([[hw + .4, 1.02], [9.7, 1.02], [8.5, .98], [8, .4], [8.1, -.8], [7.86, -1.9], [8.02, -3], [7.5, -4.05], [6.3, -4.42], [5, -4.2], [3.7, -4.42], [2.5, -4.18], [1.2, -4.4], [-.1, -4.22], [-.95, -4.75], [-1.02, -5.6], [-1.12, -6.6], [-.95, -7.4], [-1, -hd - .4]], false);
// 夕日の入り江(陸の穴)
export const COVE = smooth([[-7.95, -1.35], [-8.12, -2.5], [-7.95, -3.6], [-7.2, -4.28], [-6.1, -4.42], [-5, -4.2], [-4.72, -3.5], [-4.86, -3.12], [-5.15, -2.67], [-4.86, -2.2], [-4.72, -1.75], [-5.1, -1.22], [-6.2, -.98], [-7.2, -1]]);
/** 陸の輪郭。海の所を除いた形 */
export const LAND = [[-hw, -hd], [-1, -hd], ...COAST.slice().reverse().filter(([x, z]) => z > -hd && x < hw), [hw, 1.02], [hw, hd], [-hw, hd]];
const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
export const onLand = (x, z) => inPoly(LAND, x, z) && !inPoly(COVE, x, z);
/** 7 軒の家の土地 [x, z] */
export const LOTS = [[1.55, 4.86], [3.15, 4.86], [4.75, 4.86], [4.62, 1.72], [6.12, 1.72], [7.62, 1.72], [9.12, 1.76]];
export const HALL = [7.05, 4.8], WHEEL = [-.55, 0], SCHOOL = [-6.1, 1.6], STATION = [-7.2, 4.86], LIGHT = [SPOT[GOAL].x - .42, SPOT[GOAL].z - .42];
/** ゴールした車の止まる所 */
export const PARK = Array.from({ length: 6 }, (_, k) => { const a = -.55 + k * .62; return [SPOT[GOAL].x + Math.cos(a) * .66, SPOT[GOAL].z + Math.sin(a) * .66, a]; });

const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const trace = (g, P, close = true) => { g.beginPath(); P.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); if (close) g.closePath(); };
const FONT = '"Zen Maru Gothic","Zen Maru Gothic J",sans-serif';
export const LABELS = TILES.map((t) => t.label).join('') + '0123456789万円+-×';

/** 盤の絵。g は「盤の真ん中が原点、1 = 盤の 1」に合わせた canvas。turn = マスの絵を回す角度 */
export function drawBoard(g, { turn = 0, flat = false } = {}) {
  g.lineJoin = g.lineCap = 'round';
  // ---- 海
  g.fillStyle = '#3f86a0'; g.fillRect(-hw, -hd, W, D);
  g.save(); trace(g, COAST, false); g.strokeStyle = '#5ba0b0'; g.lineWidth = 2.1; g.stroke(); g.strokeStyle = '#7fbdbd'; g.lineWidth = 1.15; g.stroke(); g.strokeStyle = '#b4dccf'; g.lineWidth = .5; g.stroke(); g.restore();
  g.strokeStyle = 'rgba(255,253,244,.62)'; g.lineWidth = .035; for (let i = 0; i < 90; i++) { const x = -1 + rnd(i) * 11.4, z = -hd + .25 + rnd(i + 50) * 9.4; if (onLand(x, z) || onLand(x + .35, z) || (x < 0 && z > -4)) continue; g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(x + .09, z - .09, x + .18, z); g.quadraticCurveTo(x + .27, z - .09, x + .36, z); g.stroke(); }
  // 夕日の入り江
  { const q = g.createLinearGradient(0, -4.4, 0, -1); q.addColorStop(0, '#e9a35c'); q.addColorStop(.5, '#dc7d52'); q.addColorStop(1, '#8a6f86'); g.fillStyle = q; trace(g, COVE); g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,240,190,.8)'; for (let i = 0; i < 26; i++) { const z = -4.3 + i * .13, w = .12 + rnd(i) * .5; g.fillRect(-6.9 - w / 2 + (rnd(i + 9) - .5) * .5, z, w, .045); g.fillRect(-7.7 + rnd(i + 3) * 2.8, z, .22, .025); } g.restore(); }
  // ---- 陸
  g.save(); g.beginPath(); LAND.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); COVE.slice().reverse().forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.clip('evenodd');
  g.fillStyle = '#b5c67e'; g.fillRect(-hw, -hd, W, D);
  const zone = (P, c) => { g.fillStyle = c; trace(g, smooth(P)); g.fill(); };
  zone([[-11, -9], [-1.6, -9], [-1.9, -5.6], [-3, -3.4], [-3.6, .2], [-6, .6], [-11, .7]], '#d3bd80'); // 夕日の丘
  zone([[-11, -9], [-6.4, -9], [-7, -5.8], [-8.3, -4.6], [-8.5, -1], [-11, .1]], '#dcae72');
  zone([[-8.4, .75], [-3.4, .75], [-3, 1.6], [-3.4, 2.55], [-8.4, 2.55]], '#9dba68'); // 大学の庭
  zone([[2.2, -2.7], [6.3, -2.7], [6.4, -.7], [2.6, -.7]], '#a8c46a');
  // 砂浜
  trace(g, COAST, false); g.strokeStyle = '#efdca8'; g.lineWidth = 1.1; g.stroke(); trace(g, COVE); g.lineWidth = .7; g.stroke(); g.strokeStyle = '#fffdf4'; g.lineWidth = .1; trace(g, COAST, false); g.stroke();
  // 町の区画
  const block = (x, z, w, d, c = '#e8d7ae') => { g.fillStyle = c; g.beginPath(); g.roundRect(x - w / 2, z - d / 2, w, d, .16); g.fill(); };
  block(-4.5, 4.86, 7.4, 1.72); g.fillStyle = '#cdbb90'; for (const x of [-5.95, -3.3, -1.95]) g.fillRect(x, 4.0, .2, 1.72); g.fillRect(-8.2, 5.38, 7.4, .14);
  // 家の土地
  LOTS.forEach(([x, z], k) => { block(x, z, 1.38, 1.52, '#e8d7ae'); g.setLineDash([.1, .09]); g.strokeStyle = '#8c7a55'; g.lineWidth = .03; if (turn) g.strokeRect(x - .34, z - .56, .96, 1.12); else g.strokeRect(x - .56, z - .62, 1.12, .96); g.setLineDash([]); word(g, HOUSE_TAG[k], x, z + .55, .25, '#5b4a37', turn, x, z); });
  block(HALL[0], HALL[1], 2.5, 1.74, '#e2c9b8');
  // 田んぼ
  for (let i = 0; i < 6; i++) { const x = 2.72 + (i % 3) * 1.18, z = -2.42 + Math.floor(i / 3) * .9; if (i === 5) continue; g.fillStyle = ['#d8c25c', '#8fb557', '#c7c85f', '#7fa84f', '#dccb6c'][i]; g.strokeStyle = '#8a7340'; g.lineWidth = .06; g.beginPath(); g.roundRect(x, z, 1.08, .8, .06); g.fill(); g.stroke(); g.strokeStyle = 'rgba(70,80,30,.4)'; g.lineWidth = .025; for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(x + .06, z + k * .115); g.lineTo(x + 1.02, z + k * .115); g.stroke(); } }
  // 刷りむら・草
  for (let i = 0; i < 2600; i++) { g.fillStyle = i % 3 ? 'rgba(80,90,40,.09)' : 'rgba(255,253,236,.13)'; g.beginPath(); g.arc(-hw + rnd(i * 1.7) * W, -hd + rnd(i * 2.3 + 7) * D, .015 + rnd(i * 3.1) * .035, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(84,110,52,.55)'; g.lineWidth = .025; for (let i = 0; i < 170; i++) { const x = -hw + rnd(i + 400) * W, z = -hd + rnd(i + 900) * D; g.beginPath(); g.moveTo(x - .05, z - .07); g.lineTo(x, z); g.lineTo(x + .02, z - .1); g.moveTo(x, z); g.lineTo(x + .08, z - .06); g.stroke(); }
  g.restore();
  // ルーレットの台の丸
  g.fillStyle = '#e8d7ae'; g.beginPath(); g.arc(WHEEL[0], WHEEL[1], 2.36, 0, 7); g.fill(); g.strokeStyle = '#a98f5e'; g.lineWidth = .05; g.stroke();
  drawRoad(g, turn); void flat;
}
const HOUSE_TAG = ['400万', '700万', '1000万', '1300万', '1700万', '2100万', '2600万'];
function word(g, s, x, z, size, color, turn = 0, cx = x, cz = z, w = 900) { g.save(); g.translate(cx, cz); g.rotate(turn); g.translate(x - cx, z - cz); g.scale(size / 40, size / 40); g.font = `${w} 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, 0, 0); g.restore(); }
/** 道の下地も四角・丸にするマス(道の端・直角の角) */
export const BED = [START, GOAL, TILES.find((t) => t.type === 'wedding').id];
export function drawRoad(g, turn = 0) {
  // 道の下地
  for (const [w, c] of [[RW + .3, INK], [RW + .22, '#f3e6c6']]) { g.strokeStyle = c; g.lineWidth = w; for (const k in ROAD) { trace(g, ROAD[k].p, false); g.stroke(); } g.fillStyle = c; for (const id of BED) { trace(g, shapeOf(id, -((w - RW) / 2))); g.fill(); } }
  for (const t of TILES) drawTile(g, t, turn);
  // 進む向きの小さい印
  g.fillStyle = '#f3e6c6'; g.strokeStyle = INK; g.lineWidth = .03;
  for (const t of TILES) for (const n of t.next) { const p = leg(t.id, n, 2)[1]; let [x, z, tx, tz] = p; if (n === GOAL) { x -= tx * .22; } const b = t.next.length > 1 ? .17 : .1; g.beginPath(); g.moveTo(x + tx * b, z + tz * b); g.lineTo(x - tx * b * .7 - tz * b, z - tz * b * .7 + tx * b); g.lineTo(x - tx * b * .7 + tz * b, z - tz * b * .7 - tx * b); g.closePath(); g.fillStyle = t.next.length > 1 ? '#c8452f' : '#f3e6c6'; g.fill(); g.stroke(); }
}
/** マスの形の重心と、絵の縮め方(角のマスは内側へ寄せて少し小さく) */
export function mid(id) { const o = SPOT[id]; if (id === GOAL || id === START) return [o.x, o.z, 1]; const P = shapeOf(id); let a = 0, x = 0, z = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; z += (p[1] + q[1]) * c; }); x /= 3 * a; z /= 3 * a; const off = Math.hypot(x - o.x, z - o.z); return [x, z, off > .02 ? .9 : 1]; }
export function drawTile(g, t, turn = 0) {
  const o = SPOT[t.id], [bg, fg] = tintOf(t), P = shapeOf(t.id); g.fillStyle = bg; trace(g, P); g.fill(); g.strokeStyle = INK; g.lineWidth = .035; g.stroke();
  g.strokeStyle = fg === INK || bg[1] > 'b' ? 'rgba(255,253,244,.85)' : 'rgba(255,250,240,.7)'; g.lineWidth = .03; trace(g, shapeOf(t.id, .08)); g.stroke();
  const big = t.id === GOAL, m = mid(t.id), s = t.label.length, money = /^[+-×]?\d+$/.test(t.label.replace('×', '')) && t.label.length < 6; g.save(); g.translate(m[0], m[1]); g.rotate(turn); g.scale(m[2], m[2]);
  if (big) { word(g, t.label, 0, .74, .3, fg); g.restore(); return; }
  if (t.stop || t.type === 'payday') { g.fillStyle = 'rgba(255,250,240,.96)'; g.beginPath(); g.arc(0, -.17, .41, 0, 7); g.fill(); paint(g, t.icon, -.32, -.49, .64); } else paint(g, t.icon, -.385, -.585, .77);
  word(g, t.label, 0, .415, money ? .34 : s >= 5 ? .22 : s === 4 ? .265 : .29, fg); g.restore();
}

// ------------------------------------------------------------ ルーレットの当たった 1 切れ(大きく持ち上がって見える扇)
export const WCOL = ['#c8452f', '#e2ab2b', '#4f8f77', '#33597f', '#dd8344']; export const WR = 1.86, W0 = .80; // 色・外の半径・内の半径
/** 扇の輪郭。上(奥)向き。g = 内側へ縮める幅 */
export function wedge(g = 0) { const h = Math.PI / 10, o = [], arc = (r, sg) => { const a = h - g / r; for (let i = 0; i <= 12; i++) { const t = sg * (-a + 2 * a * i / 12); o.push([Math.sin(t) * r, -Math.cos(t) * r]); } }; arc(WR - g, 1); arc(W0 + g, -1); return o; }
/** 扇の絵(横 WEDGE.w × 縦 WEDGE.h。中心は z = WEDGE.z) */
export const WEDGE = { w: 1.2, h: 1.2, z: -1.3 };
export function drawWedge(n, px = 320) {
  const c = document.createElement('canvas'), q = px / WEDGE.w; c.width = px; c.height = Math.round(WEDGE.h * q); const g = c.getContext('2d'); g.setTransform(q, 0, 0, q, c.width / 2, c.height / 2 - WEDGE.z * q); g.lineJoin = 'round';
  const path = (P) => { g.beginPath(); P.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); }; path(wedge(0)); g.fillStyle = '#f6ead0'; g.fill(); path(wedge(.045)); g.fillStyle = WCOL[(n - 1) % 5]; g.fill();
  // 字は点の大きさで書く(縮尺を掛けた 1 より小さい字だと、幅が正しく測れない)
  g.setTransform(1, 0, 0, 1, 0, 0); g.font = `900 ${(n > 9 ? .62 : .86) * q}px "Zen Maru Gothic",sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = g.measureText(n), x = c.width / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y = c.height / 2 + (-1.375 - WEDGE.z) * q + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; g.lineWidth = .05 * q; g.strokeStyle = 'rgba(58,42,34,.9)'; g.strokeText(n, x, y); g.fillStyle = '#fffaf0'; g.fillText(n, x, y); return c;
}
