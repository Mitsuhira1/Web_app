/* 平らな盤のバックギャモンの動き(2027-01-02)。立体の盤と同じ運び方・同じサイコロの計算(bg-move.mjs)を、真上から見た形で見せる。fix2.js の backgammon() から使う。
 * 長さは盤の絵の単位(1 ポイントの幅 = 13、駒の直径 = ROW)。時間はミリ秒(速さ 1 の時)。 */
import * as B from './bg-move.mjs';
import * as D from './dice-sim.mjs';
import { carry, nudge, chain } from './flat-move.mjs';
export const DS = 11, ROW = 11.2, K = ROW / B.ROW; // サイコロの 1 辺・列の間・立体の盤の 1 を何倍にするか
/** 1 手。old・now = 駒の名前(p列-番・b側-番・o側-番)→ [x, y, 側]、mid = 盤の奥と手前の真ん中、bar = 真ん中の仕切りの x、tilt = 溝へ立てる時につぶす向き(x か y)、wood(強さ, 高さ, ms)。
 *  返り値 = { list, end, land(駒が着く時)}。溝へ入れる駒は、絵の「gh」(上から見た駒)で運び、着いたら溝の駒に替わる */
export function move({ old, now, mid, bar, undo, last, tilt = 'y', wood }) {
  const list = [], lost = [[], []], got = [[], []], diff = (a, b, o) => { for (const [id, p] of a) { const q = b.get(id); if (!q || q[2] !== p[2]) o[p[2]].push(id); } }; diff(old, now, lost); diff(now, old, got); let end = 0, land = 0; const put = (id, t0, t1, at, o) => { list.push(Object.assign({ id, t0, t1, at }, o)); end = Math.max(end, t1); };
  const s = got[0].length && got[0][0][0] !== 'b' ? 0 : 1, one = !undo && got[s].length === 1 && lost[s].length === 1 && got[1 - s].length < 2 && got[1 - s].every((id) => id[0] === 'b'), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / K;
  const off = (id, a, b, d, t0 = 0) => { const sq = (u) => { const k = Math.max(0, Math.min(1, (u - .5) / .38)), f = 1 - .73 * k * k * (3 - 2 * k); return tilt === 'x' ? [f, 1] : [1, f]; }, go = carry(t0, d, a, b, K * 1.1); put('gh', t0, t0 + d, (t) => [...go(t), ...sq((t - t0) / d)], { show: 1 }); put(id, t0 + d, t0 + d + 1, () => b, { hide: 1 }); };
  if (one) {
    const f = lost[s][0], g = got[s][0], a = old.get(f), b = now.get(g), sg = b[1] < mid ? 1 : -1, still = [...now].filter(([id]) => id !== g && id !== got[1 - s][0] && id[0] === 'p').map(([, p]) => p), u3 = (p) => [(p[0] - bar) / K, 0, (p[1] - mid) / K], n = +g.split('-')[1];
    /** a から m まで運んで、gap だけ手前に下ろして寄せる */
    const run = (m, gap, k = 1) => { const L = far(a, m), push = f[0] === 'p' && (a[0] - bar) * (m[0] - bar) > 0 && L < 2.9 && B.clear(u3(a), u3(m), still.map((p) => [(p[0] - bar) / K, (p[1] - mid) / K])); if (push) { const d = 190 + L * 62; return { d, l: [{ t0: 0, at: nudge(0, d, a, m) }] }; } const d = (390 + L * 25) * k, e = [m[0], m[1] + sg * gap * K], c = d * B.SLIDE; wood(gap ? .3 : .7, .9, gap ? c : d); return gap ? { d, l: [{ t0: 0, at: carry(0, c, a, e, K * .9) }, { t0: c, at: nudge(c, d - c, e, m) }] } : { d, l: [{ t0: 0, at: carry(0, d, a, m, K * .9) }] }; };
    if (got[1 - s].length) { const h = got[1 - s][0], c = old.get(lost[1 - s][0]), z = now.get(h), m = [b[0], b[1] + sg * ROW], r = run(m, .34), at = r.d, d = 430 + far(c, z) * 24; wood(.9, 1, at); r.l.push({ t0: at + 210, at: nudge(at + 210, 170, m, b) }); land = at + 380; put(g, 0, land, chain(r.l)); wood(.4, 1.1, land); put(h, at + 40, at + 40 + d, carry(at + 40, d, c, z, K * 1.1)); wood(.6, .9, at + 40 + d); }
    else if (g[0] === 'o') { land = (430 + far(a, b) * 25) * (last ? 1.5 : 1); off(g, a, b, land); wood(last ? 1 : .8, last ? .9 : 1.05, land); }
    else { const low = n < 5, r = run(b, low ? (n ? .3 : .16) : 0); land = r.d; put(g, 0, land, chain(r.l)); if (low) wood(n ? .8 : .45, 1.05, land); }
  } else for (const k of [0, 1]) got[k].forEach((id, j) => { const a = old.get(lost[k][j]), b = now.get(id); if (!a) return; const d = 340 + far(a, b) * 24, t0 = j * 40; if (id[0] === 'o') { if (!list.some((x) => x.id === 'gh')) off(id, a, b, d, t0); } else put(id, t0, t0 + d, carry(t0, d, a, b, K * .9)); land = Math.max(land, t0 + d); if (!j) wood(.6, .96, t0 + d); });
  // 6 枚目から間が詰まる列は、駒が来る・出るのに合わせて寄せる
  const into = one ? got[s][0].split('-')[0] : ''; for (const [id, b] of now) { const a = old.get(id); if (!a || a[2] !== b[2] || Math.hypot(a[0] - b[0], a[1] - b[1]) < .05) continue; const t0 = id.split('-')[0] === into ? Math.max(0, land - 260) : 120; put(id, t0, t0 + 200, nudge(t0, 200, a, b)); }
  return { list, end, land };
}
/** 始まり: 二人が自分の駒を重ねて持って来て、縁から 1 枚ずつ並べる */
export function deal({ now, mid, t0, wood }) {
  const list = [], ord = [0, 0], g = new Map(); let end = t0; for (const [id, p] of now) { if (id[0] !== 'p') continue; const c = id.split('-')[0]; if (!g.has(c)) g.set(c, []); g.get(c).push([id, p]); }
  for (const [, l] of [...g].sort((a, b) => +a[0].slice(1) - +b[0].slice(1))) { const s = l[0][1][2], at = t0 + ord[s]++ * 150 + s * 40, [x, y] = l[0][1], sg = y < mid ? 1 : -1, len = B.setLen(l.length); l.forEach(([id], j) => list.push({ id, t0: at, t1: at + len, hide: 1, at: (t) => { const r = B.lay(t - at, j, 0, 0, sg); return [x, y + r[2] * K, r[1] * K]; } })); end = Math.max(end, at + len); for (let k = 0; k < l.length; k++) wood(k ? .3 : .5, k ? 1.1 + (k % 3) * .04 : .95, at + B.LAND + k * B.STEP - 6); }
  return { list, end };
}
/** もう一度: 二人が自分の駒を拾って、始めの場所へ戻す。溝の駒は、立っている姿(plates = その場所)から起こして運ぶ */
export function again({ old, now, mid, t0, tilt = 'y', wood }) {
  const list = [], plates = [], Q = (m, o) => [...m].filter(([id, p]) => { const q = o.get(id); return !q || q[2] !== p[2]; }).map(([id, p]) => ({ id, s: p[2], pile: id.split('-')[0], k: +id.split('-')[1], p: [p[0] / K, p[1] / K] })), r = B.regather(Q(old, now), Q(now, old));
  r.list.forEach((m, j) => { const a = old.get(m.f.id), b = now.get(m.t.id), at = t0 + m.at, d = m.dur, out = m.f.id[0] === 'o', sg = b[1] < mid ? 1 : -1, e = [b[0], b[1] + sg * .16 * K], c = d * B.SLIDE, go = chain([{ t0: 0, at: carry(at, c, a, e, K * (out ? 1.3 : .9)) }, { t0: at + c, at: nudge(at + c, d - c, e, b) }]);
    const up = (t) => { const k = Math.max(0, Math.min(1, ((t - at) / d - .1) / .35)), f = .27 + .73 * k * k * (3 - 2 * k); return tilt === 'x' ? [f, 1] : [1, f]; };
    list.push({ id: m.t.id, t0: at, t1: at + d, hide: out ? 1 : 0, at: out ? (t) => [...go(t).slice(0, 3), 1, ...up(t)] : go }); if (out) { plates.push([m.f.id, a]); list.push({ id: 'x' + m.f.id, t0: 0, t1: at, show: 1, at: () => a }); } wood(m.t.k ? .32 : .45, 1.02 + (j % 4) * .03, at + d); });
  return { list, end: t0 + r.end, plates };
}
/** サイコロの置き方(まだ振っていない時・続きから)。1 辺 = 1、真ん中が原点 */
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const still = (v, seed) => v.map((x, k) => { const yaw = (rnd(seed + k + 3) - .5) * .7; return { p: [(k ? 1 : -1) * .82 + (rnd(seed + k) - .5) * .2, .5, (rnd(seed + k + 7) - .5) * .16], q: D.mul(D.axis(0, 1, 0, yaw), D.up(x)), yaw }; });
/** 振る。cx = その人の側の真ん中、blocks = 駒 [[x, y]…](盤の絵の単位)、turn = 盤を回して置いている角度(縦持ち)。FLATDICE.plan に渡す sim と、止まった姿 rest を返す */
export function roll(vals, { from, seat, seed, men, cx, mid, turn = 0, pick = .26 }) {
  const S = B.roll(vals, { from, seat, seed, pick, half: 39 / DS, edge: 3.5, blocks: men.map(([x, y]) => ({ x: (x - cx) / DS, z: (y - mid) / DS, top: .24 })) }), c = Math.cos(turn), s = Math.sin(turn), Q = D.axis(0, 1, 0, turn);
  return { rest: S.rest, sim: { dur: S.dur, hits: S.hits.filter((h) => !h.hand || h.k > .25), at: (i, t) => { const o = D.pose(S, i, t), e = S.rest[i], x = o.p[0] - e.p[0], z = o.p[2] - e.p[2]; return { p: [x * c + z * s, o.p[1], -x * s + z * c], q: turn ? D.mul(Q, o.q) : o.q }; } } };
}
/** 始まりに、盤の外(自分の側)から放る時の、手の中の姿 */
export const hand = (vals, seat) => vals.map((v, k) => ({ p: [(k ? 1 : -1) * .5 * (seat ? -1 : 1), 3.4, (seat ? -1 : 1) * 9], q: D.up(v) }));
export const twins = (rest, v, seed) => B.twins(rest, seed).map((d) => ({ p: d.p, q: D.mul(D.axis(0, 1, 0, d.yaw), D.up(v)), yaw: d.yaw }));
globalThis.FLATBG = { DS, ROW, K, move, deal, again, still, roll, hand, twins };
