/* 人生すごろくの盤に載せる物(2026-12-28)。木のおもちゃのように、角を丸めて色を塗った形で作る。
 * Bag = 形を集めて 1 つのメッシュにまとめる入れ物(頂点の色で塗り分け。描く回数を減らす)。 */
import * as T from './table3d.mjs';
const { THREE, V } = T;
const col = new Map(), lin = (c) => { if (!col.has(c)) { const q = new THREE.Color(c); col.set(c, [q.r, q.g, q.b]); } return col.get(c); };
const shapes = new Map(), keep = (k, f) => { if (!shapes.has(k)) shapes.set(k, f()); return shapes.get(k); };
const tint = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
export class Bag {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.m = new THREE.Matrix4(); this.st = []; }
  in(x = 0, y = 0, z = 0, ry = 0, s = 1) { this.st.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(V(x, y, z), T.yaw(ry), Array.isArray(s) ? V(...s) : V(s, s, s))); return this; }
  out() { this.m = this.st.pop(); return this; }
  put(g, c, x = 0, y = 0, z = 0, r = null, s = null) {
    const m = this.m.clone().multiply(new THREE.Matrix4().compose(V(x, y, z), r ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)) : T.Q0, s ? V(...s) : V(1, 1, 1))), n = new THREE.Matrix3().getNormalMatrix(m), P = g.attributes.position, N = g.attributes.normal, at = this.pos.length / 3, q = V(0, 0, 0), [cr, cg, cb] = lin(c);
    for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i).applyMatrix4(m); this.pos.push(q.x, q.y, q.z); q.fromBufferAttribute(N, i).applyMatrix3(n).normalize(); this.nor.push(q.x, q.y, q.z); this.col.push(cr, cg, cb); }
    if (g.index) for (const i of g.index.array) this.idx.push(at + i); else for (let i = 0; i < P.count; i++) this.idx.push(at + i); return this;
  }
  /** 角を丸めた箱(下の面が y) */
  box(w, h, d, c, x = 0, y = 0, z = 0, b = .022, r = null) { b = Math.min(b, w * .3, h * .3, d * .3); const g = keep(['b', w, h, d, b].map((v) => (typeof v === 'number' ? v.toFixed(3) : v)).join(), () => T.loft(T.rounded(T.rectPts(w, d), b, T.sm(2, 1)), [{ y: 0, d: 0 }, { y: h - b, d: 0 }, ...T.sm([{ y: h - b * .3, d: b * .3, a: .78 }], []), { y: h, d: b, a: 1.5 }])); return this.put(g, c, x, y, z, r); }
  cyl(r0, r1, h, c, x = 0, y = 0, z = 0, seg = 18, r = null) { seg = T.sm(seg, Math.max(6, Math.round(seg * .7))); const g = keep(['c', r0, r1, h, seg].join(), () => { const b = Math.min(.014, h * .2, Math.max(r0, r1) * .2); return T.lathe([[0, 0], [r0, 0], [r0, 0], [r1, h - b], [Math.max(.0002, r1 - b), h], [Math.max(.0001, r1 - b), h], [0, h]], seg); }); return this.put(g, c, x, y, z, r); }
  ball(r, c, x = 0, y = 0, z = 0, s = null, seg = 14) { seg = T.sm(seg, Math.max(7, Math.round(seg * .8))); return this.put(keep('s' + seg, () => new THREE.SphereGeometry(1, seg, Math.round(seg * .7))), c, x, y, z, null, s ? s.map((v) => v * r) : [r, r, r]); }
  /** 切妻の屋根: 棟は x の向き。w = 棟の長さ、d = 奥行き、h = 高さ */
  gable(w, h, d, c, x = 0, y = 0, z = 0, ry = 0) { const g = keep(['g', w, h, d].join(), () => prism([[-d / 2, 0], [d / 2, 0], [d / 2, .03], [.012, h], [-.012, h], [-d / 2, .03]], w)); return this.put(g, c, x, y, z, ry ? [0, ry, 0] : null); }
  /** 四角すいの屋根(寄棟)。k = 上の平らな所の割合 */
  hip(w, h, d, c, x = 0, y = 0, z = 0, k = [.3, .02]) { const g = keep(['h', w, h, d, k].join(), () => frustum(w, d, w * k[0], d * k[1], h)); return this.put(g, c, x, y, z); }
  cone(r, h, c, x = 0, y = 0, z = 0, seg = 16) { return this.cyl(r, .006, h, c, x, y, z, seg); }
  mesh(mat, o = {}) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx); return T.mesh(g, mat || paintMat(), o); }
}
export const paintMat = () => T.phy({ vertexColors: true, roughness: .52, clearcoat: .22, clearcoatRoughness: .4, envMapIntensity: .9 });
function flatNormals(g) { const n = g.toNonIndexed(); n.computeVertexNormals(); return n; }
function prism(P, w) { const s = new THREE.Shape(P.map(([z, y]) => new THREE.Vector2(-z, y))), g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); g.deleteAttribute('uv'); return g.index ? flatNormals(g) : g; }
function frustum(w, d, w1, d1, h) { const b = [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]], t = [[-w1 / 2, h, -d1 / 2], [w1 / 2, h, -d1 / 2], [w1 / 2, h, d1 / 2], [-w1 / 2, h, d1 / 2]], p = []; const q = (a, c, e, f) => p.push(...a, ...c, ...e, ...a, ...e, ...f); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q(b[j], b[i], t[i], t[j]); } q(t[3], t[2], t[1], t[0]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; }

