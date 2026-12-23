// 描く物の一覧。1 つ = 1 枚の画像(web/pc-firebase/assets/board/<名前>.webp)
import { THREE, shoot, woodMat, plain, slab, rr } from './scene.mjs';
const { CAMS, SPR } = window.BOARDART;
const G = () => new THREE.Group();
const add = (g, ...m) => { m.forEach((x) => g.add(x)); return g; };
const V = (cam, box, pad = 0) => ({ phi: cam.phiDeg, d: cam.d, l: box.l - pad, r: box.r + pad, b: box.b - pad, t: box.t + pad });
const sprV = (cam, o) => ({ phi: cam.phiDeg, d: cam.d, l: -o.ax, r: o.w - o.ax, b: o.ay - o.h, t: o.ay });
export const PAD = .6; // 盤の画像の、影のための余白
const SPX = 170;       // 駒の絵の細かさ(1 マス = 170 画素。マス 80px を 2 倍の画面で出しても足りる)

// ------------------------------------------------------------------ 盤
const boardShot = (cam, root, floor, px, o = {}) => (q) => shoot(root(), V(cam, cam.box, PAD), px, { samples: q.board, floor, fade: .58, span: 9.5, map: 4096, shadow: .4, soft: .2, blur: .07, ...o });
const kaya = () => add(G(), slab(10.1, 11, 1.5, .05, .045, woodMat('kaya')));

// ------------------------------------------------------------------ 将棋の駒
const KOMA = { 1: '歩兵', 2: '香車', 3: '桂馬', 4: '銀将', 5: '金将', 6: '角行', 7: '飛車', 8: '王将', 9: 'と', 10: '成香', 11: '成桂', 12: '成銀', 13: '竜馬', 14: '竜王', 15: '玉将' };
const BASE = { 9: 1, 10: 2, 11: 3, 12: 4, 13: 6, 14: 7, 15: 8 };
const SIZE = { 1: [.7, .83], 2: [.72, .86], 3: [.76, .87], 4: [.81, .91], 5: [.81, .91], 6: [.85, .95], 7: [.85, .95], 8: [.88, .985] };
async function komaInk(k, w, h) {
  await document.fonts.load('200px "Koma"', '歩');
  const S = 640, mk = (blur) => {
    const c = document.createElement('canvas'); c.width = S; c.height = Math.round(S * h / w); const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); if (blur) x.filter = `blur(${blur}px)`;
    const t = KOMA[k], H = c.height; x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = S * .017; x.lineJoin = 'round';
    const put = (ch, cy, sz, sx = 1) => { x.save(); x.translate(S / 2, H * cy); x.scale(sx, 1); x.font = `${sz}px "Koma"`; const m = x.measureText(ch), oy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; x.fillText(ch, 0, oy); x.strokeText(ch, 0, oy); x.restore(); };
    if (t.length === 1) put(t, .56, H * .66); else { put(t[0], .355, H * .405, 1.1); put(t[1], .745, H * .405, 1.16); }
    return x.getImageData(0, 0, c.width, H);
  };
  const a = mk(0), b = mk(3); for (let i = 0; i < a.data.length; i += 4) a.data[i + 1] = b.data[i];
  const c = document.createElement('canvas'); c.width = a.width; c.height = a.height; c.getContext('2d').putImageData(a, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8; return tex;
}
// 五角形で、下が厚く上が薄い(本物の駒と同じ)。ふちは細く面取り
function komaGeo(w, h) {
  const t0 = .27, t1 = .15, sy = h * .35, out = [[-w / 2, -h / 2], [w / 2, -h / 2], [w * .385, sy], [0, h / 2], [-w * .385, sy]];
  const cx = 0, cy = -h * .03, inset = (d) => out.map(([x, y]) => { const L = Math.hypot(x - cx, y - cy); const k = 1 - d * 1.25 / L; return [cx + (x - cx) * k, cy + (y - cy) * k]; });
  const tz = (y) => t0 + (t1 - t0) * ((y + h / 2) / h);
  const rings = [[0, out.map((p) => [...p, 0])], [1, inset(.012).map(([x, y]) => [x, y, tz(y) - .035])], [2, inset(.022).map(([x, y]) => [x, y, tz(y) - .01])], [3, inset(.046).map(([x, y]) => [x, y, tz(y)])]].map((r) => r[1]);
  const v = [], tri = (a, b, c) => v.push(...a, ...b, ...c);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const j = (i + 1) % 5, a = rings[r][i], b = rings[r][j], c = rings[r + 1][j], d = rings[r + 1][i]; tri(a, b, c); tri(a, c, d); }
  const top = rings[3]; for (let i = 1; i < 4; i++) tri(top[0], top[i], top[i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}
const koma = (k, op) => async (q) => {
  const [w, h] = SIZE[BASE[k] || k], red = k >= 9 && k <= 14;
  const mat = woodMat('koma', { seed: k * 1.7 + (op ? 9 : 0), ink: { tex: await komaInk(k, w, h), w, h, color: red ? '#94200f' : '#0f0906', depth: .45 } });
  const m = new THREE.Mesh(komaGeo(w, h), mat); if (op) m.rotation.z = Math.PI;
  return shoot(add(G(), m), sprV(CAMS.kaya, SPR.koma), SPX, { samples: q.spr, span: 1.4, map: 1024, soft: .2, shadow: .5 });
};
// 駒台(脚つきの小さな台を、盤と同じ向きから)
const komadai = (q) => { const g = add(G(), slab(2.34, 5.3, .22, .06, .035, woodMat('kaya', { A: '#d2ab72', B: '#a3774a', seed: 4 }))); return shoot(g, { phi: 64, d: 45, l: -1.5, r: 1.6, b: -2.95, t: 2.6 }, 150, { samples: q.board, floor: -.5, span: 4, map: 2048, soft: .3, shadow: .34, fade: .3 }); };

// ------------------------------------------------------------------ 碁石(両面がふくらんだ形)
function stoneGeo(r, h) { const p = [], n = 40; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; p.push(new THREE.Vector2(Math.max(0, r * Math.pow(Math.max(0, Math.cos(a)), .62)), h / 2 + h / 2 * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 1.12))); } p[0].x = 0; p[n].x = 0; const g = new THREE.LatheGeometry(p, 96); g.rotateX(Math.PI / 2); return g; }
const go = (white) => (q) => {
  // 白 = はまぐり(うすい縞)、黒 = 那智黒(つやを抑えた石)
  const m = white ? woodMat('boxwood', { A: '#f3efe3', B: '#e0d9c8', ringK: .3, freq: 13, fibK: .01, poreK: 0, warp: .25, pith: [6, 5], rough: .32, coat: .55 }) : plain('#232529', { roughness: .46, clearcoat: .25, clearcoatRoughness: .42, envMapIntensity: .75 });
  return shoot(add(G(), new THREE.Mesh(stoneGeo(.485, .4), m)), sprV(CAMS.kaya, SPR.go), SPX, { samples: q.spr, span: 1.4, map: 1024, shadow: .58, soft: .2 });
};

