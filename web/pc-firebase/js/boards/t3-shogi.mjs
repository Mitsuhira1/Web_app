/* 将棋・5五将棋の場面: 畳の上の厚い榧の盤と駒台。駒は 1 枚の木の両面に字(表 = 元の字、裏 = 成った字)があり、成る時は本当に裏返る。
 * 大きさの単位は 1 マスの幅 = 1(奥行きは 1.09)。盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as H from './t3-hand.mjs';
const { THREE, V } = T;
const KN = { 1: '歩兵', 2: '香車', 3: '桂馬', 4: '銀将', 5: '金将', 6: '角行', 7: '飛車', 8: '王将', 9: 'と', 10: '成香', 11: '成桂', 12: '成銀', 13: '竜馬', 14: '竜王' };
const HAND = [7, 6, 5, 4, 3, 2, 1], CH = 1.09, FLOOR = -1.35;
const mFrom = (m) => (m >> 1) >> 7, mTo = (m) => (m >> 1) & 127;
const base = (k) => (k > 8 ? { 9: 1, 10: 2, 11: 3, 12: 4, 13: 6, 14: 7 }[k] : k);
// 幅・長さ・厚み(手前の端)
const DIM = { 1: [.655, .80, .235], 2: [.68, .835, .25], 3: [.72, .85, .255], 4: [.77, .885, .265], 5: [.77, .885, .27], 6: [.815, .92, .28], 7: [.815, .92, .28], 8: [.85, .955, .295] };
// 字の一覧(koma.webp)の中の番号: 表・裏
const INK = { 1: [8, 14], 2: [7, 13], 3: [6, 12], 4: [5, 11], 5: [4, -1], 6: [3, 10], 7: [2, 9], 8: [0, -1], 15: [1, -1] };
const half = (k) => { const [, L, H] = DIM[k === 15 ? 8 : k], hb = H / 2, ht = H * .30; return { L, hb, ht, at: (z) => hb + (ht - hb) * (.5 - z / L), beta: Math.atan((hb - ht) / L), mid: (hb + ht) / 2 }; };

export const inkMat = (kind) => {
  const d = DIM[kind === 15 ? 8 : kind], m = T.std({ map: T.tex('tsuge'), color: '#fff3df', roughness: .4 }), cell = (i) => (i < 0 ? new THREE.Vector2(-1, -1) : new THREE.Vector2(i % 5, Math.floor(i / 5)));
  const u = { ink: { value: T.tex('koma', { color: false, clamp: true }) }, cA: { value: cell(INK[kind][0]) }, cB: { value: cell(INK[kind][1]) }, wl: { value: new THREE.Vector2(d[0], d[1]) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec2 off; varying vec3 kP; varying float kN; varying vec3 kTx; varying vec3 kTz;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nkP = position; kN = normal.y; kTx = normalMatrix * vec3(1.,0.,0.); kTz = normalMatrix * vec3(0.,0.,1.);');
    s.fragmentShader = `uniform sampler2D ink; uniform vec2 cA, cB, wl; varying vec3 kP; varying float kN; varying vec3 kTx; varying vec3 kTz;
      vec2 kUv; vec2 kIk; vec2 inkAt(vec2 q){ vec2 c = kN > 0. ? cA : cB; if (c.x < 0. || abs(kN) < .8 || q.x < .01 || q.x > .99 || q.y < .01 || q.y > .99) return vec2(0.); return texture2D(ink, vec2((c.x + q.x) / 5., 1. - (c.y + q.y) / 3.)).rg; }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        kUv = vec2(.5 + (kN > 0. ? 1. : -1.) * kP.x / (wl.x * 1.06), .07 + ((kP.z / wl.y + .5) - .165) / .765 * .88); kIk = inkAt(kUv);
        diffuseColor.rgb = mix(diffuseColor.rgb, kN > 0. ? vec3(.012, .009, .007) : vec3(.50, .018, .012), smoothstep(.25, .75, kIk.x));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .2, kIk.x);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = .006; float gx = inkAt(kUv + vec2(e, 0.)).y - inkAt(kUv - vec2(e, 0.)).y, gz = inkAt(kUv + vec2(0., e)).y - inkAt(kUv - vec2(0., e)).y; normal = normalize(normal - (kTx * gx * (kN > 0. ? 1. : -1.) + kTz * gz) * .55); }`);
  };
  m.customProgramCacheKey = () => 'koma'; return m;
};
const geos = {}, mats = {};
export function komaGeo(k) {
  const [w, L] = DIM[k === 15 ? 8 : k], h = half(k), sh = .775, up = .165, b = .02;
  const pts = [[-w / 2, L / 2], [-w / 2 * sh, -L / 2 + up * L], [0, -L / 2], [w / 2 * sh, -L / 2 + up * L], [w / 2, L / 2]];
  const H = (x, z) => h.at(z), ring = (t, s) => ({ y: (x, z) => s * (H(x, z) - b + Math.sin(t * Math.PI / 2) * b), d: b - Math.cos(t * Math.PI / 2) * b, a: s * t * Math.PI / 2 });
  return T.loft(T.rounded(pts, .022, 3), [ring(1, -1), ring(.5, -1), ring(0, -1), ring(0, 1), ring(.5, 1), ring(1, 1)], { base: true, uvs: .62 });
}
let tint = 0;
export function koma(k) {
  const g = geos[k] || (geos[k] = komaGeo(k)), m = mats[k] || (mats[k] = inkMat(k)); const o = T.mesh(g, m); return o;
}
export const reset = () => { for (const k in geos) delete geos[k]; for (const k in mats) delete mats[k]; };
/** 置いた姿。owner の向き(手前向き = 0)、promoted は裏返し */
export function rest(k, x, y, z, away, turn = 0) {
  const b = base(k), h = half(b), q = T.yaw((away ? Math.PI : 0) + turn).multiply(new THREE.Quaternion().setFromAxisAngle(T.X, -h.beta)); if (k > 8) q.multiply(new THREE.Quaternion().setFromAxisAngle(T.Z, Math.PI));
  return { p: V(x, y + h.mid * Math.cos(h.beta) + .002, z), q, floor: y };
}

