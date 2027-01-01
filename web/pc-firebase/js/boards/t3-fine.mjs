/* 立体の盤の「重ね描き」(2027-01-01)。def.fine を付けた場面だけで使う(今はチェス)。
 * - 止まっている間: 明かりの位置を少しずつ変えた絵を何枚も描いて平均する。影のふちは離れるほどぼけ、すき間・駒の根元には空の明かりが届かない分の陰ができる。
 *   「主の明かりだけ」と「まわりの明かりだけ」を別々に平均して取っておく(A.k / A.a)。
 * - 動いている間: 取っておいた絵に、動く駒の影(主の明かりだけを消す)を掛けて敷き、その上に動く駒と印だけを描く。盤・机・ほかの駒は描き直さない。
 * - 駒が離れた所・置かれた所は、その範囲だけ重ね描きし直す。置かれた時は、前の絵から 0.2 秒ほどで入れかえる。
 * 使えない機械(浮動小数の絵に描けない・「軽量」設定・一番下の段)では、今までの描き方(t3-draw.mjs)のまま。 */
import * as THREE from '../vendor/three.module.js';
import { kit } from './t3-draw.mjs';

const SOFT = .07, ENV = .55, SKY = 2.1, HEMI = .12, FADE = 200; // 主の明かりの広がり(距離に対する割合)、映り込みの強さ、空の明かり、残すまわりの明かり
const PAIRS = [24, 20, 14, 10], PAIRS_M = [12, 10, 8, 6]; // 段ごとの枚数(主・まわりを 1 枚ずつで 1 組)。_M = スマホ
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const AVG = 'varying vec2 u; uniform sampler2D a; uniform float n; void main(){ gl_FragColor = vec4(min(texture2D(a, u).rgb, vec3(24.)), 1. / n); }';
const PUT = `varying vec2 u; uniform sampler2D a; uniform vec4 r; uniform float e; void main(){ // r = 範囲(画素)、e = ふちをなじませる幅
  vec2 p = gl_FragCoord.xy, q = min(p - r.xy, r.zw - p); gl_FragColor = vec4(texture2D(a, u).rgb, e > 0. ? smoothstep(0., e, min(q.x, q.y)) : 1.); }`;
const OUT = `#include <packing>
varying vec2 u; uniform sampler2D k, a, d, s; uniform mat4 ip, sm; uniform vec4 c; uniform vec2 m; uniform float up, on, soft, wide, deep; uniform vec3 edge;
float sz(vec2 q){ return unpackRGBAToDepth(texture2D(s, q)); }
float lit(vec3 w){
  vec4 h = sm * vec4(w, 1.); vec3 p = h.xyz / h.w; if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1.) return 1.;
  float R = soft * 2.2 / wide, b = 0., n = 0., g = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (int i = 0; i < 12; i++) { float f = sqrt((float(i) + .5) / 12.), t = float(i) * 2.39996 + g; float z = sz(p.xy + vec2(cos(t), sin(t)) * f * R); if (z < p.z - .0006) { b += p.z - z; n++; } }
  if (n < .5) return 1.; float r = clamp(b / n * deep * soft, .008, soft * 2.2) / wide, v = 0.;
  for (int i = 0; i < 20; i++) { float f = sqrt((float(i) + .5) / 20.), t = float(i) * 2.39996 + g; v += step(p.z - .0006, sz(p.xy + vec2(cos(t), sin(t)) * f * r)); } return v / 20.; }
void main(){
  float z = texture2D(d, u).r, v = 1.; if (on > .5 && z < .99999) { vec4 w = ip * vec4(vec3(u, z) * 2. - 1., 1.); v = lit(w.xyz / w.w); }
  vec3 x = max(texture2D(k, u).rgb * v + texture2D(a, u).rgb, vec3(0.)); x = mix(x * 12.92, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x));
  x = min(x, vec3(1.)) * mix(vec3(up), edge, smoothstep(m.x, m.y, length((u - c.xy) / c.zw)));
  gl_FragColor = vec4(x + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + 7.3, vec2(.06711056, .00583715)))) - .5) / 255., 1.); gl_FragDepth = z; }`;
const OLD = 'varying vec2 u; uniform sampler2D a; uniform float o; void main(){ gl_FragColor = vec4(texture2D(a, u).rgb, o); }';

