/* 立体の盤の描き方(2026-12-29、「アニメーションが重すぎ」で作り直し): 前のコマと比べて、変わった所の四角だけを描き直す。
 * 前は、駒が 1 つ動くだけでも、毎コマ 盤・机・影・陰 を画面全体で計算し直していた。見た目は全部描いた時と同じ(tools/table3d/check_partial.cjs で画素を比べる)。
 * - 1 回ごとに、見えている部品の 位置・形・材質・濃さ・色・絵の版 を前のコマの控えと比べる。違う部品の「前と今の範囲+落ちる影+陰の届く幅」を描き直す。
 * - 描く先は自分で持つなめらか用の下書き(4 倍)。描き直した四角だけを画面の canvas へ写す。
 * - それでも遅い機械では、動きが終わった時に細かさを 1 段ずつ下げて、その機械で覚えておく(slow)。 */
import * as THREE from '../vendor/three.module.js';
import { finish } from './t3-post.mjs';

const m4 = new THREE.Matrix4(), vp = new THREE.Matrix4(), v4 = new THREE.Vector4(), im = new THREE.Matrix4(), size = new THREE.Vector2(), LD = new THREE.Vector3();
let gl = null, fbo = null, col = null, dep = null, fb2 = null, flat = null, test = false, FW = 0, FH = 0, FS = 0, own = false, raw = null, ready = false, curFB = null, scOk = true, scTest = true;