// 駒台: 右(自分)・左(相手)。[列, 段] に種類ごとの場所
// 駒台: 大きさと、駒の種類ごとの置き場(5五将棋は桂・香が無いので小さい台)
const STAND = { 9: { DW: 2.3, DD: 4.7, SPOT: { 7: [-.54, -1.7], 6: [.54, -1.7], 5: [-.54, -.62], 4: [.54, -.62], 3: [-.54, .46], 2: [.54, .46], 1: [0, 1.6] } }, 5: { DW: 2.06, DD: 3.3, SPOT: { 7: [-.49, -1.06], 6: [.49, -1.06], 5: [-.49, -.02], 4: [.49, -.02], 1: [0, 1.02] } } };
const stand = (W, { DW, DD, SPOT } = STAND[W]) => ({ DW, DD, SPOT, x: W / 2 + .5 + .26 + DW / 2, z: W / 2 * CH + .5 - DD / 2 - .1 });
/** 持ち駒の置き方: 同じ駒は少しずつずらして重ねる */
function handPose(W, side, k, i, n) {
  const s = stand(W), [sx, sz] = s.SPOT[k], mine = side === 'me', wide = k === 1 ? 1.46 : .4, step = n > 1 ? Math.min(k === 1 ? .52 : .2, wide / (n - 1)) : 0, dx = sx + (i - (n - 1) / 2) * step, lift = i * .012;
  const p = rest(k, 0, 0, 0, !mine, n > 1 ? 0 : 0), o = V(dx, lift, sz); if (!mine) { o.x = -o.x; o.z = -o.z; }
  p.p.add(V((mine ? s.x : -s.x) + o.x, 0, (mine ? s.z : -s.z) + o.z)); if (n > 1 && k === 1) { p.q.multiply(new THREE.Quaternion().setFromAxisAngle(T.Z, 0)); } p.floor = lift; return p;
}

