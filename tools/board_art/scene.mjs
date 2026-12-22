// 盤・駒の絵を 3D で描く場面(tools/build_board_art.cjs がブラウザで読み込む)。
// 明かり = 斜め上の窓(向きを少しずつずらして何枚も描き、平均して、やわらかい影にする)+ 空全体の明かり(物のすき間・接する所が暗くなる)。
import * as THREE from '/pc-firebase/js/vendor/three.module.js';

// 環境の映り込みは、つやだけに使う(全体の明るさは上の「空の明かり」で作る。両方足すと影が薄くなる)
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/g, '');

const NOISE = `
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
// 木(中まで詰まった木の柄): 木の繊維は y の向き。切った面ごとに、上は筋、手前は年輪の断面が自然に出る
vec3 wood(vec3 p,vec3 A,vec3 B,vec2 pith,float freq,float warp,float ringK,float fibre,float fibK,float poreF,float poreK,float seed){
 vec3 o=vec3(seed*3.7,seed*1.9,seed*5.3);
 float w=(fbm(vec3(p.x*.55,p.y*.16,p.z*.55)+o)-.5)*warp;
 float r=length(vec2(p.x-pith.x+w,p.z-pith.y+w*.7))*freq;
 r+=(vn(vec3(r*.13,p.y*.05,1.)+o)-.5)*1.6;
 float k=fract(r),late=smoothstep(.25,.93,k)*(1.-smoothstep(.93,1.,k));
 late*=.55+.6*vn(vec3(floor(r)*1.7,p.y*.22,seed));
 float f=vn(vec3(p.x*fibre,p.y*fibre*.022,p.z*fibre)+o),f2=vn(vec3(p.x*fibre*2.9,p.y*fibre*.05,p.z*fibre*2.9)+o);
 float tone=fbm(vec3(p.x*.35,p.y*.12,p.z*.35)+o*2.);
 vec3 c=mix(A,B,clamp(late*ringK+(tone-.5)*.5*ringK,0.,1.));
 c*=1.+(f-.5)*fibK+(f2-.5)*fibK*.7;
 float po=smoothstep(.76,.93,vn(vec3(p.x*poreF,p.y*poreF*.045,p.z*poreF)+o));
 return c*(1.-po*poreK);}
// 広葉樹の板。繊維は y の向き。丸太(芯 = pith。taper = 先細りと曲がり)を板に挽いた面として、年輪の線・導管の短い線・細い繊維を出す
// freq = 1 目盛りの年輪の数、ringK = 年輪の濃さ、poreK = 導管の濃さ
vec3 plank(vec3 p,vec3 A,vec3 B,vec2 pith,float taper,float freq,float ringK,float fibK,float poreK,float seed){
 vec3 o=vec3(seed*3.71,seed*1.93,seed*5.37);
 // 芯は y に沿って少しずつ動く(木の曲がりと先細り)。板の面と年輪が斜めに交わり、板目の山形になる
 vec2 c=pith+vec2((vn(vec3(p.y*.11,1.,2.)+o)-.5)*1.5+(vn(vec3(p.y*.33,4.,2.)+o)-.5)*.35,p.y*taper+(vn(vec3(p.y*.16,7.,3.)+o)-.5)*1.1);
 vec2 d=vec2(p.x,p.z)-c; float r=length(d); vec2 u=d/max(r,.001);
 // 幹のうねり(大きい・中くらい)と、繊維 1 本ずつのずれ(年輪の線の縁がわずかにほつれる)
 r+=(vn(vec3(u*1.6+r*.12,p.y*.13)+o)-.5)*.5+(vn(vec3(u*4.5+r*.3,p.y*.3)+o)-.5)*.1;
 float fr=(vn(vec3(p.x*30.,p.y*.7,p.z*30.)+o)-.5)*.6+(vn(vec3(p.x*70.,p.y*1.6,p.z*70.)+o)-.5)*.4;
 r+=fr*.05;
 float R=r*freq; R+=(vn(vec3(R*.21,3.,5.)+o)-.5)*3.6+(vn(vec3(R*.63,9.,5.)+o)-.5)*.9; // 年ごとに幅が違う
 float n=floor(R),k=R-n,hr=h31(vec3(n,7.,seed+2.)),aa=clamp(fwidth(R),0.,1.);
 // 1 年分: 明るい春の材 → だんだん濃い夏の材 → 次の年の春の材へ、短い間で戻る。濃さは年と場所で違う
 float rise=smoothstep(.15,.95,k),fall=1.-smoothstep(.93-aa*.4,1.,k),ring=pow(rise,1.7)*fall;
 ring=mix(ring,.3,smoothstep(.35,.9,aa));
 ring*=(.35+.9*hr)*(.55+.9*vn(vec3(u*2.5,p.y*.25+n*.37)+o));
 // 繊維: 細くて長い筋を、太さを変えて重ねる
 float f=(vn(vec3(p.x*15.,p.y*.35,p.z*15.)+o)-.5)*.5+fr*1.1+(vn(vec3(p.x*135.,p.y*3.2,p.z*135.)+o)-.5)*.55;
 float tone=fbm(vec3(p.x*.5,p.y*.08,p.z*.5)+o*2.)-.5;
 vec3 col=mix(A,B,clamp(ring*ringK+tone*.6*ringK+.1+fr*.22*ringK,0.,1.));
 col*=1.+f*fibK;
 // 導管: 春の材に多い、髪の毛のように細く短い濃い線
 float sp=(1.-smoothstep(.05,.6,k))*(.4+.6*hr),dn=mix(.79,.67,sp);
 float p1=smoothstep(dn,dn+.13,vn(vec3(p.x*104.,p.y*1.9,p.z*104.)+o*1.3)),p2=smoothstep(dn,dn+.13,vn(vec3(p.x*140.+3.,p.y*3.3,p.z*140.)+o*1.7));
 return mix(col,B*B/max(A,vec3(.02))*.9,max(p1,p2*.75)*poreK);}
`;
const v3 = (c) => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
const f1 = (n) => Number(n).toFixed(4);
export const WOODS = {
  kaya: { A: '#e3c692', B: '#bf985f', pith: [60, -12], freq: 8.5, warp: .22, ringK: .36, fibre: 34, fibK: .1, poreF: 60, poreK: .1, rough: .52, coat: .12 },
  koma: { A: '#ecd4a6', B: '#cda570', pith: [7, -3], freq: 8.5, warp: .3, ringK: .42, fibre: 46, fibK: .09, poreF: 90, poreK: .06, rough: .42, coat: .3 },
  walnut: { A: '#875c3e', B: '#4a2e1e', pith: [.8, -3.4], taper: .08, freq: 7, ringK: .75, fibK: .26, poreK: .4, rough: .45, coat: .35 },
  darkframe: { A: '#5b3420', B: '#2f1910', pith: [3.2, -3], taper: .05, freq: 7, ringK: .7, fibK: .24, poreK: .4, rough: .38, coat: .5 },
  maple: { A: '#dfc79e', B: '#c0a072', pith: [2.6, -4.4], taper: .06, freq: 6, ringK: .42, fibK: .1, poreK: .14, rough: .45, coat: .35 },
  boxwood: { A: '#ecdcb8', B: '#cfb284', pith: [1.2, 2], freq: 5, warp: .3, ringK: .35, fibre: 30, fibK: .06, poreF: 60, poreK: .03, rough: .34, coat: .55 },
  ebony: { A: '#4b3a30', B: '#271b15', pith: [1.2, 2], freq: 5, warp: .3, ringK: .5, fibre: 30, fibK: .25, poreF: 60, poreK: .1, rough: .3, coat: .75 },
  oak: { A: '#cba273', B: '#8f6540', pith: [.5, -3.6], taper: .09, freq: 8, ringK: .6, fibK: .2, poreK: .4, rough: .42, coat: .4 },
  cherry: { A: '#a8623a', B: '#6e3519', pith: [2.4, -3.4], taper: .06, freq: 7, ringK: .6, fibK: .18, poreK: .3, rough: .38, coat: .5 },
};
// 色は「目に優しい色合い」(2026-12-21 ユーザーの指示): 真っ白・真っ黒・どぎつい赤や青を使わず、彩度と木目の濃さを抑える。駒の見分けは明るさの差で保つ
// 木の色を求める式(GLSL)。seed は式でもよい(マスごとに木目を変える時)
export const woodExpr = (name, seed = 1, q = 'q', o = {}) => { const w = { ...WOODS[name], ...o }, sd = typeof seed === 'number' ? f1(seed) : seed; if (w.taper != null) return `plank(${q},${v3(w.A)},${v3(w.B)},vec2(${f1(w.pith[0])},${f1(w.pith[1])}),${f1(w.taper)},${f1(w.freq)},${f1(w.ringK)},${f1(w.fibK)},${f1(w.poreK)},${sd})`; return `wood(${q},${v3(w.A)},${v3(w.B)},vec2(${f1(w.pith[0])},${f1(w.pith[1])}),${f1(w.freq)},${f1(w.warp)},${f1(w.ringK)},${f1(w.fibre)},${f1(w.fibK)},${f1(w.poreF)},${f1(w.poreK)},${sd})`; };
let matKey = 0;
// 木の材質。map = 物の座標 → 木の座標(繊維は y)。ink = 彫って塗った字(canvas。横 w・縦 h の板のまん中が原点)
export function woodMat(name, o = {}) {
  const w = { ...WOODS[name], ...o }, m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: w.rough, clearcoat: w.coat, clearcoatRoughness: .3, envMapIntensity: w.env ?? .5 });
  const key = 'wood' + (++matKey);
  m.onBeforeCompile = (sh) => {
    if (o.ink) Object.assign(sh.uniforms, { uInk: { value: o.ink.tex } });
    if (o.paint) Object.assign(sh.uniforms, { uPaint: { value: o.paint.tex }, uRelief: { value: o.paint.relief } });
    sh.vertexShader = 'varying vec3 vP;varying vec3 vN0;varying vec3 vOX;varying vec3 vOY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vN0=normal;vOX=normalMatrix*vec3(1,0,0);vOY=normalMatrix*vec3(0,1,0);');
    const inkF = o.ink ? `uniform sampler2D uInk;\nvec2 inkUv(){return vP.xy/vec2(${f1(o.ink.w)},${f1(o.ink.h)})+.5;}\nfloat inkOn(){return step(.5,vN0.z);}\n` : '';
    // paint = 盤の上の面に塗る色(canvas。透明の所は木のまま。木目が少し透ける)と、彫りの深さ(白 = 高い、黒 = 低い)
    const P = o.paint, paintF = P ? `uniform sampler2D uPaint;uniform sampler2D uRelief;\nvec2 ptUv(){return (vP.xy-vec2(${f1(P.x || 0)},${f1(P.y || 0)}))/vec2(${f1(P.w)},${f1(P.h)})+.5;}\nfloat ptOn(){return step(.5,vN0.z);}\n` : '';
    sh.fragmentShader = 'varying vec3 vP;varying vec3 vN0;varying vec3 vOX;varying vec3 vOY;\n' + NOISE + inkF + paintF + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
       { vec3 q=${w.map || 'vP'}; vec3 wc; ${w.expr || `wc=${woodExpr(name, w.seed || 1, 'q', o)};`} diffuseColor.rgb*=wc;
       ${w.post || ''}
       ${P ? `vec4 pc=texture2D(uPaint,ptUv()); float lum=dot(wc,vec3(.3,.6,.1))/dot(${v3(w.A)},vec3(.3,.6,.1)); diffuseColor.rgb=mix(diffuseColor.rgb,pc.rgb*mix(1.,lum,${f1(P.grain ?? .5)}),pc.a*ptOn());` : ''}
       ${o.ink ? `float ik=texture2D(uInk,inkUv()).r*inkOn(); diffuseColor.rgb=mix(diffuseColor.rgb,${v3(o.ink.color)},ik*.97);` : ''} }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
       ${o.ink ? 'float ig=texture2D(uInk,inkUv()).r*inkOn(); material.clearcoat*=1.-ig*.85; material.specularColor*=1.-ig*.7;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
       ${P ? `{ vec2 u=ptUv(); vec2 e=vec2(1.5)/vec2(textureSize(uRelief,0)); vec2 g=vec2(texture2D(uRelief,u+vec2(e.x,0)).g-texture2D(uRelief,u-vec2(e.x,0)).g,texture2D(uRelief,u+vec2(0,e.y)).g-texture2D(uRelief,u-vec2(0,e.y)).g); normal=normalize(normal-(normalize(vOX)*g.x+normalize(vOY)*g.y)*${f1(P.depth ?? 1)}*ptOn()); }` : ''}
       ${o.ink ? `{ vec2 u=inkUv(); float e=.006; vec2 g=vec2(texture2D(uInk,u+vec2(e,0)).g-texture2D(uInk,u-vec2(e,0)).g,texture2D(uInk,u+vec2(0,e)).g-texture2D(uInk,u-vec2(0,e)).g); normal=normalize(normal+normalize(vOX)*g.x*${f1(o.ink.depth)}*inkOn()+normalize(vOY)*g.y*${f1(o.ink.depth)}*inkOn()); }` : ''}`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
// つやのある物。光は何十枚もの向きに分けて重ねるので、1 つずつの光の点が粒々に写らないように、つやは部屋の映り込み(環境)だけで付ける
const NOSPEC = THREE.ShaderChunk.lights_physical_pars_fragment.replace(/clearcoatSpecularDirect \+= [^;]+;/, '').replace(/reflectedLight\.directSpecular \+= [^;]+;/g, '');
if (NOSPEC.length === THREE.ShaderChunk.lights_physical_pars_fragment.length) throw new Error('つやの式が見つからない(three.js の版が変わった)');
export const plain = (color, o = {}) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: .4, clearcoat: .3, clearcoatRoughness: .2, envMapIntensity: .6, ...o }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', NOSPEC); }; m.customProgramCacheKey = () => 'nospec'; return m; };

// ------------------------------------------------------------------ 描く道具
let renderer = null, env = null;
function getRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const st = new THREE.Scene(); st.background = new THREE.Color('#6f6860');
  for (const [p, s, c, k] of [[[-5, 5, 6], [5, 5], 0xfff1dc, 7], [[6, 2, 5], [3, 5], 0xdfeaff, 2.2], [[0, -7, 4], [8, 2], 0xffffff, 1.2]]) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(...s), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); pl.material.color.multiplyScalar(k); pl.position.set(...p); pl.lookAt(0, 0, 0); st.add(pl);
  }
  const g = new THREE.PMREMGenerator(renderer); env = g.fromScene(st, .03).texture; return renderer;
}
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const enc = (x) => (x <= .0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - .055);
const shoulder = (x) => (x < .72 ? x : .72 + .28 * (1 - Math.exp(-(x - .72) / .28)));
// 台に落ちた影だけをなめらかにする(光を何枚も重ねた時の段々を消す)。物の所は触らない
function smoothShadow(acc, W, H, N, r) {
  if (r < 1) return;
  const n = W * H, obj = new Uint8Array(n); for (let i = 0; i < n; i++) if (acc[i * 4 + 3] / N > .7) obj[i] = 1;
  const near = new Uint8Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!obj[y * W + x]) continue; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H) near[Y * W + X] = 1; } }
  let v = new Float32Array(n), w = new Float32Array(n); for (let i = 0; i < n; i++) if (!near[i]) { v[i] = acc[i * 4 + 3]; w[i] = 1; }
  const box = (s, len, lines, step, jump) => { const o = new Float32Array(n); for (let l = 0; l < lines; l++) { let sum = 0; const at = (k) => (k < 0 || k >= len ? 0 : s[l * jump + k * step]); for (let k = -r; k <= r; k++) sum += at(k); for (let k = 0; k < len; k++) { o[l * jump + k * step] = sum; sum += at(k + r + 1) - at(k - r); } } return o; };
  for (let t = 0; t < 2; t++) { v = box(box(v, W, H, 1, W), H, W, W, 1); w = box(box(w, W, H, 1, W), H, W, W, 1); }
  for (let i = 0; i < n; i++) if (!near[i] && w[i] > 0) { const a = v[i] / w[i], k = i * 4, old = acc[k + 3]; const f = old > 1e-6 ? a / old : 0; acc[k] = f ? acc[k] * f : 0; acc[k + 1] = f ? acc[k + 1] * f : 0; acc[k + 2] = f ? acc[k + 2] * f : 0; acc[k + 3] = f ? a : 0; }
}
// view = { phi, d, l, r, b, t }(board-art.js のカメラと同じ意味。l〜t は描く四角)、px = 1 単位の画素
export async function shoot(root, view, px, o = {}) {
  const R = getRenderer(), W = Math.round((view.r - view.l) * px), H = Math.round((view.t - view.b) * px), N = o.samples || 32;
  const scene = new THREE.Scene(); scene.environment = env; scene.add(root);
  if (o.ground !== false) { // 影だけを受ける台(透明)
    const g = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: o.shadow ?? .5 })); g.position.z = o.floor ?? .014; g.receiveShadow = true; g.material.color.set(0x1c0f06); scene.add(g);
  }
  root.traverse((m) => { if (m.isMesh) { m.castShadow = m.userData.noCast ? false : true; m.receiveShadow = true; } });
  const a = view.phi * Math.PI / 180, S = Math.sin(a), C = Math.cos(a), cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false;
  const pos = new THREE.Vector3(0, -view.d * C, view.d * S); const mtx = new THREE.Matrix4().lookAt(pos, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, S, C)); mtx.setPosition(pos); cam.matrix.copy(mtx); cam.matrixWorld.copy(mtx); cam.matrixWorldInverse.copy(mtx).invert();
  cam.updateMatrixWorld = () => {};
  const span = o.span || 8, mk = (size) => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(size, size); const c = l.shadow.camera; c.left = c.bottom = -span; c.right = c.top = span; c.near = .1; c.far = 80; l.shadow.bias = -.0004; l.shadow.normalBias = o.nbias ?? .012; scene.add(l, l.target); return l; };
  const key = mk(o.map || 2048), sky = mk(o.map || 2048);
  const fill = new THREE.DirectionalLight('#ffe9cf', o.fillI ?? .75); fill.position.set(2, -14, 6); scene.add(fill, fill.target);
  const kd = new THREE.Vector3(...(o.key || [-.78, .2, 1.02])).normalize(), t1 = new THREE.Vector3().crossVectors(kd, new THREE.Vector3(0, 0, 1)).normalize(), t2 = new THREE.Vector3().crossVectors(kd, t1);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: true, samples: 0 });
  const acc = new Float32Array(W * H * 4), buf = new Float32Array(W * H * 4), nr = 1, near = nr / view.d;
  for (let i = 0; i < N; i++) {
    const jx = (halton(i + 1, 2) - .5) / px, jy = (halton(i + 1, 3) - .5) / px;
    cam.projectionMatrix.makePerspective((view.l + jx) * near, (view.r + jx) * near, (view.t + jy) * near, (view.b + jy) * near, nr, 200); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const u = halton(i + 1, 5), v = halton(i + 1, 7) * Math.PI * 2, rr = Math.sqrt(u) * (o.soft ?? .16);
    const dir = kd.clone().addScaledVector(t1, Math.cos(v) * rr).addScaledVector(t2, Math.sin(v) * rr).normalize();
    key.position.copy(dir).multiplyScalar(30); key.intensity = (o.keyI ?? 2.5); key.color.set(o.keyC || '#fff0dc');
    const u2 = halton(i + 1, 11), v2 = halton(i + 1, 13) * Math.PI * 2, r2 = Math.sqrt(u2 * .97), z2 = Math.sqrt(1 - r2 * r2);
    sky.position.set(Math.cos(v2) * r2 * 30, Math.sin(v2) * r2 * 30, z2 * 30); sky.intensity = (o.skyI ?? 1.25) ; sky.color.set(o.skyC || '#eef2ff');
    // 空の明かりは向きの確率を余弦で取っているので、面が水平なら強さは一定。傾いた面のために 1/cos を掛けて戻す
    sky.intensity /= Math.max(z2, .22);
    R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, cam);
    R.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    for (let k = 0; k < acc.length; k++) acc[k] += buf[k];
    if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0));
  }
  R.setRenderTarget(null); rt.dispose();
  smoothShadow(acc, W, H, N, Math.round(px * (o.blur ?? .03)));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), ex = o.exposure ?? 1, cut = o.cut ?? 0; // cut = 遠くまで広がるごく薄い影を消す量
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const s = ((H - 1 - y) * W + xx) * 4, d = (y * W + xx) * 4, al = acc[s + 3] / N; if (al <= .0005) continue; for (let q = 0; q < 3; q++) im.data[d + q] = Math.round(255 * enc(shoulder(Math.max(0, acc[s + q] / N / al * ex)))); let f = 1; if (al < .995) { const e = Math.min(xx, y, W - 1 - xx, H - 1 - y) / (px * (o.fade ?? .16)); f = e >= 1 ? 1 : e * e * (3 - 2 * e); } im.data[d + 3] = Math.round(255 * Math.min(1, Math.max(0, al - (al < .995 ? cut * (1 - al) : 0))) * f); }
  x.putImageData(im, 0, 0); scene.remove(root);
  return c.toDataURL('image/png');
}

// ------------------------------------------------------------------ 形の道具
export const rr = (w, h, r, C = THREE.Shape) => { const s = new C(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
// 面取りした板(上の面が z = 0、厚み t)
export function slab(w, h, t, r, bev, mat, holes = []) {
  const s = rr(w - 2 * bev, h - 2 * bev, Math.max(.001, r - bev)); holes.forEach((q) => s.holes.push(q));
  const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bev, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 4, curveSegments: 24 }); g.translate(0, 0, -t + bev);
  return new THREE.Mesh(g, mat);
}
export { THREE };

// 塗りと彫りの canvas を作る。draw(x, rx) に、盤の座標(単位は U 分の 1。左上が原点、y は下)で描く道具を渡す
export function paintMaps(w, h, scale, draw, o = {}) {
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale); const x = c.getContext('2d'); x.scale(scale, scale); return [c, x]; };
  const [pc, px] = mk(), [rc, rx] = mk(); rx.fillStyle = '#fff'; rx.fillRect(0, 0, w, h); draw(px, rx);
  if (o.blur) { const [bc, bx] = mk(); bx.setTransform(1, 0, 0, 1, 0, 0); bx.filter = `blur(${o.blur}px)`; bx.drawImage(rc, 0, 0); rc.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); rx.drawImage(bc, 0, 0); }
  const t = (c, srgb) => { const q = new THREE.CanvasTexture(c); if (srgb) q.colorSpace = THREE.SRGBColorSpace; q.generateMipmaps = true; q.minFilter = THREE.LinearMipmapLinearFilter; q.anisotropy = 4; return q; };
  return { tex: t(pc, true), relief: t(rc, false) };
}
