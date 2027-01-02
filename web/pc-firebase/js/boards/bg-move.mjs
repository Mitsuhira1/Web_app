/* バックギャモンの動きの計算(2027-01-02)。立体の盤(t3-backgammon.mjs)と平らな盤(fix2.js)で共通。画面を使わないので、node でも試せる。
 * 駒は 1 ポイントの幅 = 1、フェルトの面が y = 0。サイコロは 1 辺 = 1(盤の長さの DS 倍)で、原点はその人の側の盤の真ん中。 */
import * as D from './dice-sim.mjs';
import { palm, ss } from './dice-hand.mjs';
export const DS = .74, R = .445, H = .22, ROW = .9; // サイコロの大きさ・駒の半径と厚さ・列の間
const LANE = .95, turnY = (q) => 2 * Math.atan2(q[1], q[3]), ext = (yaw) => .5 * (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw))); // 奥と手前の駒の山の間(5 枚ずつ並んでも空いている幅の半分)
const flat = (b) => { const t = D.top(b.q).v, q = D.mul(b.q, D.back(D.up(t))); return turnY(q); };
/** 止まる所をそろえるずらし方: 2 個の真ん中を、帯の真ん中へ */
const centre = (l, sg) => { const x = l.map((b) => b.p[0]), z = l.map((b) => b.p[2]); return [sg * .15 - (Math.min(...x) + Math.max(...x)) / 2, -(Math.min(...z) + Math.max(...z)) / 2]; };
/** 2 個振る: 拾って手の中で振り、自分の側の盤の真ん中の帯に沿って投げる。駒の山・仕切りに当たらず、帯の中に並んで止まる投げ方を選ぶ。
 *  from = いまの姿 2 つ、seat = 0(手前・右の盤)か 1(奥・左の盤)、blocks = 駒の山 [{ x, z, top }](この原点から、サイコロの長さ)、pick = 拾う秒、half = 自分の側の盤の幅の半分、edge = 手とサイコロが出てよい所(平らな盤は、絵の枠で切れないように狭くする) */
export function roll(vals, { from, seat = 0, seed = 1, blocks = [], pick = .26, half = 4.05, edge = 9 }) {
  const sg = seat ? -1 : 1, twin = vals[0] === vals[1], side = twin ? half - 2.1 : half - .85, near = blocks.filter((b) => Math.abs(b.z) < 4.6);
  return palm(vals, { seed, from, axis: [0, 0, 1], pick, hold: .22, n: 1, swing: .13, shift: (r) => centre(r, sg),
    aim: (r, k) => { const sd = r() < .5 ? -1 : 1, w = Math.max(0, 1 - k / 50); return { h: [sg * 2.7, 2.9 + r() * .2, sg * (.5 + r() * .5) * w], v: [-sg * (10.5 + r() * 3.5) * (edge < 9 ? .8 : 1), -1 - r() * 2, -sg * (1.5 + r() * 2.5) * w], sd, wide: .2 + .5 * w }; }, // 駒の山が高くて通れない時は、だんだん帯に沿ってまっすぐ投げる
    sim: { max: 2, tries: 160, bounce: .4, grip: .55, g: 175 },
    fit: (B, e, run, o) => {
      if (e < .4 || e > 1) return false; const m = centre(B, sg); for (const b of B) { const x = ext(flat(b)); if (Math.abs(b.p[2] + m[1]) + x > LANE || Math.abs(b.p[0] + m[0]) + x > side + .7) return false; } if (Math.hypot(B[0].p[0] - B[1].p[0], B[0].p[2] - B[1].p[2]) < 1.3) return false;
      if (edge < 9) for (let k = 0; k <= o; k += 5) for (const j of [0, 7]) if (Math.abs(run.F[k][j] + m[0]) > edge) return false;
      for (let k = o; k < run.F.length; k += 2) for (let i = 0; i < 2; i++) { const f = run.F[k], j = i * 7, x = f[j] + m[0], y = f[j + 1], z = f[j + 2] + m[1]; if (y > 2.4) continue; if (y < 1.2 && Math.abs(x) > half - .72) return false; const a = f[j + 3], b = f[j + 4], c = f[j + 5], w = f[j + 6], low = y - .47 * (Math.abs(2 * (a * b + c * w)) + Math.abs(1 - 2 * (a * a + c * c)) + Math.abs(2 * (b * c - a * w))); for (const q of near) if (low < q.top && (x - q.x) ** 2 + (z - q.z) ** 2 < 1.7) return false; }
      return true; } });
}
/** ぞろ目: 4 回動かすので、同じ目のサイコロを両わきに 1 個ずつそえる。返り値 = そえる 2 個の場所と向き */
export function twins(rest, seed = 1) { const r = D.rng(seed * 7 + 3), x = rest.map((d) => d.p[0]), a = Math.min(...x) - 1.3, b = Math.max(...x) + 1.3; return [a, b].map((v) => ({ p: [v, .5, (r() - .5) * .3], yaw: (r() - .5) * .5 })); }

