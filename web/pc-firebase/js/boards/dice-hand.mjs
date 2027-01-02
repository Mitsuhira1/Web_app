/* 手でサイコロを拾い、握って軽く振り、投げる動き(2027-01-02)。チンチロリン・ルドー・バックギャモンで共通。動きの計算は dice-sim.mjs(長さの単位は 1 辺 = 1、床が y = 0)。画面を使わないので、node でも試せる。
 * ①今ある所から、指で寄せながらつまみ上げる ②握って振る(見えない小さい入れ物の中で、本当にぶつかり合う) ③手を振り出して開く。そのままの速さで落ちて転がる。②と③は切れ目の無い 1 つの計算 */
import * as D from './dice-sim.mjs';
export const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, TAU = Math.PI * 2;
const GRIP = [null, { r0: .78, r1: .92, h: 1.7, at: .62, ring: 0 }, { r0: 1.04, r1: 1.22, h: 1.85, at: .68, ring: .54 }, { r0: 1.22, r1: 1.42, h: 1.95, at: .7, ring: .66 }]; // 握った手の中の広さ(個数ごと)
/** 握った手の動き。h = 振る所、v = 放す時の速さ、sd = 振る向き、hold・n = 振る秒と回数、swing = 振り出す秒、k = 振る大きさ */
function hand({ h, v, sd = 1, wide = 1, tall = 1 }, hold, n, swing) { return (t) => { const e = ss(0, .05, t) * (1 - ss(hold - .06, hold + .04, t)), f = TAU * t / (hold / n), u = Math.max(0, t - hold) / swing, k = (u < 1 ? u * u * (1.55 * u - .55) : 1 + (u - 1) * 3.55) * swing / 3.55; // 振り出しは、少し引いてから前へ(u = 1 で速さ v)
  return { c: [h[0] + Math.sin(f) * .62 * wide * e * sd + v[0] * k, h[1] + Math.sin(f * 2 + .4) * .26 * tall * e + v[1] * k, h[2] + Math.sin(f + .9) * .28 * wide * e + v[2] * k], a: Math.sin(f + .5) * .62 * e * sd }; }; }
/** 1 投ぶんの動き。
 *  o = { seed, from = いまの姿 [{ p, q }], aim(rnd, k) → { h, v, sd }(手の場所・放す速さ), axis = 手首をひねる軸, pick = つまみ上げる秒, hold・n = 振る秒と回数, swing = 振り出す秒, sim = 台の形など throwDice へ渡す物,
 *        fit(B, 手を開いてからの秒, 計算) → 止まり方が良いか, clear(p) → 通ってよい所か, apart[i] = 離れた所にある 1 個か, shift(止まった姿) → [x, z]: 動き全体をずらす }
 *  返り値 = throwDice と同じ形(f・hits(手の中の音は hand = true)・rest・dur)+ pick・open(手を開く秒) */
export function palm(vals, o) {
  const n = vals.length, g = GRIP[n] || GRIP[3], from = o.from, hold = o.hold ?? .36, rep = o.n ?? 2, swing = o.swing ?? .15, OPEN = hold + swing, mean = (l, k) => l.reduce((a, d) => a + d.p[k], 0) / n, m = [0, 1, 2].map((k) => mean(from, k)), ax = o.axis || [0, 0, 1], off = o.apart || [], far = off.some((x) => x);
  // 握る並び: いまの並び(手から見た角度)の順のまま寄せる。入れ替わって、すり抜けないように
  const an = from.map((d) => Math.atan2(d.p[2] - m[2], d.p[0] - m[0])), ord = from.map((_, i) => i).sort((a, b) => an[a] - an[b]), slot = []; ord.forEach((i, k) => { slot[i] = an[ord[0]] + k * TAU / n; });
  let hd = null;
  const S = D.throwDice(vals, Object.assign({ seed: o.seed, prefer: from.map((d) => d.q) }, o.sim, {
    make: (r, k) => { hd = hand(o.aim(r, k), hold, rep, swing); const at = hd; return { hd, cup: { r0: g.r0, r1: g.r1, y0: 0, h: g.h, lid: 1e9, free: OPEN, at: (t) => { const { c: p, a } = at(t), q = D.axis(ax[0], ax[1], ax[2], a), d = D.turn(q, 0, -g.at, 0); return { p: [p[0] + d[0], p[1] + d[1], p[2] + d[2]], q }; } } }; },
    start: (r, i) => { const p = hd(0).c, a = slot[i]; return { p: [p[0] + Math.cos(a) * g.ring, p[1] - .1, p[2] + Math.sin(a) * g.ring], q: from[i].q.slice(), v: [0, 0, 0], w: [0, 0, 0] }; },
    fit: (B, end, run) => !o.fit || o.fit(B, end - OPEN, run, Math.round(OPEN / D.STEP)) }));
  // 動き全体を横へずらして、止まる所をそろえる(平らな台だけ。手の場所もいっしょに動く)
  const mv = o.shift && o.shift(S.rest); if (mv) { for (const fr of S.f) for (const d of fr) { d.p = [d.p[0] + mv[0], d.p[1], d.p[2] + mv[1]]; } for (const d of S.rest) d.p = [d.p[0] + mv[0], d.p[1], d.p[2] + mv[1]]; }
  // つまみ上げる: 寄せながら真上へ、それから横へ。手の中で、目の付き方のぶんだけ回す
  const H = S.f[0], pick = [], N = Math.max(1, Math.round((o.pick ?? .32) / D.STEP)), hx = mean(H, 0), hz = mean(H, 2);
  const way = (i, t, L) => { const d = from[i], wait = far && !off[i] ? .34 : 0, u = Math.max(0, (t - wait) / (1 - wait)), e = ss(.16 + .07 * L, 1, u), y = ss(0, .7 - .09 * L, u), c = ss(0, .55, u), a = d.p, b = H[i].p, rx = b[0] - hx, rz = b[2] - hz, sp = 1 + .42 * Math.sin(Math.PI * ss(.1, .95, u)) * (1 - wait), cx = far ? a[0] : m[0], cz = far ? a[2] : m[2], ox = a[0] - cx, oz = a[2] - cz, w = far || n === 1 ? 1 : sp;
    return { p: [cx + (hx - cx) * e + (ox + (rx - ox) * c) * w, a[1] + (b[1] - a[1]) * y + ((off[i] ? 1.5 : 0) + L * .5) * Math.sin(Math.PI * ss(.2, .95, u)), cz + (hz - cz) * e + (oz + (rz - oz) * c) * w], q: D.slerp(d.q, H[i].q, ss(.06, .96, u)) }; };
  // 物に当たらない高さの道を選ぶ(低い方から)
  const clear = (L) => { for (let k = 1; k < N; k += 2) for (let i = 0; i < n; i++) if (!o.clear(way(i, k / N, L).p)) return false; return true; }; let L = 0; if (o.clear) while (L < 4 && !clear(L)) L++;
  for (let k = 0; k < N; k++) pick.push(from.map((_, i) => way(i, k / N, L))); const T = N * D.STEP;
  return Object.assign({}, S, { f: pick.concat(S.f), dur: S.dur + T, hits: S.hits.map((h) => ({ ...h, t: h.t + T, hand: h.t < OPEN })).filter((h) => h.kind !== 'cup'), pick: T, open: T + OPEN });
}
