/* ペグ・ソリティアの場面: 木の机に、ろくろで引いたくるみの丸い盤(三角の盤は角の丸い三角)。穴の口は面取りで、真ちゅうの細い輪が 1 本。
 * ペグは染め木の 3 色で、穴に差した分だけ軸が隠れる。取ったペグは、横(縦長の画面は手前)の木の皿に寝かせて並べる。穴の間 = 1、盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V } = T;
const TY = -.62, HR = .2, HD = .36, HEAD = .262, TOP = .74, FL = TY + .09;
const kindOf = (b) => (b.boardType === 'triangle' ? 'tri' : b.boardType === 'european' ? 'euro' : 'cross');
const TR = .96, at = (b, i) => { const [r, c] = b.holes[i]; if (b.boardType !== 'triangle') return [c - 3, r - 3]; const n = Math.max(...b.holes.map((h) => h[0])); return [(c - r / 2) * 1.08, (r - n * .62) * TR]; };
const bound = (tri, N) => (tri ? { x: N * .54 + 1.2, z0: -(N * .62 * TR + 1.34), z1: N * .38 * TR + .96 } : { x: 4.16, z0: -4.16, z1: 4.16 });
// 皿: 寝かせたペグの並び
const PX = .61, PZ = 1.2, grid = (port, tri) => (tri ? (port ? [7, 2] : [3, 5]) : port ? [12, 3] : [5, 7]);
function trayAt(port, tri, N) { const [c, r] = grid(port, tri), w = c * PX + .3, d = r * PZ + .26, B = bound(tri, N); return { c, r, w, d, x: port ? 0 : B.x + .95 + w / 2, z: port ? B.z1 + .85 + d / 2 : tri ? (B.z0 + B.z1) / 2 + .2 : 0 }; }
const LIE = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + .06, 0, 0, 'YXZ'));
function outPose(k, port, tri, N) { const t = trayAt(port, tri, N), c = k % t.c, r = Math.floor(k / t.c), q = new THREE.Quaternion().setFromAxisAngle(T.Y, (T.rnd(k + 3) - .5) * .12).multiply(LIE); return { p: V(t.x + (c - (t.c - 1) / 2) * PX, FL + HEAD * .93, t.z + (r - (t.r - 1) / 2) * PZ - .14), q, floor: FL }; }

const cache = {};
const def = (kind, N, holes) => cache[kind + N] || (cache[kind + N] = {
  name: 'peg-' + kind + N, phone: 1536, ink: ['#2b2118', '#463721'], bg: '#8fb5b3',
  light: { at: [-5.2, 10.5, -4.6], key: 2.3, color: '#fff5e6', fill: .58, sky: '#fffaf0', ground: '#bd9c6c', env: .46, span: 9, soft: 2.7 },
  need() { for (const k of ['walnut', 'maple', 'rosewood']) T.tex(k); },
  build(sc) {
    P.ground(sc, TY, 'linen', '#8fb5b3'); const tri = kind === 'tri', w = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .42, clearcoat: .4, clearcoatRoughness: .24 }, o));
    const wal = w('walnut', 1, '#bd8a68'), brass = P.brass(), mouth = HR + .055, R = 4.16, B = bound(tri, N);
    const cir = (r, n = 40) => holes.map(([x, z]) => T.circlePts(r, n).map((p) => [p[0] + x, p[1] + z])), many = (g) => T.merge(holes.map(([x, z]) => { const c = g.clone(); c.translate(x, 0, z); return c; }));
    // 盤の形: 上の面(穴あき)と、角を落とした側面
    let edge; if (tri) { const q = [[0, B.z0 - .62], [B.x + .72, B.z1], [-B.x - .72, B.z1]]; edge = (d) => { const s = T.rounded(q, .95, 12), o = s.map((p) => [p[0] - p[2] * d, p[1] - p[3] * d]); return o; }; } else edge = (d) => T.circlePts(R - d, 96).map((p) => [p[0], p[1]]);
    const out = tri ? T.rounded([[0, B.z0 - .62], [B.x + .72, B.z1], [-B.x - .72, B.z1]], .95, 12) : T.circlePts(R, 96);
    sc.add(T.mesh(P.plate(edge(.13), { uvs: .17, rot: Math.PI / 2, off: [.2, .35], holes: cir(mouth, T.sm(40, 24)) }), wal));
    sc.add(T.mesh(T.loft(out, [{ y: TY + .1, d: .30, a: -.5 }, { y: TY + .14, d: .22, a: -.5 }, { y: TY + .3, d: .05, a: -.3 }, { y: -.2, d: 0 }, { y: -.1, d: .012, a: .3 }, { y: -.04, d: .045, a: .8 }, { y: -.01, d: .09, a: 1.2 }, { y: 0, d: .13, a: 1.57 }], { uvs: .022, cap: false }), wal));
    sc.add(T.mesh(T.loft(out, [{ y: TY, d: .42 }, { y: TY + .1, d: .42 }], { uvs: .2, cap: false }), w('walnut', 1, '#5b4032')));
    // ふちの溝と、真ちゅうの輪
    const ring = (a, c, y, m, k) => { const p = edge(a), q = edge(c); sc.add(T.mesh(P.strip(p, q, { y, uvs: .5 }), P.lay(m, k), { cast: false })); };
    ring(.29, .325, .003, brass, 2);
    // 穴: 面取りした口・壁・底
    sc.add(T.mesh(many(T.lathe([[mouth, 0], [mouth - .018, -.008], [HR + .012, -.038], [HR, -.06]], T.sm(36, 24))), w('walnut', 1, '#7d543f'), { cast: false }));
    const inn = T.std({ color: '#3b2619', roughness: .8 }); inn.side = THREE.DoubleSide; sc.add(T.mesh(many(T.lathe([[HR, -.055], [HR - .004, -HD]], T.sm(32, 24))), inn, { cast: false }));
    sc.add(T.mesh(P.inlay(cir(HR, T.sm(28, 24)), { y: -HD }), T.std({ color: '#2a1a11', roughness: .9 }), { cast: false }));
    // 皿
    sc.trays = [false, true].map((port) => { const t = trayAt(port, tri, N), g = new THREE.Group(), e = T.rectPts(t.w, t.d); g.position.set(t.x, 0, t.z); T.mesh(P.plate(e, { y: FL, uvs: .2, rot: port ? Math.PI / 2 : 0, off: [.6, .1] }), w('walnut', 1, '#a97c5f'), { parent: g, cast: false }); T.mesh(P.moulding(t.w, t.d, [[0, FL - .02], [0, FL + .03], [.012, TY + .30], [.035, TY + .335], [.085, TY + .345], [.125, TY + .32], [.15, TY + .26], [.155, TY + .07], [.13, TY + .02], [.11, TY]], { r0: .06, r1: .2, seg: 8, uvs: .24 }), wal, { parent: g }); sc.add(g); return g; });
    // ペグ: ろくろで引いた玉と、くびれ、穴に入る軸。木目が縦に通る
    const pr = T.curve([[0, -.30, 1], [.118, -.30, 1], [.132, -.285], [.142, -.1], [.150, .02], [.152, .06], [.128, .17], [.116, .235], [.138, .285], [.205, .335], [.250, .41], [HEAD, .485], [.248, .575], [.205, .655], [.13, .715], [.06, .737], [0, TOP]], T.sm(6, 3)), g = T.lathe(pr, T.sm(44, 24)), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)); u.setXY(i, Math.cos(a) * r * .9 + .3, p.getY(i) * .42 + Math.sin(a) * r * .25); }
    sc.pegG = g; const o = { roughness: .34, clearcoat: .6, clearcoatRoughness: .16, grain: 2 }; sc.pegM = { blue: P.dyed('#2f66ad', o), red: P.dyed('#bb352e', o), maple: w('maple', 1, '#f6dfb8', { roughness: .34, clearcoat: .6, clearcoatRoughness: .16, grain: 1.3 }) };
  },
  view({ port }) {
    const tri = kind === 'tri', B = bound(tri, N), t = trayAt(port, tri, N), x = B.x + (tri ? .1 : 0), P0 = [[-x, 0, B.z0], [x, 0, B.z0], [-x, TY, B.z1], [x, TY, B.z1], [0, TOP, holes.reduce((m, h) => Math.min(m, h[1]), 0)]];
    if (port) return { pitch: 1.12, fov: 16, pts: [...P0, [-t.w / 2 - .16, TY, t.z + t.d / 2 + .16], [t.w / 2 + .16, TY, t.z + t.d / 2 + .16]], pad: [.02, .012, .01, .012], key: 'p' };
    return { pitch: 1.04, fov: 15, pts: [...P0, [t.x + t.w / 2 + .16, TY + .35, t.z - t.d / 2 - .16], [t.x + t.w / 2 + .16, TY, t.z + t.d / 2 + .16]], pad: [.012, .02, .02, .02], key: 'w' };
  },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, 0); if (!p) return null; let k = null, bd = .5; holes.forEach(([x, z], i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; k = 'i' + i; } }); return k; },
  hover(k) { const [x, z] = holes[+k.slice(1)]; return T.mark('hover', V(x, .012, z), { shape: 'spot', r: .4, thin: .13 }); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
});
const of = (b) => { const N = b.boardType === 'triangle' ? Math.max(...b.holes.map((h) => h[0])) : 6; return def(kindOf(b), N, b.holes.map((_, i) => at(b, i))); };

export function render(b, A) {
  const d = of(b), t = T.show(d, A); if (!t) return false; const Q = window.TWELVE; Q.prep(b, A); const port = t.port, tri = b.boardType === 'triangle', N = tri ? Math.max(...b.holes.map((h) => h[0])) : 6, H = b.holes.map((_, i) => at(b, i)), legal = A.legal, sel = A.selected ?? null, to = (f) => [...legal].filter((m) => Math.floor(m / 64) === f).map((m) => m % 64), src = new Set([...legal].map((m) => Math.floor(m / 64)));
  t.trays.forEach((g, i) => { g.visible = i === +port; });
  const total = { blue: 0, red: 0, maple: 0 }, left = { blue: 0, red: 0, maple: 0 }; b.holes.forEach((h, i) => { const k = Q.pegFinish(h); total[k]++; if (b.cells[i]) left[k]++; }); const cnt = { blue: total.blue - left.blue, red: total.red - left.red, maple: total.maple - left.maple }; cnt[Q.pegHoleKind(b)]--; const out = Q.seqOf('peg', A.handle, cnt);
  const mk = (k) => () => t.piece(T.mesh(t.pegG, t.pegM[k]), '', { foot: .72, blobOp: .5 }), up = (i) => ({ p: V(H[i][0], sel === i ? .26 : 0, H[i][1]), q: T.yaw(T.rnd(i + 9) * 6.28), floor: 0 }), w = new Map();
  b.holes.forEach((h, i) => { if (b.cells[i]) w.set('h' + i, { key: Q.pegFinish(h), cell: 'i' + i, pose: up(i), make: mk(Q.pegFinish(h)) }); }); out.forEach((k, i) => w.set('o' + i, { key: k, cell: null, pose: outPose(i, port, tri, N), make: mk(k) }));
  const st = t.state, now = performance.now(), sp = A.speed, lf = b.lastFrom, lt = b.lastTo, fresh = !!st && st.h === A.handle && st.port === port, moved = fresh && !A.reduce && st.n + 1 === A.view.moves && lf >= 0 && lt >= 0 && st.c[lf] && !st.c[lt] && b.cells[lt]; let end = 0;
  T.sync(t, w, { fresh, speed: sp * .6, reduce: A.reduce, plan: !moved ? null : (c) => {
    const n = c.need('h' + lt), p = c.take('h' + lf), f = b.holes[lf], g = b.holes[lt], mid = b.holes.findIndex(([r, q]) => r * 2 === f[0] + g[0] && q * 2 === f[1] + g[1]), q = c.take('h' + mid), last = out.length - 1, m = c.need('o' + last);
    if (n && p) { c.adopt(p, 'h' + lt, n); const a = t.go(p, n.pose, { at: now, dur: (st.drag ? 160 : 460) * sp, hop: st.drag ? .1 : 1.15 }); A.land((st.drag ? 120 : 410)); end = a || now + 460 * sp; }
    if (q && m) { c.adopt(q, 'o' + last, m); t.go(q, { p: V(H[mid][0], .95, H[mid][1]), q: T.Q0, floor: 0 }, { at: now + (st.drag ? 120 : 380) * sp, dur: 240 * sp, hop: 0, ease: 'plain' }); t.go(q, m.pose, { dur: 480 * sp, hop: .7, ease: 'fly' }); end = now + ((st.drag ? 120 : 380) + 720) * sp; A.sfx('WOOD', ((st.drag ? 120 : 380) + 700), { volume: .5, rate: 1.25 }); }
  } });
  const M = [], p = (i, y = .013) => V(H[i][0], y, H[i][1]); if (lt >= 0 && b.cells[lt] && A.view.moves) M.push(T.mark('last', p(lt), { shape: 'spot', r: .38, thin: .13 })); if (sel != null) { M.push(T.mark('sel', p(sel, .015), { shape: 'spot', r: .38, thin: .13 })); if (A.hints !== false) for (const i of to(sel)) M.push(T.mark('can', p(i), { shape: 'spot', r: .36, ring: true, thin: .2, color: '#19b9d8', op: .95 })); }
  t.setMarks(M, 0); if (end > now) A.anim((end - now) / sp + 20); t.state = { h: A.handle, n: A.view.moves, c: b.cells.slice(), port };
  let html = ''; b.holes.forEach((_, i) => { html += T.hit(`data-src="${i}" data-piece="peg-${i}"`, [H[i][0], 0, H[i][1], .84, .84, b.cells[i] ? TOP : 0], A.canPlay && (src.has(i) || (sel != null && legal.has(sel * 64 + i))), '穴 ' + (i + 1)); });
  const id = (k) => +k.slice(1);
  T.board(t, A, html, (e) => { if (e.src != null && A.canPlay) Q.select(b, A, +e.src); }, { keyOf: (e) => 'i' + e.src, drag: A.canPlay ? { lift: .7, can: (k) => src.has(id(k)), ok: (k, o) => legal.has(id(k) * 64 + id(o)), drop: (k, o) => { t.state.drag = true; A.sel = null; A.play(id(k) * 64 + id(o)); return true; }, cancel: () => A.redraw() } : null });
  Q.acts(b, A); return true;
}
export const defs = (k, v) => (v && v.holes ? [of(v)] : []);
