/* 立体の盤の仕上げ(2026-12-29): 描き終わった絵に、(1) 物と物が接する所・溝・すき間の陰(環境遮蔽)と、(2) 卓に落ちる明かりのむら(盤のまわりが明るく、すみは暗い)を掛ける。
 * 絵の上に 1 枚重ねて「掛け算」するだけなので、ガラスなど場面ごとの描き方には触らない。陰は、半分の大きさの奥行きの絵から計算する。
 * 「軽量」設定では使わない。使えない機械では、何もしないで元の絵のまま。 */
import * as THREE from '../vendor/three.module.js';
let S = null, bad = false;
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const AO = `varying vec2 u; uniform sampler2D d; uniform mat4 ip; uniform vec2 px; uniform vec4 k; // k = 半径, 半径の画面での大きさ, 強さ, 遠さの基準
vec3 P(vec2 c){ vec4 q = ip * vec4(vec3(c, texture2D(d, c).r) * 2. - 1., 1.); return q.xyz / q.w; }
void main(){
  float z0 = texture2D(d, u).r; if (z0 > .99999) { gl_FragColor = vec4(0., 1., 1., 1.); return; }
  vec3 p = P(u), r = P(u + vec2(px.x, 0.)), l = P(u - vec2(px.x, 0.)), t = P(u + vec2(0., px.y)), b = P(u - vec2(0., px.y));
  vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(b.z - p.z) ? t - p : p - b, n = normalize(cross(dx, dy));
  vec2 g = mod(floor(gl_FragCoord.xy), 4.); float h = (g.x * 4. + g.y) * 7.; h = mod(h + floor(g.y * 1.5) * 3., 16.) / 16.;
  vec2 as = vec2(px.x / px.y, 1.) * k.y; float a = 0., s = 0.;
  for (int i = 0; i < 12; i++) {
    float f = (float(i) + h + .2) / 12., q = f * f * .9 + .02, w = (float(i) + h) * 2.39996; vec3 v = P(u + vec2(cos(w), sin(w)) * as * q) - p;
    float e = dot(v, v), c = dot(v, n); a += max(0., c - .012 * k.x) / (e + .006 * k.x * k.x) * smoothstep(1.3, .25, sqrt(e) / k.x) * q; s += q;
  }
  a = clamp(a / s * k.x * k.z, 0., 1.); float zz = clamp(-p.z / k.w, 0., 1.) * 255.; gl_FragColor = vec4(a, floor(zz) / 255., fract(zz), 1.);
}`;
// 横と縦に分けた 5 点ずつのぼかし(25 回 → 10 回。奥行きも一緒に次へ渡す)
const BL = `varying vec2 u; uniform sampler2D a; uniform vec2 px; void main(){
  vec3 c = texture2D(a, u).rgb; float z = c.g + c.b / 255., s = c.r, w = 1.;
  for (int i = -2; i <= 2; i++) if (i != 0) { vec3 q = texture2D(a, u + float(i) * px).rgb; float e = abs(q.g + q.b / 255. - z), k = (abs(i) == 2 ? .5 : 1.) * smoothstep(.006, .001, e); s += q.r * k; w += k; }
  gl_FragColor = vec4(s / w, c.g, c.b, 1.); }`;
const OUT = `varying vec2 u; uniform sampler2D a; uniform vec4 c, m; uniform vec3 tint, edge; uniform float up; void main(){
  float o = texture2D(a, u).r; o = 1. - pow(1. - o, 1.25); vec2 q = (u - c.xy) / c.zw; float l = length(q), r = smoothstep(m.x, m.y, l);
  vec3 k = mix(vec3(up), edge, r) * mix(vec3(1.), tint, o * m.z); gl_FragColor = vec4(k * .5, 1.); }`;
function boot() {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  const mat = (f, un, o) => new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false }, o));
  const rt = (dt) => { const t = new THREE.WebGLRenderTarget(4, 4, { minFilter: dt ? THREE.NearestFilter : THREE.LinearFilter, magFilter: dt ? THREE.NearestFilter : THREE.LinearFilter, depthBuffer: !!dt }); if (dt) { t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; } return t; };
  S = { cam, sc, quad, D: rt(true), A: rt(), C: rt(), B: rt(), flat: new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), hid: [],
    ao: mat(AO, { d: null, ip: new THREE.Matrix4(), px: new THREE.Vector2(), k: new THREE.Vector4() }), bl: mat(BL, { a: null, px: new THREE.Vector2() }),
    out: mat(OUT, { a: null, c: new THREE.Vector4(), m: new THREE.Vector4(), tint: new THREE.Color(), edge: new THREE.Color(), up: 1 }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, transparent: true }) };
  S.A.texture.minFilter = S.A.texture.magFilter = S.C.texture.minFilter = S.C.texture.magFilter = THREE.NearestFilter;
}
/** 陰の計算式を、使う前に用意しておく */
export async function prep(R) { if (bad || S) return; boot(); for (const m of [S.ao, S.bl, S.out]) { S.quad.material = m; await R.compileAsync(S.sc, S.cam); } }
const size = new THREE.Vector2(), at = new THREE.Vector3();
/** rect = [x, y, 幅, 高さ](画素。下が 0)だけに掛ける。null = 全部
 *  o: { ao 強さ, r 半径(画面の高さの割合), pool: [明るい所の大きさ, 暗くなりきる所], up 真ん中の明るさ, edge すみの色, tint 陰の色 }、g = 盤の枠 { x, y, w, h, W, H } */
