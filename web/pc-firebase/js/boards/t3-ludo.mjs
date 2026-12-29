/* ルドーの場面(2026-12-29): 色を塗った木の盤・ろくろ挽きの人形駒・サイコロの鉢。マスの間 = 1、盤の上の面が y = 0。
 * 盤は、自分の色の家が左手前に来る向きに置く。駒は 1 マスずつ跳ねて進み、取られた駒は飛ばされて家へ戻る。
 * マスの並び・サイコロの記憶・名札は fix2.js の LUDO(平面の盤と同じ物)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, SIM = K.sim, L = window.LUDO;
const FR = .66, TY = -.62, PAINT = ['#c23a2e', '#2f8553', '#dfa521', '#2f69ae'], WOOD = '#f3dcb0';
const DS = 1.16, BH = TY + .1; // サイコロの大きさ・鉢の布の高さ
// 鉢: 横長の画面は盤の右の手前、縦長は盤の手前
const bowlAt = (port) => (port ? V(0, BH, 7.5 + FR + 2.5) : V(7.5 + FR + 2.75, BH, 5.0)), bowlR = (port) => (port ? 1.85 : 2.15);
let BODY = null;
function pawnGeo() { if (BODY) return BODY; const p = [[0, 0], [.27, 0, 'c'], [.31, .012], [.335, .05], [.335, .1], [.31, .145, 'c'], [.262, .165], [.225, .22], [.185, .33], [.148, .46], [.125, .58, 'c'], [.155, .6], [.18, .63], [.155, .662, 'c'], [.12, .675, 'c']], y = .84, r = .198; const head = []; for (let i = 0; i <= 16; i++) { const a = -Math.PI * .31 + (Math.PI * .81) * i / 16; head.push([Math.cos(a) * r, y + Math.sin(a) * r]); } return (BODY = T.lathe(T.curve(p, 5).concat(head), 36)); }
function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .44 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
function face(g) {
  const at = ([x, y]) => [x - 7.5, y - 7.5], line = '#6b4a2c'; g.lineJoin = 'round';
  // 家: 色の地と、木のままの丸
  for (let k = 0; k < 4; k++) { const [x, y] = at(L.YARD[k]); g.fillStyle = PAINT[k]; g.fillRect(x, y, 6, 6); g.fillStyle = WOOD; g.beginPath(); g.arc(x + 3, y + 3, 2.42, 0, 7); g.fill(); g.strokeStyle = line; g.lineWidth = .035; g.stroke(); g.strokeStyle = PAINT[k]; g.lineWidth = .05; g.beginPath(); g.arc(x + 3, y + 3, 2.26, 0, 7); g.stroke(); }
  const cell = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); g.strokeStyle = line; g.lineWidth = .03; g.strokeRect(x, y, 1, 1); };
  L.RING.forEach((c, i) => { const [x, y] = at(c), s = [0, 13, 26, 39].indexOf(i); cell(x, y, s >= 0 ? PAINT[s] : WOOD); if (L.SAFE.has(i)) { star(g, x + .5, y + .52, .36); g.fillStyle = s >= 0 ? WOOD : '#c79d62'; g.fill(); } });
  for (let k = 0; k < 4; k++) { for (let i = 0; i < 5; i++) { const [x, y] = at(L.HOMEC[k](i)); cell(x, y, PAINT[k]); } // ゴールの道へ曲がる所の矢印
    const [x, y] = at(L.RING[(k * 13 + 50) % 52]); g.save(); g.translate(x + .5, y + .5); g.rotate(k * Math.PI / 2); g.fillStyle = PAINT[k]; g.beginPath(); g.moveTo(.3, 0); g.lineTo(-.02, -.27); g.lineTo(-.02, -.1); g.lineTo(-.3, -.1); g.lineTo(-.3, .1); g.lineTo(-.02, .1); g.lineTo(-.02, .27); g.closePath(); g.fill(); g.restore(); }
  const c = 1.5, tri = [[[-c, -c], [-c, c]], [[-c, -c], [c, -c]], [[c, -c], [c, c]], [[-c, c], [c, c]]]; tri.forEach(([a, b], k) => { g.fillStyle = PAINT[k]; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(0, 0); g.closePath(); g.fill(); g.strokeStyle = WOOD; g.lineWidth = .055; g.stroke(); });
  g.strokeStyle = line; g.lineWidth = .045; g.strokeRect(-c, -c, c * 2, c * 2); g.lineWidth = .06; g.strokeRect(-7.47, -7.47, 14.94, 14.94);
}
const def = {
  name: 'ludo', ink: ['#2b1a0e', '#3f2814'], bg: '#d9b98a', light: { at: [-8, 16, -6.5], key: 2.35, color: '#fff4e2', fill: .62, ground: '#c4a677', env: .5, span: 13, soft: 2.6 },
  need() { for (const k of ['oak', 'walnut', 'maple', 'felt']) T.tex(k); T.tex('felt-n', { color: false }); },
  build(sc) {
    BODY = null; P.oakTable(sc, TY, { s: 1.9 }); const wood = (n, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(n, { rep: [rep, rep] }), color, roughness: .38, clearcoat: .3, clearcoatRoughness: .25 }, o));
    const g = sc.brd = new THREE.Group(); sc.add(g); g.add(T.mesh(T.flat(15.02, 15.02), wood('maple', 1, '#f6dcae'), { cast: false }));
    const mat = (t) => T.phy({ map: t, transparent: true, opacity: .9, roughness: .36, clearcoat: .35, clearcoatRoughness: .22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); const f = T.drawn(15, 15, 118, face, { mat }); f.position.y = .002; g.add(f);
    g.add(T.mesh(P.moulding(15, 15, [[0, -.03], [0, .1], [.03, .15], [.09, .175], [.2, .18], [.3, .155], [.37, .1, 1], [.41, .085], [.5, .07], [.58, .02], [.63, -.09], [.66, -.24], [.66, TY + .1], [.6, TY]], { r0: .05, r1: .42, seg: 10, uvs: .13 }), wood('walnut', 1, '#bd8662')));
    // 家の、駒を立てる丸い台
    const dish = T.lathe([[.5, 0], [.5, .035], [.485, .055], [.455, .06], [.43, .045], [.42, .02], [.41, .014], [0, .014]], 44); for (let k = 0; k < 4; k++) { const m = wood('maple', .5, PAINT[k]); for (let t = 0; t < 4; t++) { const [x, y] = L.BASEP(k, t); T.mesh(dish, m, { parent: g, at: [x - 7.5, 0, y - 7.5], cast: false }); } }
    sc.pm = PAINT.map((c, i) => T.phy({ color: ['#d23a2d', '#2c9558', '#efb021', '#2d72c4'][i], roughness: .24, clearcoat: .7, clearcoatRoughness: .12 }));
    // サイコロの鉢
    const bowl = (R) => { const b = new THREE.Group(); T.mesh(T.lathe(T.curve([[R - .5, -.1], [R + .1, -.1, 'c'], [R + .2, -.05], [R + .3, .2], [R + .3, .5], [R + .22, .66], [R + .1, .7], [R + .01, .64], [R, .5, 'c'], [R, -.005, 'c']]), 72), wood('walnut', 1, '#c08a66'), { parent: b }); T.mesh(T.lathe([[R, .001], [0, .001]], 48), T.std({ map: T.tex('felt', { rep: [1.4, 1.4] }), normalMap: T.tex('felt-n', { color: false, rep: [3, 3] }), color: '#2f5c4c', roughness: .96, envMapIntensity: .3 }), { parent: b, cast: false }); sc.add(b); return b; };
    sc.bowls = [false, true].map((p) => { const b = bowl(bowlR(p)); b.position.copy(bowlAt(p)); b.children[1].material.color.set('#6d3338'); return b; });
    sc.die = sc.piece(K.die(K.skin()), 'die', { foot: 1.45, blobOp: .5 }); sc.die.rest = DS / 2; sc.die.floor = BH;
  },
  view({ port }) { const e = 7.5 + FR, h = 1.0; if (port) { const b = bowlAt(true), r = bowlR(true) + .3; return { pitch: 1.08, fov: 16, pts: [[-e, 0, -e], [e, 0, -e], [-e, TY, e], [e, TY, e], [-6, h, -6], [6, h, -6], [-r, BH, b.z + r], [r, BH, b.z + r]], pad: [.004, .006, .004, .006], key: 'p' }; } const b = bowlAt(false), r = bowlR(false) + .34; return { pitch: 1.0, fov: 16, pts: [[-e, 0, -e], [e, 0, -e], [-e, TY, e], [e, TY, e], [-6, h, -6], [6, h, -6], [b.x + r, BH, b.z], [b.x + r * .7, BH, b.z + r * .7]], pad: [.004, .01, .008, .01], key: 'h' }; },
  cell(ray, t, on, cx, cy) { let p = on(cx, cy, BH + .3); const c = bowlAt(t.port); if (p && Math.hypot(p.x - c.x, p.z - c.z) < bowlR(t.port) + .3) return 'roll1'; p = on(cx, cy, .3); if (!p) return null; let k = null, bd = .62; for (const q of t.pawns || []) if (q.can) { const d = Math.hypot(p.x - q.g.position.x, p.z - q.g.position.z); if (d < bd) { bd = d; k = q.cell; } } return k; },
  hover(k, t) { if (k === 'roll1') { const d = t.die.g.position; return T.mark('hover', V(d.x, BH + .012, d.z), { shape: 'spot', r: 1.0 }); } const q = t.pawns.find((x) => x.cell === k); if (!q || !q.can) return null; const g = new THREE.Group(), to = t.spot(q.k, q.t, q.pos < 0 ? 0 : q.pos + t.b.die); g.add(T.mark('hover', V(q.g.position.x, .02 + q.home.floor, q.g.position.z), { shape: 'spot', r: .5 })); const m = P.ghost(pawnGeo(), t.pm[t.b.slots[q.k]], 'ludo' + t.b.slots[q.k]); m.position.copy(to.p); m.scale.setScalar(to.s); g.add(m); g.add(T.mark('can', V(to.p.x, .012, to.p.z), { shape: 'spot', r: .46 })); return g; },
};
/** 1 マスの跳ね: 踏み切りで少し縮み、進む方へかしぎ、着いた時にまた縮む */
const hopper = (H) => { const ax = V(0, 0, 0), q = new THREE.Quaternion(); return (u, p, a, b) => { const g = p.g, h = u; g.position.lerpVectors(a.p, b.p, h); g.position.y = a.p.y + (b.p.y - a.p.y) * h + 4 * H * u * (1 - u); const s = a.s + ((b.s ?? 1) - a.s) * h, k = u < 1 ? .13 * Math.max(0, 1 - u / .16) + .15 * Math.max(0, (u - .84) / .16) : 0; g.scale.set(s * (1 + k * .55), s * (1 - k), s * (1 + k * .55)); ax.set(b.p.z - a.p.z, 0, a.p.x - b.p.x); if (ax.lengthSq() > 1e-6) { q.setFromAxisAngle(ax.normalize(), Math.sin(Math.PI * 2 * u) * .13); g.quaternion.copy(q); } if (u >= 1) g.quaternion.copy(b.q || T.Q0); }; };

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; if (t.stop) t.stop(); t.finish(); L.strip(b, A); const port = t.port, st = t.state && t.state.h === A.handle && t.state.port === port ? t.state : null, sp = A.speed, now = performance.now(), human = A.view.human, legal = new Set(human ? A.view.legal : []), turn = A.view.toMove;
  t.b = b; t.bowls[0].visible = !port; t.bowls[1].visible = port;
  // 自分の色の家を左手前に
  const mine = A.mySeat >= 0 && A.mySeat < b.n ? b.slots[A.mySeat] : b.slots[0], rot = (3 - mine + 4) % 4; t.brd.rotation.y = -rot * Math.PI / 2; const turnXZ = (x, z) => { for (let i = 0; i < rot; i++) [x, z] = [-z, x]; return [x, z]; };
  // 駒の場所。同じマスに何本もある時は、寄せて並べる
  const crowd = new Map(), idOf = (k, p) => (p < 0 ? null : p >= 56 ? null : L.xyOf(p, b.slots[k], 0).join()); for (let k = 0; k < b.n; k++) for (let i = 0; i < 4; i++) { const id = idOf(k, b.pos[k][i]); if (id) { if (!crowd.has(id)) crowd.set(id, []); crowd.get(id).push(k + '-' + i); } }
  const spot = (k, i, p, list) => { const slot = b.slots[k]; let x, z, s = 1, y = 0; if (p < 0) { [x, z] = L.BASEP(slot, i); y = .014; } else if (p >= 56) { const o = (i - 1.5) * .6, d = 1.08; [x, z] = [[7.5 - d, 7.5 + o], [7.5 + o, 7.5 - d], [7.5 + d, 7.5 + o], [7.5 + o, 7.5 + d]][slot]; s = .8; } else { [x, z] = L.xyOf(p, slot, i); x += .5; z += .5; } [x, z] = turnXZ(x - 7.5, z - 7.5); if (list && list.length > 1) { const n = list.length, j = list.indexOf(k + '-' + i), r = n === 2 ? .23 : n < 5 ? .27 : .31, a = n === 2 ? j * Math.PI + .5 : j / n * Math.PI * 2 + .78; x += Math.cos(a) * r; z += Math.sin(a) * r * .92; s = n === 2 ? .82 : n < 5 ? .7 : .55; } return { p: V(x, y, z), s, floor: y }; };
  t.spot = (k, i, p) => { const s = spot(k, i, p); s.s = 1; return s; }; const home = (k, i) => spot(k, i, b.pos[k][i], crowd.get(idOf(k, b.pos[k][i])));
  const sig = b.slots.join(); if (!st || t.sig !== sig || !t.pawns) { if (t.pawns) t.pawns.forEach((p) => { if (!p.gone) t.drop(p); }); t.pawns = []; for (let k = 0; k < b.n; k++) for (let i = 0; i < 4; i++) { const g = new THREE.Group(); T.mesh(pawnGeo(), t.pm[b.slots[k]], { parent: g }); const p = t.piece(g, 'pawn', { foot: .92, blobOp: .55 }); Object.assign(p, { k, t: i, cell: `tok${k}-${i}` }); t.pawns.push(p); } t.sig = sig; }
  // ---- 動き
  const val = L.die(b, A) || 1, rolled = st && b.last === 0 && b.die > 0 && A.view.moves !== st.mv, rel = bowlAt(port); let end = 0, land = 0;
  for (const q of t.pawns) { q.pos = b.pos[q.k][q.t]; q.can = q.k === turn && legal.has(q.t + 1); q.home2 = home(q.k, q.t); }
  if (!st || A.reduce) t.pawns.forEach((q) => t.put(q, q.home2)); else {
    const go = [], back = []; for (const q of t.pawns) { const a = st.pos[q.k][q.t]; if (q.pos > a) go.push([q, a]); else if (q.pos < a) back.push(q); }
    for (const [q, a] of go) {
      const n = Math.max(1, q.pos - Math.max(a, -1)), H = .62, step = (a < 0 ? 360 : Math.max(165, 215 - n * 6)) * sp; let at = now + 40 * sp; if (a >= 0 && t.pawns.some((o) => o !== q && st.pos[o.k][o.t] === a && o.k === q.k)) at += 0;
      for (let p = Math.max(a, -1) + 1; p <= q.pos; p++) { const last = p === q.pos, goal = p === 56, to = last ? q.home2 : t.spot(q.k, q.t, p), d = (goal ? 1.9 : 1) * step; at = t.go(q, to, { at, dur: d, ease: hopper(goal ? 1.5 : a < 0 ? 1.25 : H), land: () => A.sfx('WOOD', 0, { volume: last ? .85 : .42, rate: last ? 1 : 1.16 + T.rnd(p) * .12 }) }); }
      land = Math.max(land, at); if (q.pos === 56 && b.pos[q.k].every((x) => x === 56)) t.pawns.filter((o) => o.k === q.k).forEach((o, j) => { let s = at + 180 * sp + j * 110 * sp; for (const h of [1.3, .7, .25]) s = t.go(o, o.home2, { at: s, dur: 210 + h * 190 * sp, ease: hopper(h) }); end = Math.max(end, s); });
    }
    // 取られた駒: 着いた駒にはじかれ、回りながら家まで飛び、小さく弾んで立つ
    back.forEach((q, j) => { const f = q.g.position.clone(), h = q.home2, far = Math.hypot(f.x - h.p.x, f.z - h.p.z), at = (land || now) - 30 * sp + j * 70 * sp, dur = (560 + far * 34) * sp, H = 2.1 + far * .16, ax = V(h.p.z - f.z, 0, f.x - h.p.x).normalize(), qt = new THREE.Quaternion(); A.sfx('MARBLE', (at - now) / sp, { volume: .7, rate: .82 });
      const e1 = t.go(q, h, { at, dur, ease: (u, p, a, b2) => { const g = p.g, k = 1 - Math.pow(1 - u, 1.12); g.position.lerpVectors(a.p, b2.p, k); g.position.y = b2.p.y + 4 * H * u * (1 - u); g.scale.setScalar(a.s + (b2.s - a.s) * u); g.quaternion.setFromAxisAngle(ax, ss(0, .94, u) * Math.PI * 2 * (far > 9 ? 2 : 1)).multiply(qt.setFromAxisAngle(T.Y, 0)); }, land: () => A.sfx('WOOD', 0, { volume: .7, rate: .94 }) }); end = Math.max(end, t.go(q, h, { at: e1, dur: 170 * sp, ease: hopper(.26), land: () => A.sfx('WOOD', 0, { volume: .3, rate: 1.1 }) })); });
    // ほかの駒: 寄る・離れる
    for (const q of t.pawns) if (!q.segs.length) { const h = q.home2; if (q.g.position.distanceTo(h.p) > 1e-3 || Math.abs(q.g.scale.x - h.s) > 1e-3) { const at = land && !go.some(([g, a]) => st.pos[q.k][q.t] >= 0 && idOf(q.k, st.pos[q.k][q.t]) === idOf(g.k, a)) ? land - 190 * sp : now; t.go(q, h, { at: Math.max(now, at), dur: 210 * sp, hop: 0, ease: 'plain' }); } else t.put(q, h); }
    end = Math.max(end, land); if (end) { A.anim((end - now) / sp + 60); A.land(-1); }
  }
  // ---- サイコロ
  const R0 = (bowlR(port) - .02) / DS, rest = () => { const s = st && st.rest && st.val === val ? st.rest : { p: [0, .5, 0], q: SIM.mul(SIM.axis(0, 1, 0, .5), SIM.up(val)) }; return s; }; let R = rest();
  if (rolled && !A.reduce) { // 拾って、その人の側から投げ込む
    const who = b.last === 0 ? turn : 0, yard = turnXZ(...L.YARD[b.slots[Math.max(0, Math.min(b.n - 1, who))]].map((v) => v + 3 - 7.5)), a = Math.atan2(yard[1] - rel.z * .3, yard[0] - rel.x * .55), seed = (A.view.moves * 19 + 7) % 99991, dx = Math.cos(a), dz = Math.sin(a), side = (SIM.rng(seed)() - .5) * .5;
    const S = SIM.throwDice([val], { seed, round: R0, wallH: .6, max: 3, start: (rnd) => ({ p: [dx * R0 * .62 - dz * side, 2.6 + rnd() * .3, dz * R0 * .62 + dx * side], q: SIM.mul(SIM.axis(rnd() - .5, rnd() - .5, rnd() - .5, rnd() * 6), SIM.axis(1, 0, 0, rnd() * 6)), v: [-dx * 8.2 + (rnd() - .5) * 2, -3, -dz * 8.2 + (rnd() - .5) * 2], w: [-dz * 19 + (rnd() - .5) * 8, (rnd() - .5) * 9, dx * 19 + (rnd() - .5) * 8], t0: 0 }), fit: (B) => Math.hypot(B[0].p[0], B[0].p[2]) < R0 - .78 });
    const lift = .42, fn = K.toss(t.die.g, S, 0, { at: rel, s: DS, lift, up: 9 }), T1 = (lift + S.dur) * 1060; let hi = 0; K.play(t, [{ a: 0, b: T1 * sp, f: (u) => { const x = u * (lift + S.dur); fn(x); t.die.g.scale.setScalar(DS); t.die.floor = BH; t.ground(t.die); while (hi < S.hits.length && S.hits[hi].t + lift <= x) { const h = S.hits[hi++]; if (x - lift - h.t < .06) K.clack(h.kind, h.k, .95 + T.rnd(hi) * .15); } } }]);
    R = { p: S.rest[0].p, q: S.rest[0].q }; A.anim(T1 + 160); A.land(-1); end = Math.max(end, now + T1 * sp);
  } else { t.die.g.scale.setScalar(DS); t.put(t.die, { p: V(...R.p).multiplyScalar(DS).add(rel), q: K.Q(R.q), s: DS, floor: BH }); }
  t.state = { h: A.handle, mv: A.view.moves, port, pos: b.pos.map((p) => p.slice()), val, rest: R };
  // ---- 印・押す所
  const canRoll = legal.has(0), M = []; if (A.hints !== false) for (const q of t.pawns) if (q.can) M.push(T.mark('able', V(q.home2.p.x, .016 + q.home2.floor, q.home2.p.z), { shape: 'spot', r: .5 * q.home2.s + .02, ring: true, color: '#1fb6d6', op: 1 }));
  if (canRoll) M.push(T.mark('able', V(R.p[0] * DS + rel.x, BH + .012, R.p[2] * DS + rel.z), { shape: 'spot', r: .98, ring: true, color: '#4fdcf3', op: .95 })); t.setMarks(M, end && !A.reduce ? end : 0); t.die.cell = canRoll ? 'roll1' : null;
  let html = T.hit('data-roll="1"', [rel.x, BH, rel.z, 2.6, 2.6, .6], canRoll, 'サイコロを振る'); for (const q of t.pawns) html += T.hit(`data-tok="${q.k}-${q.t}" data-t="${q.t + 1}"`, [q.home2.p.x, 0, q.home2.p.z, .8 * q.home2.s, .7 * q.home2.s, 1.0 * q.home2.s], q.can, `駒${q.t + 1}`);
  T.board(t, A, html, (e) => { if (e.roll != null) { if (canRoll) A.play(0); return; } if (e.tok != null && legal.has(+e.t) && +e.tok.split('-')[0] === turn) A.play(+e.t); }, { keyOf: (d) => (d.roll != null ? 'roll1' : 'tok' + d.tok) });
  A.acts(MOBUI.on() ? [{ label: 'サイコロを振る', move: 0, enabled: canRoll }] : []); return true;
}
export const defs = () => [def];