let G = null, bad = false; // 全場面で 1 組だけ持つ絵と計算式
const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function gear(R) {
  if (G) return G; if (!R.capabilities.isWebGL2 || !R.extensions.get('EXT_color_buffer_float')) { bad = true; return null; }
  const geo = new THREE.PlaneGeometry(2, 2), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(geo); quad.frustumCulled = false; sc.add(quad);
  const mat = (f, un, o) => new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false }, o));
  const mixed = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const hf = (depth) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: depth });
  const D = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); D.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  G = { sc, cam, quad, W: 0, H: 0, P: hf(true), wk: hf(false), wa: hf(false), ak: hf(false), aa: hf(false), D, prev: new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }),
    flat: new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), avg: mat(AVG, { a: null, n: 1 }, mixed), put: mat(PUT, { a: null, r: new THREE.Vector4(), e: 0 }, mixed),
    out: mat(OUT, { k: null, a: null, d: null, s: null, ip: new THREE.Matrix4(), sm: new THREE.Matrix4(), c: new THREE.Vector4(), m: new THREE.Vector2(), up: 1, on: 0, soft: 0, wide: 1, deep: 1, edge: new THREE.Color() }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }), old: mat(OLD, { a: null, o: 1 }, mixed) };
  G.under = new THREE.Mesh(geo, G.out); G.over = new THREE.Mesh(geo, G.old); G.under.renderOrder = -1e4; G.over.renderOrder = 1e4; for (const m of [G.under, G.over]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.raycast = () => {}; }
  return G;
}
const RTS = ['P', 'wk', 'wa', 'ak', 'aa', 'D', 'prev'];
function size(W, H) { if (G.W === W && G.H === H) return; for (const k of RTS) G[k].setSize(W, H); G.W = W; G.H = H; }
/** 絵の置き場を返す(場面を片付けた時) */
export function dropFine(t) { if (t) t.fn = null; if (G) { for (const k of RTS) G[k].dispose(); G.W = G.H = 0; for (const k of RTS) G[k].setSize(4, 4); } }
export function destroyFine() { if (!G) return; for (const k of RTS) G[k].dispose(); for (const k of ['flat', 'avg', 'put', 'out', 'old']) G[k].dispose(); G.quad.geometry.dispose(); G = null; bad = false; fence = null; }

// ------------------------------------------------------------ 駒の姿の控え
const shown = (p) => p.g.visible && p.g.scale.x > .001;
const pose = (p) => { const a = p.g.position, q = p.g.quaternion; return [a.x, a.y, a.z, q.x, q.y, q.z, q.w, p.g.scale.x]; };
const same = (a, b) => { for (let i = 0; i < 8; i++) if (Math.abs(a[i] - b[i]) > 1e-5) return false; return true; };
const box = new THREE.Box3(), v3 = new THREE.Vector3(), ld = new THREE.Vector3();
/** 駒と、その影・陰の届く範囲(画素。下が 0)。wide = 重ね描きし直す範囲(空の明かりの陰まで) */
function rectOf(t, p, camera, W, H, wide) {
  p.g.updateMatrixWorld(true); box.setFromObject(p.g); if (box.isEmpty()) return null; ld.copy(t.key.target.position).sub(t.key.position).normalize();
  const fl = Math.min(t.floorY ?? 0, p.floor || 0), h = box.max.y - Math.min(box.min.y, p.floor || 0), pad = wide ? h * .7 + .2 : .12 + Math.max(0, box.max.y - (p.floor || 0)) * SOFT, r = [1e9, 1e9, -1e9, -1e9];
  const foot = p.shadow ? p.shadow.scale.x * .5 : 0, spot = (x, y, z) => { v3.set(x, y, z).project(camera); const a = (v3.x + 1) * W / 2, b = (v3.y + 1) * H / 2; r[0] = Math.min(r[0], a); r[1] = Math.min(r[1], b); r[2] = Math.max(r[2], a); r[3] = Math.max(r[3], b); };
  for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) {
    const sx = x === box.min.x ? -1 : 1, sz = z === box.min.z ? -1 : 1, f = wide ? p.floor || 0 : fl; spot(x, box.max.y, z); spot(x, box.min.y, z); spot(x + sx * pad, f, z + sz * pad); spot(x + sx * foot * .5, p.floor || 0, z + sz * foot * .5);
    for (const y of [box.min.y, box.max.y]) { const k = Math.max(0, (y - fl) / -ld.y); spot(x + ld.x * k + sx * pad * .5, fl, z + ld.z * k + sz * pad * .5); }
  }
  return clip([r[0] - 6, r[1] - 6, r[2] + 6, r[3] + 6], W, H);
}
function clip(r, W, H) { const a = Math.max(0, Math.floor(r[0])), b = Math.max(0, Math.floor(r[1])), c = Math.min(W, Math.ceil(r[2])), d = Math.min(H, Math.ceil(r[3])); return c > a && d > b ? [a, b, c, d] : null; }
const un = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
const area = (r) => (r ? (r[2] - r[0]) * (r[3] - r[1]) : 0), XY = (r) => [r[0], r[1], r[2] - r[0], r[3] - r[1]];
/** 重なる範囲は 1 つにまとめる(離れた範囲は別々のまま) */
function gather(list) { const L = list.filter(Boolean).map((r) => r.slice()); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], u = un(a, b); if (area(u) < (area(a) + area(b)) * 1.15) { L[i] = u; L.splice(j, 1); i = -1; break; } } return L; }

