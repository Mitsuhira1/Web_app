/* 人生すごろくの立体の盤(2026-12-28): 土地の板を重ねた盤に、道・町・山・海・灯台。車・ルーレット・家・お札の動き。
 * 規則・絵・進め方(カード・順番)は持たない。life.mjs が、ここの部品(stage)を順に動かす。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as M from './life-map.mjs';
import * as K from './life-models.mjs';
import * as SP from './life-spin.mjs';
import { TILES, GOAL, START } from '../../core/games/life-data.mjs';
import { life } from './life.mjs';
const { THREE, V } = T, { Bag } = K;
const HW = M.W / 2, HD = M.D / 2, SEA = -.15, ROAD = .07, FLOOR = -.44;
export const TOP = ROAD;
const planar = (g) => { const p = g.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = (p.getX(i) + HW) / M.W; u[i * 2 + 1] = 1 - (p.getZ(i) + HD) / M.D; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };
const shapeGeo = (P0, holes = []) => { const s = new THREE.Shape(P0.map(([x, z]) => new THREE.Vector2(x, -z))); for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z)))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return planar(g); };
/** 輪郭の側面(板の切り口) */
function wall(P0, y0, y1, open = false) { const p = [], N = P0.length; for (let i = 0; i < (open ? N - 1 : N); i++) { const a = P0[i], b = P0[(i + 1) % N]; p.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; }
const side = (line, w, n = 0) => line.p.map((p, i) => { const a = line.p[Math.max(0, i - 1)], b = line.p[Math.min(line.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * w, p[1] + (b[0] - a[0]) / l * w]; });
function ribbon(line, w, y) { const A = side(line, w), B = side(line, -w), p = [], idx = []; A.forEach((a, i) => { p.push(a[0], y, a[1], B[i][0], y, B[i][1]); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal; if (n.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); } return planar(g); }

let paper = null, paperTurn = null;
function print(turn, lite) { // 盤の絵(1 枚の大きい canvas)
  const q = lite ? 92 : Math.min(150 * T.fineness(), 4096 / Math.max(M.W, M.D)), W = Math.min(4096, Math.round(M.W * q)), H = Math.min(4096, Math.round(M.D * q));
  if (paper && paperTurn === turn + ':' + W) return paper;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.scale(W / M.W, H / M.D); g.translate(HW, HD); M.drawBoard(g, { turn });
  if (paper) paper.dispose(); paper = new THREE.CanvasTexture(c); paper.colorSpace = THREE.SRGBColorSpace; paper.anisotropy = 16; paperTurn = turn + ':' + W; return paper;
}

function land(sc, map) {
  const card = (o = {}) => T.phy(Object.assign({ map, roughness: .74, clearcoat: .1, clearcoatRoughness: .5 }, o)), cut = T.std({ color: '#d9bd8c', roughness: .8, side: THREE.DoubleSide });
  // 海の板(つやのある刷り)
  const base = T.loft(T.rounded(T.rectPts(M.W, M.D), .3, 6), [{ y: FLOOR + .04, d: .03 }, { y: FLOOR + .07, d: 0 }, { y: SEA, d: 0 }]); planar(base); sc.add(T.mesh(base, T.phy({ map, roughness: .16, clearcoat: .9, clearcoatRoughness: .1, envMapIntensity: 1.2 }), { cast: false }));
  // 陸の板
  sc.add(T.mesh(shapeGeo(M.LAND, [M.COVE]), card(), { cast: false })); sc.add(T.mesh(T.merge2([wall(M.LAND, SEA, 0), wall(M.COVE, SEA, 0)]), cut));
  // 道: 陸より 1 枚高い板。海の上では橋になる
  const w = (M.RW + .3) / 2, road = [], edge = []; for (const k in M.ROAD) { road.push(ribbon(M.ROAD[k], w, ROAD)); edge.push(wall(side(M.ROAD[k], w), k === 'sea' ? -.06 : 0, ROAD, true), wall(side(M.ROAD[k], -w), k === 'sea' ? -.06 : 0, ROAD, true)); }
  for (const id of M.BED) { const o = M.shapeOf(id, -.15); const s = shapeGeo(o); s.translate(0, ROAD + .0004, 0); road.push(s); edge.push(wall(o, id === GOAL ? SEA : 0, ROAD)); } for (const g of road) sc.add(T.mesh(g, sc.roadMat = sc.roadMat || card({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))); sc.add(T.mesh(T.merge2(edge), cut));
  // 木の額縁
  const wood = T.phy({ map: T.tex('walnut'), color: new THREE.Color(1.9, 1.32, .86), roughness: .42, clearcoat: .3, clearcoatRoughness: .3 });
  sc.add(T.mesh(P.moulding(M.W, M.D, [[-.02, SEA - .03], [-.02, .1], [.03, .135], [.16, .135], [.22, .09], [.24, FLOOR]], { r0: .3, r1: .5, seg: 10 }), wood));
}
function scenery(sc, face) { // face = 建物の向き(縦長の画面では 90 度回す)
  const B = new Bag(), put = (f, x, z, s = 1, r = 0) => { B.in(x, 0, z, face + r, s); f(B); B.out(); };
  put(K.station, M.STATION[0] + .02, M.STATION[1], .96); put(K.school, M.SCHOOL[0], M.SCHOOL[1], face ? .6 : .92); put(K.hall, M.HALL[0], M.HALL[1], .98);
  // 商店街
  const row = [[-5.55, .54, .42, '#e9c9a4', '#7a5c44', ['#c8452f', '#fffdf4']], [-4.86, .6, .94, '#8fb0b8', '#5d7f86', null, { flat: 1, sign: '#e2ab2b' }], [-4.12, .58, .5, '#f3e6cb', '#b8402e', ['#3f7048', '#fffdf4']], [-3.0, .56, .44, '#d9a87c', '#5d7f9e', ['#e2ab2b', '#fffdf4']], [-2.36, .5, .74, '#e8d2c0', '#96604a', ['#2f4a6b', '#fffdf4'], { flat: 1 }], [-1.32, .62, 1.0, '#c9b9a6', '#8a7a66', null, { flat: 1, sign: '#c8452f' }]];
  for (const [x, w, h, a, b, c, o] of row) put((q) => K.shop(q, w, h, a, b, c, o), x, 4.62); for (const [x, z, s] of [[-3.55, 4.4, .8], [-1.8, 4.4, .72], [-5.1, 5.62, .55], [-4.4, 5.62, .5], [-2.6, 5.62, .55], [-1.0, 5.6, .55]]) K.tree(B, x, z, s, x > -2 ? '#7aa857' : '#5c9150');
  for (const [x, c] of [[-3.75, '#c8452f'], [-2.0, '#4b86b4']]) put((q) => { q.box(.26, .1, .13, c, 0, .04, 0, .03); q.box(.14, .07, .115, '#cfe4e6', -.01, .13, 0, .02); for (const u of [-.08, .08]) q.cyl(.03, .03, .14, '#2e2825', u, .035, -.07, 10, [Math.PI / 2, 0, 0]); }, x, 5.4);
  // 大学の木・桜
  for (const [x, z, s, c] of [[-7.85, 1.15, .95, '#e8a09c'], [-7.7, 2.1, .8, '#edb4ae'], [-4.55, 1.05, .85, '#d9b23f'], [-4.15, 1.9, .95, '#5c9150'], [-3.55, 1.3, .8, '#6aa35b'], [-7.2, 2.35, .6, '#5c9150'], [-4.9, 2.35, .6, '#6aa35b']]) K.tree(B, x, z, s, c);
  // 里: 田んぼ・納屋・神社
  put(K.barn, 5.75, -1.05, .82, -.1); put((q) => { q.in(0, 0, -.22).ball(0.0001, '#fff'); K.shrine(q); q.out(); q.in(0, 0, .3); K.torii(q, .8); q.out(); }, 2.55 + .2, -1.02 + .02, .8); put(K.scarecrow, 4.45, -2.0, .9); put(K.scarecrow, 3.35, -1.15, .7, .5);
  for (const [x, z, s] of [[2.15, -2.3, .8], [2.2, -1.75, .6]]) K.tree(B, x, z, s);
  // 夕日の丘と山
  K.hills(B, M.smooth([[-7.9, -5.05], [-7.1, -5.62], [-6.1, -5.45], [-5.2, -5.66], [-4.1, -5.6], [-3.1, -5.3], [-3.0, -4.75], [-3.6, -4.45], [-4.4, -4.5], [-5.2, -4.62], [-6.2, -4.72], [-7.2, -4.66]], true, 6), [.1, .2], ['#c6b06c', '#cfba78'], .1);
  B.put(peak(1.0, 1.35), '#a68f6c', -4.35, .15, -5.03, null, [1, 1, .72]); B.put(peak(.8, .95), '#b39b74', -5.75, .15, -5.08, null, [1, 1, .75]); B.put(peak(.62, .62), '#b9a37a', -3.45, .15, -4.98, null, [1, 1, .8]); B.put(peak(.42, .57, .62), '#fbf7ec', -4.35, .935, -5.03, null, [1, 1, .72]); B.put(peak(.27, .33, .62), '#fbf7ec', -5.75, .775, -5.08, null, [1, 1, .75]);
  for (const [x, z, s] of [[-7.6, -5.2, .7], [-7.1, -4.95, .85], [-6.75, -5.35, .7], [-5.0, -4.72, .6], [-3.1, -5.2, .6], [-4.75, -3.05, .0001], [-3.35, -3.6, .75], [-3.0, -4.1, .6], [-3.55, -4.05, .6], [-3.2, -2.9, .65]]) K.pine(B, x, z, s, z < -4.6 ? '#4f7a50' : '#3f7350');
  { const [gx, gz] = [M.SPOT[GOAL].x, M.SPOT[GOAL].z]; if (face) put(K.lighthouse, gx + .42, gz - .42, 1.0); else put(K.lighthouse, ...M.LIGHT, 1.06); } B.ball(.2, '#9c937f', M.LIGHT[0] - .5, SEA, M.LIGHT[1] - .1, [1.2, .6, 1], 8); B.ball(.14, '#a9a08c', M.LIGHT[0] - .3, SEA, M.LIGHT[1] - .45, [1.2, .6, 1], 8);
  B.in(-7.55, SEA + .01, -1.6, .5, .85); K.sail(B, '#e2ab2b'); B.out(); B.in(-5.35, SEA + .01, -3.85, 2.6, .7); K.sail(B, '#fbf5e6'); B.out();
  // 海: 船・島・イルカ
  B.put(K.blob('isle', 1), '#efdca8', 4.3, SEA, -5.02, null, [.62, .13, .36]); K.palm(B.in(0, .0 - .04, 0), 4.2, -5.05, .95); B.out(); K.palm(B.in(0, -.05, 0), 4.55, -4.95, .7); B.out(); 
  B.in(3.1, SEA + .01, -5.35, 2.8, .72); K.sail(B); B.out(); B.in(9.98, SEA + .01, -4.4, 1.4, .7); K.sail(B, '#4b86b4'); B.out(); for (const [x, z] of [[9.95, -1.4], [7.7, -5.4]]) { B.cyl(.07, .05, .1, '#c8452f', x, SEA, z, 12); B.cyl(.014, .014, .16, '#fbf5e6', x, SEA + .1, z, 6); }
  // 浜と、家の並ぶ町の木
  for (const [x, z, s] of [[7.72, .0001, .0001], [2.9, -4.0, .0001], [8.02 - .28, -2.3, .55], [7.5, -4.12, .0001]]) K.palm(B, x, z, s); for (const [x, z, s] of [[.62, 5.55, .55], [2.35, 5.6, .5], [3.95, 5.6, .5], [5.42, 4.3, .72], [3.86, 2.4, .5], [5.36, 2.42, .45], [6.88, 2.42, .45], [8.38, 2.42, .45], [2.42, 1.6, .0001], [9.95, 2.35, .5], [8.05, 5.5, .6], [2.2, -.1, .6], [1.9, 2.4, .8], [2.25, 1.9, .55], [1.3, 3.5, .7], [1.85, 3.3, .55]]) K.tree(B, x, z, s, Math.round(x * 10) % 3 ? '#5c9150' : '#7aa857');
  // 橋の足と、らんかん
  const L = M.ROAD.sea, w = (M.RW + .3) / 2; for (let s = 1.9; s < L.len - .7; s += .78) { const [x, z, tx, tz] = M.along(L, s); if (M.onLand(x, z)) continue; for (const e of [-1, 1]) { const X = x - tz * w * e * .97, Z = z + tx * w * e * .97; B.cyl(.032, .032, .13, '#fbf5e6', X, ROAD - .01, Z, 8); B.ball(.036, '#c8452f', X, ROAD + .135, Z, null, 8); B.cyl(.05, .05, .1, '#8a6b48', X, SEA, Z, 8); } }
  for (const e of [-1, 1]) { const run = []; for (let s = 1.9; s < L.len - .7; s += .12) { const [x, z, tx, tz] = M.along(L, s); if (!M.onLand(x, z)) run.push(V(x - tz * w * e * .97, ROAD + .085, z + tx * w * e * .97)); } if (run.length > 4) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), run.length * 2, .012, 5); g.deleteAttribute('uv'); B.put(g, '#fbf5e6'); } }
  sc.add(B.mesh());
  // 動かす物: 沖の船・イルカ
  const own = (f, x, y, z, r, s) => { const b = new Bag(), g = new THREE.Group(); f(b); b.mesh(null, { parent: g }); g.position.set(x, y, z); g.rotation.y = r; g.scale.setScalar(s); sc.add(g); g.userData.home = g.position.clone(); return g; };
  sc.ferry = own(K.ferry, 1.35, SEA + .01, -5.05, .06, .95); sc.dolphins = [own((b) => K.dolphin(b, 0, 0, 0), 6.2, SEA, -5.1, .15, .8), own((b) => K.dolphin(b, 0, 0, 0), 5.7, SEA, -4.85, .1, .6)];
}
/** ごつごつした山の形 */
function peak(r, h, k = 1) { const n = 9, rows = 5, g = new THREE.CylinderGeometry(.015, r, h, n, rows); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.round(Math.atan2(z, x) / (Math.PI * 2 / n)), row = Math.round((y / h + .5) * rows), e = row === 0 || row === rows ? 1 : 1 + (T.rnd(a * 3.1 + row * 7.7 + r * 5) - .5) * .5; p.setXYZ(i, x * e, y + h / 2, z * e); } g.deleteAttribute('uv'); const f = g.toNonIndexed(); f.computeVertexNormals(); void k; return f; }