export const ITEMS = {
  kaya: boardShot(CAMS.kaya, kaya, -1.44, 140),
  komadai,
  'go-b': go(false), 'go-w': go(true),
};
for (let k = 1; k <= 15; k++) { ITEMS[`koma-${k}`] = koma(k, false); ITEMS[`koma-${k}r`] = koma(k, true); }
export { V, sprV, boardShot, add, G, SPX, slab, rr };

// ------------------------------------------------------------------ チェス・チェッカー
import { lathe, chessGeos, ball } from './shapes.mjs';
import { woodExpr } from './scene.mjs';
// 盤: 楓と胡桃のマス(1 マスずつ木目が違う)、細い縁取り、留め継ぎの濃い枠
const chessBoard = () => {
  const expr = `vec2 cc=floor(q.xy+4.); float in8=step(max(abs(q.x),abs(q.y)),4.); float dk=mod(cc.x+cc.y+1.,2.); float sd=dot(cc,vec2(3.1,7.7))+2.;
    vec3 fr=abs(q.y)>abs(q.x)?${woodExpr('darkframe', 3, 'q.yxz')}:${woodExpr('darkframe', 5)};
    vec3 sq=dk>.5?${woodExpr('walnut', 'sd', 'q', { A: '#8f6d4b', B: '#65482f', ringK: .55, fibK: .18, poreK: .25 })}:${woodExpr('maple', 'sd', 'q', { A: '#dfcba6', B: '#c9b088', ringK: .4 })};
    vec2 e=abs(fract(q.xy)-.5); float ln=smoothstep(.488,.497,max(e.x,e.y)); sq*=1.-ln*.45;
    float m=max(abs(q.x),abs(q.y)); wc=mix(fr,sq,in8); float st=smoothstep(4.05,4.06,m)*(1.-smoothstep(4.105,4.115,m)); wc=mix(wc,${woodExpr('maple', 2)}*.95,st*step(-.01,q.z)); wc*=1.-.6*smoothstep(4.,4.01,m)*(1.-smoothstep(4.045,4.055,m));`;
  return add(G(), slab(9.1, 9.1, .6, .09, .07, woodMat('walnut', { expr, rough: .36, coat: .45 })));
};
ITEMS.chess = boardShot(CAMS.chess, chessBoard, -.52, 150);
const SLIT = 'if(q.z>.8&&q.z<1.075&&q.y<.07){float sl=dot(q-vec3(.045,0.,.955),normalize(vec3(.78,0.,.62))); if(abs(sl)<.021) wc*=.08; else if(sl<0.&&sl>-.04) wc=wc*1.5+vec3(.05,.045,.04);}'; // 頭の切れ込みと、その下のふちの明かり
const pieceMat = (white, k) => { const o = white ? { seed: 2 } : { seed: 3 }, n = white ? 'boxwood' : 'ebony'; return woodMat(n, { ...o, expr: `wc=${woodExpr(n, o.seed, 'q.xzy')}; ${k === 'B' ? SLIT : ''}`, ...(white ? {} : { env: .8 }) }); };
const chessPiece = (k, white) => (q) => { const g = G(), m = pieceMat(white, k); chessGeos(k).forEach((x) => g.add(new THREE.Mesh(x, m))); g.scale.z = { K: .87, Q: .88 }[k] || .94; /* 後ろの駒を隠しすぎない高さ */ return shoot(g, sprV(CAMS.chess, SPR.chess), SPX, { samples: q.spr, span: 2, map: 1024, shadow: .55, soft: .2, nbias: .006, cut: .035 }); };
for (const k of 'PNBRQK') { ITEMS['chess-w' + k] = chessPiece(k, true); ITEMS['chess-b' + k] = chessPiece(k, false); }
// チェッカーの駒: ろくろの輪の溝。王は 2 枚重ね(実物と同じ)
const manGeo = (r = .4, h = .17) => lathe([['M', 0, 0], ['L', r * .94, 0], ['Q', r, .01, r, h * .35], ['L', r, h * .68], ['Q', r, h, r * .92, h], ['L', r * .8, h], ['Q', r * .74, h - .035, r * .68, h], ['L', r * .5, h], ['Q', r * .45, h - .03, r * .4, h], ['L', 0, h]]);
const manMat = (white) => (white ? woodMat('boxwood', { A: '#ebdbb8', B: '#d0b487', seed: 6 }) : woodMat('ebony', { A: '#4f3b31', B: '#2a1c16', env: .7, seed: 5 }));
const man = (white, king) => (q) => { const g = G(), m = manMat(white); for (let i = 0; i < (king ? 2 : 1); i++) { const x = new THREE.Mesh(manGeo(), m); x.position.z = i * .172; g.add(x); } return shoot(g, sprV(CAMS.chess, SPR.man), SPX, { samples: q.spr, span: 1.3, map: 1024, shadow: .55 }); };
Object.assign(ITEMS, { 'man-w': man(true), 'man-b': man(false), 'man-wk': man(true, true), 'man-bk': man(false, true) });

// ------------------------------------------------------------------ 真上から見た駒(半径 .4)
const TOP = { phiDeg: 90, d: 40 }, topShot = (make, o = {}) => (q) => shoot(make(), sprV(TOP, SPR.top), SPX, { samples: q.spr, span: 1.3, map: 1024, shadow: .55, soft: .22, key: [-.62, .62, 1.05], fillI: .2, ...o });
const one = (geo, mat) => () => add(G(), new THREE.Mesh(geo(), mat()));
// リバーシ: 平たい円盤。下半分は反対の色(ふちに少し見える)
const rev = (white) => () => { const h = .13, mk = (w) => plain(w ? '#ece8db' : '#26292b', w ? { roughness: .3, clearcoat: .6 } : { roughness: .34, clearcoat: .55, envMapIntensity: .9 }); const half = (z0, r, m, top) => { const x = new THREE.Mesh(lathe(top ? [['M', 0, 0], ['L', r, 0], ['L', r, h * .22], ['Q', r, h * .5, r * .93, h * .56], ['Q', r * .6, h * .86, 0, h * .9]] : [['M', 0, 0], ['L', r * .96, 0], ['Q', r, 0, r, h * .2], ['L', r, h * .5], ['L', 0, h * .5]]), m); x.position.z = z0; return x; }; return add(G(), half(0, .402, mk(!white), false), half(h * .5, .39, mk(white), true)); };
ITEMS['rev-b'] = topShot(rev(false)); ITEMS['rev-w'] = topShot(rev(true));
ITEMS['disc-w'] = topShot(one(() => manGeo(.4, .15), () => manMat(true))); ITEMS['disc-b'] = topShot(one(() => manGeo(.4, .15), () => manMat(false)));
// ガラス玉・つやのある石
const GLASS = { r: '#b23d31', u: '#33639f', g: '#3d8557', y: '#cf9f38', p: '#7157a3', k: '#34343a' };
for (const [k, c] of Object.entries(GLASS)) ITEMS['marble-' + k] = topShot(one(() => ball(.4, .4), () => plain(c, { roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.5 })), { shadow: .6 });
const dome = () => lathe([['M', 0, 0], ['L', .37, 0], ['Q', .4, .01, .4, .06], ['Q', .39, .24, 0, .27]]);
for (const [k, c] of [['r', '#aa3b30'], ['u', '#33609a'], ['b', '#27282c'], ['w', '#ebe6d8']]) ITEMS['dome-' + k] = topShot(one(dome, () => plain(c, { roughness: .24, clearcoat: .8, clearcoatRoughness: .12, envMapIntensity: 1 })));