// ------------------------------------------------------------ 重ね描き
/** 場面の中で、動かない物だけ(keep にある駒を含む)を見せる。返り値 = 元に戻す関数 */
function only(t, test) { const off = []; for (const o of [...t.scene.children, ...t.root.children]) { if (o.isLight || o === t.root || o === t.key.target || !o.visible) continue; if (!test(o)) { o.visible = false; off.push(o); } } return () => { for (const o of off) o.visible = true; }; }
function mats(t) { const s = new Set(); t.scene.traverse((m) => { for (const a of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) if ('envMapIntensity' in a) s.add(a); }); return [...s].map((a) => [a, a.envMapIntensity, a.metalness > .5 ? 1 : ENV]); }
function scis(rt, r) { rt.scissorTest = !!r; if (r) rt.scissor.set(r[0], r[1], r[2] - r[0], r[3] - r[1]); }
function blit(R, m, to, r) { G.quad.material = m; scis(to, r); const a = R.autoClear; R.autoClear = false; R.setRenderTarget(to); R.render(G.sc, G.cam); R.autoClear = a; scis(to, null); }
/** 盤・机と、set にある駒だけを見せる(印・駒の下の影の絵は外す) */
function still(t, set) { const body = new Set([...set].map((p) => p.g)), all = new Set(); for (const p of t.pieces.values()) { all.add(p.g); if (p.shadow) all.add(p.shadow); } return only(t, (o) => o !== t.marks && o !== t.hover && (!all.has(o) || body.has(o))); }
/** 範囲に届かない駒は、重ね描きから外す(影も陰も変わらないので、絵は同じ) */
const cross = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function near(t, job, F, camera) { job.near = new Set([...job.set].filter((p) => { const r = F.rc.get(p) || rectOf(t, p, camera, G.W, G.H, true); return job.rects.some((q) => cross(q, r)); })); return job; }
/** job.rects の範囲に、n 組を足す */
function passes(R, t, camera, job, n) {
  const g = t.region, L = t.key, hemi = t.scene.children.find((o) => o.isHemisphereLight), sh = L.shadow, W = G.W, H = G.H, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), ac = R.autoClear;
  const s0 = { p: L.position.clone(), c: L.color.clone(), i: L.intensity, h: hemi.intensity, r: sh.radius, b: sh.bias, n: sh.normalBias }, D = s0.p.length(), vw = Object.assign({}, camera.view), M = mats(t), back = still(t, job.near || job.set);
  const ux = new THREE.Vector3().crossVectors(s0.p, THREE.Object3D.DEFAULT_UP).normalize(), uy = new THREE.Vector3().crossVectors(ux, s0.p).normalize(), dir = s0.p.clone();
  try {
    R.setClearColor(0, 1); R.autoClear = true; sh.radius = 1; sh.bias = -.00012; sh.normalBias = .005;
    const shot = (to, i) => { for (const r of job.rects) { scis(G.P, r); R.setRenderTarget(G.P); R.render(t.scene, camera); scis(G.P, null); G.avg.uniforms.a.value = G.P.texture; G.avg.uniforms.n.value = i; blit(R, G.avg, to, r); } };
    for (let q = 0; q < n; q++) {
      const i = ++job.n; camera.setViewOffset(vw.fullWidth, vw.fullHeight, vw.offsetX + (hal(i, 2) - .5) * g.W / W, vw.offsetY + (hal(i, 3) - .5) * g.H / H, vw.width, vw.height);
      // 主の明かり: 丸い窓のどこか 1 点から
      const r = Math.sqrt(hal(i, 2)) * D * SOFT, a = hal(i, 3) * 6.28319; L.position.copy(s0.p).addScaledVector(ux, Math.cos(a) * r).addScaledVector(uy, Math.sin(a) * r); L.color.copy(s0.c); L.intensity = s0.i; hemi.intensity = 0; for (const x of M) x[0].envMapIntensity = 0; R.shadowMap.needsUpdate = true; shot(G.wk, i);
      // まわりの明かり: 空のどこか 1 点から + 映り込み
      const s = hal(i, 5), b = hal(i, 7) * 6.28319, c = Math.sqrt(s); dir.set(Math.cos(b) * c, Math.max(.12, Math.sqrt(1 - s)), Math.sin(b) * c).multiplyScalar(D); L.position.copy(dir); L.color.copy(hemi.color); L.intensity = s0.h * SKY; hemi.intensity = s0.h * HEMI; for (const x of M) x[0].envMapIntensity = x[1] * x[2]; R.shadowMap.needsUpdate = true; shot(G.wa, i);
    }
  } finally {
    back(); L.position.copy(s0.p); L.color.copy(s0.c); L.intensity = s0.i; hemi.intensity = s0.h; sh.radius = s0.r; sh.bias = s0.b; sh.normalBias = s0.n; for (const x of M) x[0].envMapIntensity = x[1];
    camera.setViewOffset(vw.fullWidth, vw.fullHeight, vw.offsetX, vw.offsetY, vw.width, vw.height); camera.updateMatrixWorld(); R.setClearColor(cc, ca); R.autoClear = ac; R.setRenderTarget(null);
    t.lateShadow = true; // 影の地図は、ずらした明かりの向きで描いた物のまま。次に今までの描き方で描く時は、影から描き直す(描き直さないと、印が変わった所だけ影が違う向きに出る)
  }
}
/** 重ね終わった範囲を、取っておく絵へ移す。奥行きも、この時に同じ駒の組で描く(先に描くと、置いた駒が自分の奥行きに隠れる) */
function keep(R, t, camera, job, full) {
  const u = G.put.uniforms; for (const r of job.rects) for (const [a, b] of [['wk', 'ak'], ['wa', 'aa']]) { u.a.value = G[a].texture; u.r.value.set(...r); u.e.value = full ? 0 : Math.min(18, (r[2] - r[0]) * .1); blit(R, G.put, G[b], r); }
  const back = still(t, job.set), om = t.scene.overrideMaterial, hid = []; t.scene.traverseVisible((m) => { const a = Array.isArray(m.material) ? m.material[0] : m.material; if (m.isMesh && a && (a.transparent || !a.depthWrite)) hid.push(m); }); for (const m of hid) m.layers.disable(0);
  try { t.scene.overrideMaterial = G.flat; R.shadowMap.needsUpdate = false; for (const r of job.rects) { scis(G.D, r); R.setRenderTarget(G.D); R.clear(); R.render(t.scene, camera); scis(G.D, null); } } finally { t.scene.overrideMaterial = om; for (const m of hid) m.layers.enable(0); back(); R.setRenderTarget(null); }
}