// ------------------------------------------------------------ 描く先
/** 描画器を作った後に 1 回。three が「画面」に描く時は、自分の下書きへ向ける */
export function hook(R) {
  gl = R.getContext(); ready = false; own = false; fbo = col = dep = fb2 = flat = null; FW = 0; curFB = null; scOk = true; scTest = true; if (!R.capabilities.isWebGL2) return;
  raw = gl.bindFramebuffer.bind(gl); const db = gl.drawBuffers.bind(gl);
  gl.bindFramebuffer = (t, f) => { const b = f || (own ? fbo : null); if (t === gl.FRAMEBUFFER || t === gl.DRAW_FRAMEBUFFER) curFB = b; raw(t, b); };
  gl.drawBuffers = (l) => db(own && l.length === 1 && l[0] === gl.BACK ? [gl.COLOR_ATTACHMENT0] : l); ready = true;
}
function target(W, H, S) {
  if (!ready) return false;
  const maxS = gl.getParameter(gl.MAX_SAMPLES) || S; S = Math.min(S, maxS);
  if (FW === W && FH === H && FS === S) return true;
  if (!fbo) fbo = gl.createFramebuffer(); if (!fb2) fb2 = gl.createFramebuffer(); for (const b of [col, dep, flat]) if (b) gl.deleteRenderbuffer(b); const was = gl.getParameter(gl.RENDERBUFFER_BINDING); col = gl.createRenderbuffer(); dep = gl.createRenderbuffer(); flat = gl.createRenderbuffer(); own = true; raw(gl.FRAMEBUFFER, fbo);
  for (const [b, f, a] of [[col, gl.RGBA8, gl.COLOR_ATTACHMENT0], [dep, gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, f, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); }
  let good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; raw(gl.FRAMEBUFFER, fb2); gl.bindRenderbuffer(gl.RENDERBUFFER, flat); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, flat); good = good && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; raw(gl.FRAMEBUFFER, fbo);
  gl.bindRenderbuffer(gl.RENDERBUFFER, was); test = true; if (!good) { own = false; ready = false; raw(gl.FRAMEBUFFER, null); return false; }
  FW = W; FH = H; FS = S; return true;
}
// 下書き → 画面(四角だけ)。4 倍の下書きから画面へ直接写すのは、色の形式が違うと断られる機械があるので、1 度ふつうの絵にしてから写す
function copy(from, to, rects) { raw(gl.READ_FRAMEBUFFER, from); raw(gl.DRAW_FRAMEBUFFER, to); for (const [x, y, w, h] of rects) gl.blitFramebuffer(x, y, x + w, y + h, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
/** 返り値 false = この機械では写せない(次からは、画面へ直接 全部描く) */
function present(rects) {
  if (!own) return true; if (test) for (let i = 0; i < 9 && gl.getError(); i++); copy(fbo, fb2, rects); copy(fb2, null, rects); raw(gl.FRAMEBUFFER, fbo);
  if (test) { test = false; if (gl.getError()) { own = false; ready = false; raw(gl.FRAMEBUFFER, null); return false; } } return true;
}

// ------------------------------------------------------------ 静かな影の控え(動いた駒の影だけ重ねる)
let DMAT = null;
const tmpC = new THREE.Color();
const depthMats = () => DMAT || (DMAT = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide].map((side) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side, blending: THREE.NoBlending })));
function shadowSideOf(o) {
  if (o.customDepthMaterial || Array.isArray(o.material)) return -1;
  const m = o.material; if (!m || !m.visible || m.alphaTest > 0 || m.displacementMap || m.clipShadows) return -1;
  if (m.shadowSide != null) return m.shadowSide === THREE.BackSide ? 0 : m.shadowSide === THREE.FrontSide ? 1 : 2;
  return m.side === THREE.FrontSide ? 0 : m.side === THREE.BackSide ? 1 : 2;
}
function isVis(o) { if (!o.parent || !o.castShadow || !(o.layers.mask & 1)) return false; for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; }
function renderShadowList(R, t, sh, rt, list, clear) {
  const buckets = [[], [], []];
  for (const o of list) {
    if (!isVis(o)) continue;
    const si = shadowSideOf(o); if (si < 0) return false;
    buckets[si].push(o);
  }
  const cam = sh.camera, auto = R.autoClear, om = t.scene.overrideMaterial, bg = t.scene.background, sm = cam.layers.mask, dm = depthMats();
  let cc = null, ca = 1;
  if (clear) { cc = R.getClearColor(tmpC); ca = R.getClearAlpha(); }
  sh.updateMatrices(t.key); R.shadowMap.needsUpdate = false;
  t.scene.background = null; rt.scissorTest = false; R.setScissorTest(false); R.setRenderTarget(rt);
  if (clear) { R.setClearColor(0xffffff, 1); R.clear(true, true, false); }
  R.autoClear = false;
  try {
    for (let si = 0; si < 3; si++) {
      const b = buckets[si]; if (!b.length) continue;
      for (const o of b) o.layers.enable(1);
      cam.layers.set(1); t.scene.overrideMaterial = dm[si]; R.render(t.scene, cam);
      for (const o of b) o.layers.disable(1);
    }
    return true;
  } finally {
    cam.layers.mask = sm; t.scene.overrideMaterial = om; t.scene.background = bg; R.autoClear = auto;
    if (clear) R.setClearColor(cc, ca);
    R.setRenderTarget(null);
  }
}
/** 場面を片付ける時に影の控えも消す */
export function dropCache(t) { if (t) { t._shReady = false; if (t._sc) { if (t._sc.rt) t._sc.rt.dispose(); t._sc = null; } } }
/** 返り値 true = 影の控えで更新済み、false = Three.js 本体の全更新に任せる */
function updateShadow(R, t, camera, c, whole) {
  const sh = t.key && t.key.shadow, map = sh && sh.map;
  let sc = t._sc; if (!sc) sc = t._sc = { rt: null, w: 0, h: 0, valid: false, dyn: new Set(), lk: '' };
  if (!scOk || !own || !ready || !map || whole) { sc.valid = false; R.shadowMap.needsUpdate = true; return false; }
  const sw = map.width, shh = map.height, cam = sh.camera;
  const lk = [t.key.position.x, t.key.position.y, t.key.position.z, t.key.target.position.x, t.key.target.position.y, t.key.target.position.z, cam.left, cam.right, cam.top, cam.bottom, sw, shh].join();
  if (sc.lk !== lk) { sc.valid = false; sc.lk = lk; }
  for (const o of c.remCasters) if (!sc.dyn.has(o)) { sc.valid = false; break; }
  let hit = sc.valid;
  if (hit) {
    for (const o of c.movCasters) {
      if (sc.dyn.has(o)) continue;
      if (c.newCasters.has(o) && sc.dyn.size < 24 && shadowSideOf(o) >= 0) sc.dyn.add(o);
      else { hit = false; break; }
    }
  }
  if (!hit) {
    const dyn = new Set(c.movCasters);
    // いま動く予定の駒(時間差で動く石・めくれる駒)も最初から動的組へ入れ、途中で作り直さない
    if (t.pieces) for (const p of t.pieces.values()) if (p.segs && p.segs.length && p.g) p.g.traverseVisible((o) => { if (o.isMesh && o.castShadow) dyn.add(o); });
    if (!dyn.size || c.allCasters.length < 6 || dyn.size > Math.max(8, c.allCasters.length * .55)) { sc.valid = false; R.shadowMap.needsUpdate = true; return false; }
    for (const o of dyn) if (shadowSideOf(o) < 0) { sc.valid = false; R.shadowMap.needsUpdate = true; return false; }
    const triOf = (o) => { const g = o.geometry; if (!g) return 0; const b = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); return o.isInstancedMesh ? b * o.count : b; };
    const statList = []; let statTris = 0;
    for (const o of c.allCasters) if (!dyn.has(o)) { if (shadowSideOf(o) < 0) { sc.valid = false; R.shadowMap.needsUpdate = true; return false; } statList.push(o); statTris += triOf(o); }
    if (statTris < 25000) { sc.valid = false; R.shadowMap.needsUpdate = true; return false; }
    if (!sc.rt || sc.w !== sw || sc.h !== shh) { if (sc.rt) sc.rt.dispose(); sc.rt = new THREE.WebGLRenderTarget(sw, shh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); sc.w = sw; sc.h = shh; }
    if (!renderShadowList(R, t, sh, sc.rt, statList, true)) { sc.valid = false; R.shadowMap.needsUpdate = true; return false; }
    sc.dyn = dyn; sc.valid = true;
  }
  // 静かな影の控え → 本物の影絵へ写し、動いた駒だけ重ね描く
  R.setRenderTarget(null); R.setRenderTarget(sc.rt); const srcFB = curFB; R.setRenderTarget(map); const dstFB = curFB;
  if (!srcFB || !dstFB || srcFB === dstFB) { sc.valid = false; R.setRenderTarget(null); R.shadowMap.needsUpdate = true; return false; }
  if (scTest) for (let i = 0; i < 9 && gl.getError(); i++);
  R.setScissorTest(false); raw(gl.READ_FRAMEBUFFER, srcFB); raw(gl.DRAW_FRAMEBUFFER, dstFB);
  gl.blitFramebuffer(0, 0, sw, shh, 0, 0, sw, shh, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  raw(gl.FRAMEBUFFER, dstFB);
  if (scTest) { scTest = false; if (gl.getError()) { scOk = false; sc.valid = false; R.setRenderTarget(null); R.shadowMap.needsUpdate = true; return false; } }
  if (!renderShadowList(R, t, sh, map, sc.dyn, false)) { sc.valid = false; R.shadowMap.needsUpdate = true; return false; }
  R.shadowMap.needsUpdate = false; return true;
}

