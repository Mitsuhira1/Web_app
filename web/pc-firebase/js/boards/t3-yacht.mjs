/* ヨットの場面(2026-12-29): 木の盆(羊毛の布を張った底)・残す目を置く 5 つのくぼみ・革のコップ。サイコロの 1 辺 = 1、布の面が y = 0。
 * 振る: 残していないサイコロがコップへ入る → コップを振る → 盆へあける(転がり方は dice-sim.mjs の計算)。点を書き込むと、サイコロはコップへ戻る。
 * 点の表・手番・押せる物は fix.js の YACHT.prep(平面の盤と同じ物)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, SIM = K.sim;
const WH = .95, TY = -.55, H = .5, CR = 1.24, CH = 2.55, SD = .3; // 縁の高さ・机の面・サイコロの半分・コップの口・コップの高さ・くぼみの深さ
// 盆の形: 横長(スマホの縦など)と、四角に近い形(パソコン)。x・z = 布の半分の広さ、f = 手前の台の奥行き
const FORM = { wide: { x: 5.4, z: 2.5, f: 2.2 }, box: { x: 4.75, z: 3.55, f: 2.3 } };
const F = (t) => FORM[t.wide ? 'wide' : 'box'], SW = 1.36;
const slotAt = (t, i) => { const f = F(t); return V(-f.x + .72 + i * SW, WH - SD, f.z + .34 + f.f / 2); };
const cupAt = (t) => { const f = F(t); return V(f.x - 1.28, WH - .16, f.z + .34 + f.f / 2); };

function tray(sc, f) {
  const g = new THREE.Group(), wood = (rep, c) => T.phy({ map: T.tex('walnut', { rep: [rep, rep] }), color: c, roughness: .42, clearcoat: .3, clearcoatRoughness: .28 }), rim = wood(.16, '#cf9a74'), slab = wood(.2, '#d29b76');
  const cloth = T.std({ map: T.tex('felt', { rep: [f.x * .62, f.z * .62] }), normalMap: T.tex('felt-n', { color: false, rep: [f.x * .62, f.z * .62] }), normalScale: new THREE.Vector2(.3, .3), color: '#7c3b40', roughness: .96, envMapIntensity: .3 });
  g.add(T.mesh(T.flat(f.x * 2 + .1, f.z * 2 + .1), cloth, { cast: false }));
  // 盆の外の縁(手前の台まで 1 つの枠で囲む)と、布と台の間の仕切り
  const D = f.z * 2 + .34 + f.f, cz = (.34 + f.f) / 2, prof = [[0, -.02], [0, WH - .14, 1], [.015, WH - .05], [.07, WH], [.2, WH + .02], [.34, WH], [.42, WH - .08], [.44, WH - .22], [.44, TY + .16], [.4, TY]];
  const fr = T.mesh(P.moulding(f.x * 2, D, prof, { r0: .1, r1: .5, seg: 12, uvs: .16 }), rim); fr.position.z = cz; g.add(fr);
  // 手前の台: 四角いくぼみ 5 つと、コップを置く丸いくぼみ
  const z0 = f.z, z1 = f.z + .34 + f.f + .01, mid = (z0 + z1) / 2, hz = f.z + .34 + f.f / 2, cc = f.x - 1.28, w = f.x + .01, y = WH - .01, sq = 1.2, cR = CR * .84 + .1, x0 = -f.x + .72 - SW / 2;
  const body = T.mesh(T.loft(T.rounded(T.rectPts(w * 2, z1 - z0), .02, 2), [{ y: 0, d: 0 }, { y: WH - .1, d: 0 }, { y: WH - .05, d: .012 }, { y: WH - .02, d: .04 }, { y, d: .07, a: 1.5 }], { cap: false, uvs: 1 }), slab); body.position.z = mid; g.add(body);
  // 上の面は、くぼみごとに分けて張る(1 枚に穴を 6 つあけると、面の割り方がくずれる)
  const pos = [], idx = [], quad = (a, b, c, d) => { const n = pos.length / 3; for (const [px, pz] of [[a, b], [c, b], [c, d], [a, d]]) pos.push(px, y, pz); idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
  const cell = (a, b, c, d, ring, cx) => { const n = pos.length / 3, m = ring.length; for (const [px, pz] of ring) { const qx = cx + px, qz = hz + pz, k = Math.min(px > 0 ? (c - cx) / px : px < 0 ? (a - cx) / px : 1e9, pz > 0 ? (d - hz) / pz : pz < 0 ? (b - hz) / pz : 1e9); pos.push(qx, y, qz, cx + px * k, y, hz + pz * k); } for (let i = 0; i < m; i++) { const u = n + i * 2, v = n + (i + 1) % m * 2; idx.push(u, u + 1, v, v, u + 1, v + 1); } for (const [px, pz] of [[a, b], [c, b], [c, d], [a, d]]) { let bi = 0, bd = -1e9; ring.forEach(([rx, rz], i) => { const nx = ring[(i + 1) % m], q = Math.sign(px - cx) === Math.sign(rx + nx[0]) && Math.sign(pz - hz) === Math.sign(rz + nx[1]); const s1 = Math.abs(Math.atan2(rz + nx[1], rx + nx[0]) - Math.atan2(pz - hz, px - cx)); if (q && -s1 > bd) { bd = -s1; bi = i; } }); const at = pos.length / 3; pos.push(px, y, pz); idx.push(n + bi * 2 + 1, at, n + (bi + 1) % m * 2 + 1); } };
  const H4 = .68, ring = T.rounded(T.rectPts(sq, sq), .14, 6), za = z0 + .07, zb = z1 - .07; for (let i = 0; i < 5; i++) { const a = x0 + i * SW; cell(a, hz - H4, a + SW, hz + H4, ring, a + SW / 2); quad(a, za, a + SW, hz - H4); quad(a, hz + H4, a + SW, zb); }
  const xe = x0 + 5 * SW, wx = w - .07; quad(-wx, za, x0, zb); cell(xe, za, wx, zb, T.circlePts(cR, 72), cc);
  const lid = new THREE.BufferGeometry(), P3 = new Float32Array(pos); lid.setAttribute('position', new THREE.BufferAttribute(P3, 3)); lid.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); lid.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2).map((_, i) => (i % 2 ? pos[(i - 1) / 2 * 3 + 2] - mid : pos[i / 2 * 3])), 2));
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if ((pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) - (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) > 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; } lid.setIndex(idx); g.add(T.mesh(lid, slab));
  const wall = T.phy({ map: T.tex('walnut', { rep: [.5, .5] }), color: '#6d4632', roughness: .5 }), pad = T.std({ map: T.tex('felt', { rep: [.5, .5] }), color: '#8d474b', roughness: .95, envMapIntensity: .3 });
  for (let i = 0; i < 5; i++) { const s = T.mesh(P.moulding(1.2, 1.2, [[0, WH - SD - .02], [0, WH - .03], [.001, WH - .011]], { r0: .14, r1: .14, seg: 6, uvs: .3 }), wall, { at: [-f.x + .72 + i * SW, 0, f.z + .34 + f.f / 2], cast: false }); s.material.side = THREE.DoubleSide; g.add(s); g.add(T.mesh(T.flat(1.2, 1.2), pad, { cast: false, at: [-f.x + .72 + i * SW, WH - SD, f.z + .34 + f.f / 2] })); }
  const R = cR; g.add(T.mesh(T.lathe([[R, WH - .012], [R - .001, WH - .03], [R - .002, WH - .16], [R - .003, WH - .16], [0, WH - .16]], 48), pad, { cast: false, at: [cc, 0, f.z + .34 + f.f / 2] })); wall.side = THREE.DoubleSide;
  sc.add(g); return g;
}
const def = {
  name: 'yacht', ink: ['#fff3df', '#e6d2ba'], bg: '#4e352a', light: { at: [-6, 13, -4.6], key: 2.4, color: '#fff2dd', fill: .6, sky: '#fff8ec', ground: '#8a6a50', env: .5, span: 9.5, soft: 2.6 },
  need() { for (const n of ['walnut', 'felt', 'leather']) T.tex(n); for (const n of ['felt-n', 'leather-n']) T.tex(n, { color: false }); },
  build(sc) { P.darkTable(sc, TY, { color: '#a07a63', s: 1.3 }); sc.form = { wide: tray(sc, FORM.wide), box: tray(sc, FORM.box) }; sc.skin = K.skin(); sc.cup = sc.piece(K.cup(CR, CH), 'cup', { foot: 2.5, blobOp: .6 }); sc.dice = [0, 1, 2, 3, 4].map((i) => { const p = sc.piece(K.die(sc.skin), 'die', { foot: 1.24, blobOp: .55 }); p.rest = H; p.i = i; p.g.visible = false; p.shadow.visible = false; return p; }); },
  view({ sc }) { const f = F(sc), x = f.x + .46, z0 = -f.z - .46, z1 = f.z + .34 + f.f + .46; return { pitch: 1.17, fov: 17, pts: [[-x, WH, z0], [x, WH, z0], [-x, WH, z1], [x, WH, z1], [-x, TY, z1], [x, TY, z1]], pad: [.012, .012, .012, .012], key: sc.wide ? 'w' : 'b' }; },
  cell(ray, t, on, cx, cy) { let p = on(cx, cy, WH + .2); const f = F(t); if (p && p.z > f.z + .2) { const c = cupAt(t); if (Math.hypot(p.x - c.x, p.z - c.z) < 1.3) return 'roll1'; const i = Math.floor((p.x + f.x - .72) / SW + .5), h = t.dice.find((q) => q.slot2 === i); return h ? 'die' + h.i : null; } p = on(cx, cy, H); if (!p) return null; let k = null, bd = .9; for (const d of t.dice) if (d.g.visible && d.slot2 < 0) { const q = Math.hypot(d.g.position.x - p.x, d.g.position.z - p.z); if (q < bd) { bd = q; k = 'die' + d.i; } } return k; },
  hover(k, t) { if (k === 'roll1') { const c = cupAt(t); return T.mark('hover', c.setY(WH + .02), { shape: 'spot', r: CR * .84 + .34 }); } const d = t.dice[+k.slice(3)]; if (!d) return null; const g = new THREE.Group(), m = T.mark('hover', V(0, 0, 0), { w: 1.34, d: 1.34 }); const q = d.home || { p: d.g.position }; g.add(m); g.position.set(q.p.x, (d.slot2 >= 0 ? WH - SD : 0) + .02, q.p.z); g.rotation.y = d.slot2 >= 0 ? 0 : d.yaw || 0; return g; },
};
/** 止まった所(同じ種なら同じ所)。me = 手前から投げる */
function thrown(t, vals, seed, near) {
  const f = F(t), s = near ? 1 : -1, side = (SIM.rng(seed * 7 + 3)() - .5) * 1.6, mouth = [f.x * .36 + side, 2.5, s * (f.z - .1)], dir = [-.5 - side * .06, -.42, -s * .86], c = cupAt(t);
  return Object.assign(SIM.throwDice(vals, { seed, box: { x: f.x - .02, z: f.z - .02 }, wallH: WH + .6, max: 3, start: K.pour(mouth, dir, { v: 17 }), fit: (B) => B.every((b, i) => Math.abs(b.p[0]) < f.x - .62 && Math.abs(b.p[2]) < f.z - .62 && !(b.p[0] > c.x - 1.9 && b.p[2] > f.z - 1.9) && B.every((q, j) => j >= i || Math.hypot(b.p[0] - q.p[0], b.p[2] - q.p[2]) > 1.28)) }), { mouth, dir });
}
const poseOf = (r) => ({ p: V(...r.p), q: K.Q(r.q), floor: 0 });
const heldPose = (t, k, v) => ({ p: slotAt(t, k).setY(WH - SD + H), q: K.upQ(v), floor: WH - SD });

