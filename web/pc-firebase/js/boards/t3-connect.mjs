/* コネクトフォーの場面(2026-12-29 作り直し): 昔の「四目並べ」の箱と同じ作り。無垢の台に立つ、穴のあいた前板と、1 枚の背板。その間へ、赤と青に染めた挽き物の円盤を上から落とす。
 * 円盤は重さで落ちて、下で小さくはねる。残りの円盤は、くぼみが 3 つある木の皿(盤の横。縦長は手前)に積んである。
 * 次の対局(もう一度)では、真ちゅうの取っ手が倒れて底の板が開き、円盤が台の受け皿へすべり出て、木の皿へ戻る。待ったは、円盤が上へ抜けて木の皿へ戻る。
 * そろった 4 つ: 端から順に真ちゅうの輪、最後に真ちゅうの棒。長さの単位 = 穴の間。x = 列、y = 高さ、z = 手前。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, HR = .405, DR = .465, DT = .21, PZ = .125, PT = .12, FL = .15, Y0 = 1.3, HW = 3.62, G = 46, E1 = .25, UV = .15;
const cx = (c) => c - 3, cy = (r) => Y0 + r, BOT = Y0 - .6, TOP = Y0 + 5.92, FZ = PZ + PT, FRONT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), COL = { 1: '#b8281c', 2: '#23509c' };
// ------------------------------------------------------------ 形
/** 木目を (x, y) から決める */
const planar = (g, k = UV, off = [0, 0], rot = 0) => { const p = g.attributes.position, u = new Float32Array(p.count * 2), c = Math.cos(rot), s = Math.sin(rot); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); u[i * 2] = (x * c + y * s) * k + off[0]; u[i * 2 + 1] = (y * c - x * s + z) * k + off[1]; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };
const box = (x0, x1, y0, y1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
/** 前を向いた象嵌(点は [x, 高さ])。z = 面の場所 */
const face = (g) => { g.rotateX(Math.PI / 2); return g; }, up = (l) => l.map(([x, y]) => [x, -y]);
/** 前板: 1 マスずつ作って並べる(大きい 1 枚に穴を 42 個あけると、面の割り方がくずれる)。上の縁は、円盤を入れる所をさらった形 */
function plate() {
  const ho = HR + .026, sh = new THREE.Shape([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map((p) => new THREE.Vector2(...p))), h = new THREE.Path(); h.absarc(0, 0, ho, 0, Math.PI * 2, true); sh.holes.push(h);
  const f = new THREE.ShapeGeometry(sh, T.sm(24, 16)), rim = T.lathe([[ho, 0], [HR + .009, -.007], [HR, -.028], [HR, -PT]], T.sm(44, 32)); rim.rotateX(Math.PI / 2);
  { const n = rim.attributes.normal, x = rim.index.array, A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), p = rim.attributes.position; for (let i = 0; i < n.count; i++) if (n.getX(i) * p.getX(i) + n.getY(i) * p.getY(i) > 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); /* 穴の内側を向ける */
    for (let i = 0; i < x.length; i += 3) { A.fromBufferAttribute(p, x[i]); B.fromBufferAttribute(p, x[i + 1]).sub(A); C.fromBufferAttribute(p, x[i + 2]).sub(A); B.cross(C); if (B.x * n.getX(x[i]) + B.y * n.getY(x[i]) + B.z * n.getZ(x[i]) < 0) [x[i + 1], x[i + 2]] = [x[i + 2], x[i + 1]]; } }
  const L = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const q of [f, rim]) { const g = q.clone(); g.translate(cx(c), cy(r), FZ); L.push(g); }
  const y0 = Y0 - .5, y1 = Y0 + 5.5, yt = y1 + .32; for (const s of [-1, 1]) L.push(box(Math.min(s * 3.5, s * HW), Math.max(s * 3.5, s * HW), BOT, y1, PZ, FZ)); L.push(box(-3.5, 3.5, BOT, y0, PZ, FZ));
  const t = new THREE.Shape(); t.moveTo(-HW, y1); t.lineTo(HW, y1); t.lineTo(HW, yt); for (let c = 6; c >= 0; c--) { t.lineTo(cx(c) + .37, yt); t.absellipse(cx(c), yt, .37, .15, 0, Math.PI, true, 0); } t.lineTo(-HW, yt); const e = new THREE.ExtrudeGeometry(t, { depth: PT, bevelEnabled: false, curveSegments: 18 }); e.translate(0, 0, PZ); L.push(e);
  return planar(T.merge(L), UV, [.52, .1]);
}
/** 穴のまわりの細い線、4 つの穴の間の星、板のまわりの線 */
function lines() {
  const z = FZ, ring = new THREE.RingGeometry(HR + .034, HR + .05, T.sm(44, 32)), R = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) { const g = ring.clone(); g.translate(cx(c), cy(r), z); R.push(g); }
  const st = []; const a0 = Math.asin(.5 / .565), n = 5; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) { const o = [cx(c) + .5, cy(r) + .5], q = []; for (let k = 0; k < 4; k++) { const cc = [[.5, .5], [-.5, .5], [-.5, -.5], [.5, -.5]][k], b0 = Math.PI * (1.5 + k * .5) - (Math.PI / 2 - a0), b1 = Math.PI * (1 + k * .5) + (Math.PI / 2 - a0); for (let i = 0; i < n; i++) { const t = b0 + (b1 - b0) * i / n; q.push([o[0] + cc[0] + Math.cos(t) * .565, o[1] + cc[1] + Math.sin(t) * .565]); } } st.push(up(q)); }
  const rc = (d) => up([[-3.5 - d, Y0 - .5 - d], [3.5 + d, Y0 - .5 - d], [3.5 + d, Y0 + 5.5 + d], [-3.5 - d, Y0 + 5.5 + d]]);
  return { ring: planar(T.merge(R), .5), star: planar(T.merge(st.map((q) => face(P.plate(q, { y: z })))), .5), edge: face(P.strip(rc(.044), rc(.066), { y: z, uvs: .4 })) };
}
/** 円盤: 縁を残して中を浅くさらい、細い輪を 1 本残した挽き物。木目は板目(1 枚の板から挽いた物) */
function discGeo() {
  const h = DT / 2, b = .04, half = (s) => [[DR, 0], [DR, h - b], ...[1, 2, 3].map((i) => [DR - b + Math.cos(i * Math.PI / 6) * b, h - b + Math.sin(i * Math.PI / 6) * b]), [.385, h], [.366, h - .008], [.35, h - .03], [.325, h - .038], [.232, h - .034], [.222, h - .022], [.206, h - .018], [.19, h - .022], [.18, h - .033], [.09, h - .029], [0, h - .027]].map(([x, y]) => [x, y * s]);
  const g = T.lathe([...half(-1).slice(1).reverse(), ...half(1)], T.sm(48, 32)), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .42 + .5, (p.getZ(i) + p.getY(i) * .8) * .42 + .3); return g;
}
/** 円盤の皿: くぼみが 3 つ */
function dish() {
  const w = 1.2, d = 3.32, r = .59, b = .05, H = .16, y = .06, hr = DR + .035, inn = T.rounded(T.rectPts(w - 2 * b, d - 2 * b), r - b, 10).map((p) => [p[0], p[1]]), zs = [-1.06, 0, 1.06];
  const side = T.loft(T.rounded(T.rectPts(w, d), r, 10), [{ y: 0, d: .03, a: -.6 }, { y: .03, d: 0 }, ...[0, .35, .7, 1].map((t) => ({ y: H - b + Math.sin(t * Math.PI / 2) * b, d: b - Math.cos(t * Math.PI / 2) * b, a: t * Math.PI / 2 }))], { cap: false, uvs: .3 });
  const top = P.plate(inn, { y: H, uvs: .3, holes: zs.map((z) => T.circlePts(hr + .02, T.sm(40, 28)).map((p) => [p[0], p[1] + z]).reverse()) }), well = T.lathe([[0, y], [hr - .03, y], [hr - .006, y + .008], [hr, y + .03], [hr, H - .02], [hr + .02, H]].reverse(), T.sm(40, 28));
  { const n = well.attributes.normal, p = well.attributes.position, x = well.index.array, A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), u = well.attributes.uv; for (let i = 0; i < n.count; i++) { if (n.getY(i) < -.01 || n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i) > .01) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); u.setXY(i, p.getX(i) * .3, (p.getZ(i) + p.getY(i)) * .3); } for (let i = 0; i < x.length; i += 3) { A.fromBufferAttribute(p, x[i]); B.fromBufferAttribute(p, x[i + 1]).sub(A); C.fromBufferAttribute(p, x[i + 2]).sub(A); B.cross(C); const j = x[i], k = x[i + 1], l = x[i + 2]; if (B.x * (n.getX(j) + n.getX(k) + n.getX(l)) + B.y * (n.getY(j) + n.getY(k) + n.getY(l)) + B.z * (n.getZ(j) + n.getZ(k) + n.getZ(l)) < 0) [x[i + 1], x[i + 2]] = [x[i + 2], x[i + 1]]; } }
  return T.merge([side, top, ...zs.map((z) => { const g = well.clone(); g.translate(0, 0, z); return g; })]);
}
// ------------------------------------------------------------ 置き場
/** 皿の場所と向き */
const dishAt = (s, port) => (port ? { p: V(s * 1.86, 0, 2.95), a: -s * Math.PI / 2 } : { p: V(s * 5.16, 0, .12), a: -s * .2 });
/** 山の場所。k 個目(0 が一番下)。7 枚ずつ 3 つの山 */
function pileAt(col, k, port) { const s = col === 1 ? -1 : 1, j = Math.floor(k / 7), o = dishAt(s, port), w = T.rnd(k * 3 + col) - .5, w2 = T.rnd(k * 5 + col) - .5; return { p: V(w * .035, .06 + DT / 2 + (k % 7) * (DT + .003), (1 - j) * 1.06 + w2 * .035).applyQuaternion(T.yaw(o.a)).add(o.p), q: T.yaw(w * 6) }; }
const spin = (i) => (T.rnd(i * 11 + 3) - .5) * 2.2, stand = (a) => FRONT.clone().multiply(T.yaw(a));
const inAt = (i) => ({ p: V(cx(i % 7), cy(Math.floor(i / 7)), 0), q: stand(spin(i)) }), overAt = (c, y = TOP + .62, a = .4) => ({ p: V(cx(c), y, 0), q: stand(a) });
/** 手で運ぶ: まっすぐ持ち上げ、回しながら運び、行き先の上から下ろす。c1・c2 = 途中で引っぱる 2 点の [高さ, 手前へ](柱や手前の山に当たらない所を通す) */
const carry = (c1, c2, r0 = .16, r1 = .8) => (k, x, f, o) => { const e = ss(0, 1, k), n = 1 - e, a = n * n * n, b = 3 * n * n * e, c = 3 * n * e * e, d = e * e * e; x.g.position.set((a + b) * f.p.x + (c + d) * o.p.x, a * f.p.y + b * c1(f.p)[0] + c * c2(o.p)[0] + d * o.p.y, a * f.p.z + b * c1(f.p)[1] + c * c2(o.p)[1] + d * o.p.z); x.g.quaternion.slerpQuaternions(f.q, o.q, ss(r0, r1, k)); };
const overSlot = (p) => [p.y + .4, 1.8], overPile = (p) => [Math.max(2.9, p.y + 1.2), Math.max(2.1, p.z + .1)];
const tFall = (h) => Math.sqrt(2 * h / G) * 1000 * 1.0;
/** 高さ h から落ちて、2 回はねて止まる。t = 秒 → 下からの高さ */
function fallY(h, t) { let a = Math.sqrt(2 * h / G); if (t < a) return h - G * t * t / 2; t -= a; let v = E1 * G * a; for (let i = 0; i < 3; i++) { const d = 2 * v / G; if (t < d) return v * t - G * t * t / 2; t -= d; v *= E1; } return 0; }
const fallMs = (h) => { const a = Math.sqrt(2 * h / G); return (a + 2 * a * (E1 + E1 * E1 + E1 * E1 * E1)) * 1000; };

