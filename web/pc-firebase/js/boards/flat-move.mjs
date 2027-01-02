/* 平らな盤の駒の動き(2027-01-02)。立体が使えない時(?no3d)も、手で持ち上げて運んで置く。ルドー・バックギャモンで使う(fix2.js)。
 * 駒の絵は <g data-mv="名前" transform="translate(x,y)…"><g class="sh">影</g><g class="bd">駒</g></g>。高さ h は、駒を上へ、影を右下へずらして見せる(大きさは変えない)。
 * play(key, list, end) で始め、盤を描くたびに attach(key) で重ねる(盤を作り直しても途中から続く)。時間はミリ秒(速さ 1 の時)。 */
import * as M from './ludo-move.mjs';
const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, runs = new Map(), fix = (v) => Math.round(v * 100) / 100;
/** list = [{ id, t0, t1, at(t) → [x, y, h, s, 横の縮み, 縦の縮み(立てる時)], hide: 始まるまで見せない, show: 動いている間だけ見せる, tail: 後ろに付ける transform }](絵の単位) */
export function play(key, list, end) { runs.set(key, { t0: performance.now(), sp: SPEED() || 1, list, end }); return end; }
export const busy = (key) => { const r = runs.get(key); return !!r && performance.now() < r.t0 + r.end * r.sp; };
export const stop = (key) => runs.delete(key);
export function attach(key) {
  const r = runs.get(key), box = document.querySelector('#boardwrap'); if (!r || !box) return; const now = performance.now() - r.t0; if (now >= r.end * r.sp) { runs.delete(key); return; }
  for (const o of r.list) {
    if (now >= o.t1 * r.sp) continue; const el = box.querySelector(`[data-mv="${o.id}"]`); if (!el) continue; const sh = el.querySelector('.sh'), bd = el.querySelector('.bd'), n = Math.max(1, Math.ceil((o.t1 - o.t0) / 16)), A = [], B = [], C = []; let up = 0;
    for (let k = 0; k <= n; k++) { const [x, y, h = 0, s = 1, sx = 1, sy = 1] = o.at(o.t0 + (o.t1 - o.t0) * k / n); up = Math.max(up, h); A.push({ transform: `translate(${fix(x)}px,${fix(y)}px)${o.tail || ''} scale(${fix(s * sx)},${fix(s * sy)})` }); B.push({ transform: `translate(0,${fix(-h * .55)}px)` }); C.push({ transform: `translate(${fix(h * .2)}px,${fix(h * .28)}px)`, opacity: fix(1 / (1 + h * .035)) }); }
    const t = { duration: (o.t1 - o.t0) * r.sp, delay: o.t0 * r.sp, fill: 'backwards' }, go = (e, f) => { if (e) e.animate(f, t).currentTime = now; }; go(el, A); if (up > .01) { go(bd, B); go(sh, C); }
    if (o.show) el.animate([{ opacity: 1 }, { opacity: 1 }], { duration: o.t1 * r.sp }).currentTime = now;
    if (o.hide && o.t0 > 0) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: o.t0 * r.sp }).currentTime = now;
    if (el.parentNode.lastChild !== el) el.parentNode.appendChild(el); // 持ち上げた駒を上に
  }
}
/** つまんで運ぶ: 先に上がり、横へ運び、静かに下ろす */
export const carry = (t0, d, a, b, h) => (t) => { const u = Math.max(0, Math.min(1, (t - t0) / d)), e = ss(.1, .9, u); return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, h * Math.pow(Math.sin(Math.PI * u), .8), (a[3] ?? 1) + ((b[3] ?? 1) - (a[3] ?? 1)) * e]; };
/** 盤の面をすべらせて寄せる */
export const nudge = (t0, d, a, b) => (t) => { const u = ss(0, 1, (t - t0) / d); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0, (a[3] ?? 1) + ((b[3] ?? 1) - (a[3] ?? 1)) * u]; };
/** いくつかの区間 [{ t0, t1, at }] をつなぐ */
export const chain = (l) => (t) => { let k = 0; while (k < l.length - 1 && t >= l[k + 1].t0) k++; return l[k].at(t); };

