/* コリドールの場面(2026-12-29): 明るい木の机に、くるみの盤。81 枚の角の丸いマスのあいだの溝に、楓の壁を本当に差し込む。
 * まだ使っていない壁は、盤の横(縦長の画面では上下)の台に立ててある。置く時はそこから 1 枚抜いて、溝の上で向きを変えて落とす。
 * 溝を指すと、その向きの壁の見本が出る。台の壁や自分のコマは、つまんで運んでも置ける。
 * 長さの単位 = となりのマスとの間。マスの上の面が y = 0。自分の出発する辺が、いつも手前。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T, GD = .15, TB = -.44, CW = .83, WL = 1.8, WT = .14, WH = .7, WY = -GD, WTOP = WY + WH, RH = .34, SP = .5, RACK = TB + RH - .16;
const FY = .05, half = (n, port) => (port ? [5.16, 7.62] : [7.68, 5.16]);
/** 向き(r = 自分の席)に合わせた、マス・角の場所 */
const tf = (r, x, y) => (r === 1 ? [8 - x, 8 - y] : r === 2 ? [y, 8 - x] : r === 3 ? [8 - y, x] : [x, y]), tc = (r, x, y) => (r === 1 ? [9 - x, 9 - y] : r === 2 ? [y, 9 - x] : r === 3 ? [9 - y, x] : [x, y]);
const START = [[4, 8], [4, 0], [0, 4], [8, 4]], SIDE = (r, s) => { const [x, y] = tf(r, ...START[s]); return y === 8 ? 0 : y === 0 ? 1 : x === 0 ? 2 : 3; }; // 0 手前・1 奥・2 左・3 右
/** 台の中の i 枚目の壁の場所。横長の画面: 右に手前と右の人、左に奥と左の人。縦長: 下に手前と左、上に奥と右 */
function rackAt(side, i, n, port) { const cnt = n === 2 ? 10 : 5; if (!port) { const x = side === 0 || side === 3 ? 6.42 : -6.42, z = side === 0 || side === 2 ? 4.66 - i * SP : -4.66 + i * SP; return V(x, RACK, z); } const z = side === 0 || side === 2 ? 6.38 : -6.38, x = n === 2 ? (i - (cnt - 1) / 2) * SP * (side ? -1 : 1) : side === 0 || side === 3 ? 4.66 - i * SP : -4.66 + i * SP; return V(x, RACK, z); }
const wood = (name, color, o = {}) => T.phy(Object.assign({ map: T.tex(name), color, roughness: .46, clearcoat: .22, clearcoatRoughness: .3 }, o));
let WG = null, PG = null, WM = null, PM = [];
const wallGeo = () => WG || (WG = (() => { const g = T.loft(T.rounded(T.rectPts(WL, WT), .05, 5), [{ y: 0, d: .02 }, { y: .03, d: 0 }, { y: WH - .045, d: 0 }, { y: WH - .02, d: .008, a: .5 }, { y: WH - .005, d: .022, a: 1 }, { y: WH, d: .04, a: 1.57 }], { uvs: .28 }); return g; })());
function pawnGeo() { // 台・くびれ・玉の、ろくろで引いたコマ
  if (PG) return PG; const head = [], r = .205, y = .79; for (let i = 0; i <= 18; i++) { const a = -Math.PI * .3 + Math.PI * .8 * i / 18; head.push([Math.cos(a) * r, y + Math.sin(a) * r]); }
  return PG = T.lathe([...T.curve([[0, 0], [.27, 0, 'c'], [.3, .02], [.31, .06], [.3, .11], [.27, .14, 'c'], [.235, .155], [.2, .22], [.165, .34], [.14, .47], [.13, .55, 'c'], [.165, .565], [.185, .59], [.165, .615, 'c']], 6), ...head], 48);
}
const pawnMat = (s) => PM[s] || (PM[s] = T.phy({ color: ['#cf3022', '#2560cf', '#23964a', '#eca915'][s], roughness: .24, clearcoat: .8, clearcoatRoughness: .1 }));
const def = {
  name: 'quoridor', ink: ['#2b2118', '#5b4a37'], bg: '#d9bf92', light: { at: [-7.5, 13, -6.5], key: 2.3, color: '#fff3e0', fill: .58, sky: '#fffaf2', ground: '#b99b74', env: .46, span: 11, soft: 2.8 },
  need() { for (const n of ['oak', 'walnut', 'maple', 'kaya']) T.tex(n); },
  build(sc) {
    P.oakTable(sc, TB, { s: 1.5, off: [.13, .24] }); WM = wood('maple', '#fff1da', { roughness: .4, emissive: '#8a6236', emissiveIntensity: .5 });
    // 溝の底・マス(81 枚。木目を 1 枚ずつ変える)・ふち
    sc.add(T.mesh(T.flat(9.2, 9.2), wood('walnut', '#54382b', { roughness: .8, clearcoat: 0 }), { at: [0, -GD, 0], cast: false }));
    const g = T.slab(T.rectPts(CW, CW), .075, -GD, 0, .04, { seg: 5, base: false, uvs: .16 }), two = [[], []]; for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const c = g.clone(), u = c.attributes.uv, a = T.rnd(x * 11 + y), b = T.rnd(y * 17 + x + 3); for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) + a, u.getX(i) + b); c.translate(x - 4, 0, y - 4); two[(x + y) % 2].push(c); }
    sc.add(T.mesh(T.merge(two[0]), wood('kaya', '#bfa9a4'))); sc.add(T.mesh(T.merge(two[1]), wood('kaya', '#a9928f')));
    sc.add(T.mesh(P.moulding(9.06, 9.06, [[0, -GD], [0, FY - .03], [.03, FY, 1], [.46, FY, 1], [.53, FY - .03], [.56, FY - .1], [.56, TB + .06], [.52, TB]], { r0: .05, r1: .3, seg: 10, uvs: .14 }), wood('walnut', '#a2765c')));
  },
  view({ port, sc }) { const n = sc.n || 2, [X, Z] = half(n, port); return { pitch: 1.2, fov: 16, pts: [[-X, 0, -Z], [X, 0, -Z], [-X, 0, Z], [X, 0, Z], [-X, TB, Z], [X, TB, Z]], pad: [.004, .006, .006, .006], key: String(port) + n }; },
  /** 溝の近く = その溝の向きの壁。マスの真ん中 = 進めるマス(コマを選んでいる時・運んでいる時) */
  cell(ray, t, on, cx, cy) {
    const p = on(cx, cy, t.dragW ? .2 : 0), r = t.rot || 0; if (!p) return null; const u = p.x + 4.5, v = p.z + 4.5, back = (f, a, b, m) => { for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const [q, w] = f(r, x, y); if (q === a && w === b) return [x, y]; } return null; };
    const gx = Math.max(1, Math.min(8, Math.round(u))), gz = Math.max(1, Math.min(8, Math.round(v))), fx = Math.abs(u - gx), fz = Math.abs(v - gz), inside = u > -.35 && v > -.35 && u < 9.35 && v < 9.35, tight = Math.min(fx, fz) < .16; if (!inside) return null;
    if (t.pawnMode && (t.dragP || !tight || !t.canWall)) { const c = back(tf, Math.max(0, Math.min(8, Math.floor(u))), Math.max(0, Math.min(8, Math.floor(v))), 9); return c && 'm' + (c[1] * 9 + c[0]); }
    if (!t.canWall && !t.dragW) return null; const c = back((q, x, y) => tc(q, x + 1, y + 1), gx, gz, 8); if (!c) return null;
    const horiz = Math.abs(fx - fz) < .07 && t.want && t.want.xy === c.join() ? t.want.h : fz < fx, vert = horiz === (r >= 2); t.want = { xy: c.join(), h: horiz, v: vert, at: performance.now() }; return 'h' + c.join() + ',' + (vert ? 1 : 0);
  },
  hover(k, t) {
    if (k[0] === 'm') { const c = +k.slice(1); return T.mark('hover', t.cellAt(c % 9, Math.floor(c / 9), .012), { w: 1, d: 1 }); } if (k[0] === 'p') { const p = t.b.pawns[+k.slice(1)]; return T.mark('hover', t.cellAt(p.x, p.y, .012), { w: 1, d: 1 }); }
    if (k[0] !== 'h') return null; const [x, y, v = 0] = k.slice(1).split(',').map(Number), w = t.wallPose(x, y, !!v), g = new THREE.Group(); if (t.dragW) t.dragQ = w.q; if (t.gk === [x, y, v].join() && !t.dragW) return g; const ok = t.ok(x, y, !!v), m = ghostWall(ok, .55); m.position.copy(w.p); m.quaternion.copy(w.q); g.add(m); return g;
  },
  cancel(t) { t.ui.set(null); t.A.redraw(); },
};
/** 仮の壁: 指しているだけの時はうすく、押して選んだ時は濃く。置けない所は赤 */
const GM = new Map(); function ghostWall(ok, op) { const k = ok + '_' + op; if (!GM.has(k)) GM.set(k, T.std({ color: ok ? '#ffdb98' : '#d1291f', emissive: ok ? '#7a5426' : '#6b100a', emissiveIntensity: .6, roughness: .6, transparent: true, opacity: op, depthWrite: false })); const m = new THREE.Mesh(wallGeo(), GM.get(k)); m.renderOrder = 5; return m; }
/** 台: 溝のある板。人の色の帯を外側に */
function racks(t, b, r, port, col) {
  if (t.rackG) t.root.remove(t.rackG); const G = t.rackG = new THREE.Group(), cnt = b.n === 2 ? 10 : 5, L = cnt * SP + .22, W = 2.2;
  for (let s = 0; s < b.n; s++) { const side = SIDE(r, s), a = rackAt(side, 0, b.n, port), z = rackAt(side, cnt - 1, b.n, port), c = a.clone().add(z).multiplyScalar(.5), g = new THREE.Group(); g.position.set(c.x, 0, c.z); if (port) g.rotation.y = Math.PI / 2 * (c.z > 0 ? -1 : 1); else if (c.x < 0) g.rotation.y = Math.PI; // 局所座標: x+ が盤の外側、z が並び
    g.add(T.mesh(T.slab(T.rectPts(W, L), .1, TB, TB + RH, .045, { uvs: .14 }), t.rackM || (t.rackM = wood('walnut', '#a2765c')))); const sl = []; for (let i = 0; i < cnt; i++) { const f = T.flat(WL + .05, WT + .045); f.translate(0, TB + RH + .003, (i - (cnt - 1) / 2) * SP); sl.push(f); } g.add(T.mesh(T.merge(sl), t.slotM || (t.slotM = T.std({ color: '#2a1810', roughness: .9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })), { cast: false }));
    const bar = T.mesh(T.slab(T.rectPts(.085, L - .3), .035, TB + RH - .02, TB + RH + .018, .015), pawnMat(s)); bar.position.x = 1.005; g.add(bar); G.add(g); }
  // ゴールの辺: 着く人の色の漆の帯
  const goal = [[[0, 0], [9, 0]], [[0, 9], [9, 9]], [[9, 0], [9, 9]], [[0, 0], [0, 9]]]; for (let s = 0; s < b.n; s++) { const [p, q] = goal[s].map((c) => tc(r, ...c)), hz = p[1] === q[1], m = T.mesh(T.slab(T.rectPts(hz ? 9 : .15, hz ? .15 : 9), .06, FY - .03, FY + .022, .018), pawnMat(s)); m.position.set(hz ? 0 : (p[0] ? 1 : -1) * 4.79, 0, hz ? (p[1] ? 1 : -1) * 4.79 : 0); G.add(m); }
  t.applyEnv(G); t.add(G); void col;
}
export function render(b, A) {
  const Q = window.QUORI; if (!Q) return false; const t = T.show(def, A); if (!t) return false; const ui = t.ui = Q.ui(b, A), r = b.me >= 0 ? b.me : 0, port = t.port, now = performance.now(), sp = A.speed, st = t.state, turnQ = T.yaw(Math.PI / 2);
  if (t.n !== b.n) { t.n = b.n; } t.rot = r; t.b = b; t.canWall = ui.canWall; t.pawnMode = ui.pawnSel; t.dragP = t.dragW = null; t.dragQ = null; t.want = t.want || null; t.ok = (x, y, v) => A.legal.has(ui.code({ x, y, vertical: v }));
  const rk = [b.n, r, port].join(); if (t.rk !== rk || !t.rackG) { t.rk = rk; racks(t, b, r, port, Q.colors); }
  const cellAt = t.cellAt = (x, y, h = 0) => { const [a, c] = tf(r, x, y); return V(a - 4, h, c - 4); }, wallPose = t.wallPose = (x, y, v, h = WY) => { const [a, c] = tc(r, x + 1, y + 1); return { p: V(a - 4.5, h, c - 4.5), q: v === (r >= 2) ? T.Q0 : turnQ, floor: -GD }; };
  const stock = (s, i) => ({ p: rackAt(SIDE(r, s), i, b.n, port), q: port ? turnQ : T.Q0, floor: TB + RH }), mkWall = () => t.piece(T.mesh(wallGeo(), WM), '', { foot: 0 }), wk = (w, v) => 'W' + ui.code({ x: w.x, y: w.y, vertical: v });
  const wants = (bd, sel) => { const m = new Map(); bd.pawns.forEach((p, s) => m.set('p' + s, { key: 'p' + s, cell: 'p' + s, pose: { p: cellAt(p.x, p.y, sel === s ? .2 : 0), q: T.Q0, floor: 0 }, make: () => t.piece(T.mesh(pawnGeo(), pawnMat(s)), '', { foot: .74 }) })); for (const [l, v] of [[bd.hWalls, false], [bd.vWalls, true]]) for (const w of l) m.set(wk(w, v), { key: 'wall', cell: null, pose: wallPose(w.x, w.y, v), make: mkWall }); bd.wallsLeft.forEach((n, s) => { for (let i = 0; i < n; i++) m.set('S' + s + '_' + i, { key: 'wall', cell: s === b.me ? 'stock' : null, pose: stock(s, i), make: mkWall }); }); return m; };
  let fresh = st && st.h === A.handle && st.b.n === b.n && t.pieces.size > 0; const la = b.lastAction, one = fresh && la && A.view.moves === st.moves + 1;
  if (fresh && st.rk !== rk) { T.sync(t, wants(st.b, null), { fresh: false }); fresh = one; } let end = 0;
  T.sync(t, wants(b, ui.pawnSel ? b.me : null), { fresh, speed: sp * .55, reduce: A.reduce, plan: !one ? null : (c) => {
    if (la.type === 'wall') {
      const k = wk(la, la.vertical), w = c.need(k), p = c.take('S' + la.seat + '_' + b.wallsLeft[la.seat]); if (!w || !p) { if (w) c.miss.push([k, w]); return; } c.adopt(p, k, w); const z = w.pose, up = (h) => ({ p: V(z.p.x, h, z.p.z), q: z.q, floor: -GD }); let e = now;
      if (st.dragged) e = t.go(p, up(.3), { at: e, dur: 90 * sp, hop: 0, ease: 'plain' }); else { const a = p.g.position; e = t.go(p, { p: V(a.x, a.y + .95, a.z), q: p.g.quaternion.clone(), floor: TB + RH }, { at: e, dur: 190 * sp, hop: 0, ease: 'plain' }); e = t.go(p, up(.85), { at: e, dur: 370 * sp, hop: .45, ease: 'plain' }); }
      const d0 = st.dragged ? .3 : .85; end = t.go(p, z, { at: e, dur: 150 * sp, hop: 0, ease: (u, x) => { x.g.position.set(z.p.x, u < .74 ? d0 + (WY - d0) * (u / .74) ** 2 : WY + Math.sin((u - .74) / .26 * Math.PI) * .035, z.p.z); x.g.quaternion.copy(z.q); } }); A.land((e - now) / sp + 105); return;
    }
    const w = wants(b, null).get('p' + la.seat), p = [...t.pieces.values()].find((q) => q.slot === 'p' + la.seat); if (!p || !w) return; const o = st.b.pawns[la.seat], a = cellAt(o.x, o.y), z = w.pose, dist = Math.hypot(a.x - z.p.x, a.z - z.p.z), ax = V(z.p.z - a.z, 0, a.x - z.p.x).normalize(), far = dist > 1.2; p.segs = []; if (!st.dragged && p.g.position.distanceTo(a) > .5) p.g.position.copy(a);
    const e = t.go(p, z, { at: now, dur: (st.dragged ? 140 : far ? 560 : 360) * sp, hop: st.dragged ? 0 : far ? 1.3 : .42, ease: far ? 'plain' : 'hand' }); A.land((e - now) / sp - 25); end = t.go(p, z, { at: e, dur: 240 * sp, hop: 0, ease: (u, x) => { x.g.position.copy(z.p); x.g.quaternion.setFromAxisAngle(ax, Math.sin(u * Math.PI * 3) * (st.dragged ? .03 : .075) * (1 - u)); } });
    if (A.view.outcome && !A.reduce) for (let n = 0; n < 3; n++) { const s = end + (n ? 0 : 120 * sp); end = t.go(p, z, { at: s, dur: 360 * sp, hop: 0, ease: (u, x) => { x.g.position.set(z.p.x, 4 * u * (1 - u) * (n === 1 ? .95 : .6), z.p.z); x.g.quaternion.copy(T.yaw(n === 1 ? u * Math.PI * 2 : 0)); } }); A.sfx('WOOD', (end - now) / sp - 15, { volume: .5, rate: 1.1 + n * .1 }); }
  } });
  // 新しい対局: 壁を台へ 1 枚ずつ立てていき、最後にコマを置く
  if (!fresh && A.view.moves === 0 && !A.reduce) { const D0 = (p, at, h, d) => { const z = { p: p.g.position.clone(), q: p.g.quaternion.clone(), floor: p.floor }; p.g.visible = false; t.ground(p); return t.go(p, z, { at, dur: d * sp, hop: 0, ease: (u, x) => { x.g.visible = true; x.g.position.set(z.p.x, z.p.y + (u < .7 ? h * (1 - (u / .7) ** 2) : Math.sin((u - .7) / .3 * Math.PI) * h * .035), z.p.z); } }); }; const cnt = b.n === 2 ? 10 : 5;
    for (const p of [...t.pieces.values()]) { const m = /^S(\d)_(\d+)$/.exec(p.slot || ''); if (m) { const at = now + (90 + +m[2] * (b.n === 2 ? 58 : 90) + +m[1] * 22) * sp; end = Math.max(end, D0(p, at, 1.7, 260)); if (m[1] === '0') A.sfx('WOOD', (at - now) / sp + 180, { volume: .3, rate: 1.15 + T.rnd(+m[2]) * .2 }); } }
    for (const p of t.pieces.values()) if (/^p/.test(p.slot || '')) { const s = +p.slot[1], at = now + (150 + cnt * (b.n === 2 ? 58 : 90) + s * 130) * sp; end = Math.max(end, D0(p, at, 1.5, 300)); A.sfx('WOOD', (at - now) / sp + 205, { volume: .55, rate: .95 + s * .06 }); } }
  // ---- 印
  const M = [], gh = ui.ghost; t.gk = gh ? [gh.x, gh.y, gh.vertical ? 1 : 0].join() : ''; if (la && la.type === 'wall') { const w = wallPose(la.x, la.y, la.vertical, WTOP + .004), m = T.mark('cap', w.p, { w: 1.62 / .93, d: .052 / .93, color: '#e2442f', op: .95 }); m.quaternion.copy(w.q); M.push(m); } else if (la) { const p = b.pawns[la.seat]; M.push(T.mark('last', cellAt(p.x, p.y, .01), { w: 1, d: 1 })); if (la.from) { const f = typeof la.from === 'number' ? [la.from % 9, Math.floor(la.from / 9)] : Array.isArray(la.from) ? la.from : [la.from.x, la.from.y]; M.push(T.mark('from', cellAt(...f, .01), { w: .9, d: .9, op: .3 })); } }
  if (gh) { const w = wallPose(gh.x, gh.y, gh.vertical), ok = A.legal.has(ui.mv), m = new THREE.Group(), q = ghostWall(ok, .82); q.position.copy(w.p); q.quaternion.copy(w.q); m.add(q); m.userData.mark = 'ghost'; M.push(m); }
  const me = b.pawns[r], legal = [...A.legal].filter((m) => m < 100), dots = () => legal.map((m) => { const x = m % 9, y = Math.floor(m / 9), jump = Math.abs(x - me.x) + Math.abs(y - me.y) > 1; return T.mark('can', cellAt(x, y, .012), { shape: 'spot', r: jump ? .27 : .16, ring: jump, color: '#fff1d2', op: .82 }); }); if (ui.pawnSel) M.push(T.mark('sel', cellAt(me.x, me.y, .012), { w: 1, d: 1 }), ...dots());
  t.setMarks(M, end > now ? end : 0); if (end > now && !A.reduce) A.anim((end - now) / sp + 30); t.state = { h: A.handle, b, moves: A.view.moves, rk, dragged: false };
  // 運んでいる壁は、指した溝の向きへくるっと回す
  t.fx = () => { if (t.dragW && t.dragQ) t.dragW.g.quaternion.slerp(t.dragQ, .28); return !!t.dragW; };
  // ---- 押す所
  let html = ''; if (ui.canWall) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const p = wallPose(x, y, false).p; html += T.hit(`data-qdhit="${x},${y}"`, [p.x, 0, p.z, .5, .5], true, '壁の場所'); } if (ui.canWall) { const c = b.n === 2 ? 10 : 5, p = rackAt(SIDE(r, b.me), 0, b.n, port).add(rackAt(SIDE(r, b.me), c - 1, b.n, port)).multiplyScalar(.5), l = c * SP; html += T.hit('data-qdstock="1"', [p.x, 0, p.z, port ? l : 2, port ? 2 : l], true, '残りの壁'); }
  b.pawns.forEach((p, s) => { const c = cellAt(p.x, p.y); html += T.hit(`data-qpawn="${s}"`, [c.x, 0, c.z, .8, .8, .5], ui.mine && s === b.me, 'コマ').replace('class="t3b"', `class="t3b${ui.mine && s === b.me ? ' qd-pawn me' : ''}"`); });
  if (ui.pawnSel) for (const m of legal) { const c = cellAt(m % 9, Math.floor(m / 9)); html += T.hit(`data-m="${m}"`, [c.x, 0, c.z, .94, .94], true, '進む'); }
  if (!A.view.outcome && b.turn !== b.me && A.view.legal) for (const m of A.view.legal) { if (m < 100) { const c = cellAt(m % 9, Math.floor(m / 9)); html += T.hit(`data-m="${m}"`, [c.x, 0, c.z, .6, .6], false); } else { const i = m - 100, v = i % 2, k = (i - v) / 2, w = wallPose(k % 8, Math.floor(k / 8), !!v), hz = w.q === T.Q0; html += T.hit(`data-m="${m}"`, [w.p.x, 0, w.p.z, hz ? WL : WT, hz ? WT : WL], false); } }
  const mvOf = (o) => { if (o[0] === 'm') return +o.slice(1); const [x, y, v] = o.slice(1).split(',').map(Number); return ui.code({ x, y, vertical: !!v }); };
  const drag = ui.mine ? { can: (k) => k === 'stock' || k === 'p' + b.me, ok: (k, o) => (k === 'stock' ? o[0] === 'h' && o.split(',').length === 3 : o[0] === 'm') && A.legal.has(mvOf(o)), lift: .55, start: (k, p) => { if (k === 'stock') { t.dragW = p; t.dragQ = p.g.quaternion.clone(); t.pawnMode = false; t.setMarks(M.filter((m) => !/can|sel|ghost/.test(m.userData.mark))); } else { t.dragP = p; t.pawnMode = true; t.setMarks([...M.filter((m) => !/can|sel|ghost/.test(m.userData.mark)), ...dots()]); } }, drop: (k, o) => { t.state.dragged = true; ui.set(null); t.dragW = t.dragP = null; A.play(mvOf(o)); return true; }, cancel: () => { t.dragW = t.dragP = null; ui.set(null); A.redraw(); } } : null;
  T.board(t, A, html, (d) => { const w = t.want; ui.tap(d, !!(d.qdhit && w && w.xy === d.qdhit && performance.now() - w.at < 500 && w.v)); }, { drag, keyOf: (d) => (d.qdhit ? 'q' + d.qdhit : d.qdstock ? 'stock' : d.qpawn != null ? 'p' + d.qpawn : 'm' + d.m) });
  for (const [k, e] of [...t.btns]) if (k[0] === 'q') { t.btns.set('h' + k.slice(1) + ',0', e); t.btns.set('h' + k.slice(1) + ',1', e); } // 溝の向きごとの名前
  ui.acts(); return true;
}
export const defs = () => [def];