const def = {
  name: 'connect', phone: 2048, ink: ['#2b2118', '#463721'], bg: '#a9c0c6', light: { at: [-5.2, 9.5, 11.5], key: 2.35, color: '#fff1dc', fill: .6, sky: '#fdf6ea', ground: '#7a5a44', env: .46, span: 9.5, soft: 2.8 },
  need() { for (const k of ['maple', 'walnut', 'rosewood']) T.tex(k); },
  build(sc) {
    { const m = P.ground(sc, 0, 'linen', '#a9c0c6'); m.position.z = -24;
      // 灯の届かない奥は暗い(板の筋が遠くで詰まって、ちらつかないように)
      const zs = [-3, -6, -9, -13, -19, -69], al = [0, .16, .42, .72, .94, 1], pos = [], col = [], ix = [], c = new THREE.Color(def.bg); zs.forEach((z, i) => { for (const x of [-70, 70]) { pos.push(x, .01 + i * .012, z); col.push(c.r, c.g, c.b, al[i]); } if (i) { const a = i * 2 - 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ix); const f = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false })); f.renderOrder = -1; sc.add(f); }
    const board = T.std({ map: T.tex('walnut'), color: '#dca27a', roughness: .5 }), back = T.std({ map: T.tex('maple'), color: '#c6935c', grain: 1.3, roughness: .6 }), rose = T.phy({ map: T.tex('rosewood'), color: '#e2b295', roughness: .42, clearcoat: .5, clearcoatRoughness: .3 }), floor = T.std({ map: T.tex('walnut'), color: '#b98a6c', roughness: .5 }), pale = P.lay(T.std({ map: T.tex('maple'), color: '#ffe9c4' }), 2), mid = P.lay(T.std({ map: T.tex('maple'), color: '#bd8650' }), 2), brass = P.brass();
    // 台: 受け皿になる底と、面取りした縁
    const bd = 2.3, bz = .5, base = P.moulding(7.66, bd, [[0, FL, 1], [0, .25], [.02, .29], [.06, .31], [.15, .31], [.19, .295], [.205, .26, 1], [.235, .235, 1], [.3, .2], [.345, .13], [.36, .09, 1], [.36, 0]], { r0: .03, r1: .16 }); sc.add(T.mesh(base, rose, { at: [0, 0, bz] }));
    const rc = (x, z) => [[-x, bz - z], [x, bz - z], [x, bz + z], [-x, bz + z]]; sc.add(T.mesh(P.plate(rc(3.86, bd / 2 + .03), { y: FL, uvs: .16 }), floor, { cast: false })); sc.add(T.mesh(P.strip(rc(3.6, bd / 2 - .16), rc(3.575, bd / 2 - .185), { y: FL + .001, uvs: .4 }), pale, { cast: false }));
    // 背板・前板・象嵌
    sc.add(T.mesh(planar(box(-HW, HW, FL, Y0 + 5.96, -PZ - .1, -PZ), UV, [.2, .3], Math.PI / 2), back)); sc.add(T.mesh(plate(), board)); const ln = lines(); sc.add(T.mesh(ln.ring, pale, { cast: false })); sc.add(T.mesh(ln.star, mid, { cast: false })); sc.add(T.mesh(ln.edge, pale, { cast: false }));
    // 柱: 前の面に細い線、上に挽き物の頭
    const pt = Y0 + 5.98, post = T.slab(T.rectPts(.42, .68), .05, .2, pt, .03, { uvs: .2 }), cap = T.slab(T.rectPts(.54, .8), .06, pt - .005, pt + .1, .045, { uvs: .2 }), knob = T.lathe(T.curve([[.15, pt + .09, 1], [.1, pt + .13], [.075, pt + .17], [.13, pt + .24], [.15, pt + .31], [.1, pt + .39], [0, pt + .42]].map((p) => p), 5), 28), pr = (d) => up([[-.21 + d, .46 + d], [.21 - d, .46 + d], [.21 - d, pt - .05 - d], [-.21 + d, pt - .05 - d]]);
    for (const s of [-1, 1]) { const x = s * (HW + .21); for (const g of [post, cap, knob]) sc.add(T.mesh(g, rose, { at: [x, 0, .02] })); sc.add(T.mesh(face(P.strip(pr(.07), pr(.09), { y: .3605, uvs: .4 })), pale, { cast: false, at: [x, 0, 0] })); }
    // 底の板(奥の辺が軸)と、右の柱の外の取っ手
    const bar = sc.bar = new THREE.Group(); bar.position.set(0, Y0 - DR - .02, -PZ + .012); bar.add(T.mesh(planar(box(-HW + .02, HW - .02, -.018, .018, 0, .22), .3), floor));
    { const X = HW + .42, tube = (r, len) => { const g = new THREE.CylinderGeometry(r, r, len, 20); g.rotateZ(Math.PI / 2); return g; }, ro = T.lathe([[.15, 0], [.15, .02], [.12, .045], [.06, .05], [0, .05]], 28); ro.rotateZ(-Math.PI / 2); sc.add(T.mesh(ro, brass, { at: [X, bar.position.y, bar.position.z] })); bar.add(T.mesh(tube(.042, .2), brass, { at: [X + .1, 0, 0] }));
      const arm = T.lathe(T.curve([[0, -.09], [.07, -.06], [.072, .02], [.04, .1], [.03, .24], [.045, .36], [.1, .44], [.1, .5], [.05, .56], [0, .575]], 4), 24); bar.add(T.mesh(arm, brass, { at: [X + .19, 0, 0] })); } sc.add(bar);
    const dg = discGeo(), dm = {}; for (const c of [1, 2]) dm[c] = P.dyed(COL[c], { map: T.tex('maple'), grain: 1.5 }); sc.dg = dg; sc.dm = dm;
    const dish1 = dish(); sc.dish = {}; for (const c of [1, 2]) sc.dish[c] = sc.add(T.mesh(dish1, rose));
    sc.discs = { 1: [], 2: [] }; for (const c of [1, 2]) for (let i = 0; i < 21; i++) { const p = sc.piece(T.mesh(dg, dm[c]), 'disc', { foot: 0 }); p.col = c; sc.discs[c].push(p); }
    sc.on = new Map(); sc.win = new THREE.Group(); sc.add(sc.win);
  },
  view({ port }) { return { pitch: port ? .4 : .33, fov: 17, pts: port ? [[-4.24, 0, 1.6], [4.24, 0, 1.6], [-4.05, TOP + 1.05, 0], [4.05, TOP + 1.05, 0], [-3.5, 0, 3.55], [3.5, 0, 3.55]] : [[-5.95, 0, 1.1], [5.95, 0, 1.1], [-4.2, 0, 2.02], [4.2, 0, 2.02], [-4.1, TOP + 1.05, 0], [4.1, TOP + 1.05, 0]], pad: port ? [.006, .006, .006, .006] : [.012, .008, .012, .012], key: String(port) }; },
  cell(ray) { const k = (.2 - ray.origin.z) / ray.direction.z; if (!(k > 0)) return null; const x = ray.origin.x + ray.direction.x * k, y = ray.origin.y + ray.direction.y * k, c = Math.floor(x + 3.5); return c >= 0 && c < 7 && y > .1 && y < TOP + 1.2 ? 'col' + c : null; },
  hover(k, t) { const c = +k.slice(3), g = new THREE.Group(); if (!t.next || t.pre === c) return null; const m = new THREE.Mesh(t.dg, t.dm[t.next]); { const o = overAt(c); m.position.copy(o.p); m.quaternion.copy(o.q); } m.castShadow = true; g.add(m); if (t.A.hints) { const e = P.ghost(t.dg, t.dm[t.next], 'c4' + t.next); e.position.copy(inAt(t.land(c) * 7 + c).p); e.quaternion.copy(inAt(t.land(c) * 7 + c).q); g.add(e); } return g; },
  before(R, t) { const p = t.topOf && t.topOf(t.next); if (t.hid && t.hid !== p) { t.hid.g.visible = true; t.hid = null; } if (p && !p.segs.length) { p.g.visible = !(t.hover && t.next); t.hid = p; } },
  tick(t, now) { let live = false; if (t.slideBar) { const [a, d] = t.slideBar, u = (now - a) / d; if (u >= 1) { t.slideBar = null; t.bar.rotation.x = 0; } else { t.bar.rotation.x = u < 0 ? 0 : 1.5 * (ss(0, 130 / d, u) - ss(1 - 260 / d, 1, u)); live = true; } } for (const m of t.win.children) if (m.userData.a != null) { const u = (now - m.userData.a) / m.userData.d; m.userData.f(Math.max(0, Math.min(1, u)), m); if (u >= 1) m.userData.a = null; else live = true; } return live; },
};
let pre = null;
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; window.BOARDKIT.pair(A, '赤', '#B8322A', '青', '#2F5AA0');
  const port = t.port, human = A.view.human && !A.view.outcome, legal = new Set(human ? A.view.legal : []), sp = A.speed, now = performance.now(), st = t.st && t.st.port === port ? t.st : null, same = st && st.h === A.handle, old = same ? st.cells : null, moved = old && old.some((v, i) => v !== b.cells[i]);
  if (t.dishPort !== port) { t.dishPort = port; for (const c of [1, 2]) { const o = dishAt(c === 1 ? -1 : 1, port); t.dish[c].position.copy(o.p); t.dish[c].rotation.y = o.a; } }
  t.land = (c) => { for (let r = 0; r < 6; r++) if (!b.cells[r * 7 + c]) return r; return 5; }; if (moved || !same || !A.pre || !legal.has(pre)) pre = null; t.pre = pre;
  if (A.reduce || !same) t.finish(); let end = 0; const used = new Set(t.on.values()), pileN = (c) => t.discs[c].filter((p) => !used.has(p)), clack = (ms, k, r) => A.later(ms, () => K.clack('wood', k, r));
  t.topOf = (c) => { if (!c) return null; const on = new Set(t.on.values()), l = t.discs[c].filter((p) => !on.has(p)); return l[l.length - 1] || null; };
  // ---- 前の対局の円盤が残っていて、新しい対局が始まった: 棒を抜いて落とす
  const spill = !same && st && t.on.size && !b.cells.some(Boolean) && !A.reduce;
  // ---- 無くなった円盤(待った・新しい対局・読み直し)
  const gone = [...t.on].filter(([i, p]) => b.cells[i] !== p.col); if (!spill) gone.sort((a, c) => c[0] - a[0]);
  if (spill) {
    // 底の板が開く → 列ごとに下の円盤から受け皿へすべり出る(下の辺が手前へ、上の辺が背板をすべり下りる)→ 皿へ戻る
    clack(60, .4, 1.25); const cnt = { 1: pileN(1).length, 2: pileN(2).length }, at = [], ST = 185; let last = 0;
    [...t.on].sort((x, y) => x[0] - y[0]).forEach(([i, p]) => { const r = Math.floor(i / 7), c = i % 7, s0 = 110 + T.rnd(c * 5 + 2) * 95 + r * 40, a = r ? Math.max(s0 + tFall(cy(r) - DR - FL), at[c] + ST) : s0 + tFall(cy(0) - DR - FL); at[c] = a; last = Math.max(last, a); p.out = { i, c, r, s0, a }; });
    t.slideBar = [now, (last + 420) * sp]; clack(last + 200, .4, 1.1); let n = 0;
    [...t.on.values()].sort((x, y) => x.out.a - y.out.a).forEach((p) => { const { i, c, r, s0, a } = p.out, x1 = cx(c) + (T.rnd(i * 7 + 2) - .5) * .06, z1 = 1.02 + T.rnd(i * 3 + 1) * .12, y1 = FL + DT / 2 + (r % 2) * DT, home = pileAt(p.col, cnt[p.col]++, port), k = n++;
      t.go(p, { p: V(cx(c), FL + DR, 0), q: stand(spin(i) + .5) }, { at: now + s0 * sp, dur: (a - s0) * sp, hop: 0, ease: (u, x, f, o) => { x.g.position.set(cx(c), f.p.y + (o.p.y - f.p.y) * u * u, 0); x.g.quaternion.copy(stand(spin(i) + .5 * u * u)); } });
      t.go(p, { p: V(x1, y1, z1), q: T.yaw(spin(i) + .5) }, { dur: 240 * sp, hop: 0, ease: (u, x, f, o) => { const w = Math.PI / 2 * (1 - ss(0, .74, u)), h = DR * Math.cos(w) + (z1 - DR) * ss(.25, 1, u); x.g.position.set(cx(c) + (x1 - cx(c)) * u, FL + DR * Math.sin(w) + (y1 - FL) * Math.cos(w), h); x.g.quaternion.setFromAxisAngle(V(1, 0, 0), w).multiply(T.yaw(spin(i) + .5)); } });
      if (k % 2 === 0) clack(a, .2 + T.rnd(i) * .2, .85 + T.rnd(i + 4) * .3);
      const e = t.go(p, home, { delay: 55 * sp, dur: 430 * sp, hop: 0, ease: carry((p) => [p.y + .8, p.z + .5], (p) => [Math.max(2.5, p.y + .8), Math.max(1.7, p.z)], .05, .7) }); end = Math.max(end, e); if (k % 3 === 0) clack((e - now) / sp - 20, .24, 1.12 + T.rnd(k) * .1); });
    t.on.clear();
  } else for (const [i, p] of gone) { t.on.delete(i); const c = i % 7, left = pileN(p.col).filter((q) => q !== p && ![...t.on.values()].includes(q)).length; used.delete(p); const home = pileAt(p.col, Math.min(20, pileN(p.col).indexOf(p)), port); if (moved && !A.reduce && left >= 0) { t.go(p, overAt(c, TOP + .62, spin(i)), { dur: 340 * sp, hop: 0, ease: 'plain' }); end = Math.max(end, t.go(p, home, { dur: 520 * sp, hop: 0, ease: carry(overSlot, overPile, .2, .84), land: () => K.clack('floor', .3, 1.05) })); } else t.put(p, home); }
  // ---- 新しい円盤
  let hitAt = 0; b.cells.forEach((v, i) => {
    if (!v || t.on.has(i)) return; const p = t.topOf(v); if (!p) return; t.on.set(i, p); p.g.visible = true; if (t.hid === p) t.hid = null; const c = i % 7, r = Math.floor(i / 7), to = inAt(i);
    if (!moved || i !== b.last || A.reduce) { t.put(p, to); return; }
    const o = overAt(c), h = o.p.y - to.p.y, mine = t.from === c; if (mine) t.put(p, o); else { end = t.go(p, o, { dur: 520 * sp, hop: 0, ease: carry(overPile, overSlot) }); }
    const a0 = .4, d0 = mine ? 0 : 520 + 60, dur = fallMs(h), a = tFall(h); t.go(p, to, { delay: mine ? 0 : 60 * sp, dur: dur * sp, hop: 0, ease: (k, x, f, q) => { x.g.position.set(q.p.x, q.p.y + (k >= 1 ? 0 : fallY(h, k * dur / 1000)), 0); const w = Math.min(1, k * dur / a); x.g.quaternion.copy(stand(a0 + (spin(i) - a0) * w * w)); } });
    A.sfx('MANCALA_DROP', d0 + a, { volume: .75 }); clack(d0 + a, .5, .82); clack(d0 + a + 2 * a * E1, .26, .95); clack(d0 + a + 2 * a * (E1 + E1 * E1), .12, 1.05); hitAt = now + (d0 + a) * sp; end = Math.max(end, now + (d0 + dur) * sp);
  }); t.from = null;
  // ---- 山(残りの円盤)をそろえる
  for (const c of [1, 2]) { const on = new Set(t.on.values()); t.discs[c].filter((p) => !on.has(p)).forEach((p, k) => { if (!p.segs.length) t.put(p, pileAt(c, k, port)); }); }
  // ---- 仮置き: 列の上に浮かせておく
  t.next = human ? b.turn + 1 : 0; if (pre != null && t.next) { const p = t.topOf(t.next); if (p) t.put(p, overAt(pre)); }
  // ---- そろった 4 つ
  const wk = (b.win || []).length ? A.handle + ':' + b.win.join() : ''; if (wk !== t.wk || !same) { t.wk = wk; t.win.clear(); if (wk) { const ord = b.win.slice().sort((x, y) => x % 7 - y % 7 || x - y), ani = moved && !A.reduce, a0 = Math.max(end, now) + 140 * sp, zf = FZ + .015, gold = t.gold || (t.gold = P.brass({ color: '#e8b85a', roughness: .24, envMapIntensity: 1.5 }));
    ord.forEach((i, n) => { const p = inAt(i).p, m = new THREE.Mesh(new THREE.TorusGeometry(HR + .055, .05, 10, 56), gold); m.position.set(p.x, p.y, zf); m.castShadow = true; m.scale.z = .7; t.win.add(m); if (ani) { m.visible = false; m.userData = { a: a0 + n * 160 * sp, d: 380 * sp, f: (u, q) => { q.visible = u > 0; const s = u < .5 ? .5 + .72 * ss(0, .5, u) : 1.22 - .22 * ss(.5, 1, u); q.scale.set(s, s, .7); } }; A.sfx('PEG', (a0 - now) / sp + n * 160, { volume: .7, rate: .95 + n * .12 }); } });
    const A0 = inAt(ord[0]).p, B0 = inAt(ord[ord.length - 1]).p, len = A0.distanceTo(B0), g = T.lathe(T.curve([[0, -.12], [.07, -.09], [.098, -.02], [.075, .05], [.045, .1, 1], [.05, len - .1, 1], [.075, len - .05], [.098, len + .02], [.07, len + .09], [0, len + .12]], 5), 24); const l = new THREE.Mesh(g, gold); l.castShadow = true; l.position.set(A0.x, A0.y, zf + .05); l.quaternion.setFromUnitVectors(V(0, 1, 0), B0.clone().sub(A0).normalize()); t.win.add(l); if (ani) { l.visible = false; l.userData = { a: a0 + (ord.length * 160 + 60) * sp, d: 320 * sp, f: (u, q) => { q.visible = u > 0; q.scale.y = Math.max(.02, ss(0, 1, u)); } }; end = a0 + (ord.length * 160 + 60 + 320 + 200) * sp; } } }
  if (moved && !A.reduce) A.land(-1); if (end > now && !A.reduce) A.anim((end - now) / 1 + 30);
  t.st = { h: A.handle, port, cells: b.cells.slice() };
  // ---- 最後に落とした円盤の印
  t.setMarks([], 0);
  let html = ''; for (let c = 0; c < 7; c++) html += T.hit(`data-col="${c}"`, [cx(c), .5, 0, 1, .5, TOP + .4], legal.has(c), `${c + 1}列`);
  T.board(t, A, html, (d) => { if (d.col == null || !human) return; const c = +d.col; if (!legal.has(c)) return; if (A.pre && pre !== c) { pre = c; A.redraw(); return; } t.from = pre === c || t.hk === 'col' + c ? c : null; pre = null; A.play(c); });
  return true;
}
export const defs = () => [def];