// ------------------------------------------------------------------ コネクトフォー(正面。1 マス = 1。前の板・後ろの板の 2 枚の間をコマが落ちる)
const C4 = { phiDeg: 90, d: 15 }, C4BOX = { l: -4.5, r: 4.5, b: -3.7, t: 3.3 };
// 丸い穴。始めと終わりの点を重ねない(absarc の一周は同じ点が 2 つでき、面取りに小さな欠けが出る)
const ring = (x, y, r, n = 120) => new THREE.Path().setFromPoints(Array.from({ length: n }, (_, k) => new THREE.Vector2(x + Math.cos(-k / n * Math.PI * 2) * r, y + Math.sin(-k / n * Math.PI * 2) * r)));
const holes = (r) => Array.from({ length: 42 }, (_, i) => { const x = i % 7 - 3, y = Math.floor(i / 7) - 2.5; return ring(x, y, r); });
const plate = (z, t, mat) => { const m = slab(7.36, 6.2, t, .16, .035, mat, holes(.43)); m.position.set(0, .06, z); m.geometry.translate(0, -.0, 0); return m; };
const c4plate = (z, t, mat) => { const s = rr(7.36 - .07, 6.24 - .07, .12); const g = new THREE.ExtrudeGeometry((() => { const q = new THREE.Shape(); const w = 3.645, b = -3.13, tp = 3.11, r = .12; q.moveTo(-w, b); q.lineTo(w, b); q.lineTo(w, tp - r); q.absarc(w - r, tp - r, r, 0, Math.PI / 2); q.lineTo(-w + r, tp); q.absarc(-w + r, tp - r, r, Math.PI / 2, Math.PI); q.closePath(); holes(.435).forEach((h) => q.holes.push(h)); return q; })(), { depth: t - .07, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 5, curveSegments: 48 }); g.translate(0, 0, z - t + .035); void s; return new THREE.Mesh(g, mat); };
const FRONT = () => woodMat('oak', { map: 'vP.yxz', seed: 14, pith: [5, -2.6], taper: .04, freq: 7, rough: .4, coat: .4 });
const DK = { A: '#6b4530', B: '#3a251a', env: .22, coat: .3 }, dark = (seed) => woodMat('darkframe', { seed, ...DK });
const frame = () => { const g = G(); for (const s of [-1, 1]) { const p = slab(.44, 6.86, .62, .1, .05, dark(3 + s)); p.position.set(s * 3.87, -.14, .1); g.add(p); const f = slab(.74, .3, .96, .07, .05, woodMat('darkframe', { map: 'vP.yxz', seed: 8 + s, ...DK })); f.position.set(s * 3.87, -3.44, .3); g.add(f);
    for (const y of [2.62, -2.75]) { const b = new THREE.Mesh(lathe([['M', 0, 0], ['L', .085, 0], ['L', .085, .02], ['Q', .07, .055, 0, .06]]), plain('#c9952f', { metalness: .9, roughness: .28, envMapIntensity: 1.2 })); b.position.set(s * 3.87, y, .1); g.add(b); const l = slab(.012, .11, .02, .002, .001, plain('#3a2608')); l.rotation.z = .6 * s; l.position.set(s * 3.87, y, .17); g.add(l); } }
  const bar = slab(7.4, .3, .5, .05, .04, woodMat('darkframe', { map: 'vP.yxz', seed: 6, ...DK })); bar.position.set(0, -3.27, .06); g.add(bar); return g; };
const c4o = { ground: false, span: 5.2, map: 4096, soft: .16, key: [-.42, .72, 1.05], fillI: 0, skyI: 1.2 };
ITEMS['c4-front'] = (q) => shoot(add(G(), c4plate(0, .13, FRONT()), frame()), V(C4, C4BOX, 0), 170, { samples: q.board, ...c4o });
// 後ろの板: 前の板の影だけを受ける(前の板そのものは写さない)
ITEMS['c4-back'] = (q) => { const g = add(G(), c4plate(-.3, .13, woodMat('oak', { map: 'vP.yxz', A: '#86633f', B: '#5c4127', seed: 7 }))); const f = c4plate(0, .13, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); g.add(f); return shoot(g, V(C4, C4BOX, 0), 170, { samples: q.board, ...c4o }); };
const c4disc = (c, c2) => (q) => { const r = .468, m = plain(c, { roughness: .28, clearcoat: .85, clearcoatRoughness: .1, envMapIntensity: .9 }); void c2;
  const d = new THREE.Mesh(lathe([['M', 0, 0], ['L', r, 0], ['L', r, .1], ['Q', r, .13, r * .95, .13], ['L', r * .86, .13], ['Q', r * .8, .13, r * .78, .1], ['L', r * .74, .085], ['L', r * .5, .085], ['Q', r * .46, .087, r * .45, .105], ['Q', r * .43, .118, r * .4, .118], ['L', 0, .118]]), m); d.position.z = -.29;
  // 前の板の穴のふちの影を、コマの上側に付ける
  const cover = (() => { const s = rr(1.6, 1.6, .01), h = new THREE.Path(); h.absarc(0, 0, .435, 0, Math.PI * 2, true); s.holes.push(h); const x = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false, curveSegments: 48 }), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); x.position.z = -.11; return x; })();
  return shoot(add(G(), d, cover), { phi: 90, d: 40, l: -.475, r: .475, b: -.475, t: .475 }, 260, { samples: q.spr, ...c4o, span: 1.4, map: 1024 }); };
ITEMS['c4-red'] = c4disc('#b4382e'); ITEMS['c4-blue'] = c4disc('#30609c');