const def = (W) => ({
  name: 'shogi' + W, phone: 1536, ink: ['#1f1f0e', '#3b3a20'], bg: '#a7a368',
  light: { at: [-5.6, 11, -4.8], key: 2.3, color: '#fff4e0', fill: .5, sky: '#fff9ee', ground: '#a08c60', env: .42, span: W * .5 + 6 },
  need() { T.tex('walnut'); T.tex('tatami'); T.tex('tatami-n', { color: false }); T.tex('kaya'); T.tex('koma', { color: false, clamp: true }); T.tex('tsuge'); T.tex('cloth'); },
  build(sc) {
    reset(); sc.W = W; const D = W * CH;
    // 畳(2 枚と縁)
    const mat = (rx, rz, ox) => T.std({ map: T.tex('tatami', { rep: [rx, rz], off: [ox, 0] }), normalMap: T.tex('tatami-n', { color: false, rep: [rx, rz], off: [ox, 0] }), roughness: .86, envMapIntensity: .6, normalScale: new THREE.Vector2(.5, .5) });
    const HX = W / 2 + 1.35, a = T.mesh(T.flat(60, 60), mat(60 / 5.4, 60 / 5.4, 0), { cast: false }); a.position.set(HX + 30.45, FLOOR, 0); const b = T.mesh(T.flat(60, 60), mat(60 / 5.4, 60 / 5.4, .37), { cast: false }); b.position.set(HX - 30.45, FLOOR, 0); sc.add(a); sc.add(b);
    const heri = T.std({ map: T.tex('cloth', { rep: [.4, 26] }), color: '#3f5140', roughness: .8, envMapIntensity: .5 }); for (const s of [-1, 1]) sc.add(T.mesh(T.loft(T.rounded(T.rectPts(.86, 60), .02), [{ y: FLOOR, d: 0 }, { y: FLOOR + .035, d: 0 }, { y: FLOOR + .05, d: .03, a: 1.57 }], { uvs: 1 }), heri, { at: [HX + s * .445, 0, 0] }));
    // 盤
    const wood = T.std({ map: T.tex('kaya', { rep: [.19, .19] }), color: '#f6e2bf', roughness: .46 }), bw = W + 1, bd = D + 1;
    sc.add(T.mesh(T.slab(T.rectPts(bw, bd), .05, FLOOR + .22, 0, .035), wood)); // 厚い板
    const legs = T.std({ map: T.tex('kaya', { rep: [.3, .3] }), color: '#e9c88f', roughness: .55 }); for (const x of [-1, 1]) for (const z of [-1, 1]) sc.add(T.mesh(new THREE.CylinderGeometry(.42, .3, .26, 28), legs, { at: [x * (bw / 2 - .8), FLOOR + .12, z * (bd / 2 - .8)] }));
    sc.add(T.drawn(W + .3, D + .3, W === 9 ? 170 : 220, (g) => {
      g.strokeStyle = '#1d140b'; g.fillStyle = '#1d140b'; g.lineCap = 'square'; g.lineWidth = .02; g.beginPath(); for (let i = 1; i < W; i++) { g.moveTo(i - W / 2, -D / 2); g.lineTo(i - W / 2, D / 2); g.moveTo(-W / 2, (i - W / 2) * CH); g.lineTo(W / 2, (i - W / 2) * CH); } g.stroke(); g.lineWidth = .034; g.strokeRect(-W / 2, -D / 2, W, D);
      if (W === 9) for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) { g.beginPath(); g.arc(x, z * CH, .062, 0, 7); g.fill(); }
    })).position.y = .002;
    // 駒台
    if (!document.querySelector('.play-screen.mp')) for (const s of [1, -1]) {
      const q = stand(W), g = new THREE.Group(), wd = T.std({ map: T.tex('walnut', { rep: [.22, .22], off: [.31, .2] }), color: '#8c6a58', roughness: .34 }); g.position.set(q.x * s, 0, q.z * s);
      T.mesh(T.slab(T.rectPts(q.DW, q.DD), .07, -.2, 0, .035), wd, { parent: g }); T.mesh(T.slab(T.rectPts(q.DW - .9, q.DD - 1.2), .05, FLOOR, -.19, .02), T.std({ map: T.tex('walnut', { rep: [.22, .22] }), color: '#6b4c3e', roughness: .5 }), { parent: g }); sc.add(g);
    }
  },
  view({ mob }) {
    const w = W / 2 + .5, d = W * CH / 2 + .5, s = stand(W), P = [[-w, 0, -d], [w, 0, -d], [-w, 0, d], [w, 0, d], [-w, -.9, d], [w, -.9, d]];
    if (mob) return { pitch: 1.18, fov: 22, pts: P, pad: [.01, .012, .01, .012] };
    const x = s.x + s.DW / 2, DD = s.DD; return { pitch: 1.12, fov: 17, pts: [...P, [x, 0, d - .1], [-x, 0, -d + .1], [x, 0, d - DD], [-x, 0, DD - d], [x, -.3, d - .1]], pad: [.012, .004, .02, .004], key: 'pc' };
  },
  cell(ray, t, on, cx, cy) {
    const p = on(cx, cy, 0); if (!p) return null; const c = Math.floor(p.x + W / 2), r = Math.floor(p.z / CH + W / 2); if (c >= 0 && c < W && r >= 0 && r < W) return 'i' + (t.flip ? (W - 1 - r) * W + (W - 1 - c) : r * W + c);
    const s = stand(W), { DW, DD, SPOT } = s, dx = p.x - s.x, dz = p.z - s.z; if (Math.abs(dx) < DW / 2 && Math.abs(dz) < DD / 2) { let b = null, bd = 1; for (const k of HAND) { const q = SPOT[k]; if (!q) continue; const e = Math.hypot((dx - q[0]) / (k === 1 ? 2 : 1), dz - q[1]); if (e < bd) { bd = e; b = 'hand' + k; } } return b; } return null;
  },
  hover(k, t) { if (k[0] !== 'i') return null; const [x, z] = t.xz(+k.slice(1)); return T.mark('hover', V(x, .012, z), { w: 1, d: CH }); },
  cancel(t) { t.A.sel = null; t.A.redraw(); },
});
// ------------------------------------------------------------ 手つき(2027-01-02 に作り直し)
// 指す: 中指と人差し指で上下からはさみ、先を少し下げて持ち上げ、途中の駒の上を越えて運ぶ → 駒の先(玉の頭の方)が盤に触れる → 下の人差し指を手前へ抜くと、駒尻がパチッと落ちる。音は落ちた瞬間
const AX = [V(-1, 0, 0), V(1, 0, 0)], GRIP = .13, PUT = .3, rotX = (q, a) => q.multiply(R1.setFromAxisAngle(T.X, a)), R1 = new THREE.Quaternion(), R2 = new THREE.Quaternion();
const dim = (k) => DIM[k === 15 ? 8 : k];
/** 駒の先を付けたまま駒尻を浮かせる時の、軸と端 */
const toe = (k, pose, away) => ({ axis: AX[away ? 1 : 0], arm: V(0, (pose.base ?? pose.floor) + .004 - pose.p.y, (away ? 1 : -1) * (dim(k)[1] / 2 - .03)) });
/** 指でつまんで持ち上げている姿 */
const held = (pose, away, up, f = .08) => ({ p: V(pose.p.x, pose.p.y + up, pose.p.z), q: new THREE.Quaternion().setFromAxisAngle(AX[away ? 1 : 0], f).multiply(pose.q), floor: pose.floor, up: 1 });
const body = (k, roll) => { const [w, L] = dim(k); return { hx: w / 2, hz: L / 2, th: .15, under: roll ? w / 2 + .02 : .15 + L / 2 * GRIP }; };
/** 運ぶ途中の向き: 持ち主が替わる時は手首で半回転、成る・元に戻る時は長い方の軸で裏返す。a = 向こう向きか、u = 裏か(0 = 前、1 = 後) */
function turning(k, a0, u0, a1, u1, dx) {
  if (a0 === a1 && u0 === u1) return null; const beta = half(k).beta, s = (a1 ? 1 : -1) * (dx < 0 ? -1 : 1) * Math.PI, y0 = a0 ? Math.PI : 0, y1 = a0 === a1 ? y0 : y0 + s, z0 = u0 ? Math.PI : 0, z1 = u0 === u1 ? z0 : z0 + s;
  return (h, a, b, q) => { q.setFromAxisAngle(T.Y, y0 + (y1 - y0) * T.ss(.02, .92, h)); rotX(q, -beta); q.multiply(R2.setFromAxisAngle(T.Z, z0 + (z1 - z0) * T.ss(.05, .84, h))); if (h < .2) q.slerpQuaternions(a.q, q, T.ss(0, .2, h)); else if (h > .84) q.slerp(b.q, T.ss(.84, 1, h)); };
}
// 大橋流の並べ方: 玉 → 左右の金・銀・桂・香 → 角 → 飛 → 真ん中から左右へ歩
const lineUp = (W, L, kc) => L.sort((a, b) => b.r - a.r || Math.abs(a.c - (a.r === W - 1 ? kc : a.r === W - 2 ? -9 : (W - 1) / 2)) - Math.abs(b.c - (b.r === W - 1 ? kc : b.r === W - 2 ? -9 : (W - 1) / 2)) || a.c - b.c);

