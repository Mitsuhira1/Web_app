/* 人生すごろくの立体の盤(2026-12-28): 土地の板を重ねた盤に、道・町・山・海・灯台。車・ルーレット・家・お札の動き。
 * 規則・絵・進め方(カード・順番)は持たない。life.mjs が、ここの部品(stage)を順に動かす。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as M from './life-map.mjs';
import * as K from './life-models.mjs';
import * as SP from './life-spin.mjs';
import * as MV from './life-move.mjs';
import { TILES, GOAL } from '../../core/games/life-data.mjs';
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

// ---- 車
const HAIR = ['#4a332a', '#2e2825', '#7a4e2c', '#a8703f', '#5b4030', '#8a5a2c'], KID = ['#e2ab2b', '#4b86b4', '#e8a09c', '#6aa35b', '#dd8344', '#8c6ba6'];
const SEAT = { me: [.06, .225, .095], mate: [.06, .225, -.095], kids: [[-.12, .225, .09], [-.12, .225, -.09], [-.265, .225, .09], [-.265, .225, -.09], [-.19, .3, 0], [-.05, .3, 0]] };
function person(build, at, s = 1) { const B = new Bag(), g = new THREE.Group(); build(B); B.mesh(null, { parent: g }); g.position.set(...at); g.scale.setScalar(s); return g; }
function makeCar(t, i) {
  const g = new THREE.Group(), B = new Bag(); K.carBody(B, K.CARS[i]); B.mesh(null, { parent: g }); const wheels = [];
  for (const [x, z] of [[.27, .2], [.27, -.2], [-.27, .2], [-.27, -.2]]) { const b = new Bag(), w = new THREE.Group(); b.in(0, 0, 0); b.m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); K.carWheel(b); b.out(); b.mesh(null, { parent: w }); w.position.set(x, .095, z); g.add(w); wheels.push(w); }
  const crew = new THREE.Group(); g.add(crew); crew.add(person((b) => K.peg(b, K.CARS[i], HAIR[i]), SEAT.me));
  const p = t.piece(g, 'car' + i, { foot: [1.06, .62], floor: ROAD, blobOp: .42 }); Object.assign(p, { i, wheels, crew, roll: 0, mate: 0, kids: 0 }); return p;
}
/** 番の印: 車の上に浮く下向きの矢。上から見る盤なので、画面へ向けて寝かせてある */
function makeTip(t, i) { const g = new THREE.Group(), tri = (k, y0, y1) => T.slab([[-.36 * k, -.3 * k - .02], [.36 * k, -.3 * k - .02], [0, .36 * k + .02]], .09 * k, y0, y1, .03); T.mesh(tri(1, 0, .09), T.phy({ color: '#fffaf0', roughness: .35, clearcoat: .7, transparent: true }), { parent: g }); T.mesh(tri(.72, .06, .125), T.phy({ color: K.CARS[i], roughness: .3, clearcoat: .8, transparent: true }), { parent: g, cast: false }); g.rotation.order = 'YXZ'; g.rotation.set(.5, VIEW[t.kind].face, 0); g.scale.setScalar(.94); g.visible = false; t.root.add(g); t.applyEnv(g); return g; }
const poseOf = (q) => ({ p: V(q.x, ROAD, q.z), q: T.yaw(q.a), s: MV.CAR, floor: ROAD }), EU = new THREE.Euler(0, 0, 0, 'YXZ');
const turnTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d; };
/** 差しこんである人の傾き(押し出すと後ろへ、止まると前へ、曲がると外へ) */
function lean(c, [f, r]) { for (const g of c.crew.children) g.rotation.set(r, 0, f); }
/** 盤の上の向き → 画面の向き(縦の画面は盤を 90 度回して見る) */
const seen = (t, x, z) => { const a = VIEW[t.kind].face, s = Math.sin(a), c = Math.cos(a); return [x * c - z * s, x * s + z * c]; };