// ------------------------------------------------------------ 色
export const CARS = ['#c8402f', '#2f66a8', '#e2ab2b', '#3f8c57', '#7d5296', '#f1ead8']; // 6 人の車(札の丸も同じ色)
const WALL = '#f3e6cb', WIN = '#5b93a8', DOOR = '#7a4e2c', RED = '#b8402e', LEAF = '#5c9150', PINE = '#3f7350', TRUNK = '#8a5a35';
const win = (B, x, y, z, w = .1, h = .12, c = WIN) => B.box(w, h, .02, c, x, y, z, .004);
const door = (B, x, y, z, h = .2, c = DOOR) => B.box(.12, h, .025, c, x, y, z, .006);

// ------------------------------------------------------------ 木
export const pine = (B, x, z, s = 1, c = PINE) => { B.in(x, 0, z, 0, s).cyl(.045, .04, .14, TRUNK).cone(.24, .3, c, 0, .1).cone(.19, .27, c, 0, .28).cone(.13, .25, c, 0, .45).out(); };
export const tree = (B, x, z, s = 1, c = LEAF) => { B.in(x, 0, z, x * 3 + z, s).cyl(.04, .032, .24, TRUNK).ball(.2, c, 0, .38, 0, [1, .92, 1]).ball(.13, c, .12, .3, .06).ball(.12, c, -.11, .32, .05).out(); };
export const palm = (B, x, z, s = 1) => { B.in(x, 0, z, 0, s); for (let i = 0; i < 5; i++) B.cyl(.042 - i * .004, .038 - i * .004, .13, i % 2 ? TRUNK : '#9b6b40', i * i * .008, i * .12, 0, 10); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + .3; B.in(.2, .6, 0, a).ball(.16, k % 2 ? LEAF : '#4e8450', .15, -.015, 0, [1, .16, .36], 10).out(); } B.ball(.035, '#8a5a2c', .23, .56, .04).out(); };

