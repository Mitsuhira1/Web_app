/* ヨットの場面(2026-12-29): 木の盆(羊毛の布を張った底)・残す目を置く 5 つのくぼみ・革のコップ。サイコロの 1 辺 = 1、布の面が y = 0。
 * 動き(2027-01-02 に作り直し): 実物の手つきをそのまま追う。サイコロは自分で飛ばない。
 *  - 振り直す: コップを盆に寝かせ、残していないサイコロを手で掃き込む(SIM.scoop)→ 起こしながらふたを閉めて振る → 右から左へ振り出す(SIM.cupThrow)→ コップを置き場へ戻し、ふたを閉める
 *  - 残す: 指でつまんで、くぼみの真上から下ろす(K.pinch)。ほかの目は詰めない(くぼみの木をすり抜けるため)
 *  - 点を書き込む: 台の目をつまみ上げて盆の目と一緒に掃き込み、コップを置き場へ戻す
 *  - ふたは、蝶番で付いた革のふたの重さで開き閉じする(SIM.lidSwing)。蝶番の場所はコップに付いたまま
 * 点の表・手番・押せる物は fix.js の YACHT.prep(平面の盤と同じ物)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, SIM = K.sim;
const WH = .95, TY = -.55, H = .5, CR = 1.6, RB = 1.04, CH = 3.1, SD = .3, MS = 1000; // 縁の高さ・机の面・サイコロの半分・コップの口・底・高さ(サイコロ 5 個が中に収まる大きさ)・くぼみの深さ・計算の 1 秒を何ミリ秒で見せるか
const CUP = { r0: RB - .13, r1: CR - .18, y0: .19, h: CH, rb: RB + .06 }, GV = 200, HINGE = 1.1; // コップの内側・重力・置いてある時の蝶番の向き(右手前)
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
const fits = (t) => { const f = F(t), c = cupAt(t); return (B) => B.every((b, i) => Math.abs(b.p[0]) < f.x - .6 && Math.abs(b.p[2]) < f.z - .6 && !(b.p[0] > c.x - 2.9 && b.p[2] > f.z - 2.9) && B.every((q, j) => j >= i || Math.hypot(b.p[0] - q.p[0], b.p[2] - q.p[2]) > 1.15)); }; // コップの陰に止まる投げ方は捨てる
/** コップを振って盆へあける(右手前から左奥へ)。だれの番でも手前で振る(奥で振ると、上の名札とコップが重なる。ユーザーの指示) */
const heave = (t, n, seed, o) => { const f = F(t), j = SIM.rng(seed * 7 + 3)() - .5; return SIM.cupThrow(Array(n).fill(1), Object.assign({ seed, g: GV, cup: CUP, hold: { c: [2.3 + j * .3, 3.9, f.z - .3], d: [-.34, .86, -.36] }, pour: (r) => ({ mouth: [1.5 + (r() - .5) * .8, 2, f.z - (t.wide ? 1.75 : 2.3) + (r() - .5) * .8], dir: [-.82, -.42, -.3 + (r() - .5) * .5] }), grip: .24, sh: .95, tip: .12, wind: 1.5, box: { x: f.x - .02, z: f.z - .02 }, wallH: WH + .6, fit: fits(t) }, o)); };
/** コップの中で落ち着いた 5 個の姿(コップの底の真ん中から見た場所) */
let inCup0 = null; const still = { p: [0, 0, 0], q: [0, 0, 0, 1] };
function inCup() { if (!inCup0) { let best = 1e9; for (let k = 1; k < 6; k++) { const e = SIM.settle(5, { seed: k * 3, cup: { ...CUP, lid: 1e9, at: () => still }, start: (r, i) => ({ p: [(r() - .5) * .4, 1 + i * .44, (r() - .5) * .4], q: SIM.axis(r() - .5, r() - .5, r() - .5, r() * 6), v: [0, 0, 0], w: [0, 0, 0] }) }).end, m = Math.max(...e.map((d) => d.p[1])); if (m < best) { best = m; inCup0 = e; } } } return inCup0; }
/** コップを寝かせる所: 口をサイコロの方へ向け、胴の下にサイコロが来ない所のうち、手の動きがいちばん短い所。pts = [[x, _, z, 台の上か]…] */
function lieAt(t, pts, skip = 0) {
  const f = F(t), home = cupAt(t), ro = 1.72, rb = 1.2, all = []; for (let a = 0; a < 28; a++) { const an = a / 28 * Math.PI * 2, d = [Math.cos(an), Math.sin(an)], e = [-d[1], d[0]]; for (let x = -f.x + ro; x <= f.x - ro + .01; x += .55) for (let z = -f.z + ro; z <= f.z - ro + .01; z += .55) {
    const bx = x - d[0] * CH, bz = z - d[1] * CH; if (Math.abs(bx) > f.x - rb || Math.abs(bz) > f.z - rb || Math.abs(x) + Math.abs(e[0]) * ro > f.x || Math.abs(z) + Math.abs(e[1]) * ro > f.z) continue; let c = Math.hypot(bx - home.x, bz - home.z) * .55;
    for (const p of pts) { const rx = p[0] - x, rz = p[2] - z, s = rx * d[0] + rz * d[1], l = Math.abs(rx * e[0] + rz * e[1]), w = s > 0 ? 0 : rb + (ro - rb) * Math.max(0, 1 + s / CH); if (!p[3] && s < .62 && s > -CH - .7 && l < w + .72) c += 90; c += Math.hypot(x + d[0] * 1.2 - p[0], z + d[1] * 1.2 - p[2]) * .5 + (s < .6 ? 1.2 : 0); } all.push({ c, m: [x, z], d }); } }
  all.sort((p, q) => p.c - q.c); return all[Math.min(skip, all.length - 1)];
}
/** 盆と台のサイコロ(いまの姿)を、寝かせたコップへ掃き込む */
function sweep(t, D, seed) {
  const f = F(t), up = D.map((d) => d.p[2] > f.z - .5), pts = D.map((d, i) => [d.p[0], 0, up[i] ? f.z - .9 : d.p[2], up[i]]), way = D.map((d, i) => (up[i] ? [[d.p[0], Math.max(d.p[1], WH + 1.25), d.p[2] - .25], [d.p[0] + .3, WH + .75, f.z - .9]] : [])); let r = null;
  for (let k = 0; k < 4 && !(r && r.ok); k++) r = SIM.scoop(D, { seed: seed + k, g: GV, cup: CUP, from: { p: cupAt(t).toArray(), q: [0, 0, 0, 1] }, lie: lieAt(t, pts, k * 9), way, down: .25, box: { x: f.x - .02, z: f.z - .02 }, wallH: WH + .6, tries: 5 }); return r;
}
const hingeYaw = (d) => Math.atan2(-d[0], -d[2]), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (a, b, x) => ss(a, b, x);
/** コップ 1 まわりの台本: 掃き込む(D がある時)→ 振って投げる(n 個)か、そのまま置き場へ戻す → ふた。返り値は全部「秒」で、at(x) = コップの姿、th(x) = ふたの角、die(k, x) = サイコロの姿 */
function plan(t, { D = null, rest = null, seed, toss }) {
  const c0 = cupAt(t).toArray(), home = { p: c0, q: [0, 0, 0, 1] }, S1 = D ? sweep(t, D, seed) : null, T1 = S1 ? S1.dur : 0, n = (D || rest).length, from = S1 ? S1.at(T1) : home;
  const S2 = toss ? heave(t, n, seed, { from, rest, now: S1 ? S1.B : null }) : null, tB = S2 ? T1 + S2.empty + .05 : T1, sec = S2 ? .5 : .44, back = SIM.carryCup(S2 ? S2.at(S2.empty + .05) : from, home, CH, sec, .4), tH = tB + sec, end = tH + .2;
  // 置いた後、重さで少しだけ揺れて止まる
  const at = (x) => { if (x < T1) return S1.at(x); if (x < tB) return S2.at(x - T1); const k = back(x - tB), z = x - tH; if (z > 0) k.q = SIM.axis(1, 0, .6, .03 * Math.exp(-z * 17) * Math.sin(z * 44)); return k; };
  const S3 = S2 ? null : SIM.settle(n, { seed, g: GV, max: end - T1, cup: { ...CUP, lid: 1e9, at: (x) => at(x + T1) }, start: (r, i) => S1.B[i] });
  const sL = S1 ? wrap(hingeYaw([S1.lie.q ? SIM.turn(S1.lie.q, 0, 1, 0)[0] : -1, 0, SIM.turn(S1.lie.q, 0, 1, 0)[2]]) - HINGE) : 0, sP = S2 ? wrap(hingeYaw(S2.dir) - HINGE) : 0, tP = S2 ? T1 + S2.tP : 0;
  const spin = (x) => (x < T1 ? sL * sm(0, S1.down, x) : x < tB ? sL + (sP - sL) * sm(T1, T1 + S2.tS + .4, x) : (S2 ? sP : sL) * (1 - sm(tB, tB + sec * .8, x))), full = (x) => { const k = at(x); return { p: k.p, q: SIM.mul(k.q, SIM.axis(0, 1, 0, spin(x))) }; };
  const hands = []; if (S1) hands.push([.02, 'open'], [T1 + (S2 ? .02 : .1), 'shut']); if (S2) hands.push([tP - .17, 'open'], [tB + .2, 'shut']);
  const lid = SIM.lidSwing(full, end, { yaw: HINGE, r: CR + .09, y: CH - .06, g: GV, open: 4.25, hands }), hits = []; let last = -1;
  const add = (t0, k, kind, g = 1, r = 1) => hits.push({ t: t0, k: Math.min(1, k * g), kind, r });
  if (S1) { add(S1.down, .3, 'floor', 1, .8); for (const h of S1.hits) add(h.t, h.k, h.kind === 'cup' ? 'wall' : h.kind, .6); }
  for (const h of (S2 || S3).hits) { const x = T1 + h.t, inn = S3 || h.t < S2.empty; if (inn && h.kind !== 'floor' && h.kind !== 'wall') { if (x - last < .05 || h.k < .16) continue; last = x; add(x, h.k, h.kind === 'cup' ? 'wall' : h.kind, S3 ? .4 : .62); } else add(x, h.k, h.kind); }
  for (const h of lid.hits) add(h.t, h.k, h.kind === 'lid' ? 'wall' : 'floor', h.kind === 'lid' ? .55 : .4, .8); add(tH, .42, 'wall', 1, .72);
  const out = (k) => (S2 ? T1 + S2.out[k] : 1e9), into = (k) => (S1 ? S1.out[k] : -1), L = S3 && S3.end.map((e) => ({ p: e.p.map((v, j) => v - c0[j]), q: e.q }));
  return { S2, T1, tB, end, dur: S2 ? T1 + S2.dur : end, full, th: lid.th, hits, into, out, rest: S2 && S2.rest, cupRest: L, mix: S2 ? T1 + S2.tS + .1 : 1e9, die: (k, x) => (x < T1 ? SIM.pose(S1, k, x) : S2 ? S2.turned(k, x - T1) : SIM.pose(S3, k, x - T1)) };
}
const qb = new THREE.Quaternion();
const cupPose = (t, k, th) => { const c = t.cup; c.g.position.set(...k.p); c.g.quaternion.set(...k.q); c.floor = k.p[2] > F(t).z + .1 ? WH - .16 : 0; t.lid.hinge.rotation.x = th; t.ground(c); };
const rack = (t, k, v) => ({ p: slotAt(t, k).setY(WH - SD + H), q: K.upQ(v), floor: WH - SD }), lying = (r, v) => ({ p: V(r.p[0], H, r.p[2]), q: qb.setFromAxisAngle(T.Y, r.yaw).clone().multiply(K.upQ(v)), floor: 0 });
const same = (p, o) => !p.segs.length && p.g.position.distanceToSquared(o.p) < 1e-6 && Math.abs(p.g.quaternion.dot(o.q || T.Q0)) > .9999;
const hide = (p, on) => { p.g.visible = !on; }; // ふたの閉まったコップの中は描かない

