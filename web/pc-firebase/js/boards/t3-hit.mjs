/* ヒット&ブローの場面(2026-12-29): 木の卓。左右に答えを並べる板(溝に数字の札 4 枚と、ヒット=赤・ブロー=白のピンの穴)、
 * 板のいちばん上の溝は、当てる相手の数(伏せた札。決着で表になる)。手前(横長は右)に、入れる溝と 0〜9 の札の箱。長さの単位 = 札の幅。
 * 札を押すと溝へ、溝の札を押すと箱へ戻る(ドラッグでも置ける)。「決定」で札が板の段へ移り、ピンが 1 本ずつ刺さる。
 * 相手の数は、決着まで札にも描かない(b.secrets が -1 の間は、裏の札だけ)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, TW = 1, TD = 1.22, TH = .4, CP = 1.09, PITCH = 1.4, B0 = .3, SL = .17, FR = .34, NUM = .62, PEG = 1.36, HEAD = 1.95, FONT = '"Zen Antique"';
T.wait(document.fonts.load(`700 60px ${FONT}`, '0123456789').catch(() => {}));
// ------------------------------------------------------------ 札
const AT = 4, CELL = 192; let faceMat = null, geos = new Map();
function atlas() {
  const c = document.createElement('canvas'); c.width = AT * CELL; c.height = 3 * CELL; const g = c.getContext('2d');
  const grain = (x, y, w, h, a, col) => { for (let i = 0; i < 26; i++) { const k = T.rnd(i * 3.1 + x + y * 2); g.strokeStyle = col; g.globalAlpha = a * (.4 + T.rnd(i + x)); g.lineWidth = .6 + 2 * T.rnd(i * 7 + y); g.beginPath(); g.moveTo(x + k * w, y); g.bezierCurveTo(x + k * w + 9 * (T.rnd(i) - .5), y + h * .3, x + k * w + 9 * (T.rnd(i + 5) - .5), y + h * .7, x + k * w, y + h); g.stroke(); } g.globalAlpha = 1; };
  for (let i = 0; i < 12; i++) {
    const x = i % AT * CELL, y = Math.floor(i / AT) * CELL; g.save(); g.beginPath(); g.rect(x, y, CELL, CELL); g.clip();
    if (i === 11) { g.fillStyle = '#7a4527'; g.fillRect(x, y, CELL, CELL); grain(x, y, CELL, CELL, .3, '#3e1f0f'); }
    else { g.fillStyle = '#f3ead5'; g.fillRect(x, y, CELL, CELL); grain(x, y, CELL, CELL, .09, '#b79a68'); }
    if (i < 10) { // 彫って墨を入れた数字: 右下に明るい縁、左上に暗い縁
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `700 ${CELL * .92}px ${FONT}`; const m = g.measureText(String(i)), cx = x + CELL / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, cy = y + CELL / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      g.fillStyle = '#fffdf4'; g.fillText(i, cx + 2.6, cy + 2.6); g.fillStyle = '#8d7a58'; g.fillText(i, cx - 1.8, cy - 1.8); g.fillStyle = '#0f1216'; g.fillText(i, cx, cy);
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** 札の形。d = 0〜9(-1 = 数字を描かない)。上は象牙色、下は木の 2 枚合わせ */
function tileGeo(d) {
  if (geos.has(d)) return geos.get(d); const src = T.merge([T.loft(T.rounded(T.rectPts(TW, TD), .13, 3), [{ y: 0, d: .05, a: -1.2 }, { y: .05, d: 0, a: 0 }, { y: TH * .42, d: 0, a: 0 }], { base: true }), T.slab(T.rectPts(TW, TD), .13, TH * .42, TH, .07, { seg: 3 })]).toNonIndexed();
  const p = src.attributes.position, n = src.attributes.normal, uv = src.attributes.uv, cell = (i, u, v) => [(i % AT + .02 + u * .96) / AT, 1 - (Math.floor(i / AT) + .02 + v * .96) / 3];
  for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, up = Math.min(n.getY(i), n.getY(i + 1), n.getY(i + 2)) > .9, back = y < TH * .42 - .001, k = back ? 11 : up && d >= 0 ? d : 10; for (let j = i; j < i + 3; j++) { const u = p.getX(j) / TD + .5, v = p.getZ(j) / TD + .5, s = Math.abs(n.getY(j)) > .5; uv.setXY(j, ...cell(k, s ? u : (p.getX(j) + p.getZ(j)) / 2.4 + .5, s ? v : p.getY(j) * .8 + .2)); } }
  geos.set(d, src); return src;
}
const FACE = T.Q0, DOWN = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI);
/** 裏向き(伏せた札)は、上下がひっくり返るので、置く高さを札の厚みだけ上げる */
const at = (x, y, z, s = 1, down = false) => ({ p: V(x, y + (down ? TH * s : 0), z), q: (down ? DOWN : FACE).clone(), s });

