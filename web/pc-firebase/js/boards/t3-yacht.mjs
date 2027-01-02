/* ヨットの場面(2026-12-29): 木の盆(羊毛の布を張った底)・残す目を置く 5 つのくぼみ・革のコップ。サイコロの 1 辺 = 1、布の面が y = 0。
 * 振る: 残していないサイコロがコップへ入る → 革のふたを閉めて振る → ふたを開けて盆へあける。コップの中の転がりから盆に止まるまで、dice-sim.mjs の 1 つの計算(cupThrow)。点を書き込むと、サイコロはコップへ戻り、ふたが閉まる。
 * 点の表・手番・押せる物は fix.js の YACHT.prep(平面の盤と同じ物)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, SIM = K.sim;
const WH = .95, TY = -.55, H = .5, CR = 1.6, RB = 1.04, CH = 3.1, SD = .3, MS = 1060; // 縁の高さ・机の面・サイコロの半分・コップの口・底・高さ(サイコロ 5 個が中に収まる大きさ)・くぼみの深さ・計算の 1 秒を何ミリ秒で見せるか
const INNER = { r0: RB - .13, r1: CR - .18, y0: .19, h: CH }; // コップの内側
// 盆の形: 横長(スマホの縦など)と、四角に近い形(パソコン)。x・z = 布の半分の広さ、f = 手前の台の奥行き
const FORM = { wide: { x: 5.4, z: 2.5, f: 2.5 }, box: { x: 4.75, z: 3.55, f: 2.5 } };
const F = (t) => FORM[t.wide ? 'wide' : 'box'], SW = 1.36;
const slotAt = (t, i) => { const f = F(t); return V(-f.x + .72 + i * SW, WH - SD, f.z + .34 + f.f / 2); };
const cupAt = (t) => { const f = F(t); return V(f.x - 1.28, WH - .16, f.z + .34 + f.f / 2); };

function tray(sc, f) {
  const g = new THREE.Group(), wood = (rep, c, off) => T.phy({ map: T.tex('walnut', { rep: [rep, rep], off }), color: c, roughness: .42, clearcoat: .3, clearcoatRoughness: .28 }), rim = wood(.16, '#cf9a74'), slab = wood(.088, '#d29b76', [.5, .5]); // 板は木目の絵の 1 枚に収める(絵の継ぎ目が線に見えないように)
  const cloth = T.std({ map: T.tex('felt', { rep: [f.x * .62, f.z * .62] }), normalMap: T.tex('felt-n', { color: false, rep: [f.x * .62, f.z * .62] }), normalScale: new THREE.Vector2(.3, .3), color: '#7c3b40', roughness: .96, envMapIntensity: .3 });
  g.add(T.mesh(T.flat(f.x * 2 + .1, f.z * 2 + .1), cloth, { cast: false }));
  // 盆の外の縁(手前の台まで 1 つの枠で囲む)と、布と台の間の仕切り
  const D = f.z * 2 + .34 + f.f, cz = (.34 + f.f) / 2, prof = [[0, -.02], [0, WH - .14, 1], [.015, WH - .05], [.07, WH], [.2, WH + .02], [.34, WH], [.42, WH - .08], [.44, WH - .22], [.44, TY + .16], [.4, TY]];
  const fr = T.mesh(P.moulding(f.x * 2, D, prof, { r0: .1, r1: .5, seg: 12, uvs: .16 }), rim); fr.position.z = cz; g.add(fr);
  // 手前の台: 四角いくぼみ 5 つと、コップを置く丸いくぼみ
  const z0 = f.z, z1 = f.z + .34 + f.f + .01, mid = (z0 + z1) / 2, hz = f.z + .34 + f.f / 2, cc = f.x - 1.28, w = f.x + .01, y = WH - .01, sq = 1.2, cR = RB + .1, x0 = -f.x + .72 - SW / 2;
  const body = T.mesh(T.loft(T.rounded(T.rectPts(w * 2, z1 - z0), .02, 2), [{ y: 0, d: 0 }, { y: WH - .1, d: 0 }, { y: WH - .05, d: .012 }, { y: WH - .02, d: .04 }, { y, d: .07, a: 1.5 }], { cap: false, uvs: 1 }), slab); body.position.z = mid; g.add(body);
  // 上の面は、くぼみごとに分けて張る(1 枚に穴を 6 つあけると、面の割り方がくずれる)
  const pos = [], idx = [], quad = (a, b, c, d) => { const n = pos.length / 3; for (const [px, pz] of [[a, b], [c, b], [c, d], [a, d]]) pos.push(px, y, pz); idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
  const cell = (a, b, c, d, ring, cx) => { const n = pos.length / 3, m = ring.length; for (const [px, pz] of ring) { const qx = cx + px, qz = hz + pz, k = Math.min(px > 0 ? (c - cx) / px : px < 0 ? (a - cx) / px : 1e9, pz > 0 ? (d - hz) / pz : pz < 0 ? (b - hz) / pz : 1e9); pos.push(qx, y, qz, cx + px * k, y, hz + pz * k); } for (let i = 0; i < m; i++) { const u = n + i * 2, v = n + (i + 1) % m * 2; idx.push(u, u + 1, v, v, u + 1, v + 1); } for (const [px, pz] of [[a, b], [c, b], [c, d], [a, d]]) { let bi = 0, bd = -1e9; ring.forEach(([rx, rz], i) => { const nx = ring[(i + 1) % m], q = Math.sign(px - cx) === Math.sign(rx + nx[0]) && Math.sign(pz - hz) === Math.sign(rz + nx[1]); const s1 = Math.abs(Math.atan2(rz + nx[1], rx + nx[0]) - Math.atan2(pz - hz, px - cx)); if (q && -s1 > bd) { bd = -s1; bi = i; } }); const at = pos.length / 3; pos.push(px, y, pz); idx.push(n + bi * 2 + 1, at, n + (bi + 1) % m * 2 + 1); } };
  const H4 = .68, ring = T.rounded(T.rectPts(sq, sq), .14, 6), za = z0 + .07, zb = z1 + .06; // 左右と手前は縁の下まで張る(すき間の線を出さない)
  for (let i = 0; i < 5; i++) { const a = x0 + i * SW; cell(a, hz - H4, a + SW, hz + H4, ring, a + SW / 2); quad(a, za, a + SW, hz - H4); quad(a, hz + H4, a + SW, zb); }
  const xe = x0 + 5 * SW, wx = w + .06; quad(-wx, za, x0, zb); cell(xe, za, wx, zb, T.circlePts(cR, T.sm(72, 36)), cc);
  const lid = new THREE.BufferGeometry(), P3 = new Float32Array(pos); lid.setAttribute('position', new THREE.BufferAttribute(P3, 3)); lid.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); lid.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2).map((_, i) => (i % 2 ? pos[(i - 1) / 2 * 3 + 2] - mid : pos[i / 2 * 3])), 2));
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if ((pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) - (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) > 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; } lid.setIndex(idx); g.add(T.mesh(lid, slab));
  const wall = T.phy({ map: T.tex('walnut', { rep: [.5, .5] }), color: '#6d4632', roughness: .5 }), pad = T.std({ map: T.tex('felt', { rep: [.5, .5] }), color: '#8d474b', roughness: .95, envMapIntensity: .3 });
  for (let i = 0; i < 5; i++) { const s = T.mesh(P.moulding(1.2, 1.2, [[0, WH - SD - .02], [0, WH - .03], [.001, WH - .011]], { r0: .14, r1: .14, seg: 6, uvs: .3 }), wall, { at: [-f.x + .72 + i * SW, 0, f.z + .34 + f.f / 2], cast: false }); s.material.side = THREE.DoubleSide; g.add(s); g.add(T.mesh(T.flat(1.2, 1.2), pad, { cast: false, at: [-f.x + .72 + i * SW, WH - SD, f.z + .34 + f.f / 2] })); }
  const R = cR; g.add(T.mesh(T.lathe([[R, WH - .012], [R - .001, WH - .03], [R - .002, WH - .17]], T.sm(72, 36)), wall, { cast: false, at: [cc, 0, hz] }));
  const dent = new THREE.CircleGeometry(R, T.sm(72, 36)); dent.rotateX(-Math.PI / 2); g.add(T.mesh(dent, pad, { cast: false, at: [cc, WH - .16, hz] })); wall.side = THREE.DoubleSide;
  sc.add(g); return g;
}
const def = {
  name: 'yacht', phone: 1536, ink: ['#fff6e4', '#ecdcc2'], bg: '#3f6c86', light: { at: [-6, 13, -4.6], key: 2.4, color: '#fff2dd', fill: .6, sky: '#fff8ec', ground: '#8a6a50', env: .5, span: 9.5, soft: 2.6 },
  need() { for (const n of ['walnut', 'felt', 'leather']) T.tex(n); for (const n of ['felt-n', 'leather-n']) T.tex(n, { color: false }); },
  build(sc) { P.ground(sc, TY, 'twill', '#3f6c86'); sc.form = { wide: tray(sc, FORM.wide), box: tray(sc, FORM.box) }; sc.skin = K.skin(); sc.cup = sc.piece(K.cup(CR, CH, { base: RB, lid: true }), 'cup', { foot: 2.5, blobOp: .6 }); sc.dice = [0, 1, 2, 3, 4].map((i) => { const p = sc.piece(K.die(sc.skin), 'die', { foot: 1.24, blobOp: .55 }); p.rest = H; p.i = i; p.g.visible = false; p.shadow.visible = false; return p; }); },
  view({ sc }) { const f = F(sc), x = f.x + .46, z0 = -f.z - .46, z1 = f.z + .34 + f.f + .46; return { pitch: 1.17, fov: 17, pts: [[-x, WH, z0], [x, WH, z0], [-x, WH, z1], [x, WH, z1], [-x, TY, z1], [x, TY, z1]], pad: [.012, .012, .012, .012], key: sc.wide ? 'w' : 'b' }; },
  cell(ray, t, on, cx, cy) { let p = on(cx, cy, WH + .2); const f = F(t); if (p && p.z > f.z + .2) { const c = cupAt(t); if (Math.hypot(p.x - c.x, p.z - c.z) < 1.4) return 'roll1'; const i = Math.floor((p.x + f.x - .72) / SW + .5), h = t.dice.find((q) => q.slot2 === i); return h ? 'die' + h.i : null; } p = on(cx, cy, H); if (!p) return null; let k = null, bd = .9; for (const d of t.dice) if (d.g.visible && !d.cupped && d.slot2 < 0) { const q = Math.hypot(d.g.position.x - p.x, d.g.position.z - p.z); if (q < bd) { bd = q; k = 'die' + d.i; } } return k; },
  hover(k, t) { if (k === 'roll1') { const c = cupAt(t); return T.mark('hover', c.setY(WH + .02), { shape: 'spot', r: RB + .34 }); } const d = t.dice[+k.slice(3)]; if (!d) return null; const g = new THREE.Group(), m = T.mark('hover', V(0, 0, 0), { w: 1.34, d: 1.34 }); const q = d.home || { p: d.g.position }; g.add(m); g.position.set(q.p.x, (d.slot2 >= 0 ? WH - SD : 0) + .02, q.p.z); g.rotation.y = d.slot2 >= 0 ? 0 : d.yaw || 0; return g; },
};
/** 止まった所(同じ種なら同じ所)。me = 手前から投げる */
function thrown(t, vals, seed, near) {
  const f = F(t), s = near ? 1 : -1, side = (SIM.rng(seed * 7 + 3)() - .5) * 1.6, mouth = [f.x * -.12 + side, 2.5, s * (f.z - .1)], dir = [-.3 - side * .06, -.42, -s * .86], c = cupAt(t);
  return Object.assign(SIM.throwDice(vals, { seed, box: { x: f.x - .02, z: f.z - .02 }, wallH: WH + .6, max: 3, start: K.pour(mouth, dir, { v: 17 }), fit: (B) => B.every((b, i) => Math.abs(b.p[0]) < f.x - .62 && Math.abs(b.p[2]) < f.z - .62 && !(b.p[0] > c.x - 2.7 && b.p[2] > f.z - 2.75) && B.every((q, j) => j >= i || Math.hypot(b.p[0] - q.p[0], b.p[2] - q.p[2]) > 1.28)) }), { mouth, dir });
}
/** コップの中で落ち着いた 5 個の姿(コップの底の真ん中から見た場所) */
let inCup0 = null; const still = { p: [0, 0, 0], q: [0, 0, 0, 1] };
function inCup() { if (!inCup0) { let best = 1e9; for (let k = 1; k < 6; k++) { const e = SIM.settle(5, { seed: k * 3, cup: { ...INNER, lid: 1e9, at: () => still }, start: (r, i) => ({ p: [(r() - .5) * .4, 1 + i * .44, (r() - .5) * .4], q: SIM.axis(r() - .5, r() - .5, r() - .5, r() * 6), v: [0, 0, 0], w: [0, 0, 0] }) }).end, m = Math.max(...e.map((d) => d.p[1])); if (m < best) { best = m; inCup0 = e; } } } return inCup0; }
/** 振って投げる。rest = 初めからコップの中にある姿(無ければ、盆から enter 秒に入る) */
function roll(t, vals, seed, rest) { // だれの番でも手前で振る(奥で振ると、上の名札とコップが重なる)
  const f = F(t), side = (SIM.rng(seed * 7 + 3)() - .5) * 1.6, mouth = [f.x * -.12 + side, 2.4, f.z - 1.3], c = cupAt(t), enter = rest ? null : vals.map((_, i) => .36 + i * .055);
  return SIM.cupThrow(vals, { seed, cup: INNER, home: c.toArray(), wait: [mouth[0] * .7 + 2, 1.5, f.z + .2], shake: [mouth[0] * .6 + .7, 3, f.z + .5], hold: [-.32, .62, -.72], mouth, dir: [-.3 - side * .06, -.42, -.86], g: rest ? .28 : enter[enter.length - 1] + .14, sh: 1.25, tip: .2, rest, enter, box: { x: f.x - .02, z: f.z - .02 }, wallH: WH + .6, fit: (B) => B.every((b, i) => Math.abs(b.p[0]) < f.x - .62 && Math.abs(b.p[2]) < f.z - .62 && !(b.p[0] > c.x - 2.7 && b.p[2] > f.z - 2.75) && B.every((q, j) => j >= i || Math.hypot(b.p[0] - q.p[0], b.p[2] - q.p[2]) > 1.28)) });
}
const cupped = (p, on) => { p.cupped = on; p.fade = on ? 0 : 1; p.g.visible = true; }; // コップの中では、盆に落ちる影の絵を出さない
/** 計算の中の当たる音。コップの中は小さく、続けて鳴りすぎない */
const rattle = (S, empty) => { let hi = 0, last = -1; return (x) => { while (hi < S.hits.length && S.hits[hi].t <= x) { const h = S.hits[hi++]; if (x - h.t > .06) continue; const c = h.t < empty; if (c && (h.t - last < .05 || h.k < .16)) continue; last = h.t; K.clack(h.kind === 'cup' ? 'wall' : h.kind, h.k * (c ? .62 : 1), .9 + T.rnd(hi) * .2); } }; };
const poseOf = (r) => ({ p: V(...r.p), q: K.Q(r.q), floor: 0 });
const heldPose = (t, k, v) => ({ p: slotAt(t, k).setY(WH - SD + H), q: K.upQ(v), floor: WH - SD });