// ------------------------------------------------------------ ルーレット
const { WCOL, WR } = M;
export function faceCanvas(px = 860) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), R = px / 2; g.translate(R, R); g.lineJoin = 'round';
  for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2; g.fillStyle = WCOL[k % 5]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a - Math.PI / 10, a + Math.PI / 10); g.closePath(); g.fill(); g.strokeStyle = '#f3e6c6'; g.lineWidth = px * .008; g.stroke();
    g.save(); g.rotate(a + Math.PI / 2); g.translate(0, -R * .72); g.font = `900 ${px * .125}px "Zen Maru Gothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = px * .02; g.strokeStyle = 'rgba(58,42,34,.85)'; g.strokeText(k + 1, 0, 0); g.fillStyle = '#fffaf0'; g.fillText(k + 1, 0, 0); g.restore(); }
  g.strokeStyle = '#f3e6c6'; g.lineWidth = px * .012; g.beginPath(); g.arc(0, 0, R * .985, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, R * .40, 0, 7); g.fillStyle = '#f3e6c6'; g.fill(); g.strokeStyle = '#3a2a22'; g.lineWidth = px * .006; g.stroke(); return c;
}
function wheel(sc, face) {
  const G = new THREE.Group(); G.position.set(M.WHEEL[0], 0, M.WHEEL[1]); G.rotation.y = face; sc.add(G); const up = new THREE.Group(); G.add(up);
  const wood = T.phy({ map: T.tex('walnut'), color: new THREE.Color(1.9, 1.32, .86), roughness: .4, clearcoat: .35, clearcoatRoughness: .25 }), brass = T.std({ color: '#d8b05a', metalness: .85, roughness: .3, envMapIntensity: 2 });
  const ring = T.lathe(T.curve([[0, 0], [2.1, 0, 'c'], [2.2, .03], [2.23, .1], [2.2, .17], [2.1, .2], [2.0, .19, 'c'], [1.95, .1, 'c'], [0, .1]]), 72); T.mesh(ring, wood, { parent: up });
  const rot = new THREE.Group(); rot.position.y = .13; up.add(rot); const tx = new THREE.CanvasTexture(faceCanvas(Math.min(1600, Math.round(860 * T.fineness())))); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16;
  const face1 = new THREE.CircleGeometry(WR, 72); face1.rotateX(-Math.PI / 2); { const p = face1.attributes.position; void p; } T.mesh(T.lathe([[0, 0], [WR, 0], [WR, 0], [WR, .06], [WR - .01, .07], [WR - .01, .07], [0, .07]], 72), T.std({ color: '#e9ddc4', roughness: .5 }), { parent: rot }); const fmat = T.phy({ map: tx, roughness: .3, clearcoat: .6, clearcoatRoughness: .15 }), blur = { value: 0 }; // 速く回っている間は、1 コマの間に動いた分だけ絵をずらして重ねる(残像)
  fmat.onBeforeCompile = (h) => { h.uniforms.uBlur = blur; h.fragmentShader = 'uniform float uBlur;\n' + h.fragmentShader.replace('#include <map_fragment>', `{ vec4 c = vec4(0.); vec2 q = vMapUv - .5; if (uBlur < .004) c = texture2D(map, vMapUv); else { for (int i = 0; i < 20; i++) { float a = uBlur * (float(i) / 19. - .5), s = sin(a), k = cos(a); c += texture2D(map, vec2(q.x * k - q.y * s, q.x * s + q.y * k) + .5); } c /= 20.; } diffuseColor *= c; }`); };
  const fm = T.mesh(face1, fmat, { parent: rot, cast: false }); fm.position.y = .074;
  const pins = new Bag(); for (let k = 0; k < 10; k++) { const a = (k + .5) * Math.PI / 5; pins.cyl(.03, .026, .15, '#e3c06a', Math.sin(a) * (WR - .09), .07, -Math.cos(a) * (WR - .09), 10); } const pinM = pins.mesh(T.std({ vertexColors: true, metalness: .7, roughness: .3, envMapIntensity: 1.8 }), { parent: rot }), ghosts = [-.5, -.25, .25, .5].map((f) => { const g = new THREE.Mesh(pinM.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .7, roughness: .3, envMapIntensity: 1.8, transparent: true, depthWrite: false })); g.userData.f = f; g.visible = false; rot.add(g); return g; });
  const knob = new THREE.Group(); rot.add(knob); T.mesh(T.lathe(T.curve([[0, .07], [.44, .07, 'c'], [.46, .1], [.36, .15], [.2, .2], [.15, .3], [.19, .4], [.17, .5], [.08, .55], [0, .56]]), 32), T.phy({ color: '#b8402e', roughness: .3, clearcoat: .7, clearcoatRoughness: .15 }), { parent: knob }); T.mesh(new THREE.SphereGeometry(.05, 12, 10), brass, { parent: knob, at: [0, .575, 0] });
  // はじき板(奥)
  const post = new Bag(); post.box(.34, .3, .16, '#6b4329', 0, .1, -2.13, .04); post.mesh(T.phy({ vertexColors: true, roughness: .45, clearcoat: .3 }), { parent: up }); const flap = new THREE.Group(); flap.position.set(0, .33, -2.13); up.add(flap); const fl = T.loft(T.rounded([[-.12, -.04], [.12, -.04], [.05, .42], [-.05, .42]], [.04, .04, .04, .04], 4), [{ y: 0, d: 0 }, { y: .045, d: 0 }, { y: .055, d: .012, a: 1.5 }], { base: true }); T.mesh(fl, T.phy({ color: '#f3e6c6', roughness: .35, clearcoat: .5 }), { parent: flap }); T.mesh(new THREE.SphereGeometry(.055, 14, 10), brass, { parent: flap, at: [0, .06, 0] });
  const w = { G, up, rot, knob, flap, blur, pinM, ghosts, a: 0, blob: null }; sc.wheel = w; setWheel(w, 0); return w;
}
/** 角度(ラジアン)に合わせる。はじき板は、ピンに押されて曲がり、外れて戻る */
export function setWheel(w, a, v = 0) { w.a = a; w.rot.rotation.y = a; const ph = ((a / (Math.PI / 5) + .5) % 1 + 1) % 1, press = ph > .74 ? Math.pow((ph - .74) / .26, 1.3) : 0, back = v > .02 ? .3 * Math.exp(-ph * 9) * Math.cos(ph * 26) : 0; w.flap.rotation.y = -(press * .42) + back * (ph < .5 ? 1 : 0); return Math.floor(a / (Math.PI / 5) + .5); }
/** 回り終わり: 残像・傾き・板の震えを消す */
function calm(w) { w.blur.value = 0; w.pinM.visible = true; for (const g of w.ghosts) g.visible = false; w.up.rotation.set(0, 0, 0); w.flap.rotation.y = 0; w.knob.position.y = 0; }
export const wheelAt = (n) => (n - 1) * Math.PI / 5;

// ------------------------------------------------------------ 動き(1 つずつの短い動きを並べて流す)
/** 動きを足す。fn(u, now): u = 0〜1。終わったら end */
function play(t, dur, fn, { delay = 0, end = null, start = null } = {}) { const t0 = performance.now() + delay; (t.anims = t.anims || []).push({ t0, dur: Math.max(1, dur), fn, end, start }); T.dirty(); return delay + dur; }
function run(t, now) { const L = t.anims; if (!L || !L.length) return false; const keep = []; t.anims = []; for (const a of L) { if (now < a.t0) { keep.push(a); continue; } if (a.start) { a.start(); a.start = null; } const u = Math.min(1, (now - a.t0) / a.dur); a.fn(u, now); if (u < 1) keep.push(a); else if (a.end) a.end(); } t.anims = keep.concat(t.anims); return t.anims.length > 0; }
const ss = T.ss, lerp = (a, b, u) => a + (b - a) * u;
const bounce = (u) => (u < .55 ? 1 - Math.pow(u / .55, 2) : u < .82 ? .14 * Math.sin((u - .55) / .27 * Math.PI) : .035 * Math.sin((u - .82) / .18 * Math.PI)); // 落ちて、2 回はずむ(1 → 0)

// ---- 車
const HAIR = ['#4a332a', '#2e2825', '#7a4e2c', '#a8703f', '#5b4030', '#8a5a2c'], KID = ['#e2ab2b', '#4b86b4', '#e8a09c', '#6aa35b', '#dd8344', '#8c6ba6'];
const SEAT = { me: [.06, .225, .095], mate: [.06, .225, -.095], kids: [[-.12, .225, .09], [-.12, .225, -.09], [-.265, .225, .09], [-.265, .225, -.09], [-.19, .3, 0], [-.05, .3, 0]] };
function person(build, at, s = 1) { const B = new Bag(), g = new THREE.Group(); build(B); B.mesh(null, { parent: g }); g.position.set(...at); g.scale.setScalar(s); g.userData.y = at[1]; return g; }
function makeCar(t, i) {
  const g = new THREE.Group(), B = new Bag(); K.carBody(B, K.CARS[i]); B.mesh(null, { parent: g }); const wheels = [];
  for (const [x, z] of [[.27, .2], [.27, -.2], [-.27, .2], [-.27, -.2]]) { const b = new Bag(), w = new THREE.Group(); b.in(0, 0, 0); b.m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); K.carWheel(b); b.out(); b.mesh(null, { parent: w }); w.position.set(x, .095, z); g.add(w); wheels.push(w); }
  const crew = new THREE.Group(); g.add(crew); crew.add(person((b) => K.peg(b, K.CARS[i], HAIR[i]), SEAT.me));
  const p = t.piece(g, 'car' + i, { foot: [1.06, .62], floor: ROAD, blobOp: .42 }); Object.assign(p, { i, wheels, crew, roll: 0, mate: 0, kids: 0 }); return p;
}
/** 番の印: 車の上に浮く下向きの矢。上から見る盤なので、画面へ向けて寝かせてある */
function makeTip(t, i) { const g = new THREE.Group(), tri = (k, y0, y1) => T.slab([[-.36 * k, -.3 * k - .02], [.36 * k, -.3 * k - .02], [0, .36 * k + .02]], .09 * k, y0, y1, .03); T.mesh(tri(1, 0, .09), T.phy({ color: '#fffaf0', roughness: .35, clearcoat: .7 }), { parent: g }); T.mesh(tri(.72, .06, .125), T.phy({ color: K.CARS[i], roughness: .3, clearcoat: .8 }), { parent: g, cast: false }); g.rotation.order = 'YXZ'; g.rotation.set(.5, VIEW[t.kind].face, 0); g.visible = false; t.root.add(g); t.applyEnv(g); return g; }
const heading = (tx, tz) => Math.atan2(-tz, tx);
/** 同じマスの車を並べた時の場所: [前後, 左右, 大きさ] */
function spread(k, n) { if (n <= 1) return [0, 0, 1]; if (n === 2) return [0, k ? -.29 : .29, .86]; if (n === 3) return [0, (1 - k) * .42, .68]; return [k < 3 ? .32 : -.32, (1 - k % 3) * .42, .6]; }
function restOf(P, i) {
  const p = P[i], o = M.SPOT[p.pos]; if (p.pos === GOAL && p.finish) { const [x, z, a] = M.PARK[p.finish - 1]; return { p: V(x, ROAD, z), q: T.yaw(-a), s: .56, floor: ROAD, a: -a }; }
  const L = P.map((q, k) => (q.pos === p.pos ? k : -1)).filter((k) => k >= 0), k = L.indexOf(i), a = heading(o.tx, o.tz); let f, l, s;
  if (p.pos === START) { f = i % 2 ? -.42 : .3; l = (1 - Math.floor(i / 2)) * -.42; s = .68; if (P.length <= 3) { f = -.05; l = (i - (P.length - 1) / 2) * .44; s = .8; } } else [f, l, s] = spread(k, L.length);
  return { p: V(o.x + o.tx * f - o.tz * l, ROAD, o.z + o.tz * f + o.tx * l), q: T.yaw(a), s, floor: ROAD, a };
}
const turnTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d; };

// ---- お札・紙吹雪
let billMat = null;
function bill() {
  if (!billMat) { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#e4ecd2'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#4f7f5c'; g.lineWidth = 4; g.strokeRect(5, 5, 118, 54); g.lineWidth = 2; g.strokeRect(10, 10, 108, 44); g.fillStyle = '#a9c79c'; g.beginPath(); g.ellipse(64, 32, 21, 17, 0, 0, 7); g.fill(); g.fillStyle = '#2f5c41'; g.font = '900 24px "Zen Maru Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('万', 64, 33); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; billMat = new THREE.MeshStandardMaterial({ map: x, side: THREE.DoubleSide, roughness: .8 }); }
  const g = new THREE.PlaneGeometry(.44, .22, 4, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos(p.getX(i) * 7) * .025); g.computeVertexNormals(); return T.mesh(g, billMat, { recv: false });
}
function fly(t, m, A0, A1, dur, delay, o = {}) { // 紙がひらひら飛ぶ
  m.visible = false; t.root.add(m); const r = T.rnd(delay + A0.x * 7 + dur), c = V((A0.x + A1.x) / 2, Math.max(A0.y, A1.y) + (o.up ?? .9), (A0.z + A1.z) / 2).add(V((r - .5) * .6, 0, (T.rnd(r * 9) - .5) * .6));
  play(t, dur, (u) => { const e = ss(0, 1, u) * .6 + u * .4, a = (1 - e) * (1 - e), b = 2 * e * (1 - e), d = e * e; m.position.set(A0.x * a + c.x * b + A1.x * d, A0.y * a + c.y * b + A1.y * d, A0.z * a + c.z * b + A1.z * d); m.rotation.set(-1.1 + Math.sin(u * 9 + r * 6) * .7, r * 6 + u * 4, Math.sin(u * 7 + r * 4) * .6); m.scale.setScalar(Math.max(.001, Math.min(1, u * 5) * (o.out ? 1 - ss(.6, 1, u) : 1 - ss(.86, 1, u) * .65))); }, { delay, start: () => { m.visible = true; }, end: () => { m.removeFromParent(); m.geometry.dispose(); if (o.end) o.end(); } });
}

// ------------------------------------------------------------ life.mjs が動かす盤
let cur = null; // { t, cars, homes, turn }
const own = (t) => t.life || (t.life = { cars: [], homes: new Map(), n: 0 });
function homeOn(t, h, i) { // 家を建てる(絵だけ)。i = 持ち主
  const L = own(t), face = VIEW[t.kind].face, B = new Bag(); B.in(0, 0, 0, face); K.HOUSE[h](B); B.out(); const g = new THREE.Group(); B.mesh(null, { parent: g });
  const edge = T.mesh(shapeGeo(T.rounded(T.rectPts(1.36, 1.12), .1), [T.rounded(T.rectPts(1.2, .96), .06).slice().reverse()]), T.std({ color: K.CARS[i], roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { parent: g, cast: false }); edge.position.set(face ? -.12 : 0, .02, face ? 0 : .12); edge.rotation.y = face; g.userData.edge = edge; // 持ち主の色の枠
  const [x, z] = M.LOTS[h]; g.position.set(x + (face ? .12 : 0), 0, z - (face ? 0 : .12)); g.userData.owner = i; t.applyEnv(g); t.root.add(g); L.homes.set(h, g); return g;
}
export const solid = {
  solid: true,
  mount(b, A, html, onTap, o) {
    const mob = shapeIs(); const def = mob ? DEF.port : DEF.land, t = T.show(def, A); if (!t) return false; def.tap = o.tap; def.moved = o.moved; def.free = true; t.fx = (now) => run(t, now); const L = own(t);
    if (L.n !== b.n || L.h !== A.handle) { for (const p of L.cars) t.drop(p); for (const g of L.homes.values()) g.removeFromParent(); L.homes.clear(); for (const g of L.tips || []) g.removeFromParent(); L.cars = Array.from({ length: b.n }, (_, i) => makeCar(t, i)); L.tips = L.cars.map((_, i) => makeTip(t, i)); L.on = -1; L.n = b.n; L.h = A.handle; t.anims = []; }
    cur = t; const [x, z] = M.WHEEL; T.board(t, A, T.hit('data-spin="1"', [x, .2, z, 4.2, 4.2, .3], o.spin, 'ルーレットを回す') + html, onTap); return document.querySelector('#boardwrap .t3view');
  },
  finish() { const t = cur; if (!t) return; t.finish(); let g = 0; while (t.anims && t.anims.length && g++ < 40) { const L = t.anims; t.anims = []; for (const a of L) { if (a.start) a.start(); a.fn(1, 0); if (a.end) a.end(); } } T.dirty(); },
  /** 動きなしで、今の様子に合わせる */
  sync(P, last) {
    const t = cur, L = own(t); this.finish(); P.forEach((p, i) => { const c = L.cars[i]; t.put(c, restOf(P, i)); this.crew(i, P, 0); }); const want = new Map(P.map((p, i) => [p.house, i]).filter(([h]) => h >= 0));
    for (const [h, g] of [...L.homes]) if (want.get(h) !== g.userData.owner) { g.removeFromParent(); L.homes.delete(h); } for (const [h, i] of want) if (!L.homes.has(h)) homeOn(t, h, i);
    if (last) { const w = t.wheel, a = wheelAt(last); if (Math.round(w.a / (Math.PI / 5)) % 10 !== last - 1) setWheel(w, a); } T.dirty();
  },
  /** 止まっている車を並べ直す */
  arrange(P, skip, k) { const t = cur, L = own(t); P.forEach((p, i) => { if (i === skip) return; const r = restOf(P, i), c = L.cars[i]; if (c.g.position.distanceTo(r.p) > .01 || Math.abs(c.g.scale.x - r.s) > .01) t.go(c, r, { dur: 240 * k, hop: .04, ease: 'plain' }); }); },
  turn(i) {
    const t = cur, L = own(t), was = L.on; L.on = i; L.tips.forEach((g, k) => { g.visible = k === i; }); if (i < 0) { T.dirty(); return; } const g = L.tips[i], c = L.cars[i], f = VIEW[t.kind].face, put = (h) => { const q = c.home || {}, r = q.p || c.g.position, s = q.s || c.g.scale.x || 1, d = .5 * s + .34; g.position.set(r.x - Math.sin(f) * d, ROAD + .5 * s + .1 + h, r.z - Math.cos(f) * d - h * (f ? 0 : .35)); if (f) g.position.x += h * .35; g.scale.setScalar(.72 + .28 * s); };
    put(0); if (was !== i) play(t, 900, (u) => put(Math.abs(Math.sin(u * Math.PI * 3)) * .55 * (1 - u))); T.dirty();
  },
  /** 道にそって走る。マスごとに小さくはずむ */
  walk(i, path, P, k, step) {
    const t = cur, L = own(t), c = L.cars[i], from = c.at0 ?? P[i].pos, ids = [from, ...path], legs = path.map((b, q) => M.leg(ids[q], b, 16)), n = path.length; const Q = P.map((p, j) => (j === i ? Object.assign({}, p, { pos: path[n - 1], finish: path[n - 1] === GOAL ? p.finish || 1 + P.filter((z) => z.finish).length : p.finish }) : p)), to = restOf(Q, i); let done = -1, ang = null; this.arrange(P.map((p, j) => (j === i ? Object.assign({}, p, { pos: -1 }) : p)), i, k);
    const o0 = {}; const dur = (200 * n + 190) * k;
    t.go(c, to, { dur, ease: (u, p, a) => {
      if (!o0.p) { o0.p = a.p.clone(); o0.s = a.s; o0.a = new THREE.Euler().setFromQuaternion(a.q, 'YXZ').y; const [x, z] = legs[0][0]; o0.d = [a.p.x - x, a.p.z - z]; const e = legs[n - 1][16]; o0.e = [to.p.x - e[0], to.p.z - e[1]]; ang = o0.a; }
      const e = .7 * u + .3 * ss(0, 1, u), d = Math.min(n - 1e-6, e * n), q = Math.floor(d), f = d - q, l = legs[q], w = f * 16, j = Math.min(15, Math.floor(w)), g = w - j, A = l[j], B = l[j + 1]; const x = lerp(A[0], B[0], g), z = lerp(A[1], B[1], g), h0 = 1 - ss(0, .8, d), h1 = ss(n - .8, n, d);
      const want = turnTo(ang, heading(lerp(A[2], B[2], g), lerp(A[3], B[3], g))); ang = lerp(ang, want, u >= 1 ? 1 : .32); const last = turnTo(ang, to.a), y = lerp(ang, last, ss(n - .35, n, d));
      p.g.position.set(x + o0.d[0] * h0 + o0.e[0] * h1, ROAD + Math.sin(f * Math.PI) * .075, z + o0.d[1] * h0 + o0.e[1] * h1); const up = Math.cos(f * Math.PI) * .055 * (u >= 1 ? 0 : 1); p.g.quaternion.setFromEuler(new THREE.Euler(0, y, up, 'YXZ')); p.g.scale.setScalar(u >= 1 ? to.s : lerp(o0.s, lerp(1, to.s, h1), ss(0, .8, d))); for (const w2 of p.wheels) w2.rotation.z = -d * 11;
      const s = Math.floor(d + .06); if (s !== done) { done = s; if (s > 0 && s < n && step) step(path[s - 1]); } if (u >= 1) { p.g.position.copy(to.p); p.g.quaternion.copy(to.q); if (step) step(path[n - 1], 1); }
    } });
    c.at0 = path[n - 1]; const arr = Math.max(0, dur - 220 * k); play(t, 1, () => {}, { delay: arr, end: () => this.arrange(Q, i, k) }); return dur;
  },
  at0(P) { own(cur).cars.forEach((c, i) => { c.at0 = P[i].pos; }); },
  /** ルーレット: 引いてから弾く → 速い間は残像 → 釘がはじき板を曲げながら遅くなる → 押し戻されて揺れて止まる(動きは life-spin.mjs の計算どおり)。tick = 釘がはじき板を越えるたび */
  spin(n, k, tick, o = {}) {
    const t = cur, w = t.wheel, U = Math.PI / 5, big = t.port ? .78 : .62, back = 400 * k, a0 = w.a, pull = .5 * U; if (w.won) w.won();
    const r = SP.choose(a0 / U + .5, n, { long: o.long !== false }), run2 = r.dur * 1000 * k; let last = null, lt = 0;
    play(t, back, (u) => { const e = ss(0, 1, u), h = ss(0, .7, u) + Math.sin(ss(.4, 1, u) * Math.PI) * .06; w.up.scale.setScalar(1 + big * h); w.up.position.y = .62 * h; setWheel(w, a0 - pull * Math.sin(e * Math.PI / 2)); w.flap.rotation.y = .3 * e; w.knob.position.y = -.05 * ss(.35, .9, u); });
    play(t, run2, (u, now) => {
      const q = SP.at(r, u * r.dur), s = q.s, sp = Math.abs(q.v), lead = u * r.dur < .11 ? 1 - ss(0, .11, u * r.dur) : 0, a = (s - .5) * U - pull * lead; w.a = a; w.rot.rotation.y = a; w.flap.rotation.y = -q.f * .5;
      const b = Math.min(.62, sp * U / 60 * .95); w.blur.value = sp > 3 ? b : 0; for (const g of w.ghosts) { g.visible = sp > 9; g.rotation.y = b * g.userData.f; g.material.opacity = .42; } w.pinM.visible = sp < 16;
      const tilt = .022 * Math.min(1, sp / 30); w.up.rotation.set(Math.sin(now * .021) * tilt, 0, Math.cos(now * .017) * tilt); const z = u * r.dur; w.knob.position.y = -.05 * Math.exp(-z * 9) * Math.cos(z * 26); // つまみは押した分だけ沈み、放すと跳ね返る
      const pin = Math.floor(s); if (last != null && pin !== last && tick && now - lt > 42) { lt = now; tick(Math.min(1, sp / 26)); } last = pin;
    }, { delay: back, end: () => { calm(w); } }); w.big = big; return back + run2;
  },
  /** 自分で選んだ数: 手で回して、その数をはじき板に合わせる */
  turnTo(n, k) { const w = cur.wheel, a0 = w.a, a1 = a0 + turnTo(0, wheelAt(n) - a0), ms = 300 * k; play(cur, ms, (u) => { setWheel(w, lerp(a0, a1, ss(0, 1, u))); }); return ms; },
  /** 当たった 1 切れが、台から抜けて手前へ起き上がり、また戻る。k = 0 なら動きなし */
  won(n, ms, k) {
    const t = cur, w = t.wheel, big = w.big || 0; w.big = 0; if (w.won) w.won(); calm(w); const off0 = turnTo(0, w.a - wheelAt(n)); // off0 = 真ん中からのずれ。止まった所から持ち上がり、起き上がりながら正面を向く
    const g = new THREE.Group(), hole = T.mesh(shapeGeo(M.wedge(.01)), T.std({ color: '#3b2415', roughness: .95, envMapIntensity: .2 }), { parent: w.up, cast: false }); hole.position.y = .13 + .078; hole.rotation.y = off0;
    const body = T.slab(M.wedge(.004), .03, 0, .1, .022), top = shapeGeo(M.wedge(.03)), p = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / M.WEDGE.w + .5, .5 - (p.getZ(i) - M.WEDGE.z) / M.WEDGE.h); const tx = new THREE.CanvasTexture(M.drawWedge(n, Math.min(840, Math.round(420 * T.fineness())))); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16;
    T.mesh(body, T.phy({ color: '#f6ead0', roughness: .4, clearcoat: .5 }), { parent: g }); const f = T.mesh(top, T.phy({ map: tx, roughness: .32, clearcoat: .55, clearcoatRoughness: .18 }), { parent: g, cast: false }); f.position.y = .102; w.up.add(g); t.applyEnv(g);
    const lean = Math.PI / 2 - (t.port ? 1.2 : 1.04), S = 1.95, mid = 1.38; // 起き上がる角度(見ている向きに合わせる)・大きさ・扇の真ん中
    const put = (e) => { const s = lerp(1, S, e), r = lean * e, y0 = off0 * (1 - e), cx = -Math.sin(off0) * mid * (1 - e), cz = lerp(-mid * Math.cos(off0), .12, e); g.scale.setScalar(s); g.rotation.set(r, y0, 0, 'YXZ'); const oz = s * mid * Math.cos(r); g.position.set(cx + Math.sin(y0) * oz, lerp(.108, 1.42, e) - s * mid * Math.sin(r), cz + Math.cos(y0) * oz); w.up.scale.setScalar(1 + big * ss(0, 1, e)); w.up.position.y = big ? .62 * ss(0, 1, e) : 0; };
    const off = () => { if (w.won !== off) return; w.won = null; g.removeFromParent(); hole.removeFromParent(); body.dispose(); top.dispose(); tx.dispose(); hole.geometry.dispose(); w.up.scale.setScalar(1); w.up.position.y = 0; T.dirty(); }; w.won = off;
    if (!k) { put(1); w.up.scale.setScalar(1); play(t, ms, () => {}, { end: off }); return; }
    if (big) { w.up.scale.setScalar(1 + big); w.up.position.y = .62; }
    const A = Math.min(260 * k, ms * .3), B = Math.min(240 * k, ms * .28); play(t, ms, (u) => { const x = u * ms; if (x < A) { const v = x / A, e = 1 + 2.1 * Math.pow(v - 1, 3) + 1.1 * Math.pow(v - 1, 2); put(e); if (big) { w.up.scale.setScalar(1 + big); w.up.position.y = .62; } } else if (x < ms - B) { put(1); } else put(1 - ss(0, 1, (x - ms + B) / B)); }, { end: () => { off(); if (!big || w.won) return; play(t, 170 * k, (u) => { if (w.won) return; const q = Math.sin(u * Math.PI) * (1 - u); w.up.position.y = .07 * q; }, { end: () => { if (!w.won) w.up.position.y = 0; } }); } });
  },
  /** お札: from/to = 席の番号、-1 は銀行(空から降ってくる・空へ飛んで行く) */
  money(from, to, amt, k, snd) {
    const t = cur, L = own(t), n = Math.max(2, Math.min(12, Math.round(amt / 90) + 1)), a = from >= 0 ? L.cars[from].g.position : null, b = to >= 0 ? L.cars[to].g.position : null, gap = 60 * k, dur = (from >= 0 && to >= 0 ? 620 : 540) * k;
    for (let j = 0; j < n; j++) { const r = T.rnd(j * 5.1 + amt), q = T.rnd(j * 3.7 + 9), A0 = a ? V(a.x, ROAD + .35, a.z) : V(b.x + (r - .5) * 1.7, 2.7 + q * .5, b.z + (q - .5) * 1.2), A1 = b ? V(b.x, ROAD + .35, b.z) : V(a.x + (r - .5) * 1.9, 2.6 + q * .4, a.z + (q - .5) * 1.4); fly(t, bill(), A0, A1, dur, j * gap, { out: !b, up: a && b ? 1.6 : .1, end: () => { if (snd && j % 2 === 0) snd(j / n); } }); }
    if (b) play(t, 260 * k, (u) => { L.cars[to].crew.position.y = Math.sin(u * Math.PI) * .05; }, { delay: dur }); return dur + gap * (n - 1);
  },
  /** 車に乗っている人を合わせる。k = 0 なら動きなし */
  crew(i, P, k, snd) {
    const t = cur, c = own(t).cars[i], p = P[i], add = []; if (c.mate !== p.spouse) { if (c.mateG) c.mateG.removeFromParent(); c.mateG = null; if (p.spouse) { c.mateG = person((b) => (p.spouse === 2 ? K.catPeg(b) : K.peg(b, i % 2 ? '#c86f86' : '#5b7fa8', HAIR[(i + 3) % 6])), SEAT.mate); c.crew.add(c.mateG); add.push(c.mateG); } c.mate = p.spouse; }
    c.kidG = c.kidG || []; while (c.kidG.length > p.kids) c.kidG.pop().removeFromParent(); while (c.kidG.length < Math.min(6, p.kids)) { const j = c.kidG.length, g = person((b) => K.peg(b, KID[(i + j) % 6], HAIR[(i + j * 2 + 1) % 6]), SEAT.kids[j], .74); c.crew.add(g); c.kidG.push(g); add.push(g); }
    t.applyEnv(c.g); if (!k) return 0; add.forEach((g, j) => { g.visible = false; const y = g.userData.y; play(t, 620 * k, (u) => { g.position.y = y + bounce(u) * 1.7; }, { delay: j * 240 * k, start: () => { g.visible = true; }, end: () => { if (snd) snd(); } }); }); return add.length ? (620 + 240 * (add.length - 1)) * k : 0;
  },
  /** 家が建つ・売って無くなる */
  house(h, i, k, snd) {
    const t = cur, L = own(t), old = L.homes.get(h); if (i < 0) { if (!old) return 0; L.homes.delete(h); return play(t, 320 * k, (u) => { old.position.y = ss(0, 1, u) * 1.6; old.scale.setScalar(Math.max(.001, 1 - ss(.35, 1, u))); }, { end: () => old.removeFromParent() }); }
    if (old) old.removeFromParent(); const g = homeOn(t, h, i); g.visible = false; const x = g.position.x, z = g.position.z; play(t, 720 * k, (u) => { const e = bounce(u); g.position.y = e * 3.4; const q = u > .55 && u < .75 ? Math.sin((u - .55) / .2 * Math.PI) * .13 : 0; g.scale.set(1 + q * .5, 1 - q, 1 + q * .5); }, { start: () => { g.visible = true; } });
    play(t, 1, () => {}, { delay: 396 * k, end: () => { if (snd) snd(); for (let j = 0; j < 9; j++) { const a = j / 9 * Math.PI * 2, m = T.mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshStandardMaterial({ color: '#efe3c6', transparent: true, roughness: 1 }), { cast: false }); t.root.add(m); play(t, 420 * k, (u) => { const e = 1 - Math.pow(1 - u, 2); m.position.set(x + Math.cos(a) * (.5 + e * .5), .08 + e * .16, z + Math.sin(a) * (.4 + e * .45)); m.scale.setScalar(.6 + e * .9); m.material.opacity = .85 * (1 - u); }, { end: () => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }); } } }); return 720 * k;
  },
  /** 紙吹雪 */
  fest(i, k, big) {
    const t = cur, c = own(t).cars[i].g.position, N = big ? 70 : 34;
    const fg = t._fg || (t._fg = new THREE.PlaneGeometry(.12, .075)), fm = t._fm || (t._fm = ['#c8452f', '#e2ab2b', '#4f8f77', '#33597f', '#dd8344', '#fbf5e6'].map((col) => new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: .7 })));
    for (let j = 0; j < N; j++) { const m = T.mesh(fg, fm[j % 6], { recv: false }), a = T.rnd(j * 3.3) * 6.28, r = .5 + T.rnd(j * 7.7) * 1.9, h = 1.6 + T.rnd(j * 1.9) * 1.7; t.root.add(m); m.visible = false;
      play(t, (1300 + T.rnd(j) * 700) * k, (u) => { const e = 1 - Math.pow(1 - Math.min(1, u * 2.6), 2), f = Math.max(0, u - .22) / .78; m.position.set(c.x + Math.cos(a) * r * e + Math.sin(u * 9 + j) * .08, ROAD + .3 + h * e - (h + .2) * f * f * .55 - (h + .2) * f * .45, c.z + Math.sin(a) * r * e); m.rotation.set(u * 9 + j, u * 7 + j * 2, j); m.scale.setScalar(u > .9 ? Math.max(.001, (1 - u) * 10) : 1); }, { delay: (j % 5) * 24 * k, start: () => { m.visible = true; }, end: () => { m.removeFromParent(); } }); } return 900 * k;
  },
  /** 盤の景色も少し動く: 船の旅 = 船、イルカ = 跳ねる */
  prop(name, k) {
    const t = cur, S1 = t.scene; void S1; if (name === 'dolphin') t.dolphins.forEach((g, j) => { const h = g.userData.home; for (let q = 0; q < 2; q++) play(t, 760 * k, (u) => { g.position.set(h.x - Math.cos(u * Math.PI) * .55 + (u >= 1 ? -.55 : 0), h.y + Math.sin(u * Math.PI) * .72, h.z); g.rotation.z = u >= 1 ? 0 : Math.cos(u * Math.PI) * .8; }, { delay: (j * 240 + q * 900) * k }); });
    if (name === 'ship') { const g = t.ferry, h = g.userData.home; play(t, 3000 * k, (u) => { g.position.x = h.x + Math.sin(u * Math.PI) * 1.35; g.position.y = h.y + Math.sin(u * 20) * .02; }); }
  },
  /** 行けるマスの印 */
  glow(list) { const t = cur; t.setMarks((list || []).map(([id, c]) => { const m = new THREE.Mesh(shapeGeo(M.shapeOf(id, -.02), [M.shapeOf(id, .085).slice().reverse()]), new THREE.MeshBasicMaterial({ color: c || '#19b9d8', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.y = ROAD + .004; return m; })); },
  /** 画面の中の位置(割合)。i = 席の番号、'wheel'、'sq番号' */
  at(i) { const p = i === 'wheel' ? V(M.WHEEL[0], .6, M.WHEEL[1]) : typeof i === 'string' ? V(M.SPOT[+i.slice(2)].x, ROAD, M.SPOT[+i.slice(2)].z) : own(cur).cars[i].g.position.clone().add(V(0, .5, 0)); return T.toRegion(p); },
};
const shapeIs = () => { const w = document.querySelector('#boardwrap'); return !document.querySelector('.play-screen.mp-h') && w && w.clientWidth / w.clientHeight < 1.12; };

// ------------------------------------------------------------ 場面
const VIEW = { land: { turn: 0, face: 0 }, port: { turn: Math.PI / 2, face: -Math.PI / 2 } };
const make = (k) => ({
  name: 'life-' + k, phone: 2048, ink: ['#2b2118', '#463721'], bg: '#f0e4c6', zoom: 3.6,
  light: { at: k === 'port' ? [-6, 13, -6] : [-6, 13, 6], key: 2.35, color: '#fff3df', fill: .72, sky: '#fffaf0', ground: '#b79a72', env: .42, span: 13, soft: 2.4 },
  need() { T.tex('walnut'); T.wait(document.fonts.load('900 40px "Zen Maru Gothic"', M.LABELS).catch(() => {})); },
  build(sc) {
    let lite = false; try { lite = S.set.look === '軽量' || Math.min(screen.width, screen.height) < 500; } catch (e) {} sc.kind = k; const { turn, face } = VIEW[k]; P.ground(sc, FLOOR, 'linen', '#f0e4c6'); const map = print(turn, lite); land(sc, map); scenery(sc, face); wheel(sc, face);
  },
  view({ port }) { const p = []; for (const x of [-HW - .2, HW + .2]) for (const z of [-HD - .2, HD + .2]) p.push([x, .1, z]); return port ? { pitch: 1.2, yaw: -Math.PI / 2, fov: 20, pts: p, pad: [.005, .005, .005, .005], key: 'v' } : { pitch: 1.04, fov: 20, pts: p, pad: [.005, .005, .005, .005] }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, ROAD); return p ? hitAt(p.x, p.z) : null; },
  hover(k) { if (!/^sq/.test(k)) return null; const id = +k.slice(2), m = new THREE.Mesh(shapeGeo(M.shapeOf(id, -.035), [M.shapeOf(id, .06).slice().reverse()]), new THREE.MeshBasicMaterial({ color: '#ffcf2e', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.y = ROAD + .008; return m; }, // 指しているマスの黄色い枠(押すと説明)
});
const DEF = { land: make('land'), port: make('port') };
/** 押した所: ルーレット = spin1、マス = sq番号 */
export function hitAt(x, z) { if (Math.hypot(x - M.WHEEL[0], z - M.WHEEL[1]) < 2.2) return 'spin1'; let b = null, bd = .8; TILES.forEach((t) => { const o = M.SPOT[t.id], d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; b = 'sq' + t.id; } }); return b; }
export const defs = () => [shapeIs() ? DEF.port : DEF.land];
export const defOf = (port) => (port ? DEF.port : DEF.land);
export const render = (b, A) => life(b, A, solid);