/** 台本を画面へ写す。D = サイコロの駒の列、lab(k) = 出る目の付き方 */
function show(t, P, D, lab, sp, after, done) {
  const X = MS * sp, ring = K.ringer(P.hits, (h) => K.clack(h.kind, h.k, h.r * (.95 + Math.random() * .1))), q2 = D.map((_, k) => lab(k));
  D.forEach((p) => { p.segs = []; p.held = true; p.off = false; });
  return K.play(t, [{ a: 0, b: P.end * X, f: (u) => { const x = u * P.end, th = P.th(x); cupPose(t, P.full(x), th); ring(x); D.forEach((p, k) => { if (p.off) return; const inn = x >= P.into(k) && x < P.out(k); if (x >= P.dur && P.S2) { p.off = true; return; } const o = P.die(k, x); p.g.position.set(...o.p); p.g.quaternion.set(...o.q); if (x >= P.mix) p.g.quaternion.multiply(q2[k]); hide(p, inn && th < .04); p.fade = inn ? 0 : x < P.into(k) ? 1 : Math.min(1, (x - P.out(k)) / .1); p.floor = p.g.position.z > F(t).z + .1 ? WH : 0; t.ground(p); }); },
    end: () => { D.forEach((p) => { p.held = false; p.off = false; }); done(); } }, ...(P.S2 ? [{ a: P.dur * X, b: P.dur * X, f: () => {}, end: () => D.forEach((p, k) => { p.off = true; p.held = false; hide(p, false); p.fade = 1; if (!p.segs.length) t.pose(p, p.home); }) }] : [])], { after });
}

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; t.lid = t.lid || K.lidOf(t.cup.g); t.lid.yaw.rotation.y = HINGE; t.wide = innerHeight > innerWidth; t.form.wide.visible = t.wide; t.form.box.visible = !t.wide;
  const sp = A.speed, mv = A.view.moves, st = t.state && t.state.h === A.handle && t.state.wide === t.wide ? t.state : null, undo = !!st && mv < st.mv, vals = b.dice.slice(), c0 = cupAt(t).toArray(), home = { p: c0, q: [0, 0, 0, 1] }, seedOf = (m) => (m * 17 + 11) % 99991;
  if (!st || undo) { if (t.stop) t.stop(); t.finish(); t.hist = undo ? t.hist : {}; }
  const want = (mask) => [0, 1, 2, 3, 4].filter((i) => !((mask >> i) & 1)), inn = (p) => p.cupped || !st, key = (m, free) => [A.handle, m, free.join(''), t.wide ? 1 : 0].join();
  const poses = (free) => free.map((i) => { const p = t.dice[i]; return { p: p.g.position.toArray(), q: p.g.quaternion.toArray() }; });
  const make = (free, m) => plan(t, free.every((i) => inn(t.dice[i])) ? { rest: free.map((i) => (t.inCup || inCup())[i]), seed: seedOf(m), toss: true } : { D: poses(free), seed: seedOf(m), toss: true });
  let R = null, free = null, after = 0;
  const Y = window.YACHT.prep(b, A, { keep: '残すサイコロを押す', ms: ({ mask, old }) => {
    if (A.reduce || undo || !st) return 0; free = old.turn !== b.turn || old.left === 3 ? [0, 1, 2, 3, 4] : want(mask); if (!free.length) return 0; after = t.rush ? t.rush(2.6) : 0;
    const k = key(mv, free), still2 = free.every((i) => { const p = t.dice[i]; return inn(p) || (!p.held && p.home && same(p, p.home)); }); R = t.pre && t.pre.k === k && still2 ? t.pre.v : make(free, mv); return R.dur * MS + after / sp + 40; } });
  clearTimeout(t.preT); const mask = Y.rolled ? Y.mask : 0;
  // 台のくぼみ: 残した目は、空いている左端のくぼみへ。ほかの目は動かさない
  const slots = st && !undo ? st.slots.map((i) => (i >= 0 && (mask >> i) & 1 ? i : -1)) : undo && t.hist[mv] ? t.hist[mv].slots.map((i) => (i >= 0 && (mask >> i) & 1 ? i : -1)) : [-1, -1, -1, -1, -1]; for (let i = 0; i < 5; i++) if ((mask >> i) & 1 && !slots.includes(i)) slots[slots.indexOf(-1)] = i;
  let rest = st && !undo ? st.rest.slice() : undo && t.hist[mv] ? t.hist[mv].rest.slice() : [null, null, null, null, null];
  /** つまんで運ぶ(台へ・盆へ)。遠いほど少し長い */
  const carry = (p, o, k) => { const d = Math.hypot(p.g.position.x - o.p.x, p.g.position.z - o.p.z); p.slot2 = k; p.home = o; p.segs = []; t.go(p, o, { dur: (190 + d * 20) * sp, ease: K.pinch({ lift: .7 + d * .05 }), land: () => K.clack(k >= 0 ? 'wood' : 'floor', .34, 1.04) }); };
  const packed = () => t.dice.forEach((p, i) => { const r = (t.inCup || inCup())[i]; p.segs = []; p.cupped = true; p.slot2 = -1; hide(p, true); t.pose(p, { p: V(...r.p).add(cupAt(t)), q: K.Q(r.q), floor: 0 }); });
  if (!t.tracks || !t.tracks.length) cupPose(t, home, 0);
  if (R) { // ---- 振る
    const D = free.map((i) => t.dice[i]); slots.forEach((i, k) => { if (i >= 0 && (t.dice[i].slot2 !== k || t.dice[i].cupped)) carry(t.dice[i], rack(t, k, vals[i]), k); });
    free.forEach((i, k) => { const p = t.dice[i]; rest[i] = R.rest[k]; p.slot2 = -1; p.home = lying(rest[i], vals[i]); p.yaw = rest[i].yaw; p.cupped = false; }); show(t, R, D, (k) => K.upQ(vals[free[k]]), sp, after, () => {}); A.land(-1); A.anim(R.dur * MS + after / sp + 60);
  } else if (!Y.rolled) { // ---- 振る前
    const out = t.dice.every((p) => !p.cupped) && st && st.rolled;
    if (out && !A.reduce && !undo) { // 点を書き込んだ: 台の目をつまみ上げ、盆の目と一緒に掃き込んで、コップを置き場へ
      if (t.rush) after = t.rush(2.6); const P = plan(t, { D: poses([0, 1, 2, 3, 4]), seed: seedOf(mv), toss: false }); t.inCup = P.cupRest; t.dice.forEach((p) => { p.cupped = true; p.slot2 = -1; }); show(t, P, t.dice, () => T.Q0, sp, after, packed); A.anim((P.end - .2) * MS + after / sp);
    } else if (!t.tracks || !t.tracks.length) packed(); rest = [null, null, null, null, null]; slots.fill(-1);
  } else { // ---- 残す・戻す・続きから・待った
    if (rest.some((r) => !r)) { const r = heave(t, 5, seedOf(mv), { from: home, rest: inCup() }).rest; rest = rest.map((q, i) => q || r[i]); }
    t.dice.forEach((p, i) => { const k = slots.indexOf(i), o = k >= 0 ? rack(t, k, vals[i]) : lying(rest[i], vals[i]), was = p.cupped; p.yaw = rest[i].yaw; p.cupped = false; hide(p, false); p.fade = 1; if (p.held) { p.slot2 = k; p.home = o; return; } if (p.home && p.segs.length && p.slot2 === k && p.home.p.distanceTo(o.p) < .01) return; if ((st || undo) && !A.reduce && !was && !same(p, o)) carry(p, o, k); else { t.put(p, o); p.slot2 = k; p.home = o; } });
  }
  t.state = { h: A.handle, mv, wide: t.wide, slots, rest, rolled: Y.rolled }; (t.hist = t.hist || {})[mv] = { slots: slots.slice(), rest: rest.slice() };
  // ---- 押す所
  const can = Y.mine && Y.rolled && !Y.shaking; // 3 回振ったあとも、見やすいように手前へ移せる(もう振れないので、点には関わらない)
  let html = '';
  if (Y.rolled) for (let i = 0; i < 5; i++) { const p = t.dice[i], q = p.home.p; p.cell = can ? 'die' + i : null; html += T.hit(`data-die="${i}" aria-pressed="${(mask >> i) & 1 ? 'true' : 'false'}"`, [q.x, q.y - H, q.z, 1.12, 1.12, 1], can, `サイコロ ${vals[i]}`).replace('class="t3b"', `class="t3b yd${(mask >> i) & 1 ? ' held' : ''}"`); } else t.dice.forEach((p) => { p.cell = null; });
  t.cup.cell = Y.canRoll ? 'roll1' : null; html += T.hit('data-roll="1"', [c0[0], c0[1], c0[2], CR * 2, CR * 2, CH], Y.canRoll, '振る');
  T.board(t, A, html, Y.tap, { keyOf: (d) => (d.die != null ? 'die' + d.die : 'roll1'), wrap: (v) => `<div class="yacht3${b.players > 2 ? ' p3' : ''}"><div class="y3-tray"><div class="y3-view">${v}</div><div class="y3-bar">${Y.info}${Y.btn}</div></div>${Y.sheet}</div>` }); window.YACHT.peel(A);
  // CPU のカーソルが、残すサイコロを押した時: その場で台へ動かす
  const root = document.querySelector('#boardwrap .t3view'); if (root && Y.rolled && !can) { const ob = new MutationObserver((l) => { for (const m of l) { const e = m.target, i = +e.dataset.die, on = e.classList.contains('held'), p = t.dice[i], L = t.state.slots; if (on === L.includes(i) || p.held) continue; if (on) L[L.indexOf(-1)] = i; else L[L.indexOf(i)] = -1; const k = L.indexOf(i); carry(p, k >= 0 ? rack(t, k, vals[i]) : lying(rest[i], vals[i]), k); } }); root.querySelectorAll('.yd').forEach((e) => ob.observe(e, { attributes: true, attributeFilter: ['class'] })); }
  // 次に振る動きを、手が空いている間に計算しておく(押した時に引っかからないように)
  if (!A.reduce && !Y.over && b.rollsLeft > 0) { const wait = (fn) => { t.preT = setTimeout(() => { if (T.current() !== t || t.state.mv !== mv) return; if (t.tracks && t.tracks.length || t.dice.some((p) => p.segs.length)) return wait(fn); fn(); }, 260); }; wait(() => { const fr = Y.rolled ? [0, 1, 2, 3, 4].filter((i) => !t.state.slots.includes(i)) : [0, 1, 2, 3, 4]; if (!fr.length) return; const k = key(mv + 1, fr); if (!t.pre || t.pre.k !== k) t.pre = { k, v: make(fr, mv + 1) }; }); }
  t.setMarks([], 0); return true;
}
export const defs = () => [def];
