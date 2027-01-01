/* マンカラの場面(2026-12-28。台は 2026-12-29 に作り直し): 明るい木の一枚板の盤(穴ごとの真ちゅうの縁・彫って色を入れた帯・彫った数字)と、ガラスの石。二つ折りの継ぎ目・蝶番・留め金は付けない(ユーザーの指示: よその盤の写しになるため)。板の上の面が y = 0。
 * 石は 1 個ずつ番号(色)を持ち、穴ごとに実際に積み重なる場所へ置く(slotOf)。
 * 動き: 穴の石をすくう → まとめて運びながら 1 個ずつ落とす → 横取り・終わりの石集め。どの石がどこへ行くかは mancala-motion.mjs の planMove と同じ順。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import { deal, planMove, restoreLayout } from './mancala-motion.mjs';
const { THREE, V } = T;
const PITCH = 1.194, RP = .515, LP = .24, ZP = .99, RS = .57, LS = 1.1, XS = 2.5 * PITCH + RP + .22 + RS, HW = XS + RS + .3, ZT = 2.2, HD = 2.68, STEP = .075, TH = .62, DP = .4, DS = .47, F = .045, RX = .158, RY = .1;
const colX = (c) => (c - 2.5) * PITCH;
export const WELLS = Array.from({ length: 14 }, (_, i) => { const s = i === 6 || i === 13; return { s, x: s ? (i === 6 ? XS : -XS) : colX(i < 6 ? i : 12 - i), z: s ? 0 : i < 6 ? ZP : -ZP, R: s ? RS : RP, L: s ? LS : LP, D: s ? DS : DP }; });
// ---- 穴の形: 真ん中の線からの距離 d での底の高さ
const deep = (w, d) => { const Ri = w.R - F; if (d >= w.R) return 0; if (d > Ri) { const e = (w.R - d) / F; return -F * (1 - Math.sqrt(Math.max(0, 1 - e * e))) * .999; } return -F - (w.D - F) * Math.pow(1 - Math.pow(d / Ri, 2.7), .72); };
const stadium = (w, n = 20) => { const o = []; for (const sg of [1, -1]) for (let i = 0; i <= n; i++) { const a = (sg > 0 ? 0 : Math.PI) + i / n * Math.PI; o.push([w.x + Math.cos(a) * w.R, w.z + sg * w.L + Math.sin(a) * w.R, Math.cos(a), Math.sin(a)]); } return o; };
const UV = .115;
function bowls() {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (const w of WELLS) {
    const o = stadium(w), N = o.length, ds = [0]; for (let k = 1; k <= 5; k++) ds.push(F * (1 - Math.cos(k / 5 * Math.PI / 2)) + (k === 5 ? .0005 : 0)); for (let k = 1; k <= 18; k++) ds.push(F + (w.R - F) * Math.pow(k / 18, 1.35)); const at = pos.length / 3;
    ds.forEach((d) => { const r = w.R - d, y = deep(w, r), e = .004, sl = (deep(w, Math.min(w.R, r + e)) - deep(w, Math.max(0, r - e))) / (Math.min(w.R, r + e) - Math.max(0, r - e)), l = Math.hypot(sl, 1), ao = 1 - .42 * Math.pow(Math.min(1, -y / w.D), .8);
      for (const [x, z, nx, nz] of o) { const X = x - nx * d, Zz = z - nz * d; pos.push(X, y, Zz); nor.push(-nx * sl / l, 1 / l, -nz * sl / l); uv.push(Zz * UV + .2, X * UV + .31); col.push(ao, ao * .985, ao * .96); } });
    for (let k = 0; k < ds.length - 1; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = at + k * N + i, b = at + k * N + j, c = a + N, d = b + N; idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(idx);
  // 面の向きを法線にそろえる
  const A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0); for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3).sub(A); C.fromArray(pos, idx[i + 2] * 3).sub(A); B.cross(C); if (B.x * nor[idx[i] * 3] + B.y * nor[idx[i] * 3 + 1] + B.z * nor[idx[i] * 3 + 2] < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; } g.setIndex(idx); return g;
}
// ---- 石: すき通ったガラスの粒。先に「石のうしろの景色」(木と、うすく色を付けただけの石)を別の絵(BACK)に描いておき、
// 石の面で光が曲がって入り、向こうの面で曲がって出て、木に当たる所を点ごとに計算して、その絵から色をとる。通った長さの分だけガラスの色が濃くなる
const HUES = [[.14, .42, .94], [.95, .16, .17], [.16, .74, .30], [1., .74, .14], [.62, .28, .90], [.26, .86, .95], [.93, .98, .97], [1., .48, .13]]; // RY × 2 の厚みを通った光の色
const hueOf = (id) => Math.floor(T.rnd(id * 3.7 + 1.3) * HUES.length);
function gem(k) {
  const g = new THREE.SphereGeometry(1, 34, 22), p = g.attributes.position, a = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); const t = Math.atan2(a.z, a.x), h = Math.hypot(a.x, a.z), m = 1 + h * (.022 * Math.sin(t * 2 + k * 2.1) + .012 * Math.sin(t * 3 + k * 4.7)); p.setXYZ(i, a.x * RX * m, a.y * RY, a.z * RX * m); }
  g.computeVertexNormals(); return g;
}
const uL = { value: V(.62, .2, .62).normalize() }, uB = { value: null }, uPV = { value: new THREE.Matrix4() };
const GLSL_IN = 'varying vec3 vLp, vWp, vM0, vM1, vM2;\n';
function glass(c) {
  const T0 = V(...HUES[c]), K = V(...HUES[c].map((v) => -Math.log(v) / (2 * RY))), m = T.phy({ fin: false, color: '#000', roughness: .045, ior: 1.5, envMapIntensity: 1.9, clearcoat: .7, clearcoatRoughness: .02 });
  m.onBeforeCompile = (h) => { Object.assign(h.uniforms, { uL, uB, uPV, uK: { value: K }, uT: { value: T0 } });
    h.vertexShader = GLSL_IN + h.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLp = position; vWp = (modelMatrix * vec4(position, 1.)).xyz; vM0 = normalize(modelMatrix[0].xyz); vM1 = normalize(modelMatrix[1].xyz); vM2 = normalize(modelMatrix[2].xyz);');
    h.fragmentShader = GLSL_IN + 'uniform vec3 uL, uK, uT; uniform sampler2D uB; uniform mat4 uPV;\n' + h.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    { const vec3 R = vec3(${RX}, ${RY}, ${RX}); vec3 nW = inverseTransformDirection(normal, viewMatrix), v = normalize(vWp - cameraPosition); nW = normalize(nW - v * max(0., .1 + dot(nW, v))); /* ふちの点は、面の向きが裏へ回らないようにする */ vec3 d1 = refract(v, nW, 1. / 1.5);
      vec3 pl = vLp / R, ds = vec3(dot(d1, vM0), dot(d1, vM1), dot(d1, vM2)) / R; float len = max(-2. * dot(pl, ds) / dot(ds, ds), .01); vec3 e = pl + ds * len, n2 = normalize(e / R); n2 = normalize(vM0 * n2.x + vM1 * n2.y + vM2 * n2.z);
      vec3 q = vWp + d1 * len, d2 = refract(d1, -n2, 1.5); float tir = step(dot(d2, d2), .2); if (tir > .5) d2 = reflect(d1, n2);
      float base = vWp.y - dot(vec3(vM0.y, vM1.y, vM2.y), vLp) - ${RY}; float L = d2.y < -.05 ? clamp((q.y - base) / -d2.y, .0, .5) : .34; q += d2 * L;
      vec4 s = uPV * vec4(q, 1.); vec2 uv = s.xy / s.w * .5 + .5; vec3 back = texture2D(uB, uv).rgb, thru = exp(-uK * len);
      float f = pow(1. - clamp(dot(nW, -v), 0., 1.), 4.), g = clamp(dot(nW, uL), 0., 1.); vec3 col = back * thru;
      col += tir * uT * uT * .10 + uT * mix(uT, vec3(1.), .25) * (pow(g, 2.5) * .46 + pow(g, 12.) * .55) * smoothstep(0., .12, len);
      totalEmissiveRadiance += col * (1. - .72 * f - .04); diffuseColor.rgb = vec3(0.); }`); }; m.customProgramCacheKey = () => 'mglass2'; return m;
}
/** うしろの景色に使う、色を掛けるだけの石 */
function tint(c) { return new THREE.ShaderMaterial({ uniforms: { uK: { value: V(...HUES[c].map((v) => -Math.log(v))) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
  vertexShader: 'varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = -normalize(p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 uK; varying vec3 n, v; void main() { gl_FragColor = vec4(exp(-uK * .55 * clamp(dot(normalize(n), normalize(v)), 0., 1.)), 1.); }' }); }
let BACK = null; const bsz = new THREE.Vector2();
/** 石のうしろの景色を先に描く */
function behind(R, t, cam, lite, rects, W, H) {
  if (!t.stones || !t.stones.length) return; R.getDrawingBufferSize(bsz).multiplyScalar(lite ? .4 : .6).floor(); if (!BACK) BACK = new THREE.WebGLRenderTarget(bsz.x, bsz.y, { type: THREE.HalfFloatType }); else if (BACK.width !== bsz.x || BACK.height !== bsz.y) BACK.setSize(bsz.x, bsz.y);
  const swap = (a) => { for (const p of t.stones) if (p) { p.g.children[0].visible = a; p.g.children[1].visible = !a; } for (const m of t.nums || []) if (m && m.material.map) m.visible = a && m.userData.on; };
  uB.value = null; swap(false); const kx = BACK.width / W, ky = BACK.height / H; for (const r of rects || [null]) { BACK.scissorTest = !!r; if (r) BACK.scissor.set(Math.floor(r[0] * kx), Math.floor(r[1] * ky), Math.ceil(r[2] * kx) + 1, Math.ceil(r[3] * ky) + 1); R.setRenderTarget(BACK); R.render(t.scene, cam); } R.setRenderTarget(null); swap(true); uB.value = BACK.texture; uPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
}
// ---- 石を通って集まった光: 影の真ん中に、石の色の明るい所ができる
let GLOW = null; const gm = new THREE.Matrix4(), gq = new THREE.Quaternion(), gn = V(0, 1, 0), gp = V(0, 0, 0), gs = V(1, 1, 1), g0 = V(0, 0, 0), KL = V(5.6, -10.5, 5.6).normalize();
const floorAt = (x, z) => { x *= sg(); z *= sg(); for (const w of WELLS) { const a = x - w.x, b = z - w.z, d = Math.hypot(a, b - clamp(b, -w.L, w.L)); if (d < w.R) return deep(w, d); } return 0; };
function glowMesh() {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); let r = g.createRadialGradient(48, 48, 2, 48, 48, 46); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(.35, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 96, 96); r = g.createRadialGradient(56, 56, 1, 56, 56, 15); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 96, 96);
  const m = new THREE.InstancedMesh(T.flat(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), 60); m.frustumCulled = false; m.renderOrder = 2; m.setColorAt(0, new THREE.Color()); return m;
}
const gc = new THREE.Color();
function glows(t) {
  if (!t.stones || !GLOW) return;
  const n = Math.min(60, t.stones.length), fl = flip ? 1 : 0;
  if (!t._gp || t._gp.g !== GLOW) t._gp = { g: GLOW, a: new Float32Array(60 * 4).fill(NaN), fl: -1, n: -1 };
  const P0 = t._gp, force = P0.fl !== fl || P0.n !== n;
  let dirty = force;
  for (let id = 0; id < n; id++) {
    const p = t.stones[id], vis = p && p.g.visible ? 1 : 0, o = vis ? p.g.position : g0, k4 = id * 4;
    if (!force && P0.a[k4] === vis && (!vis || (P0.a[k4 + 1] === o.x && P0.a[k4 + 2] === o.y && P0.a[k4 + 3] === o.z))) continue;
    P0.a[k4] = vis; P0.a[k4 + 1] = o.x; P0.a[k4 + 2] = o.y; P0.a[k4 + 3] = o.z; dirty = true;
    let f = 0;
    if (vis) {
      let k = RY; gp.copy(o); for (let q = 0; q < 6; q++) { gp.copy(o).addScaledVector(KL, k); k += (gp.y - floorAt(gp.x, gp.z)) * .8; } gp.copy(o).addScaledVector(KL, k);
      const y = floorAt(gp.x, gp.z), e = .02; gn.set(floorAt(gp.x - e, gp.z) - floorAt(gp.x + e, gp.z), 2 * e, floorAt(gp.x, gp.z - e) - floorAt(gp.x, gp.z + e)); if (gn.y < .35 * Math.hypot(gn.x, gn.z)) gn.set(0, 1, 0); gn.normalize();
      f = Math.max(0, 1 - (k - RY) * 1.5);
      if (f > 0) { gp.y = y; gp.addScaledVector(gn, .006); gq.setFromUnitVectors(T.Y, gn); gs.setScalar(RX * 1.75 * (1 + (k - RY) * .5)); gm.compose(gp, gq, gs); }
    }
    if (f <= 0) gm.makeScale(0, 0, 0);
    GLOW.setMatrixAt(id, gm); const h = HUES[hueOf(id)]; GLOW.setColorAt(id, gc.setRGB(h[0], h[1], h[2]).multiplyScalar(.5 * f));
  }
  P0.fl = fl; P0.n = n; GLOW.count = n;
  if (dirty) { GLOW.instanceMatrix.needsUpdate = true; if (GLOW.instanceColor) GLOW.instanceColor.needsUpdate = true; }
}
let GEMS = null; const MATS = new Map();

// ---- 穴の中の k 個目の置き場。前の石の上か、底の低い所へ順に積む(いつも同じ並び)
const packs = new Map();
function slotOf(i, k) {
  const w = WELLS[i]; let L = packs.get(i); if (!L) packs.set(i, L = []);
  while (L.length <= k) {
    const n = L.length, s = RX / RY, c2 = 2 * RX * .955; let best = null;
    for (let q = 0; q < 200; q++) {
      const a = T.rnd(i * 91 + n * 17.3 + q * 3.17) * Math.PI * 2, r = Math.sqrt(T.rnd(i * 37 + n * 5.1 + q * 7.77)) * (w.R - RX * .98), dx = Math.cos(a) * r, dz = Math.sin(a) * r + (T.rnd(i + n * 2.3 + q * 1.31) * 2 - 1) * w.L; let y = -9, on = -1;
      for (let e = 0; e < 13; e++) { const f = e ? (e > 6 ? .85 : .5) * RX : 0, t = e * Math.PI / 3 + (e > 6 ? .5 : 0), x = dx + Math.cos(t) * f, z = dz + Math.sin(t) * f, d = Math.hypot(x, z - Math.max(-w.L, Math.min(w.L, z))), h = deep(w, d) + RY * Math.sqrt(1 - (f / RX) ** 2); if (h > y) y = h; }
      for (const o of L) { const d2 = (o.x - dx) ** 2 + (o.z - dz) ** 2; if (d2 < c2 * c2) { const h = o.y + Math.sqrt(c2 * c2 - d2) / s; if (h > y) { y = h; on = 1; } } }
      const cost = y + .05 * T.rnd(q * 1.7 + n) + (on > 0 ? .012 : 0); if (!best || cost < best.cost) best = { x: dx, z: dz, y, on, cost };
    }
    // 傾き: 底に着いた石は底の面に、上の石は少しばらばらに
    const d = Math.hypot(best.x, best.z - Math.max(-w.L, Math.min(w.L, best.z))), sl = best.on > 0 ? .3 * (T.rnd(n + i * 3) - .5) : (deep(w, d + .02) - deep(w, Math.max(0, d - .02))) / .04 * .7, cx = best.x, cz = best.z - Math.max(-w.L, Math.min(w.L, best.z)), l = Math.hypot(cx, cz) || 1;
    best.n = V(-cx / l * sl, 1, -cz / l * sl).normalize(); L.push(best);
  }
  return L[k];
}
let flip = false; const sg = () => (flip ? -1 : 1);
const xz = (i) => [WELLS[i].x * sg(), WELLS[i].z * sg()];
const poseOf = (i, k, id) => { const w = WELLS[i], o = slotOf(i, k), s = sg(), n = V(o.n.x * s, o.n.y, o.n.z * s); return { p: V((w.x + o.x) * s, o.y, (w.z + o.z) * s), q: new THREE.Quaternion().setFromUnitVectors(T.Y, n).multiply(T.yaw(id * 2.4 + k)) }; };

// ---- 穴の縁の金具: 穴の線からの外向きの距離と高さ
const RIM = [[-.016, -.014], [-.012, .008], [-.002, .02], [.014, .026], [.034, .025], [.046, .016], [.051, 0]];
const rimGeo = new Map();
/** 縁の金具と同じ形。up = 面から浮かせる量、out = 外へ広げる量 */
function rimOf(w, up = 0, out = 0) {
  const k = [w.R, up, out].join(); if (rimGeo.has(k)) return rimGeo.get(k); const o = stadium({ ...w, x: 0, z: 0 }, 26), N = o.length, pos = [], nor = [], idx = [], M = RIM.length;
  RIM.forEach(([d, y], q) => { const a = RIM[Math.max(0, q - 1)], b = RIM[Math.min(M - 1, q + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nd = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, D = d + (q > M / 2 ? out : 0); for (const [x, z, nx, nz] of o) { pos.push(x + nx * (D + nd * up), y + ny * up, z + nz * (D + nd * up)); nor.push(nx * nd, ny, nz * nd); } });
  for (let q = 0; q < M - 1; q++) for (let i = 0; i < N; i++) { const n = (i + 1) % N, a = q * N + i, b = q * N + n, c = a + N, d = b + N; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); rimGeo.set(k, g); return g;
}
/** 縁の金具に色を着せる(選べる穴・まいた穴・光らせる穴)。形と大きさは金具のまま */
function ring(i, color, op, out = 0) {
  const m = new THREE.Mesh(rimOf(WELLS[i], .005, out), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .16, roughness: .34, transparent: true, opacity: op, side: THREE.DoubleSide })); m.position.set(xz(i)[0], 0, xz(i)[1]); m.renderOrder = 4; const q = new THREE.Group(); q.add(m); return q;
}
const markOf = (kind, i, c, op) => { const g = ring(i, c, op); g.userData.mark = kind; return g; };

// ---- 帯の彫り: 三角と菱形を V 字に彫って、手前の人は藍、奥の人は朱の色を入れる。上下は細い溝
const SIDE_C = ['#2f5597', '#b8412f'], LINE_C = '#5a3418';
/** 長さ w・幅 d の帯。shapes = [{ pts: [[x, z], …], c: 色 }](凸な形。真ん中がいちばん深い)、grooves = [[x0, z0, x1, z1, 幅, 色]](まっすぐな溝) */
function carved(w, d, shapes, grooves) {
  const px = 330, W = Math.round(w * px), H = Math.round(d * px), hgt = new Float32Array(W * H), own = new Int16Array(W * H).fill(-1), cols = [], X = (i) => (i + .5) / W * w - w / 2, Z = (j) => (j + .5) / H * d - d / 2;
  const put = (x0, x1, z0, z1, c, f) => { const id = cols.push(new THREE.Color(c).convertLinearToSRGB()) - 1; for (let j = Math.max(0, Math.floor((z0 + d / 2) / d * H)); j < Math.min(H, Math.ceil((z1 + d / 2) / d * H)); j++) for (let i = Math.max(0, Math.floor((x0 + w / 2) / w * W)); i < Math.min(W, Math.ceil((x1 + w / 2) / w * W)); i++) { const h = f(X(i), Z(j)); if (h > 0) { hgt[j * W + i] = -h; own[j * W + i] = id; } } };
  for (const { pts, c } of shapes) { const N = pts.length, xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), mx = xs.reduce((a, b) => a + b) / N, mz = zs.reduce((a, b) => a + b) / N, E = pts.map((p, i) => { const q = pts[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]); let nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l; if (nx * (mx - p[0]) + nz * (mz - p[1]) < 0) { nx = -nx; nz = -nz; } return [nx, nz, -(nx * p[0] + nz * p[1])]; }); put(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), c, (x, z) => Math.min(...E.map(([a, b, k]) => a * x + b * z + k))); }
  for (const [x0, z0, x1, z1, t, c] of grooves) { const l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l; put(Math.min(x0, x1) - t, Math.max(x0, x1) + t, Math.min(z0, z1) - t, Math.max(z0, z1) + t, c, (x, z) => { const u = clamp((x - x0) * ux + (z - z0) * uz, 0, l); return t / 2 - Math.hypot(x - x0 - ux * u, z - z0 - uz * u); }); }
  const A = document.createElement('canvas'), B = document.createElement('canvas'); A.width = B.width = W; A.height = B.height = H; const a = A.getContext('2d'), b = B.getContext('2d'), da = a.createImageData(W, H), db = b.createImageData(W, H), at = (i, j) => hgt[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, q = k * 4, o = own[k]; let sx = (at(i + 1, j) - at(i - 1, j)) * px / 2 * .85, sz = (at(i, j + 1) - at(i, j - 1)) * px / 2 * .85; const l = Math.hypot(sx, sz, 1);
    db.data[q] = 127.5 - sx / l * 127.5; db.data[q + 1] = 127.5 + sz / l * 127.5; db.data[q + 2] = 127.5 + 127.5 / l; db.data[q + 3] = 255;
    const c = cols[o < 0 ? near(own, W, H, i, j) : o], e = c && (o < 0 ? 0 : 1) ? 1 - Math.min(.3, -hgt[k] * 2.2) : 1; if (c) { da.data[q] = c.r * 255 * e; da.data[q + 1] = c.g * 255 * e; da.data[q + 2] = c.b * 255 * e; } da.data[q + 3] = o < 0 ? 0 : 255;
  }
  a.putImageData(da, 0, 0); b.putImageData(db, 0, 0); const tx = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return T.mesh(T.flat(w, d), T.std({ map: tx(A, true), normalMap: tx(B), transparent: true, roughness: .5, envMapIntensity: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { cast: false });
}
const near = (o, W, H, i, j) => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < W && y < H && o[y * W + x] >= 0) return o[y * W + x]; } return -1; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// ---- 石の数: 台の面に V 字の刃で彫った字。字の線の真ん中ほど深い溝を作り、溝の壁の明るさ・溝の壁が落とす影・深い所に届く空の光を、
// 盤の光(向きと強さ)から点ごとに計算し、「平らな面の何倍の明るさか」を下の木にかける(下の木目がそのまま溝の中へ続く)
const NW = .72, NH = .5, NPX = 400, KEY = [-5.6, 10.5, -5.6]; // 札の大きさ・1 の長さあたりの点・光の向き
const nums = new Map(); let numFont = false;
/** 点ごとの、字の外までの距離(px)。1 列ずつ放物線の下側をとる正確な方法 */
function inside(a, W, H) {
  const INF = 1e9, f = new Float64Array(W * H); for (let i = 0; i < f.length; i++) f[i] = a[i] > .5 ? INF : 0;
  const pass = (n, get, set) => { const v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n); for (let q = 0; q < n; q++) g[q] = get(q); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let x; do { const r = v[k]; x = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (x <= z[k] && --k > -1); k++; v[k] = q; z[k] = x; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + g[v[k]]); } };
  for (let x = 0; x < W; x++) pass(H, (q) => f[q * W + x], (q, d) => { f[q * W + x] = d; }); for (let y = 0; y < H; y++) pass(W, (q) => f[y * W + q], (q, d) => { f[y * W + q] = d; });
  return f.map((d) => Math.sqrt(d));
}
const numKey = (n, big, port) => [n, !!big, !!port].join();
function numOf(n, big, port) {
  const k = numKey(n, big, port); if (nums.has(k)) return nums.get(k); const W = Math.round(NW * NPX), H = Math.round(NH * NPX), A = document.createElement('canvas'); A.width = W; A.height = H;
  const g = A.getContext('2d', { willReadFrequently: true }), base = (big ? .5 : .4) * NPX, bold = (big ? .034 : .03) * NPX, face = (z) => { g.font = `700 ${z}px Cinzel`; }; face(base); const w = g.measureText(n).width, fit = (port ? (big ? .43 : .36) : .7) * NPX; face(base * Math.min(1, fit / w)); g.textBaseline = 'alphabetic'; g.lineJoin = 'miter'; g.lineWidth = bold;
  { const m = g.measureText(n), x = (W + m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y = (H + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; g.strokeText(n, x, y); g.fillText(n, x, y); }
  const src = g.getImageData(0, 0, W, H).data, a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = src[i * 4 + 3] / 255;
  // 溝の深さ(点の長さで)。壁の傾き SL = tan 52 度
  const SL = 1.28; let h = inside(a, W, H).map((d) => (d ? -(d - .5) * SL : 0)); { const o = h.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (h[i]) o[i] = (h[i] * 4 + (h[i - 1] + h[i + 1] + h[i - W] + h[i + W]) * 2 + h[i - W - 1] + h[i - W + 1] + h[i + W - 1] + h[i + W + 1]) / 16; } h = o; }
  // 光の向きを、字の面の中の向きに直す(縦の画面では字が 90 度回っている)
  const [LX, LZ] = port ? [-KEY[2], KEY[0]] : [KEY[0], KEY[2]], ll = Math.hypot(LX, KEY[1], LZ), lx = LX / ll, ly = KEY[1] / ll, lz = LZ / ll, lh = Math.hypot(lx, lz), SKY = .3, da = g.createImageData(W, H), at = (x, y) => h[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))], DIR = [...Array(8)].map((_, q) => [Math.cos(q * Math.PI / 4), Math.sin(q * Math.PI / 4)]);
  const STAIN = [.64, .50, .39]; // 溝に残した油(木の色を少し濃くする)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, q = i * 4; let R = [1, 1, 1];
    if (a[i] > 0) {
      const sx = (at(x + 1, y) - at(x - 1, y)) / 2, sz = (at(x, y + 1) - at(x, y - 1)) / 2, l = Math.hypot(sx, sz, 1), dot = Math.max(0, (-sx * lx + ly - sz * lz) / l);
      let lit = 1; for (let r = 1; r < 40; r++) { const v = at(Math.round(x + lx / lh * r), Math.round(y + lz / lh * r)) - (h[i] + ly / lh * r); if (v > 0) lit = Math.min(lit, Math.max(0, 1 - v / 1.6)); }
      let sky = 0; for (const [ux, uz] of DIR) { let t = 0; for (let r = 2; r < 40; r += 3) t = Math.max(t, (at(Math.round(x + ux * r), Math.round(y + uz * r)) - h[i]) / r); sky += 1 / (1 + t * t); } sky /= 8;
      const e = (dot * lit / ly + SKY * sky) / (1 + SKY) + .10 * (1 - sky); R = STAIN.map((c) => 1 + (e * c - 1) * a[i]);
    }
    for (let c = 0; c < 3; c++) da.data[q + c] = 127.5 * Math.min(2, Math.pow(Math.max(0, R[c]), 1 / 2.2)); da.data[q + 3] = 255;
  }
  g.putImageData(da, 0, 0); const t = new THREE.CanvasTexture(A); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; nums.set(k, t); return t;
}
/** 穴 i の数を彫り直す */
function carveNum(t, i) {
  if (!t.nums) t.nums = []; const w = WELLS[i], n = t.shown[i] || 0; let m = t.nums[i];
  // 色のかけ方: 下の色 × 札の色 × 2(札の色が半分の所は、下の木のまま)
  if (!m) { m = t.nums[i] = T.mesh(T.flat(NW, NH), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { cast: false }); m.receiveShadow = false; m.renderOrder = 1; t.root.add(m); }
  m.visible = m.userData.on = n > 0 && !t.spin; if (!n) return; const nz = w.s ? (i === 6 ? 1 : -1) * sg() * 1.965 : Math.sign(xz(i)[1]) * 1.995, o = numOf(String(n), w.s, !!t.port); m.position.set(xz(i)[0], .0015, nz); m.rotation.y = t.port ? Math.PI / 2 : 0;
  if (m.material.map !== o) { const first = !m.material.map; m.material.map = o; if (first) m.material.needsUpdate = true; } T.dirty();
}
const carveAll = (t) => { for (let i = 0; i < 14; i++) carveNum(t, i); };
/** これから出る数の字を、何も動いていない間に 1 つずつ作っておく(配っている途中で作ると、そこで動きが止まる) */
let ahead = 0; const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 90);
function prepare(t) {
  if (ahead) return; const job = () => {
    ahead = 0; if (T.current() !== t || !numFont) return; const port = !!t.port, top = Math.max(t.shown[6] || 0, t.shown[13] || 0), list = []; for (let n = 1; n <= 12; n++) list.push([n, false]); for (let n = 1; n <= top + 10; n++) list.push([n, true]);
    const next = list.find(([n, big]) => !nums.has(numKey(n, big, port))); if (!next) return; if (!t.tick.length && !t.spin) T.upload(numOf(String(next[0]), next[1], port)); ahead = idle(job);
  }; ahead = idle(job);
}
/** 手前・奥の帯 */
function band(len, c) {
  const d = .4, n = Math.round((len - .1) / .47), p = (len - .1) / n, x0 = -len / 2 + .05, z1 = .125, z0 = -.125, S = [];
  for (let i = 0; i < n; i++) { const a = x0 + i * p, m = a + p / 2; S.push({ c, pts: [[a + .02, z1], [a + p - .02, z1], [m, z0 + .012]] }); }
  for (let i = 0; i <= n; i++) { const m = x0 + i * p, r = .058, h = .088, cz = z0 + .072; if (i && i < n) S.push({ c: LINE_C, pts: [[m, cz - h * .8], [m + r, cz], [m, cz + h], [m - r, cz]] }); }
  const G = [[-len / 2 + .02, z0 - .045, len / 2 - .02, z0 - .045, .022, LINE_C], [-len / 2 + .02, z1 + .045, len / 2 - .02, z1 + .045, .022, LINE_C]]; return carved(len, d, S, G);
}
/** まん中の細い筋と、小さい菱形 */
function spine(len) { const S = [], n = Math.round(len / .29), p = len / n; for (let i = 0; i < n; i++) { const m = -len / 2 + p * (i + .5); S.push({ c: i % 2 ? LINE_C : '#a8743a', pts: [[m, -.05], [m + .085, 0], [m, .05], [m - .085, 0]] }); } return carved(len, .26, S, [[-len / 2 + .02, -.095, len / 2 - .02, -.095, .016, LINE_C], [-len / 2 + .02, .095, len / 2 - .02, .095, .016, LINE_C]]); }

let BODY = null; // 盤そのもの。後手の人が手前の時は、半回転させて帯の色を席に合わせる
const def = {
  name: 'mancala', ink: ['#fff4e2', '#e8d6bd'], bg: '#5a4032', light: { at: KEY, key: 2.5, color: '#fff2dc', fill: .6, sky: '#fffaf0', ground: '#a07c58', env: .5, span: 7.2, soft: 2.6 },
  need() { for (const n of ['kaya', 'cloth']) T.tex(n); T.tex('cloth-n', { color: false }); },
  build(sc) {
    P.darkTable(sc, -TH - .05, { color: '#a8806a' }); for (const m of sc.root.children.slice()) sc.scene.add(m); // 卓は、盤を回しても動かない
    const cl = T.std({ map: T.tex('cloth', { rep: [5.6, 3] }), normalMap: T.tex('cloth-n', { color: false, rep: [5.6, 3] }), color: '#2f6470', roughness: .94, envMapIntensity: .35 }), cw = HW * 2 + 1.5, cd = HD * 2 + 1.35, cy = -TH - .05;
    sc.add(T.mesh(T.loft(T.rounded(T.rectPts(cw, cd), .06), [{ y: cy, d: 0 }, { y: cy + .025, d: 0 }, { y: cy + .04, d: .025, a: 1.57 }], { uvs: 1 / cw }), cl));
    // 布のふちの、織りの細い筋
    sc.add(T.drawn(cw, cd, 60, (g) => { const box = (q, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.strokeRect(-cw / 2 + q, -cd / 2 + q, cw - 2 * q, cd - 2 * q); }; box(.17, .05, '#e6d3a4'); box(.25, .018, '#e6d3a4'); g.setLineDash([.09, .09]); box(.335, .05, '#e6d3a4'); g.setLineDash([]); box(.42, .018, '#e6d3a4'); }, { mat: (t) => T.std({ map: t, transparent: true, roughness: .95, depthWrite: false, envMapIntensity: .3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) })).position.y = cy + .042;
    const wood = (o) => T.phy(Object.assign({ map: T.tex('kaya'), color: new THREE.Color(.98, 1.02, 1.22), roughness: .42, clearcoat: .35, clearcoatRoughness: .3 }, o)), grain = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) + .2, u.getX(i) + .31); return g; };
    const soft = (y, b) => [0, .25, .5, .75, 1].map((t) => ({ y: y - b + Math.sin(t * Math.PI / 2) * b, d: b - Math.cos(t * Math.PI / 2) * b, a: t * Math.PI / 2 })), brass = T.phy({ color: '#e8ad55', metalness: .82, roughness: .3, envMapIntensity: 1.7 });
    BODY = new THREE.Group(); BODY.rotation.y = flip ? Math.PI : 0; sc.add(BODY);
    // 下の台(角が丸い。手前と奥は一段低い)と、穴のあいた上の板
    const W = WELLS.map((w) => stadium(w).map(([x, z]) => [x, z])), shape = (d, r) => T.rounded(T.rectPts(HW * 2, d * 2), r, 14);
    BODY.add(T.mesh(grain(T.loft(shape(HD, .5), [{ y: -TH, d: .05 }, { y: -TH + .05, d: 0 }, ...soft(-STEP, .035)], { uvs: UV, hole: W })), wood({ color: new THREE.Color(.9, .88, .95) }))); BODY.add(T.mesh(grain(T.loft(shape(ZT, .03), [{ y: -STEP - .004, d: .004 }, ...soft(0, .024)], { uvs: UV, hole: W })), wood()));
    for (const sd of [1, -1]) { const m = band(HW * 2 - .56, SIDE_C[sd > 0 ? 0 : 1]); m.position.set(0, -STEP + .002, sd * (ZT + HD) / 2); if (sd < 0) m.rotation.y = Math.PI; BODY.add(m); }
    { const m = spine((colX(5) + RP) * 2); m.position.y = .002; BODY.add(m); }
    BODY.add(T.mesh(bowls(), wood({ color: new THREE.Color(.96, .94, 1), vertexColors: true, roughness: .5, clearcoat: .2 })));
    for (const w of WELLS) { const m = T.mesh(rimOf(w), brass); m.position.set(w.x, 0, w.z); BODY.add(m); }
    GEMS = [0, 1, 2, 3].map(gem); MATS.clear(); GLOW = glowMesh(); sc.add(GLOW);
  },
  before(R, t) { glows(t); }, reach: .05, under: behind,
  view({ port }) { const p = []; for (const x of [-HW, HW]) for (const z of [-HD, HD]) p.push([x, 0, z], [x, -TH, z]); return port ? { pitch: 1.22, yaw: Math.PI / 2, fov: 20, pts: p, pad: [.01, .02, .01, .02], key: 'v' } : { pitch: 1.08, fov: 20, pts: p, pad: [.02, .012, .02, .012], key: 'h' }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, -.02); if (!p) return null; const x = p.x * sg(), z = p.z * sg(); for (let i = 0; i < 14; i++) { const w = WELLS[i]; if (!w.s && Math.abs(x - w.x) < PITCH / 2 && z * w.z > 0 && Math.abs(z) < HD) return 'pit' + i; } return null; },
  hover(k, t) { const i = +k.slice(3), g = new THREE.Group(); g.add(ring(i, '#19b9d8', 1, .012)); if (t.A && t.A.hints) { const e = endOf(i, t.b.pits); if (e !== i) g.add(ring(e, '#19b9d8', .55)); } return g; },
  tick(t, now) { // 落ちた石のまわりが少し揺れる
    let live = turning(t, now); if (!t.kick) return live; for (const [i, k] of t.kick) { const u = (now - k.t) / 260; if (u < 0) { live = true; continue; } const e = u >= 1 ? 0 : Math.pow(1 - u, 2); if (u < 1) live = true; else t.kick.delete(i); for (const id of k.ids) { const p = t.stones[id]; if (!p || p.segs.length || !p.home) continue; const s = T.rnd(id * 1.9 + k.n) - .5; p.g.position.copy(p.home.p); p.g.quaternion.copy(p.home.q); if (e) { p.g.position.y += .018 * e * Math.abs(Math.sin(u * 9 + s * 4)); p.g.position.x += .012 * e * Math.sin(u * 12 + s * 9); wob.setFromAxisAngle(wax.set(Math.cos(id), 0, Math.sin(id)), .13 * e * Math.sin(u * 14 + s * 6)); p.g.quaternion.premultiply(wob); } } }
    return live;
  },
};
// 手番ごとに向きを変える時: 配り終わってから、卓の上で盤を半回転させる
function turning(t, now) {
  if (!t.spin) return false; const u = Math.min(1, (now - t.spin) / 620), a = Math.PI * (1 - T.ss(0, 1, u)); t.root.rotation.y = t.marks.rotation.y = u >= 1 ? 0 : a; if (u >= 1) { t.spin = 0; carveAll(t); } return u < 1;
}
const wob = new THREE.Quaternion(), wax = V(1, 0, 0);
// 今の石の数で、最後の 1 個が落ちる穴
const endOf = (src, pits) => { let n = pits[src], p = src; const skip = src < 6 ? 13 : 6; while (n--) { do p = (p + 1) % 14; while (p === skip); } return p; };

const stone = (t, id) => { const c = hueOf(id); if (!MATS.has(c)) MATS.set(c, [glass(c), tint(c)]); const g = new THREE.Group(), [a, b] = MATS.get(c); T.mesh(GEMS[id % 4], a, { parent: g }); const m = T.mesh(GEMS[id % 4], b, { parent: g }); m.visible = false; m.userData.nopick = true; return t.piece(g, 's' + id, { foot: 0 }); };
/** 手の中の石の並び(持ち上げた石のかたまり) */
const palm = (j, n) => { const a = j * 2.39996 + .6, r = .115 * Math.sqrt(j), l = Math.floor(j / 9); const k = j % 9; return V(Math.cos(a) * .115 * Math.sqrt(k) * 1.25, l * .15 + .02 * Math.sin(j * 3), Math.sin(a) * .115 * Math.sqrt(k) * 1.25); };

/** 1 手の動き。戻り値 = かかる時間 */
function perform(t, from, to, src, cap, sp, A) {
  const now = performance.now(), at = (ms) => now + ms * sp, L = from.map((l) => l.slice()), side = src < 6 ? 0 : 1, own = side ? 13 : 6, skip = 19 - own, count = (ms, i, n) => t.tick.push([at(ms), i, n]), snd = (ms, name, o) => t.snd.push([at(ms), name, o]);
  const hand = L[src].splice(0), n = hand.length, [sx, sz] = xz(src), lift = .74, spin = (id, k) => T.yaw(id * 2.4 + k).multiply(new THREE.Quaternion().setFromAxisAngle(T.X, .5 * Math.sin(id * 1.7 + k)));
  // すくう: 上の石から順に、手の中へ集まる
  hand.forEach((id, k) => { const d = (n - 1 - k) * Math.min(16, 130 / n), o = palm(k, n); t.go(t.stones[id], { p: V(sx + o.x, lift + o.y, sz + o.z), q: spin(id, 0) }, { at: at(d), dur: 300 * sp, hop: .1, ease: 'fly' }); });
  for (let q = 0; q < Math.min(4, n); q++) snd(40 + q * 42, 'MANCALA_DROP', { volume: .3, rate: 1.25 + q * .07 }); count(150, src, 0);
  let ms = 390, pit = src; const beat = Math.min(350, Math.max(165, 3300 / n)), fall = 250;
  hand.forEach((id, k) => {
    do pit = (pit + 1) % 14; while (pit === skip); const [x, z] = xz(pit), mv = beat * .72;
    for (let j = k; j < n; j++) { const o = palm(j - k, n - k); t.go(t.stones[hand[j]], { p: V(x + o.x, lift + o.y, z + o.z), q: spin(hand[j], k + 1) }, { at: at(ms + (j - k) * 3), dur: (mv - 8) * sp, hop: .13, ease: 'plain' }); }
    const p = t.stones[id], m = L[pit].length, end = poseOf(pit, m, id), t0 = ms + mv, hit = t0 + fall * .56; drop(t, p, end, at(t0), fall * sp); kick(t, pit, L[pit].slice(), at(hit)); L[pit].push(id); count(hit, pit, L[pit].length); snd(hit, 'MANCALA_DROP', { volume: .8, rate: .94 + .13 * T.rnd(id + ms) }); ms += beat;
  });
  let end = ms + fall * .5;
  const pour = (list, start, step) => { // まとめて倉へ流し込む
    const [x, z] = xz(list.store); let q = 0, last = start;
    for (const i of list.pits.slice().sort((a, b) => Math.abs(WELLS[a].x - WELLS[list.store].x) - Math.abs(WELLS[b].x - WELLS[list.store].x))) { const ids = L[i].splice(0), [px, pz] = xz(i), s0 = start + (list.cap ? 0 : q * step * .92); ids.forEach((id, k) => { const o = palm(k, ids.length); t.go(t.stones[id], { p: V(px + o.x, lift + .1 + o.y, pz + o.z), q: spin(id, 1) }, { at: at(s0 + k * 10), dur: 260 * sp, hop: .08, ease: 'fly' }); }); if (ids.length) { count(s0 + 110, i, 0); snd(s0 + 30, 'MANCALA_DROP', { volume: .4, rate: 1.3 }); }
      ids.forEach((id, k) => { const m = L[list.store].length, e = poseOf(list.store, m, id), t0 = start + 330 + q * step, w = V(x + (T.rnd(id) - .5) * .24, .62 + .1 * T.rnd(id + 4), z + (T.rnd(id + 9) - .5) * .9), far = Math.hypot(px - x, pz - z), d1 = 230 + far * 26; t.go(t.stones[id], { p: w, q: spin(id, 2) }, { at: at(t0), dur: d1 * sp, hop: .34 + far * .05, ease: 'fly' }); drop(t, t.stones[id], e, at(t0 + d1), 230 * sp); const h = t0 + d1 + 230 * .56; kick(t, list.store, L[list.store].slice(-14), at(h)); L[list.store].push(id); count(h, list.store, L[list.store].length); if (list.cap ? q % 2 === 1 : true) snd(h, 'MANCALA_DROP', { volume: .62, rate: .92 + .16 * T.rnd(id + 3) }); q++; last = Math.max(last, h + 130); }); } return last; };
  if (cap > 0) { t.flash.push([at(end - 60), at(end + 520), [pit, 12 - pit]]); snd(end + 420, 'MANCALA_CAPTURE', { volume: .9 }); end = pour({ store: own, pits: [pit, 12 - pit], cap: 1 }, end + 330, 58); }
  else if (pit === own) t.flash.push([at(end - 140), at(end + 460), [own]]);
  if (to.every((l, i) => i === 6 || i === 13 || !l.length)) for (const s of [0, 1]) { const pits = [0, 1, 2, 3, 4, 5].map((q) => q + s * 7).filter((i) => L[i].length); if (pits.length) end = pour({ store: s ? 13 : 6, pits }, end + 240, 46); }
  return Math.max(end + 60, (t.busyTo - now) / sp + 20);
}
/** 落ちて、一度小さくはね、転がって止まる */
function drop(t, p, end, at, dur) { t.go(p, end, { at, dur, hop: 0, ease: (u, o, a, b) => { const h = u < .56 ? Math.pow(u / .56, 1.1) * .8 : .8 + .2 * T.ss(.56, 1, u); o.g.position.x = a.p.x + (b.p.x - a.p.x) * h; o.g.position.z = a.p.z + (b.p.z - a.p.z) * h; o.g.position.y = u < .56 ? a.p.y + (b.p.y - a.p.y) * Math.pow(u / .56, 2) : b.p.y + .075 * Math.sin((u - .56) / .44 * Math.PI) * (1 - (u - .56) / .6); o.g.quaternion.slerpQuaternions(a.q, b.q, T.ss(.1, 1, u)); if (u >= 1) { o.g.position.copy(b.p); o.g.quaternion.copy(b.q); } } }); }
function kick(t, i, ids, at) { if (ids.length) setTimeout(() => { if (t.kick) t.kick.set(i, { t: performance.now(), ids, n: ids.length }); T.dirty(); }, Math.max(0, at - performance.now())); }

/** 石の数と音・ふちの光を、時計に合わせて進める */
function clock(t, now) {
  let live = false; while (t.tick.length && t.tick[0][0] <= now) { const [, i, n] = t.tick.shift(); t.shown[i] = n; paint(t, i); } while (t.snd.length && t.snd[0][0] <= now) { const [w, name, o] = t.snd.shift(); if (now - w < 140 && t.A) t.A.sfx(name, 0, o); }
  if (t.tick.length || t.snd.length) live = true;
  for (const f of t.flash.slice()) { if (now < f[0]) { live = true; continue; } if (!f.g) { f.g = f[2].map((i) => { const g = ring(i, '#ffcf5a', 1, .03); t.root.add(g); return g; }); } const u = (now - f[0]) / (f[1] - f[0]); for (const g of f.g) g.children[0].material.opacity = Math.max(0, Math.sin(Math.PI * Math.min(1, u))) * .95; if (u >= 1) { for (const g of f.g) { g.children[0].material.dispose(); g.removeFromParent(); } t.flash.splice(t.flash.indexOf(f), 1); } else live = true; }
  return live;
}
function paint(t, i) { carveNum(t, i); if (i === 6 || i === 13) { const s = document.querySelectorAll('#strip .pl .num')[i === 6 ? 0 : 1]; if (s) s.textContent = t.shown[i]; } }
function halt(t) { t.finish(); t.tick = []; t.snd = []; for (const f of t.flash) if (f.g) for (const g of f.g) g.removeFromParent(); t.flash = []; if (t.kick) t.kick.clear(); }

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; if (!t.stones) { t.stones = []; t.tick = []; t.snd = []; t.flash = []; t.kick = new Map(); t.shown = b.pits.slice(); t.fx = (now) => clock(t, now); }
  const st = t.state, same = st && st.h === A.handle, step = same && st.lay && A.view.moves === st.mv + 1, still = same && A.view.moves === st.mv && b.pits.every((n, i) => n === st.pits[i]); t.A = A; t.b = b;
  if (still && t.tick.length && performance.now() >= t.busyTo) { t.step(performance.now()); clock(t, performance.now()); } // 描く合図が止まっていた時(ほかのタブなど)は、ここで追いつく
  const playing = still && (t.tick.length || performance.now() < t.busyTo), turned = flip !== (A.mySeat === 1);
  let lay = same ? st.lay : null, dur = 0, re = false, later = false;
  if (!playing) {
    halt(t); if (turned) { if (step && !A.reduce) later = true; else { flip = A.mySeat === 1; if (BODY) BODY.rotation.y = flip ? Math.PI : 0; if (lay) place(t, lay); t.spin = same && !A.reduce ? performance.now() : 0; if (!t.spin) t.root.rotation.y = t.marks.rotation.y = 0; } }
    if (step) { const plan = planMove(lay, b); if (plan) { const old = lay; lay = plan.pits; if (A.reduce || document.hidden) { place(t, lay); t.shown = b.pits.slice(); } else { t.shown = st.pits.slice(); dur = perform(t, old, lay, b.last, b.captured, A.speed, A); t.tick.sort((x, y) => x[0] - y[0]); t.snd.sort((x, y) => x[0] - y[0]); A.anim(dur + 40 + (later ? 640 : 0)); A.land(-1); } } else lay = null; }
    if (!lay || (!step && !still)) { lay = null; t.shown = b.pits.slice(); re = true; }
  }
  t.state = { h: A.handle, mv: A.view.moves, pits: b.pits.slice(), lay }; if (re) restore(t, b, A, same);
  // ---- 押す所と、石の数
  const human = A.view.human && !A.view.outcome, legal = new Set(human ? A.view.legal : []); let html = '';
  for (let i = 0; i < 14; i++) { const w = WELLS[i], [x, z] = xz(i); if (!w.s) html += T.hit(`data-pit="${i}"`, [x, 0, z, PITCH * .96, 1.6], legal.has(i), `${i < 6 ? '先手' : '後手'}の穴${i % 7 + 1}、石${b.pits[i]}個`); }
  carveAll(t); if (!numFont) document.fonts.load('700 40px Cinzel', '0123456789').then(() => { numFont = true; nums.clear(); for (const m of t.nums) if (m) m.material.map = null; carveAll(t); prepare(t); }).catch(() => {}); else prepare(t);
  if (later) { const mv = A.view.moves; setTimeout(() => { if (t.state && t.state.h === A.handle && t.state.mv === mv && T.current() === t) A.redraw(); }, Math.max((dur + 60) * A.speed, t.busyTo - performance.now() + 40)); }
  const M = []; if (b.last >= 0 && A.view.moves > 0) M.push(markOf('last', b.last, '#c8372a', 1)); if (A.hints) for (const i of legal) M.push(markOf('able', i, '#22b6d3', 1));
  t.setMarks(M, dur ? performance.now() + dur * A.speed : 0);
  T.board(t, A, html, (e) => { if (human && e.pit != null && legal.has(+e.pit)) A.play(+e.pit); });
  window.BOARDKIT.pair(A, '先手', SIDE_C[0], '後手', SIDE_C[1], [t.shown[6], t.shown[13]]); return true;
}
const want = (lay) => { const o = []; lay.forEach((ids, i) => ids.forEach((id, k) => { o[id] = [i, k]; })); return o; };
function place(t, lay, glide = 0) { const w = want(lay); while (t.stones.length > w.length) t.drop(t.stones.pop()); w.forEach(([i, k], id) => { const fresh = !t.stones[id], p = fresh ? (t.stones[id] = stone(t, id)) : t.stones[id], e = poseOf(i, k, id); if (glide && !fresh && p.g.position.distanceTo(e.p) > .02) t.go(p, e, { at: performance.now() + (id % 7) * 14, dur: glide, hop: .55, ease: 'fly' }); else t.put(p, e); }); T.dirty(); }
// 待った・続きから・途中からの観戦: 手の記録をたどって、石の色まで元の並びに戻す
async function restore(t, b, A, glide) {
  const hd = A.handle, mv = A.view.moves; let lay = null;
  if (mv > 0) try { const h = A.isOnline ? mainCore.onlineMovesFrom(hd, 0) : await A.call('onlineMovesFrom', hd, 0); await coreReady; if (h) lay = restoreLayout(mainCore, b, h.split(',').map(Number)); } catch (e) { lay = null; }
  if (T.current() !== t || !t.state || t.state.h !== hd || t.state.mv !== mv || t.state.lay) return; lay = lay || deal(b.pits); t.state.lay = lay; place(t, lay, glide && !A.reduce ? 420 * A.speed : 0);
}
export const defs = () => [def];
