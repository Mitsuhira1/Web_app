/* 将棋・5五将棋の場面: 畳の上の厚い榧の盤と駒台。駒は 1 枚の木の両面に字(表 = 元の字、裏 = 成った字)があり、成る時は本当に裏返る。
 * 大きさの単位は 1 マスの幅 = 1(奥行きは 1.09)。盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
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
const defs = {}; export const defOf = (W) => defs[W] || (defs[W] = def(W));

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function render(b, A) {
  const W = b.w, N = W * W, me = A.mySeat, flip = me === 1, t = T.show(defOf(W), A); if (!t) return false; t.flip = flip;
  const xz = t.xz = (i) => { let r = Math.floor(i / W), c = i % W; if (flip) { r = W - 1 - r; c = W - 1 - c; } return [c - W / 2 + .5, (r - W / 2 + .5) * CH]; };
  const tag = (seat) => { const note = A.note(seat); return `<div class="pl${A.view.toMove === seat && !A.view.outcome ? ' turn' : ''}"><span class="dot koma-dot"></span><span class="who"><span class="nm">${esc(A.name(seat))}</span><span class="nt">${seat === 0 ? '先手' : '後手'}${note && !/先手|後手/.test(note) ? '・' + esc(note) : ''}</span></span></div>`; };
  A.strip(tag(me) + tag(1 - me));
  const sel = A.sel, human = A.view.human, targets = new Map(); if (sel && human) for (const m of A.view.legal) if (mFrom(m) === sel.from) { const q = mTo(m); (targets.get(q) || targets.set(q, []).get(q)).push(m); }
  const movable = new Set(human ? A.view.legal.map(mFrom) : []), lastTo = b.last >= 0 ? mTo(b.last) : -1, lastFrom = b.last >= 0 ? mFrom(b.last) : -1, own = (v) => (v > 0 ? 0 : 1);
  const kingKind = (o) => (o === 1 ? 15 : 8), keyOf = (v) => { const k = Math.abs(v), o = own(v), bk = k === 8 ? kingKind(o) : base(k); return bk + ':' + (k > 8 ? 1 : 0) + ':' + o; };
  // ---- 置き場
  const mob = !!A.mob, make = (bk) => () => { const [w, L] = DIM[bk === 15 ? 8 : bk]; return t.piece(koma(bk), '', { foot: [w * 1.16, L * 1.14], blobOp: .62 }); };
  const wants = (cells, hd, sel) => {
    const want = new Map();
    for (let i = 0; i < N; i++) { const v = cells[i]; if (!v) continue; const k = Math.abs(v), o = own(v), [x, z] = xz(i), bk = k === 8 ? kingKind(o) : base(k), up = sel && sel.from === i && human; const pose = rest(k, x + (T.rnd(i + 7) - .5) * .02, 0, z + .01, o !== me, (T.rnd(i * 3 + 1) - .5) * .035); if (up) { pose.p.y += .3; } want.set('c' + i, { key: keyOf(v), pose, cell: 'i' + i, make: make(bk), alt: (q) => q.split(':')[0] === String(bk) }); }
    if (!mob) for (const side of [0, 1]) for (const k of HAND) if (stand(W).SPOT[k]) { const n = hd[side * 8 + k], mine = side === me, isSel = sel && sel.from === N + k && mine; for (let i = 0; i < n; i++) { const pose = handPose(W, mine ? 'me' : 'op', k, i, n); if (isSel && i === n - 1) pose.p.y += .32; want.set(`h${side}-${k}-${i}`, { key: k + ':0:' + side, pose, cell: mine ? 'hand' + k : null, make: make(k), alt: (q) => q.split(':')[0] === String(k) }); } }
    return want;
  };
  let hands = '', badges = ''; const plateHand = {};
  for (const side of [0, 1]) { let html = ''; for (const k of HAND) if (stand(W).SPOT[k]) {
    const n = b.hands[side * 8 + k]; if (!n) continue; const mine = side === me, isSel = sel && sel.from === N + k && mine, can = mine && human && movable.has(N + k);
    if (mob) { html += `<button class="hk ${mine ? '' : 'op'} ${isSel ? 'sel' : ''}" data-hand="${k}" ${can ? '' : 'disabled'} aria-label="${KN[k]} ${n}枚">${window.KOMA_SVG(k, side, !mine)}${n > 1 ? `<b>${n}</b>` : ''}</button>`; continue; }
    const s = stand(W), [sx, sz] = s.SPOT[k], sg = mine ? 1 : -1; hands += (mine ? '' : `<div class="komadai top">`) + T.hit(`data-hand="${k}"`, [sg * (s.x + sx), 0, sg * (s.z + sz), k === 1 ? 2.2 : 1.1, 1.05, .2], can, `${KN[k]} ${n}枚`) + (mine ? '' : '</div>');
    if (n > 1) badges += T.badge(n, [sg * (s.x + sx) + (k === 1 ? .98 : .5), .3, sg * (s.z + sz) + .42]);
  } plateHand[side] = `<div class="komadai ${side !== me ? 'top' : 'bottom'}">${html}</div>`; }
  // ---- 動き
  const st = t.state, h = A.handle, fresh = st && st.h === h && t.pieces.size > 0, moved = fresh && b.last !== st.last && b.last >= 0; let T0 = performance.now(), sp = A.speed;
  // 手番ごとに向きを変える時は、まず前の盤を新しい向きに置き直してから動かす
  if (moved && st.flip !== flip) T.sync(t, wants(st.cells, st.hands, null), { fresh: true, reduce: true });
  let anim = 0, landAt = 0, capAt = 0;
  if (moved && !A.reduce && st.dragged === mFrom(b.last)) sp *= .55;
  T.sync(t, wants(b.cells, b.hands, sel), { fresh, speed: sp, reduce: A.reduce, plan: !moved ? null : (c) => {
    const w = c.need('c' + lastTo); if (!w) return; const drop = lastFrom >= N, seat = own(b.cells[lastTo]), v0 = st.cells[lastTo], capd = !drop && v0 ? c.take('c' + lastTo) : null, now = performance.now(), hold = st.dragged != null; let p, start = now;
    if (drop) { const k = lastFrom - N, n = st.hands[seat * 8 + k]; p = c.take(`h${seat}-${k}-${n - 1}`); }
    else p = c.take('c' + lastFrom);
    if (capd) {
      // 取る駒を先に持ち上げ、相手の駒台へ向きを変えながら運ぶ。取った側の駒は、空いたマスへ少し遅れて着く
      const k = base(Math.abs(v0)), n = b.hands[seat * 8 + k], slot = `h${seat}-${k}-${n - 1}`, wh = c.need(slot), d = 640 * sp; start = now + (hold ? 60 : 130) * sp;
      const spin = (tt, g, a, bb) => { const e = T.ss(.1, .95, tt); g.quaternion.slerpQuaternions(a.q, bb.q, e); };
      if (wh) { c.adopt(capd, slot, wh); t.go(capd, wh.pose, { dur: d, hop: 1.3, ease: 'fly', at: now, turn: spin }); capAt = now + d; }
      else { // スマホ: 札の中の持ち駒へ
        const mine = seat === me; c.left.delete(capd); capd.cell = null; capd.slot = null; t.fly = { p: capd, sel: `.komadai.${mine ? 'bottom' : 'top'} [data-hand="${k}"]`, d, now, away: !mine, k }; capAt = now + d; }
    }
    if (!p) { p = c.make('c' + lastTo, w); p.g.position.y += 1.6; t.go(p, w.pose, { dur: 260 * sp, hop: 0, ease: 'plain' }); landAt = now + 230 * sp; }
    else {
      c.adopt(p, 'c' + lastTo, w); const pro = w.key.split(':')[1] === '1' && !(st.cells[lastFrom] && Math.abs(st.cells[lastFrom]) > 8), far = Math.hypot(p.g.position.x - w.pose.p.x, p.g.position.z - w.pose.p.z), d = (hold ? 150 : pro ? 560 : 300 + Math.min(far, 9) * 24) * sp;
      const e0 = p.g.quaternion.clone(); landAt = t.go(p, w.pose, { at: start, dur: d, hop: pro ? 1.25 : hold ? .05 : drop ? .8 : .5, ease: 'hand', turn: pro ? (tt, g, a, bb) => { const e = T.ss(.12, .86, tt), y = T.yaw(seat !== me ? Math.PI : 0); g.quaternion.copy(a.q).slerp(bb.q, e); const r = new THREE.Quaternion().setFromAxisAngle(T.Z, Math.PI * e), hb = half(base(Math.abs(b.cells[lastTo]))); g.quaternion.copy(y).multiply(new THREE.Quaternion().setFromAxisAngle(T.X, -hb.beta)).multiply(r); if (tt >= 1) g.quaternion.copy(bb.q); } : null });
    }
    anim = Math.max(landAt, capAt) - now;
    if (st.dragged != null) st.dragged = null;
  } });
  if (moved && !A.reduce) { A.anim((anim + 60) / A.speed); A.land(Math.max(0, (landAt - performance.now()) / A.speed - 20)); if (capAt) A.sfx('KOMA', Math.max(0, (capAt - performance.now()) / A.speed - 30), { volume: .5, rate: .9 }); }
  t.state = { h, last: b.last, cells: b.cells.slice(), hands: b.hands.slice(), dragged: null, flip };
  // ---- 印
  const M = []; const at = (i) => { const [x, z] = xz(i); return V(x, .008, z); }, O = { w: 1, d: CH };
  if (lastTo >= 0) { M.push(T.mark('last', at(lastTo), O)); if (lastFrom < N) M.push(T.mark('from', at(lastFrom), O)); }
  if (sel && sel.from < N && human) M.push(T.mark('sel', at(sel.from), O));
  for (const i of targets.keys()) M.push(T.mark(b.cells[i] && A.caps ? 'cap' : 'can', at(i), O));
  if (b.check && !A.view.outcome) { const kv = A.view.toMove === 0 ? 8 : -8, k = b.cells.indexOf(kv); if (k >= 0) M.push(T.mark('chk', at(k), O)); }
  t.setMarks(M, moved && !A.reduce ? performance.now() + anim : 0);
  // ---- 押す所
  let html = ''; for (let i = 0; i < N; i++) { const v = b.cells[i], [x, z] = xz(i), on = human && (targets.has(i) || (v && own(v) === me && movable.has(i))); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, CH], on, `${W - (i % W)}${'一二三四五六七八九'[Math.floor(i / W)]}`); }
  const tap = (d) => {
    if (!A.view.human) return;
    if (d.hand != null) { const k = +d.hand; A.sel = sel && sel.from === N + k ? null : movable.has(N + k) ? { from: N + k } : null; return A.redraw(); }
    if (d.i == null) return; const i = +d.i; if (sel && moveTo(sel.from, i)) return; const v = b.cells[i]; A.sel = v && own(v) === me && movable.has(i) && !(sel && sel.from === i) ? { from: i } : null; A.redraw();
  };
  const moveTo = (from, to) => {
    const ms = A.view.legal.filter((m) => mFrom(m) === from && mTo(m) === to); if (!ms.length) return false;
    if (ms.length === 1) { A.sel = null; A.play(ms[0]); return true; }
    const pro = ms.find((m) => m & 1), no = ms.find((m) => !(m & 1)); t.state.dragged = null;
    A.sheet('<h2>成りますか</h2><div class="btns"><button class="btn gold" data-y>成る</button><button class="btn" data-n>成らない</button></div>', (box) => { box.querySelector('[data-y]').onclick = () => { A.closeSheet(); A.sel = null; (A.playSoon || A.play)(pro); }; box.querySelector('[data-n]').onclick = () => { A.closeSheet(); A.sel = null; (A.playSoon || A.play)(no); }; }); return true;
  };
  const code = (k) => (k[0] === 'i' ? +k.slice(1) : N + +k.slice(4));
  const drag = human ? { can: (k) => movable.has(code(k)), ok: (k, to) => to[0] === 'i' && A.view.legal.some((m) => mFrom(m) === code(k) && mTo(m) === +to.slice(1)), start: (k) => { const f = code(k); A.sel = { from: f }; const l = [...t.marks.children].filter((m) => !/can|cap|sel/.test(m.userData.mark)); for (const m of A.view.legal) if (mFrom(m) === f && !(m & 1 && A.view.legal.includes(m - 1))) l.push(T.mark(b.cells[mTo(m)] && A.caps ? 'cap' : 'can', at(mTo(m)), O)); if (f < N) l.push(T.mark('sel', at(f), O)); t.setMarks(l); }, drop: (k, to) => { t.state.dragged = code(k); const two = A.view.legal.filter((m) => mFrom(m) === code(k) && mTo(m) === +to.slice(1)).length > 1; const ok = moveTo(code(k), +to.slice(1)); if (two) { A.sel = null; A.redraw(); } return ok && !two ? true : two; }, cancel: () => { A.sel = null; A.redraw(); } } : null;
  let wrap = null; if (mob) wrap = (inner) => { const plate = (seat) => { const note = A.note(seat); return { seat, sub: (seat === 0 ? '先手' : '後手') + (note && !/先手|後手|考えて/.test(note) ? '・' + esc(note) : ''), tag: b.check && A.view.toMove === seat && !A.view.outcome ? '王手' : '', body: plateHand[seat] }; }; return A.mob.layout({ opps: [plate(1 - me)], me: plate(me), board: inner }); };
  T.board(t, A, html + (mob ? '' : hands + badges), tap, { wrap, drag });
  if (t.fly) { const f = t.fly; t.fly = null; const el = document.querySelector(f.sel), p = f.p; if (el) { const q = T.atElement(el, 2.4), px = el.getBoundingClientRect().width, pose = rest(f.k, q.x, 2.4, q.z, f.away); pose.s = Math.max(.3, px * .92 / T.pxAt(q)); pose.floor = -9; el.animate([{ opacity: 0 }, { opacity: 0, offset: .985 }, { opacity: 1 }], { duration: f.d }); t.go(p, pose, { at: f.now, dur: f.d, hop: .8, ease: 'fly', land: (z) => t.drop(z) }); } else t.drop(p); }
  return true;
}
