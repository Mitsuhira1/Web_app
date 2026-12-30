/* 立体の盤で使い回す部品: 額ぶち・市松の板・卓・敷き布・畳・丸い石・碁笥・大理石の材質など。 */
import * as T from './table3d.mjs';
const { THREE, V } = T;
/** 額ぶち。w・d = 内のり、prof = 内側の下から外側の下まで [外への距離, 高さ, 1(角)]。4 辺を角の真ん中で分けて、木目を辺にそわせる */
export function moulding(w, d, prof, { r0 = .02, r1 = .2, seg = 8, uvs = .22 } = {}) {
  const pos = [], nor = [], uv = [], idx = [], o0 = Math.min(...prof.map((p) => p[0])), o1 = Math.max(...prof.map((p) => p[0]));
  // 角で折る所は点を 2 つに
  const P = []; prof.forEach((p, i) => { const a = prof[i - 1], b = prof[i + 1], n = (u, v) => { const x = v[0] - u[0], y = v[1] - u[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; }; const na = a && n(a, p), nb = b && n(p, b); if (p[2] || !a || !b) { if (na) P.push([p[0], p[1], ...na]); if (nb) P.push([p[0], p[1], ...nb]); } else { const m = [na[0] + nb[0], na[1] + nb[1]], l = Math.hypot(...m) || 1; P.push([p[0], p[1], m[0] / l, m[1] / l]); } });
  let len = 0; const across = P.map((p, i) => (i ? (len += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1])) : 0)), S = seg, lines = P.map((p) => T.rounded(T.rectPts(w + 2 * p[0], d + 2 * p[0]), Math.max(.004, r0 + (r1 - r0) * (p[0] - o0) / (o1 - o0 || 1)), S)), n = lines[0].length;
  for (let side = 0; side < 4; side++) {
    const from = side * (S + 1) + S / 2, cnt = S + 2, mid = lines[0][(side * (S + 1) + S) % n], vert = Math.abs(mid[2]) > Math.abs(mid[3]), at = pos.length / 3;
    P.forEach((p, k) => { for (let j = 0; j < cnt; j++) { const [x, z, nx, nz] = lines[k][(from + j) % n]; pos.push(x, p[1], z); nor.push(nx * p[2], p[3], nz * p[2]); uv.push(across[k] * uvs + side * .37, (vert ? z : x) * uvs + side * .21); } });
    for (let k = 0; k < P.length - 1; k++) for (let j = 0; j < cnt - 1; j++) { const a = at + k * cnt + j, b = a + 1, c = a + cnt, e = c + 1; idx.push(a, b, c, b, e, c); }
  }
  // 面の向きを法線にそろえる
  const A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0); for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); C.fromArray(pos, idx[i + 2] * 3); B.sub(A); C.sub(A); B.cross(C); if (B.x * nor[idx[i] * 3] + B.y * nor[idx[i] * 3 + 1] + B.z * nor[idx[i] * 3 + 2] < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** 板の寄せ木(市松)。list = [x, z] */
export function tiles(list, { s = 1, y = 0, uvs = .3 } = {}) {
  const pos = [], nor = [], uv = [], idx = []; list.forEach(([x, z], k) => { const a = k * 4, u0 = T.rnd(k + 1), v0 = T.rnd(k + 50), h = s / 2; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + i * h, y, z + j * h); nor.push(0, 1, 0); uv.push(u0 + i * h * uvs, v0 + j * h * uvs); } idx.push(a, a + 2, a + 1, a, a + 3, a + 2); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** 一枚板の卓(蜜色)。木目の大きさは、どの盤でも画面で同じになるように table3d の layout が決める(`desk`)。s = その倍率、off = 画面の真ん中に来る板の場所 */
export function oakTable(sc, y, { s = 1, color = '#ffffff', off = [.13, .31], coat = .28, bump = .75 } = {}) {
  const o = { rep: [5, 5], off, mid: true }, map = T.tex('oak', o), nm = T.tex('oak-n', { color: false, ...o }), m = T.mesh(T.flat(90, 90), T.phy({ map, normalMap: nm, normalScale: new THREE.Vector2(bump, bump), color, roughness: .5, clearcoat: coat, clearcoatRoughness: .34 }), { cast: false }); m.position.y = y; sc.add(m); sc.desk = { maps: [map, nm], s, w: 90 }; return m;
}
/** 濃い無垢板の卓(くるみ色)。板の作りは明るい卓と同じ */
export const darkTable = (sc, y, { s = 1, color = '#9a7360', off = [-.14, .40] } = {}) => { const q = new THREE.Color(color), k = new THREE.Color('#bd9360'); return oakTable(sc, y, { s, color: q.multiply(k), off, coat: .16, bump: 1.1 }); };
/** 敷き布(縁に金の織り模様)。w = 幅、縦に長い */
export function runner(sc, y, w, { color = '#8e1523', gold = '#d9a93c', band = .95, len = 70, s = 1 } = {}) {
  const cl = T.std({ map: T.tex('cloth', { rep: [w / (2.2 * s), len / (2.2 * s)] }), normalMap: T.tex('cloth-n', { color: false, rep: [w / (2.2 * s), len / (2.2 * s)] }), color, roughness: .92, envMapIntensity: .35 });
  sc.add(T.mesh(T.loft(T.rounded(T.rectPts(w, len), .05), [{ y: y - .001, d: 0 }, { y: y + .03, d: 0 }, { y: y + .05, d: .03, a: 1.57 }], { uvs: 1 / w }), cl));
  for (const q of [-1, 1]) { const r = band / 1, m = T.mesh(T.flat(len, band), new THREE.MeshStandardMaterial({ alphaMap: T.tex('ornament', { color: false, rep: [len / (r * 2), 1] }), transparent: true, color: gold, metalness: .35, roughness: .46, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), { cast: false }); m.rotation.y = Math.PI / 2; m.position.set(q * (w / 2 - band * .5 - .16), y + .054, 0); m.renderOrder = 1; sc.add(m); }
}
/** 畳。y の高さに。hx = 縁の場所(無ければ出さない) */
export function tatami(sc, y, { s = 1, hx = null } = {}) {
  const k = 60 / (5.4 * s), mat = (ox) => T.std({ map: T.tex('tatami', { rep: [k, k], off: [ox, 0] }), normalMap: T.tex('tatami-n', { color: false, rep: [k, k], off: [ox, 0] }), roughness: .86, envMapIntensity: .6, normalScale: new THREE.Vector2(.5, .5) }), h = .9 * s;
  const a = T.mesh(T.flat(60, 60), mat(0), { cast: false }); a.position.set(hx == null ? 0 : hx - 30 - h, y, 0); sc.add(a); if (hx == null) return;
  const b = T.mesh(T.flat(60, 60), mat(.37), { cast: false }); b.position.set(hx + 30 + h, y, 0); sc.add(b);
  const he = T.std({ map: T.tex('cloth', { rep: [.4, 26] }), color: '#3f5140', roughness: .8, envMapIntensity: .5 }); for (const q of [-1, 1]) sc.add(T.mesh(T.loft(T.rounded(T.rectPts(.86 * s, 60), .02), [{ y, d: 0 }, { y: y + .035 * s, d: 0 }, { y: y + .05 * s, d: .03, a: 1.57 }], { uvs: 1 }), he, { at: [hx + q * .445 * s, 0, 0] }));
}
// ---- 大理石: 立体の中に筋が通っている材質
export function marble(base, vein, { rough = .26, k = 1, s = 3.2, thin = .9, coat = .5 } = {}) {
  const m = T.phy({ fin: false, color: '#ffffff', roughness: rough, clearcoat: coat, clearcoatRoughness: .12 }), u = { mA: { value: new THREE.Color(base) }, mB: { value: new THREE.Color(vein) }, mK: { value: new THREE.Vector3(s, thin, k) } };
  m.onBeforeCompile = (h) => {
    Object.assign(h.uniforms, u); h.vertexShader = 'varying vec3 mP;\n' + h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmP = position + vec3(modelMatrix[3].x > 0. ? 1.7 : 0., 0., 3.1);').replace('mP = position + vec3(modelMatrix[3].x > 0. ? 1.7 : 0., 0., 3.1)', 'mP = position');
    h.fragmentShader = `uniform vec3 mA, mB, mK; varying vec3 mP;
      float mh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float mn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(mh(i),mh(i+vec3(1,0,0)),f.x),mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),f.x),f.y),mix(mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),f.x),mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float mf(vec3 p){ return mn(p)*.54 + mn(p*2.03+1.7)*.30 + mn(p*4.1+5.2)*.16; }
      float mc(vec3 p){ return mn(p)*.65 + mn(p*2.1+3.4)*.35; }\n` + h.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 q = mP * mK.x; float w = mf(q), v = 1. - abs(mf(q * .7 + w * 2.4 + 3.) * 2. - 1.); v = pow(clamp(v, 0., 1.), 9.) * mK.y; float cl = smoothstep(.35, .75, mc(q * .45 + 9.)) * .28; diffuseColor.rgb = mix(mA, mB, clamp((v * .75 + cl) * mK.z, 0., 1.)); }`);
  }; m.customProgramCacheKey = () => 'marble'; return m;
}
export const gold = () => T.std({ color: '#d8a53a', metalness: .92, roughness: .26, envMapIntensity: 2.2 });
export const brass = (o) => T.std(Object.assign({ color: '#c99a48', metalness: 1, roughness: .27, envMapIntensity: 2.4 }, o));
/** 染め木: 木目が透ける色の塗り。grain = 木目の濃さ */
const stain = (c) => { const q = new THREE.Color(c); q.r /= .83; q.g /= .60; q.b /= .32; return q; }; // 素材(楓)の黄みを打ち消して、言われた色に見せる
export const dyed = (color, o) => T.phy(Object.assign({ map: T.tex('maple', { rep: [1.4, 1.4] }), color: stain(color), grain: 3.2, roughness: .5, clearcoat: .35, clearcoatRoughness: .4 }, o));
/** 上を向いた平らな多角形をまとめた形(象嵌)。list = [[x, z], …] の並び。uvs = 木目の細かさ、turn = 木目を横に */
export function inlay(list, { y = 0, uvs = .5, turn = false } = {}) {
  const pos = [], nor = [], uv = [], idx = []; list.forEach((P, n) => { const a = pos.length / 3, u = T.rnd(n * 3 + 1), v = T.rnd(n * 7 + 2); let A = 0; P.forEach(([x, z], i) => { const [q, w] = P[(i + 1) % P.length]; A += x * w - q * z; pos.push(x, y, z); nor.push(0, 1, 0); const s = x * uvs + u, t = z * uvs + v; uv.push(...(turn ? [t, s] : [s, t])); }); for (let i = 1; i < P.length - 1; i++) idx.push(...(A > 0 ? [a, a + i + 1, a + i] : [a, a + i, a + i + 1])); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** 平らな板 1 枚(へこんだ形も穴もよい)。poly = [[x, z], …]、rot = 木目の向き(ラジアン) */
export function plate(poly, { y = 0, uvs = .2, rot = 0, off = [0, 0], holes = [] } = {}) {
  const v2 = (l) => l.map((p) => new THREE.Vector2(p[0], p[1])), tri = THREE.ShapeUtils.triangulateShape(v2(poly), holes.map(v2)), all = poly.concat(...holes), pos = [], nor = [], uv = [], idx = [], c = Math.cos(rot), s = Math.sin(rot);
  for (const [x, z] of all) { pos.push(x, y, z); nor.push(0, 1, 0); uv.push((x * c + z * s) * uvs + off[0], (z * c - x * s) * uvs + off[1]); } for (const [a, b, d] of tri) { const A = all[a], B = all[b], D = all[d]; idx.push(...((B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]) > 0 ? [a, d, b] : [a, b, d])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** 多角形にそった細い帯(線の象嵌)。r0・r1 = 同じ数の点の 2 つの輪 */
export const strip = (r0, r1, o) => inlay(r0.map((p, i) => [p, r0[(i + 1) % r0.length], r1[(i + 1) % r1.length], r1[i]]), o);
/** 八つの角の星(象嵌)。[明るい側, 暗い側] の形 */
export function star(r, { y = 0, n = 8, at = [0, 0] } = {}) {
  const A = [[], []]; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, L = i % 2 ? r * .7 : r, W = i % 2 ? r * .27 : r * .32, f = (u, v) => [at[0] + Math.sin(a) * u + Math.cos(a) * v, at[1] - Math.cos(a) * u + Math.sin(a) * v]; for (const s of [1, -1]) A[s > 0 ? 0 : 1].push([[i % 2, f(0, 0), f(W * .92, s * W * .383), f(L, 0)]]); }
  return A.map((l) => inlay(l.sort((p, q) => q[0][0] - p[0][0]).map((p) => p[0].slice(1)), { y, uvs: .9 }));
}
/** 重ねて貼る薄い物が、下の面とちらつかないように */
export const lay = (m, k = 1) => { m.polygonOffset = true; m.polygonOffsetFactor = -k; m.polygonOffsetUnits = -k * 2; return m; };
// ---- 平たい円い駒・石
/** 碁石: 両面がふくらんだ形 */
export function stoneGeo(r, h, seg = 28, steps = 10) { const p = []; for (let i = 0; i <= steps; i++) { const t = i / steps * Math.PI / 2; p.push([Math.pow(Math.sin(t), .82) * r, -Math.pow(Math.cos(t), 1.15) * (h / 2)]); } const q = p.slice(0, -1).reverse().map(([x, y]) => [x, -y]); return T.lathe([...p, ...q], seg); }
export const stoneMats = () => [T.phy({ fin: 'stone', color: '#1d1e21', roughness: .42, clearcoat: .15, clearcoatRoughness: .5 }), T.phy({ fin: 'stone', color: '#f1ede2', roughness: .24, clearcoat: .5, clearcoatRoughness: .15 })];
/** 段のある円い駒(チェッカー・バックギャモン)。top に輪の溝 */
export function discGeo(r, h, { groove = [.80, .62, .30], b = .035, dish = .0, seg = 36 } = {}) {
  const half = (sg) => { const o = [[r - .0, 0]]; o.push([r, h / 2 - b]); for (let i = 1; i <= 3; i++) { const t = i / 3 * Math.PI / 2; o.push([r - b + Math.cos(t) * b, h / 2 - b + Math.sin(t) * b]); } for (const g of groove) { const c = r * g, w = .022, dd = .018; o.push([c + w, h / 2], [c + w * .4, h / 2 - dd], [c - w * .4, h / 2 - dd], [c - w, h / 2]); } o.push([0, h / 2 - dish]); return o.map(([x, y]) => [x, y * sg]); };
  const up = half(1), dn = half(-1).slice(1).reverse(); return T.lathe([...dn, ...up], seg);
}
/** 碁笥とふた */
export function bowl(R) {
  const w = T.phy({ map: T.tex('rosewood', { rep: [1.6, .6] }), color: '#c98f63', roughness: .3, clearcoat: .4, clearcoatRoughness: .2 }), inn = T.std({ color: '#3a2014', roughness: .6 }), g = new THREE.Group();
  T.mesh(T.lathe(T.curve([[0, 0, 1], [R * .55, 0, 1], [R * .80, R * .10], [R * .985, R * .42], [R * .97, R * .78], [R * .82, R * 1.02], [R * .76, R * 1.045, 1], [R * .70, R * 1.02]], 4), 40), w, { parent: g }); T.mesh(T.lathe(T.curve([[R * .70, R * 1.02], [R * .72, R * .9], [R * .82, R * .6], [R * .6, R * .2], [0, R * .14]], 4), 32), inn, { parent: g, cast: false }); inn.side = THREE.DoubleSide; return g;
}
export function lidOf(R) { const w = T.phy({ map: T.tex('rosewood', { rep: [1.6, .5] }), color: '#c98f63', roughness: .3, clearcoat: .4, clearcoatRoughness: .2, side: THREE.DoubleSide }), g = new THREE.Group(); T.mesh(T.lathe(T.curve([[0, 0, 1], [R * .4, 0], [R * .66, R * .05], [R * .80, R * .20], [R * .82, R * .27], [R * .78, R * .28], [R * .74, R * .22], [R * .5, R * .10], [0, R * .07]], 4), 40), w, { parent: g }); return g; }
/** 押せる所の、うすい見本(石など)。元の形を半透明にして返す */
const ghosts = new Map();
export function ghost(geo, mat, key) { let m = ghosts.get(key); if (!m) { m = mat.clone(); m.transparent = true; m.opacity = .5; m.depthWrite = false; ghosts.set(key, m); } const g = new THREE.Mesh(geo, m); g.renderOrder = 5; return g; }
export const sq = (rows, cols, sx, sz, ox, oz) => (n) => V(ox + (n % cols) * sx, 0, oz + Math.floor(n / cols) * sz);
