/* 立体の盤の土台(2026-12-28)。将棋・チェス・リバーシ・碁・バックギャモンなどの「盤と駒を卓の上に置いて見る」画面を、全部これで描く。
 * - 描画器(canvas)は 1 つを使い回す。canvas は .stage の一番後ろの層で、卓・畳・布が画面いっぱいに見える。盤は #boardwrap の範囲に収まるようにカメラを合わせる。
 * - 押す所は、盤の上に重ねた透明な <button data-i=…> など(キーボード・パッド・CPU のカーソル・読み上げはこれを使う)。
 *   マウス・指は光線で駒 → マスの順に当てて、そのボタンの click() を呼ぶ(背の高い駒の頭を押しても、その駒になる)。
 * - 変わった時だけ描く(動きが無い間は描かない)。時計は performance.now()(js/modal-pause.js が、窓を開いている間は止める)。
 * - ゲームごとの場面は js/boards/t3-*.mjs。つなぎは js/boards/t3-ui.js。 */
import * as THREE from '../vendor/three.module.js';
import { draw, dropCache, hook, one, stat } from './t3-draw.mjs';
import { prep } from './t3-post.mjs';
import { fine, fineOn, fineReset, dropFine, destroyFine } from './t3-fine.mjs';
export { THREE, stat };
const DIR = new URL('../../assets/table3d/', import.meta.url).href;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
export const yaw = (a) => new THREE.Quaternion().setFromAxisAngle(Y, a);
export const Q0 = new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// いつも同じ並びの乱数(石・駒の置き方のわずかなむら)
export const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------ 素材
const loader = new THREE.TextureLoader(), texes = new Map(), waits = [];
const lite = () => { try { return S.set.look === '軽量'; } catch (e) { return false; } };
export function tex(name, o = {}) {
  const k = name + JSON.stringify(o); if (texes.has(k)) return texes.get(k);
  let done; waits.push(new Promise((r) => { done = r; }));
  const t = loader.load(DIR + name + '.webp', () => { done(); redraw(); }, undefined, () => { fail(new Error('素材を読めません: ' + name)); done(); });
  t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; if (o.color !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (o.rep) t.repeat.set(o.rep[0], o.rep[1]); if (o.rot) t.rotation = o.rot; if (o.off) t.offset.set(o.off[0], o.off[1]); if (o.mid) t.center.set(.5, .5);
  t.anisotropy = 16; t.name = name; texes.set(k, t); return t;
}
const models = new Map();
// tools/table3d/models.py が作った形
export function model(name) {
  if (models.has(name)) return models.get(name);
  const g = new THREE.BufferGeometry(); models.set(name, g);
  waits.push(fetch(DIR + name + '.bin').then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then((buf) => {
    const d = new DataView(buf), nv = d.getUint32(0, true), nf = d.getUint32(4, true), lo = [8, 12, 16].map((o) => d.getFloat32(o, true)), s = d.getFloat32(20, true);
    const q = new Int16Array(buf, 24, nv * 3), n8 = new Int8Array(buf, 24 + nv * 6, nv * 3), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) { pos[i] = (q[i] + 32767) * s + lo[i % 3]; nor[i] = n8[i] / 127; }
    let o = 24 + nv * 9; o += o % 2; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, nf * 3), 1)); g.computeBoundingSphere(); redraw();
  }).catch(fail));
  return g;
}
// ---- 表面。どこも同じつや・同じ色だと樹脂のように見えるので、材質ごとに、つや・色・手ざわりのむらを付ける(2026-12-29 ユーザー「プラスチック感を消す」)
//  木(map が木の素材)= 油仕上げ: 厚い塗りの照りは付けない。導管はくぼんでいて、つやが無い
//  塗り物(色だけの phy)= 木に塗った絵の具: 下の木目がうっすら見え、つやにむらがある。fin: 'stone' = 磨いた石(木目なし)、fin: false = 何もしない(ガラスなど)
const WOOD = /^(oak|walnut|maple|rosewood|kaya|tsuge|yosegi|quarto|hexwood|endgrain|inlay-.*)$/;
const N3 = `float rh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x),mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x),mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float rgrain(vec3 p, float g){ return mix(rn(p * 46.), rn(p * vec3(52., 5., 52.) + rn(p * 6.) * 2.), g); }\n`;
function skin(m, o, fin) {
  const wood = o.map && WOOD.test(o.map.name), solid = m.isMeshPhysicalMaterial && !o.map && !o.vertexColors && !o.metalness && !o.transparent && (o.roughness ?? .4) > .1;
  if (fin === false || (!wood && !solid && !fin)) return m;
  if (wood) {
    m.roughness = Math.max(.5, m.roughness); if (m.isMeshPhysicalMaterial) { m.clearcoat = Math.min(.16, m.clearcoat * .28); m.clearcoatRoughness = Math.max(.42, m.clearcoatRoughness); }
    if (!m.normalMap) { m.bumpMap = o.map; m.bumpScale = o.bumpScale ?? .022; }
    m.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef USE_MAP
      { float wa = dot(sampledDiffuseColor.rgb, vec3(.3, .6, .1)), wb = dot(texture2D(map, vMapUv, 3.5).rgb, vec3(.3, .6, .1)); roughnessFactor = clamp(roughnessFactor + clamp((wb - wa) / (wb + .06), -.5, .6) * .62, .3, 1.); ${o.grain ? `diffuseColor.rgb *= pow(clamp((wa + .02) / (wb + .02), .5, 1.5), ${(+o.grain).toFixed(2)});` : ''} }
      #endif`); }; m.customProgramCacheKey = () => 'wood' + (o.grain || ''); return m;
  }
  const g = fin === 'stone' ? 0 : 1, u = { rK: { value: new THREE.Vector2(o.grain || 1, g) } };
  m.roughness = Math.max(g ? .46 : .34, m.roughness); m.clearcoat = Math.min(g ? .12 : .3, m.clearcoat * .35); m.clearcoatRoughness = Math.max(.34, m.clearcoatRoughness);
  m.onBeforeCompile = (h) => {
    Object.assign(h.uniforms, u); h.vertexShader = 'varying vec3 vRp;\n' + h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRp = position;');
    h.fragmentShader = 'uniform vec2 rK; varying vec3 vRp;\n' + N3 + h.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 rp = vRp * rK.x; float ra = rn(rp * 5. + 7.) - .5, rb = rgrain(rp, rK.y) - .5; diffuseColor.rgb *= 1. + ra * .16 + rb * .13;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + ra * .26 - rb * .22, .2, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 rs = -vViewPosition, sx = dFdx(rs), sy = dFdy(rs), r1 = cross(sy, normal), r2 = cross(normal, sx); float de = dot(sx, r1) * faceDirection, h0 = rb, hx = rgrain(rp + dFdx(rp), rK.y) - .5, hy = rgrain(rp + dFdy(rp), rK.y) - .5; normal = normalize(abs(de) * normal - sign(de) * ((hx - h0) * r1 + (hy - h0) * r2) * .0042); }`);
  }; m.customProgramCacheKey = () => 'paint'; return m;
}
const made = (K, d, o) => { const { fin, grain, bumpScale, ...q } = o; return skin(new K(Object.assign(d, q)), o, fin); };
export const std = (o) => made(THREE.MeshStandardMaterial, { roughness: .55, metalness: 0 }, o);
export const phy = (o) => made(THREE.MeshPhysicalMaterial, { roughness: .4, metalness: 0 }, o);

// ------------------------------------------------------------ 形
/** 角を丸めた多角形(上から見た形)。pts は [x,z] を時計回り・反時計回りどちらでも。返り値は [x, z, 外向きの nx, nz] */
export function rounded(pts, r, seg = 5) {
  let a = 0; const N = pts.length; for (let i = 0; i < N; i++) { const p = pts[i], q = pts[(i + 1) % N]; a += p[0] * q[1] - q[0] * p[1]; }
  const P = a > 0 ? pts : pts.slice().reverse(), out = [], R = (i) => (Array.isArray(r) ? r[a > 0 ? i : N - 1 - i] : r);
  for (let i = 0; i < N; i++) {
    const p0 = P[(i + N - 1) % N], p = P[i], p1 = P[(i + 1) % N], u = [p[0] - p0[0], p[1] - p0[1]], v = [p1[0] - p[0], p1[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const n0 = [u[1] / lu, -u[0] / lu], n1 = [v[1] / lv, -v[0] / lv], ang = Math.acos(clamp(n0[0] * n1[0] + n0[1] * n1[1], -1, 1)), rr = R(i);
    if (rr <= 0 || ang < .01) { out.push([p[0], p[1], ...n0], [p[0], p[1], ...n1]); continue; }
    const k = Math.min(rr * Math.tan(ang / 2), lu * .49, lv * .49), r2 = k / Math.tan(ang / 2), cx = p[0] - u[0] / lu * k - n0[0] * r2, cz = p[1] - u[1] / lu * k - n0[1] * r2, a0 = Math.atan2(n0[1], n0[0]); let da = Math.atan2(n1[1], n1[0]) - a0; while (da <= -Math.PI) da += 2 * Math.PI; while (da > Math.PI) da -= 2 * Math.PI;
    for (let s = 0; s <= seg; s++) { const t = a0 + da * s / seg; out.push([cx + Math.cos(t) * r2, cz + Math.sin(t) * r2, Math.cos(t), Math.sin(t)]); }
  }
  return out;
}
export const rectPts = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
export const circlePts = (r, n = 48) => Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2; return [Math.cos(t) * r, Math.sin(t) * r, Math.cos(t), Math.sin(t)]; });
/** 輪郭を積み上げた立体。rings: [{ y: 高さ(数か (x,z)=>数), d: 内へ入る量, a: 法線の上向きの角度(ラジアン) }] を下から順に。cap: 上のふた、base: 下のふた
 *  uv = (x, z) をそのまま(横の面は、前後の面なら (x, y)、左右の面なら (y, z))。uvs で倍率 */
export function loft(outline, rings, { cap = true, base = false, uvs = 1, hole = null } = {}) {
  const pos = [], nor = [], uv = [], idx = [], N = outline.length, yv = (y, x, z) => (typeof y === 'function' ? y(x, z) : y);
  rings.forEach((g, k) => outline.forEach(([x0, z0, nx, nz]) => {
    const x = x0 - nx * (g.d || 0), z = z0 - nz * (g.d || 0), y = yv(g.y, x, z), c = Math.cos(g.a || 0), s = Math.sin(g.a || 0);
    pos.push(x, y, z); nor.push(nx * c, s, nz * c); if (Math.abs(nz) >= Math.abs(nx)) uv.push(x * uvs, (z + (y) * Math.sign(nz || 1)) * uvs); else uv.push((x + y * Math.sign(nx)) * uvs, z * uvs);
  }));
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = k * N + i, b = k * N + j, c = a + N, d = b + N; idx.push(a, c, b, b, c, d); }
  const lid = (g, up) => {
    const at = pos.length / 3, P = outline.map(([x0, z0, nx, nz]) => [x0 - nx * (g.d || 0), z0 - nz * (g.d || 0)]), tri = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), hole ? hole.map((h) => h.map((p) => new THREE.Vector2(...p))) : []), all = hole ? P.concat(...hole) : P;
    // 傾いた面の法線
    const e = .01, sl = (x, z) => { const n = V(yv(g.y, x - e, z) - yv(g.y, x + e, z), 2 * e, yv(g.y, x, z - e) - yv(g.y, x, z + e)).normalize(); return up ? n : n.negate(); };
    for (const [x, z] of all) { const n = sl(x, z); pos.push(x, yv(g.y, x, z), z); nor.push(n.x, n.y, n.z); uv.push(x * uvs, z * uvs); }
    for (const t of tri) { const [a, b, c] = t, A = all[a], B = all[b], C = all[c], cr = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (cr > 0 === up) idx.push(at + a, at + c, at + b); else idx.push(at + a, at + b, at + c); }
  };
  if (cap) lid(rings[rings.length - 1], true); if (base) lid(rings[0], false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** 角の丸い板: 下の面 y0、上の面 y1、上の縁の丸み b */
export const slab = (pts, r, y0, y1, b = .03, o = {}) => loft(rounded(pts, r, o.seg || 6), [{ y: y0, d: 0 }, ...[0, .35, .7, 1].map((t) => ({ y: y1 - b + Math.sin(t * Math.PI / 2) * b, d: b - Math.cos(t * Math.PI / 2) * b, a: t * Math.PI / 2 }))], Object.assign({ base: true }, o));
/** 回して作る形。prof: [[半径, 高さ], …] を下から。角は sharp(同じ点を 2 回書く)で折る */
export function lathe(prof, seg = 48) {
  const pts = prof.map(([r, y]) => new THREE.Vector2(Math.max(r, .0001), y)), g = new THREE.LatheGeometry(pts, seg); return g;
}
/** なめらかな線で結んだ回転体の輪郭。点に 'c' を付けた所は角 */
export function curve(list, n = 5) {
  const out = []; let run = []; const flush = () => { if (run.length < 2) { out.push(...run); return; } if (run.length === 2) out.push(...run); else { const c = new THREE.SplineCurve(run.map(([x, y]) => new THREE.Vector2(x, y))); c.getPoints((run.length - 1) * n).forEach((p) => out.push([Math.max(p.x, 0), p.y])); } };
  for (const p of list) { run.push([p[0], p[1]]); if (p[2]) { flush(); run = [[p[0], p[1]]]; } } if (run.length > 1) flush(); return out;
}
export function merge(list) {
  const out = { position: [], normal: [], uv: [] }, idx = []; let at = 0;
  for (const g0 of list) { const g = g0; const n = g.attributes.position.count; for (const k of ['position', 'normal']) out[k].push(...g.attributes[k].array); if (g.attributes.uv) out.uv.push(...g.attributes.uv.array); else out.uv.push(...new Array(n * 2).fill(0)); const I = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i); for (const i of I) idx.push(i + at); at += n; }
  const g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], s)); g.setIndex(idx); return g;
}
/** 位置と法線だけの形をまとめる(uv 無し。番号の有る・無しが混ざってもよい) */
export function merge2(list) { const p = [], n = [], x = []; for (const g of list) { const at = p.length / 3, c = g.attributes.position.count; for (const v of g.attributes.position.array) p.push(v); for (const v of g.attributes.normal.array) n.push(v); if (g.index) for (const i of g.index.array) x.push(at + i); else for (let i = 0; i < c; i++) x.push(at + i); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(x); return g; }
export function mesh(geo, mat, { cast = true, recv = true, at = null, parent = null } = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; if (at) m.position.set(...at); if (parent) parent.add(m); return m; }
/** 画面の細かさに合わせた、絵の細かさの倍率(フルHD で 1.3、WQHD で 1.7、4K で 2.2) */
/** スマホの大きさの画面か(横持ちも)。場面の def に phone を付けた盤だけ、スマホ用の軽い段・影にする。phone: true = 影の絵 1024、数 = その大きさ */
export const phone = () => Math.min(screen.width, screen.height) < 500;
/** 丸みの分け方。スマホでは小さく写るので m、それ以外は n(ふちのずれは 1 画素ほどまで) */
export const sm = (n, m) => (phone() ? m : n);
/** 角を丸める前の箱(サイコロ)。s = 1 辺、r = 角の丸み。スマホでは、平らな所は分けずに、丸みの所だけを分ける */
export function cube(s, r) {
  const n = sm(14, 6), g = new THREE.BoxGeometry(s, s, s, n, n, n); if (n !== 6) return g;
  const h = s / 2, at = [-h, r * .586 - h, r - h, 0, h - r, h - r * .586, h], a = g.attributes.position.array; for (let i = 0; i < a.length; i++) a[i] = at[Math.round((a[i] / s + .5) * 6)]; return g;
}
export const fineness = () => (lite() ? 1 : clamp(Math.max(screen.width, screen.height) * Math.min(devicePixelRatio || 1, 2) / 1500, 1, 2.2));
/** 絵(canvas)で描いた面: 盤の線・字など。w×d の大きさ、px = 1 の長さあたりの点の数 */
export function drawn(w, d, px, draw, o = {}) {
  px = Math.max(px, Math.min(px * fineness(), 4096 / Math.max(w, d))); // 大きい・細かい画面では、線や字も細かく描く(引き伸ばすとぼやける)
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(d * px); const g = c.getContext('2d'); g.scale(c.width / w, c.height / d); g.translate(w / 2, d / 2); draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  const m = mesh(flat(w, d), o.mat ? o.mat(t) : std({ map: t, transparent: true, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { cast: false }); m.renderOrder = o.order || 1; return m;
}
/** 上を向いた四角 */
export const flat = (w, d) => { const n = w > 40 ? 10 : 1, g = new THREE.PlaneGeometry(w, d, n, n); /* 大きい卓は細かく分ける(1 枚の大きい三角だと、奥行きの誤差で上の布が隠れる) */ g.rotateX(-Math.PI / 2); return g; };

// ------------------------------------------------------------ 描画器(1 つだけ)
let R = null, canvas = null, baseCanvas = null, baseCtx = null, camera = null, env = null, cur = null, stageEl = null, raf = 0, need = false, broken = false, ro = null, blobTex = null, whole = true, camDirty = false;
export const failed = () => broken;
function fail(e) { if (broken) return; broken = true; console.warn('[table3d]', e && e.message); leave(); try { if (S.screen === 'play') drawPlay(true); } catch (x) {} }
function dirty() { need = true; if (!raf && cur) raf = requestAnimationFrame(frame); }
export { dirty };
/** 全部描き直す(素材が読めた・大きさや見る向きが変わった)。ふつうは dirty() だけで、変わった所を t3-draw.mjs が見つける */
function redraw() { whole = true; dirty(); }
export { redraw };
function studio() {
  const s = new THREE.Scene(), box = (c, k, w, h, p, at = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(...at); s.add(m); };
  s.background = new THREE.Color('#9a9086').multiplyScalar(.55);
  box('#fff6e6', 4.2, 4.6, 3.0, [-4.5, 6.5, -3.5]); box('#fffaf0', .75, 9, 9, [0, 9, 0]); box('#dfeaff', 1.5, 4, 5, [7.5, 4, 1]); box('#ffe9cf', 1.0, 6, 2.4, [1, 2.4, -8]); box('#6b5236', .5, 30, 30, [0, -5, 0]);
  const gen = new THREE.PMREMGenerator(R), t = gen.fromScene(s, .035); gen.dispose(); s.traverse((m) => { if (m.geometry) { m.geometry.dispose(); m.material.dispose(); } }); return t.texture;
}
function boot() {
  if (R || broken) return !!R;
  try {
    R = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); hook(R);
  } catch (e) { fail(e); return false; }
  canvas = R.domElement; canvas.className = 't3bg'; canvas.setAttribute('aria-hidden', 'true');
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.SRGBColorSpace; R.setClearColor('#cbb999');
  camera = new THREE.PerspectiveCamera(26, 1, .5, 200); env = studio();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(new Error('描画が止まりました')); });
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 3, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,.92)'); gr.addColorStop(.52, 'rgba(255,255,255,.62)'); gr.addColorStop(.8, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(c);
  ro = new ResizeObserver(() => { if (!cur) return; layout(); const s = shapeNow(); if (cur.shape && s && s !== cur.shape) { clearTimeout(turnT); turnT = setTimeout(turned, 90); } });
  return true;
}

// ------------------------------------------------------------ 印(選んだ所・動ける所・最後の手)
const MARK = { sel: ['#19b9d8', 1], hover: ['#19b9d8', .95], last: ['#e2442f', .95], can: ['#17a4c4', .30], cap: ['#e2442f', .42], from: ['#e2442f', .16], able: ['#17a4c4', .20], chk: ['#d8261c', .5], win: ['#ffb31a', .95] };
const markGeo = new Map();
function cornerGeo(w, d, t, len, inset) { // 四隅の L 形
  const k = ['c', w, d, t, len, inset].join(); if (markGeo.has(k)) return markGeo.get(k);
  const s = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset), h = new THREE.Shape(); const P = [[x, z], [x - sx * len, z], [x - sx * len, z - sz * t], [x - sx * t, z - sz * t], [x - sx * t, z - sz * len], [x, z - sz * len]]; h.setFromPoints(P.map(([a, b]) => new THREE.Vector2(a, -b))); s.push(h); }
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.computeVertexNormals(); markGeo.set(k, g); return g;
}
function plateGeo(w, d, r) { const k = ['p', w, d, r].join(); if (markGeo.has(k)) return markGeo.get(k); const g = new THREE.ShapeGeometry(new THREE.Shape(rounded(rectPts(w, d), r, 5).map(([x, z]) => new THREE.Vector2(x, z)))); g.rotateX(-Math.PI / 2); markGeo.set(k, g); return g; }
function ringGeo(r0, r1) { const k = ['r', r0, r1].join(); if (markGeo.has(k)) return markGeo.get(k); const g = r0 ? new THREE.RingGeometry(r0, r1, 56) : new THREE.CircleGeometry(r1, 48); g.rotateX(-Math.PI / 2); markGeo.set(k, g); return g; }
const markMat = new Map();
const mmat = (c, o) => { const k = c + o; if (!markMat.has(k)) markMat.set(k, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); return markMat.get(k); };
const markKey = (m) => { const c = m.children[0]; return c && c.userData.mk ? [m.userData.mark, c.geometry.id, c.userData.mk, c.position.toArray().map((v) => v.toFixed(3))].join() : ''; };
/** 印の濃さ(0〜1)。材質は段ごとに 1 つずつ使い回す */
const tone = (m, q) => { const c = m.children[0], [col, o] = c.userData.mk; m.userData.q = q = Math.round(q * 6) / 6; c.material = mmat(col, q >= 1 ? o : +(o * q).toFixed(3)); };
/** kind: sel/hover/last = 角の印、can/cap/from/able = 面。shape: 'cell'(四角) | 'spot'(丸) */
export function mark(kind, at, { w = 1, d = 1, shape = 'cell', r = .3, color, op, thin = .16, ring = /^(sel|hover|last|win)$/.test(kind) } = {}) {
  const [c0, o0] = MARK[kind], c = color || c0, o = op ?? o0, k = Math.min(w, d), g = new THREE.Group(); let m;
  if (shape === 'spot') m = new THREE.Mesh(ring ? ringGeo(r * (1 - thin), r) : ringGeo(0, r), mmat(c, o));
  else if (ring) m = new THREE.Mesh(cornerGeo(w, d, k * .075, k * .26, k * (kind === 'hover' ? -.01 : .035)), mmat(c, o));
  else m = new THREE.Mesh(plateGeo(w * .93, d * .93, k * .05), mmat(c, o));
  m.renderOrder = kind === 'hover' ? 6 : 4; m.position.copy(at); g.add(m); g.userData.mark = kind; m.userData.mk = [c, o]; return g;
}

// ------------------------------------------------------------ 場面
/** def: { name, build(sc) … 場面を作る, light, view(o) → { pitch, yaw, fov, pts, lift } , cell(p, sc) → 押した所の名前, ink:[字, 薄い字] , bg } */
export class Table {
  constructor(def) {
    this.def = def; this.scene = new THREE.Scene(); this.scene.environment = env; this.pieces = new Map(); this.marks = new THREE.Group(); this.hover = null; this.btn = new Map(); this.nid = 1; this.busyTo = 0; this.state = null; this.badges = []; this.still = true;
    this.scene.add(this.marks); this.root = new THREE.Group(); this.scene.add(this.root);
    const L = Object.assign({ at: [-5.5, 11, -5], color: '#fff1da', key: 2.35, sky: '#fffaf2', ground: '#b99b74', fill: .55, env: .4, span: 9 }, def.light);
    const k = this.key = new THREE.DirectionalLight(L.color, L.key); k.position.set(...L.at); k.castShadow = true; { const m = phone() && def.phone ? (def.phone === true ? 1024 : def.phone) : 2048; k.shadow.mapSize.set(m, m); } const c = k.shadow.camera, s = L.span; Object.assign(c, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 40 }); k.shadow.bias = -.0004; k.shadow.normalBias = .018; k.shadow.radius = L.soft || 3.4; this.scene.add(k, k.target);
    this.scene.add(new THREE.HemisphereLight(L.sky, L.ground, L.fill)); this.envK = L.env; this.bg = def.bg || '#cbb999';
    def.build(this); this.applyEnv(this.scene);
  }
  applyEnv(o) { o.traverse((m) => { const a = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []; for (const x of a) if ('envMapIntensity' in x && !x.userData.env) { x.envMapIntensity *= this.envK; x.userData.env = 1; } }); }
  add(m) { this.root.add(m); return m; }
  /** 駒の下の、触れている所の濃い影 */
  blob(r, o = .5) { const m = new THREE.Mesh(ringSquare(), new THREE.MeshBasicMaterial({ map: blobTex, color: '#1d1208', transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.scale.set(Array.isArray(r) ? r[0] : r, 1, Array.isArray(r) ? r[1] : r); m.renderOrder = 2; m.userData.op = o; m.raycast = () => {}; return m; }
  /** 駒を 1 つ作る。g: 立体、key: 種類、cell: 押した時の名前、foot: 影の大きさ、into: 入れ物(盤と一緒に回す時) */
  piece(g, key, { foot = .9, floor = 0, blobOp = .5, into = this.root } = {}) {
    const p = { id: this.nid++, g, key, slot: null, cell: null, segs: [], floor, shadow: foot ? this.blob(foot, blobOp) : null }; g.userData.piece = p; this.applyEnv(g); into.add(g); if (p.shadow) into.add(p.shadow); this.pieces.set(p.id, p); return p;
  }
  drop(p) { p.g.removeFromParent(); if (p.shadow) { p.shadow.removeFromParent(); p.shadow.material.dispose(); } this.pieces.delete(p.id); p.gone = true; }
  put(p, pose) { p.segs = []; this.pose(p, pose); p.home = pose; }
  pose(p, o) { p.g.position.copy(o.p); p.g.quaternion.copy(o.q || Q0); const s = o.s ?? 1; p.g.scale.setScalar(s); if (o.floor != null) p.floor = o.floor; this.ground(p); }
  ground(p) { const b = p.shadow; if (!b) return; const h = Math.max(0, p.g.position.y - (p.floor + (p.rest || 0))); b.visible = p.g.visible; b.position.set(p.g.position.x, p.floor + .004, p.g.position.z); b.quaternion.setFromAxisAngle(Y, new THREE.Euler().setFromQuaternion(p.g.quaternion, 'YXZ').y); b.material.opacity = b.userData.op * Math.max(0, 1 - h * 1.7) * (p.fade ?? 1); }
  /** 動きを足す。to: 行き先の姿、dur: ミリ秒(速さは掛けておく)、hop: 途中で持ち上げる高さ、delay: 前の動きが終わってから待つ時間、turn: 途中の回し方 fn(t, q) */
  go(p, to, { dur = 340, delay = 0, hop = .5, ease = 'hand', turn = null, land = null, at = null, start = null } = {}) { const t = performance.now(), last = p.segs[p.segs.length - 1]; const t0 = (at != null ? at : last ? last.t1 : t) + delay; p.segs.push({ t0, t1: t0 + dur, dur, to, hop, ease, turn, land, start, from: null }); p.home = to; this.busyTo = Math.max(this.busyTo, t0 + dur); dirty(); return t0 + dur; }
  step(now) {
    let live = false;
    for (const p of this.pieces.values()) {
      while (p.segs.length) {
        const s = p.segs[0]; if (now < s.t0) { live = true; break; }
        if (!s.from) { s.from = { p: p.g.position.clone(), q: p.g.quaternion.clone(), s: p.g.scale.x }; if (s.start) s.start(p); }
        const t = s.dur > 0 ? clamp((now - s.t0) / s.dur, 0, 1) : 1; this.pose1(p, s, t);
        if (t >= 1) { p.segs.shift(); if (s.to.floor != null) p.floor = s.to.floor; this.ground(p); if (s.land) s.land(p); if (p.gone) break; } else { live = true; break; }
      }
    }
    return live;
  }
  pose1(p, s, t) {
    const a = s.from, b = s.to, g = p.g; let h, up;
    if (typeof s.ease === 'function') { s.ease(t, p, a, b); this.ground(p); return; }
    if (s.ease === 'hand') { h = ss(.04, .9, t); h = h * .55 + (1 - Math.pow(1 - ss(0, .96, t), 1.6)) * .45; up = ss(0, .3, t) * (1 - Math.pow(ss(.62, 1, t), 1.5)); }       // つまんで運び、最後は指を離して置く
    else if (s.ease === 'fly') { h = ss(0, 1, t); up = Math.sin(Math.PI * Math.pow(t, .9)); }
    else if (s.ease === 'drop') { h = 1; up = 0; const k = t < .62 ? 1 - Math.pow(t / .62, 2) : Math.sin((t - .62) / .38 * Math.PI) * .07; g.position.copy(b.p); g.position.y += k * s.hop; g.quaternion.copy(b.q || Q0); g.scale.setScalar(b.s ?? 1); this.ground(p); return; }
    else { h = ss(0, 1, t); up = Math.sin(Math.PI * t); }
    g.position.lerpVectors(a.p, b.p, h); g.position.y = a.p.y + (b.p.y - a.p.y) * h + up * s.hop; g.quaternion.slerpQuaternions(a.q, b.q || Q0, h); if (s.turn) s.turn(t, g, a, b); g.scale.setScalar(a.s + ((b.s ?? 1) - a.s) * h);
    // 影の落ちる面は、行き先が半分を過ぎたら入れ替える
    if (b.floor != null && t > .5) p.floor = b.floor; this.ground(p);
  }
  /** 途中の動きを全部終わらせる(次の手が来た・設定で動きを止めている) */
  finish() { let n = 0; for (const p of [...this.pieces.values()]) { while (p.segs.length) { const s = p.segs.shift(); n++; if (typeof s.ease === 'function') { if (!s.from) s.from = { p: p.g.position.clone(), q: p.g.quaternion.clone(), s: p.g.scale.x }; s.ease(1, p, s.from, s.to); } this.pose(p, s.to); if (s.land) s.land(p); if (p.gone) break; } } this.busyTo = 0; return n; }
  /** 印を置く。after = この時刻まで、次の人の印(置ける所・選べる駒)を出さない(前の手の動きの途中に出すと、石と重なって見える) */
  setMarks(list, after = 0) {
    const now = performance.now(), late = after > now, soft = !/\b(reduce|lite)\b/.test(document.documentElement.className), was = new Map(); this.lateAt = late ? after : 0;
    // 前と同じ印はそのまま、無くなった印は薄れさせ、新しい印はふわっと出す(1 コマで付いたり消えたりしないように)
    for (const m of [...this.marks.children]) { if (list.includes(m)) continue; const k = markKey(m); if (!soft || !k || !m.visible || m.userData.fo) this.marks.remove(m); else if (!was.has(k)) was.set(k, m); else this.marks.remove(m); }
    for (const m of list) {
      const k = markKey(m), o = k && was.get(k), nu = m.parent !== this.marks; if (nu) this.marks.add(m);
      if (late && /^(can|cap|able)$/.test(m.userData.mark)) { m.visible = false; m.userData.late = 1; } else if (o) { this.marks.remove(o); was.delete(k); } else if (nu && soft && k) { m.userData.fa = now; tone(m, 0); }
    }
    for (const m of was.values()) { m.userData.fo = now; delete m.userData.fa; } this.fading = true; dirty();
  }
  showLate(now) { if (!this.lateAt) return false; if (now < this.lateAt) return true; this.lateAt = 0; for (const m of this.marks.children) if (m.userData.late) { m.visible = true; m.userData.late = 0; if (markKey(m)) { m.userData.fa = now; tone(m, 0); this.fading = true; } } return false; }
  /** 印の濃さを進める。まだ途中なら true */
  fadeMarks(now) {
    if (!this.fading) return false; let on = false;
    for (const m of [...this.marks.children]) { const u = m.userData; if (u.fa) { const q = clamp((now - u.fa) / 130, 0, 1); tone(m, q); if (q < 1) on = true; else delete u.fa; } else if (u.fo) { const q = 1 - (now - u.fo) / 120; if (q <= 0) this.marks.remove(m); else { tone(m, q); on = true; } } }
    return (this.fading = on);
  }
}
let rsq = null; const ringSquare = () => rsq || (rsq = flat(1, 1));

// ------------------------------------------------------------ カメラ合わせ
function regionOf() {
  const el = document.querySelector('#boardwrap .t3view'); if (!el || !stageEl) return null;
  const s = stageEl.getBoundingClientRect(), r = el.getBoundingClientRect(), z = s.width / stageEl.offsetWidth || 1; if (!r.width || !r.height) return null;
  return { x: (r.left - s.left) / z, y: (r.top - s.top) / z, w: r.width / z, h: r.height / z, W: stageEl.offsetWidth, H: stageEl.offsetHeight, z };
}
// 画面の向き(縦・横・横持ちのスマホ)が変わったら、駒の置き場も変わるので描き直す
let turnT = 0; const shapeNow = () => { const w = document.querySelector('#boardwrap'); const land = !!document.querySelector('.play-screen.mp-h'); return !w || !w.clientHeight ? '' : land ? 'hm' : w.clientWidth / w.clientHeight < 1.12 ? 'v' : 'h'; };
function turned() { if (!cur || !cur.A || shapeNow() === cur.shape) return; let wait = false; try { wait = busy || performance.now() < animUntil; } catch (e) { } if (wait || dragging) { turnT = setTimeout(turned, 200); return; } cur.A.redraw(); }
let lastFit = '';
/** 画面の画素とちょうど同じ細かさになる倍率。g.z = 「文字と部品の大きさ」(body の zoom)で広がる分 */
const sharp = (g) => Math.min(devicePixelRatio || 1, 2) * (g.z || 1) * (window.__t3px || 1);
/** 今の段で描く倍率。still = 止まっている間(動きが無いので、遅い機械でも本来の細かさで描く) */
function ratio(g, still) { const L = lvs()[lv], light = lite(), px = light ? 1.1e6 : still ? L.still : L.px; return Math.min(light ? 1 : sharp(g), Math.sqrt(px / (g.W * g.H))); }
/** 動きが始まったら軽い細かさへ、止まったら本来の細かさへ(段が 0 の機械は、いつも本来の細かさなので切り替わらない) */
let stillT = 0;
function setStill(on) {
  clearTimeout(stillT); stillT = 0; if (!cur || !cur.region || !!cur.still === on) return; cur.still = on;
  const k = ratio(cur.region, on), ch = Math.abs(k - R.getPixelRatio()) >= .01;
  if (!ch && lvs()[lv].ao) return;
  if (ch) { R.setPixelRatio(k); R.setSize(cur.region.W, cur.region.H, false); }
  whole = true; cur.baseOk = false; cur.zSnap = null;
}
function rest(t) { if (t.still || stillT || lite()) return; stillT = setTimeout(() => { stillT = 0; if (cur !== t || !canvas.isConnected) return; setStill(true); if (whole) dirty(); }, 260); }
function layout(force) {
  if (!cur || !stageEl) return; const g = regionOf(); if (!g || g.w < 20 || g.h < 20) return;
  const v = cur.def.view({ w: g.w, h: g.h, a: g.w / g.h, mob: !!stageEl.closest('.mp'), sc: cur, port: cur.port, W: g.W, H: g.H }), key = [g.x, g.y, g.w, g.h, g.W, g.H, v.key || '', cur.port ? 1 : 0, cur.def.name, Math.round(sharp(g) * 100)].map((q) => (typeof q === 'number' ? Math.round(q * 2) : q)).join();
  if (!force && key === lastFit) return; lastFit = key; redraw();
  R.setPixelRatio(ratio(g, cur.still)); R.setSize(g.W, g.H, false);
  const pitch = v.pitch ?? 1.05, yw = v.yaw || 0, dir = V(Math.sin(yw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yw) * Math.cos(pitch)), pts = v.pts.map((p) => V(...p)), c = V(0, 0, 0); pts.forEach((p) => c.add(p)); c.divideScalar(pts.length);
  camera.fov = v.fov || 24; camera.aspect = g.w / g.h; camera.near = 1; camera.far = 300; camera.clearViewOffset();
  let d = 20; const pad = v.pad || [.0, .0, .0, .0], q = V(0, 0, 0), up = V(0, 0, 0), rt = V(0, 0, 0);
  for (let it = 0; it < 26; it++) {
    camera.position.copy(c).addScaledVector(dir, d); camera.up.set(0, 1, 0); camera.lookAt(c); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { q.copy(p).project(camera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    // pad = 上・右・下・左の余白(枠の大きさに対する割合)
    const bx0 = -1 + pad[3] * 2, bx1 = 1 - pad[1] * 2, by0 = -1 + pad[2] * 2, by1 = 1 - pad[0] * 2, s = Math.max((x1 - x0) / (bx1 - bx0), (y1 - y0) / (by1 - by0));
    const hh = Math.tan(camera.fov * Math.PI / 360) * d, hw = hh * camera.aspect; rt.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    c.addScaledVector(rt, ((x0 + x1) / 2 - (bx0 + bx1) / 2) * hw * .95).addScaledVector(up, ((y0 + y1) / 2 - (by0 + by1) / 2) * hh * .95); d *= 1 + (s - 1) * .95;
  }
  camera.near = Math.max(.5, d - 30); camera.far = d + 80; camera.position.copy(c).addScaledVector(dir, d); camera.lookAt(c); cur.region = g;
  // 卓の板: 1 枚の絵が、画面の幅と同じくらいになるように(盤の大きさの単位は場面ごとに違うので、ここでそろえる)
  if (cur.desk) { const px = Math.min(1250, Math.max(g.W, g.H) * 1.08) * cur.desk.s, r = cur.desk.w / (px * 2 * Math.tan(camera.fov * Math.PI / 360) * d / g.h); for (const t of cur.desk.maps) t.repeat.set(r, r); }
  clearPreview(); cur.baseOk = false; cur.baseDirty = false; cur.zSnap = null;
  cur.zGoal = cur.zPending = null; cur.zFast = false; clearTimeout(cur.zSettle); cur.zSettle = 0;
  lens(false); place();
}
function ensureBase() {
  if (!baseCanvas) { baseCanvas = document.createElement('canvas'); baseCanvas.className = 't3base'; baseCanvas.setAttribute('aria-hidden', 'true'); baseCtx = baseCanvas.getContext('2d'); }
  if (stageEl && baseCanvas.parentElement !== stageEl) stageEl.prepend(baseCanvas);
  return baseCanvas;
}
function clearPreview() {
  if (canvas) { canvas.style.transform = ''; canvas.style.visibility = ''; }
  if (baseCanvas) { baseCanvas.style.display = 'none'; baseCanvas.style.transform = ''; }
  if (stageEl) stageEl.classList.remove('t3zlive');
}
function snapBase(t) {
  if (!t.def.zoom || !canvas || !canvas.width || !canvas.height) return;
  const bc = ensureBase();
  if (bc.width !== canvas.width || bc.height !== canvas.height) { bc.width = canvas.width; bc.height = canvas.height; }
  baseCtx.drawImage(canvas, 0, 0); t.baseOk = true; t.baseDirty = false;
}
function previewZoom(t) {
  const g = t.region, z = t.lens || { k: 1, x: 0, y: 0 }, z0 = t.zSnap;
  if (!g || !z0) return false;
  const s = z.k / z0.k, tx = g.x * (1 - s) + s * z0.x - z.x, ty = g.y * (1 - s) + s * z0.y - z.y;
  const covers = tx <= .5 && ty <= .5 && tx + s * g.W >= g.W - .5 && ty + s * g.H >= g.H - .5;
  if (covers) {
    if (baseCanvas) { baseCanvas.style.display = 'none'; baseCanvas.style.transform = ''; }
    canvas.style.visibility = '';
    canvas.style.transform = Math.abs(s - 1) < 1e-4 && Math.abs(tx) < .05 && Math.abs(ty) < .05 ? '' : `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${s.toFixed(5)})`;
    if (stageEl) stageEl.classList.add('t3zlive');
    return true;
  }
  if (t.baseOk && !t.baseDirty) {
    const bs = z.k, btx = g.x * (1 - bs) - z.x, bty = g.y * (1 - bs) - z.y, bc = ensureBase();
    bc.style.display = 'block';
    bc.style.transform = Math.abs(bs - 1) < 1e-4 && Math.abs(btx) < .05 && Math.abs(bty) < .05 ? '' : `translate3d(${btx.toFixed(2)}px,${bty.toFixed(2)}px,0) scale(${bs.toFixed(5)})`;
    canvas.style.visibility = 'hidden'; canvas.style.transform = '';
    if (stageEl) stageEl.classList.add('t3zlive');
    return true;
  }
  return false;
}
/** 拡大(def.zoom = いちばん大きい倍率。無い場面はいつも 1 倍)。z = { k: 倍率, x, y: 拡大した絵の中の、枠の左上 } */
function clampLens(t, k, x, y) {
  const g = t.region; k = clamp(k, 1, t.def.zoom);
  if (k < 1.015) return { k: 1, x: 0, y: 0 };
  return { k, x: clamp(x, 0, g.w * (k - 1)), y: clamp(y, 0, g.h * (k - 1)) };
}
function lens(isZoom = false) {
  if (isZoom) camDirty = true; else whole = true;
  const g = cur.region, z = cur.lens || { k: 1, x: 0, y: 0 };
  if (z.k <= 1.001) { z.k = 1; z.x = 0; z.y = 0; } else { z.x = clamp(z.x, 0, g.w * (z.k - 1)); z.y = clamp(z.y, 0, g.h * (z.k - 1)); }
  camera.setViewOffset(g.w * z.k, g.h * z.k, z.x - g.x, z.y - g.y, g.W, g.H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  if (stageEl) stageEl.classList.toggle('t3zoom', z.k > 1.01);
  if (cur.def.moved && cur.lens) cur.def.moved();
}
function markZoomLive(t) {
  t.zFast = true; clearTimeout(t.zSettle);
  t.zSettle = setTimeout(() => {
    t.zSettle = 0; if (!t.zFast) return;
    if (t.zGrab || t.zGoal) { markZoomLive(t); return; }
    t.zFast = false; if (cur === t) { camDirty = true; dirty(); }
  }, 95);
}
function stepZoom(t, now) {
  if (!t.def.zoom || !t.region) return false;
  if (t.zPending) {
    const p = t.zPending; t.zPending = null;
    t.lens = clampLens(t, p.k, p.x, p.y); t.zLast = 0;
    lens(true); place(); return false;
  }
  if (!t.zGoal) return false;
  const z = t.lens || (t.lens = { k: 1, x: 0, y: 0 }), g = t.zGoal;
  const dt = t.zLast ? Math.min(.05, Math.max(.004, (now - t.zLast) / 1000)) : 1 / 60; t.zLast = now;
  const a = 1 - Math.exp(-dt * 18);
  z.k += (g.k - z.k) * a; z.x += (g.x - z.x) * a; z.y += (g.y - z.y) * a;
  const done = Math.abs(z.k - g.k) < .0015 && Math.abs(z.x - g.x) < .25 && Math.abs(z.y - g.y) < .25;
  if (done) {
    Object.assign(z, clampLens(t, g.k, g.x, g.y)); t.zGoal = null; t.zLast = 0;
    lens(true); place(); markZoomLive(t); return false;
  }
  lens(true); place(); return true;
}
/** ホイール・2 本指で拡大、ドラッグ・1 本指で動かす(拡大している時) */
function zooming(root, t, moved) {
  root.style.touchAction = 'none'; const pts = new Map(); let base = null, pan = null;
  const mid2 = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  const local = (x, y) => { const r = stageEl.getBoundingClientRect(), u = r.width / stageEl.offsetWidth || 1; return [(x - r.left) / u - t.region.x, (y - r.top) / u - t.region.y, u]; };
  const curLens = () => t.zPending || t.lens || { k: 1, x: 0, y: 0 };
  root.onwheel = (e) => {
    if (e.target.closest('[data-noz]') || !t.region) return; e.preventDefault();
    let dy = e.deltaY; if (e.deltaMode === 1) dy *= 24; else if (e.deltaMode === 2) dy *= 240;
    const s = t.zGoal || curLens(), [mx, my] = local(e.clientX, e.clientY);
    const inst = e.ctrlKey || (typeof S !== 'undefined' && S.set && S.set.reduce);
    const k = clamp(s.k * Math.exp(-clamp(dy, -240, 240) * (e.ctrlKey ? .008 : .0017)), 1, t.def.zoom), q = k / s.k;
    const target = clampLens(t, k, (mx + s.x) * q - mx, (my + s.y) * q - my);
    if (inst) { t.zGoal = null; t.zPending = target; } else { t.zPending = null; t.zGoal = target; }
    markZoomLive(t); dirty();
  };
  root.addEventListener('pointerdown', (e) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('[data-noz]') || !t.region) return;
    t.zGoal = null; t.zLast = 0; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const z = curLens();
    if (pts.size === 2) { const m = mid2(), [mx, my] = local(m.x, m.y); base = { k: z.k, x: z.x, y: z.y, d: m.d, mx, my }; pan = null; t.zGrab = true; moved(); }
    else if (pts.size === 1) pan = { x: e.clientX, y: e.clientY, zx: z.x, zy: z.y, k: z.k, on: false };
    if (pts.size > 1 && pts.live) return; pts.live = true;
    const mv = (ev) => {
      if (!pts.has(ev.pointerId) || !root.isConnected) return; pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (base && pts.size === 2) {
        const m = mid2(), [mx, my] = local(m.x, m.y), k = clamp(base.k * m.d / base.d, 1, t.def.zoom), q = k / base.k;
        t.zGrab = true; t.zPending = clampLens(t, k, (base.mx + base.x) * q - mx, (base.my + base.y) * q - my);
        markZoomLive(t); dirty(); ev.preventDefault(); return;
      }
      if (pan && !dragging && pan.k > 1.01) {
        const u = local(0, 0)[2], dx = (ev.clientX - pan.x) / u, dy = (ev.clientY - pan.y) / u;
        if (!pan.on && Math.hypot(dx, dy) < 6) return;
        pan.on = true; t.zGrab = true; moved(); root.style.cursor = 'grabbing';
        t.zPending = clampLens(t, pan.k, pan.zx - dx, pan.zy - dy);
        markZoomLive(t); dirty(); ev.preventDefault();
      }
    };
    const up = (ev) => {
      pts.delete(ev.pointerId); if (pts.size < 2) base = null;
      if (pts.size) { pan = null; return; }
      pts.live = false; pan = null; t.zGrab = false; root.style.cursor = '';
      if (t.zFast) markZoomLive(t);
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    };
    addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}
/** 世界の点 → #boardwrap .t3view の中の位置(割合) */
const pv = new THREE.Vector3();
export function toRegion(p) { const g = cur.region; pv.copy(p).project(camera); const x = (pv.x + 1) / 2 * g.W, y = (1 - pv.y) / 2 * g.H; return [(x - g.x) / g.w, (y - g.y) / g.h]; }
/** 画面の点 → 高さ y の面の上の世界の点 */
const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), pl = new THREE.Plane();
function aim(cx, cy) { const r = stageEl.getBoundingClientRect(); nd.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2); ray.setFromCamera(nd, camera); return ray; }
export function onPlane(cx, cy, y) { aim(cx, cy); pl.set(Y, -y); const o = new THREE.Vector3(); return ray.ray.intersectPlane(pl, o); }
/** 画面の要素の真ん中 → カメラから見てその方向の、高さ y の世界の点(スマホの札の中の持ち駒へ飛ばす時) */
export function atElement(el, y) { const r = el.getBoundingClientRect(); return onPlane(r.left + r.width / 2, r.top + r.height / 2, y); }
/** ある高さで 1 の長さが画面で何 px か */
export function pxAt(p) { const a = p.clone().project(camera), rt = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), b = p.clone().add(rt).project(camera); return (b.x - a.x) / 2 * cur.region.W; }

// 透明なボタンを、投影した位置へ
function place() {
  const root = document.querySelector('#boardwrap .t3view'); if (!root || !cur || !cur.region) return;
  root.querySelectorAll('[data-bx]').forEach((e) => {
    const [x, y, z, w, d, h = 0] = e.dataset.bx.split(',').map(Number); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const a of [-.5, .5]) for (const b of [-.5, .5]) for (const c of h ? [0, h] : [0]) { const [px, py] = toRegion(pv2.set(x + a * w, y + c, z + b * d)); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    e.style.cssText = `left:${(x0 * 100).toFixed(3)}%;top:${(y0 * 100).toFixed(3)}%;width:${((x1 - x0) * 100).toFixed(3)}%;height:${((y1 - y0) * 100).toFixed(3)}%`;
  });
  root.querySelectorAll('[data-at]').forEach((e) => { const [x, y, z] = e.dataset.at.split(',').map(Number); let [px, py] = toRegion(pv2.set(x, y, z)); if (e.dataset.al) { const [v, a, b, c] = e.dataset.al.split(',').map(Number), q = toRegion(pv2.set(a, b, c)); if (v) py = q[1]; else px = q[0]; } /* al = 画面の上で、縦か横をそろえる相手 */ e.style.left = (px * 100).toFixed(3) + '%'; e.style.top = (py * 100).toFixed(3) + '%'; });
  if (cur.def.placed) cur.def.placed(cur, root);
}
const pv2 = new THREE.Vector3();
/** 押す所。attr = 'data-i="3"'、box = [x, y, z, 幅, 奥行き, 高さ] */
export const hit = (attr, box, on, label) => `<button class="t3b" ${attr} data-bx="${box.map((v) => +v.toFixed(3)).join()}" ${on ? '' : 'disabled'} aria-label="${label || ''}"></button>`;
export const badge = (n, at, cls = '') => `<b class="t3n ${cls}" data-at="${at.map((v) => +v.toFixed(3)).join()}">${n}</b>`;

// ------------------------------------------------------------ 1 コマ
const fsz = new THREE.Vector2();
function frame() {
  raf = 0; if (!cur || !canvas.isConnected || !cur.ok) return; const now = performance.now(), zLive = stepZoom(cur, now), live = cur.step(now) | cur.showLate(now), ex = cur.def.tick ? cur.def.tick(cur, now) : false, fx = cur.fx ? cur.fx(now) : false, mk = cur.fadeMarks(now), L = lvs()[lv], light = lite();
  need = false; if ((live || ex || fx || dragging || cur.zFast) && !fineOn(cur)) setStill(false); if (cur.def.before) cur.def.before(R, cur, camera, light); const w = whole, cm = camDirty; whole = false; camDirty = false;
  const fast = !w && !!cur.zFast, anim = !!(live || ex || fx || dragging), ao = !light && (L.ao || !!cur.still);
  let drew = false, fm = false;
  if (cur.def.zoom && fast && !anim) {
    if (!previewZoom(cur)) {
      const g = cur.region, z = cur.lens || { k: 1, x: 0, y: 0 }, k = R.getPixelRatio(), ms = light ? 2 : samples(L, k);
      clearPreview();
      camera.setViewOffset(g.w, g.h, -g.x, -g.y, g.W, g.H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      draw(R, cur, camera, { whole: false, camOnly: true, lite: light, ao, fast: false, samples: ms });
      snapBase(cur); cur.zSnap = { k: 1, x: 0, y: 0 };
      camera.setViewOffset(g.w * z.k, g.h * z.k, z.x - g.x, z.y - g.y, g.W, g.H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      previewZoom(cur);
    }
  } else {
    clearPreview();
    const k = R.getPixelRatio(), ms = light ? 2 : samples(L, k);
    // 重ね描き(def.fine の場面だけ): 取っておいた絵で描けるコマは、ふつうの描き方をしない
    if (w || cm) fineReset(cur); let fr = null;
    if (cur.def.fine && !light && !w && !cm) { R.getDrawingBufferSize(fsz); fr = fine(R, cur, camera, { W: fsz.x, H: fsz.y, now, samples: ms, lv, phone: small(), quiet: !anim, still: cur.still || lvs()[lv].px === lvs()[lv].still, drag: !!dragging }); if (fr) { fm = fr.more; if (!fr.old) drew = fr.drew; } else if (cur.fnWas) whole = true; }
    const was = cur.fnWas; cur.fnWas = fineOn(cur);
    if (!cur.fnWas) drew = draw(R, cur, camera, { whole: w || whole || (was && !cur.fnWas), camOnly: cm && !w, lite: light, ao, fast, samples: ms }); whole = false;
    if (cur.def.fine && !light && !fr && !anim && !cur.fineNo) { clearTimeout(cur.fnT); const t = cur; cur.fnT = setTimeout(() => { if (cur === t) dirty(); }, 320); }
    if (cur.def.zoom && drew) {
      const z = cur.lens || { k: 1, x: 0, y: 0 };
      cur.zSnap = { k: z.k, x: z.x, y: z.y };
      if (z.k <= 1.001) snapBase(cur);
      else if (stat.moved > 0) cur.baseDirty = true;
    }
  }
  const more = zLive || live || need || ex || fx || dragging; if (!more && !cur.zFast && !cur.fnWas) rest(cur); pace(now, more, drew && !w && !cm); if (more || fm || probe || mk) raf = requestAnimationFrame(frame);
}
// ---- 機械に合わせる: 動きの間のコマの間かくを測り、遅ければ、動きが終わった後に細かさを 1 段下げる。下げた段は、その機械で 3 日覚えておく(その時だけ混んでいたかもしれないので、3 日たったら 1 段上げて試す)
// 段 0 は、4K でも画面の画素とちょうど同じ細かさ。下げるのは動いている間だけで、止まれば still の細かさで描き直す
const LV = [{ px: 9e6, still: 9e6, ms: 4, ao: true }, { px: 3.8e6, still: 9e6, ms: 4, ao: true }, { px: 2.2e6, still: 9e6, ms: 2, ao: true }, { px: 1.4e6, still: 6e6, ms: 2, ao: true }, { px: .9e6, still: 2.6e6, ms: 2, ao: false }], KEY = 'asobi-t3lv3';
// スマホ用。画面全体でも 130 万画素ほどしか無く、上の表では 3 段下げても細かさが変わらないので、初めから動きの間だけ細かさを下げる
const LVM = [{ px: .8e6, still: 9e6, ms: 2, ao: true }, { px: .6e6, still: 9e6, ms: 2, ao: true }, { px: .5e6, still: 1e6, ms: 2, ao: false }, { px: .42e6, still: .8e6, ms: 2, ao: false }, { px: .33e6, still: .8e6, ms: 2, ao: false }];
// 重ね描き(fine)をしない盤は、動くたびに全体を描き直して引っかからないように、遅い機械でだけ細かさを下げる
const LVN = [{ px: 9e6, still: 9e6, ms: 2, ao: true }, LVM[0], LVM[1], LVM[2], LVM[4]];
const small = () => !!(cur && cur.def.phone && phone()), lvs = () => (small() ? (cur.def.fine ? LVM : LVN) : LV);
const samples = (L, k) => (stageEl && stageEl.closest('.mp') && k >= 1.45 ? Math.min(L.ms, 2) : L.ms);
let lv = 0, last = 0, probe = 0, wasMore = false; const keep = () => { if (window.__DEMO__) return; try { localStorage.setItem(KEY, lv + ' ' + Date.now()); } catch (e) { } };
if (!window.__DEMO__) { try { localStorage.removeItem('asobi-t3lv'); localStorage.removeItem('asobi-t3lv2'); const [v, at] = (localStorage.getItem(KEY) || '').split(' '); lv = clamp(+v || 0, 0, LV.length - 1); if (lv && Date.now() - (+at || 0) > 2592e5) { lv--; keep(); } } catch (e) { } }
const gaps = [], idle = [], mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
function pace(now, more, drew) {
  const d = now - last, prevMore = wasMore; last = now; wasMore = !!more; if (window.__t3fix) return;
  if (probe) { // 何も描かないコマの間かくと比べる(電池の節約などで、もともと 1 秒 30 コマの画面もある)
    if (drew || more) { probe = 0; idle.length = 0; return; } if (d < 200) idle.push(d); if (--probe) return;
    const a = mid(gaps), b = mid(idle) || 16.7; gaps.length = idle.length = 0;
    if (a > b * 1.65 && lv < LV.length - 1) { lv++; keep(); layout(true); } return;
  }
  if (prevMore && more && drew && d < 200) { gaps.push(d); if (gaps.length > 60) gaps.shift(); }
  if (!more && gaps.length >= 30 && !lite() && lv < LV.length - 1 && mid(gaps) > 28) probe = 12;
}
/** 場面を画面に出す。html = 押す所、onTap = 今までの 2D の盤と同じ形 */
let cache = new Map();
export function show(def, A) {
  if (!boot()) return null;
  let t = cache.get(def.name); if (!t) { for (const o of cache.values()) disposeTable(o); cache.clear(); t = new Table(def); cache.set(def.name, t); } if (!t.ok) prime(t);
  const st = document.querySelector('.stage'); if (!st) return null;
  if (stageEl !== st || canvas.parentElement !== st) { if (stageEl) ro.disconnect(); stageEl = st; st.prepend(canvas); st.classList.add('t3on'); ro.observe(st); lastFit = ''; }
  if (st.dataset.t3 !== def.name) { st.dataset.t3 = def.name; const [a, b] = def.ink || ['#2b2118', '#5b4a37']; st.style.setProperty('--t3ink', a); st.style.setProperty('--t3sub', b); st.style.setProperty('--t3bg', def.bg || '#54392a'); }
  if (cur !== t) { clearPreview(); cur = t; t.baseOk = false; t.zSnap = null; lastFit = ''; whole = true; camDirty = false; wasMore = false; probe = 0; gaps.length = idle.length = 0; R.setClearColor(t.bg); }
  const w = document.querySelector('#boardwrap'); t.port = shapeNow() === 'v'; // 縦長の画面(取った駒は盤の上下へ)
  t.shape = shapeNow();
  return t;
}
export function board(t, A, html, onTap, o = {}) {
  const inner = `<div class="t3view" data-t3b="${t.def.name}">${html}</div>`;
  A.board(o.wrap ? o.wrap(inner) : inner, (d, el) => onTap(d, el)); const root = document.querySelector('#boardwrap .t3view'); if (!root) { dirty(); return; }
  t.btns = new Map(); root.querySelectorAll('.t3b').forEach((e) => { const k = o.keyOf ? o.keyOf(e.dataset) : Object.keys(e.dataset).filter((q) => q !== 'bx').map((q) => q + e.dataset[q])[0]; t.btns.set(k, e); });
  t.A = A; t.drag = o.drag || null; clearTimeout(stillT); stillT = 0; layout(); place(); pointer(root, t); ro.observe(root); dirty();
}
export function relayout() { if (cur) layout(true); }
export function leave() {
  clearTimeout(stillT); stillT = 0; wasMore = false; probe = 0; gaps.length = idle.length = 0;
  if (raf) cancelAnimationFrame(raf); raf = 0; clearPreview(); if (ro) ro.disconnect(); if (canvas) canvas.remove(); if (baseCanvas) baseCanvas.remove(); if (stageEl) { stageEl.classList.remove('t3on'); delete stageEl.dataset.t3; } stageEl = null; cur = null; lastFit = ''; camDirty = false; for (const o of cache.values()) disposeTable(o); cache.clear();
}
export function destroy() {
  leave(); destroyFine();
  if (env) { try { env.dispose(); } catch (e) {} env = null; }
  if (blobTex) { try { blobTex.dispose(); } catch (e) {} blobTex = null; }
  if (R) { try { R.dispose(); R.forceContextLoss(); } catch (e) {} R = null; canvas = null; }
  baseCanvas = null; baseCtx = null;
}
function disposeTable(t) {
  clearTimeout(t.zSettle); t.zSettle = 0; t.zFast = false; t.zGrab = false; t.zGoal = t.zPending = null; t.baseOk = false; t.baseDirty = false; t.zSnap = null;
  t.disposed = true;
  if (cur === t) cur = null;
  const finishDispose = () => {
    if (t._disposedDone) return; t._disposedDone = true;
    dropCache(t); clearTimeout(t.fnT); if (t.def.fine) dropFine(t);
    t.scene.traverse((m) => { if (m.isInstancedMesh) m.dispose(); if (m.geometry && ![...models.values()].includes(m.geometry) && ![...markGeo.values()].includes(m.geometry) && m.geometry !== rsq) m.geometry.dispose(); if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (![...markMat.values()].includes(x)) { for (const k of ['map', 'alphaMap']) if (x[k] && x[k].isCanvasTexture && x[k] !== blobTex) x[k].dispose(); x.dispose(); } }); t.key.shadow.dispose();
  };
  if (t.priming && !t._primed) t.priming.finally(finishDispose);
  else finishDispose();
}
/** 素材の読み込みを待つ。def.need() が素材を頼む */
export async function ready(def) { if (!boot()) return false; if (def.need) def.need(); await loaded(); if (broken) return false; if (!cur && !cache.has(def.name)) { try { for (const o of cache.values()) disposeTable(o); cache.clear(); const t = new Table(def); cache.set(def.name, t); await prime(t); } catch (e) { console.warn('[table3d] 用意', e && e.message); } } return !broken; }
/** 場面の計算式(材質ごと)と絵を、動きが始まる前に機械へ渡しておく(動きの途中で用意すると、そこで画面が止まる)。用意ができるまで描かない */
function prime(t) {
  if (t.priming) return t.priming; const g = new THREE.Group(); for (const [k, o] of [['can', { shape: 'spot' }], ['last', {}], ['sel', {}], ['win', { shape: 'spot' }]]) g.add(mark(k, V(0, -99, 0), o)); g.add(t.blob(.01)); t.scene.traverse((m) => { if (m.isInstancedMesh) { const q = new THREE.Mesh(m.geometry, m.material); q.receiveShadow = m.receiveShadow; g.add(q); } }); /* たくさん並べた物は、1 個で動く時の分も */ t.scene.add(g);
  t.scene.traverse((m) => { for (const a of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) { one(a); for (const k of ['map', 'normalMap', 'bumpMap', 'alphaMap', 'roughnessMap']) if (a[k] && a[k].image && (a[k].image.complete ?? true)) R.initTexture(a[k]); } });
  const cap = new Promise((r) => setTimeout(r, 6000)); return t.priming = Promise.race([Promise.all([R.compileAsync(t.scene, camera), prep(R)]), cap]).catch(() => {}).then(() => { t._primed = true; g.removeFromParent(); if (t.disposed) return; t.ok = true; redraw(); });
}
/** ほかの準備(書体など)も、場面を作る前に待つ */
export const wait = (p) => { waits.push(p); };
/** 頼んだ絵・形がすべて読めるまで待つ(tools/build_board_art.cjs も使う) */
export const loaded = async () => { while (waits.length) await Promise.all(waits.splice(0)); };
export const current = () => cur;
/** 絵を、使う前に描く機械へ渡しておく */
export const upload = (tex) => { if (R) R.initTexture(tex); };

// ------------------------------------------------------------ マウス・指
let dragging = null;
function pick(t, cx, cy, ty) {
  aim(cx, cy); const list = []; for (const p of t.pieces.values()) if (p.cell && p.g.visible && p !== (dragging && dragging.p)) list.push(p.g);
  const h = ray.intersectObjects(list, true).find((q) => !q.object.userData.nopick); let pc = null; if (h) { let o = h.object; while (o && !o.userData.piece) o = o.parent; pc = o && o.userData.piece; }
  const fl = t.def.cell(ray.ray, t, onPlane, cx, cy), on = (k) => { const b = k != null && t.btns.get(k); return b && !b.disabled ? k : null; };
  let k = on(pc && pc.cell) || on(fl); if (!k && ty === 'touch') { let bd = 26; for (const [q, b] of t.btns) if (!b.disabled) { const r = b.getBoundingClientRect(), dx = Math.max(r.left - cx, 0, cx - r.right), dy = Math.max(r.top - cy, 0, cy - r.bottom), dd = Math.hypot(dx, dy); if (dd < bd) { bd = dd; k = q; } } }
  return { key: k, piece: pc, floor: fl };
}
function hoverTo(t, k) {
  if (t.hk === k) return; t.hk = k; if (t.hover) { t.hover.removeFromParent(); t.hover = null; } if (k && t.def.hover) { const m = t.def.hover(k, t); if (m) { t.hover = m; t.scene.add(m); } } dirty();
}
function pointer(root, t) {
  const off = () => { try { return busy || cutOn() || (online && isMySeatAutoCpu()); } catch (e) { return false; } }, shut = () => { if (!t.def.free) return off(); try { return cutOn(); } catch (e) { return false; } }; // free = 相手の番や動きの間も、床(マス)を指せる・押せる
  t.hk = null; if (t.hover) { t.hover.removeFromParent(); t.hover = null; }
  let skip = false; root.style.touchAction = t.drag ? 'none' : '';   // 指で駒を運べるように(そうしないと、動かした所で画面のスクロールとみなされて止まる)
  root.onclick = (e) => { if (e.target !== root) return; e.stopPropagation(); if (skip) { skip = false; return; } if (shut() || t.def.noTap) return; const r = pick(t, e.clientX, e.clientY, e.pointerType || t.lastType); const b = r.key && t.btns.get(r.key); if (b) b.click(); else if (t.def.tap) t.def.tap(r.floor, t); else if (t.A.sel && t.def.cancel) t.def.cancel(t); };
  if (t.def.zoom) zooming(root, t, () => { skip = true; });
  root.onpointermove = (e) => { t.lastType = e.pointerType; if (e.pointerType !== 'mouse' || dragging) return; t.mouse = [e.clientX, e.clientY]; over(); };
  const over = () => { const r = shut() ? { key: null } : pick(t, t.mouse[0], t.mouse[1]); root.style.cursor = r.key || (t.def.tap && r.floor) ? 'pointer' : ''; hoverTo(t, r.key || (t.def.free ? r.floor : null)); };
  root.onpointerleave = () => { t.mouse = null; hoverTo(t, null); }; if (t.def.free && t.mouse && !dragging) over(); // 盤を作り直しても、指している所の枠は残す
  // キーボード・パッドで選んでいる所にも同じ印
  root.addEventListener('focusin', (e) => { const b = e.target.closest('.t3b'); if (b && b.matches(':focus-visible')) for (const [k, x] of t.btns) if (x === b) hoverTo(t, k); });
  root.onpointerdown = (e) => {
    t.lastType = e.pointerType; if (!t.def.zoom || e.isPrimary) skip = false; const D = t.drag; if (!D || e.button !== 0 || off() || S.set.drag === 'クリック') return; const r = pick(t, e.clientX, e.clientY, e.pointerType), from = r.key; if (!from || !D.can(from)) return;
    const p = [...t.pieces.values()].filter((q) => q.cell === from).pop(); if (!p) return; const sx = e.clientX, sy = e.clientY, id = e.pointerId; let live = null;
    const mv = (ev) => {
      if (ev.pointerId !== id) return; if (!live) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 7) return; const q = p.g.position.clone(), a = onPlane(sx, sy, q.y) || q; live = { p, home: p.home || { p: q, q: p.g.quaternion.clone() }, off: q.clone().sub(a).setY(0), y: q.y + (D.lift || .4), grip: D.grip ? D.grip(e.pointerType) : V(0, 0, 0) }; dragging = live; p.segs = []; if (D.start) D.start(from, p); }
      const a = onPlane(ev.clientX, ev.clientY, live.y); if (a) { p.g.position.set(a.x + live.off.x * .4 + live.grip.x, live.y, a.z + live.off.z * .4 + live.grip.z); t.ground(p); } const r2 = pick(t, ev.clientX, ev.clientY); const cell = D.cellAt ? D.cellAt(p.g.position, t) : null, k = [r2.floor, r2.key, cell].find((c) => c != null && c !== from && D.ok(from, c)); hoverTo(t, k || null); live.over = k; dirty(); ev.preventDefault();
    };
    const up = (ev) => {
      if (ev.pointerId !== id) return; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (!live) return; const L = live; dragging = null; skip = true; setTimeout(() => { skip = false; }, 0); hoverTo(t, null);
      if (ev.type !== 'pointercancel' && L.over && D.drop(from, L.over, p)) return; t.go(p, L.home, { dur: 200, hop: 0, ease: 'plain' }); if (D.cancel) D.cancel(from);
    };
    addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
}

// ------------------------------------------------------------ 前の盤との違いを、動きにする
/** want: Map(置き場の名前 → { key, pose, cell, make() })。plan(ctx): 1 手の動きを決める所。余った違いは、短くすべらせるか、置き直す */
export function sync(t, want, { fresh, plan, speed = 1, reduce = false, glide = true } = {}) {
  t.finish(); const at = new Map(); for (const p of t.pieces.values()) if (p.slot != null) at.set(p.slot, p);
  const left = new Set(), miss = []; for (const [slot, w] of want) { const p = at.get(slot); if (p && p.key === w.key) { p.cell = w.cell; p.home = w.pose; at.delete(slot); if (!same(p, w.pose)) { if (reduce || !fresh) t.put(p, w.pose); else t.go(p, w.pose, { dur: 260 * speed, hop: 0, ease: 'plain' }); } } else miss.push([slot, w]); }
  for (const p of at.values()) left.add(p);
  const ctx = {
    left, miss, take(slot) { for (const p of left) if (p.slot === slot) { left.delete(p); return p; } return null; }, need(slot) { const i = miss.findIndex((m) => m[0] === slot); return i < 0 ? null : miss.splice(i, 1)[0][1]; }, adopt(p, slot, w) { p.slot = slot; p.key = w.key; p.cell = w.cell; p.home = w.pose; return p; },
    make(slot, w) { const p = w.make(); p.slot = slot; p.key = w.key; p.cell = w.cell; t.put(p, w.pose); return p; },
  };
  if (fresh && !reduce && plan) plan(ctx);
  // 残り: 同じ種類の駒があれば、そこから動かす(待った・続きから)
  const small = fresh && !reduce && glide && miss.length <= 14;
  for (const [slot, w] of miss.splice(0)) {
    let p = null; for (const q of left) if (q.key === w.key || (w.alt && w.alt(q.key))) { p = q; break; }
    if (p) { left.delete(p); if (w.rekey) w.rekey(p); ctx.adopt(p, slot, w); if (small) t.go(p, w.pose, { dur: 300 * speed, hop: .35, ease: 'plain' }); else t.put(p, w.pose); } else ctx.make(slot, w);
  }
  for (const p of left) t.drop(p); left.clear();
}
const same = (p, o) => !p.segs.length && p.g.position.distanceToSquared(o.p) < 1e-8 && Math.abs(p.g.quaternion.dot(o.q || Q0)) > .99999 && Math.abs(p.g.scale.x - (o.s ?? 1)) < 1e-4;
