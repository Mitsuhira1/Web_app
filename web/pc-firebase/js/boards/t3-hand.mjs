/* 手で物を動かす時の動き(2027-01-02)。将棋・5五将棋・チェス・チェッカー・リバーシ・碁・五目ならべ・モリスの、駒や石だけが使う。
 * 実物の手つきの順に動かす: つまんで少し起こしながら持ち上げる → 途中の駒の上を越えて運ぶ → 行き先の上で横の動きを止めながら下ろす → 端から触れて、寝かせる。
 * - 横と上下は別の時計で進む(上がってから横へ、横が止まってから触れる)。1 本の放物線で跳ねさせない。
 * - どれだけ持ち上げるかは、通り道にある物の高さから計算する(over)。すり抜けず、無駄に高くもしない。
 * - 上をつまむ背の高い物(チェスの駒)は、動き出しで足もとが遅れ、止まる時に足もとが先へ出る(lean)。
 * - 音は、触れたコマで鳴らす(land)。駒の大きさは変えない。
 * - 前の動きの途中に次の手・選び直しが来ても、飛んでいる駒は止めずに着かせる(sync は t.finish() を呼ばない)。 */
import * as T from './table3d.mjs';
const { THREE, V } = T;
const Q = () => new THREE.Quaternion();
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
/** 最小躍度: 人の手が物を運ぶ時の速さの形(動き出しと止まりがなめらか) */
export const mj = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (10 + x * (6 * x - 15)));
/** mj で運ぶ時の加速(前半が正、後半が負。いちばん大きい所で 1) */
const push = (x) => x * (60 + x * (120 * x - 180)) / 5.7735;
/** 下ろす形。v = 着く瞬間の勢い(0 = そっと、1 = 打ちつける) */
const fallTo = (x, v) => { x = clamp(x); const a = x * x; return v * a + (1 - v) * a * (3 - 2 * x); };
/** 持ち上げる高さから、持ち上げにかける時間(ミリ秒) */
export const liftMs = (h) => 50 + 165 * Math.sqrt(Math.max(0, h));

const q0 = Q(), q1 = Q(), v0 = V(0, 0, 0);
/** 置いた姿 to から、触れている端(arm = 中心からその端まで)を動かさずに、軸 axis のまわりに f だけ起こした姿 */
export function hinge(to, axis, arm, f, p = V(0, 0, 0), q = Q()) {
  q0.setFromAxisAngle(axis, f); q.copy(q0).multiply(to.q || T.Q0); v0.copy(arm).applyQuaternion(q0); p.copy(to.p).add(arm).sub(v0); return { p, q };
}

/** 運ぶ道すじ。a・b = 始めと終わりの姿。時間はすべてミリ秒(速さの設定を掛けた後)
 *  着く姿の fade = 足もとの影の濃さ(物の上に重なる物は 0)
 *  dur 全体 / top いちばん高い所(中心の y)/ lift 持ち上げ切るまで / lag 横へ動き始める早さ(lift に対する割合)/ brake 触れる前に横を止める長さ(dur に対する割合)/ fall 下ろし始め / hit 着く勢い
 *  put・tilt・axis・arm = 端が触れてから寝かせる時間・角度・軸・端。grip = 運ぶ間の起こし方。lean = 横の加速・減速で傾く大きさ(軸は axis)。bow = [x, z] 途中で横へふくらむ量(間にある物の横を回る時)。rot(h, a, b, q) = 途中の向き。sway = 手首の振れ(縦の軸まわり)。sp = 速さの倍率(lift を決めない時) */