// ---- お札: 何枚か重ねて持ち、車の上で二つに折って中へ入れる。ご祝儀は祝儀袋
const paperOf = {};
function notePaper(gift) {
  if (paperOf[gift]) return paperOf[gift]; const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  if (gift) { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#e2d8c2'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 34); g.lineTo(256, 34); g.moveTo(0, 96); g.lineTo(256, 96); g.stroke(); for (const [x, k] of [[116, '#c8362a'], [124, '#c8362a'], [132, '#d3a23a'], [140, '#d3a23a']]) { g.fillStyle = k; g.fillRect(x, 0, 5, 128); } g.strokeStyle = '#c8362a'; g.lineWidth = 6; g.beginPath(); g.ellipse(130, 48, 11, 16, 0, 0, 7); g.stroke(); g.strokeStyle = '#d3a23a'; g.beginPath(); g.ellipse(130, 80, 11, 16, 0, 0, 7); g.stroke(); g.fillStyle = '#b8402e'; g.beginPath(); g.moveTo(196, 14); g.lineTo(226, 22); g.lineTo(226, 46); g.lineTo(196, 54); g.fill(); } else { g.fillStyle = '#e4ecd2'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#4f7f5c'; g.lineWidth = 8; g.strokeRect(9, 9, 238, 110); g.lineWidth = 3; g.strokeRect(20, 20, 216, 88); g.fillStyle = '#a9c79c'; g.beginPath(); g.ellipse(128, 64, 42, 34, 0, 0, 7); g.fill(); g.fillStyle = '#2f5c41'; g.font = '900 48px "Zen Maru Gothic",sans-serif'; g.fillText('万', 128, 66); }
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return (paperOf[gift] = new THREE.MeshStandardMaterial({ map: x, side: THREE.DoubleSide, roughness: .8 }));
}
const NL = .58, NW = .29; // お札の長さ・幅
function wad(t, n, gift) {
  const P = [], U = [], I = []; for (let j = 0; j < n; j++) { const a = (j - (n - 1) / 2) * .17, c = Math.cos(a), s = Math.sin(a), b = P.length / 3; for (let i = 0; i <= 8; i++) for (const w of [-.5, .5]) { const x = (i / 8 - .5) * NL, z = (w - .6) * NW; P.push(x * c + z * s, j * .012, z * c - x * s + NW * .6); U.push(i / 8, .5 - w); } for (let i = 0; i < 8; i++) { const q = b + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = T.mesh(g, notePaper(gift ? 1 : 0), { recv: false }); m.rotation.order = 'YXZ'; m.userData.flat = Float32Array.from(P); m.visible = false; t.root.add(m); return m;
}
/** f = 0(平ら)〜 1(二つ折り)。まん中で折れて、両はしが立ち上がる */
function fold(m, f) { if (m.userData.f === f) return; m.userData.f = f; const A = m.geometry.attributes.position, F0 = m.userData.flat, a = f * 1.5, R = .035; for (let i = 0; i < A.count; i++) { const x = F0[i * 3], y = F0[i * 3 + 1], r = Math.abs(x), g = Math.sign(x), h = Math.min(r, R), b = a * h / R, k = Math.max(0, r - R); A.setXYZ(i, g * (Math.sin(b) * (a ? R / a : 0) + (a ? 0 : h) + Math.cos(a) * k - Math.sin(a) * y * .6), (a ? (1 - Math.cos(b)) * R / a : 0) + Math.sin(a) * k + y * Math.cos(a), F0[i * 3 + 2]); } A.needsUpdate = true; m.geometry.computeVertexNormals(); }

// ------------------------------------------------------------ life.mjs が動かす盤
let cur = null; // 今の盤
const own = (t) => t.life || (t.life = { cars: [], homes: new Map(), n: 0 });
const isPort = (t) => t.kind === 'port';
function homeOn(t, h, i) { // 家を建てる(絵だけ)。i = 持ち主
  const L = own(t), face = VIEW[t.kind].face, B = new Bag(); B.in(0, 0, 0, face); K.HOUSE[h](B); B.out(); const g = new THREE.Group(); B.mesh(null, { parent: g });
  const edge = T.mesh(shapeGeo(T.rounded(T.rectPts(1.36, 1.12), .1), [T.rounded(T.rectPts(1.2, .96), .06).slice().reverse()]), T.std({ color: K.CARS[i], roughness: .6, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { parent: g, cast: false }); edge.position.set(face ? -.12 : 0, .02, face ? 0 : .12); edge.rotation.y = face; g.userData.edge = edge; // 持ち主の色の枠
  const [x, z] = M.LOTS[h]; g.position.set(x + (face ? .12 : 0), 0, z - (face ? 0 : .12)); g.userData.owner = i; g.userData.at = g.position.clone(); t.applyEnv(g); t.root.add(g); L.homes.set(h, g); return g;
}
export const solid = {
  solid: true,
  mount(b, A, html, onTap, o) {
    const mob = shapeIs(); const def = mob ? DEF.port : DEF.land, t = T.show(def, A); if (!t) return false; def.tap = o.tap; def.moved = o.moved; def.free = true; t.fx = (now) => run(t, now); const L = own(t), was = cur; cur = t; let made = was !== t;
    if (o.re && L.n === b.n) L.h = A.handle; // もう一度: 前の対局の車と家は、そのまま(clear で片づける)
    if (L.n !== b.n || L.h !== A.handle) { made = true; for (const p of L.cars) t.drop(p); for (const g of L.homes.values()) g.removeFromParent(); L.homes.clear(); for (const g of L.tips || []) g.removeFromParent(); L.cars = Array.from({ length: b.n }, (_, i) => makeCar(t, i)); L.tips = L.cars.map((_, i) => makeTip(t, i)); L.lots = MV.lots(b.n, isPort(t)); L.on = -1; L.n = b.n; L.h = A.handle; t.anims = []; }
    if (made) this.sync(o.P, 0); const [x, z] = M.WHEEL; T.board(t, A, T.hit('data-spin="1"', [x, .2, z, 4.2, 4.2, .3], o.spin, 'ルーレットを回す') + html, onTap); return document.querySelector('#boardwrap .t3view');
  },
  finish() { const t = cur; if (!t) return; t.finish(); let g = 0; while (t.anims && t.anims.length && g++ < 40) { const L = t.anims; t.anims = []; for (const a of L) { if (a.start) a.start(); a.fn(1, 0); if (a.end) a.end(); } } T.dirty(); },
  /** 動きなしで、今の様子に合わせる */
  sync(P, last) {
    const t = cur, L = own(t); this.finish(); L.lots.sync(P); L.cars.forEach((c, i) => { c.g.visible = true; t.put(c, poseOf(L.lots.pose(i))); lean(c, [0, 0]); this.crew(i, P, 0); }); const want = new Map(P.map((p, i) => [p.house, i]).filter(([h]) => h >= 0));
    for (const [h, g] of [...L.homes]) if (want.get(h) !== g.userData.owner) { g.removeFromParent(); L.homes.delete(h); } for (const [h, i] of want) if (!L.homes.has(h)) homeOn(t, h, i);
    if (last) { const w = t.wheel, a = wheelAt(last); if (Math.round(w.a / (Math.PI / 5)) % 10 !== last - 1) setWheel(w, a); } T.dirty();
  },
  /** 車の並びが、今の様子と同じか(動いている途中に盤が作り直されると違ってくる) */
  same: (P) => own(cur).lots.s.every((q, i) => q && q.id === P[i].pos),
  /** 盤が描けるようになるまで待つ */
  ready() { const t = cur, f = () => new Promise(requestAnimationFrame); return (t.ok ? Promise.resolve() : Promise.resolve(t.priming)).then(f).then(f); },
  hide() { const t = cur; for (const c of own(t).cars) { c.g.visible = false; t.ground(c); } T.dirty(); },
  /** もう一度: 前の対局の車(乗っている人ごと)と家を、手で盤の外へ片づける */
  clear(k) {
    const t = cur, L = own(t), t0 = performance.now(); let end = 0; this.turn(-1);
    L.cars.forEach((c, i) => { const a = c.g.position.clone(), q0 = c.g.quaternion.clone(), e = MV.edge(a.x, a.z, isPort(t)), ms = MV.reach(e.far, 300) * k, at = i * 95 * k, A = { x: a.x, y: a.y, z: a.z }, B = { x: e.x, y: 1.6, z: e.z }; end = Math.max(end, at + ms);
      t.go(c, { p: V(e.x, 1.6, e.z), q: q0, s: MV.CAR, floor: 0 }, { at: t0 + at, dur: ms, ease: (u) => { const q = MV.carry(A, B, u, { pick: .3, put: 0 }); c.g.position.set(q.x, q.y, q.z); c.g.quaternion.copy(q0); c.g.scale.setScalar(MV.CAR); if (u >= 1) c.g.visible = false; } }); });
    [...L.homes.keys()].forEach((h, j) => { end = Math.max(end, this.house(h, -1, k, null, (50 + j * 95) * k)); }); return end;
  },
  /** 始まり: 車を 1 台ずつ、盤の外から手で運んで来て、スタートに置く */
  begin(k, snd) {
    const t = cur, L = own(t), t0 = performance.now(); let end = 0; L.cars.forEach((c, i) => { const h = poseOf(L.lots.pose(i)), e = MV.edge(h.p.x, h.p.z, isPort(t)), ms = MV.reach(e.far, 260) * k, at = i * 190 * k, A = { x: e.x, y: 1.5, z: e.z }, B = { x: h.p.x, y: ROAD, z: h.p.z }, y0 = L.lots.pose(i).a; end = Math.max(end, at + ms);
      t.go(c, h, { at: t0 + at, dur: ms, ease: (u) => { const q = MV.carry(A, B, u, { pick: 0, put: .34 }); c.g.visible = true; c.g.position.set(q.x, q.y, q.z); EU.set(0, y0, .1 * (1 - ss(.55, .97, u)), 'YXZ'); c.g.quaternion.setFromEuler(EU); c.g.scale.setScalar(MV.CAR); }, land: () => { if (snd) snd(i); } }); play(t, 260 * k, (u) => lean(c, [Math.sin(u * 14) * .05 * (1 - u), 0]), { delay: at + ms }); }); return end;
  },
  /** 番の印: 上から静かに下りて止まる。動き始めたら、上がって消える */
  turn(i) {
    const t = cur, L = own(t), was = L.on; L.on = i; const f = VIEW[t.kind].face, put = (g, c, h, o) => { const r = (c.home && c.home.p) || c.g.position, d = .5 * MV.CAR + .34; g.position.set(r.x - Math.sin(f) * d + (f ? h * .35 : 0), ROAD + .5 * MV.CAR + .1 + h, r.z - Math.cos(f) * d - h * (f ? 0 : .35)); g.visible = o > .01; for (const m of g.children) m.material.opacity = o; };
    L.tips.forEach((g, j) => { if (j === i || !g.visible) return; if (j !== was) { g.visible = false; return; } const c = L.cars[j], at = g.position.clone(); play(t, 150, (u) => { if (L.on === j) return; g.position.set(at.x, at.y + .4 * u * u, at.z); for (const m of g.children) m.material.opacity = 1 - u; if (u >= 1) g.visible = false; }); void c; });
    if (i >= 0) { const g = L.tips[i], c = L.cars[i]; if (was === i && g.visible) put(g, c, 0, 1); else { put(g, c, .6, 0); play(t, 300, (u) => { if (L.on === i) put(g, c, .6 * (1 - ss(0, 1, u)) * (1 - u * .5), ss(0, .6, u)); }); } } T.dirty();
  },
  /** 道にそって走る(life-move.mjs の計算)。step(マス, 止まったか): マスの境を越えるたび・止まった時 */
  walk(i, path, P, k, step, back) {
    const t = cur, L = own(t), c = L.cars[i], { D, to, mv } = MV.depart(L.lots, i, path, P, back), n = path.length, r0 = c.roll; for (const j of mv) t.go(L.cars[j], poseOf(L.lots.pose(j)), { dur: 230 * k, hop: 0, ease: 'plain' });
    const ms = D.dur * 1000 * k, all = D.dur + D.wobble; let s = 0, done = false; c.roll = r0 + D.at(D.dur).d / MV.TIRE;
    t.go(c, poseOf(to), { dur: ms, ease: (u, p) => { const x = u * D.dur, q = D.at(x); p.g.position.set(q.x, ROAD + q.y, q.z); EU.set(0, q.a, q.y * .14, 'YXZ'); p.g.quaternion.setFromEuler(EU); p.g.scale.setScalar(MV.CAR); for (const w of p.wheels) w.rotation.z = -(r0 + q.d / MV.TIRE); while (s < n - 1 && x >= D.ticks[s]) { if (step) step(path[s], 0); s++; } if (u >= 1 && !done) { done = true; if (step) step(path[n - 1], 1); } } });
    play(t, all * 1000 * k, (u) => lean(c, u >= 1 ? [0, 0] : D.lean(u * all))); return ms;
  },
  /** 分かれ道で選んだら、鼻先をその道へ向ける */
  nose(i, r, k) { const t = cur, L = own(t), q = L.lots.s[i]; if (!q || q.g != null) return 0; q.turn = L.lots.nose(i, r); t.go(L.cars[i], poseOf(L.lots.pose(i)), { dur: 240 * k, hop: q.turn ? .05 : 0, ease: 'plain' }); return 240 * k; },
  /** ルーレット: 引いてから弾く → 速い間は残像 → 釘がはじき板を曲げながら遅くなる → 止まる(動きは life-spin.mjs の計算どおり。大きさは変えず、その場で回る)。tick = 釘がはじき板を越えるたび */
  spin(n, k, tick, o = {}) {
    const t = cur, w = t.wheel, U = Math.PI / 5, back = 300 * k, a0 = w.a, pull = .5 * U; if (w.won) w.won();
    const r = SP.choose(a0 / U + .5, n, { long: o.long !== false }), run2 = r.dur * 1000 * k; let last = null, lt = 0;
    play(t, back, (u) => { const e = ss(0, 1, u); setWheel(w, a0 - pull * Math.sin(e * Math.PI / 2)); w.flap.rotation.y = .3 * e; w.knob.position.y = -.05 * ss(.35, .9, u); });
    play(t, run2, (u, now) => {
      const z = u * r.dur, q = SP.at(r, z), s = q.s, sp = Math.abs(q.v), lead = z < .11 ? 1 - ss(0, .11, z) : 0, a = (s - .5) * U - pull * lead; w.a = a; w.rot.rotation.y = a; w.flap.rotation.y = -q.f * .5;
      const b = Math.min(.62, sp * U / 60 * .95); w.blur.value = sp > 3 ? b : 0; for (const g of w.ghosts) { g.visible = sp > 9; g.rotation.y = b * g.userData.f; g.material.opacity = .42; } w.pinM.visible = sp < 16;
      w.knob.position.y = -.05 * Math.exp(-z * 9) * Math.cos(z * 26); // つまみは押した分だけ沈み、放すと戻る
      const pin = Math.floor(s); if (last != null && pin !== last && tick && now - lt > 42) { lt = now; tick(Math.min(1, sp / 26)); } last = pin;
    }, { delay: back, end: () => { calm(w); } }); return back + run2;
  },
  /** 自分で選んだ数: 手で回して、その数をはじき板に合わせる */
  turnTo(n, k) { const w = cur.wheel, a0 = w.a, a1 = a0 + turnTo(0, wheelAt(n) - a0), ms = (240 + 90 * Math.abs(a1 - a0)) * k; play(cur, ms, (u) => { setWheel(w, lerp(a0, a1, ss(0, 1, u))); }); return ms; },
  /** 当たった 1 切れを台から抜いて、手前へ起こして見せ、また戻す。k = 0 なら動きなし */
  won(n, ms, k) {
    const t = cur, w = t.wheel; if (w.won) w.won(); calm(w); const off0 = turnTo(0, w.a - wheelAt(n)); // off0 = 真ん中からのずれ。止まった所から持ち上がり、起き上がりながら正面を向く
    const g = new THREE.Group(), hole = T.mesh(shapeGeo(M.wedge(.01)), T.std({ color: '#3b2415', roughness: .95, envMapIntensity: .2 }), { parent: w.up, cast: false }); hole.position.y = .13 + .078; hole.rotation.y = off0;
    const body = T.slab(M.wedge(.004), .03, 0, .1, .022), top = shapeGeo(M.wedge(.03)), p = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / M.WEDGE.w + .5, .5 - (p.getZ(i) - M.WEDGE.z) / M.WEDGE.h); const tx = new THREE.CanvasTexture(M.drawWedge(n, Math.min(840, Math.round(420 * T.fineness())))); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16;
    T.mesh(body, T.phy({ color: '#f6ead0', roughness: .4, clearcoat: .5 }), { parent: g }); const f = T.mesh(top, T.phy({ map: tx, roughness: .32, clearcoat: .55, clearcoatRoughness: .18 }), { parent: g, cast: false }); f.position.y = .102; w.up.add(g); t.applyEnv(g);
    const back = Math.PI / 2 - (isPort(t) ? 1.2 : 1.04), S = isPort(t) ? 2.45 : 1.95, mid = 1.38; // 起き上がる角度(見ている向きに合わせる)・手前へ持って来た時の大きさ・扇の真ん中
    const put = (e) => { const s = lerp(1, S, e), r = back * e, y0 = off0 * (1 - e), cx = -Math.sin(off0) * mid * (1 - e), cz = lerp(-mid * Math.cos(off0), .12, e); g.scale.setScalar(s); g.rotation.set(r, y0, 0, 'YXZ'); const oz = s * mid * Math.cos(r); g.position.set(cx + Math.sin(y0) * oz, lerp(.108, 1.42, e) - s * mid * Math.sin(r), cz + Math.cos(y0) * oz); };
    const off = () => { if (w.won !== off) return; w.won = null; g.removeFromParent(); hole.removeFromParent(); body.dispose(); top.dispose(); tx.dispose(); hole.geometry.dispose(); T.dirty(); }; w.won = off;
    if (!k) { put(1); play(t, ms, () => {}, { end: off }); return; }
    const A = Math.min(300 * k, ms * .32), B = Math.min(260 * k, ms * .28); play(t, ms, (u) => { const x = u * ms; put(x < A ? MV.ease(x / A) : x < ms - B ? 1 : 1 - MV.ease((x - ms + B) / B)); }, { end: off });
  },
  /** お札を手で運ぶ。from/to = 席の番号、-1 は銀行(盤の外)。{ at: 相手に入る(出て行く時は、車から抜ける)までの時間, ms: 全部の時間 }。arrive = この時刻に着くように出る */
  money(from, to, amt, k, { snd = null, gift = false, delay = 0, arrive = 0 } = {}) {
    const t = cur, L = own(t), m = wad(t, gift ? 1 : amt <= 100 ? 1 : amt <= 300 ? 2 : amt <= 800 ? 3 : amt <= 2000 ? 4 : 5, gift), f = VIEW[t.kind].face, xz = (i) => { const q = L.lots.pose(i); return { x: q.x - Math.cos(q.a) * .1, y: ROAD + .78, z: q.z + Math.sin(q.a) * .1 }; }, a = from >= 0 ? xz(from) : null, b = to >= 0 ? xz(to) : null, E = MV.edge((a || b).x, (a || b).z, isPort(t)), A = a || { x: E.x, y: 1.5, z: E.z }, B = b || { x: E.x, y: 1.5, z: E.z }, O = a ? 210 * k : 0, I = b ? 200 * k : 0, ms = MV.reach(Math.hypot(A.x - B.x, A.z - B.z), 280) * k, [dx] = seen(t, B.x - A.x, B.z - A.z), low = ROAD + .1; delay = Math.max(delay, arrive - O - ms - I);
    const at = (x, y, z, bent, v) => { m.visible = true; fold(m, bent); m.position.set(x, y, z); m.rotation.set(.34 * (1 - bent), f, -Math.sign(dx) * v * .16); }; m.visible = false;
    if (a) play(t, O, (u) => at(A.x, lerp(low, A.y, ss(0, .8, u)), A.z, 1 - ss(.45, 1, u), 0), { delay, start: () => { if (snd) snd(0); } });
    play(t, ms, (u) => { const q = MV.carry(A, B, u, { up: .3, pick: a ? .2 : 0, put: b ? .2 : 0 }); at(q.x, q.y, q.z, 0, q.v); }, { delay: delay + O });
    if (b) play(t, I, (u) => at(B.x, lerp(B.y, low, ss(.35, 1, u)), B.z, ss(0, .55, u), 0), { delay: delay + O + ms }); const all = O + ms + I; play(t, 1, () => {}, { delay: delay + all, end: () => { m.removeFromParent(); m.geometry.dispose(); if (b && snd) snd(1); } });
    return { at: delay + (b ? all : O), ms: delay + all };
  },
  /** 車に乗っている人を合わせる。k = 0 なら動きなし。結婚する人は式場の入口から、赤ちゃん・ねこは盤の外から、手で運んで座席に差す */
  crew(i, P, k, snd) {
    const t = cur, c = own(t).cars[i], p = P[i], add = []; if (c.mate !== p.spouse) { if (c.mateG) c.mateG.removeFromParent(); c.mateG = null; if (p.spouse) { c.mateG = person((b) => (p.spouse === 2 ? K.catPeg(b) : K.peg(b, i % 2 ? '#c86f86' : '#5b7fa8', HAIR[(i + 3) % 6])), SEAT.mate); c.mateG.userData.hall = p.spouse === 1; c.crew.add(c.mateG); add.push([c.mateG, SEAT.mate]); } c.mate = p.spouse; }
    c.kidG = c.kidG || []; while (c.kidG.length > p.kids) c.kidG.pop().removeFromParent(); while (c.kidG.length < Math.min(6, p.kids)) { const j = c.kidG.length, g = person((b) => K.peg(b, KID[(i + j) % 6], HAIR[(i + j * 2 + 1) % 6]), SEAT.kids[j], .74); c.crew.add(g); c.kidG.push(g); add.push([g, SEAT.kids[j]]); }
    if (add.length || !k) t.applyEnv(c.g); if (!k || !add.length) return 0; c.g.updateMatrixWorld(true); let end = 0; const at = V();
    add.forEach(([g, seat], j) => {
      const s = c.g.localToWorld(V(...seat)), B = { x: s.x, y: s.y, z: s.z }, put = (q) => { at.set(q.x, q.y, q.z); c.g.worldToLocal(at); g.position.copy(at); }; g.visible = false; let delay = j * 260 * k, A, o;
      if (g.userData.hall) { const a = VIEW[t.kind].face, w = (z) => ({ x: M.HALL[0] + (-.22 * Math.cos(a) + z * Math.sin(a)) * .98, y: .015, z: M.HALL[1] + (.22 * Math.sin(a) + z * Math.cos(a)) * .98 }), I0 = w(.1), I1 = w(.78); delay = play(t, 420 * k, (u) => { const e = MV.ease(u); put({ x: lerp(I0.x, I1.x, e), y: I0.y, z: lerp(I0.z, I1.z, e) }); }, { delay, start: () => { g.visible = true; } }); A = I1; o = { up: .55, pick: .24, put: .3 }; } else { const e = MV.edge(s.x, s.z, isPort(t)); A = { x: e.x, y: 1.3, z: e.z }; o = { pick: 0, put: .3 }; }
      const ms = MV.reach(Math.hypot(A.x - B.x, A.z - B.z), 320) * k; play(t, ms, (u) => { put(MV.carry(A, B, u, o)); }, { delay, start: () => { g.visible = true; }, end: () => { g.position.set(...seat); if (snd) snd(); } }); end = Math.max(end, delay + ms);
    }); return end;
  },
  /** 家を、盤の外から運んで来て土地に置く。売る時は、持ち上げて盤の外へ下げる(i < 0) */
  house(h, i, k, snd, delay = 0) {
    const t = cur, L = own(t), old = L.homes.get(h), go = (g, out) => { const p = g.userData.at, e = MV.edge(p.x, p.z, isPort(t)), A = { x: e.x, y: 1.7, z: e.z }, B = { x: p.x, y: 0, z: p.z }, [dx] = seen(t, out ? A.x - B.x : B.x - A.x, out ? A.z - B.z : B.z - A.z), ms = MV.reach(e.far, 380) * k; return play(t, ms, (u) => { const q = out ? MV.carry(B, A, u, { pick: .3, put: 0 }) : MV.carry(A, B, u, { pick: 0, put: .36 }); g.position.set(q.x, q.y, q.z); g.rotation.z = -Math.sign(dx) * q.v * .05; }, { delay, start: () => { g.visible = true; g.userData.edge.visible = false; }, end: () => { if (out) { g.removeFromParent(); return; } g.rotation.z = 0; if (snd) snd(); const e = g.userData.edge, m = e.material; e.visible = true; m.opacity = 0; play(t, 200 * k, (u) => { m.opacity = u; }); } }); }; // 持ち主の色の枠は地面の印なので、家と一緒には運ばず、置いた後に付ける
    if (old) { L.homes.delete(h); if (i < 0) return go(old, true); old.removeFromParent(); } if (i < 0) return 0; const g = homeOn(t, h, i); g.visible = false; return go(g, false);
  },
  /** 盤の景色も少し動く: 船の旅 = 船が前へ進む、イルカ = もぐって、跳ねて、もとの所へ浮かぶ */
  prop(name, k) {
    const t = cur;
    if (name === 'dolphin') t.dolphins.forEach((g, j) => { const h = g.userData.home, z = g.scale.x, set = (x, y, r) => { g.position.set(h.x + x * Math.cos(g.rotation.y), h.y + y, h.z - x * Math.sin(g.rotation.y)); g.rotation.z = r; }, deep = -.62 * z; // 顔は −x の向き
      play(t, 1750 * k, (u) => { const a = u / .2, b = (u - .26) / .4, c = (u - .74) / .26; if (a < 1) set(-.3 * a * z, deep * a * a, .75 * ss(0, .7, a)); else if (b >= 0 && b < 1) { const w = 1.5 * z, H = .98 * z; set(w * (.62 - b), deep + (H - deep) * 4 * b * (1 - b), -Math.atan2((H - deep) * 4 * (1 - 2 * b), w) * .82); } else if (c >= 0) { const e = MV.ease(c); set(.34 * z * (1 - e), deep * (1 - e), -.5 * (1 - e)); } else set(.9, deep * 1.4, 0); if (u >= 1) set(0, 0, 0); }, { delay: j * 260 * k }); });
    if (name === 'ship') { const g = t.ferry, h = g.userData.home, x0 = g.position.x - h.x, x1 = x0 < .3 ? .6 : x0 < .9 ? 1.1 : 0; play(t, 2400 * k, (u) => { const e = MV.ease(u); g.position.set(h.x + lerp(x0, x1, e), h.y, h.z); g.rotation.x = Math.sin(u * Math.PI * 4) * .035 * (1 - u); }); }
  },
  /** 行けるマスの印 */
  glow(list) { const t = cur; t.setMarks((list || []).map(([id, c]) => { const m = new THREE.Mesh(shapeGeo(M.shapeOf(id, -.02), [M.shapeOf(id, .085).slice().reverse()]), new THREE.MeshBasicMaterial({ color: c || '#19b9d8', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.y = ROAD + .004; return m; })); },
  /** 画面の中の位置(割合)。i = 席の番号、'wheel'、'sq番号' */
  at(i) { const p = i === 'wheel' ? V(M.WHEEL[0], .6, M.WHEEL[1]) : typeof i === 'string' ? V(M.SPOT[+i.slice(2)].x, ROAD, M.SPOT[+i.slice(2)].z) : own(cur).cars[i].g.position.clone().setY(ROAD + .5); return T.toRegion(p); },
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