const qa = new THREE.Quaternion(), qp = V(0, 0, 0);
const lerp = (a, b, u) => a + (b - a) * u;

/** 1 個を、いまの姿から to() の所へ、弧を描いて運ぶ */
function fly(t, p, k, a, b, to) { let o = null; const ax = V(T.rnd(k + 3) - .5, 0, T.rnd(k + 8) - .5).normalize(); return { a, b, f: (u) => { if (!o) o = { p: p.g.position.clone(), q: p.g.quaternion.clone(), w: to() }; const h = ss(0, 1, u); p.g.position.lerpVectors(o.p, o.w.p, h); p.g.position.y = lerp(o.p.y, o.w.p.y, Math.pow(h, .8)) + Math.sin(Math.PI * h) * .9; p.g.quaternion.slerpQuaternions(o.q, o.w.q, h).premultiply(qa.setFromAxisAngle(ax, Math.sin(Math.PI * u) * 1.2)); p.fade = 1 - h; p.floor = 0; t.ground(p); } }; }
const cupPose = (t, p, q) => { const c = t.cup; c.g.position.copy(p); if (q) c.g.quaternion.copy(q); c.floor = p.z > F(t).z + .1 ? WH - .16 : 0; t.ground(c); };

/** ふた: open = 0(閉) 〜 1(開)。yaw = 蝶番の向き(あける向きの反対側 = 傾けた時の上側) */
const lidPose = (t, open, yaw) => { const l = t.lid; l.hinge.rotation.x = open * 3.7; if (yaw != null) l.yaw.rotation.y = yaw; }, hingeYaw = (d) => Math.atan2(-d[0], -d[2]);

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; t.lid = t.lid || K.lidOf(t.cup.g); t.wide = innerHeight > innerWidth; t.form.wide.visible = t.wide; t.form.box.visible = !t.wide; t.b = b;
  if (t.stop) t.stop(); t.finish(); const sp = A.speed, st = t.state && t.state.h === A.handle && t.state.wide === t.wide ? t.state : null; let R = null, total = 0;
  const Y = window.YACHT.prep(b, A, { keep: '残すサイコロを押す', ms: ({ mask, old }) => { if (A.reduce) return 0; const free = [0, 1, 2, 3, 4].filter((i) => old.turn !== b.turn || !((mask >> i) & 1)); R = make(free); return (total = R.sim.dur * MS + 40); } });
  function make(free) { const seed = (A.view.moves * 17 + 11) % 99991, first = free.every((i) => t.dice[i].cupped || !t.dice[i].g.visible); return { free, first, seed, sim: roll(t, free.map((i) => b.dice[i]), seed, first ? free.map((i) => (t.inCup || inCup())[i]) : null) }; }
  const mask = Y.rolled ? Y.mask : 0, c0 = cupAt(t);
  // ---- 残したサイコロの置き場(押した順に左から)
  let order = st ? st.order.filter((i) => (mask >> i) & 1) : []; for (let i = 0; i < 5; i++) if ((mask >> i) & 1 && !order.includes(i)) order.push(i);
  let rest = st ? st.rest.slice() : [null, null, null, null, null]; const vals = b.dice.slice();
  if (!t.cup.segs.length) { cupPose(t, c0, T.Q0); lidPose(t, 0); }
  if (R && st) { // ---- 振る
    const list = [], S = R.sim, X = MS * sp, tE = S.dur * X, D = R.free.map((i) => t.dice[i]);
    order.forEach((i, k) => { if (!t.dice[i].slotted || t.dice[i].slot2 !== k) hold(i, k, 0, list); }); D.forEach((p) => { p.slotted = false; });
    const at = (r) => ({ p: V(...r.p), q: K.Q(r.q) }), enter = D.map((p, k) => (R.first ? 0 : .36 + k * .055)), ring = rattle(S, S.empty); if (!R.first) D.forEach((p, k) => list.push(fly(t, p, k, (enter[k] - .32) * X, enter[k] * X, () => at(S.turned(k, enter[k])))));
    list.push({ a: 0, b: tE, f: (u) => { const x = u * S.dur; D.forEach((p, k) => { if (x < enter[k]) return; const o = S.turned(k, x), z = x - S.out[k]; p.g.position.set(...o.p); p.g.quaternion.set(...o.q); cupped(p, z < 0); if (z >= 0) p.fade = Math.min(1, z / .1); p.floor = 0; t.ground(p); }); ring(x); } });
    // コップ: 計算と同じ姿 → 全部出たら置き場へ戻る
    const y0 = t.lid.yaw.rotation.y, y1 = y0 + Math.atan2(Math.sin(hingeYaw(S.dir) - y0), Math.cos(hingeYaw(S.dir) - y0)), shut = enter[enter.length - 1] + .06, lidAt = (x) => Math.max(R.first ? 0 : ss(0, .2, x) * (1 - ss(shut, shut + .2, x)), ss(S.tP - .05, S.tP + .12, x)); if (!R.first) list.push({ a: 0, b: (shut + .17) * X, f: () => {}, end: (cut) => { if (!cut) K.clack('wall', .4, .8); } });
    const tB = S.empty + .07, k1 = S.at(tB), e0 = V(...k1.p), eq = K.Q(k1.q); list.push({ a: 0, b: tB * X, f: (u) => { const k = S.at(u * tB); cupPose(t, qp.set(...k.p), qa.set(...k.q)); lidPose(t, lidAt(u * tB), lerp(y0, y1, ss(0, S.tS, u * tB))); } });
    list.push({ a: tB * X, b: (tB + .62) * X, f: (u) => { const h = ss(0, 1, u), p = e0.clone().lerp(c0, h); p.y += Math.sin(Math.PI * h) * 1.1; qa.copy(eq).slerp(T.Q0, ss(0, .8, u)); cupPose(t, p, qa); lidPose(t, 1 - ss(.35, .9, u), y1); }, end: (cut) => { lidPose(t, 0); if (!cut) K.clack('wood', .25, .9); } });
    R.free.forEach((i, k) => { rest[i] = S.rest[k]; const p = t.dice[i]; p.slot2 = -1; p.home = poseOf(S.rest[k]); p.yaw = S.rest[k].yaw; }); K.play(t, list);
    A.land(-1); A.anim(tE / sp + 60);
    // 5 つそろったら、順に跳ねる
    if (vals.every((v) => v === vals[0])) A.later(tE / sp + 60, () => { t.dice.forEach((p, k) => t.go(p, p.home, { delay: k * 70 * sp, dur: 330 * sp, hop: 1.3, ease: 'plain', turn: null })); });
  } else {
    const gone = st && st.rolled && !Y.rolled; // 点を書き込んだ → コップへ戻す
    if (!Y.rolled) { const L = t.dice.filter((p) => p.g.visible && !p.cupped), home = () => t.dice.forEach((p, i) => { const r = (t.inCup || inCup())[i]; p.segs = []; cupped(p, true); t.pose(p, { p: V(...r.p).add(c0), q: K.Q(r.q), floor: 0 }); });
      if (gone && !A.reduce && L.length === 5) { // コップを傾けて受け、立てて置く。中で落ち着くまで計算する
        const X = MS * sp, w = c0.clone().add(V(-1.6, .9, -1.1)), en = (k) => .4 + k * .06, e = en(4) + .26, end = e + .34 + .55, ps = V(0, 0, 0), qs = new THREE.Quaternion(), cup = (x) => { const h = x < e ? ss(0, .3, x) : 1 - ss(e, e + .34, x); ps.lerpVectors(c0, w, h); if (x > e) ps.y += Math.sin(Math.PI * h) * .3; qs.setFromAxisAngle(T.Z, .5 * h); return { p: ps.toArray(), q: qs.toArray() }; };
        const S = SIM.settle(5, { seed: A.view.moves + 3, max: end, cup: { ...INNER, lid: 1e9, at: cup }, start: (rnd, k) => { const c = cup(en(k)), p = V((rnd() - .5) * .5, CH - .2, (rnd() - .5) * .5).applyQuaternion(qs).add(ps); return { p: p.toArray(), q: SIM.mul(SIM.axis(rnd() - .5, rnd() - .5, rnd() - .5, rnd() * 6), c.q), v: [2, -9, 0], w: [(rnd() - .5) * 12, (rnd() - .5) * 8, (rnd() - .5) * 12], t0: en(k) }; } }), list = [], ring = rattle(S, 9);
        t.inCup = L.map((p, k) => S.end[k]); const by = []; L.forEach((p, k) => { by[p.i] = { p: V(...S.end[k].p).sub(c0).toArray(), q: S.end[k].q }; }); t.inCup = by;
        L.forEach((p, k) => list.push(fly(t, p, k, (en(k) - .3) * X, en(k) * X, () => { const r = SIM.pose(S, k, en(k)); return { p: V(...r.p), q: K.Q(r.q) }; })));
        list.push({ a: 0, b: end * X, f: (u) => { const x = u * end, c = cup(x); cupPose(t, qp.set(...c.p), qa.set(...c.q)); lidPose(t, ss(0, .25, x) * (1 - ss(e + .02, e + .3, x))); L.forEach((p, k) => { if (x < en(k)) return; const r = SIM.pose(S, k, x); cupped(p, true); p.g.position.set(...r.p); p.g.quaternion.set(...r.q); t.ground(p); }); ring(x); }, end: () => { home(); lidPose(t, 0); } }, { a: (e + .34) * X, b: (e + .34) * X, f: () => {}, end: (cut) => { if (!cut) K.clack('wood', .3, .9); } }); K.play(t, list); A.anim((e + .4) * MS);
      } else home(); t.dice.forEach((p) => { p.slotted = false; p.slot2 = -1; }); rest = [null, null, null, null, null]; order = []; }
    else { // 残す・戻す・続きから
      if (rest.some((r, i) => !r && !((mask >> i) & 1)) || rest.some((r) => !r)) { const s = thrown(t, vals, (A.view.moves * 17 + 11) % 99991, true); rest = s.rest; }
      for (let i = 0; i < 5; i++) { const p = t.dice[i], k = order.indexOf(i), want = k >= 0 ? heldPose(t, k, vals[i]) : poseOf(rest[i]), was = p.slot2; p.yaw = rest[i].yaw; cupped(p, false); if (st && st.rolled && !A.reduce && !same(p, want)) { t.go(p, want, { dur: 250 * sp, hop: k >= 0 && was >= 0 ? .25 : 1.05, ease: 'hand', land: () => K.clack(k >= 0 ? 'wood' : 'floor', .32, 1.05) }); } else if (!p.segs.length) t.put(p, want); p.slot2 = k; p.slotted = k >= 0; p.home = want; }
    }
  }
  function hold(i, k, a, list) { const p = t.dice[i], want = heldPose(t, k, vals[i]), f = { p: p.g.position.clone(), q: p.g.quaternion.clone() }; const hop = p.slotted ? .2 : 1; p.slotted = true; p.slot2 = k; p.home = want; list.push({ a, b: a + 240 * sp, f: (u) => { const h = ss(0, 1, u); p.g.position.lerpVectors(f.p, want.p, h); p.g.position.y += Math.sin(Math.PI * u) * hop; p.g.quaternion.slerpQuaternions(f.q, want.q, h); if (u > .5) p.floor = want.floor; t.ground(p); }, end: (cut) => { if (!cut) K.clack('wood', .3, 1.05); } }); }
  t.state = { h: A.handle, mv: A.view.moves, wide: t.wide, order, rest, rolled: Y.rolled };
  // ---- 押す所
  const can = Y.mine && Y.rolled && !Y.shaking; // 3 回振ったあとも、見やすいように手前へ移せる(もう振れないので、点には関わらない)
  let html = '';
  if (Y.rolled) for (let i = 0; i < 5; i++) { const p = t.dice[i], q = p.home.p; p.cell = can ? 'die' + i : null; html += T.hit(`data-die="${i}" aria-pressed="${(mask >> i) & 1 ? 'true' : 'false'}"`, [q.x, q.y - H, q.z, 1.12, 1.12, 1], can, `サイコロ ${vals[i]}`).replace('class="t3b"', `class="t3b yd${(mask >> i) & 1 ? ' held' : ''}"`); } else t.dice.forEach((p) => { p.cell = null; });
  t.cup.cell = Y.canRoll ? 'roll1' : null; html += T.hit('data-roll="1"', [c0.x, c0.y, c0.z, CR * 2, CR * 2, CH], Y.canRoll, '振る');
  T.board(t, A, html, Y.tap, { keyOf: (d) => (d.die != null ? 'die' + d.die : 'roll1'), wrap: (v) => `<div class="yacht3${b.players > 2 ? ' p3' : ''}"><div class="y3-tray"><div class="y3-view">${v}</div><div class="y3-bar">${Y.info}${Y.btn}</div></div>${Y.sheet}</div>` });
  // CPU のカーソルが、残すサイコロを押した時: その場で台へ動かす
  const root = document.querySelector('#boardwrap .t3view'); if (root && Y.rolled && !can) { const ob = new MutationObserver((l) => { for (const m of l) { const e = m.target, i = +e.dataset.die, on = e.classList.contains('held'), p = t.dice[i]; if (on === p.slotted) continue; const o = t.state.order; if (on) o.push(i); else o.splice(o.indexOf(i), 1); p.slotted = on; for (let j = 0; j < 5; j++) { const q = t.dice[j], k = o.indexOf(j), w = k >= 0 ? heldPose(t, k, vals[j]) : poseOf(rest[j]); if (q.slot2 !== k || j === i) { q.slot2 = k; t.go(q, w, { dur: 230 * sp, hop: j === i ? 1 : .2, ease: 'hand', land: () => K.clack('wood', .3, 1.05) }); } } } }); root.querySelectorAll('.yd').forEach((e) => ob.observe(e, { attributes: true, attributeFilter: ['class'] })); }
  t.setMarks([], 0); return true;
}
const same = (p, o) => !p.segs.length && p.g.position.distanceToSquared(o.p) < 1e-6 && Math.abs(p.g.quaternion.dot(o.q || T.Q0)) > .9999;
export const defs = () => [def];