export function path(a, b, o) {
  const D = o.dur, put = o.put && o.tilt ? Math.min(o.put, D * .4) : 0, E = D - put, yb = put ? hinge(b, o.axis, o.arm, o.tilt) : { p: b.p, q: b.q || T.Q0 }, y0 = a.p.y, y1 = yb.p.y, top = Math.max(o.top ?? 0, y0, y1);
  const L = clamp(o.lift ?? liftMs(top - y0) * (o.sp ?? 1), 1, E * .6), a0 = L * (o.lag ?? .34), b0 = Math.max(a0 + 1, E - (o.brake ?? .05) * D), c0 = Math.max(L * .8, b0 - (b0 - a0) * (o.fall ?? .42)), hit = o.hit ?? .5, grip = o.grip ?? 0, end = put ? o.tilt : 0;
  const [wx, wz] = o.bow || [0, 0], out = (h) => (o.bow ? 1 - (2 * h - 1) ** 4 : 0), X = (h) => a.p.x + (yb.p.x - a.p.x) * h + wx * out(h), Z = (h) => a.p.z + (yb.p.z - a.p.z) * h + wz * out(h);
  const H = (x) => mj((x - a0) / (b0 - a0)), U = (x) => mj(x / L), G = (x) => (x <= c0 ? 0 : fallTo((x - c0) / (E - c0), hit)), qb = b.q || T.Q0, qs = Q();
  const f = (x, P, R) => {
    if (x >= D) { P.copy(b.p); R.copy(qb); return 1; }
    if (x >= E) { const s = (x - E) / put; hinge(b, o.axis, o.arm, end * (1 - s * s), P, R); return 1; }
    const h = H(x), u = U(x); P.set(X(h), y0 + (top - y0) * u - (top - y1) * G(x), Z(h));
    if (o.rot) o.rot(h, a, b, qs); else qs.slerpQuaternions(a.q, qb, h);
    if (o.sway) qs.premultiply(q1.setFromAxisAngle(T.Y, o.sway * Math.sin(Math.PI * h)));
    if (o.axis) { const k = grip * u + (end - grip) * mj((x - c0) / (E - c0)) - (o.lean ? o.lean * push(clamp((x - a0) / (b0 - a0))) : 0); qs.premultiply(q1.setFromAxisAngle(o.axis, k)); }
    R.copy(qs); return h;
  };
  return Object.assign(f, { D, E, L, H, U, G, X, Z, y0, y1 });
}

/** 駒の上から見た形どうしが重なるか。箱 {hx, hz} か丸 {r} */
const near = (dx, dz, m, n, g = 0) => (m.r && n.r ? dx * dx + dz * dz < (m.r + n.r + g) ** 2 : Math.abs(dx) < (m.hx ?? m.r) + (n.hx ?? n.r) + g && Math.abs(dz) < (m.hz ?? m.r) + (n.hz ?? n.r) + g);
/** 通り道にある物(obs: {x, z, top, 形})を越えるのに要る、中心の高さ。me.under = 中心からいちばん低い所まで */
export function over(a, b, o, me, obs, min, air = .05) {
  let top = Math.max(min, a.p.y, b.p.y); if (!obs.length) return top;
  for (let n = 0; n < 2; n++) {
    const w = path(a, b, { ...o, top }); let t1 = top;
    for (let i = 1; i < 36; i++) {
      const x = w.E * i / 36, h = w.H(x), u = w.U(x), g = w.G(x), k = u - g; if (k < .12) continue; const px = w.X(h), pz = w.Z(h);
      for (const q of obs) if (near(px - q.x, pz - q.z, me, q)) t1 = Math.max(t1, (q.top + me.under + air - w.y0 * (1 - u) - w.y1 * g) / k);
    }
    t1 = Math.min(t1, min + (o.cap ?? 1.8)); if (t1 - top < .01) break; top = t1;
  }
  return top;
}
/** A(取られる駒)と B(取る駒)が空中でもぶつからない、いちばん早い B の始め方(A の始まりからの待ち、ミリ秒。from が負なら、B を先に動かしてよい)。ma・mb.th = 厚みの半分(中心が真ん中に無い物は lo・hi = 中心から下・上の端まで) */
export function gap(A, B, ma, mb, { from = 0, step = 20, max = 400, air = .04 } = {}) {
  const pa = V(0, 0, 0), pb = V(0, 0, 0), qa = Q(), lo = (m) => m.lo ?? -m.th, hi = (m) => m.hi ?? m.th;
  for (let d = from; d < max; d += step) {
    let ok = true; for (let x = Math.min(0, d); x <= d + B.D; x += 16) { A(clamp(x, 0, A.D), pa, qa); B(clamp(x - d, 0, B.D), pb, qa); if (near(pa.x - pb.x, pa.z - pb.z, ma, mb, air) && pa.y + hi(ma) + air > pb.y + lo(mb) && pb.y + hi(mb) + air > pa.y + lo(ma)) { ok = false; break; } }
    if (ok) return d;
  }
  return max;
}