// ------------------------------------------------------------------ 真上から見る盤(画面の SVG と同じ目盛りで作る。W・H = viewBox、u = 絵の 1 単位が SVG のいくつか)
import { paintMaps } from './scene.mjs';
export const TPAD = .5; // 影の余白(絵の単位)。画面では TPAD × u だけ外へはみ出して置く(board-art.js の flat と同じ)
const flat = (W, H, u, px, make, o = {}) => (q) => { const w = W / u, h = H / u; return shoot(make(w, h, u), { phi: 90, d: 60, l: -w / 2 - TPAD, r: w / 2 + TPAD, b: -h / 2 - TPAD, t: h / 2 + TPAD }, px, { samples: q.board, floor: -.42, fade: .48, span: Math.max(w, h) * .62 + 1, map: 4096, shadow: .4, soft: .2, blur: .06, key: [-.62, .62, 1.05], fillI: .2, ...o }); };
const maps = (W, H, u, scale, draw, o = {}) => ({ ...paintMaps(W, H, scale, draw, o), w: W / u, h: H / u, ...o });
const DARK = { A: '#6d4a35', B: '#432c1f', env: .4 }, P2 = Math.PI * 2;
const seg = (x, w, col, list) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); for (const [a, b, c, d] of list) { x.moveTo(a, b); x.lineTo(c, d); } x.stroke(); };
// 四角い枠(中が w2 × h2 の窓)
const rim = (w, h, holesIn, t, mat) => { const m = slab(w, h, t, .12, .05, mat, holesIn.map(([x, y, hw, hh]) => { const p = new THREE.Path(); p.moveTo(x - hw, y - hh); p.lineTo(x - hw, y + hh); p.lineTo(x + hw, y + hh); p.lineTo(x + hw, y - hh); p.closePath(); return p; })); return m; };
// 丸いくぼみ(すり鉢)。r = 口の半径、h = 深さ
const bowl = (x, y, r, h, mat) => {
  const p = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; p.push(new THREE.Vector2(r * Math.sin(a), -h * Math.cos(a))); }
  const g = new THREE.LatheGeometry(p, 40); g.rotateX(Math.PI / 2); const P = g.attributes.position, N = g.attributes.normal, ix = g.index.array;
  for (let i = 0; i < P.count; i++) { const n = new THREE.Vector3(-P.getX(i) / r / r, -P.getY(i) / r / r, -P.getZ(i) / h / h).normalize(); N.setXYZ(i, n.x, n.y, n.z); } // 面は内側(上)を向く
  for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]], cr = (P.getX(b) - P.getX(a)) * (P.getY(c) - P.getY(a)) - (P.getY(b) - P.getY(a)) * (P.getX(c) - P.getX(a)); if (cr < 0) { ix[i + 1] = c; ix[i + 2] = b; } }
  g.translate(x, y, 0); return new THREE.Mesh(g, mat);
};
const pit = (x, y, r) => ring(x, y, r, 56);

