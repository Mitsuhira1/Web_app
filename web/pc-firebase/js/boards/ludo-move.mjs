/* ルドーの駒の動きの計算(2027-01-02)。立体の盤(t3-ludo.mjs)と平らな盤(fix2.js)で共通。画面を使わないので、node でも試せる。長さはマスの間 = 1、盤の面が y = 0。
 * 駒は指でつまんで運ぶ: 1 マスずつ軽く置きながら進み、途中にほかの駒がいるマスは上を越える。取る時は、着く駒の底が相手の胴に当たって、相手は倒れて転がる。 */
import * as D from './dice-sim.mjs';
import { palm } from './dice-hand.mjs';
export const FOOT = .345, HEAD = .205, NECK = .862, TALL = 1.07; // 底の半径・頭の半径・頭の高さ・全体の高さ
const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** 同じマスに n 本が並ぶ時の、j 本目のずれ { x, z, s }。4 本までは、駒の大きさのまま、底どうしがふれ合うくらいに寄せる */
export function crowd(n, j) {
  if (n < 2) return { x: 0, z: 0, s: 1 }; if (n < 5) { const [x, z] = [[[-.25, .25], [.25, -.25]], [[-.35, .33], [.35, .33], [0, -.34]], [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]][n - 2][j]; return { x, z, s: 1 }; }
  const c = Math.ceil(Math.sqrt(n)), r = Math.ceil(n / c), g = 1.5 / c; return { x: (j % c - (c - 1) / 2) * g, z: (Math.floor(j / c) - (r - 1) / 2) * g, s: Math.min(1, g / .7) };
}
/** ゴールの中で立つ所(真ん中からの距離, 横のずれ): 外に 3 本、内に 1 本 */
export const GOAL = [[1.19, -.7], [1.19, .7], [1.19, 0], [.5, 0]];
/** 点 p と、a→b の線の近さ */
const near = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1e-9, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)); return Math.hypot(a[0] + dx * u - p[0], a[1] + dz * u - p[1]); };
/** 1 マスずつ進む道を、手の動きに分ける。way = 通るマス [[x, z]…](始まりから終わりまで)、others = 立っているほかの駒 [[x, z]…](取る相手は入れない)。
 *  返り値 = [{ a, b(way の番号), tall: 上を越えるか, n: 何マスぶんか }]。駒のいるマスには、途中で置かない */
export function hops(way, others) {
  const out = []; let a = 0; while (a < way.length - 1) { let b = a + 1; while (b < way.length - 1 && others.some((o) => Math.hypot(o[0] - way[b][0], o[1] - way[b][1]) < .66)) b++; out.push({ a, b, n: b - a, tall: others.some((o) => near(o, way[a], way[b]) < .68) }); a = b; } return out;
}
/** 1 つ運ぶ間の姿。u = 0〜1 → { e: 横の進み, y: 高さ, lean: 進む向きへの傾き }。h = 高さ。上を越える時は、先に上がってから横へ進む */
export function step(u, h, tall, lean = .13) {
  if (u >= 1) return { e: 1, y: 0, lean: 0 }; const T = Math.PI * 2; if (tall) return { e: ss(.14, .88, u), y: h * (1 - Math.pow(Math.abs(2 * u - 1), 3.4)), lean: Math.sin(T * ss(.06, .96, u)) * lean * 1.2 };
  return { e: u - Math.sin(T * u) * .62 / T, y: h * Math.pow(Math.sin(Math.PI * u), .9), lean: Math.sin(T * u) * lean * (1 - u * .3) };
}
/** 当てられた駒が、押されて倒れ、頭が盤に当たって小さく弾み、円すいなりに少し転がって止まる。
 *  at = 立っている所 [x, z]、dir = 倒れる向き(長さ 1)、push = 押されてすべる長さ、yaw = 転がる角(向き)。返り値 = { dur, hits: [{ t, k }], at(t) → { p, q } } */