/** 前の動きが残っている駒は、それが着いてから。選んで持ち上げている途中(p.adj)なら、そこで掴んで続ける */
export const free = (p, now) => { if (!p.segs.length) return now; if (p.adj) { p.segs.length = 0; p.adj = false; return now; } return Math.max(now, p.segs[p.segs.length - 1].t1); };
/** 道すじ o で動かす。返り値 = 着く時刻。land(駒, ok): ok = 着く時刻どおりに着いた(画面を離れていた・まとめて終わらせた時は false。音を鳴らさない) */
export function carry(t, p, to, o) {
  const last = p.segs[p.segs.length - 1], at = Math.max(o.at ?? performance.now(), last ? last.t1 : 0), P = V(0, 0, 0), R = Q(); let f = null; p.adj = false;
  const ease = (k, q, a, b) => {
    const g = q.g, s1 = b.s ?? 1; if (!f) { f = path(a, b, o); g.visible = true; } const h = f(k >= 1 ? o.dur : k * o.dur, P, R); g.position.copy(P); g.quaternion.copy(R); if (s1 !== a.s) g.scale.setScalar(a.s + (s1 - a.s) * h); else if (g.scale.x !== s1) g.scale.setScalar(s1);
    if (k > .5) { if (b.floor != null) q.floor = b.floor; if (b.fade != null) q.fade = b.fade; }
  };
  const e = at + o.dur; t.go(p, to, { at, dur: o.dur, ease, land: o.land ? (z) => o.land(z, Math.abs(performance.now() - e) < 250) : null, start: o.start }); return e;
}
/** 動きを始める所(飛んでいる途中なら、その着く所) */
export const from = (p) => (p.segs.length && !p.adj ? p.home : { p: p.g.position.clone(), q: p.g.quaternion.clone(), s: p.g.scale.x });
export const dist = (a, b) => Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
/** 丸い底の物が先に触れる縁と、起こす軸。運ぶ向き (dx, dz) の後ろの縁から触れる(止まる時に足もとが先へ出るので、上は後ろへ傾く)。r = 底の半径。front = 前の縁から */
export function rim(dx, dz, r, front = false) { const d = Math.hypot(dx, dz), x = d > .05 ? dx / d : 0, z = d > .05 ? dz / d : -1, s = front ? -1 : 1; return { axis: V(-z * s, 0, x * s), arm: V(-x * r * s, 0, -z * r * s) }; }
/** 手を指す。返り値 = 受け付けられたか。前の人の駒がまだ動いている間・カットインの間の手は app.js が捨てるので、持っていた駒を元の所へ戻す(戻さないと、離した所に浮いたまま残った) */
export function play(A, m) { if (typeof humanMoving === 'undefined') { A.play(m); return true; } const was = humanMoving; A.play(m); return !was && humanMoving; }
/** その場で持ち上げる・下ろす・少しずらす(選んだ時、やめた時、駒台の並べ直し)。次の手が来たら、途中から続けられる */
export function shift(t, p, to, dur, o = {}) {
  const was = p.adj || !p.segs.length, at = free(p, performance.now()), e = at + dur;
  t.go(p, to, { at, dur, land: o.land ? (z) => o.land(z, Math.abs(performance.now() - e) < 250) : null, ease: (k, q, a, b) => {
    const g = q.g, up = b.p.y > a.p.y, h = o.soft ? mj(k) : up ? 1 - Math.pow(1 - k, 2.6) : fallTo(k, .7), m = mj(k); if (k >= 1) { g.position.copy(b.p); g.quaternion.copy(b.q || T.Q0); g.scale.setScalar(b.s ?? 1); return; }
    g.position.set(a.p.x + (b.p.x - a.p.x) * m, a.p.y + (b.p.y - a.p.y) * h, a.p.z + (b.p.z - a.p.z) * m); g.quaternion.slerpQuaternions(a.q, b.q || T.Q0, up ? h : m); g.scale.setScalar(a.s + ((b.s ?? 1) - a.s) * m);
  } }); p.adj = was; return e;
}