// ------------------------------------------------------------ 建物
export function station(B) { // ふるさとの駅と緑の電車
  B.box(2.0, .05, .34, '#c9bfa8', 0, 0, .12, .015); B.box(1.1, .4, .42, WALL, -.28, .05, -.42); B.gable(1.24, .26, .6, RED, -.28, .45, -.42); B.box(.34, .56, .34, WALL, -.28, .05, -.34); B.gable(.42, .22, .46, RED, -.28, .61, -.34, Math.PI / 2);
  B.cyl(.085, .085, .02, '#fffdf4', -.28, .56, -.155, 18, [Math.PI / 2, 0, 0]); door(B, -.28, .05, -.16, .22); for (const x of [-.7, -.55, 0, .15]) win(B, x, .2, -.2);
  B.box(.62, .03, .2, '#a85a3c', .62, .34, .1); for (const x of [.36, .88]) B.cyl(.018, .018, .3, '#e9ddc4', x, .05, .1, 8);
  for (const z of [.42, .6]) B.box(2.1, .025, .03, '#8d8a84', 0, 0, z, .004); for (let i = 0; i < 12; i++) B.box(.06, .015, .3, '#8a6b48', -.96 + i * .175, 0, .51, .004);
  for (const [x, w] of [[-.3, .86], [.6, .86]]) { B.box(w, .28, .25, '#4f8f5a', x, .06, .51, .05); B.box(w + .004, .055, .254, '#f1e3b8', x, .1, .51, .01); for (let i = 0; i < 4; i++) win(B, x - .29 + i * .195, .2, .637, .13, .085, '#cfe4e6'); B.box(w - .08, .03, .19, '#d8d3c6', x, .335, .51, .01); }
}
export function school(B) { // 大学: 時計の塔のある校舎
  B.box(2.3, .42, .46, '#d9b48c', 0, 0, -.28); B.hip(2.42, .2, .58, '#6d4a38', 0, .42, -.28, [.86, .1]); B.box(.46, .82, .5, '#e6c8a0', 0, 0, -.24); B.hip(.56, .34, .6, '#6d4a38', 0, .82, -.24, [.02, .02]);
  B.cyl(.13, .13, .025, '#fffdf4', 0, .62, .015, 22, [Math.PI / 2, 0, 0]); B.box(.012, .09, .03, '#3a2a22', 0, .62, .03, .002); B.box(.06, .012, .03, '#3a2a22', .025, .615, .03, .002); door(B, 0, 0, .015, .28); B.box(.4, .04, .16, '#c9bfa8', 0, 0, .1, .01);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { win(B, s * (.38 + i * .22), .08, -.045, .1, .11); win(B, s * (.38 + i * .22), .25, -.045, .1, .11); }
  B.cyl(.012, .012, .5, '#d8d3c6', .9, 0, .42, 8); B.box(.2, .12, .012, '#c8452f', 1.0, .37, .42, .003);
}
export function shop(B, w, h, wall, roof, aw, o = {}) { // 商店街の店。aw = 日よけの 2 色
  B.box(w, h, .5, wall, 0, 0, -.12); if (o.flat) { B.box(w + .04, .05, .54, roof, 0, h, -.12); if (o.sign) B.box(w * .7, .16, .04, o.sign, 0, h + .04, .1); } else B.gable(w + .08, .22, .62, roof, 0, h, -.12);
  const n = Math.round(w / .1); if (aw) for (let i = 0; i < n; i++) B.box(w / n, .02, .2, aw[i % 2], -w / 2 + (i + .5) * w / n, .27, .2, .003, [.5, 0, 0]);
  B.box(w * .72, .16, .02, '#cfe4e6', 0, .06, .135, .004); door(B, w * .26, 0, .14, .23, o.door || DOOR); if (h > .55) for (let r = 0; r < Math.floor((h - .34) / .2); r++) for (let i = 0; i < Math.max(2, Math.round(w / .2)); i++) win(B, -w / 2 + (i + .5) * w / Math.max(2, Math.round(w / .2)), .4 + r * .2, .132, .09, .1);
}
export function hall(B) { // 結婚式場: 白いチャペル
  B.box(.78, .5, .82, '#f8f1e2', .35, 0, -.05); B.gable(.92, .34, .94, '#5d7f9e', .35, .5, -.05, Math.PI / 2); B.box(.36, .92, .36, '#f8f1e2', -.22, 0, .12); B.hip(.44, .6, .44, '#5d7f9e', -.22, .92, .12, [.01, .01]); B.ball(.035, '#e2b13c', -.22, 1.54, .12); B.box(.15, .2, .37, '#6b4a34', -.22, .62, .12, .01); B.ball(.055, '#e2b13c', -.22, .66, .12, [1, 1.1, 1]);
  door(B, -.22, 0, .31, .32, '#8a5a35'); B.cyl(.06, .06, .024, '#8a5a35', -.22, .32, .3, 16, [Math.PI / 2, 0, 0]); for (const z of [-.3, -.02, .24]) { B.box(.02, .2, .1, '#e6a64a', .745, .14, z, .004); } B.cyl(.1, .1, .02, '#c8574a', .35, .5, .37, 18, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 9; i++) { const a = Math.PI * i / 8; B.ball(.05, ['#e8a09c', '#fffdf4', '#c8574a'][i % 3], -.22 + Math.cos(a) * .24, Math.sin(a) * .3 + .1, .5); } for (const s of [-1, 1]) B.cyl(.014, .014, .14, '#fffdf4', -.22 + s * .24, 0, .5, 8);
  B.box(.2, .012, .5, '#c8452f', -.22, 0, .62, .002);
}
export function lighthouse(B) {
  B.cyl(.4, .34, .12, '#a9a595', 0, 0, 0, 20); B.cyl(.27, .24, .42, '#fbf5e6', 0, .1, 0, 24); B.cyl(.241, .21, .36, '#c8452f', 0, .51, 0, 24); B.cyl(.21, .18, .36, '#fbf5e6', 0, .86, 0, 24); B.cyl(.27, .27, .045, '#2f4a6b', 0, 1.21, 0, 24);
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; B.cyl(.009, .009, .11, '#2f4a6b', Math.cos(a) * .25, 1.25, Math.sin(a) * .25, 6); } B.put(keep('ring25', () => { const g = new THREE.TorusGeometry(.25, .01, 6, 30); g.rotateX(Math.PI / 2); return g; }), '#2f4a6b', 0, 1.36, 0);
  B.cyl(.13, .13, .22, '#ffe39a', 0, 1.25, 0, 18); B.cone(.19, .2, '#c8452f', 0, 1.47, 0, 20); B.ball(.03, '#e2b13c', 0, 1.69, 0); door(B, 0, .1, .27, .22, '#7a4e2c'); for (const y of [.62, .95]) win(B, 0, y, .222 - y * .02, .07, .1);
}
export function ferry(B) { // 沖の船
  B.put(keep('hull', () => { const o = T.rounded([[-.75, -.2], [.45, -.2], [.86, 0], [.45, .2], [-.75, .2]], [.12, .2, .06, .2, .12], 5); return T.loft(o, [{ y: 0, d: .07 }, { y: .16, d: 0, a: .2 }, { y: .2, d: 0 }, { y: .2, d: .03, a: 1.57 }]); }), '#2f4a6b'); B.put(keep('hull2', () => { const o = T.rounded([[-.75, -.2], [.45, -.2], [.86, 0], [.45, .2], [-.75, .2]], [.12, .2, .06, .2, .12], 5); return T.loft(o, [{ y: 0, d: .085 }, { y: .07, d: .03, a: .2 }, { y: .07, d: .1 }]); }), '#c8452f');
  B.box(.98, .14, .28, '#fbf5e6', -.12, .2, 0); B.box(.72, .12, .22, '#fbf5e6', -.14, .34, 0); B.box(.2, .1, .2, '#fbf5e6', .14, .46, 0); for (let i = 0; i < 6; i++) { win(B, -.5 + i * .15, .245, .142, .07, .06, '#2f4a6b'); if (i < 4) win(B, -.4 + i * .15, .37, .112, .06, .05, '#2f4a6b'); } win(B, .14, .49, .102, .14, .045, '#2f4a6b');
  B.cyl(.06, .055, .22, '#e2ab2b', -.24, .46, 0, 14, [0, 0, .12]); B.cyl(.0555, .0545, .05, '#3a2a22', -.262, .66, 0, 14, [0, 0, .12]);
}
export const sail = (B, c = '#c8452f') => { B.put(keep('sboat', () => T.loft(T.rounded([[-.2, -.08], [.12, -.08], [.26, 0], [.12, .08], [-.2, .08]], .05, 4), [{ y: 0, d: .03 }, { y: .08, d: 0 }, { y: .08, d: .02, a: 1.57 }])), '#a8703f'); B.cyl(.01, .008, .52, '#7a4e2c', .02, .06, 0, 8); B.put(keep('sail', () => prismZ([[0, 0], [.24, .02], [0, .4]], .012)), '#fbf5e6', .03, .12, 0); B.put(keep('sail', () => null), c, .01, .12, 0, null, [-.72, .8, 1]); };
function prismZ(P, w) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y))), { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.deleteAttribute('uv'); return g; }
export const dolphin = (B, x, z, ry, s = 1) => { B.in(x, -.06, z, ry, s); for (let i = 0; i <= 8; i++) { const a = Math.PI * (.12 + .76 * i / 8), r = [.045, .075, .095, .1, .095, .08, .06, .04, .025][i]; B.ball(r, '#4a7f9c', -Math.cos(a) * .3, Math.sin(a) * .28, 0, [1.25, 1, .85], 10); } B.ball(.035, '#4a7f9c', -.32, .06, 0, [1.8, .7, .7], 8); B.put(keep('fin', () => prismZ([[-.03, 0], [.09, 0], [.1, .11]], .02)), '#3f7390', -.02, .35, 0); B.ball(.09, '#4a7f9c', .33, .04, 0, [.6, .16, 1.2], 10); B.out(); };
export function torii(B, s = 1) { B.in(0, 0, 0, 0, s); for (const x of [-.2, .2]) B.cyl(.028, .024, .46, '#c8452f', x, 0, 0, 12); B.box(.62, .045, .06, '#3a2a22', 0, .47, 0, .01); B.box(.58, .04, .05, '#c8452f', 0, .435, 0, .01); B.box(.44, .035, .035, '#c8452f', 0, .33, 0, .006); B.out(); }
export function shrine(B) { B.box(.5, .06, .4, '#a9a595', 0, 0, 0); B.box(.38, .22, .28, '#c98d5a', 0, .06, 0); B.gable(.6, .24, .5, '#4d6a5b', 0, .27, 0); B.box(.2, .15, .02, '#fbf5e6', 0, .08, .14, .003); B.box(.3, .04, .02, '#c8452f', 0, .24, .15, .003); }
export function barn(B) { B.box(.62, .34, .44, '#b8402e', 0, 0, 0); B.gable(.72, .28, .56, '#e9ddc4', 0, .34, 0); B.box(.22, .24, .02, '#fbf5e6', 0, 0, .222, .004); B.box(.18, .2, .03, '#96301f', 0, 0, .222, .004); B.cyl(.13, .13, .52, '#d8d3c6', .5, 0, -.04, 18); B.ball(.13, '#8b9aa0', .5, .52, -.04, [1, .7, 1]); }
export function scarecrow(B) { B.cyl(.012, .012, .3, TRUNK, 0, 0, 0, 6); B.cyl(.012, .012, .3, TRUNK, -.15, .2, 0, 6, [0, 0, -Math.PI / 2]); B.box(.13, .14, .05, '#4b86b4', 0, .12, 0, .015); B.ball(.05, '#f3e3be', 0, .32, 0); B.cone(.09, .07, '#d9b04c', 0, .35, 0, 12); }
/** 半分の玉(島・岩) */
export const blob = (k) => keep('blob' + k, () => { const g = new THREE.SphereGeometry(1, T.sm(20, 16), T.sm(10, 7), 0, Math.PI * 2, 0, Math.PI / 2); g.deleteAttribute('uv'); return g; });
/** 等高線の板を重ねた山 */
export function hills(B, P, hs, cs, step = .055) { hs.forEach((y, k) => { const o = T.rounded(P.map(([x, z]) => [x, z]), .14, 3); B.put(T.loft(o, [{ y: k ? hs[k - 1] - .02 : -.02, d: k * step }, { y: y - .012, d: k * step }, { y, d: k * step + .012, a: 1.5 }]), cs[k % cs.length]); }); }

