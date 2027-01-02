/* 平らな盤のサイコロ(2027-01-02)。立体が使えない時(?no3d)も、サイコロは投げ込まれて転がり、そのまま止まる。前は目の絵を 70 ミリ秒ごとに差し替えていた。
 * 動きは dice-sim.mjs(1 個ずつ、床だけ)。盤に描いてある所・向きでちょうど止まるように、動き全体をずらして回しておく。真上から見た見える面だけを描く(1 個につき 3 面まで)。
 * 使い方: plan(key, { vals, from, … }) で始め、盤を描くたびに attach(key, els) で重ねる(盤を作り直しても途中から続く) */
import * as D from './dice-sim.mjs';
const PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const LOOK = { html: { off: .243, r: .097, one: .145, round: .18 }, svg: { off: .27, r: .085, one: .13, round: .2 } }, N = 128, faces = {};
/** 面の絵(盤の絵と同じ目の大きさ・場所) */
function face(v, look) { const k = look + v; if (faces[k]) return faces[k]; const L = LOOK[look], c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), a = g.createLinearGradient(0, 0, 0, N); a.addColorStop(0, '#FFFDF5'); a.addColorStop(1, '#ECE4CF'); g.fillStyle = a; g.beginPath(); g.roundRect(1, 1, N - 2, N - 2, N * L.round); g.fill(); g.lineWidth = 2.4; g.strokeStyle = '#B9AC8C'; g.stroke(); g.fillStyle = v === 1 ? '#C8362E' : '#15151A'; for (const [x, y] of PIP[v]) { g.beginPath(); g.arc(N / 2 + x * L.off * N, N / 2 + y * L.off * N, N * (v === 1 ? L.one : L.r), 0, 7); g.fill(); } return (faces[k] = c); }
// 面ごとの、目の絵の右・下の向き(up(v) で上に向けた時に、絵がまっすぐになる)
const AX = [null, ...[1, 2, 3, 4, 5, 6].map((v) => { const q = D.back(D.up(v)); return { n: D.turn(q, 0, 1, 0), a: D.turn(q, 1, 0, 0), b: D.turn(q, 0, 0, 1) }; })];
function shade() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.shadowColor = '#000'; g.shadowBlur = 11; g.shadowOffsetX = 100; g.fillStyle = '#000'; g.beginPath(); g.roundRect(-84, 16, 32, 32, 7); g.fill(); return c; }
let SH = null;
/** 1 個描く。x, z = 場所(1 辺 = 1)、y = 高さ */
function draw(g, p, q, s, look, X, Y, dpr) {
  SH = SH || shade(); const h = Math.max(0, p[1] - .5), k = s * (1 + h * .05), cx = X + p[0] * s, cy = Y + p[2] * s - h * s * .16, w = s * 2 * (1 + h * .22);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = .42 / (1 + h * .9); g.drawImage(SH, X + p[0] * s - w / 2 + h * s * .1, Y + p[2] * s - w / 2 + s * .1 + h * s * .24, w, w);
  for (let v = 1; v < 7; v++) { const f = AX[v], n = D.turn(q, ...f.n); if (n[1] < .02) continue; const a = D.turn(q, ...f.a), b = D.turn(q, ...f.b), lx = cx + n[0] * .5 * k, ly = cy + n[2] * .5 * k, m = (z) => g.setTransform(a[0] * k * z * dpr, a[2] * k * z * dpr, b[0] * k * z * dpr, b[2] * k * z * dpr, lx * dpr, ly * dpr);
    g.globalAlpha = 1; m(1); g.fillStyle = '#d8ccae'; g.beginPath(); g.roundRect(-.5, -.5, 1, 1, .1); g.fill(); g.drawImage(face(v, look), -.5, -.5, 1, 1); const d = (1 - n[1]) * (.34 + n[2] * .2); if (d > .01) { g.globalAlpha = d; g.fillStyle = '#3a2c16'; g.beginPath(); g.roundRect(-.5, -.5, 1, 1, .17); g.fill(); } }
  g.globalAlpha = 1;
}
/** v の目で止まる 1 個の動き。from = 来る方の向き(画面の右が 0、下が π/2)。終わりが (0, 0) で、盤の絵と同じ向きになるように、全体を回してずらす */
function path(v, from, seed, wide) {
  let best = null; for (let k = 0; k < 14; k++) { const r = D.rng(seed * 13 + k * 97), S = D.throwDice([v], { seed: seed * 7 + k * 31, g: 200, tries: 3, max: 1.8, start: () => ({ p: [0, 1.5 + r() * .8, 0], q: D.axis(r() - .5, r() - .5, r() - .5, r() * 6), v: [-12 - r() * 3, 1 + r() * 3, 0], w: [(r() - .5) * 14, (r() - .5) * 10, 11 + r() * 7] }) }), e = S.rest[0], L = Math.hypot(e.p[0], e.p[2]); if (!S.good || L < 3) continue;
    for (const t of [0, Math.PI]) { const w = t - e.yaw, c = Math.cos(w), s = Math.sin(w), sx = -(e.p[0] * c + e.p[2] * s), sz = -(-e.p[0] * s + e.p[2] * c); let d = Math.abs(Math.atan2(sz, sx) - from); d = Math.min(d, Math.PI * 2 - d); const cost = d + Math.abs(S.dur - .8) * .5; if (!best || cost < best.cost) best = { cost, S, e, w, c, s, d }; } if (best && best.d < wide) break; }
  const { S, e, w, c, s } = best, Q = D.axis(0, 1, 0, w); return { dur: S.dur, hits: S.hits, at: (t) => { const o = D.pose(S, 0, t), x = o.p[0] - e.p[0], z = o.p[2] - e.p[2]; return { p: [x * c + z * s, o.p[1], -x * s + z * c], q: D.mul(Q, o.q) }; } };
}
const live = new Map(); // key → いま転がっている組
const clack = (k, kind) => { try { sfx.chinchiroImpact({ kind, strength: k * .8, rate: 1.05 }); } catch (e) { } };
/** 転がす動きを決めて、時計を始める。返り値 = 終わるまでのミリ秒(速さ 1 の時)。盤を描いた後で attach(key, els) を呼ぶ
 *  pick = 置いてあるサイコロの今の目(並びは vals と同じ)を渡すと、それを拾って手を引いてから投げる。box = サイコロの面の要素を返す関数(絵の中の一部だけが面の時)
 *  sim = { dur, hits, at(i, t) → 止まる所からの姿 } を渡すと、その計算のとおりに動かす(2 個がぶつかり合うバックギャモン。1 秒 = 1000 ミリ秒)
 *  o = { vals, from(来る向き。画面の右が 0、下が π/2), seed, look: 'html' | 'svg', size(px を返す関数。無ければ要素の幅), after(始めるまで待つミリ秒), clip: 切り取る枠の要素, floor: 音 } */