const defs = {}; export const defOf = (W) => defs[W] || (defs[W] = def(W));
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function render(b, A) {
  const W = b.w, N = W * W, me = A.mySeat, flip = me === 1, t = T.show(defOf(W), A); if (!t) return false; t.flip = flip;
  const xz = t.xz = (i) => { let r = Math.floor(i / W), c = i % W; if (flip) { r = W - 1 - r; c = W - 1 - c; } return [c - W / 2 + .5, (r - W / 2 + .5) * CH]; };
  const tag = (seat) => { const note = A.note(seat); return `<div class="pl${A.view.toMove === seat && !A.view.outcome ? ' turn' : ''}"><span class="dot koma-dot"></span><span class="who"><span class="nm">${esc(A.name(seat))}</span><span class="nt">${seat === 0 ? '先手' : '後手'}${note && !/先手|後手/.test(note) ? '・' + esc(note) : ''}</span></span></div>`; };
  A.strip(tag(me) + tag(1 - me));
  const sel = A.sel, human = A.view.human, targets = new Map(); if (sel && human) for (const m of A.view.legal) if (mFrom(m) === sel.from) { const q = mTo(m); (targets.get(q) || targets.set(q, []).get(q)).push(m); }
  const movable = new Set(human ? A.view.legal.map(mFrom) : []), lastTo = b.last >= 0 ? mTo(b.last) : -1, lastFrom = b.last >= 0 ? mFrom(b.last) : -1, own = (v) => (v > 0 ? 0 : 1);
  const kingKind = (o) => (o === 1 ? 15 : 8), keyOf = (v) => { const k = Math.abs(v), o = own(v), bk = k === 8 ? kingKind(o) : base(k); return bk + ':' + (k > 8 ? 1 : 0) + ':' + o; }, parse = (key) => { const [k, u, o] = key.split(':').map(Number); return { k, u: !!u, o, away: o !== me }; };
  const st = t.state, h = A.handle, moves = A.view.moves, fresh = !!st && st.h === h && t.pieces.size > 0, moved = fresh && moves > st.moves && b.last >= 0, quick = A.reduce || H.still(t, A), sp = A.speed, now = performance.now();
  // 「成りますか」の窓が出ている間は、駒を行き先の手前まで運んで、つまんだまま待つ
  const ask = fresh && !moved && st.ask && human ? st.ask : null;
  // ---- 置き場
  const mob = !!A.mob, make = (bk) => () => { const [w, L] = dim(bk); return t.piece(koma(bk), '', { foot: [w * 1.16, L * 1.14], blobOp: .62 }); };
  const waiting = (pose, from, to, away) => { const [x, z] = xz(to), dx = from.x - x, dz = from.z - z, d = Math.hypot(dx, dz) || 1, e = Math.min(d, Math.min(.86 * d / Math.max(Math.abs(dx), 1e-3), .96 * d / Math.max(Math.abs(dz), 1e-3))); return held({ p: V(x + dx / d * e, pose.p.y, z + dz / d * e), q: pose.q, floor: pose.floor }, away, .42, .15); };
  const wants = (cells, hd, sel, ask) => {
    const want = new Map();
    for (let i = 0; i < N; i++) { const v = cells[i]; if (!v) continue; const k = Math.abs(v), o = own(v), [x, z] = xz(i), bk = k === 8 ? kingKind(o) : base(k); let pose = rest(k, x + (T.rnd(i + 7) - .5) * .02, 0, z + .01, o !== me, (T.rnd(i * 3 + 1) - .5) * .035); if (ask && ask.from === i) pose = waiting(pose, pose.p, ask.to, o !== me); else if (sel && sel.from === i && human) pose = held(pose, o !== me, .3); want.set('c' + i, { key: keyOf(v), pose, cell: 'i' + i, make: make(bk) }); }
    if (!mob) for (const side of [0, 1]) for (const k of HAND) if (stand(W).SPOT[k]) { const n = hd[side * 8 + k], mine = side === me, up = sel && sel.from === N + k && mine; for (let i = 0; i < n; i++) { let pose = handPose(W, mine ? 'me' : 'op', k, i, n); if (up && i === n - 1) pose = held(pose, !mine, .34); want.set(`h${side}-${k}-${i}`, { key: k + ':0:' + side, pose, cell: mine ? 'hand' + k : null, make: make(k) }); } }
    return want;
  };
  let hands = '', badges = ''; const plateHand = {};
  for (const side of [0, 1]) { let html = ''; for (const k of HAND) if (stand(W).SPOT[k]) {
    const n = b.hands[side * 8 + k]; if (!n) continue; const mine = side === me, isSel = sel && sel.from === N + k && mine, can = mine && human && movable.has(N + k), hc = `data-hc="${side}-${k}" data-n="${n}"`;
    if (mob) { html += `<button class="hk ${mine ? '' : 'op'} ${isSel ? 'sel' : ''}" data-hand="${k}" ${hc} ${can ? '' : 'disabled'} aria-label="${KN[k]} ${n}枚">${window.KOMA_SVG(k, side, !mine)}<b>${n}</b></button>`; continue; }
    // 相手の駒台は、押す所の名前を分ける(前は同じ名前だったので、相手も同じ駒を持っていると、自分の持ち駒をマウスで押せなかった)
    const s = stand(W), [sx, sz] = s.SPOT[k], sg = mine ? 1 : -1; hands += (mine ? '' : `<div class="komadai top">`) + T.hit(`${mine ? '' : `data-op="${k}" `}data-hand="${k}"`, [sg * (s.x + sx), 0, sg * (s.z + sz), k === 1 ? 2.2 : 1.1, 1.05, .2], can, `${KN[k]} ${n}枚`) + (mine ? '' : '</div>');
    badges += T.badge(n, [sg * (s.x + sx) + (k === 1 ? .98 : .5), .3, sg * (s.z + sz) + .42]).replace('<b ', `<b ${hc} `);
  } plateHand[side] = `<div class="komadai ${side !== me ? 'top' : 'bottom'}">${html}</div>`; }
  // 札の中の持ち駒の、今の場所(盤を作り直すと消えるので先に測る)
  const was = new Map(); if (mob && fresh && moves !== st.moves) for (const e of document.querySelectorAll('#boardwrap .hk[data-hc] .kimg')) was.set(e.parentNode.dataset.hc, e.getBoundingClientRect());
  // ---- 押す所
  let html = ''; for (let i = 0; i < N; i++) { const v = b.cells[i], [x, z] = xz(i), on = human && (targets.has(i) || (v && own(v) === me && movable.has(i))); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, CH], on, `${W - (i % W)}${'一二三四五六七八九'[Math.floor(i / W)]}`); }
  const at = (i) => { const [x, z] = xz(i); return V(x, .008, z); }, O = { w: 1, d: CH };
  const tap = (d) => {
    if (!A.view.human) return;
    if (d.hand != null) { const k = +d.hand; t.state.ask = null; A.sel = sel && sel.from === N + k ? null : movable.has(N + k) ? { from: N + k } : null; return A.redraw(); }
    if (d.i == null) return; const i = +d.i; if (sel && moveTo(sel.from, i)) return; t.state.ask = null; const v = b.cells[i]; A.sel = v && own(v) === me && movable.has(i) && !(sel && sel.from === i) ? { from: i } : null; A.redraw();
  };
  const moveTo = (from, to) => {
    const ms = A.view.legal.filter((m) => mFrom(m) === from && mTo(m) === to); if (!ms.length) return false;
    if (ms.length === 1) { A.sel = null; return H.play(A, ms[0]); }
    // 駒を行き先の上まで運んでから聞く(窓を開いている間は、対局の時計も動きも止まる)
    const pro = ms.find((m) => m & 1), no = ms.find((m) => !(m & 1)), a0 = t.state.ask; if (a0 && a0.from === from && a0.to === to) return true;
    const q = t.state.ask = { from, to, at: 0 }, mine = () => t.state && t.state.ask === q; A.sel = { from }; A.redraw();
    const end = (m) => { q.done = true; A.closeSheet(); A.sel = null; (A.playSoon || A.play)(m); };
    const open = () => { if (mine()) A.sheet('<h2>成りますか</h2><div class="btns"><button class="btn gold" data-y>成る</button><button class="btn" data-n>成らない</button></div>', (box) => {
      if (!mine()) return A.closeSheet(); box.querySelector('[data-y]').onclick = () => end(pro); box.querySelector('[data-n]').onclick = () => end(no);
      // 選ばずに閉じたら、駒を元のマスへ戻す
      const look = () => { if (q.done || !mine()) return; if (A.sheetOpen()) return void setTimeout(look, 120); t.state.ask = null; A.sel = null; A.redraw(); }; setTimeout(look, 200);
    }); };
    const ms1 = (q.at - performance.now()) / A.speed; if (ms1 > 8 && !A.reduce) A.later(ms1, open); else open(); return true;
  };
  const code = (k) => (k[0] === 'i' ? +k.slice(1) : N + +k.slice(4));
  const drag = human ? { can: (k) => movable.has(code(k)), ok: (k, to) => to[0] === 'i' && A.view.legal.some((m) => mFrom(m) === code(k) && mTo(m) === +to.slice(1)), start: (k) => { const f = code(k); t.state.ask = null; A.sel = { from: f }; const l = [...t.marks.children].filter((m) => !/can|cap|sel/.test(m.userData.mark)); for (const m of A.view.legal) if (mFrom(m) === f && !(m & 1 && A.view.legal.includes(m - 1))) l.push(T.mark(b.cells[mTo(m)] && A.caps ? 'cap' : 'can', at(mTo(m)), O)); if (f < N) l.push(T.mark('sel', at(f), O)); t.setMarks(l); },
    to: (p, x, y, z) => H.follow(t, p, x, y, z, held({ p: V(0, 0, 0), q: p.home.up ? rest(1, 0, 0, 0, false).q : p.home.q, floor: 0 }, false, 0, .13).q), drop: (k, to, p) => { p.goal = null; return moveTo(code(k), +to.slice(1)); }, back: (k, p) => { p.goal = null; A.sel = null; A.redraw(); if (!p.segs.length) lay(p, 1); } } : null;
  let wrap = null; if (mob) wrap = (inner) => { const plate = (seat) => { const note = A.note(seat); return { seat, sub: (seat === 0 ? '先手' : '後手') + (note && !/先手|後手|考えて/.test(note) ? '・' + esc(note) : ''), tag: b.check && A.view.toMove === seat && !A.view.outcome ? '王手' : '', body: plateHand[seat] }; }; return A.mob.layout({ opps: [plate(1 - me)], me: plate(me), board: inner }); };
  T.board(t, A, html + (mob ? '' : hands + badges), tap, { wrap, drag });

  // ---- 動き。長さは画面の上の距離で決める(5五将棋はマスが大きいので、同じ 1 マスでも長く・低く)
  const K = 9 / W, HS = W === 9 ? 1 : .86, span = (d, m0, m1) => (m0 + m1 * Math.sqrt(d * K)) * sp; let landAt = 0, doneAt = 0;
  const end = (e) => { doneAt = Math.max(doneAt, e); return e; }, snd = (ok, v, r) => { if (ok) A.sfx('KOMA', 0, { volume: v, rate: r }); };
  const solids = (...skip) => { const L = []; for (const q of t.pieces.values()) { if (skip.includes(q) || q.slot == null) continue; const k = parse(q.key).k, o = (q.home || { p: q.g.position }).p; L.push({ x: o.x, z: o.z, ...body(k), top: o.y + .145 }); } return L; };
  const now0 = (p) => (p.segs.length && !p.adj ? p.home : { p: p.g.position.clone(), q: p.g.quaternion.clone(), s: p.g.scale.x }), dist = (a, b) => Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
  /** 持ち駒の数と札の中の駒を、いま本当にそこにある数にする(飛んでいる途中の駒は数えない)。札は、動きの間は前の物が出ているので、新しい札の方も一緒に直す */
  const cells = [...document.querySelectorAll('#boardwrap [data-hc]')];
  const tally = (gone) => { const fly = new Map(); for (const p of t.pieces.values()) if (p.to && p.segs.length) fly.set(p.to, (fly.get(p.to) || 0) + 1); for (const e of new Set([...cells, ...document.querySelectorAll('#boardwrap [data-hc]')])) { const c = e.dataset.hc, m = +e.dataset.n - (fly.get(c) || 0) - (gone && gone.c === c && +e.dataset.n === gone.n ? 1 : 0), d = e.matches('b') ? e : e.querySelector('b'); if (d) { if (d.textContent !== '' + m) d.textContent = m; d.style.visibility = m > 1 ? '' : 'hidden'; } if (!e.matches('b')) e.style.opacity = m > 0 ? '' : 0; } };
  // スマホ: 札の中の駒の絵と同じ所・同じ大きさに見える、立体の駒の姿
  const onPlate = (r, k, away) => { const x = r.left + r.width * .4435, y = r.top + r.height * .467, q = T.onPlane(x, y, 1), p = rest(k, q.x, 1, q.z, away); p.s = r.width * .766 / H.page(q).u; p.floor = -9; p.base = 1; return p; };
  const twin = (p, side, k, away, done) => H.twin(t, p, { seat: side, src: `assets/board/koma-${k}${away ? 'r' : ''}.webp`, unit: .766, mid: [.4435, .467], front: away ? Math.PI : 0, done });
  const spot = (side, k) => {
    const pl = H.plate(side), b0 = pl && pl.getBoundingClientRect(), e = pl && (pl.querySelector(`.hk[data-hc="${side}-${k}"] .kimg`) || pl.querySelector('.komadai')); if (!e) return () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
    let r = e.getBoundingClientRect(); if (!e.matches('.kimg')) r = { left: r.left, top: r.top + r.height / 2 - 24, width: 47, height: 48 }; const dx = r.left - b0.left, dy = r.top - b0.top, { width, height } = r; return () => { const q = (H.plate(side) || pl).getBoundingClientRect(); return { left: q.left + dx, top: q.top + dy, width, height }; };
  };
  const hide = (c, n) => H.every(t, () => { const busy = performance.now() < doneAt + 80; tally(busy ? { c, n } : null); return busy; });
  // 札の中で、ほかの持ち駒が場所をゆずる・詰める(新しい札に替わる時に 1 コマで飛ばないように、先に指で寄せておく)
  const leftOf = (e) => e.getBoundingClientRect().left - e.closest('.mp-pl').getBoundingClientRect().left, seats = new Map(); if (mob && moves !== (st ? st.moves : 0)) for (const e of cells) seats.set(e.dataset.hc, leftOf(e));
  const makeRoom = (at) => H.every(t, (now) => { if (now < at) return true; for (const e of document.querySelectorAll('#boardwrap .hk[data-hc]')) { const d = seats.has(e.dataset.hc) ? seats.get(e.dataset.hc) - leftOf(e) : 0; if (Math.abs(d) > 1) e.animate([{ translate: '0 0' }, { translate: `${d}px 0` }], { duration: 200 * sp, easing: 'cubic-bezier(.3,0,.25,1)', fill: 'forwards' }); } return false; });
  if (mob && fresh && !quick && moves === st.moves && sel && sel.from >= N && st.sel !== sel.from) { const e = document.querySelector('#boardwrap .hk.sel'); if (e) e.animate([{ transform: 'none' }, {}], { duration: 120 * sp, easing: 'ease-out' }); }
  /** 駒台(札)へ置く・元へ戻すなど、そっと置く動き */
  const soft = (p, k, a, pose, away, o = {}) => { const d = dist(a, pose), q = { sp, dur: span(d, 262, 112), put: 42 * sp, tilt: .13, grip: .1, hit: .4, rot: o.rot, ...toe(k, pose, away), sway: 0 }; q.top = H.over(a, pose, q, body(k, o.roll), solids(p, ...(o.skip || [])), pose.p.y + (o.min ?? .5) * HS); return q; };
  const snap = !fresh || quick, lay = (p, v = .5) => { const { k, away } = parse(p.key), a = now0(p), q = soft(p, k, a, p.home, away, { min: .1 }); if (dist(a, p.home) < 4) q.dur *= .8; H.carry(t, p, p.home, { ...q, land: (z, ok) => snd(ok, .3 * v, 1.04) }); };
  // 手番ごとに向きを変える時は、まず前の盤を新しい向きに置き直してから動かす
  if (moved && st.flip !== flip) H.sync(t, wants(st.cells, st.hands, null), { fresh: false });
  const held0 = moved && st.sel != null && st.sel === mFrom(b.last); // 人が持ち上げていた駒
  const plan = !moved ? null : (c) => {
    const w = c.need('c' + lastTo); if (!w) return; const drop = lastFrom >= N, { k, u, away } = parse(w.key), side = own(b.cells[lastTo]), v0 = st.cells[lastTo], capd = v0 ? c.take('c' + lastTo) : null, mate = !!A.view.outcome && !/降参|時間切れ/.test(A.view.outcome.reason || ''); let p, t1 = now;
    if (!drop) p = c.take('c' + lastFrom); else if (!mob) p = c.take(`h${side}-${k}-${st.hands[side * 8 + k] - 1}`);
    if (!p) { const r = drop && mob ? was.get(side + '-' + k) || spot(side, k)() : null; p = c.make('c' + lastTo, w, r ? onPlate(r, k, away) : { ...w.pose, p: H.outside(away ? -1 : 1, 0) }); if (r) { twin(p, side, k, away); hide(side + '-' + k, st.hands[side * 8 + k]); } }
    else { t1 = H.free(p, now); c.adopt(p, 'c' + lastTo, w); }
    // 選ばれて持ち上がっている駒・ドラッグで運んだ駒は、そこから続ける
    const a = now0(p), d = dist(a, w.pose), up = a.p.y - w.pose.p.y > .12, near = up && d < .9, pro = u && !(st.cells[lastFrom] && Math.abs(st.cells[lastFrom]) > 8), obs = solids(p, capd);
    const o = { sp, dur: span(d, (pro ? 372 : drop ? 262 : 236) - (up ? 46 : 0), pro ? 108 : 128), put: 50 * sp, tilt: PUT, grip: GRIP, hit: .88, ...toe(k, w.pose, away), sway: near || pro ? 0 : (a.p.x < w.pose.p.x ? -1 : 1) * Math.min(.07, d * .02), rot: pro ? turning(k, away, false, away, true, w.pose.p.x - a.p.x) : null };
    if (near && !pro) o.dur = Math.max(190 * sp, o.dur * .62); if (mate) { o.dur += 130 * sp; o.tilt = .36; o.put = 56 * sp; o.fall = .34; o.hit = 1; }
    o.top = H.over(a, w.pose, o, body(k, pro), obs, Math.max(a.p.y, w.pose.p.y + (pro ? .66 : near ? 0 : (drop ? .5 : .28) + Math.min(d, 5) * .045 + (mate ? .16 : 0)) * HS));
    let go = t1;
    if (capd) {
      // 先に相手の駒を取る。向きを変えながら自分の駒台(スマホは札)へ運び、空いたマスへ自分の駒を進める
      const q0 = parse(capd.key), kc = q0.k, slot = `h${side}-${kc}-${b.hands[side * 8 + kc] - 1}`, wh = c.need(slot), a1 = now0(capd), at1 = wh ? null : spot(side, kc), pose = wh ? wh.pose : onPlate(at1(), kc, away), aim = at1 ? () => Object.assign(pose, onPlate(at1(), kc, away)) : null, t2 = H.free(capd, now), skip = d < .7 ? [p] : [];
      const oc = soft(capd, kc, a1, pose, away, { min: .92, rot: turning(kc, q0.away, q0.u, away, false, pose.p.x - a1.p.x), roll: q0.u, skip });
      if (wh) c.adopt(capd, slot, wh); else { capd.slot = null; capd.cell = null; twin(capd, side, kc, away, (box) => { const e = box.querySelector(`.hk[data-hc="${side}-${kc}"]`); return !!e && +e.dataset.n >= b.hands[side * 8 + kc] && e.style.opacity !== '0'; }); }
      capd.to = side + '-' + kc; end(H.carry(t, capd, pose, { ...oc, at: t2, start: aim, land: (z, ok) => { z.to = null; snd(ok, .5, .9); if (!wh) t.drop(z); tally(); } }));
      if (d < .7) { const r = { p: V(a.p.x, a.p.y + .3, a.p.z), q: a.q, floor: 0 }; H.shift(t, p, r, 110 * sp); a.p.copy(r.p); o.top = Math.max(o.top, r.p.y); }
      go = Math.max(t1, t2 + H.gap(H.path(a1, pose, oc), H.path(a, w.pose, o), body(kc), body(k), { from: (d < .7 ? 110 : up ? 30 : 60) * sp, max: 460 * sp }));
    }
    landAt = end(H.carry(t, p, w.pose, { ...o, at: go, land: (z, ok) => snd(ok, mate ? 1 : .92, mate ? .95 : 1) }));
  };
  // 待った・2 手以上進んだ時: 実物と同じに、取られた駒は駒台から元のマスへ、指した駒は元のマスへ、手で戻す
  const back = fresh && moves < st.moves, inHand = (s) => s[0] === 'h', lastBy = back ? A.view.toMove : 1 - A.view.toMove;
  const pair = (q, slot, w) => {
    const x = parse(q.key), y = parse(w.key), d = Math.hypot(q.g.position.x - w.pose.p.x, q.g.position.z - w.pose.p.z) * .1; if (q.slot == null || (x.k !== y.k && !(x.k > 7 && y.k > 7))) return 1e9;
    if (!inHand(slot)) { if (!inHand(q.slot)) return x.o === y.o ? d : 1e9; const s = +q.slot[1]; return s === (back ? 1 - y.o : y.o) ? 3 + d : 1e9; }
    const s = +slot[1]; if (inHand(q.slot)) return +q.slot[1] === s ? .01 + d : 1e9; return (back ? x.o === s : x.o !== s) ? 2 + d : 1e9;
  };
  const move = (p, slot, w, i, t1) => {
    const y = parse(w.key); let x = y, a; t1 += i * 70 * sp;
    if (!p) { if (!mob || inHand(slot)) return false; const s = back ? 1 - y.o : y.o, r = was.get(s + '-' + y.k); if (!r) return false; x = { ...y, u: false, away: s !== me }; a = onPlate(r, y.k, x.away); p = t.piece(koma(y.k), w.key, { foot: [dim(y.k)[0] * 1.16, dim(y.k)[1] * 1.14], blobOp: .62 }); p.slot = slot; p.cell = w.cell; t.put(p, a); twin(p, s, y.k, x.away); hide(s + '-' + y.k, st.hands[s * 8 + y.k]); }
    else { a = now0(p); x = p.was || y; p.was = null; t1 = Math.max(t1, H.free(p, now)); }
    const o = soft(p, y.k, a, w.pose, y.away, { min: .42, rot: turning(y.k, x.away, x.u, y.away, y.u, w.pose.p.x - a.p.x), roll: x.u !== y.u }); if (inHand(slot)) { p.to = slot.slice(1).split('-').slice(0, 2).join('-'); }
    const e = end(H.carry(t, p, w.pose, { ...o, at: t1, land: (z, ok) => { z.to = null; snd(ok, .4, 1); tally(); } })); landAt = Math.max(landAt, e); return t1 + o.dur * .45;
  };
  const gone = (p) => { // スマホ: 盤から札の持ち駒へ
    if (!mob || inHand(p.slot)) return false; const x = parse(p.key), s = back ? x.o : 1 - x.o, k = x.k, away = s !== me; if (!b.hands[s * 8 + k]) return false; const a = now0(p), at1 = spot(s, k), pose = onPlate(at1(), k, away), t1 = H.free(p, now), o = soft(p, k, a, pose, away, { min: .7, rot: turning(k, x.away, x.u, away, false, pose.p.x - a.p.x), roll: x.u }); p.slot = null; p.cell = null; p.to = s + '-' + k;
    twin(p, s, k, away, (box) => { const e = box.querySelector(`.hk[data-hc="${s}-${k}"]`); return !!e && +e.dataset.n >= b.hands[s * 8 + k] && e.style.opacity !== '0'; }); end(H.carry(t, p, pose, { ...o, at: t1, start: () => Object.assign(pose, onPlate(at1(), k, away)), land: (z, ok) => { snd(ok, .4, .95); t.drop(z); tally(); } })); return t1 + o.dur * .4;
  };
  for (const q of t.pieces.values()) q.was = q.slot != null && q.key ? parse(q.key) : null;
  const adjust = (p, w) => {
    if (p.to) return; const x = parse(w.key), d = Math.hypot(w.pose.p.x - p.g.position.x, w.pose.p.z - p.g.position.z);
    if (ask && p.slot === 'c' + ask.from) { const a = now0(p), at = H.free(p, now), o = { sp, dur: span(d, 190, 90), grip: 0, hit: .2, brake: .02, fall: .3, lag: .1 }; o.top = H.over(a, w.pose, o, body(x.k), solids(p), w.pose.p.y); ask.at = H.carry(t, p, w.pose, { ...o, at }); p.adj = true; return; }
    if (d > .6 && !w.pose.up) { H.free(p, now); p.home = w.pose; return lay(p, .8); } // 行き先の上で待っていた駒を、元のマスへ戻す
    H.shift(t, p, w.pose, (w.pose.up ? 130 : d > .3 ? 220 : 150) * sp, { soft: d > .02, land: w.pose.up || d > .02 ? null : (z, ok) => snd(ok, .22, 1.06) });
  };
  const sweep = H.again(t, A) ? H.clear(t, sp, .55) : null;
  H.sync(t, wants(b.cells, b.hands, sel, ask), { fresh, reduce: quick, plan, adjust, pair, move, gone });
  tally(); if (mob && !snap && moves !== st.moves) makeRoom(now + Math.min(180 * sp, Math.max(0, doneAt - now) * .4));
  if (!snap && moves !== st.moves) { A.land(-1); A.anim(Math.max(0, doneAt - now) / sp + 30); }
  t.state = { h, moves, last: b.last, cells: b.cells.slice(), hands: b.hands.slice(), flip, port: t.port, sel: sel && human ? sel.from : null, ask, landAt: Math.max(landAt, fresh ? st.landAt || 0 : 0) };
  // ---- 始まり: 大橋流の順に、両者が手元から並べる
  if (!fresh && !moves && !quick) {
    const sides = [[], []]; for (const p of t.pieces.values()) if (p.slot && p.slot[0] === 'c') { const i = +p.slot.slice(1), x = parse(p.key); sides[x.away ? 1 : 0].push({ p, k: x.k, c: x.away === flip ? i % W : W - 1 - i % W, r: x.away === flip ? Math.floor(i / W) : W - 1 - Math.floor(i / W) }); }
    for (const q of t.pieces.values()) if (q.slot) q.g.visible = false;
    t.clearTo = 0; if (sweep) sweep(); // もう一度: 前の対局の駒を引き上げてから並べる
    H.ready(t, () => {
      const t0 = Math.max(performance.now() + 80, t.clearTo), step = (W === 9 ? 30 : 84) * sp; let e1 = 0;
      sides.forEach((L, s) => { const kc = (L.find((q) => q.k === 8 || q.k === 15) || { c: 4 }).c; lineUp(W, L, kc).forEach((q, n) => {
        const { p, k } = q, b0 = p.home, src = H.outside(s ? -1 : 1, b0.p.x / (W + 6) * .7, .6), from = { p: src, q: b0.q.clone(), floor: 0 }, o = { sp, dur: (W === 9 ? 330 : 380) * sp, lift: 40 * sp, lag: 0, put: 44 * sp, tilt: .22, grip: .12, hit: .7, top: .34 + Math.max(.14, (W - 1 - q.r) * .2) * HS, ...toe(k, b0, !!s) };
        if (p.gone || p.segs.length) return; t.pose(p, from); const show = () => { p.g.visible = true; }; e1 = Math.max(e1, H.carry(t, p, b0, { ...o, at: t0 + n * step, start: show, land: (z, ok) => { show(); if (!s && (W !== 9 || n % 2 === 0 || n === L.length - 1)) snd(ok, .3 + T.rnd(n) * .1, .97 + T.rnd(n + 5) * .08); } }));
      }); });
      if (S.screen === 'play') A.anim((e1 - performance.now()) / sp);
    });
  }
  // ---- 印(最後の手・王手の印は、駒が着いてから)
  const M = [];
  if (lastTo >= 0) { M.push(T.mark('last', at(lastTo), O)); if (lastFrom < N) M.push(T.mark('from', at(lastFrom), O)); }
  if (sel && sel.from < N && human) M.push(T.mark('sel', at(sel.from), O));
  for (const i of targets.keys()) if (!ask || i === ask.to) M.push(T.mark(b.cells[i] && A.caps ? 'cap' : 'can', at(i), O));
  if (b.check && !A.view.outcome) { const kv = A.view.toMove === 0 ? 8 : -8, k = b.cells.indexOf(kv); if (k >= 0) M.push(T.mark('chk', at(k), O)); }
  H.marks(t, M, t.state.landAt);
  return true;
}