/** 駒を運ぶ: 上からつまんで上げ、横へ運び、列の手前に下ろして、指で押して列へ寄せる。a・b = [x, y, z]、o = { lift, gap: 手前に下ろすずれ [x, z] }。返り値 = [x, y, z, 傾き] */
export const SLIDE = .8;
export function carry(u, a, b, { lift = .9, gap = [0, 0] } = {}) {
  if (u >= 1) return [b[0], b[1], b[2], 0]; const S = gap[0] || gap[1] ? SLIDE : .95, m = [b[0] + gap[0], b[1], b[2] + gap[1]], top = Math.max(a[1], b[1]) + lift, v = u / S; if (u >= S) { const k = (u - S) / (1 - S), e = 1 - (1 - k) ** 1.5; return [m[0] + (b[0] - m[0]) * e, b[1], m[2] + (b[2] - m[2]) * e, 0]; }
  const e = ss(.1, .9, v), y = v < .36 ? a[1] + (top - a[1]) * (1 - (1 - v / .36) ** 2.2) : v < .52 ? top : top + (b[1] - top) * ss(0, 1, (v - .52) / .48); return [a[0] + (m[0] - a[0]) * e, y, a[2] + (m[2] - a[2]) * e, Math.sin(Math.PI * 2 * ss(.05, .9, v)) * .1];
}
/** 盤の面をすべらせる(近くて、間に何も無い時) */
export function slide(u, a, b) { const e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2 * (1 - .25 * (u - .5)); return u >= 1 ? [...b, 0] : [a[0] + (b[0] - a[0]) * e, a[1], a[2] + (b[2] - a[2]) * e, 0]; }
/** すべらせて通れるか: others = ほかの駒 [x, z]… */
export function clear(a, b, others) { const dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz || 1e-9; for (const [x, z] of others) { const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l)); if (Math.hypot(a[0] + dx * u - x, a[2] + dz * u - z) < R * 2 - .012) return false; } return true; }
/** 始めに並べる: 重ねた n 枚を縁の側へ置き、中央へ引きながら 1 枚ずつ残していく。j 枚目(下から)の、t ミリ秒の姿。rail = 一番端の列の z、sg = 中央へ向かう向き */
export const LAND = 340, STEP = 76, setLen = (n) => LAND + (n - 1) * STEP;
export function lay(t, j, x, rail, sg) {
  if (t < LAND) { const u = Math.max(0, t / LAND), e = 1 - (1 - u) ** 2.2, d = ss(.3, 1, u); return [x, j * H + 1.7 * (1 - d), rail - sg * 4.4 * (1 - e)]; }
  const s = (t - LAND) / STEP, n = Math.min(j, Math.floor(s)), u = n < j ? s - n : 0, e = 1 - (1 - u) ** 2; return [x, (j - n) * H - (n < j ? H * ss(.78, 1, u) : 0), rail + sg * ROW * (n + e)];
}
globalThis.BGMOVE = { DS, R, H, ROW, roll, twins, carry, slide, clear, lay, setLen, LAND, STEP, SLIDE };
/** もう一度: 二人が自分の駒を 1 枚ずつ拾って、始めの場所へ戻す。from・to = [{ id, s: 側, pile: 列, k: 何枚目, p: [x, z] }](動かす駒と、まだ空いている場所。数は側ごとに同じ)。
 *  山の上の駒から取り、下の段から置く。相手の駒が残っている列へは、どくのを待って置く。返り値 = { list: [{ f, t, at, dur }], end }(ミリ秒) */
export function regather(from, to) {
  const list = [], dist = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]);
  for (const s of [0, 1]) {
    const F = from.filter((x) => x.s === s), G = to.filter((x) => x.s === s), way = (f) => to.some((x) => x.s !== s && x.pile === f.pile), shut = (g) => from.some((x) => x.s !== s && x.pile === g.pile);
    for (let j = 0; F.length && G.length; j++) { let best = null; for (const f of F) { if (F.some((x) => x.pile === f.pile && x.k > f.k)) continue; for (const g of G) { if (G.some((x) => x.pile === g.pile && x.k < g.k)) continue; const c = dist(f, g) - (way(f) ? 60 : 0) + (shut(g) ? 30 : 0); if (!best || c < best.c) best = { c, f, g }; } } F.splice(F.indexOf(best.f), 1); G.splice(G.indexOf(best.g), 1); list.push({ f: best.f, t: best.g, at: j * 72 + s * 36, dur: 400 + dist(best.f, best.g) * 20 }); }
  }
  // 取る順と間はそのままで、着く時刻だけを合わせる(早く着く駒は、手に持ったまま待つぶん ゆっくり運ぶ): 相手の駒がどいてから・下の駒が着いてから
  for (const m of list) m.e = m.at + m.dur; for (let n = 0; n < 8; n++) for (const m of list) for (const o of list) { if (o.f.s !== m.f.s && o.f.pile === m.t.pile) m.e = Math.max(m.e, o.at + 210); if (o.t.pile === m.t.pile && o.t.k === m.t.k - 1) m.e = Math.max(m.e, o.e + 45); }
  for (const m of list) m.dur = m.e - m.at;
  return { list, end: Math.max(0, ...list.map((m) => m.at + m.dur)) };
}
