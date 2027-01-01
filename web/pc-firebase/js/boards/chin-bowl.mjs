/* 茶碗の形と、茶碗へ投げ入れるサイコロの計算(チンチロリン)。長さの単位はサイコロの 1 辺 = 1、畳の面が y = 0。画面を使わないので、node でも試せる */
import * as D from './dice-sim.mjs';
const Y0 = .62, R0 = 1.75, R = 4.4, TOP = 3.55, TH = .13, H = TOP - TH - Y0;
/** 内側の高さと傾き: 底は平らで、口へ向けてだんだん立ち上がる */
export const inner = (r) => { const u = Math.max(0, (r - R0) / (R - R0)), a = .62, b = .38; return [Y0 + H * (a * u ** 2 + b * u ** 6), H * (2 * a * u + 6 * b * u ** 5) / (R - R0)]; };
/** 外側の半径: 内側の形から厚みだけ外 */
export const outer = (y) => { const v = Math.max(0, Math.min(1, (y - .3) / (TOP - .3))); return 1.9 + (R + TH - 1.9) * Math.pow(v, .46); };
export const BOWL = { f: inner, ro: outer, R, top: TOP, th: TH, y0: Y0, mu: .09 };
/** a = 投げる人の方角(0 = 手前、反時計回りに右へ)。out = 3 個目が茶碗の外へこぼれる(ションベン) */
export function toss(vals, seed, a, out, box = { x: 9.4, z: 5.6 }) {
  const s = Math.sin(a), c = Math.cos(a), turn = (x, y, z) => [x * c + z * s, y, -x * s + z * c];
  return D.throwDice(vals, { seed, bowl: BOWL, grip: .85, bounce: .3, max: 4.4, tries: out ? 120 : 24, start: (r, i) => {
    const sd = r() < .5 ? -1 : 1, x = (i - 1) * .95 + (r() - .5) * .2, p = turn(x, 5.6 + (i % 2) * .5 + r() * .3, 3.3 + (i === 1 ? .5 : 0)), w = [(r() - .5) * 30 - 14, (r() - .5) * 16, (r() - .5) * 30], q = D.mul(D.axis(r() - .5, r() - .5, r() - .5, r() * 6), D.axis(1, 0, 0, r() * 6)); let v = [sd * (13 + r() * 6) - x * 2, r() * 2, -9 - r() * 6];
    if (out && i === 2) { const k = (r() < .5 ? -1 : 1) * (1.2 + r() * .7), f = .32, tx = Math.sin(k) * (R + .5), tz = Math.cos(k) * (R + .5); v = [(tx - x) / f, 23 + r() * 2, (tz - 3.3) / f]; }
    return { p, q, v: turn(...v), w, t0: 0 }; },
  fit: (B, end) => end > .9 && end < (out ? 2.8 : 2.3) && B.every((b, i) => { const d = Math.hypot(b.p[0], b.p[2]); return out && i === 2 ? d > R + 1 && Math.abs(b.p[0]) < box.x && Math.abs(b.p[2]) < box.z : d < 2.6; }) });
}