// ------------------------------------------------------------ 画面へ
function compose(R, t, camera, F, rect, now) {
  const g = t.region, f = t.def.finish || {}, po = f.pool || [.55, 1.75], u = G.out.uniforms, L = t.key, hemi = t.scene.children.find((o) => o.isHemisphereLight), W = G.W, H = G.H, dyn = F.dyn, M = [];
  const live = new Set(); for (const p of dyn) { live.add(p.g); if (p.shadow) live.add(p.shadow); } const back = only(t, (o) => live.has(o) || o === t.marks || o === t.hover);
  const h0 = hemi.intensity, gc = hemi.groundColor.clone(), seen = new Set(); for (const p of dyn) p.g.traverse((m) => { for (const a of m.material ? [].concat(m.material) : []) if ('envMapIntensity' in a && !seen.has(a)) { seen.add(a); M.push([a, a.envMapIntensity]); if (!(a.metalness > .5)) a.envMapIntensity *= ENV; } });
  const fade = F.fade ? Math.max(0, 1 - (now - F.fade.t0) / FADE) : 0; t.scene.add(G.under); if (fade > 0) { t.scene.add(G.over); G.old.uniforms.a.value = G.prev.texture; G.old.uniforms.o.value = fade * fade * (3 - 2 * fade); }
  try {
    hemi.intensity = h0 * (SKY * .667 + HEMI); hemi.groundColor.multiplyScalar(.15); // 空の明かりを平均した強さ(動く駒は 1 回で描くため)
    u.k.value = G.ak.texture; u.a.value = G.aa.texture; u.d.value = G.D.depthTexture; u.ip.value.copy(camera.projectionMatrixInverse).premultiply(camera.matrixWorld); const sh = L.shadow, c = sh.camera;
    if (!sh.map) { R.shadowMap.needsUpdate = true; R.setRenderTarget(G.P); u.on.value = 0; R.render(t.scene, camera); R.setRenderTarget(null); } u.s.value = sh.map.texture; u.sm.value = sh.matrix; u.on.value = dyn.size ? 1 : 0; u.soft.value = SOFT; u.wide.value = c.right - c.left; u.deep.value = c.far - c.near;
    u.c.value.set((g.x + g.w * .47) / g.W, 1 - (g.y + g.h * .44) / g.H, g.w * .5 / g.W, g.h * .5 / g.H); u.m.value.set(po[0], po[1]); u.up.value = f.up ?? 1.05; u.edge.value.setStyle(f.edge || '#bfb0a2', THREE.LinearSRGBColorSpace);
    sh.updateMatrices(L); R.shadowMap.needsUpdate = dyn.size > 0; R.setRenderTarget(null); kit.scissor(R, rect && XY(rect), W, H); R.render(t.scene, camera);
  } finally { kit.scissor(R, null); G.under.removeFromParent(); G.over.removeFromParent(); back(); hemi.intensity = h0; hemi.groundColor.copy(gc); for (const x of M) x[0].envMapIntensity = x[1]; }
  kit.present([rect ? XY(rect) : [0, 0, W, H]]);
}
const markSig = (t) => { let s = t.hover ? 'h' + t.hover.id : ''; for (const m of t.marks.children) s += ',' + m.id + (m.visible ? '' : '-'); return s; };
// ---- 描く機械の進み具合に合わせる: 前に頼んだ分が終わるまで次を頼まない(頼みすぎると、操作した時に待たされる)。1 コマの間に終われば枚数を増やし、遅ければ減らす
let fence = null, batch = 1, sentAt = 0;
function idle(R, now) { if (!fence) return true; const gl = R.getContext(), r = gl.clientWaitSync(fence, 0, 0); if (r === gl.TIMEOUT_EXPIRED && now - sentAt < 4000) return false; gl.deleteSync(fence); fence = null; const d = now - sentAt; batch = d > 45 ? 1 : d > 24 ? Math.max(1, batch - 1) : Math.min(4, batch + 1); return true; }
function sent(R) { const gl = R.getContext(); if (fence) gl.deleteSync(fence); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); sentAt = clock(); }
const clock = () => Date.now();
/** 今この場面で、取っておいた絵で描けるか */
export const fineOn = (t) => !!(t && t.fn && t.fn.on);
export const fineReset = (t) => { if (t) t.fn = null; };
export const fineStat = { pairs: 0, comps: 0, px: 0 };
/** 1 コマ。返り値 null = 今までの描き方で描く / { drew, more }
 *  o: { W, H, samples, lv, quiet(動きが無い), still(本来の細かさ), drag } */