// リバーシ: 木の枠に、緑のフェルトの面。1 マス = 1、線は細い溝、4 つの点
const RV = 8.6;
ITEMS.reversi = flat(RV, RV, 1, 170, () => {
  const m = maps(RV, RV, 1, 230, (x, rx) => { x.fillStyle = '#4d7d63'; x.fillRect(0, 0, RV, RV); const L = []; for (let i = 0; i <= 8; i++) L.push([.3 + i, .3, .3 + i, 8.3], [.3, .3 + i, 8.3, .3 + i]); seg(x, .035, '#27463a', L); seg(rx, .06, '#555', L); for (const a of [2.3, 6.3]) for (const b of [2.3, 6.3]) { x.fillStyle = '#27463a'; x.beginPath(); x.arc(a, b, .085, 0, P2); x.fill(); } }, { grain: 0, depth: .6, blur: 3 });
  const felt = woodMat('maple', { paint: m, rough: .95, coat: 0, env: .1, post: 'diffuseColor.rgb*=.9+.2*fbm(vP*vec3(26.,26.,1.))*1.; diffuseColor.rgb*=.95+.1*vn(vP*90.);' });
  const f = slab(RV - .1, RV - .1, .2, .05, .01, felt); f.position.z = -.12;
  return add(G(), f, rim(RV, RV, [[0, 0, 4.03, 4.03]], .5, woodMat('darkframe', { ...DARK, expr: `wc=abs(q.y)>abs(q.x)?${woodExpr('darkframe', 3, 'q.yxz', DARK)}:${woodExpr('darkframe', 5, 'q', DARK)};` })));
});
// ヘックス(js/boards/fix.js の hex と同じ寸法)
// v = 縦長版(スマホの縦持ち用。hex-<路>-v)。x と y を入れ替えて描く。赤 = 上と下、青 = 左と右 は同じ(色も入れ替える)
for (const v of [0, 1]) for (const n of [7, 9, 11]) {
  const R = 20, W = Math.sqrt(3) * R, M = 22, X = (r, c) => M + W / 2 + c * W + r * W / 2, Y = (r) => M + R + r * 1.5 * R, w0 = Math.round(X(n - 1, n - 1) + W / 2 + M), h0 = Math.round(Y(n - 1) + R + M), u = 31, w = v ? h0 : w0, h = v ? w0 : h0, red = v ? '#3f6798' : '#a9493d', blue = v ? '#a9493d' : '#3f6798';
  ITEMS['hex-' + n + (v ? '-v' : '')] = flat(w, h, u, 1500 / (w0 / u), () => {
    const m = maps(w, h, u, 2000 / w0, (x, rx) => {
      if (v) for (const c of [x, rx]) c.transform(0, 1, 1, 0, 0, 0);
      const P = [[X(0, 0) - W / 2 - 14, Y(0) - R - 9], [X(0, n - 1) + W / 2 + 5, Y(0) - R - 9], [X(n - 1, n - 1) + W / 2 + 14, Y(n - 1) + R + 9], [X(n - 1, 0) - W / 2 - 5, Y(n - 1) + R + 9]], C = [(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2];
      const poly = (c, pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fill(); };
      x.fillStyle = '#8a6748'; x.fillRect(0, 0, w0, h0);
      for (const [a, b, col] of [[0, 1, red], [2, 3, red], [1, 2, blue], [3, 0, blue]]) poly(x, [P[a], P[b], C], col);
      rx.fillStyle = '#fff'; poly(rx, P, '#c8c8c8');
      const hexP = (cx, cy, k) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + k * Math.cos(a), cy + k * Math.sin(a)]; });
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const cx = X(r, c), cy = Y(r); poly(x, hexP(cx, cy, R + .6), '#5b432b'); poly(rx, hexP(cx, cy, R + .4), '#505050'); }
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const cx = X(r, c), cy = Y(r); x.save(); x.globalCompositeOperation = 'destination-out'; poly(x, hexP(cx, cy, R - 1.1), '#000'); x.restore(); poly(rx, hexP(cx, cy, R - 1.3), '#fff'); }
    }, { grain: .6, depth: .9, blur: 2 });
    return add(G(), slab(w / u, h / u, .42, .28, .06, woodMat('maple', { paint: m, map: 'vP.yxz', A: '#dfc79c', B: '#c3a376', seed: 4, rough: .5 })));
  });
}
// ウサギと猟犬(js/boards/fix.js の hare と同じ寸法)
const HX = [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4], HY = [1, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1], HE = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [1, 5], [3, 5], [4, 5], [5, 6], [4, 7], [5, 8], [6, 9], [5, 7], [5, 9], [7, 8], [8, 9], [7, 10], [8, 10], [9, 10]];
ITEMS.hare = flat(800, 440, 75, 140, (w, h, u) => {
  const px = (i) => 100 + HX[i] * 150, py = (i) => 90 + HY[i] * 130, L = HE.map(([a, b]) => [px(a), py(a), px(b), py(b)]);
  const m = maps(800, 440, u, 2.4, (x, rx) => { seg(x, 6, '#5f452b', L); seg(rx, 9, '#404040', L); x.strokeStyle = '#7c6040'; x.lineWidth = 2; x.strokeRect(14, 14, 772, 412); rx.strokeStyle = '#909090'; rx.lineWidth = 4; rx.strokeRect(14, 14, 772, 412); }, { grain: .5, depth: 1, blur: 3 });
  const o = { map: 'vP.yxz', A: '#dcc195', B: '#bf9b6a', seed: 6, freq: 5, rough: .45 }, at = HX.map((_, i) => [(px(i) - 400) / u, -(py(i) - 220) / u]);
  const g = add(G(), slab(w, h, .42, .26, .07, woodMat('kaya', { ...o, paint: m }), at.map(([x, y]) => pit(x, y, .36)))), b = woodMat('kaya', { ...o, A: '#bd9a6b', B: '#9c784c', rough: .95, coat: 0, env: 0 }); at.forEach(([x, y]) => g.add(bowl(x, y, .365, .3, b))); return g;
});
// ウサギ: 白い石に、耳と目
const hareMake = () => { const g = G(), wh = plain('#ebe6d8', { roughness: .24, clearcoat: .8, clearcoatRoughness: .12 }), dk = plain('#2b2724', { roughness: .3 }); g.add(new THREE.Mesh(dome(), wh)); for (const s of [-1, 1]) { const e = ball(1, 0); e.scale(.1, .3, .09); const m = new THREE.Mesh(e, wh); m.position.set(s * .15, .52, .1); m.rotation.z = -s * .2; g.add(m); const i = ball(1, 0); i.scale(.05, .2, .04); const k = new THREE.Mesh(i, plain('#c9988f')); k.position.set(s * .15, .52, .165); k.rotation.z = -s * .2; g.add(k); const y = new THREE.Mesh(ball(.042, 0), dk); y.position.set(s * .13, .03, .255); g.add(y); } const n = ball(1, 0); n.scale(.045, .03, .03); const nn = new THREE.Mesh(n, plain('#b9807a')); nn.position.set(0, -.09, .26); g.add(nn); return g; };
ITEMS['dome-hare'] = (q) => shoot(hareMake(), sprV(TOP, SPR.hare), SPX, { samples: q.spr, span: 1.5, map: 1024, shadow: .55, soft: .22, key: [-.62, .62, 1.05], fillI: .2 });
// チャイニーズチェッカー: 丸い木の盤に 121 のくぼみ(js/boards/fix2.js の chinese と同じ寸法)
ITEMS.chinese = flat(104, 100, 4.875, 72, (w, h, u) => {
  const pts = []; for (let r = -8; r <= 8; r++) for (let q = -8; q <= 8; q++) { const s = -q - r; if ((q >= -4 && r >= -4 && s >= -4) || (q <= 4 && r <= 4 && s <= 4)) pts.push([q, r]); }
  const P = ([q, r]) => [52 + (q + r / 2) * 5.2, 50 + r * 5.2 * .866], key = new Set(pts.map(String)), L = []; for (const [q, r] of pts) for (const [a, b] of [[1, 0], [0, 1], [1, -1]]) if (key.has(String([q + a, r + b]))) L.push([...P([q, r]), ...P([q + a, r + b])]);
  const m = maps(104, 100, u, 16, (x, rx) => { seg(x, .32, 'rgba(96,68,42,.75)', L); seg(rx, .5, '#8a8a8a', L); x.strokeStyle = 'rgba(96,68,42,.8)'; x.lineWidth = .5; rx.strokeStyle = '#707070'; rx.lineWidth = .9; for (const c of [x, rx]) { c.beginPath(); c.arc(52, 50, 46.6, 0, P2); c.stroke(); } }, { grain: .5, depth: .8, blur: 2 });
  const o = { A: '#c9a271', B: '#a27a4c', seed: 5, ringK: .5, rough: .42 }, R = 49 / u, s = new THREE.Shape(); s.absarc(0, 0, R - .07, 0, P2, false); const at = pts.map((p) => { const [x, y] = P(p); return [(x - 52) / u, -(y - 50) / u]; }); at.forEach(([x, y]) => s.holes.push(pit(x, y, .3)));
  const g0 = new THREE.ExtrudeGeometry(s, { depth: .4, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 4, curveSegments: 40 }); g0.translate(0, 0, -.435);
  const g = add(G(), new THREE.Mesh(g0, woodMat('oak', { ...o, paint: m }))), b = woodMat('oak', { ...o, A: '#a07c52', B: '#7d5c39', rough: .95, coat: 0, env: 0 }); at.forEach(([x, y]) => g.add(bowl(x, y, .275, .27, b))); return g;
}, { span: 12.5 });
// バックギャモン: 木の箱の中に、象嵌の三角(js/boards/fix2.js の backgammon と同じ寸法)
// v = 縦長版(スマホの縦持ち用。backgammon-v)。時計回りに 90 度回した形(自分の上がりの置き場が手前)
for (const v of [0, 1]) ITEMS['backgammon' + (v ? '-v' : '')] = flat(v ? 140 : 200, v ? 200 : 140, 14, 110, (w, h, u) => {
  const W = 200, H = 140, F = 6, TW = 13, BAR = 12, OFFW = 16, left0 = F, right0 = F + 6 * TW + BAR, field = F + 12 * TW + BAR, X = (i) => { const c = i >= 12 ? i - 12 : 11 - i; return (c < 6 ? left0 + c * TW : right0 + (c - 6) * TW) + TW / 2; };
  const m = maps(v ? H : W, v ? W : H, u, 10, (x, rx) => { if (v) for (const c of [x, rx]) c.transform(0, 1, -1, 0, H, 0); x.fillStyle = '#d9cba9'; x.fillRect(0, 0, W, H); for (let i = 0; i < 24; i++) { const t = i >= 12, y0 = t ? F : H - F, y1 = t ? F + 52 : H - F - 52, dark = (i % 2 === 0) === t; for (const [c, e, col] of [[rx, .1, '#b0b0b0'], [x, .5, dark ? '#97503f' : '#54705f'], [rx, .9, '#fff']]) { c.fillStyle = col; c.beginPath(); c.moveTo(X(i) - TW / 2 + e, y0); c.lineTo(X(i) + TW / 2 - e, y0); c.lineTo(X(i), y1 - e * 3); c.closePath(); c.fill(); } } x.fillStyle = '#4c3525'; x.fillRect(field + 1, 0, OFFW + 4, H); }, { grain: .55, depth: .5, blur: 2 });
  const fl = slab(w - .1, h - .1, .2, .05, .01, woodMat('maple', { paint: m, rough: .6, coat: .15, seed: 3 })); fl.position.z = -.2;
  const c = (x0, y0, x1, y1) => { const X0 = ((x0 + x1) / 2 - W / 2) / u, Y0 = -((y0 + y1) / 2 - H / 2) / u, a = (x1 - x0) / 2 / u, b = (y1 - y0) / 2 / u; return v ? [Y0, -X0, b, a] : [X0, Y0, a, b]; };
  return add(G(), fl, rim(w, h, [c(left0, F, left0 + 6 * TW, H - F), c(right0, F, right0 + 6 * TW, H - F), c(field + 2, F, field + 2 + OFFW, H / 2 - .8), c(field + 2, H / 2 + .8, field + 2 + OFFW, H - F)], .5, woodMat('darkframe', { ...DARK, seed: 6 })));
});

