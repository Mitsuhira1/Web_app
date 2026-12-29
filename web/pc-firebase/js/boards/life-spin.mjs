/* 人生すごろくのルーレットの回り方(2026-12-29)。盤(ルーレット)と、はじき板(しなる板)を 1/480 秒ずつ計算する。
 * 位置 s は「マス 10 個で 1 周」の数え方。整数の所に釘があり、floor(s) が、はじき板の指すマス。
 *  - 盤は、軸のこすれと空気で遅くなる。釘は、はじき板を曲げる分だけ力を使う(越えるたびに少し遅くなる)
 *  - 力が足りなくなると、最後の釘を越えられず、はじき板に押し戻されて揺れてから止まる
 * 出る数は規則(core)が決めている。ここでは、その数で止まる弾き方(初めの速さ)を、計算した中から選ぶだけ。途中で動きを曲げない。 */
const DT = 1 / 480, W = .3, K = .92, C = 2.1, PIN = 5.2, FREQ = 2 * Math.PI * 13, DAMP = 15; // はじき板に触れている幅・空気・軸のこすれ・しなる強さ・板の震えの速さと弱まり方
export const STEP = 1 / 120; // 記録の間隔(秒)
/** 位置 s0 から速さ v0(マス/秒)で弾いた時の動き。{ s: 位置の列, f: はじき板の曲がりの列, dur: 秒, back: 押し戻された } */
export function roll(s0, v0, maxT = 7) {
  let s = s0, v = 0, f = 0, fv = 0, t = 0, push = .11, back = false, rest = 0; const S = [s], F = [f]; let q = 0;
  while (t < maxT) {
    if (t < push) v += v0 / push * DT; // 手で押している間
    const p = s - Math.floor(s); let touch = 0; if (v >= 0 ? p > 1 - W : p > 1 - W && f > 0) touch = (p - 1 + W) / W; else if (v < 0 && p < W * .5) touch = -(1 - p / (W * .5));
    if (touch > 0 && f < touch) { f = touch; fv = Math.max(0, v / W); v -= PIN * touch * DT; } else if (touch < 0) { f = touch; fv = 0; v -= PIN * touch * DT; } else { fv += (-FREQ * FREQ * f - DAMP * 2 * fv) * DT; f += fv * DT; }
    if (t >= push) { const d = (Math.abs(v) * K + C) * DT; const u = Math.abs(v) <= d && Math.abs(touch) * PIN < C ? 0 : v - Math.sign(v) * d; v = u; if (v < -.02) back = true; }
    s += v * DT; t += DT; if (++q % 4 === 0) { S.push(s); F.push(f); } rest = Math.abs(v) < .05 ? rest + DT : 0; if (rest > .14 && t > .5) break;
  }
  return { s: S, f: F, dur: (S.length - 1) * STEP, back };
}
/** 数 n(1〜10)で止まる弾き方を選ぶ。long = 自分の番(ゆっくり見せる)。rnd = 0〜1 の乱数を返す */
export function choose(from, n, { long = true, rnd = Math.random } = {}) {
  const L = [], a = long ? 33 : 24, b = long ? 46 : 34; for (let v = a + rnd() * .1; v < b; v += .11) { const r = roll(from, v), e = r.s[r.s.length - 1], p = e - Math.floor(e); if (((Math.floor(e) % 10) + 10) % 10 === n - 1 && p > .08 && p < .93) L.push(r); }
  if (!L.length) return roll(from, a);
  // 最後の釘に押し戻される止まり方は、たまに(20 回に 1 回ほど)。毎回だと不自然(2026-12-29 ユーザー)
  const F = L.filter((r) => !r.back), B = L.filter((r) => r.back), M = !F.length || (B.length && rnd() < .12) ? B : F; return M[Math.floor(rnd() * M.length) % M.length];
}
/** 時刻 t(秒)の位置・速さ・はじき板 */
export function at(r, t) { const x = Math.max(0, Math.min(r.s.length - 1.0001, t / STEP)), i = Math.floor(x), u = x - i, a = r.s[i], b = r.s[i + 1]; return { s: a + (b - a) * u, v: (b - a) / STEP, f: r.f[i] + (r.f[i + 1] - r.f[i]) * u }; }