export function tip(at, [dx, dz], { push = .44, yaw = .3 } = {}) {
  const dt = 1 / 240, DIP = Math.asin((FOOT - HEAD) / NECK), END = Math.PI / 2 + DIP, TC = Math.atan(FOOT / .42), L = Math.hypot(FOOT / Math.tan(DIP), FOOT), A = [0], hits = []; let th = 0, w = 7.5, t = 0, down = 0;
  while (t < .62) { t += dt; const g = 165 * Math.sin(th - TC); w += Math.max(g, t < .09 ? 0 : -60) * dt; th += w * dt; if (th > END) { th = END; if (w > 2) hits.push({ t, k: Math.min(1, w / 16) }); if (!down) down = t; w = w > 2 ? -w * .24 : 0; } else if (down && th < END && Math.abs(w) < .2 && END - th < .01) { th = END; w = 0; } A.push(th); }
  const dur = down + .46, qa = [dz, 0, -dx], tilt = (x) => { const k = Math.min(A.length - 1, x / dt), i = Math.min(A.length - 2, Math.floor(k)); return A[i] + (A[i + 1] - A[i]) * (k - i); };
  return { dur, hits, down, at: (x) => {
    const a = tilt(x), s = push * (1 - Math.exp(-x / .085)), px = at[0] + dx * (FOOT + s), pz = at[1] + dz * (FOOT + s), c = Math.cos(a), n = Math.sin(a), y = Math.max(0, x - down - .01), v = yaw * (1 - Math.exp(-y / .1) * Math.cos(y * 8.5)) * (y > 0 ? 1 : 0); // 少し行き過ぎて、戻って止まる
    const ax = px + dx * L, az = pz + dz * L, cy = Math.cos(v), sy = Math.sin(v), ox = dx * cy + dz * sy, oz = -dx * sy + dz * cy, qx = ax - ox * L, qz = az - oz * L; // 頭の先の点を中心に、底が弧を描く
    return { p: [qx - ox * FOOT * c, FOOT * n, qz - oz * FOOT * c], q: D.mul(D.axis(0, 1, 0, v), D.mul(D.axis(qa[0], qa[1], qa[2], a), D.axis(0, 1, 0, v / Math.sin(DIP)))) }; } };
}
/** サイコロ 1 個を拾って、手の中で振り、鉢へ投げ入れる(長さはサイコロの 1 辺 = 1)。from = いまの姿、a = 投げる人のいる向き、R = 鉢の底の半径、pick = 拾う秒。ふちに寄りすぎず、よく転がって止まる投げ方を選ぶ */
export function cast(val, from, a, seed, R, pick) {
  const dx = Math.cos(a), dz = Math.sin(a), spun = (F, o) => { let s = 0; for (let k = o + 1; k < F.length; k++) { const p = F[k - 1], q = F[k]; s += 2 * Math.acos(Math.min(1, Math.abs(p[3] * q[3] + p[4] * q[4] + p[5] * q[5] + p[6] * q[6]))); } return s; };
  return palm([val], { seed, from: [from], axis: [-dz, 0, dx], pick, hold: .2, n: 1, swing: .11, aim: (r) => { const sd = r() < .5 ? -1 : 1, c = (r() - .5) * 7; return { h: [dx * .5 - dz * sd * .2, 2.6 + r() * .2, dz * .5 + dx * sd * .2], v: [-dx * (14 + r() * 3) - dz * c, -1 - r() * 3, -dz * (14 + r() * 3) + dx * c], sd, wide: .6 }; },
    sim: { round: R, wallH: .6, max: 2, tries: 120, bounce: .45, grip: .6, g: 170 }, fit: (B, e, run, o) => e > .45 && e < .95 && Math.hypot(B[0].p[0], B[0].p[2]) < R - .72 && spun(run.F, o) > 4.4 });
}
/** 倒れる向きを選ぶ: 進んで来た向きに近く、ほかの駒・盤の外に当たらない向き。others = 立っている駒(着く駒を含む)、half = 盤の半分の幅 */
export function fall(at, go, others, half, push = .44) {
  const g = Math.atan2(go[1], go[0]); let best = null; for (const k of [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.4, -1.4, 1.8, -1.8]) for (const yaw of [.3, -.3]) { const d = [Math.cos(g + k), Math.sin(g + k)], T = tip(at, d, { push, yaw }); let room = 9; for (const x of [T.down, T.down + .15, T.dur]) { const { p, q } = T.at(x), up = D.turn(q, 0, 1, 0), e = [p[0] + up[0] * TALL, p[2] + up[2] * TALL]; for (const o of others) room = Math.min(room, near(o, [p[0], p[2]], e) - FOOT - .3); room = Math.min(room, half - Math.max(Math.abs(e[0]), Math.abs(e[1]))); } const c = Math.min(room, .03) * 20 - Math.abs(k) * .3; if (!best || c > best.c) best = { c, room, T, d }; }
  return best;
}
globalThis.LUDOMOVE = { FOOT, crowd, GOAL, hops, step, tip, fall };