const same = (a, b) => a && b && a.p.distanceToSquared(b.p) < 1e-8 && Math.abs((a.q || T.Q0).dot(b.q || T.Q0)) > .99999 && Math.abs((a.s ?? 1) - (b.s ?? 1)) < 1e-4;
/** もう一度(同じ画面のまま、次の対局が始まる)か */
export const again = (t, A) => { const st = t.state; return !!st && st.h !== A.handle && t.pieces.size > 0 && st.port === t.port && !A.view.moves && !A.reduce && !window.__DEMO__; };
/** ルール説明のデモ(rule-demo-runner.js)の場面の始まり。「準備しています」の幕の裏なので、並べる動きを省いて待たせない */
export const still = (t, A) => !!window.__DEMO__ && !A.view.moves && !(t.state && t.state.h === A.handle);
/** もう一度: 前の対局の駒を、両者が自分に近い物から持ち上げて、手元へ引き上げる。sync の前に呼ぶと、今の駒を置き場から外す。返り値を sync の後に呼ぶと動き出し、次の駒を並べ始めてよい時刻(t.clearTo)を決める */
export function clear(t, sp, up = .5) {
  for (const p of [...t.pieces.values()]) if (!p.g.visible) t.drop(p); // まだ並べていない駒
  const L = [...t.pieces.values()]; for (const p of L) { p.segs.length = 0; p.slot = p.cell = null; p.free = true; p.adj = false; p.goal = null; } // 動いている途中なら、そこから引き上げる
  return () => {
    const t0 = performance.now() + 20, zs = L.map((p) => Math.abs(p.g.position.z)), far = Math.max(1, ...zs), edge = { '1': outside(1, 0, up).z, '-1': outside(-1, 0, up).z }; if (!L.length) return;
    L.forEach((p, i) => {
      const a = p.g.position.clone(), s = a.z >= 0 ? 1 : -1, D = Math.abs(edge[s]), dur = 300 * sp, lift = 130 * sp, at = t0 + (1 - zs[i] / far) * 90 * sp; // 近い物から順に、みな同じ向き・同じ速さで出るので、ほかの駒に当たらない
      t.go(p, { p: V(a.x * .9, a.y + up, s * (Math.abs(a.z) + D)), q: p.g.quaternion.clone(), s: p.g.scale.x, floor: p.floor }, { at, dur, land: (z) => t.drop(z), ease: (k, z) => { const x = k * dur, u = clamp((x - lift * .4) / (dur - lift * .4), 0, 1) ** 1.9; z.g.position.set(a.x * (1 - .1 * u), a.y + up * mj(x / lift), a.z + s * D * u); if (Math.abs(z.g.position.z) >= D) z.g.visible = false; } });
    }); t.clearTo = t0 + 320 * sp;
  };
}

/** 前の盤との違いを動きにする。want: Map(置き場の名前 → { key, pose, cell, make })
 *  plan(c) = 1 手の動きを決める所(c.take・need・adopt・make)。
 *  残った違い(待った・2 手以上進んだ)は、pair(駒, 置き場, w) の値が小さい組から move(駒か null, 置き場, w, 番号, 始めてよい時刻) で運ぶ(返り値 = その駒が元の場所を離れる時刻)。
 *  行き先の無い駒は gone(駒)(返り値は同じ。false なら消す)。動いている途中の駒には触らない。姿だけ変わった駒(選んだ・駒台がずれた)は adjust(駒, w) */