export function finish(R, scene, camera, g, o = {}, rect = null, fast = false) {
  if (bad || !g) return; const auto = R.autoClear, tm = R.toneMapping;
  try {
    if (!S) boot(); R.getDrawingBufferSize(size); const W = Math.max(8, size.x >> 1), H = Math.max(8, size.y >> 1);
    const run = (m, to) => { S.quad.material = m; R.setRenderTarget(to); R.render(S.sc, S.cam); };
    let u;
    if (!fast) {
      for (const k of ['D', 'A', 'C', 'B']) if (S[k].width !== W || S[k].height !== H) S[k].setSize(W, H);
      const sx = rect ? rect[0] >> 1 : 0, sy = rect ? rect[1] >> 1 : 0, sw = rect ? rect[2] >> 1 : W, sh = rect ? rect[3] >> 1 : H;
      for (const k of ['D', 'A', 'B']) { S[k].scissorTest = !!rect; if (rect) S[k].scissor.set(sx, sy, sw, sh); }
      S.C.scissorTest = !!rect; if (rect) { const y0 = Math.max(0, sy - 2), y1 = Math.min(H, sy + sh + 2); S.C.scissor.set(sx, y0, sw, y1 - y0); }
      // 奥行き: 透けた物・印と、四角の外で外した部品は除く
      S.hid.length = 0; scene.traverseVisible((m) => { if (!m.isMesh && !m.isPoints && !m.isLine && !m.isSprite) return; if (!(m.layers.mask & 1)) return; const a = Array.isArray(m.material) ? m.material[0] : m.material; if (!m.isMesh || !a || (a.transparent && !m.userData.solid) || a.depthWrite === false || a.colorWrite === false) { S.hid.push(m); } }); for (const m of S.hid) m.layers.disable(0);
      const om = scene.overrideMaterial; scene.overrideMaterial = S.flat; R.setRenderTarget(S.D); R.clear(); R.render(scene, camera); scene.overrideMaterial = om; for (const m of S.hid) m.layers.enable(0);
      const dist = at.setFromMatrixPosition(camera.matrixWorld).length(), full = camera.view ? camera.view.fullHeight / camera.view.height : 1, tall = 2 * dist * Math.tan(camera.fov * Math.PI / 360) / full, rad = tall * (o.r ?? .045), px = 1 / W, py = 1 / H;
      u = S.ao.uniforms; u.d.value = S.D.depthTexture; u.ip.value.copy(camera.projectionMatrixInverse); u.px.value.set(px, py); u.k.value.set(rad, o.r ?? .045, .55, dist * 2.2); run(S.ao, S.A);
      u = S.bl.uniforms; u.a.value = S.A.texture; u.px.value.set(px, 0); run(S.bl, S.C);
      u.a.value = S.C.texture; u.px.value.set(0, py); run(S.bl, S.B);
    }
    u = S.out.uniforms; const p = o.pool || [.55, 1.75]; u.a.value = S.B.texture; u.c.value.set((g.x + g.w * .47) / g.W, 1 - (g.y + g.h * .44) / g.H, g.w * .5 / g.W, g.h * .5 / g.H); if (g.w > g.h) u.c.value.z = Math.max(u.c.value.z, 0); u.m.value.set(p[0], p[1], fast ? 0 : (o.ao ?? .85), 0); u.up.value = o.up ?? 1.05; u.edge.value.setStyle(o.edge || '#bfb0a2', THREE.LinearSRGBColorSpace); u.tint.value.setStyle(o.tint || '#3a2a20', THREE.LinearSRGBColorSpace);
    R.autoClear = false; run(S.out, null);
  } catch (e) { bad = true; console.warn('仕上げの描画をやめました', e); } finally { R.autoClear = auto; R.toneMapping = tm; R.setRenderTarget(null); }
}