// 木のテーブルの天板(スカルなど、卓の上に札を置くゲームの下地)。板を並べただけの面で、影の余白は無い。画面では角を少し丸く切る
// v = 縦長版(スマホの縦持ち用)。木目は長い方へ流れる
for (const v of [0, 1]) ITEMS['table' + (v ? '-v' : '')] = (q) => {
  const u = 75, L = (v ? 880 : 900) / u, S0 = (v ? 560 : 560) / u, n = 5, t = S0 / n, g = G();
  // 板ごとに、木の芯までの距離(浅い = 山形の木目、深い・横 = まっすぐな木目)と色を少しずつ変える
  const tone = [['#a08060', '#78593f'], ['#987859', '#70533b'], ['#a48464', '#7b5c42'], ['#9b7b5b', '#73553c'], ['#a18161', '#77583e']], pith = [[3.4, -4.6], [4.6, -4.2], [.9, -6.4], [-5.2, -3.6], [-3.6, -4.8]];
  for (let i = 0; i < n; i++) {
    const [A, B] = tone[i], k = 2.1, m = woodMat('oak', { map: v ? `vP*${k}` : `vP.yxz*${k}`, A, B, seed: 21 + i * 3.7, pith: pith[i], taper: .045, freq: 6.2, ringK: .5, fibK: .15, poreK: .34, rough: .62, coat: .12, env: .3 });
    const w = t - .012, X = L + .4, s = v ? slab(w, X, .4, .03, .028, m) : slab(X, w, .4, .03, .028, m), c = (i + .5) * t - S0 / 2; // 長い方は画面の外まで伸ばす
    s.position.set(v ? c : 0, v ? 0 : c, 0); g.add(s);
  }
  const W = v ? S0 : L, H = v ? L : S0;
  return shoot(g, { phi: 90, d: 60, l: -W / 2, r: W / 2, b: -H / 2, t: H / 2 }, 150, { samples: q.board, floor: -.42, span: 8.5, map: 4096, shadow: 1, soft: .2, blur: .02, key: [-.62, .62, 1.05], fillI: .2 });
};