export function sync(t, want, { fresh, reduce = false, plan, adjust, pair, move, gone } = {}) {
  const snap = !fresh || reduce; if (snap) t.finish();
  const at = new Map(), left = new Set(), miss = []; for (const p of t.pieces.values()) if (p.slot != null) at.set(p.slot, p);
  for (const [slot, w] of want) {
    const p = at.get(slot); if (!p || p.key !== w.key) { miss.push([slot, w]); continue; } p.cell = w.cell; at.delete(slot);
    if (snap) { if (!same(p.home, w.pose) || p.g.position.distanceToSquared(w.pose.p) > 1e-8) t.put(p, w.pose); } else if (!same(p.home, w.pose)) adjust(p, w);
  }
  for (const p of at.values()) left.add(p);
  const c = {
    left, miss, take(slot) { for (const p of left) if (p.slot === slot) { left.delete(p); return p; } return null; }, need(slot) { const i = miss.findIndex((m) => m[0] === slot); return i < 0 ? null : miss.splice(i, 1)[0][1]; },
    adopt(p, slot, w) { p.slot = slot; p.key = w.key; p.cell = w.cell; return p; }, make(slot, w, pose) { const p = w.make(); c.adopt(p, slot, w); t.put(p, pose || w.pose); return p; },
  };
  if (snap) for (const [slot, w] of miss.splice(0)) { const p = [...left].find((q) => q.key === w.key); if (p) { left.delete(p); t.put(c.adopt(p, slot, w), w.pose); } else c.make(slot, w); }
  else { if (plan) plan(c); if (move && (miss.length || left.size)) rest(c, { pair, move, gone }); }
  for (const [slot, w] of miss) c.make(slot, w); for (const p of left) t.drop(p); left.clear(); T.dirty();
}
/** 残った違いを運ぶ。行き先に今いる駒が出て行ってから着くように、出て行く駒を先に動かす */
function rest(c, { pair, move, gone }) {
  const { left, miss } = c, now = performance.now(), L = [], won = new Map(), from = new Map(), out = new Map(), left0 = new Map(), list = miss.splice(0); let n = 0;
  for (const m of list) for (const p of left) { const v = pair(p, m[0], m[1]); if (v < 1e6) L.push([v, p, m]); } L.sort((a, b) => a[0] - b[0]);
  for (const [, p, m] of L) if (left.has(p) && !won.has(m)) { won.set(m, p); from.set(p.slot, m); left.delete(p); }
  if (gone) for (const p of [...left]) { const s = p.slot, e = gone(p); if (e !== false) { left.delete(p); out.set(s, e ?? now); } }
  const run = (m, seen) => {
    if (left0.has(m)) return left0.get(m); left0.set(m, now); seen.add(m); const p = won.get(m) || null, x = from.get(m[0]); let at = Math.max(now, out.get(m[0]) ?? 0); if (x && x !== m && !seen.has(x)) at = Math.max(at, run(x, seen));
    if (p) c.adopt(p, m[0], m[1]); const e = move(p, m[0], m[1], n++, at); if (e == null) return now; if (e === false) miss.push(m); left0.set(m, e || now); return e || now;
  };
  list.sort((a, b) => (won.has(b) ? 1 : 0) - (won.has(a) ? 1 : 0)); for (const m of list) run(m, new Set());
}

