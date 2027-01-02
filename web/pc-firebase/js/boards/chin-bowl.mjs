/* 茶碗の形と、3 個のサイコロを拾って茶碗へ投げ入れる動きの計算(チンチロリン)。長さの単位はサイコロの 1 辺 = 1、畳の面が y = 0。画面を使わないので、node でも試せる。
 * 立体の盤(t3-chinchiro.mjs)と平らな盤(chinchiro-table.js)で共通。
 * 流れ: ①今ある所(畳の上か茶碗の中)から、指で寄せながらつまみ上げて、投げる人の側の茶碗のふちの上へ ②握って 2 回振る(見えない小さい入れ物の中で、本当にぶつかり合う)
 *       ③手を振り出して開く。そのままの速さで茶碗へ落ち、斜面を回って底で止まる。②と③は切れ目の無い 1 つの計算 */
import * as D from './dice-sim.mjs';
/** 茶碗。R = 口の半径、r0 = 底の平らな所、y0 = 底の高さ、top = 口の高さ、th = 厚みの半分、foot = 外側の足もとの半径、go = 投げる速さ(横、奥。横に投げると、斜面を回る)、up = 手を振る高さ(口から)、a・b = 内側のふくらみ方 */
export function shape({ R, r0, y0, top, th, foot, a = .62, b = .38, pow = .46, go, up = 1.75 }) {
  const H = top - th - y0, f = (r) => { const u = Math.max(0, (r - r0) / (R - r0)); return [y0 + H * (a * u ** 2 + b * u ** 6), H * (2 * a * u + 6 * b * u ** 5) / (R - r0)]; };
  return { f, ro: (y) => { const v = Math.max(0, Math.min(1, (y - .3) / (top - .3))); return foot + (R + th - foot) * Math.pow(v, pow); }, R, top, th, y0, mu: .09, go, up };
}
/** 立体の盤の茶碗 */
export const BOWL = shape({ R: 4.4, r0: 1.75, y0: .62, top: 3.55, th: .13, foot: 1.9, go: [19, 4], up: 1.34 });
/** 内側の高さと傾き・外側の半径 */
export const inner = BOWL.f, outer = BOWL.ro;
/** 平らな盤の茶碗(絵は chinchiro-table.js の SVG。口の半径 164 = R) */
export const FLAT = shape({ R: 3.125, r0: 1.25, y0: 2.95, top: 4.58, th: .13, foot: 1.45, a: 1, b: 0, pow: .5, go: [13.5, 5] });

const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, TAU = Math.PI * 2;
const PICK = .32, FAR = .46, HOLD = .36, SWING = .15, OPEN = HOLD + SWING; // 秒: つまみ上げる・(畳へこぼれたのも拾う時)・握って振る・振り出す
/** 握った手(見えない入れ物)の動き。h = 振る所、v = 放す時の速さ、ax = 手首をひねる軸。返り値 = 時刻 → { c: 真ん中, a: ひねり } */
function hand(h, v, sd) { return (t) => { const e = ss(0, .05, t) * (1 - ss(HOLD - .06, HOLD + .04, t)), f = TAU * t / (HOLD / 2), u = Math.max(0, t - HOLD) / SWING, k = (u < 1 ? u * u * (1.55 * u - .55) : 1 + (u - 1) * 3.55) * SWING / 3.55; // 振り出しは、少し引いてから前へ(u = 1 で速さ v)
  return { c: [h[0] + Math.sin(f) * .62 * e * sd + v[0] * k, h[1] + Math.sin(f * 2 + .4) * .26 * e + v[1] * k, h[2] + Math.sin(f + .9) * .28 * e + v[2] * k], a: Math.sin(f + .5) * .62 * e * sd }; }; }

/** ふちの上に引っかかって止まりかける 1 個がある投げ方か(0.12 秒より長く、ほとんど進まない) */
const hangs = (F, w) => { for (let i = 0; i < 3; i++) { let n = 0; for (let k = Math.round(OPEN / D.STEP) + 4; k < F.length; k++) { const a = F[k - 4], b = F[k], x = b[i * 7], y = b[i * 7 + 1], z = b[i * 7 + 2]; n = y > w.top - .2 && Math.abs(Math.hypot(x, z) - w.R) < .8 && Math.hypot(x - a[i * 7], y - a[i * 7 + 1], z - a[i * 7 + 2]) < .2 ? n + 1 : 0; if (n > 14) return true; } } return false; };
/** 1 投ぶんの動き。
 *  o = { vals, seed, ang = 投げる人の方角(0 = 手前、反時計回りに右へ), out = ションベン(1 個が茶碗の外へこぼれる), from = いまの姿 [{ p, q }], bowl, ok(x, z) = こぼれた 1 個が止まってよい所か }
 *  返り値 = throwDice と同じ形(f・hits・rest・dur)+ pick(つまみ上げる秒)・open(手を開く秒) */