/** ルドーの 1 手。U = 1 マス、o = { old, now: 名前 → [x, y, 0, s], go: [{ id, way: 途中のマス [[x, y]…], out: 家から出る, goal, last }], back: 取られた駒, undo, wood(強さ, 高さ, ms) }。返り値 = { list, end } */
export function ludo(o) {
  const { old, now, go, back, U, wood } = o, list = [], moving = new Set([...go.map((g) => g.id), ...back]), still = [...now.keys()].filter((id) => !moving.has(id)), P = (id) => now.get(id); let end = 0, off = 0; const put = (id, t0, t1, at) => { list.push({ id, t0, t1, at }); end = Math.max(end, t1); };
  if (o.undo) { for (const id of moving) { const a = old.get(id), b = P(id), d = 320 + Math.hypot(a[0] - b[0], a[1] - b[1]) / U * 26; put(id, 0, d, carry(0, d, a, b, U * .9)); } wood(.6, .96, end); }
  else for (const g of go) {
    const a = old.get(g.id), b = P(g.id), l = []; let t = 30, hit = 0, dir = [b[0] - a[0], b[1] - a[1]];
    if (g.out) { const d = 330 + Math.hypot(...dir) / U * 30; l.push({ t0: t, t1: t + d, at: carry(t, d, a, b, U * 1.1) }); t += d; wood(.85, 1, t); }
    else {
      const way = [a, ...g.way, b], un = (q) => [q[0] / U, q[1] / U], hs = M.hops(way.map(un), still.map((id) => un(P(id)))), T0 = Math.max(168, 218 - way.length * 7);
      hs.forEach((s, i) => {
        const fin = i === hs.length - 1, k = fin && back.length, A = way[s.a]; let B = way[s.b]; dir = [B[0] - A[0], B[1] - A[1]]; const L = Math.hypot(...dir) || 1; let d = T0 * (s.tall ? 1.3 + .32 * (s.n - 1) : 1) * (fin && g.goal ? (g.last ? 1.9 : 1.3) : 1) + (i ? 0 : 45);
        if (k) { if (s.tall) { const near = beside(B, [-dir[0] / L, -dir[1] / L], still.map(P), U); dir = [B[0] - near[0], B[1] - near[1]]; l.push({ t0: t, t1: t + d, at: lift(t, d, A, near, U * 1.05, true) }); t += d; wood(.42, 1.1, t); d = 150; l.push({ t0: t, t1: t + d, at: slide(t, d, near, B) }); hit = t + 8; } else { l.push({ t0: t, t1: t + d, at: slide(t, d, A, B) }); let u = 0; while (u < 1 && L * (1 - glide(u)) > U * .76) u += .01; hit = t + d * u; } t += d; }
        else { l.push({ t0: t, t1: t + d, at: lift(t, d, A, fin ? b : [B[0], B[1], 0, 1], U * (s.tall ? 1.05 : .42), s.tall) }); t += d; if (fin) wood(g.last ? 1 : .85, g.last ? .9 : 1, t); else wood(.42, 1.16 + (i % 3) * .05, t); }
      });
    }
    put(g.id, 0, t, chain(l)); off = Math.max(off, t);
    // 取られた駒: 当てられて盤の上をすべり、拾われて家へ運ばれる
    const L = Math.hypot(...dir) || 1, stand = [...still.map(P), b]; back.forEach((id, j) => { const c = old.get(id), h = P(id), e = push(c, [dir[0] / L, dir[1] / L], stand, U), t0 = (hit || t) + j * 30, t1 = t0 + 430 + j * 260, d = 380 + Math.hypot(e[0] - h[0], e[1] - h[1]) / U * 26; stand.push(e); wood(.8, .88, t0); wood(.6, .94, t1 + d);
      put(id, t0, t1 + d, chain([{ t0, at: (x) => { const k = 1 - Math.exp(-Math.max(0, x - t0) / 85); return [c[0] + (e[0] - c[0]) * k, c[1] + (e[1] - c[1]) * k]; } }, { t0: t1, at: carry(t1, d, e, h, U * 1.3) }])); });
  }
  // 同じマスに入って来る・出て行く時は、ほかの駒を寄せる
  for (const id of still) { const a = old.get(id), b = P(id); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .05 || Math.abs(a[3] - b[3]) > .01) { const into = go.some((g) => Math.hypot(P(g.id)[0] - b[0], P(g.id)[1] - b[1]) < U * 1.1) && !o.undo, t0 = into ? Math.max(0, off - 300) : 170; put(id, t0, t0 + 200, nudge(t0, 200, a, b)); } }
  return { list, end };
}
const glide = (u) => u - Math.sin(Math.PI * 2 * u) * .62 / (Math.PI * 2);
const lift = (t0, d, a, b, h, tall) => (t) => { const s = M.step(Math.max(0, Math.min(1, (t - t0) / d)), h, tall); return [a[0] + (b[0] - a[0]) * s.e, a[1] + (b[1] - a[1]) * s.e, s.y, (a[3] ?? 1) + ((b[3] ?? 1) - (a[3] ?? 1)) * s.e]; };
const slide = (t0, d, a, b) => (t) => { const e = glide(Math.max(0, Math.min(1, (t - t0) / d))); return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, 0, (a[3] ?? 1) + ((b[3] ?? 1) - (a[3] ?? 1)) * e]; };
/** 上を越えて来た駒が、当てる相手の横に降りる所: 来た側に近く、ほかの駒の無い所 */
function beside(c, d, stand, U) { const g = Math.atan2(d[1], d[0]); let best = null; for (const k of [0, .5, -.5, .9, -.9, 1.3, -1.3, 1.57, -1.57]) { const p = [c[0] + Math.cos(g + k) * U * .8, c[1] + Math.sin(g + k) * U * .8], r = Math.min(.78 * U, ...stand.map((o) => Math.hypot(o[0] - p[0], o[1] - p[1]))), v = r * 4 / U - Math.abs(k) * .2; if (!best || v > best.v) best = { v, p }; } return best.p; }
/** すべって止まる所: 押された向きに近く、ほかの駒・盤の外に当たらない所 */
function push(c, d, stand, U) { const g = Math.atan2(d[1], d[0]); let best = null; for (const k of [0, .35, -.35, .7, -.7, 1.05, -1.05]) { const p = [c[0] + Math.cos(g + k) * U * .92, c[1] + Math.sin(g + k) * U * .92]; let r = Math.min(p[0], p[1], U * 15 - p[0], U * 15 - p[1]) - U * .4; for (const o of stand) r = Math.min(r, Math.hypot(o[0] - p[0], o[1] - p[1]) - U * .78); const v = Math.min(r, 0) * 3 / U - Math.abs(k) * .3; if (!best || v > best.v) best = { v, p }; } return best.p; }
globalThis.FLATMOVE = { play, attach, busy, stop, carry, nudge, chain, ludo };