/** 印を置く。着いてから出す印(最後の手・王手など)は late に合う物だけ、after まで隠す */
export function marks(t, list, after, late = /^(last|from|chk|win)$/) {
  t.setMarks(list, after); if (!t.lateAt) return; for (const m of list) { const on = !late.test(m.userData.mark); m.visible = on; m.userData.late = on ? 0 : 1; }
}
/** 毎コマ呼ぶ。fn(now, dt) が false を返したら外す */
export function every(t, fn) {
  const L = t.each || (t.each = new Set()); L.add(fn); if (!t.eachOn) { let was = 0; t.eachOn = (now) => { const dt = clamp(now - was, 1, 50); was = now; for (const f of [...L]) if (f(now, dt) === false) L.delete(f); return L.size > 0; }; }
  t.fx = t.eachOn; T.dirty(); return fn;
}
/** 場面の用意ができてから(まだ描けない間に動きを始めると、最初のコマで飛んで見える) */
export const ready = (t, fn) => { if (t.ok) fn(); else if (t.priming) t.priming.then(() => { if (t.ok && !t.disposed) fn(); }); };
/** 世界の点 → 画面(ページ)の px と、そこで 1 の長さが何 px か */
export function page(p) { const v = document.querySelector('#boardwrap .t3view').getBoundingClientRect(), s = document.querySelector('.stage'), [x, y] = T.toRegion(p); return { x: v.left + x * v.width, y: v.top + y * v.height, u: T.pxAt(p) * (s.getBoundingClientRect().width / s.offsetWidth || 1) }; }
/** その席のプレイヤーの札(スマホ) */
export const plate = (seat) => document.querySelector(`.stage .mp-pl[data-mpseat="${seat}"]`);
/** 画面の外(手前 side = 1、奥 = -1)の世界の点。x = 盤の枠の中での左右(-.5〜.5)。対局の始めに、駒や石を手元から出す所。スマホでは、その人の札の下 */
export function outside(side, x, y = .5) {
  const r = document.querySelector('.stage').getBoundingClientRect(), b = (document.querySelector('#boardwrap .t3view') || document.querySelector('#boardwrap') || document.querySelector('.stage')).getBoundingClientRect() /* もう一度の始めは、押す所がまだ無い */, el = document.querySelector(side > 0 ? '.stage .mp-me .mp-pl' : '.stage .mp-opps .mp-pl'), k = b.left + b.width * (.5 + x);
  if (el) { const e = el.getBoundingClientRect(); if (e.width > r.width * .6) return T.onPlane(clamp(k, e.left + 30, e.right - 30), e.top + e.height / 2, y); } return T.onPlane(k, side > 0 ? r.bottom + 46 : r.top - 46, y);
}
/** スマホ: プレイヤーの札は立体の絵より手前にあるので、駒が札の上を通る間だけ、札の中に同じ駒の絵を重ねて、立体の駒と同じ所・向き・大きさで動かす(札の縁で、絵から立体の駒へつながって見える)
 *  seat = だれの札か、src = 駒の絵、unit = 絵の幅のうち 1 マス分の割合、mid = 絵の中の駒の中心、front = 絵の駒の向き(縦の軸まわり)、done() = 着いた後、本物の札の中の駒が出たか */
export function twin(t, p, { seat, src, unit, mid, front = 0, done = null }) {
  const el = new Image(), eu = new THREE.Euler(); el.src = src; el.alt = ''; el.draggable = false; el.style.cssText = 'position:absolute;left:0;top:0;max-width:none;pointer-events:none;z-index:3;transform-origin:0 0;visibility:hidden'; let end = 0, w0 = 0, in0 = false;
  every(t, (now) => {
    const box = plate(seat); if (!box || t.disposed) { el.remove(); return false; } if (el.parentNode !== box) box.append(el);
    if (p.gone) { end = end || now + 600; if (!done || done(box) || now > end) { el.remove(); return false; } return true; }
    const r = box.getBoundingClientRect(), z = r.width / box.offsetWidth || 1, c = page(p.g.position), w = c.u * p.g.scale.x / unit, m = w * .75, on = c.x + m > r.left && c.x - m < r.right && c.y + m > r.top && c.y - m < r.bottom;
    if (on) { w0 = w0 || w / z; el.style.width = w0.toFixed(1) + 'px'; eu.setFromQuaternion(p.g.quaternion, 'YXZ'); el.style.transform = `translate(${((c.x - r.left) / z - box.clientLeft).toFixed(2)}px,${((c.y - r.top) / z - box.clientTop).toFixed(2)}px) rotate(${(-(eu.y - front)).toFixed(4)}rad) scale(${(w / z / w0).toFixed(4)}) translate(${-mid[0] * 100}%,${-mid[1] * 100}%)`; }
    el.style.visibility = on ? 'visible' : 'hidden'; if (on) in0 = true; else if (in0 && !done) { el.remove(); return false; } return true;
  });
}
/** ドラッグ: 駒を、指の下へなめらかに付いて来させる(1 コマで飛び付かない) */
export function follow(t, p, x, y, z, up) {
  const g = p.goal; if (g) { g.x = x; g.y = y; g.z = z; return; } p.goal = { x, y, z }; p.adj = false; p.g.visible = true; /* 始めに並べている途中の、まだ出ていない駒をつかんだ時 */ const q = up || p.g.quaternion.clone();
  every(t, (now, dt) => { const k = p.goal, o = p.g.position; if (!k || p.gone || p.segs.length) { p.goal = null; return false; } const e = 1 - Math.exp(-dt / 34); o.set(o.x + (k.x - o.x) * e, o.y + (k.y - o.y) * e, o.z + (k.z - o.z) * e); p.g.quaternion.slerp(q, e); t.ground(p); return true; });
}