// ------------------------------------------------------------ 売っている家(7 軒)。まわりの土地は 1.12 × 1.0
export const HOUSE = [
  (B) => { for (let i = 0; i < 5; i++) for (const z of [-.23, .2]) B.cyl(.034, .034, .62, '#a8703f', -.31, .035 + i * .066, z, 10, [0, 0, -Math.PI / 2]); B.box(.54, .33, .38, '#b98a5a', 0, 0, -.015); B.gable(.74, .34, .66, '#3f7048', 0, .34, -.015); door(B, .1, 0, .225, .2, '#6b4326'); win(B, -.12, .1, .225, .12, .11, '#f0c24b'); B.box(.09, .3, .09, '#a9a595', -.2, .42, -.14); pine(B, .44, -.2, .75); pine(B, -.46, -.1, .6); B.cyl(.03, .03, .16, TRUNK, .4, .03, .26, 8, [0, 0, 1.57]); },
  (B) => { B.box(1.02, .4, .42, '#d8b98a', 0, 0, -.05); B.gable(1.1, .2, .56, '#6d7d86', 0, .4, -.05); for (let i = 0; i < 4; i++) { const x = -.38 + i * .254; door(B, x - .04, 0, .165, .2, ['#4b86b4', '#c8452f', '#3f7048', '#8c6ba6'][i]); win(B, x + .07, .07, .165, .07, .1); win(B, x, .27, .165, .13, .08); } B.box(1.04, .025, .12, '#8a5a35', 0, .235, .2, .004); B.box(.9, .02, .02, '#d8d3c6', 0, .3, .36, .003); for (const x of [-.44, .44]) B.cyl(.012, .012, .32, '#8a5a35', x, 0, .36, 8); for (const [x, c] of [[-.25, '#fffdf4'], [-.08, '#e8a09c'], [.12, '#4b86b4'], [.28, '#f0c24b']]) B.box(.09, .1, .01, c, x, .2, .36, .002); },
  (B) => { B.box(.78, .27, .44, WALL, -.08, 0, -.12); B.hip(.94, .24, .62, '#3f5f78', -.08, .27, -.12, [.55, .04]); B.box(.3, .24, .3, WALL, .24, 0, .08); B.hip(.42, .18, .42, '#3f5f78', .24, .24, .08, [.1, .1]); door(B, .24, 0, .235, .19); for (const x of [-.36, -.19, -.02]) win(B, x, .05, .105, .12, .15, '#cfe4e6'); B.box(.5, .02, .14, '#b98a5a', -.18, .02, .18, .003); tree(B, -.44, .3, .6, '#6aa35b'); B.ball(.07, '#4e8450', .02, .05, .38, [1.2, .8, 1]); B.ball(.045, '#a9a595', -.14, .02, .4, [1.3, .7, 1]); },
  (B) => { B.box(.7, .24, .5, '#c49a68', 0, 0, -.04); B.gable(.96, .6, .84, '#a88a54', 0, .2, -.04); B.box(.98, .06, .09, '#6d5230', 0, .77, -.04); for (let i = 0; i < 5; i++) B.box(.035, .035, .2, '#6d5230', -.38 + i * .19, .8, -.04, .006); for (const x of [-.2, .02]) B.box(.17, .18, .02, '#fbf5e6', x, .02, .215, .003); door(B, .24, 0, .215, .2, '#6b4326'); B.box(.2, .02, .1, '#a9a595', .24, 0, .32, .004); B.cyl(.08, .08, .12, '#a9a595', -.45, 0, .32, 14); },
  (B) => { B.box(.72, .6, .46, '#b5573f', 0, 0, -.08); B.gable(.82, .3, .58, '#70747c', 0, .6, -.08); for (const x of [-.24, 0, .24]) { win(B, x, .37, .155, .12, .15, '#cfe4e6'); if (x) win(B, x, .09, .155, .12, .15, '#cfe4e6'); } B.box(.18, .28, .06, '#fbf5e6', 0, 0, .17); door(B, 0, 0, .205, .23, '#2f4a6b'); B.box(.11, .3, .11, '#96301f', .26, .72, -.16); B.box(.76, .03, .48, '#fbf5e6', 0, .31, -.08, .004); B.ball(.08, '#4e8450', -.27, .05, .26, [1.2, .9, .8]); B.ball(.08, '#4e8450', .27, .05, .26, [1.2, .9, .8]); tree(B, -.46, -.2, .8); },
  (B) => { B.box(.94, .3, .5, '#fbf7ec', 0, 0, -.1); B.box(.52, .28, .44, '#fbf7ec', -.18, .32, -.13); B.box(1.0, .04, .56, '#e9ddc4', 0, .29, -.1, .01); B.box(.6, .04, .52, '#e9ddc4', -.18, .6, -.13, .01); for (const x of [-.32, -.05]) B.box(.21, .19, .02, '#7fb7c4', x, .06, .155, .004); B.box(.2, .19, .02, '#7fb7c4', .3, .06, .155, .004); B.box(.36, .17, .02, '#7fb7c4', -.18, .38, .095, .004); B.box(.36, .1, .02, '#cfe4e6', .27, .33, .13, .003); B.box(.62, .035, .24, '#4ba0b4', .12, 0, .34, .02); B.box(.68, .025, .3, '#e9ddc4', .12, 0, .34, .01); palm(B, -.42, .32, .75); },
  (B) => { B.box(.9, .5, .46, '#ecd9b2', 0, 0, -.1); B.hip(1.0, .22, .56, '#3f5f58', 0, .5, -.1, [.62, .2]); for (const s of [-1, 1]) { B.cyl(.15, .15, .7, '#ecd9b2', s * .42, 0, .06, 18); B.cone(.2, .34, '#3f5f58', s * .42, .7, .06, 18); B.ball(.022, '#e2b13c', s * .42, 1.05, .06); for (const y of [.14, .42]) win(B, s * .42, y, .205, .07, .14); } for (const x of [-.2, 0, .2]) win(B, x, .31, .135, .09, .13); for (const x of [-.2, .2]) win(B, x, .08, .135, .09, .13); B.box(.24, .03, .16, '#fbf5e6', 0, .27, .2, .005); for (const x of [-.09, .09]) B.cyl(.018, .018, .27, '#fbf5e6', x, 0, .25, 10); door(B, 0, 0, .14, .22, '#7a4e2c'); B.box(.16, .16, .08, '#ecd9b2', 0, .5, .14); B.gable(.2, .1, .2, '#3f5f58', 0, .66, .14, Math.PI / 2); },
];