const HOLD = .3; // 拾って手を引く時間
/** 拾う: 置いてある所から、投げ始める所まで。終わりに行き過ぎた手を返して、その勢いで投げる */
function take(d, u) { const b = d.path.at(0), e = u < .72 ? 1.12 * ss(u / .72) : 1.12 - .12 * ((u - .72) / .28) ** 2, k = Math.min(1, e); return { p: [b.p[0] * e, .5 + (b.p[1] - .5) * k + Math.sin(Math.PI * Math.min(1, u)) * .5, b.p[2] * e], q: D.slerp(D.up(d.old), b.q, ss(u)) }; }
const ss = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
export function plan(key, o) {
  drop(key); const sp = SPEED() || 1, MS = o.sim ? 1000 : 950, seed = o.seed || 1, r = { key, o, sp, t0: performance.now() + (o.after || 0) * sp, rung: 0, d: o.sim ? o.vals.map((v, i) => ({ path: { dur: o.sim.dur, hits: i ? [] : o.sim.hits, at: (t) => o.sim.at(i, t) }, wait: 0 })) : o.vals.map((v, i) => ({ path: path(v, (o.from ?? Math.PI / 2) + (i % 2 ? .1 : -.06), seed * 5 + i * 3, .3), wait: i * .045 + (i % 2) * .02 + (o.pick ? HOLD : 0), old: o.pick && o.pick[i] })) };
  r.end = Math.max(0, ...r.d.map((d) => d.wait + d.path.dur)) * MS * sp; r.MS = MS * sp; r.hits = r.d.flatMap((d) => d.path.hits.map((h) => ({ t: (h.t + d.wait) * r.MS, k: h.k, dice: h.kind === 'dice' }))).sort((a, b) => a.t - b.t); live.set(key, r);
  r.raf = requestAnimationFrame(function step() { if (live.get(key) !== r) return; if (frame(r)) r.raf = requestAnimationFrame(step); else drop(key); }); return r.end / sp + (o.after || 0);
}
/** 盤を描き直した後: まだ転がっていれば、新しい要素の所へ続ける */
export function attach(key, els) {
  const r = live.get(key); if (!r || !els.length) return false; const box = document.querySelector('#boardwrap'); if (!box) return false; if (r.cv) r.cv.remove(); const c = r.cv = document.createElement('canvas'), B = box.getBoundingClientRect(), C = (r.o.clip && document.querySelector(r.o.clip) || box).getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  r.els = els; r.d.forEach((d, i) => { const e = els[i]; if (!e) return; const b = (r.o.box ? r.o.box(e) : e).getBoundingClientRect(); d.s = r.o.size ? r.o.size(e, b) : b.width; d.x = b.left + b.width / 2 - C.left; d.y = b.top + b.height / 2 - C.top; e.style.opacity = 0; });
  c.width = Math.round(C.width * dpr); c.height = Math.round(C.height * dpr); c.style.cssText = `position:absolute;left:${C.left - B.left}px;top:${C.top - B.top}px;width:${C.width}px;height:${C.height}px;pointer-events:none;z-index:6`; if (getComputedStyle(box).position === 'static') box.style.position = 'relative'; box.append(c); r.g = c.getContext('2d'); r.dpr = dpr; r.old = []; frame(r); return true;
}
function frame(r) {
  const t = performance.now() - r.t0, g = r.g; if (!r.cv || !r.cv.isConnected) return t < r.end; while (r.rung < r.hits.length && r.hits[r.rung].t <= t) { const h = r.hits[r.rung++]; if (t - h.t < 70) clack(h.k, h.dice ? 'dice' : r.o.floor || 'felt'); }
  g.setTransform(1, 0, 0, 1, 0, 0); for (const b of r.old) g.clearRect(...b); r.old = []; r.d.forEach((d) => { const x = t / r.MS - d.wait; if (!d.s || (x < 0 && !d.old)) return; const o = x < 0 ? take(d, 1 + x / d.wait) : d.path.at(Math.min(x, d.path.dur)); draw(g, o.p, o.q, d.s, r.o.look || 'html', d.x, d.y, r.dpr); const R = d.s * (1.7 + o.p[1] * .3) * r.dpr; r.old.push([(d.x + o.p[0] * d.s) * r.dpr - R, (d.y + o.p[2] * d.s) * r.dpr - R, R * 2, R * 2]); }); return t < r.end;
}
/** 終わり(または取りやめ): 盤の絵に戻す */
export function drop(key) { const r = live.get(key); if (!r) return; live.delete(key); cancelAnimationFrame(r.raf); if (r.cv) r.cv.remove(); for (const e of r.els || []) e.style.opacity = ''; }
export const rolling = (key) => live.has(key);
window.FLATDICE = { plan, attach, drop, rolling };