// ------------------------------------------------------------ 変わった部品を探す
/** 場面 1 つ分の控え */
class Snap {
  constructor() { this.m = new Map(); this.n = 0; }
}
const snaps = new WeakMap();
const matKey = (a, r) => { r[0] = a.id; r[1] = a.version; r[2] = a.opacity; const c = a.color; if (c) { r[3] = c.r; r[4] = c.g; r[5] = c.b; } const e = a.emissive; if (e) r[6] = (e.r + e.g * 3 + e.b * 7) * (a.emissiveIntensity ?? 1); r[7] = a.map ? a.map.id * 1e4 + a.map.version : -1; r[8] = a.roughness ?? 0; r[9] = a.envMapIntensity ?? 0; };
const K = new Float64Array(16);
/** 透ける両面の材質は 1 回で描く(付けないと、描くたびに裏と表の 2 回に分かれ、材質を毎回作り直す) */
export const one = (a) => { if (a.transparent && a.side === THREE.DoubleSide && !a.forceSinglePass) a.forceSinglePass = true; };
/** 部品の今の姿を K に */
function read(o) {
  K.fill(0); const a = Array.isArray(o.material) ? o.material[0] : o.material; one(a); matKey(a, K); if (Array.isArray(o.material)) for (let i = 1; i < o.material.length; i++) K[10] += o.material[i].id * i + o.material[i].opacity * .37 + o.material[i].version * 13; K[11] = o.geometry.id; K[12] = o.geometry.attributes.position ? o.geometry.attributes.position.version : 0; K[13] = o.geometry.drawRange.count === Infinity ? -1 : o.geometry.drawRange.count; K[14] = o.renderOrder; K[15] = o.castShadow ? 1 : 0;
}
const flatBox = (r) => { r[0] = r[1] = 1e9; r[2] = r[3] = -1e9; return r; };
let W2 = 0, H2 = 0, floorY = 0, aoPx = 0, softPx = 0, wide = false, spotFull = false;
function spot(r, x, y, z, pad) { v4.set(x, y, z, 1).applyMatrix4(vp); if (v4.w <= .01) { wide = true; spotFull = true; return; } const a = (v4.x / v4.w + 1) * W2, b = (v4.y / v4.w + 1) * H2; r[0] = Math.min(r[0], a - pad); r[1] = Math.min(r[1], b - pad); r[2] = Math.max(r[2], a + pad); r[3] = Math.max(r[3], b + pad); }
/** 部品の画面での範囲(影も)を r に広げる */
function reach(r, geo, mat, cast) {
  if (!geo.boundingBox) geo.computeBoundingBox(); const b = geo.boundingBox, e = mat.elements; if (!b) { spotFull = true; return; }
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? b.max.x : b.min.x, y = i & 2 ? b.max.y : b.min.y, z = i & 4 ? b.max.z : b.min.z, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
    spot(r, X, Y, Z, aoPx); if (cast && LD.y < -.01) { const k = Math.max(0, (Y - floorY) / -LD.y); spot(r, X + LD.x * k, Y + LD.y * k, Z + LD.z * k, softPx); }
  }
}
/** 変わった所の四角のリスト。null = 全部描く。shadow = 影の絵も作り直すか。camOnly = カメラの拡大・移動だけ(影絵は動いた物だけ更新) */
function changes(t, camera, W, H, all, camOnly = false) {
  let s = snaps.get(t); if (!s) { snaps.set(t, s = new Snap()); all = true; camOnly = false; } const stamp = ++s.n, out = [], movCasters = new Set(), remCasters = new Set(), newCasters = new Set(), allCasters = []; let shadow = false, moved = 0; wide = false; W2 = W / 2; H2 = H / 2;
  t.scene.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); LD.copy(t.key.target.position).sub(t.key.position).normalize();
  if ((all && !camOnly) || t.floorY == null) { let y = 1e9; t.scene.traverse((o) => { if (!o.isMesh || !o.receiveShadow) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, e = o.matrixWorld.elements; for (let i = 0; i < 8; i++) y = Math.min(y, e[1] * (i & 1 ? b.max.x : b.min.x) + e[5] * (i & 2 ? b.max.y : b.min.y) + e[9] * (i & 4 ? b.max.z : b.min.z) + e[13]); }); t.floorY = y < 1e8 ? y : 0; }
  floorY = t.floorY; const pad = (t.def.reach || 0) * H; aoPx = (t.def.finish === false ? 2 : ((t.def.finish || {}).r ?? .045) * H + 6) + pad; softPx = Math.max(6, H * .014) + pad;
  t.scene.traverseVisible((o) => {
    if (!o.isMesh && !o.isSprite && !o.isPoints && !o.isLine) return; read(o); let q = s.m.get(o); const e = o.matrixWorld.elements; let diff = false, fresh = false;
    if (!q) { q = { k: new Float64Array(16), e: new Float64Array(16), r: flatBox([0, 0, 0, 0]), full: true, n: 0, inst: null }; s.m.set(o, q); diff = true; fresh = true; } else if (q.n !== stamp - 1) { diff = true; fresh = true; }
    const posChanged = !fresh && q.k[12] !== K[12], wasCast = !fresh && q.k[15] === 1;
    if (!diff) for (let i = 0; i < 16; i++) if (q.k[i] !== K[i] || q.e[i] !== e[i]) { diff = true; break; }
    q.n = stamp; if (o.isMesh && o.castShadow) allCasters.push(o); if (diff) moved++;
    if (o.isInstancedMesh) {
      inst(o, q, out, diff, all);
      if ((q.moved || wasCast !== o.castShadow) && (o.castShadow || wasCast)) { shadow = true; if (o.castShadow) { movCasters.add(o); if (fresh) newCasters.add(o); } else remCasters.add(o); }
      if (diff) { q.k.set(K); q.e.set(e); } return;
    }
    if (!diff && !all) return; const r = q.r.slice(); q.k.set(K); q.e.set(e); flatBox(q.r); spotFull = false;
    if (o.isMesh) { if (posChanged && o.geometry) o.geometry.computeBoundingBox(); reach(q.r, o.geometry, o.matrixWorld, o.castShadow); q.full = spotFull; } else { wide = true; q.full = true; }
    if ((diff || !camOnly) && (o.castShadow || wasCast)) { shadow = true; if (o.castShadow) { movCasters.add(o); if (fresh) newCasters.add(o); } else remCasters.add(o); }
    if (!all) { out.push([Math.min(r[0], q.r[0]), Math.min(r[1], q.r[1]), Math.max(r[2], q.r[2]), Math.max(r[3], q.r[3])]); }
  });
  for (const [o, q] of s.m) if (q.n !== stamp) { if (q.n === stamp - 1) { moved++; if (q.k[15] === 1 || o.castShadow) { shadow = true; remCasters.add(o); } } if (q.n === stamp - 1 && !all) { if (o.isInstancedMesh) { if (q.inst) for (const b of q.inst.box) if (b) out.push(b); } else out.push(q.r); } if (!o.parent || q.n < stamp - 900) s.m.delete(o); }
  stat.moved = moved; return { rects: all || wide ? null : join(out, W, H), shadow: shadow || (!!all && !camOnly), snap: s, stamp, movCasters, remCasters, newCasters, allCasters };
}
// たくさん並べる部品(InstancedMesh)は、1 個ずつ比べる
function inst(o, q, out, diff, all) {
  const A = o.instanceMatrix.array, C = o.instanceColor && o.instanceColor.array, n = o.count; q.moved = false; if (!q.inst) { q.inst = { a: new Float32Array(A.length), c: C ? new Float32Array(C.length) : null, n: 0, v: -1, box: [], full: [] }; diff = true; } const I = q.inst;
  const ver = o.instanceMatrix.version + (o.instanceColor ? o.instanceColor.version * 1e4 : 0); if (!diff && !all && I.v === ver && I.n === n) return; if (C && !I.c) I.c = new Float32Array(C.length);
  for (let i = 0; i < Math.max(n, I.n); i++) {
    let ch = diff || i >= n || i >= I.n; if (!ch) for (let k = i * 16; k < i * 16 + 16; k++) if (A[k] !== I.a[k]) { ch = true; break; } if (!ch && C) for (let k = i * 3; k < i * 3 + 3; k++) if (C[k] !== I.c[k]) { ch = true; break; }
    if (!ch && !all) continue; if (ch) q.moved = true; const old = i < I.n ? I.box[i] : null; let b = null; spotFull = false; if (i < n) { im.fromArray(A, i * 16).premultiply(o.matrixWorld); reach(b = flatBox([0, 0, 0, 0]), o.geometry, im, o.castShadow); } I.box[i] = b; I.full[i] = spotFull; if (!all) { if (old) out.push(old); if (b) out.push(b); }
  }
  // まとめて外せるように、全インスタンスを囲う画面の範囲を q.r へ
  flatBox(q.r); q.full = false;
  for (let i = 0; i < n; i++) { if (I.full[i]) { q.full = true; break; } const b = I.box[i]; if (b) { q.r[0] = Math.min(q.r[0], b[0]); q.r[1] = Math.min(q.r[1], b[1]); q.r[2] = Math.max(q.r[2], b[2]); q.r[3] = Math.max(q.r[3], b[3]); } }
  I.a.set(A); if (C) I.c.set(C); I.n = n; I.v = ver;
}
const area = (r) => (r[2] - r[0]) * (r[3] - r[1]), both = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
/** 無駄の少ない組から 1 つにまとめて、max 個までにする */
function mix(L, W, H, max) {
  for (;;) { let bi = -1, bj = -1, bs = L.length > max ? 1e18 : 0; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const u = area(both(L[i], L[j])) - (area(L[i]) + area(L[j])) - W * H * .015; if (u < bs) { bs = u; bi = i; bj = j; } } if (bi < 0) break; L[bi] = both(L[bi], L[bj]); L.splice(bj, 1); }
}
/** 近い四角をまとめて、多くて 3 つに。返り値は [x, y, 幅, 高さ](画素。下が 0、偶数にそろえる)。広すぎる時は null */
function join(list, W, H) {
  const L = []; for (const r of list) { const a = Math.max(0, Math.floor(r[0] / 2) * 2), b = Math.max(0, Math.floor(r[1] / 2) * 2), c = Math.min(W, Math.ceil(r[2] / 2) * 2), d = Math.min(H, Math.ceil(r[3] / 2) * 2); if (c > a && d > b) { L.push([a, b, c, d]); if (L.length > 5) mix(L, W, H, 5); } }
  mix(L, W, H, 3);
  if (L.reduce((n, r) => n + area(r), 0) > W * H * .82) return null; return L.map((r) => [r[0], r[1], r[2] - r[0], r[3] - r[1]]);
}