// ------------------------------------------------------------ 車
/** 前は +x。c = 車の色 */
export function carBody(B, c) {
  const d = tint(c, .72);
  B.put(keep('chassis', () => T.loft(T.rounded([[-.44, -.22], [.36, -.22], [.46, -.12], [.46, .12], [.36, .22], [-.44, .22]], [.09, .1, .09, .09, .1, .09], 4), [{ y: 0, d: .03 }, { y: .03, d: 0 }, { y: .12, d: 0 }, { y: .15, d: .012, a: .8 }, { y: .16, d: .035, a: 1.5 }])), c, 0, .06, 0);
  B.put(keep('bonnet', () => T.loft(T.rounded(T.rectPts(.27, .36), .07, 4), [{ y: 0, d: 0 }, { y: .045, d: .006 }, { y: .068, d: .03, a: .9 }, { y: .074, d: .06, a: 1.5 }])), c, .29, .215, 0); B.put(keep('trunk', () => T.loft(T.rounded(T.rectPts(.13, .38), .05, 4), [{ y: 0, d: 0 }, { y: .05, d: .006 }, { y: .068, d: .03, a: 1 }, { y: .07, d: .05, a: 1.5 }])), c, -.375, .215, 0);
  for (const s of [-1, 1]) B.box(.5, .07, .05, c, -.065, .21, s * .185, .02); B.box(.46, .02, .33, '#4a352a', -.07, .216, 0, .004); B.box(.05, .1, .3, '#8a5a35', -.04, .22, 0, .015);
  B.box(.022, .13, .33, '#fbf5e6', .165, .25, 0, .006, [0, 0, .28]); B.box(.024, .1, .29, '#a9ced6', .163, .265, 0, .004, [0, 0, .28]);
  for (const s of [-1, 1]) { B.ball(.035, '#fff3c4', .455, .15, s * .13, [.6, 1, 1], 10); B.ball(.026, '#96301f', -.44, .16, s * .15, [.6, 1, 1], 8); } B.box(.03, .035, .3, '#e4ddcd', .465, .075, 0, .01); B.box(.03, .035, .32, '#e4ddcd', -.445, .075, 0, .01); B.box(.02, .05, .13, d, .465, .125, 0, .004);
}
export function carWheel(B) { B.cyl(.095, .095, .07, '#2e2825', 0, -.035, 0, 20, [Math.PI / 2, 0, 0].map((v, i) => (i ? v : 0))); B.cyl(.052, .052, .078, '#e9ddc4', 0, -.039, 0, 14); for (let k = 0; k < 5; k++) { const a = k * Math.PI * .4; B.cyl(.009, .009, .082, '#8a7a66', Math.cos(a) * .03, -.041, Math.sin(a) * .03, 6); } }
export const PEG = { me: 1, spouse: 1, kid: .72 };
export function peg(B, c, hair = '#4a332a') { B.cyl(.058, .04, .15, c, 0, 0, 0, 14); B.ball(.056, '#f0c79c', 0, .19, 0, null, 14); B.ball(.0585, hair, -.008, .204, 0, [1, .86, 1.02], 14); }
export function catPeg(B) { B.ball(.055, '#e08a3c', 0, .05, 0, [.95, 1.1, .9], 12); B.ball(.05, '#e08a3c', .01, .14, 0, null, 12); for (const s of [-1, 1]) B.cone(.02, .035, '#e08a3c', .005, .172, s * .03, 6); B.ball(.02, '#fff7e6', .05, .13, 0, null, 8); }