export function fine(R, t, camera, o) {
  t.fineNo = true; if (bad || !t.def.fine || !t.region || !camera.view || !kit.own() || !gear(R)) return null;
  const { W, H, now } = o, N = (o.phone ? PAIRS_M : PAIRS)[o.lv]; if (!N || W * H > 6e6) { if (t.fn) t.fn = null; return null; } t.fineNo = false;
  let F = t.fn; if (F && (F.W !== W || F.H !== H)) F = t.fn = null;
  try {
    const P = [...t.pieces.values()];
    if (!F || !F.on) { // まだ取っておいた絵が無い: 止まっていれば作る
      if (!o.quiet || !o.still) { t.fn = null; return null; } const sig = P.map((p) => p.id + (shown(p) ? pose(p).map((v) => v.toFixed(4)).join() : '-')).join(';');
      if (!F || F.sig !== sig) { size(W, H); F = t.fn = { W, H, on: false, sig, job: { rects: [[0, 0, W, H]], set: new Set(P.filter(shown)), n: 0 } }; }
      if (!idle(R, clock())) return { drew: false, more: true, old: true }; const n = Math.min(N - F.job.n, Math.min(2, batch)); passes(R, t, camera, F.job, n); sent(R); fineStat.pairs += n; if (F.job.n < N) return { drew: false, more: true, old: true };
      keep(R, t, camera, F.job, true); F.on = true; F.baked = new Map([...F.job.set].map((p) => [p, pose(p)])); F.rc = new Map([...F.job.set].map((p) => [p, rectOf(t, p, camera, W, H, true)])); F.dyn = new Set(); F.job = null; F.mark = ''; F.last = new Map(); kit.grab(R, G.prev); F.fade = { t0: now, rect: null }; F.all = true;
    }
    if (kit.target(W, H, o.samples)) F.all = true;
    // 離れた・変わった駒
    const holes = [], here = new Set(P); let moving = !o.quiet || o.drag;
    for (const [p, q] of F.baked) if (!here.has(p) || !shown(p) || !same(pose(p), q)) { holes.push(F.rc.get(p)); F.baked.delete(p); F.rc.delete(p); }
    F.dyn.clear(); for (const p of P) if (shown(p) && !F.baked.has(p)) F.dyn.add(p);
    let dirty = F.all ? null : false; const touch = (r) => { if (dirty !== null && r) dirty = dirty ? un(dirty, r) : r; };
    if (holes.length) { const L = gather([...holes, ...(F.job && F.job.hole ? F.job.rects : [])]); F.job = near(t, { hole: true, rects: L, set: new Set(F.baked.keys()), n: 0 }, F, camera); const n = o.phone ? 1 : 2; passes(R, t, camera, F.job, n); sent(R); fineStat.pairs += n; keep(R, t, camera, F.job); for (const r of L) touch(r); if (F.fade) { F.fade = null; F.all = true; dirty = null; } }
    else if (F.job) {
      if (!F.job.hole && (moving || F.job.sig !== [...F.dyn].map((p) => p.id + pose(p).join()).join())) F.job = null;
      else { const part = F.job.rects.reduce((n, r) => n + area(r), 0) / (W * H), n = !idle(R, clock()) || (moving && F.job.n >= (o.phone ? 2 : batch > 2 ? N : 4)) ? 0 : Math.min(N - F.job.n, moving ? 1 : batch, part < .3 ? 4 : 2); if (n) { passes(R, t, camera, F.job, n); sent(R); fineStat.pairs += n; if (F.job.hole && F.job.n < N) { keep(R, t, camera, F.job); for (const r of F.job.rects) touch(r); } }
        if (F.job.n >= N) { const j = F.job; F.job = null; if (!j.hole) { kit.grab(R, G.prev); for (const p of j.set) if (!F.baked.has(p)) { F.baked.set(p, pose(p)); F.rc.set(p, rectOf(t, p, camera, W, H, true)); } F.dyn.clear(); F.fade = { t0: now, rect: j.rects.reduce(un, null) }; } keep(R, t, camera, j); for (const r of j.rects) touch(r); } }
    } else if (!moving && F.dyn.size && !F.fade) F.job = near(t, { rects: gather([...F.dyn].map((p) => rectOf(t, p, camera, W, H, true))), set: new Set([...F.baked.keys(), ...F.dyn]), n: 0, sig: [...F.dyn].map((p) => p.id + pose(p).join()).join() }, F, camera);
    // 動く駒の前と今の範囲
    const seen = new Map(); for (const p of F.dyn) { const q = pose(p).join(), l = F.last.get(p); if (l && l.q === q) { seen.set(p, l); continue; } const r = rectOf(t, p, camera, W, H, false); touch(r); if (l) touch(l.r); seen.set(p, { q, r }); } for (const [p, l] of F.last) if (!seen.has(p)) touch(l.r); F.last = seen;
    const ms = markSig(t); if (ms !== F.mark) { F.mark = ms; dirty = null; } if (F.fade) { if (F.fade.rect) touch(F.fade.rect); else dirty = null; }
    const drew = dirty !== false; if (drew) { compose(R, t, camera, F, dirty, now); fineStat.comps++; fineStat.px += dirty ? area(dirty) : W * H; } F.all = false;
    if (F.fade && now - F.fade.t0 >= FADE) F.fade = null;
    return { drew, more: !!(F.job || F.fade || (!moving && F.dyn.size)) };
  } catch (e) { bad = t.fineNo = true; t.fn = null; console.warn('[t3-fine] 今までの描き方に戻します', e); R.setRenderTarget(null); return null; }
}