// ------------------------------------------------------------------ バトルシップの船(ship-0〜4 = 戦艦・巡洋艦・駆逐艦・駆逐艦・潜水艦。v = 縦向き。艦首は右/下)と、海図に刺すピン
// 1 マス = 1。船体の形は js/boards/nine.js の bsHullPath と同じ式。画像の余白は左上 .12・右下 .3(影の分)
{
  const LEN = [5, 4, 3, 3, 2], BEAM = [.33, .30, .265, .265, .18];
  const M = { side: '#87939a', top: '#a9b3b7', dark: '#5d6970', deck: '#b59d78', steel: '#75828a', black: '#2f3539', boat: '#d9d2c0' }, mats = {};
  const mt = (k) => mats[k] || (mats[k] = plain(M[k], { roughness: .55, clearcoat: .12, envMapIntensity: .45 }));
  const hullShape = (L, B, k = 1, dx = 0) => { const b = B * k, s = new THREE.Shape(), e = .04 + dx, a = .06 + dx; s.moveTo(a, 0); s.quadraticCurveTo(a, b * .8, .3 + dx * .5, b * .93); s.lineTo(L * .35, b); s.lineTo(L - 1.25, b * .98); s.quadraticCurveTo(L - .46, b * .84, L - e - .01, 0); s.quadraticCurveTo(L - .46, -b * .84, L - 1.25, -b * .98); s.lineTo(L * .35, -b); s.lineTo(.3 + dx * .5, -b * .93); s.quadraticCurveTo(a, -b * .8, a, 0); return s; };
  const ext = (sh, d, z, m, bev = .02) => { const x = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d - bev, bevelEnabled: true, bevelSize: 0, bevelThickness: bev, bevelSegments: 3, curveSegments: 20 }), mt(m)); x.position.z = z; return x; };
  const box = (x, y, w, h, t, z, m, r = .04) => { const o = slab(w, h, t, Math.min(r, w / 2 - .002, h / 2 - .002), Math.min(.015, t / 3), mt(m)); o.position.set(x, y, z + t); return o; };
  const cyl = (x, y, r, t, z, m, sx = 1) => { const g = new THREE.CylinderGeometry(r, r, t, 28); g.rotateX(Math.PI / 2); g.scale(sx, 1, 1); const o = new THREE.Mesh(g, mt(m)); o.position.set(x, y, z + t / 2); return o; };
  const bar = (x, y, z, L, dir, r = .02, m = 'dark') => { const g = new THREE.CylinderGeometry(r * .85, r, L, 14); g.rotateZ(-Math.PI / 2 * dir); const o = new THREE.Mesh(g, mt(m)); o.position.set(x + dir * L / 2, y, z); return o; };
  const turret = (g, x, dir, z, k = 1, n = 3) => { g.add(cyl(x, 0, .125 * k, z - .1, .1, 'side')); const s = new THREE.Shape(), a = .15 * k, b = .135 * k; s.moveTo(-a * dir, -b * .72); s.lineTo(a * .55 * dir, -b); s.lineTo(a * dir, -b * .62); s.lineTo(a * dir, b * .62); s.lineTo(a * .55 * dir, b); s.lineTo(-a * dir, b * .72); s.closePath(); const o = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .07 * k, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 3 }), mt('top')); o.position.set(x, 0, z); g.add(o); for (let i = 0; i < n; i++) g.add(bar(x + a * dir * .9, (i - (n - 1) / 2) * .075 * k, z + .05 * k, .3 * k, dir, .017 * k)); };
  const funnel = (g, x, z, r = .1, h = .26) => { g.add(cyl(x, 0, r, h, z, 'side', 1.25), cyl(x, 0, r * .72, .012, z + h, 'black', 1.25)); };
  const make = (i) => {
    const g = G(), L = LEN[i], B = BEAM[i];
    if (i === 4) { // 潜水艦: 葉巻の形の船体、細い甲板、司令塔
      const b = ball(1, 0); b.scale(L / 2 - .05, B, .15); const h = new THREE.Mesh(b, mt('steel')); h.position.set(L / 2, 0, .07); g.add(h);
      g.add(box(L / 2 - .02, 0, 1.36, .13, .05, .185, 'side', .06), box(.94, 0, .44, .17, .16, .22, 'top', .08), cyl(.86, 0, .03, .12, .38, 'dark'), cyl(1.0, 0, .022, .16, .38, 'dark'), box(.17, 0, .1, .44, .03, .1, 'dark', .03), cyl(1.42, 0, .035, .05, .235, 'dark'), bar(1.42, 0, .28, .17, 1, .014));
      return g;
    }
    g.add(ext(hullShape(L, B), .17, 0, 'side'), ext(hullShape(L, B, .86, .06), .02, .165, i < 2 ? 'deck' : 'steel', .008));
    const Z = .185;
    if (i === 0) {
      turret(g, .72, -1, .24); turret(g, 3.98, 1, .23); turret(g, 3.42, 1, .32);
      g.add(box(2.12, 0, 1.75, .36, .09, Z, 'side', .1), box(2.86, 0, .42, .32, .16, Z + .09, 'top', .08), box(2.84, 0, .28, .24, .16, Z + .25, 'side', .06), cyl(2.84, 0, .07, .1, Z + .41, 'top'), box(2.86, 0, .08, .34, .04, Z + .44, 'dark', .02), box(1.32, 0, .24, .22, .16, Z + .09, 'top', .06), cyl(1.32, 0, .03, .22, Z + .25, 'dark'));
      funnel(g, 2.38, Z + .09, .11, .24); funnel(g, 1.86, Z + .09, .1, .2);
      for (const y of [-1, 1]) { for (const x of [1.55, 2.12, 2.62]) g.add(cyl(x, y * .235, .045, .07, Z, 'top'), bar(x, y * .235, Z + .06, .11, x < 2 ? -1 : 1, .013)); for (const x of [1.72, 2.05]) g.add(box(x, y * .15, .2, .055, .05, Z + .09, 'boat', .025)); }
      g.add(cyl(4.42, .06, .02, .03, Z, 'dark'), cyl(4.42, -.06, .02, .03, Z, 'dark'), box(.3, 0, .1, .1, .04, Z, 'dark', .02));
    } else if (i === 1) {
      turret(g, .62, -1, .235, .88, 2); turret(g, 3.0, 1, .23, .88, 2); turret(g, 2.52, 1, .31, .88, 2);
      g.add(box(1.52, 0, 1.2, .3, .08, Z, 'side', .08), box(2.02, 0, .32, .27, .15, Z + .08, 'top', .07), box(2.0, 0, .2, .19, .13, Z + .23, 'side', .05), cyl(2.0, 0, .03, .16, Z + .36, 'dark'), box(1.0, 0, .2, .18, .1, Z + .08, 'top', .05), cyl(1.0, 0, .024, .2, Z + .18, 'dark'));
      funnel(g, 1.66, Z + .08, .09, .2); funnel(g, 1.32, Z + .08, .085, .18);
      for (const y of [-1, 1]) { for (const x of [1.15, 1.85]) g.add(cyl(x, y * .215, .038, .06, Z, 'top'), bar(x, y * .215, Z + .05, .1, x < 1.5 ? -1 : 1, .012)); g.add(box(1.5, y * .2, .2, .05, .05, Z, 'boat', .02)); }
    } else {
      turret(g, .5, -1, .23, .72, 2); turret(g, 2.12, 1, .23, .72, 2);
      g.add(box(1.66, 0, .3, .26, .13, Z, 'top', .06), box(1.65, 0, .18, .17, .11, Z + .13, 'side', .04), cyl(1.62, 0, .022, .2, Z + .24, 'dark'), box(1.12, 0, .56, .2, .05, Z, 'side', .06));
      funnel(g, 1.32, Z + .05, .08, .18); if (i === 2) funnel(g, .98, Z + .05, .075, .16); else g.add(box(.98, 0, .22, .16, .08, Z + .05, 'top', .04));
      for (const y of [-.05, .05]) g.add(bar(.7, y, Z + .05, .26, 1, .02, 'dark'));
      for (const y of [-1, 1]) g.add(box(1.36, y * .17, .17, .045, .045, Z, 'boat', .02));
    }
    return g;
  };
  for (let i = 0; i < 5; i++) for (const v of [0, 1]) ITEMS[`ship-${i}${v ? 'v' : ''}`] = (q) => {
    const g = G(), s = make(i), L = LEN[i], w = v ? 1 : L, h = v ? L : 1; s.position.x = -L / 2; g.add(s); if (v) g.rotation.z = -Math.PI / 2; const root = add(G(), g);
    return shoot(root, { phi: 90, d: 40, l: -w / 2 - .12, r: w / 2 + .3, b: -h / 2 - .3, t: h / 2 + .12 }, 100, { samples: q.spr, span: L * .62 + .6, map: 2048, shadow: .5, soft: .2, key: [-.62, .62, 1.05], fillI: .25 });
  };
  // ピン: 玉の頭が少し左上へ傾き、針の先がマスの真ん中の少し右下に刺さる
  for (const [k, c] of [['w', '#f0ece0'], ['r', '#b23a2e']]) ITEMS['pin-' + k] = topShot(() => {
    const g = G(), hd = new THREE.Vector3(-.045, .05, .46), pt = new THREE.Vector3(.13, -.15, 0), d = hd.clone().sub(pt), n = new THREE.CylinderGeometry(.018, .012, d.length(), 12), m = new THREE.Mesh(n, plain('#8d9296', { roughness: .3 })); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); m.position.copy(pt).addScaledVector(d, .5);
    const b = new THREE.Mesh(ball(.215, 0), plain(c, { roughness: .32, clearcoat: .6, clearcoatRoughness: .15, envMapIntensity: .8 })); b.position.copy(hd); return add(g, m, b);
  }, { shadow: .34 });
}