// ------------------------------------------------------------ 四角の外にある部品を描画から外す
const culled = [];
function cullRect(s, stamp, r, pad = 4) {
  culled.length = 0; if (!r) return;
  const x0 = r[0] - pad, y0 = r[1] - pad, x1 = r[0] + r[2] + pad, y1 = r[1] + r[3] + pad;
  for (const [o, q] of s.m) {
    if (q.n !== stamp || q.full || !(o.layers.mask & 1)) continue;
    const b = q.r;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) { o.layers.disable(0); culled.push(o); }
  }
}
function uncull() { for (let i = 0; i < culled.length; i++) culled[i].layers.enable(0); culled.length = 0; }

// ------------------------------------------------------------ 1 コマ
export const stat = { frames: 0, full: 0, px: 0, rects: 0, moved: 0 }; // tools/table3d/check_partial.cjs が読む
const scissor = (R, r, W, H) => { const k = R.getPixelRatio(); if (!r) { R.setScissorTest(false); return; } R.setScissorTest(true); R.setScissor((r[0] + .01) / k, (r[1] + .01) / k, (r[2] + .02) / k, (r[3] + .02) / k); };
/** 変わった所だけ描く。何も変わっていなければ描かない。whole = 全部描き直す(大きさ・見る向き・素材が変わった)。camOnly = 拡大・移動だけ(影絵は再利用) */
export function draw(R, t, camera, { whole = false, camOnly = false, lite = false, ao = true, fast = false, samples = 4 } = {}) {
  R.getDrawingBufferSize(size); const W = size.x, H = size.y; if (FW !== W || FH !== H || FS !== samples) whole = true; target(W, H, samples);
  const canSkipSh = camOnly && !whole && own && !!t._shReady && !!(t.key && t.key.shadow && t.key.shadow.map);
  const c = changes(t, camera, W, H, whole || camOnly || !own, canSkipSh); if (c.rects && !c.rects.length) { if (c.shadow) { t.lateShadow = true; if (t._sc) t._sc.valid = false; } return false; }
  let needFullShadow = false;
  if (c.shadow || t.lateShadow || !canSkipSh && (whole || !t._shReady)) { needFullShadow = !updateShadow(R, t, camera, c, whole || !own || t.lateShadow || !t._shReady); t.lateShadow = false; t._shReady = true; }
  else R.shadowMap.needsUpdate = false;
  const list = c.rects || [null], f = t.def.finish, aoR = ao && f !== false ? ((f || {}).r ?? .045) : 0, pad = Math.ceil(((t.def.reach || 0) + aoR) * H) + 12;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (!(needFullShadow && i === 0)) cullRect(c.snap, c.stamp, r || (camOnly ? [0, 0, W, H] : null), pad);
    try {
      if (t.def.under) t.def.under(R, t, camera, lite, r ? [r] : null, W, H);
      R.setRenderTarget(null); scissor(R, r, W, H); R.render(t.scene, camera);
      if (!lite && f !== false) finish(R, t.scene, camera, t.region, f, r, fast || !ao); // 陰を省く時も、卓の明かりのむらは掛ける(外すと、動き出した所で背景の明るさが 1 コマで変わる)
    } finally { uncull(); }
  }
  scissor(R, null); if (!present(c.rects || [[0, 0, W, H]])) return draw(R, t, camera, { whole: true, lite, ao, samples }); stat.frames++; if (!c.rects) stat.full++; stat.rects += list.length; stat.px += c.rects ? c.rects.reduce((n, r) => n + r[2] * r[3], 0) : W * H; return true;
}
/** 重ね描き(t3-fine.mjs)が、同じ下書きと写し方を使うための口。target は、置き場を作り直したら true */
export const kit = { own: () => own && ready, scissor, present: (r) => present(r), target(W, H, S) { const w = FW, h = FH, s = FS; target(W, H, S); return w !== FW || h !== FH || s !== FS; },
  /** 今 画面に出ている絵を rt へ写す */
  grab(R, rt) { R.setRenderTarget(rt); const to = curFB; R.setRenderTarget(null); R.setScissorTest(false); copy(fb2, to, [[0, 0, FW, FH]]); raw(gl.FRAMEBUFFER, fbo); } };