/** 動きの台本。list = [{ a, b, f(u, now), end }](a・b = 始まりからのミリ秒) */
function play(t, list) { const t0 = performance.now(); for (const e of list) e.done = false; const tick = (now) => { let live = false; for (const e of list) { if (e.done) continue; const u = (now - t0 - e.a) / Math.max(1, e.b - e.a); if (u < 0) { live = true; continue; } e.f(Math.min(1, u), now); if (u >= 1) { e.done = true; if (e.end) e.end(); } else live = true; } if (!live && t.fx === tick) t.fx = null; return live; }; t.fx = tick; t.stop = () => { for (const e of list) if (!e.done) { e.f(1, t0 + e.b); e.done = true; if (e.end) e.end(true); } t.fx = null; t.stop = null; }; T.dirty(); return Math.max(...list.map((e) => e.b)); }
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
const lerp = (a, b, u) => a + (b - a) * u;

/** コップへ入れる。返り値 = 台本の行 */
function gather(t, dice, a, sp, C) { // C = コップの口が来る所
  return dice.map((p, k) => { const from = { p: p.g.position.clone(), q: p.g.quaternion.clone() }, ax = V(T.rnd(k + 3) - .5, 0, T.rnd(k + 8) - .5).normalize(), s = a + k * 46 * sp, d = 250 * sp; let on = false; return { a: s, b: s + d, f: (u) => { if (!on) { on = true; from.p.copy(p.g.position); from.q.copy(p.g.quaternion); } const h = ss(0, 1, u), m = C(); p.g.position.lerpVectors(from.p, m, h); p.g.position.y = lerp(from.p.y, m.y, h) + Math.sin(Math.PI * Math.pow(u, .8)) * 1.5 * (1 - u * .3); p.g.quaternion.setFromAxisAngle(ax, u * 5).multiply(from.q); p.floor = 0; t.ground(p); if (u > .97) { p.g.visible = false; p.shadow.visible = false; } }, end: (cut) => { p.g.visible = false; p.shadow.visible = false; p.slot2 = -1; if (!cut) K.clack('dice', .22 + T.rnd(k + 5) * .2, 1); } }; });
}
const cupPose = (t, p, q) => { const c = t.cup; c.g.position.copy(p); if (q) c.g.quaternion.copy(q); c.floor = p.z > F(t).z + .1 ? WH - .16 : 0; t.ground(c); };

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; t.cup = t.cup || null; t.wide = innerHeight > innerWidth; t.form.wide.visible = t.wide; t.form.box.visible = !t.wide; t.b = b;
  if (t.stop) t.stop(); t.finish(); const sp = A.speed, st = t.state && t.state.h === A.handle && t.state.wide === t.wide ? t.state : null; let R = null, total = 0; const near = A.view.toMove === A.mySeat || !A.view.outcome && A.view.human;
  const Y = window.YACHT.prep(b, A, { keep: '残すサイコロを押す', ms: ({ mask, old }) => { if (A.reduce) return 0; const free = [0, 1, 2, 3, 4].filter((i) => old.turn !== b.turn || !((mask >> i) & 1)); R = make(free); const inTray = free.filter((i) => t.dice[i].g.visible).length; R.g = inTray ? (260 + inTray * 46) : 90; return (total = R.g + 520 + R.sim.dur * 1000 + 40); } });
  function make(free) { const seed = (A.view.moves * 17 + 11) % 99991, s = thrown(t, free.map((i) => b.dice[i]), seed, b.turn === A.mySeat || !!A.view.human); return { free, sim: s, seed }; }
  const mask = Y.rolled ? Y.mask : 0, c0 = cupAt(t);
  // ---- 残したサイコロの置き場(押した順に左から)
  let order = st ? st.order.filter((i) => (mask >> i) & 1) : []; for (let i = 0; i < 5; i++) if ((mask >> i) & 1 && !order.includes(i)) order.push(i);
  let rest = st ? st.rest.slice() : [null, null, null, null, null]; const vals = b.dice.slice();
  if (!t.cup.segs.length) cupPose(t, c0, T.Q0);
  if (R && st) { // ---- 振る
    const list = [], S = R.sim, f = F(t), m = V(...S.mouth), d = V(...S.dir).normalize(), axis = V(0, 1, 0).cross(d).normalize(), ang = V(0, 1, 0).angleTo(d), s = m.z > 0 ? 1 : -1, wait = V(m.x * .7 + 1.0, 1.5, s * (f.z + .2)), sh = V(m.x * .6 + .6, 2.6, s * (f.z + .5)), q1 = new THREE.Quaternion().setFromAxisAngle(axis, ang), g = R.g * sp, tS = g, tP = g + 380 * sp, tR = tP + 130 * sp, tE = tR + S.dur * 1000 * sp;
    order.forEach((i, k) => { if (!t.dice[i].slotted || t.dice[i].slot2 !== k) hold(i, k, 0, list); }); const free = R.free.filter((i) => t.dice[i].g.visible); for (const i of R.free) { t.dice[i].slotted = false; t.dice[i].out = false; }
    const up = free.length ? .55 : 1; list.push({ a: 0, b: g, f: (u) => { const h = ss(0, up, u), p = c0.clone().lerp(wait, h); p.y += Math.sin(Math.PI * h) * .8; cupPose(t, p, T.Q0); } });
    list.push(...gather(t, free.map((i) => t.dice[i]), 90 * sp, sp, () => t.cup.g.position.clone().add(V(0, CH * .92, 0))));
    let last = -1; list.push({ a: tS, b: tP, f: (u) => { const p = wait.clone().lerp(sh, ss(0, .3, u)), w = Math.sin(u * Math.PI * 6), k = ss(0, .15, u) * (1 - ss(.85, 1, u)); p.x += w * .34 * k; p.y += Math.abs(Math.cos(u * Math.PI * 6)) * .32 * k; qa.setFromAxisAngle(T.Z, -w * .3 * k); qb.setFromAxisAngle(axis, -.22 * ss(.55, 1, u)); cupPose(t, p, qb.multiply(qa)); const n = Math.floor(u * 7); if (n !== last && u < 1) { last = n; K.clack('dice', .5 + T.rnd(n + R.seed) * .3, .9 + T.rnd(n) * .2); K.clack('wood', .3, 1); } } });
    // 口が S.mouth に来るように傾ける
    const tip = (h) => { qa.setFromAxisAngle(axis, lerp(-.22, ang, h)); const top = V(0, CH, 0).applyQuaternion(qa), e = m.clone().sub(V(0, CH, 0).applyQuaternion(q1)), p = sh.clone().lerp(e, h); void top; cupPose(t, p, qa); }; list.push({ a: tP, b: tR, f: (u) => tip(Math.pow(u, 1.5)) });
    list.push({ a: tR, b: tR + 170 * sp, f: (u) => { const k = Math.sin(u * Math.PI) * .18, e = m.clone().sub(V(0, CH, 0).applyQuaternion(q1)).addScaledVector(d, k); cupPose(t, e, q1); } });
    const e0 = m.clone().sub(V(0, CH, 0).applyQuaternion(q1)); list.push({ a: tR + 170 * sp, b: tR + 640 * sp, f: (u) => { const h = ss(0, 1, u), p = e0.clone().lerp(c0, h); p.y += Math.sin(Math.PI * h) * 1.1; qa.copy(q1).slerp(T.Q0, ss(0, .8, u)); cupPose(t, p, qa); }, end: (cut) => { if (!cut) K.clack('wood', .25, .9); } });
    let hi = 0; list.push({ a: tR, b: tE, f: (u) => { const x = u * S.dur; R.free.forEach((i, k) => { const p = t.dice[i], o = SIM.pose(S, k, x); p.g.position.set(...o.p); p.g.quaternion.set(...o.q); if (!p.out) { p.out = u >= 1 || p.g.position.clone().sub(m).dot(d) > -.25; p.g.visible = p.shadow.visible = p.out; } p.floor = 0; t.ground(p); }); while (hi < S.hits.length && S.hits[hi].t <= x) { const h = S.hits[hi++]; if (x - h.t < .06) K.clack(h.kind, h.k, .92 + T.rnd(hi) * .2); } } });
    R.free.forEach((i, k) => { rest[i] = S.rest[k]; const p = t.dice[i]; p.slot2 = -1; p.home = poseOf(S.rest[k]); p.yaw = S.rest[k].yaw; }); play(t, list);
    A.land(-1); A.anim(tE / sp + 60);
    // 5 つそろったら、順に跳ねる
    if (vals.every((v) => v === vals[0])) A.later(tE / sp + 60, () => { t.dice.forEach((p, k) => t.go(p, p.home, { delay: k * 70 * sp, dur: 330 * sp, hop: 1.3, ease: 'plain', turn: null })); });
  } else {
    const gone = st && st.rolled && !Y.rolled; // 点を書き込んだ → コップへ戻す
    if (!Y.rolled) { const L = t.dice.filter((p) => p.g.visible); if (gone && !A.reduce && L.length) { const list = [], w = c0.clone().add(V(-1.7, .9, -1.2)); list.push({ a: 0, b: 300 * sp, f: (u) => { const h = ss(0, 1, u), p = c0.clone().lerp(w, h); qa.setFromAxisAngle(T.Z, .5 * h); cupPose(t, p, qa); } }); list.push(...gather(t, L, 150 * sp, sp, () => t.cup.g.position.clone().add(V(0, CH * .9, 0).applyQuaternion(t.cup.g.quaternion)))); const e = 150 + 46 * L.length + 260; list.push({ a: e * sp, b: (e + 330) * sp, f: (u) => { const h = ss(0, 1, u), p = w.clone().lerp(c0, h); p.y += Math.sin(Math.PI * h) * .4; qa.setFromAxisAngle(T.Z, .5 * (1 - h)); cupPose(t, p, qa); }, end: (cut) => { if (!cut) K.clack('wood', .3, .9); } }); play(t, list); A.anim(e + 340); } else L.forEach((p) => { p.g.visible = false; p.shadow.visible = false; }); t.dice.forEach((p) => { p.slotted = false; p.slot2 = -1; }); rest = [null, null, null, null, null]; order = []; }
    else { // 残す・戻す・続きから
      if (rest.some((r, i) => !r && !((mask >> i) & 1)) || rest.some((r) => !r)) { const s = thrown(t, vals, (A.view.moves * 17 + 11) % 99991, true); rest = s.rest; }
      for (let i = 0; i < 5; i++) { const p = t.dice[i], k = order.indexOf(i), want = k >= 0 ? heldPose(t, k, vals[i]) : poseOf(rest[i]), was = p.slot2; p.yaw = rest[i].yaw; p.g.visible = true; p.shadow.visible = true; if (st && st.rolled && !A.reduce && !same(p, want)) { t.go(p, want, { dur: 250 * sp, hop: k >= 0 && was >= 0 ? .25 : 1.05, ease: 'hand', land: () => K.clack(k >= 0 ? 'wood' : 'floor', .32, 1.05) }); } else if (!p.segs.length) t.put(p, want); p.slot2 = k; p.slotted = k >= 0; p.home = want; }
    }
  }
  function hold(i, k, a, list) { const p = t.dice[i], want = heldPose(t, k, vals[i]), f = { p: p.g.position.clone(), q: p.g.quaternion.clone() }; const hop = p.slotted ? .2 : 1; p.slotted = true; p.slot2 = k; p.home = want; list.push({ a, b: a + 240 * sp, f: (u) => { const h = ss(0, 1, u); p.g.position.lerpVectors(f.p, want.p, h); p.g.position.y += Math.sin(Math.PI * u) * hop; p.g.quaternion.slerpQuaternions(f.q, want.q, h); if (u > .5) p.floor = want.floor; t.ground(p); }, end: (cut) => { if (!cut) K.clack('wood', .3, 1.05); } }); }
  t.state = { h: A.handle, mv: A.view.moves, wide: t.wide, order, rest, rolled: Y.rolled };
  // ---- 押す所
  const can = Y.mine && Y.rolled && b.rollsLeft > 0 && !Y.shaking; let html = '';
  if (Y.rolled) for (let i = 0; i < 5; i++) { const p = t.dice[i], q = p.home.p; p.cell = can ? 'die' + i : null; html += T.hit(`data-die="${i}" aria-pressed="${(mask >> i) & 1 ? 'true' : 'false'}"`, [q.x, q.y - H, q.z, 1.12, 1.12, 1], can, `サイコロ ${vals[i]}`).replace('class="t3b"', `class="t3b yd${(mask >> i) & 1 ? ' held' : ''}"`); } else t.dice.forEach((p) => { p.cell = null; });
  t.cup.cell = Y.canRoll ? 'roll1' : null; html += T.hit('data-roll="1"', [c0.x, c0.y, c0.z, CR * 2, CR * 2, CH], Y.canRoll, '振る');
  T.board(t, A, html, Y.tap, { keyOf: (d) => (d.die != null ? 'die' + d.die : 'roll1'), wrap: (v) => `<div class="yacht3${b.players > 2 ? ' p3' : ''}"><div class="y3-tray"><div class="y3-view">${v}</div><div class="y3-bar">${Y.info}${Y.btn}</div></div>${Y.sheet}</div>` });
  // CPU のカーソルが、残すサイコロを押した時: その場で台へ動かす
  const root = document.querySelector('#boardwrap .t3view'); if (root && Y.rolled && !can) { const ob = new MutationObserver((l) => { for (const m of l) { const e = m.target, i = +e.dataset.die, on = e.classList.contains('held'), p = t.dice[i]; if (on === p.slotted) continue; const o = t.state.order; if (on) o.push(i); else o.splice(o.indexOf(i), 1); p.slotted = on; for (let j = 0; j < 5; j++) { const q = t.dice[j], k = o.indexOf(j), w = k >= 0 ? heldPose(t, k, vals[j]) : poseOf(rest[j]); if (q.slot2 !== k || j === i) { q.slot2 = k; t.go(q, w, { dur: 230 * sp, hop: j === i ? 1 : .2, ease: 'hand', land: () => K.clack('wood', .3, 1.05) }); } } } }); root.querySelectorAll('.yd').forEach((e) => ob.observe(e, { attributes: true, attributeFilter: ['class'] })); }
  t.setMarks([], 0); return true;
}
const same = (p, o) => !p.segs.length && p.g.position.distanceToSquared(o.p) < 1e-6 && Math.abs(p.g.quaternion.dot(o.q || T.Q0)) > .9999;
export const defs = () => [def];