const widthOf = (D) => FR * 2 + NUM + D * CP + PEG, depthOf = (R) => FR * 2 + HEAD + R * PITCH;
const holes = (D) => (D === 4 ? [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]] : [[-.25, -.25], [.25, -.25], [-.25, .25]]);
/** 板の中の場所(板の真ん中が原点)。r = -1 は、当てる数の溝 */
const colX = (D, i) => -widthOf(D) / 2 + FR + NUM + (i + .5) * CP, rowZ = (R, r) => -depthOf(R) / 2 + FR + (r < 0 ? HEAD / 2 - .06 : HEAD + (r + .5) * PITCH), pegX = (D) => widthOf(D) / 2 - FR - PEG / 2 + .04;

const def = {
  name: 'hit', ink: ['#2b1a0e', '#3f2814'], bg: '#d9bf92', light: { at: [-6, 15, -6.5], key: 2.25, color: '#fff3de', fill: .6, sky: '#fffaf0', ground: '#b59a74', env: .42, span: 16, soft: 2.4 },
  need() { T.tex('oak'); T.tex('walnut'); T.tex('felt'); },
  build(sc) {
    P.oakTable(sc, 0, { off: [-.14, .40] }); faceMat = sc.face = T.phy({ map: atlas(), roughness: .55, clearcoat: .1, clearcoatRoughness: .5, envMapIntensity: .55 }); sc.used = T.phy({ map: faceMat.map, roughness: .5, color: '#b9b2a4' });
    sc.wood = (k = 1) => T.phy({ map: T.tex('walnut', { rep: [k, k] }), color: '#c08f68', roughness: .5, clearcoat: .1, clearcoatRoughness: .5 }); sc.dark = T.std({ map: T.tex('walnut', { rep: [1, 1], rot: Math.PI / 2 }), color: '#6f4c36', roughness: .7 });
    const peg = T.lathe([[0, .17], [.06, .168], [.12, .15], [.162, .11], [.17, .06], [.155, .015], [.115, 0], [.075, -.01], [.068, -.3], [0, -.31]].reverse(), 16); sc.pegGeo = peg; sc.pegMat = [T.phy({ color: '#c8281e', roughness: .24, clearcoat: .8, clearcoatRoughness: .15 }), T.phy({ color: '#f7f3e8', roughness: .3, clearcoat: .6, clearcoatRoughness: .2 })];
    sc.boards = []; sc.tiles = new Map(); sc.pegs = []; sc.free = [];
  },
  view({ sc }) { const L = sc.L; if (!L) return { pitch: 1.1, fov: 16, pts: [[-5, 0, -5], [5, 0, 5]] }; const [x0, z0, x1, z1] = L.box; return { pitch: L.port ? 1.27 : 1.24, fov: 12, pts: [[x0, .3, z0], [x1, .3, z0], [x0, .3, z1], [x1, .3, z1]], pad: L.port ? [.004, .004, .004, .004] : [.012, .006, .012, .006], key: L.key }; },
  cell(ray, t, on, cx, cy) { const L = t.L; if (!L) return null; const p = on(cx, cy, B0); if (!p) return null; const s = L.in.s, i = Math.floor((p.x - L.in.x) / (CP * s) + L.D / 2); return Math.abs(p.z - L.in.z) < 1.3 * s && i >= 0 && i < L.D ? 'sl' + i : null; },
  hover(k, t) { const p = [...t.tiles.values()].find((q) => q.cell === k); const q = p ? p.home : /^sl/.test(k) ? { p: V(t.L.slot(+k.slice(2)).p.x, t.L.slot(0).p.y, t.L.slot(0).p.z), s: t.L.in.s } : null; if (!q) return null; const s = q.s ?? 1; return T.mark('hover', V(q.p.x, q.p.y + (p ? TH * s : 0) + .02, q.p.z), { w: TW * s * 1.02, d: TD * s * 1.02 }); },
};
// ------------------------------------------------------------ 板と箱
const MAT = (map) => T.std({ map, transparent: true, roughness: .95, envMapIntensity: .25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
/** 答えを並べる板。D = 桁数、R = 段の数 */
function makeBoard(t, D, R) {
  const g = new THREE.Group(), W = widthOf(D), H = depthOf(R), w = D * CP + .06, cx = colX(D, 0) - CP / 2 + D * CP / 2;
  g.add(T.mesh(T.slab(T.rectPts(W, H), .28, 0, B0, .05, { uvs: .16 }), t.wood()));
  // 縁と、溝の間の桟(札はこの間に置く)。右はピンを刺す台
  g.add(T.mesh(P.moulding(W - .5, H - .5, [[0, B0 - .02], [0, B0 + SL - .05], [.04, B0 + SL], [.17, B0 + SL + .02], [.23, B0 + SL - .04], [.25, B0 - .02], [.25, .06], [.24, 0]], { r0: .1, r1: .3, seg: 8, uvs: .16 }), t.wood()));
  const bars = [], bar = (z, ww, x, dd = PITCH - TD - .05) => { const b = T.slab(T.rectPts(ww, dd), .03, B0 - .01, B0 + SL, .035, { uvs: .16, seg: 3 }); b.translate(x, 0, z); bars.push(b); };
  for (let r = 0; r <= R; r++) bar(rowZ(R, 0) - PITCH / 2 + r * PITCH, w + .02, cx); g.add(T.mesh(T.merge(bars), t.wood()));
  const top = -H / 2 + FR + HEAD - .1; { const b = T.slab(T.rectPts(PEG - .1, R * PITCH - .02), .08, B0 - .01, B0 + SL, .04, { uvs: .16 }); b.translate(pegX(D), 0, top + .1 + R * PITCH / 2); g.add(T.mesh(b, t.wood())); }
  // 溝の底(暗い)・段の数字・穴・見出しの字は、1 枚の絵で
  const flat = T.drawn(W, H, 74, (c) => {
    const pit = (x, z, ww, dd) => { c.fillStyle = 'rgba(52,22,8,.62)'; c.beginPath(); c.roundRect(x - ww / 2, z - dd / 2, ww, dd, .06); c.fill(); const s = c.createLinearGradient(0, z - dd / 2, 0, z - dd / 2 + .3); s.addColorStop(0, 'rgba(12,5,2,.6)'); s.addColorStop(1, 'rgba(12,5,2,0)'); c.fillStyle = s; c.fillRect(x - ww / 2, z - dd / 2, ww, .3); };
    for (let r = 0; r < R; r++) pit(cx, rowZ(R, r), w, TD + .06); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 .5px ${FONT}`;
    for (let r = 0; r < R; r++) { const x = -W / 2 + FR + NUM / 2 - .03, z = rowZ(R, r) + .03; c.fillStyle = 'rgba(28,12,5,.9)'; c.fillText(r + 1, x - .012, z - .014); c.fillStyle = '#e9cfa6'; c.fillText(r + 1, x, z); }
  }, { mat: MAT }); flat.position.y = B0 + .004; g.add(flat);
  const hole = T.drawn(PEG, R * PITCH, 90, (c) => { for (let r = 0; r < R; r++) for (const [x, z] of holes(D)) { const y = -R * PITCH / 2 + (r + .5) * PITCH + z, q = c.createRadialGradient(x - .02, y - .03, .01, x, y, .098); q.addColorStop(0, '#120703'); q.addColorStop(.8, '#2a140a'); q.addColorStop(1, '#4b2a17'); c.fillStyle = q; c.beginPath(); c.arc(x, y, .098, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,222,180,.35)'; c.lineWidth = .018; c.beginPath(); c.arc(x, y, .106, .3, 2.4); c.stroke(); } }); hole.position.set(pegX(D), B0 + SL + .004, top + .1 + R * PITCH / 2); g.add(hole);
  // 当てる数の台: 一段高い板に、溝 1 本
  { const z = rowZ(R, -1), b = T.slab(T.rectPts(w + .3, TD + .34), .12, B0 - .01, B0 + .1, .04, { uvs: .16 }); b.translate(cx, 0, z); g.add(T.mesh(b, t.wood())); const s = T.drawn(w + .3, TD + .34, 74, (c) => { c.fillStyle = 'rgba(24,10,4,.62)'; c.beginPath(); c.roundRect(-w / 2, -TD / 2 - .05, w, TD + .1, .1); c.fill(); }, { mat: MAT }); s.position.set(cx, B0 + .104, z); g.add(s); }
  return g;
}
const headY = B0 + .1, rowY = B0;
/** 0〜9 の札の箱と、入れる溝。s = 大きさ */
function makeTray(t, D) {
  const g = new THREE.Group(), W = 5 * 1.16 + .5, H = 2 * 1.4 + .5; g.add(T.mesh(T.slab(T.rectPts(W, H), .3, 0, .22, .05, { uvs: .16 }), t.wood())); g.add(T.mesh(P.moulding(W - .4, H - .4, [[0, .2], [0, .36], [.04, .41], [.14, .42], [.19, .37], [.2, .2], [.2, .05], [.19, 0]], { r0: .16, r1: .32, seg: 8, uvs: .16 }), t.wood()));
  const b = []; for (let i = 1; i < 5; i++) { const s = T.slab(T.rectPts(.09, H - .42), .03, .2, .36, .03, { uvs: .16, seg: 3 }); s.translate((i - 2.5) * 1.16, 0, 0); b.push(s); } { const s = T.slab(T.rectPts(W - .42, .11), .03, .2, .36, .03, { uvs: .16, seg: 3 }); b.push(s); } g.add(T.mesh(T.merge(b), t.wood()));
  const f = T.drawn(W, H, 70, (c) => { for (let i = 0; i < 10; i++) { const x = (i % 5 - 2) * 1.16, z = i < 5 ? -.7 : .7; c.fillStyle = '#1b0c05'; c.globalAlpha = .82; c.beginPath(); c.roundRect(x - .53, z - .64, 1.06, 1.28, .12); c.fill(); } }, { mat: MAT }); f.position.y = .224; g.add(f); return g;
}
function makeIn(t, D) {
  const g = new THREE.Group(), W = D * CP + .8, H = TD + .7; g.add(T.mesh(T.slab(T.rectPts(W, H), .26, 0, .22, .05, { uvs: .16 }), t.wood())); g.add(T.mesh(P.moulding(D * CP + .1, TD + .12, [[0, .2], [0, .34], [.03, .38], [.2, .38], [.3, .3], [.34, .2]], { r0: .1, r1: .3, seg: 8, uvs: .16 }), t.wood()));
  const f = T.drawn(W, H, 74, (c) => { c.fillStyle = 'rgba(22,9,3,.72)'; c.fillRect(-D * CP / 2 - .05, -TD / 2 - .06, D * CP + .1, TD + .12); c.strokeStyle = 'rgba(255,224,186,.28)'; c.lineWidth = .02; for (let i = 1; i < D; i++) { const x = (i - D / 2) * CP; c.beginPath(); c.moveTo(x, -TD / 2 + .1); c.lineTo(x, TD / 2 - .1); c.stroke(); } }, { mat: MAT }); f.position.y = .224; g.add(f); return g;
}
/** 並べ方。横長 = 板 2 枚(ひとりは 1 枚)+右に入れる所。縦長 = 板を横に並べ、下に入れる所 */
function plan(b, port, R) {
  const D = b.digits, n = b.solo ? 1 : 2, W = widthOf(D), H = depthOf(R), gap = port ? .12 : .4, L = { D, R, n, port, key: [D, R, n, port].join() }, full = n * W + (n - 1) * gap;
  if (port) { const w = Math.max(full, 2 * W + gap), s = w / (5 * 1.16 + .5) * (D === 4 ? .86 : .9), z = H / 2 + .25; L.b = n === 2 ? [-(W + gap) / 2, (W + gap) / 2] : [0]; L.in = { x: 0, z: z + .96 * 1.5, s: 1.5 }; L.tr = { x: 0, z: L.in.z + .96 * 1.5 + .15 + 1.65 * s, s }; L.box = [-w / 2 - .05, -H / 2 - .85, w / 2 + .05, L.tr.z + 1.65 * s + .1]; }
  else { const s = 1.12, w2 = (5 * 1.16 + .5) * s, w = full + .9 + w2, x0 = -w / 2; L.b = n === 2 ? [x0 + W / 2, x0 + W * 1.5 + gap] : [x0 + W / 2]; const x = w / 2 - w2 / 2; const z = H * .14; L.in = { x, z: z - 1.75, s: 1.3 }; L.tr = { x, z: z + 1.9 * s, s }; L.box = [-w / 2, -H / 2 - .8, w / 2, H / 2]; }
  L.row = (k, r, i) => at(L.b[k] + colX(D, i), rowY, rowZ(R, r)); L.head = (k, i, down) => at(L.b[k] + colX(D, i), headY, rowZ(R, -1), 1, down);
  L.peg = (k, r, j) => { const [x, z] = holes(D)[j]; return { p: V(L.b[k] + pegX(D) + x, B0 + SL, rowZ(R, r) + z) }; };
  L.slot = (i) => at(L.in.x + (i - (D - 1) / 2) * CP * L.in.s, .22 * L.in.s, L.in.z, L.in.s); L.home = (d) => { const i = (d + 9) % 10; return at(L.tr.x + (i % 5 - 2) * 1.16 * L.tr.s, .23 * L.tr.s, L.tr.z + (i < 5 ? -.7 : .7) * L.tr.s, L.tr.s); }; return L;
}
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const me = b.solo ? 0 : A.mySeat, port = t.port, human = A.view.human && !A.view.outcome, over = !!A.view.outcome, gate = !!document.getElementById('passgate'), sp = A.speed, now = performance.now(), D = b.digits, seats = b.solo ? [0] : [me, 1 - me], turn = A.view.toMove;
  window.HITBLOW.strip(b, A);
  const len = Math.max(...seats.map((s) => (b.guesses[s] || []).length)), bw = document.querySelector('#boardwrap'), base = port ? (bw && bw.clientHeight < bw.clientWidth * 1.2 ? 6 : 8) : 10, R = len <= base ? base : Math.ceil(len / 2) * 2;
  const key = [D, R, seats.length, port].join(), st = t.st && t.st.h === A.handle && t.st.me === me ? t.st : null, fresh = !st || t.st.key !== key || A.reduce;
  // ---- 板・箱(桁数・段数・画面の向きが変わった時だけ作り直す)
  if (!t.L || t.L.key !== key) { for (const g of t.fixed || []) { g.removeFromParent(); g.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material && m.material.map && m.material.map.isCanvasTexture) m.material.map.dispose(); }); } t.L = plan(b, port, R); const L = t.L, add = (g, x, z, s = 1) => { g.position.set(x, 0, z); g.scale.setScalar(s); t.add(g); t.applyEnv(g); return g; }; t.fixed = [...L.b.map((x) => add(makeBoard(t, D, R), x, 0)), add(makeTray(t, D), L.tr.x, L.tr.z, L.tr.s), add(makeIn(t, D), L.in.x, L.in.z, L.in.s)]; }
  const L = t.L; if (A.reduce || fresh) t.finish();
  // ---- 入れた数字: A.sel(空きは '_')。前の手の残りは使わない
  const pad = (v) => String(v).padStart(D, '0'), sel = (typeof A.sel === 'string' && human ? A.sel : '').padEnd(D, '_').slice(0, D).split(''), full = !sel.includes('_'), code = full ? parseInt(sel.join(''), 10) : -1, set = (a) => { A.sel = a.every((c) => c === '_') ? null : a.join(''); A.redraw(); }, put = (d, i = sel.indexOf('_')) => { if (!human || i < 0) return; const a = sel.slice(), o = a.indexOf(String(d)); if (o >= 0) a[o] = a[i] !== '_' && o !== i ? a[i] : '_'; a[i] = String(d); set(a); }, back = (i) => { const a = sel.slice(); a[i] = '_'; set(a); };
  // ---- 札の行き先
  const want = new Map(), W = (k, d, pose, cell) => want.set(k, { d, pose, cell });
  seats.forEach((s, k) => { (b.guesses[s] || []).forEach(([c], r) => [...pad(c)].forEach((ch, i) => W(`g${s}-${r}-${i}`, +ch, L.row(k, r, i)))); });
  const secretOf = (k) => (b.solo ? 0 : k === 0 ? 1 - me : me); for (let k = 0; k < L.n; k++) { const s = secretOf(k), v = b.secrets[s], known = v >= 0 && !gate && (over || (!b.solo && s === me)); if (known || (b.solo ? true : !b.setting)) for (let i = 0; i < D; i++) W(`s${s}-${i}`, known ? +pad(v)[i] : -1, L.head(k, i, !known)); }
  sel.forEach((c, i) => { if (c !== '_') W('r' + i, +c, L.slot(i), 'sl' + i); }); for (let d = 0; d < 10; d++) if (!sel.includes(String(d))) W('t' + d, d, L.home(d), 'tl' + d);
  // ---- 前の盤との違いを動きに
  const make = (d) => { const p = t.piece(new THREE.Group(), 'tile', { foot: 0 }); p.m = T.mesh(tileGeo(d), t.face, { parent: p.g }); p.d = d; t.applyEnv(p.g); return p; }, paint = (p, d) => { if (p.d !== d) { p.d = d; p.m.geometry = tileGeo(d); } }, old = t.tiles, next = new Map(), spare = new Map(old), claim = (k) => { const p = spare.get(k); if (p) spare.delete(k); return p; }; let end = 0; const T0 = now, noise = (ms, k = .4, r = 1) => A.later(ms, () => K.clack('wood', k, r));
  const cnt = seats.map((s) => (b.guesses[s] || []).length), grew = st && !fresh ? seats.map((s, k) => cnt[k] - st.cnt[k]) : seats.map(() => 0), added = grew.findIndex((x) => x > 0), wasSet = st && !fresh && st.setting, put1 = (p, w) => { t.put(p, w.pose); };
  // 1) 同じ場所にある物
  for (const [k, w] of want) { const p = old.get(k); if (p && (p.d === w.d || (k[0] === 's' && w.d >= 0))) { claim(k); next.set(k, p); } }
  // 2) 箱と溝の行き来・溝から板へ
  const from = (k, w) => { if (next.has(k)) return; let c = null; if (k[0] === 'r') c = spare.get('t' + w.d) || [...spare].filter(([q, p]) => q[0] === 'r' && p.d === w.d).map((e) => e[1])[0]; else if (k[0] === 't') c = [...spare].filter(([q, p]) => q[0] === 'r' && p.d === w.d && added !== 0 && !(wasSet && !b.setting)).map((e) => e[1])[0]; else c = [...spare].filter(([q, p]) => q[0] === 'r' && p.d === w.d && q[1] === k.slice(-1)).map((e) => e[1])[0]; if (!c) return; for (const [q, p] of spare) if (p === c) spare.delete(q); next.set(k, c); c.moved = 1; };
  for (const pre of ['g', 's', 'r', 't']) for (const [k, w] of want) if (k[0] === pre) from(k, w);
  for (const p of spare.values()) t.drop(p);
  let nT = 0, nP = 0; for (const [k, w] of want) {
    let p = next.get(k); const born = !p; if (!p) { p = make(w.d); next.set(k, p); } p.cell = null; const i = +k.slice(-1);
    if (fresh) { paint(p, w.d); put1(p, w); if (k[0] === 'r') p.cell = w.cell; else if (k[0] === 't') p.cell = human && !full ? w.cell : null; continue; }
    if (k[0] === 's') {
      if (born) { p.g.visible = true; t.pose(p, { p: V(w.pose.p.x, 2, L.box[1] - 4), q: w.pose.q, s: 1 }); const e = t.go(p, w.pose, { dur: 520 * sp, hop: .6, delay: i * 90 * sp, ease: 'fly' }); noise(300 + i * 90 + 160, .3, 1.05); end = Math.max(end, e); }
      else if (p.moved) { const e = t.go(p, w.pose, { dur: 420 * sp, hop: 1.7, delay: i * 80 * sp }); noise(400 + i * 80, .34, 1); end = Math.max(end, e); }
      else if (p.d !== w.d || p.home.q.angleTo(w.pose.q) > .1) { p.flip = w; } // 伏せた札を表に(下で、ピンの後に)
      else t.put(p, w.pose);
    } else if (k[0] === 'g') {
      if (added >= 0 && (born || p.moved)) { if (born) t.pose(p, { p: V(w.pose.p.x + (T.rnd(i + cnt[added]) - .5) * .8, 2.4, L.box[1] - 4.5), q: T.yaw((T.rnd(i * 5 + cnt[added]) - .5) * .5), s: 1 }); const dl = born ? i * 120 : i * 85, du = born ? 560 : 430, e = t.go(p, w.pose, { dur: du * sp, hop: born ? .7 : 1.6, delay: dl * sp }); noise(dl + du * .93, .36, .96 + i * .03); end = Math.max(end, e); } else t.put(p, w.pose);
    } else if (k[0] === 'r') { if (p.home && p.home.p.distanceTo(w.pose.p) < .01 && !p.held) t.put(p, w.pose); else { t.go(p, w.pose, { dur: (p.held ? 150 : 270) * sp, hop: p.held ? 0 : 1.1 }); noise(p.held ? 110 : 235, .32, 1.06); nT++; } p.cell = w.cell; p.held = 0; }
    else { if (born) { t.pose(p, { p: w.pose.p.clone().add(V(0, -.62 * L.tr.s, 0)), q: FACE, s: L.tr.s }); t.go(p, w.pose, { dur: 260 * sp, hop: 0, delay: (420 + (w.d + 9) % 10 * 22) * sp, ease: 'plain' }); } else if (p.home && p.home.p.distanceTo(w.pose.p) > .01) { t.go(p, w.pose, { dur: 260 * sp, hop: 1 }); noise(225, .28, 1.1); } else t.put(p, w.pose); p.cell = human && !full ? w.cell : null; }
    p.moved = 0;
  }
  t.tiles = next;
  // ---- ピン: 新しい段は、札が並んだ後に 1 本ずつ(ヒットから)
  const pegs = []; seats.forEach((s, k) => (b.guesses[s] || []).forEach(([, h, bl], r) => { for (let j = 0; j < h + bl; j++) pegs.push({ k: `${s}-${r}-${j}`, c: j < h ? 0 : 1, pose: L.peg(k, r, j), isNew: k === added && r === cnt[k] - 1, j }); }));
  const op = t.pegMap || new Map(), np = new Map(); let pe = end ? end + 170 * sp : 0; for (const q of pegs) { let p = op.get(q.k); if (p && p.c !== q.c) { t.drop(p); p = null; } op.delete(q.k); if (!p) { p = t.piece(T.mesh(t.pegGeo, t.pegMat[q.c]), 'peg', { foot: 0 }); p.c = q.c; } np.set(q.k, p); if (!q.isNew || fresh) { t.put(p, q.pose); continue; } const a = pe + nP++ * 190 * sp; p.g.visible = false; t.pose(p, { p: q.pose.p.clone().add(V(0, 2.2, .5)) }); p.g.visible = false; const du = 260 * sp; t.go(p, q.pose, { at: a, dur: du, hop: 0, start: (x) => { x.g.visible = true; }, ease: (u, x, f, o) => { const h = u * u; x.g.position.lerpVectors(f.p, o.p, Math.min(1, h * 1.02)); } }); A.later((a - now) / sp + 235, () => A.sfx('PEG', 0, { volume: q.c ? .5 : .8, rate: q.c ? 1.18 : .92 + q.j * .06 })); end = Math.max(end, a + du); }
  for (const p of op.values()) t.drop(p); t.pegMap = np;
  // ---- 決着: 当てる数を表に返し、当たった段と一緒に跳ねる
  const flips = [...next].filter(([, p]) => p.flip); if (flips.length) { let a = Math.max(end, now) + 260 * sp; flips.forEach(([k, p], i) => { const w = p.flip; p.flip = null; paint(p, w.d); const q0 = p.g.quaternion.clone(), y0 = p.g.position.y; t.go(p, w.pose, { at: a + i * 150 * sp, dur: 430 * sp, hop: 0, ease: (u, x, f, o) => { const h = ss(.12, .82, u); x.g.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI * h)); const c = Math.sin(Math.PI * h); x.g.position.set(o.p.x, y0 + (o.p.y - y0) * h + Math.sin(Math.PI * u) * 1.1 + c * .1, o.p.z); if (u >= 1) t.pose(x, o); } }); noise((a - now) / sp + i * 150 + 400, .36, 1.02); }); end = a + (flips.length - 1) * 150 * sp + 430 * sp;
    if (over) { const win = [...next].filter(([k]) => { const m = /^g(\d)-(\d+)-(\d)$/.exec(k); if (!m) return false; const g = b.guesses[+m[1]][+m[2]]; return g && g[1] === D && +m[2] === b.guesses[+m[1]].length - 1; }); const hop = [...win, ...flips]; hop.forEach(([k, p]) => { const i = +k.slice(-1); t.go(p, p.home, { at: end + (120 + i * 90) * sp, dur: 420 * sp, hop: .9, ease: 'fly' }); }); if (win.length) end += (120 + 3 * 90 + 420) * sp; } }
  if (end > now && !A.reduce) { A.anim(end - now + 40); A.land(-1); } else if (added >= 0) A.land(0);
  t.st = { h: A.handle, me, key, cnt, setting: b.setting }; t.sel = sel;
  // ---- 押す所・字
  let html = ''; for (let d = 0; d < 10; d++) { const p = L.home(d); html += T.hit(`data-tl="${d}"`, [p.p.x, p.p.y, p.p.z, 1.14 * p.s, 1.36 * p.s, TH * p.s], human && !full && !sel.includes(String(d)), String(d)); } sel.forEach((c, i) => { const p = L.slot(i); html += T.hit(`data-sl="${i}"`, [p.p.x, p.p.y, p.p.z, CP * p.s, TD * p.s, TH * p.s], human && c !== '_', c === '_' ? `${i + 1}桁目` : `${c}(戻す)`); });
  const lab = (x, z, s, c = '') => `<div class="hb3-lab ${c}" data-at="${x.toFixed(2)},0,${z.toFixed(2)}">${s}</div>`, zt = -depthOf(R) / 2 - .12; html += lab(L.b[0], zt, 'あなたの答え') + (b.solo ? '' : lab(L.b[1], zt, `${esc(A.name(1 - me))} の答え`));
  if (!b.setting) { const q = port ? [L.in.x + (D * CP + .8) / 2 * L.in.s + 1.45, L.in.z] : [L.in.x, L.in.z - 3.1]; html += `<div class="hb3-key${port ? '' : ' w'}" data-at="${q[0].toFixed(2)},0,${q[1].toFixed(2)}"><span><i class="h"></i>ヒット</span><span><i></i>ブロー</span></div>`; }
  if (b.setting && !over) html += lab(L.in.x, L.in.z - (port ? 1.02 : 1.15) * L.in.s, human ? 'あなたの秘密の数' : '', 'q');
  const taken = (f) => (/^tl/.test(f) ? +f.slice(2) : +sel[+f.slice(2)]);
  T.board(t, A, html, (e) => { if (e.tl != null) put(+e.tl); else if (e.sl != null && sel[+e.sl] !== '_') back(+e.sl); }, { drag: human ? { lift: 1, can: (f) => (/^tl/.test(f) ? !sel.includes(f.slice(2)) : sel[+f.slice(2)] !== '_'), ok: (f, c) => /^sl/.test(c) && c !== f, drop: (f, c, p) => { p.held = 1; put(taken(f), +c.slice(2)); return true; }, cellAt: (p) => { const s = L.in.s, i = Math.floor((p.x - L.in.x) / (CP * s) + D / 2); return Math.abs(p.z - L.in.z) < 1.5 * s && i >= 0 && i < D ? 'sl' + i : null; } } : null });
  A.key((e) => { if (!human) return false; if (/^[0-9]$/.test(e.key)) { if (!sel.includes(e.key)) put(+e.key); return true; } if (e.key === 'Backspace') { const i = sel.map((c) => c !== '_').lastIndexOf(true); if (i >= 0) back(i); return true; } if (e.key === 'Enter' && full) { A.play(code); return true; } if (e.key === 'Delete') { set(sel.map(() => '_')); return true; } return false; });
  A.acts(over ? [] : [{ label: '決定', move: code, cls: 'gold', enabled: human && full && A.view.legal.includes(code) }]);
  const cur = sel.indexOf('_'); t.setMarks(human && cur >= 0 ? [T.mark('sel', V(L.slot(cur).p.x, .235 * L.in.s, L.in.z), { w: L.in.s * .96, d: TD * L.in.s * .96 })] : [], end);
  return true;
}
export const defs = () => [def];