// ------------------------------------------------------------------ インカの黄金の駒: 木の探検家(meeple-0〜5)・帆布のテント(tent-0〜5)・宝石(gem-1 青緑、gem-5 黒曜石、gem-10 金)
// 席の色は js/boards/skull-cards.js の COLORS と同じ並び。斜め上(42 度)から見る。画面での置き方は js/boards/nine.js の IG_SPR
{
  const SEAT = ['#a4582f', '#456088', '#6c5382', '#8e4257', '#4b7060', '#98773a'], PHI = 42;
  const look = (root, box, px, q, o = {}) => shoot(root, { phi: PHI, d: 30, ...box }, px, { samples: q.spr, span: 1.7, map: 1024, shadow: .42, soft: .2, key: [-.6, -.42, 1.0], fillI: .5, ...o });
  const up = (shape, dep, mat, bev = .022) => { const g = new THREE.ExtrudeGeometry(shape, { depth: dep - 2 * bev, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 4, curveSegments: 14 }); g.translate(0, 0, -(dep - 2 * bev) / 2); g.rotateX(Math.PI / 2); return new THREE.Mesh(g, mat); };
  // つば広の帽子の人形。左半分の点を裏返してつなぐ
  const man = () => { const s = new THREE.Shape(); s.moveTo(-.08, .02); s.lineTo(-.34, .02); s.quadraticCurveTo(-.37, .03, -.35, .08); s.lineTo(-.2, .36); s.quadraticCurveTo(-.2, .4, -.25, .41); s.lineTo(-.4, .42); s.quadraticCurveTo(-.47, .45, -.45, .52); s.quadraticCurveTo(-.4, .62, -.27, .64); s.lineTo(-.12, .66); s.lineTo(-.13, .71); s.lineTo(-.3, .73); s.quadraticCurveTo(-.35, .77, -.29, .8); s.lineTo(-.16, .83); s.quadraticCurveTo(-.17, .99, -.08, 1.02); s.quadraticCurveTo(0, .985, .08, 1.02); s.quadraticCurveTo(.17, .99, .16, .83); s.lineTo(.29, .8); s.quadraticCurveTo(.35, .77, .3, .73); s.lineTo(.13, .71); s.lineTo(.12, .66); s.lineTo(.27, .64); s.quadraticCurveTo(.4, .62, .45, .52); s.quadraticCurveTo(.47, .45, .4, .42); s.lineTo(.25, .41); s.quadraticCurveTo(.2, .4, .2, .36); s.lineTo(.35, .08); s.quadraticCurveTo(.37, .03, .34, .02); s.lineTo(.08, .02); s.quadraticCurveTo(0, .24, -.08, .02); return s; };
  SEAT.forEach((c, i) => {
    ITEMS['meeple-' + i] = (q) => look(add(G(), up(man(), .22, plain(c, { roughness: .5, clearcoat: .25, envMapIntensity: .65 }))), { l: -.62, r: .92, b: -.62, t: .98 }, 130, q);
    ITEMS['tent-' + i] = (q) => {
      const g = G(), H = .92, W = .74, D = .62, cv = (k) => plain(new THREE.Color(c).lerp(new THREE.Color('#d8c39a'), k), { roughness: .95, clearcoat: 0, envMapIntensity: .35, side: THREE.DoubleSide });
      const tri = (pts, m) => { const b = new THREE.BufferGeometry(), v = []; for (const t of pts) v.push(...t); b.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); b.computeVertexNormals(); return new THREE.Mesh(b, m); };
      const quad = (a, b, c2, d, m) => tri([a, b, c2, a, c2, d], m), main = cv(.08), pale = plain('#dccaa2', { roughness: .95, clearcoat: 0, envMapIntensity: .35, side: THREE.DoubleSide });
      for (const s of [-1, 1]) {
        g.add(quad([0, -D, H], [s * W, -D, 0], [s * W, D, 0], [0, D, H], main));                         // 屋根
        const e = .016; g.add(quad([s * e, -D - .004, H + e], [s * (W + e), -D - .004, e], [s * (W + e), -D + .1, e], [s * e, -D + .1, H + e], pale));   // 手前のふちの帯
        g.add(tri([[0, -D + .02, H - .03], [s * W * .98, -D + .02, 0], [s * W * .44, -D + .02, 0]], cv(.3)));       // 開いた入口の布
        g.add(tri([[s * W * .2, -D + .01, H * .52], [s * W * .46, -D + .01, 0], [s * W * .62, -D - .1, .02]], pale)); // めくれた裏
        for (const y of [-D * .5, D * .7]) { const a = new THREE.Vector3(s * W * .98, y, .02), b = new THREE.Vector3(s * (W + .26), y, 0), m = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, a.distanceTo(b), 6), plain('#cbb88f', { roughness: 1 })); m.position.copy(a).lerp(b, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m); const pg = new THREE.Mesh(new THREE.CylinderGeometry(.018, .012, .09, 8), plain('#6d5237')); pg.rotation.x = Math.PI / 2; pg.position.set(s * (W + .26), y, .04); g.add(pg); }
      }
      g.add(tri([[0, D - .03, H], [-W, D - .03, 0], [W, D - .03, 0]], plain('#3a2c20', { roughness: 1, clearcoat: 0, side: THREE.DoubleSide })), quad([-W, -D, .006], [W, -D, .006], [W, D, .006], [-W, D, .006], plain('#33271c', { roughness: 1, clearcoat: 0 })));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1.02, 10), plain('#7a5a3a')); pole.rotation.x = Math.PI / 2; pole.position.set(0, -D + .03, .5); g.add(pole);
      return look(g, { l: -1.12, r: 1.3, b: -.78, t: 1.24 }, 100, q, { span: 2.4 });
    };
  });
  const rock = (geo, sx, sy, sz, rz, m) => { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .13 * Math.sin(p.getX(i) * 9.1 + p.getY(i) * 5.3 + p.getZ(i) * 7.7); p.setXYZ(i, p.getX(i) * sx * k, p.getY(i) * sy * k, p.getZ(i) * sz * k); } g.rotateZ(rz); g.computeVertexNormals(); g.computeBoundingBox(); g.translate(0, 0, -g.boundingBox.min.z); return add(G(), new THREE.Mesh(g, m)); };
  const gm = (c, o) => plain(c, { flatShading: true, roughness: .16, clearcoat: .9, clearcoatRoughness: .08, envMapIntensity: .9, ...o });
  for (const [n, f] of [['1', () => rock(new THREE.IcosahedronGeometry(.36, 0), 1.05, .82, .74, .5, gm('#2f9a90'))], ['5', () => rock(new THREE.OctahedronGeometry(.42, 1), 1.12, .86, .62, .9, gm('#45414f', { roughness: .1, envMapIntensity: 1.5 }))], ['10', () => rock(new THREE.DodecahedronGeometry(.4, 0), 1.15, .9, .66, .2, gm('#c8942c', { metalness: .55, roughness: .3 }))]])
    ITEMS['gem-' + n] = (q) => look(f(), { l: -.56, r: .82, b: -.62, t: .72 }, 90, q, { span: 1.2 });
}