export function plan(o) {
  const w = o.bowl || BOWL, K = w.R / 4.4, s = Math.sin(o.ang || 0), c = Math.cos(o.ang || 0), turn = (x, y, z) => [x * c + z * s, y, -x * s + z * c], out = !!o.out, ok = o.ok || (() => true), far = o.from && o.from.some((d) => Math.hypot(d.p[0], d.p[2]) > w.R) && o.from.some((d) => Math.hypot(d.p[0], d.p[2]) < w.R), away = o.from ? Math.max(...o.from.map((d) => Math.hypot(d.p[0], d.p[2]))) : 0, T = (far ? FAR : PICK) + Math.min(.2, Math.max(0, away - 6.5) * .026); // 遠くにある物は、手を伸ばすぶん長く
  // 握る並び: いまの並び(手から見た角度)の順のまま、三角に寄せる。入れ替わって、すり抜けないように
  const from = o.from || [0, 1, 2].map((i) => ({ p: turn((i - 1) * 1.2, .5, w.R + 1.6), q: D.up(o.vals[i]) })), m = [0, 1, 2].map((k) => from.reduce((a, d) => a + d.p[k], 0) / 3), an = from.map((d) => Math.atan2(d.p[2] - m[2], d.p[0] - m[0])), ord = [0, 1, 2].sort((a, b) => an[a] - an[b]), a0 = an[ord[0]], slot = []; ord.forEach((i, k) => { slot[i] = a0 + k * TAU / 3; });
  let hd = null, loose = 0; // なかなか良い投げ方が見つからない時は、止まるまでの長さと、真ん中への近さの条件を少しゆるめる(計算が長引いて、押した後に間が空かないように)
  const S = D.throwDice(o.vals, { seed: o.seed, bowl: w, grip: .85, bounce: .32, max: 3.6, tries: out ? 130 : 90, prefer: from.map((d) => d.q),
    make: (r, k) => { loose = k > (out ? 45 : 26) ? .45 : 0; const sd = r() < .5 ? -1 : 1, h = turn(-sd * (1 + r() * .7) * K, /* 向かいの人の手は、盤の奥の席の札に隠れない所で振る */ w.top + (out ? 1.75 : w.up) + r() * .25, (3.35 + r() * .35) * (1 - .58 * Math.max(0, -c)) * K), F = (out ? 1.35 + r() * .5 : 1) * Math.sqrt(K), v = out ? turn(sd * (12 + r() * 6) * F, 1 + r() * 3, -(9 + r() * 5) * F) : turn(sd * (w.go[0] + r() * 5) * F, r() * 2, -(w.go[1] + r() * 4) * F); hd = hand(h, v, sd);
      return { hd, cup: { r0: 1.22, r1: 1.42, y0: 0, h: 1.95, lid: 1e9, free: OPEN, at: (t) => { const { c: p, a } = hd(t), q = D.axis(s * .5 + c * .2, 0, c * .5 - s * .2, a), d = D.turn(q, 0, -.7, 0); return { p: [p[0] + d[0], p[1] + d[1], p[2] + d[2]], q }; } } }; },
    start: (r, i) => { const p = hd(0).c, a = slot[i]; return { p: [p[0] + Math.cos(a) * .66, p[1] - .1, p[2] + Math.sin(a) * .66], q: from[i].q.slice(), v: [0, 0, 0], w: [0, 0, 0] }; },
    fit: (B, end, run) => { if (end < OPEN + 1.05 - loose * .4 || end > OPEN + (out ? 2.4 : 2) + loose || hangs(run.F, w)) return false; let n = 0; for (const b of B) { const d = Math.hypot(b.p[0], b.p[2]); if (d > w.R) { n++; if (d < w.R + 1 || !ok(b.p[0], b.p[2])) return false; } else if (d > (2.6 + loose) * K || b.p[1] > w.y0 + 1) return false; } return n === (out ? 1 : 0); } });
  // ① つまみ上げる: 寄せながら真上へ、ふちを越えてから横へ。手の中で、目の付き方のぶんだけ回す
  const H = hd0(S), pick = [], N = Math.round(T / D.STEP), q1 = H.map((d) => d.q), top = Math.max(...H.map((d) => d.p[1])), stray = (i) => far && Math.hypot(from[i].p[0], from[i].p[2]) > w.R;
  const way = (i, t, L) => { const d = from[i], wait = far && !stray(i) ? .34 : 0, u = Math.max(0, (t - wait) / (1 - wait)), e = ss(.16 + .07 * L, 1, u), y = ss(0, .7 - .09 * L, u), g = ss(0, .55, u), a = d.p, b = H[i].p, hm = [b[0] - (H[0].p[0] + H[1].p[0] + H[2].p[0]) / 3, b[2] - (H[0].p[2] + H[1].p[2] + H[2].p[2]) / 3], sp = 1 + .42 * Math.sin(Math.PI * ss(.1, .95, u)) * (1 - wait), cx = far ? a[0] : m[0], cz = far ? a[2] : m[2], ox = a[0] - cx, oz = a[2] - cz, tx = b[0] - hm[0], tz = b[2] - hm[1];
    return { p: [cx + (tx - cx) * e + (ox + (hm[0] - ox) * g) * (far ? 1 : sp), a[1] + (b[1] - a[1]) * y + ((stray(i) ? 1.5 : 0) + L * .5) * Math.sin(Math.PI * ss(.2, .95, u)), cz + (tz - cz) * e + (oz + (hm[1] - oz) * g) * (far ? 1 : sp)], q: D.slerp(d.q, q1[i], ss(.06, .96, u)) }; };
  // 茶碗のふちに当たらない高さの道を選ぶ(低い方から)
  const clear = (L) => { for (let k = 1; k < N; k += 2) for (let i = 0; i < 3; i++) { const { p } = way(i, k / N, L), r = Math.hypot(p[0], p[2]); if (Math.abs(r - w.R) < .95 && p[1] < w.top + .75) return false; } return true; };
  let L = 0; while (L < 4 && !clear(L)) L++;
  for (let k = 0; k < N; k++) pick.push(from.map((d, i) => way(i, k / N, L)));
  const R = Object.assign({}, S, { f: pick.concat(S.f), dur: S.dur + N * D.STEP, hits: S.hits.map((h) => ({ ...h, t: h.t + N * D.STEP, hand: h.t < OPEN })).filter((h) => h.kind !== 'cup'), pick: N * D.STEP, open: N * D.STEP + OPEN }); return R;
}
const hd0 = (S) => S.f[0];
/** 始まりに、台の上へ 3 個を軽く放る(茶碗に当たらない所)。to = 3 個の真ん中が止まる所 [x, z]、dir = 来る方の向き(長さ 1)。平らな所なので、止まった所が to になるように、全体をずらす */
export function lay({ vals, seed = 3, to, dir: [dx, dz] }) {
  const S = D.throwDice(vals, { seed, grip: .5, bounce: .28, max: 2, tries: 40, start: (r, i) => { const a = i * TAU / 3 + r(), v = 24 + r() * 7; return { p: [Math.cos(a) * .72, 1.5 + r() * .3, Math.sin(a) * .72], q: D.mul(D.axis(0, 1, 0, r() * 6), D.axis(r() - .5, r() - .5, r() - .5, .5)), v: [-dx * v, 1, -dz * v], w: [-dz * v * .7, (r() - .5) * 5, dx * v * .7], t0: 0 }; },
    fit: (B, end) => { const x = (B[0].p[0] + B[1].p[0] + B[2].p[0]) / 3, z = (B[0].p[2] + B[1].p[2] + B[2].p[2]) / 3; return end < 1.3 && Math.hypot(x, z) > 4 && B.every((b, i) => Math.hypot(b.p[0] - x, b.p[2] - z) < 1.35 && B.every((c, k) => k === i || Math.hypot(b.p[0] - c.p[0], b.p[2] - c.p[2]) > 1.2)); } });
  const R = S.rest, ox = to[0] - (R[0].p[0] + R[1].p[0] + R[2].p[0]) / 3, oz = to[1] - (R[0].p[2] + R[1].p[2] + R[2].p[2]) / 3, mv = (d) => ({ ...d, p: [d.p[0] + ox, d.p[1], d.p[2] + oz] }); return { ...S, f: S.f.map((f) => f.map(mv)), rest: R.map(mv) };
}
/** lay の時刻 x(秒)の姿。x < 0 は、手から放られて飛んで来る所(画面の外から) */
export function laying(S, i, x) { if (x >= 0) return D.pose(S, i, x); const a = S.f[0][i], b = S.f[1][i], k = x / D.STEP; return { p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k - 95 * x * x, a.p[2] + (b.p[2] - a.p[2]) * k], q: a.q }; }
/** もう一度: 前の対局の 3 個(茶碗の中・こぼれた物)を、指で寄せてつまみ上げ、茶碗のふちを越えて、次に放る人の手へ引き取る(画面の外まで)。S = 次に放る動き(lay)。返り値 = { dur: 秒, at(i, x) } */
export function takeUp(from, S, [dx, dz], w = BOWL) {
  const R = from.map((d) => Math.hypot(d.p[0], d.p[2])), far = R.some((r) => r > w.R) && R.some((r) => r < w.R), m = [0, 2].map((k) => from.reduce((a, d) => a + d.p[k], 0) / 3), an = from.map((d) => Math.atan2(d.p[2] - m[1], d.p[0] - m[0])), ord = [0, 1, 2].sort((a, b) => an[a] - an[b]), slot = []; ord.forEach((i, k) => { slot[i] = an[ord[0]] + k * TAU / 3; });
  const e0 = [0, 1, 2].map((i) => laying(S, i, -.13).p), C = [(e0[0][0] + e0[1][0] + e0[2][0]) / 3 + dx * 2.5, w.top + 1.5, (e0[0][2] + e0[1][2] + e0[2][2]) / 3 + dz * 2.5], dur = (far ? .74 : .64) + Math.max(0, Math.max(...from.map((d) => Math.hypot(d.p[0] - C[0], d.p[2] - C[2]))) - 9) * .034;
  const at = (i, u, L) => { const a = from[i].p, wait = far && R[i] < w.R ? .24 : 0, v = Math.max(0, (u - wait) / (1 - wait)), g = ss(0, .42, v), e = ss(.24 + .05 * L, 1.12, v) / ss(.24 + .05 * L, 1.12, 1), y = ss(0, .52 - .05 * L, v), cx = far ? a[0] : m[0], cz = far ? a[2] : m[1], hx = Math.cos(slot[i]) * .66, hz = Math.sin(slot[i]) * .66; return { p: [cx + (C[0] - cx) * e + (a[0] - cx) + (hx - a[0] + cx) * g, a[1] + (C[1] - a[1]) * y + L * .4 * Math.sin(Math.PI * ss(.2, .95, v)), cz + (C[2] - cz) * e + (a[2] - cz) + (hz - a[2] + cz) * g], q: D.slerp(from[i].q, S.f[0][i].q, ss(.1, 1, v)) }; };
  let L = 0; const clear = () => { for (let k = 1; k < 60; k++) for (let i = 0; i < 3; i++) { const { p } = at(i, k / 60, L), r = Math.hypot(p[0], p[2]); if (Math.abs(r - w.R) < .9 && p[1] < w.top + .7) return false; } return true; }; while (L < 5 && !clear()) L++;
  return { dur, at: (i, x) => at(i, Math.min(1, x / dur), L) };
}
/** チップを押して進ませる道。茶碗と精算の札をよけて、まわりを近い方から回る。a・b = [x, z]、lim = 回る輪の半幅と半奥行き、dice = こぼれたサイコロ(当たるなら反対から回る)。返り値 = 0〜1 → [x, z] */
export function around(a, b, lim, dice = []) {
  const pol = ([x, z]) => [Math.atan2(x / lim[0], z / lim[1]), Math.hypot(x / lim[0], z / lim[1])], [ta, ra] = pol(a), [tb, rb] = pol(b); let d = tb - ta; while (d > Math.PI) d -= TAU; while (d <= -Math.PI) d += TAU;
  const way = (d) => { const n = Math.min(1, Math.abs(d) / 1.1); return (u) => { const t = ta + d * u, m = ra + (rb - ra) * u, r = m + (1 - m) * Math.sin(Math.PI * u) ** .7 * n; return [Math.sin(t) * r * lim[0], Math.cos(t) * r * lim[1]]; }; }, gap = (f) => { let m = 9; for (let i = 1; i < 24; i++) { const [x, z] = f(i / 24); for (const q of dice) m = Math.min(m, Math.hypot(x - q[0], z - q[1])); } return m; };
  const f = way(d); if (!dice.length || gap(f) > 1.7) return f; const g = way(d > 0 ? d - TAU : d + TAU); return gap(g) > gap(f) ? g : f;
}
/** 押し出しの進み方: すっと出て、だんだんゆるんで止まる */
export const shove = (u) => (1 - Math.cos(Math.PI * Math.pow(u, .78))) / 2;
