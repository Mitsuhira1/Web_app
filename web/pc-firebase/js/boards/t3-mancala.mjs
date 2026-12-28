/* マンカラの場面(2026-12-28): 木の板をくり抜いた盤と、ガラスの石。板の上の面が y = 0。
 * 石は 1 個ずつ番号(色)を持ち、穴ごとに実際に積み重なる場所へ置く(slotOf)。
 * 動き: 穴の石をすくう → まとめて運びながら 1 個ずつ落とす → 横取り・終わりの石集め。どの石がどこへ行くかは mancala-motion.mjs の planMove と同じ順。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import { deal, planMove, restoreLayout } from './mancala-motion.mjs';
const { THREE, V } = T;
const PITCH = 1.16, RP = .515, LP = .24, ZP = .99, RS = .57, LS = 1.1, XS = 2.5 * PITCH + RP + .22 + RS, HW = XS + RS + .34, HD = 2.26, TH = .62, DP = .4, DS = .47, F = .045, RX = .158, RY = .1;
export const WELLS = Array.from({ length: 14 }, (_, i) => { const s = i === 6 || i === 13; return { s, x: s ? (i === 6 ? XS : -XS) : ((i < 6 ? i : 12 - i) - 2.5) * PITCH, z: s ? 0 : i < 6 ? ZP : -ZP, R: s ? RS : RP, L: s ? LS : LP, D: s ? DS : DP }; });
// ---- 穴の形: 真ん中の線からの距離 d での底の高さ
const deep = (w, d) => { const Ri = w.R - F; if (d >= w.R) return 0; if (d > Ri) { const e = (w.R - d) / F; return -F * (1 - Math.sqrt(Math.max(0, 1 - e * e))) * .999; } return -F - (w.D - F) * Math.pow(1 - Math.pow(d / Ri, 2.7), .72); };
const stadium = (w, n = 20) => { const o = []; for (const sg of [1, -1]) for (let i = 0; i <= n; i++) { const a = (sg > 0 ? 0 : Math.PI) + i / n * Math.PI; o.push([w.x + Math.cos(a) * w.R, w.z + sg * w.L + Math.sin(a) * w.R, Math.cos(a), Math.sin(a)]); } return o; };
const UV = .115;
function bowls() {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (const w of WELLS) {
    const o = stadium(w), N = o.length, ds = [0]; for (let k = 1; k <= 5; k++) ds.push(F * (1 - Math.cos(k / 5 * Math.PI / 2)) + (k === 5 ? .0005 : 0)); for (let k = 1; k <= 18; k++) ds.push(F + (w.R - F) * Math.pow(k / 18, 1.35)); const at = pos.length / 3;
    ds.forEach((d) => { const r = w.R - d, y = deep(w, r), e = .004, sl = (deep(w, Math.min(w.R, r + e)) - deep(w, Math.max(0, r - e))) / (Math.min(w.R, r + e) - Math.max(0, r - e)), l = Math.hypot(sl, 1), ao = 1 - .42 * Math.pow(Math.min(1, -y / w.D), .8);
      for (const [x, z, nx, nz] of o) { const X = x - nx * d, Zz = z - nz * d; pos.push(X, y, Zz); nor.push(-nx * sl / l, 1 / l, -nz * sl / l); uv.push(X * UV + .31, Zz * UV + .2); col.push(ao, ao * .985, ao * .96); } });
    for (let k = 0; k < ds.length - 1; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = at + k * N + i, b = at + k * N + j, c = a + N, d = b + N; idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(idx);
  // 面の向きを法線にそろえる
  const A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0); for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3).sub(A); C.fromArray(pos, idx[i + 2] * 3).sub(A); B.cross(C); if (B.x * nor[idx[i] * 3] + B.y * nor[idx[i] * 3 + 1] + B.z * nor[idx[i] * 3 + 2] < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; } g.setIndex(idx); return g;
}
// ---- 石: ガラスの粒。少しずつ形の違う 4 種類
const HUES = ['#1f5fc4', '#c6262e', '#1d8a4e', '#e39a13', '#6b3fa6', '#1aa3b5', '#e7e3d6', '#d9562a'];
const hueOf = (id) => HUES[Math.floor(T.rnd(id * 3.7 + 1.3) * HUES.length)];
function gem(k) {
  const g = new THREE.SphereGeometry(1, 30, 20), p = g.attributes.position, a = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); const t = Math.atan2(a.z, a.x), m = 1 + .045 * Math.sin(t * 2 + k * 2.1) + .03 * Math.sin(t * 3 + k * 4.7), up = Math.abs(a.y); const sq = Math.pow(Math.max(0, 1 - Math.pow(up, 2.4)), 1 / 2.4), h = Math.hypot(a.x, a.z) || 1; p.setXYZ(i, a.x / h * sq * RX * m, a.y * RY * (a.y > 0 ? 1.04 : .96), a.z / h * sq * RX * m * (.93 + .05 * T.rnd(k + 5))); }
  g.computeVertexNormals(); return g;
}
const uL = { value: V(.62, .2, .62).normalize() };
function glass(c) {
  const m = T.phy({ color: c, roughness: .07, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.5, ior: 1.52 });
  // 光が石の中を通って、光と反対の側が明るくなる(ガラスの見え方)
  m.onBeforeCompile = (h) => { h.uniforms.uL = uL; h.fragmentShader = 'uniform vec3 uL;\n' + h.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    { vec3 nW = inverseTransformDirection(normal, viewMatrix); float g = smoothstep(-.25, 1., dot(nW, uL)); vec3 c = diffuseColor.rgb; float f = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 1.8); totalEmissiveRadiance += pow(c, vec3(.8)) * (g * g * 1.35 + .05) + vec3(.22) * g * g * g * g; diffuseColor.rgb = c * c * (.5 + .2 * f); }`); }; m.customProgramCacheKey = () => 'mglass'; return m;
}
let GEMS = null; const MATS = new Map();

// ---- 穴の中の k 個目の置き場。前の石の上か、底の低い所へ順に積む(いつも同じ並び)
const packs = new Map();
function slotOf(i, k) {
  const w = WELLS[i]; let L = packs.get(i); if (!L) packs.set(i, L = []);
  while (L.length <= k) {
    const n = L.length, s = RX / RY, c2 = 2 * RX * .955; let best = null;
    for (let q = 0; q < 200; q++) {
      const a = T.rnd(i * 91 + n * 17.3 + q * 3.17) * Math.PI * 2, r = Math.sqrt(T.rnd(i * 37 + n * 5.1 + q * 7.77)) * (w.R - RX * .98), dx = Math.cos(a) * r, dz = Math.sin(a) * r + (T.rnd(i + n * 2.3 + q * 1.31) * 2 - 1) * w.L; let y = -9, on = -1;
      for (let e = 0; e < 13; e++) { const f = e ? (e > 6 ? .85 : .5) * RX : 0, t = e * Math.PI / 3 + (e > 6 ? .5 : 0), x = dx + Math.cos(t) * f, z = dz + Math.sin(t) * f, d = Math.hypot(x, z - Math.max(-w.L, Math.min(w.L, z))), h = deep(w, d) + RY * Math.sqrt(1 - (f / RX) ** 2); if (h > y) y = h; }
      for (const o of L) { const d2 = (o.x - dx) ** 2 + (o.z - dz) ** 2; if (d2 < c2 * c2) { const h = o.y + Math.sqrt(c2 * c2 - d2) / s; if (h > y) { y = h; on = 1; } } }
      const cost = y + .05 * T.rnd(q * 1.7 + n) + (on > 0 ? .012 : 0); if (!best || cost < best.cost) best = { x: dx, z: dz, y, on, cost };
    }
    // 傾き: 底に着いた石は底の面に、上の石は少しばらばらに
    const d = Math.hypot(best.x, best.z - Math.max(-w.L, Math.min(w.L, best.z))), sl = best.on > 0 ? .3 * (T.rnd(n + i * 3) - .5) : (deep(w, d + .02) - deep(w, Math.max(0, d - .02))) / .04 * .7, cx = best.x, cz = best.z - Math.max(-w.L, Math.min(w.L, best.z)), l = Math.hypot(cx, cz) || 1;
    best.n = V(-cx / l * sl, 1, -cz / l * sl).normalize(); L.push(best);
  }
  return L[k];
}
let flip = false; const sg = () => (flip ? -1 : 1);
const xz = (i) => [WELLS[i].x * sg(), WELLS[i].z * sg()];
const poseOf = (i, k, id) => { const w = WELLS[i], o = slotOf(i, k), s = sg(), n = V(o.n.x * s, o.n.y, o.n.z * s); return { p: V((w.x + o.x) * s, o.y, (w.z + o.z) * s), q: new THREE.Quaternion().setFromUnitVectors(T.Y, n).multiply(T.yaw(id * 2.4 + k)) }; };

const ringGeo = new Map();
function ring(i, r0, r1, color, op) { // 穴のふちの輪
  const w = WELLS[i], k = [w.R, r0, r1].join(); let g = ringGeo.get(k);
  if (!g) { const O = { x: 0, z: 0, R: w.R, L: w.L }, pt = (r) => stadium({ ...O, R: w.R + r }, 24).map(([x, z]) => new THREE.Vector2(x, -z)), sh = new THREE.Shape(pt(r1)); sh.holes.push(new THREE.Path(pt(r0).reverse())); g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); ringGeo.set(k, g); }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.position.set(xz(i)[0], .006, xz(i)[1]); m.renderOrder = 4; const q = new THREE.Group(); q.add(m); return q;
}
const markOf = (kind, i, r0, r1, c, op) => { const g = ring(i, r0, r1, c, op); g.userData.mark = kind; return g; };

const def = {
  name: 'mancala', ink: ['#fff4e2', '#e8d6bd'], bg: '#5a4032', light: { at: [-5.6, 10.5, -5.6], key: 2.5, color: '#fff2dc', fill: .6, sky: '#fffaf0', ground: '#a07c58', env: .5, span: 7.2, soft: 2.6 },
  need() { for (const n of ['walnut', 'cloth', 'ornament']) T.tex(n, n === 'ornament' ? { color: false } : {}); T.tex('cloth-n', { color: false }); },
  build(sc) {
    P.darkTable(sc, -TH - .05, { color: '#a8806a', s: 1.1 }); for (const m of sc.root.children.slice()) sc.scene.add(m); // 卓は、盤を回しても動かない
    const cl = T.std({ map: T.tex('cloth', { rep: [5.6, 3] }), normalMap: T.tex('cloth-n', { color: false, rep: [5.6, 3] }), color: '#2f6470', roughness: .94, envMapIntensity: .35 }), cw = HW * 2 + 1.5, cd = HD * 2 + 1.35, cy = -TH - .05;
    sc.add(T.mesh(T.loft(T.rounded(T.rectPts(cw, cd), .06), [{ y: cy, d: 0 }, { y: cy + .025, d: 0 }, { y: cy + .04, d: .025, a: 1.57 }], { uvs: 1 / cw }), cl));
    // 布のふちの、織りの細い筋
    sc.add(T.drawn(cw, cd, 60, (g) => { const box = (q, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.strokeRect(-cw / 2 + q, -cd / 2 + q, cw - 2 * q, cd - 2 * q); }; box(.17, .05, '#e6d3a4'); box(.25, .018, '#e6d3a4'); g.setLineDash([.09, .09]); box(.335, .05, '#e6d3a4'); g.setLineDash([]); box(.42, .018, '#e6d3a4'); }, { mat: (t) => T.std({ map: t, transparent: true, roughness: .95, depthWrite: false, envMapIntensity: .3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) })).position.y = cy + .042;
    const wood = (o) => T.phy(Object.assign({ map: T.tex('walnut'), color: new THREE.Color(2.15, 1.5, .95), roughness: .4, clearcoat: .3, clearcoatRoughness: .28 }, o));
    const top = T.loft(T.rounded(T.rectPts(HW * 2, HD * 2), .62, 14), [{ y: -TH, d: .05 }, { y: -TH + .05, d: 0 }, ...[0, .25, .5, .75, 1].map((t) => ({ y: -.1 + Math.sin(t * Math.PI / 2) * .1, d: .1 - Math.cos(t * Math.PI / 2) * .1, a: t * Math.PI / 2 }))], { uvs: UV, hole: WELLS.map((w) => stadium(w).map(([x, z]) => [x, z])) });
    { const u = top.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + .31, u.getY(i) + .2); }
    sc.add(T.mesh(top, wood())); sc.add(T.mesh(bowls(), wood({ vertexColors: true, roughness: .5, clearcoat: .15 })));
    // ふちに彫った 2 本の筋
    sc.add(T.drawn(HW * 2, HD * 2, 110, (g) => { const line = (q, w, c) => { const o = T.rounded(T.rectPts(HW * 2 - 2 * q, HD * 2 - 2 * q), .62 - q, 14); g.beginPath(); o.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }; line(.135, .024, 'rgba(48,22,8,.55)'); line(.143, .008, 'rgba(255,226,180,.3)'); }, {})).position.y = .001;
    GEMS = [0, 1, 2, 3].map(gem); MATS.clear();
  },
  view({ port }) { const p = []; for (const x of [-HW, HW]) for (const z of [-HD, HD]) p.push([x, 0, z], [x, -TH, z]); return port ? { pitch: 1.22, yaw: Math.PI / 2, fov: 20, pts: p, pad: [.01, .02, .01, .02], key: 'v' } : { pitch: 1.08, fov: 20, pts: p, pad: [.02, .012, .02, .012], key: 'h' }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, -.02); if (!p) return null; const x = p.x * sg(), z = p.z * sg(); for (let i = 0; i < 14; i++) { const w = WELLS[i]; if (!w.s && Math.abs(x - w.x) < PITCH / 2 && z * w.z > 0 && Math.abs(z) < HD) return 'pit' + i; } return null; },
  hover(k, t) { const i = +k.slice(3), g = new THREE.Group(); g.add(ring(i, .012, .06, '#19b9d8', .95)); if (t.A && t.A.hints) { const e = endOf(i, t.b.pits); if (e !== i) g.add(ring(e, .02, .055, '#19b9d8', .5)); } return g; },
  tick(t, now) { // 落ちた石のまわりが少し揺れる
    let live = turning(t, now); if (!t.kick) return live; for (const [i, k] of t.kick) { const u = (now - k.t) / 260; if (u < 0) { live = true; continue; } const e = u >= 1 ? 0 : Math.pow(1 - u, 2); if (u < 1) live = true; else t.kick.delete(i); for (const id of k.ids) { const p = t.stones[id]; if (!p || p.segs.length || !p.home) continue; const s = T.rnd(id * 1.9 + k.n) - .5; p.g.position.copy(p.home.p); p.g.quaternion.copy(p.home.q); if (e) { p.g.position.y += .018 * e * Math.abs(Math.sin(u * 9 + s * 4)); p.g.position.x += .012 * e * Math.sin(u * 12 + s * 9); wob.setFromAxisAngle(wax.set(Math.cos(id), 0, Math.sin(id)), .13 * e * Math.sin(u * 14 + s * 6)); p.g.quaternion.premultiply(wob); } } }
    return live;
  },
};
// 手番ごとに向きを変える時: 配り終わってから、卓の上で盤を半回転させる
function turning(t, now) {
  if (!t.spin) return false; const u = Math.min(1, (now - t.spin) / 620), a = Math.PI * (1 - T.ss(0, 1, u)); t.root.rotation.y = t.marks.rotation.y = u >= 1 ? 0 : a; const v = document.querySelector('#boardwrap .t3view'); if (v) v.classList.toggle('mspin', u < 1); if (u >= 1) t.spin = 0; return u < 1;
}
const wob = new THREE.Quaternion(), wax = V(1, 0, 0);
// 今の石の数で、最後の 1 個が落ちる穴
const endOf = (src, pits) => { let n = pits[src], p = src; const skip = src < 6 ? 13 : 6; while (n--) { do p = (p + 1) % 14; while (p === skip); } return p; };

const stone = (t, id) => { const c = hueOf(id); if (!MATS.has(c)) MATS.set(c, glass(c)); const g = new THREE.Group(); T.mesh(GEMS[id % 4], MATS.get(c), { parent: g }); return t.piece(g, 's' + id, { foot: 0 }); };
/** 手の中の石の並び(持ち上げた石のかたまり) */
const palm = (j, n) => { const a = j * 2.39996 + .6, r = .115 * Math.sqrt(j), l = Math.floor(j / 9); const k = j % 9; return V(Math.cos(a) * .115 * Math.sqrt(k) * 1.25, l * .15 + .02 * Math.sin(j * 3), Math.sin(a) * .115 * Math.sqrt(k) * 1.25); };

/** 1 手の動き。戻り値 = かかる時間 */
function perform(t, from, to, src, cap, sp, A) {
  const now = performance.now(), at = (ms) => now + ms * sp, L = from.map((l) => l.slice()), side = src < 6 ? 0 : 1, own = side ? 13 : 6, skip = 19 - own, count = (ms, i, n) => t.tick.push([at(ms), i, n]), snd = (ms, name, o) => t.snd.push([at(ms), name, o]);
  const hand = L[src].splice(0), n = hand.length, [sx, sz] = xz(src), lift = .74, spin = (id, k) => T.yaw(id * 2.4 + k).multiply(new THREE.Quaternion().setFromAxisAngle(T.X, .5 * Math.sin(id * 1.7 + k)));
  // すくう: 上の石から順に、手の中へ集まる
  hand.forEach((id, k) => { const d = (n - 1 - k) * Math.min(16, 130 / n), o = palm(k, n); t.go(t.stones[id], { p: V(sx + o.x, lift + o.y, sz + o.z), q: spin(id, 0) }, { at: at(d), dur: 300 * sp, hop: .1, ease: 'fly' }); });
  for (let q = 0; q < Math.min(4, n); q++) snd(40 + q * 42, 'MANCALA_DROP', { volume: .3, rate: 1.25 + q * .07 }); count(150, src, 0);
  let ms = 390, pit = src; const beat = Math.min(350, Math.max(165, 3300 / n)), fall = 250;
  hand.forEach((id, k) => {
    do pit = (pit + 1) % 14; while (pit === skip); const [x, z] = xz(pit), mv = beat * .72;
    for (let j = k; j < n; j++) { const o = palm(j - k, n - k); t.go(t.stones[hand[j]], { p: V(x + o.x, lift + o.y, z + o.z), q: spin(hand[j], k + 1) }, { at: at(ms + (j - k) * 3), dur: (mv - 8) * sp, hop: .13, ease: 'plain' }); }
    const p = t.stones[id], m = L[pit].length, end = poseOf(pit, m, id), t0 = ms + mv, hit = t0 + fall * .56; drop(t, p, end, at(t0), fall * sp); kick(t, pit, L[pit].slice(), at(hit)); L[pit].push(id); count(hit, pit, L[pit].length); snd(hit, 'MANCALA_DROP', { volume: .8, rate: .94 + .13 * T.rnd(id + ms) }); ms += beat;
  });
  let end = ms + fall * .5;
  const pour = (list, start, step) => { // まとめて倉へ流し込む
    const [x, z] = xz(list.store); let q = 0, last = start;
    for (const i of list.pits.slice().sort((a, b) => Math.abs(WELLS[a].x - WELLS[list.store].x) - Math.abs(WELLS[b].x - WELLS[list.store].x))) { const ids = L[i].splice(0), [px, pz] = xz(i), s0 = start + (list.cap ? 0 : q * step * .92); ids.forEach((id, k) => { const o = palm(k, ids.length); t.go(t.stones[id], { p: V(px + o.x, lift + .1 + o.y, pz + o.z), q: spin(id, 1) }, { at: at(s0 + k * 10), dur: 260 * sp, hop: .08, ease: 'fly' }); }); if (ids.length) { count(s0 + 110, i, 0); snd(s0 + 30, 'MANCALA_DROP', { volume: .4, rate: 1.3 }); }
      ids.forEach((id, k) => { const m = L[list.store].length, e = poseOf(list.store, m, id), t0 = start + 330 + q * step, w = V(x + (T.rnd(id) - .5) * .24, .62 + .1 * T.rnd(id + 4), z + (T.rnd(id + 9) - .5) * .9), far = Math.hypot(px - x, pz - z), d1 = 230 + far * 26; t.go(t.stones[id], { p: w, q: spin(id, 2) }, { at: at(t0), dur: d1 * sp, hop: .34 + far * .05, ease: 'fly' }); drop(t, t.stones[id], e, at(t0 + d1), 230 * sp); const h = t0 + d1 + 230 * .56; kick(t, list.store, L[list.store].slice(-14), at(h)); L[list.store].push(id); count(h, list.store, L[list.store].length); if (list.cap ? q % 2 === 1 : true) snd(h, 'MANCALA_DROP', { volume: .62, rate: .92 + .16 * T.rnd(id + 3) }); q++; last = Math.max(last, h + 130); }); } return last; };
  if (cap > 0) { t.flash.push([at(end - 60), at(end + 520), [pit, 12 - pit]]); snd(end + 420, 'MANCALA_CAPTURE', { volume: .9 }); end = pour({ store: own, pits: [pit, 12 - pit], cap: 1 }, end + 330, 58); }
  else if (pit === own) t.flash.push([at(end - 140), at(end + 460), [own]]);
  if (to.every((l, i) => i === 6 || i === 13 || !l.length)) for (const s of [0, 1]) { const pits = [0, 1, 2, 3, 4, 5].map((q) => q + s * 7).filter((i) => L[i].length); if (pits.length) end = pour({ store: s ? 13 : 6, pits }, end + 240, 46); }
  return Math.max(end + 60, (t.busyTo - now) / sp + 20);
}
/** 落ちて、一度小さくはね、転がって止まる */
function drop(t, p, end, at, dur) { t.go(p, end, { at, dur, hop: 0, ease: (u, o, a, b) => { const h = u < .56 ? Math.pow(u / .56, 1.1) * .8 : .8 + .2 * T.ss(.56, 1, u); o.g.position.x = a.p.x + (b.p.x - a.p.x) * h; o.g.position.z = a.p.z + (b.p.z - a.p.z) * h; o.g.position.y = u < .56 ? a.p.y + (b.p.y - a.p.y) * Math.pow(u / .56, 2) : b.p.y + .075 * Math.sin((u - .56) / .44 * Math.PI) * (1 - (u - .56) / .6); o.g.quaternion.slerpQuaternions(a.q, b.q, T.ss(.1, 1, u)); if (u >= 1) { o.g.position.copy(b.p); o.g.quaternion.copy(b.q); } } }); }
function kick(t, i, ids, at) { if (ids.length) setTimeout(() => { if (t.kick) t.kick.set(i, { t: performance.now(), ids, n: ids.length }); T.dirty(); }, Math.max(0, at - performance.now())); }

/** 石の数と音・ふちの光を、時計に合わせて進める */
function clock(t, now) {
  let live = false; while (t.tick.length && t.tick[0][0] <= now) { const [, i, n] = t.tick.shift(); t.shown[i] = n; paint(t, i); } while (t.snd.length && t.snd[0][0] <= now) { const [w, name, o] = t.snd.shift(); if (now - w < 140 && t.A) t.A.sfx(name, 0, o); }
  if (t.tick.length || t.snd.length) live = true;
  for (const f of t.flash.slice()) { if (now < f[0]) { live = true; continue; } if (!f.g) { f.g = f[2].map((i) => { const g = ring(i, .01, .1, '#ffcf5a', 1); t.root.add(g); return g; }); } const u = (now - f[0]) / (f[1] - f[0]); for (const g of f.g) g.children[0].material.opacity = Math.max(0, Math.sin(Math.PI * Math.min(1, u))) * .95; if (u >= 1) { for (const g of f.g) { g.children[0].material.dispose(); g.removeFromParent(); } t.flash.splice(t.flash.indexOf(f), 1); } else live = true; }
  return live;
}
function paint(t, i) { const e = document.querySelector(`#boardwrap .mnum[data-mn="${i}"]`); if (e) { e.textContent = t.shown[i] || ''; if (!t.A.reduce && e.animate && t.shown[i]) e.animate([{ scale: 1.32 }, { scale: 1 }], { duration: 190, easing: 'ease-out' }); } if (i === 6 || i === 13) { const s = document.querySelectorAll('#strip .pl .num')[i === 6 ? 0 : 1]; if (s) s.textContent = t.shown[i]; } }
function halt(t) { t.finish(); t.tick = []; t.snd = []; for (const f of t.flash) if (f.g) for (const g of f.g) g.removeFromParent(); t.flash = []; if (t.kick) t.kick.clear(); }

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; if (!t.stones) { t.stones = []; t.tick = []; t.snd = []; t.flash = []; t.kick = new Map(); t.shown = b.pits.slice(); t.fx = (now) => clock(t, now); }
  const st = t.state, same = st && st.h === A.handle, step = same && st.lay && A.view.moves === st.mv + 1, still = same && A.view.moves === st.mv && b.pits.every((n, i) => n === st.pits[i]); t.A = A; t.b = b;
  if (still && t.tick.length && performance.now() >= t.busyTo) { t.step(performance.now()); clock(t, performance.now()); } // 描く合図が止まっていた時(ほかのタブなど)は、ここで追いつく
  const playing = still && (t.tick.length || performance.now() < t.busyTo), turned = flip !== (A.mySeat === 1);
  let lay = same ? st.lay : null, dur = 0, re = false, later = false;
  if (!playing) {
    halt(t); if (turned) { if (step && !A.reduce) later = true; else { flip = A.mySeat === 1; if (lay) place(t, lay); t.spin = same && !A.reduce ? performance.now() : 0; if (!t.spin) t.root.rotation.y = t.marks.rotation.y = 0; } }
    if (step) { const plan = planMove(lay, b); if (plan) { const old = lay; lay = plan.pits; if (A.reduce || document.hidden) { place(t, lay); t.shown = b.pits.slice(); } else { t.shown = st.pits.slice(); dur = perform(t, old, lay, b.last, b.captured, A.speed, A); t.tick.sort((x, y) => x[0] - y[0]); t.snd.sort((x, y) => x[0] - y[0]); A.anim(dur + 40 + (later ? 640 : 0)); A.land(-1); } } else lay = null; }
    if (!lay || (!step && !still)) { lay = null; t.shown = b.pits.slice(); re = true; }
  }
  t.state = { h: A.handle, mv: A.view.moves, pits: b.pits.slice(), lay }; if (re) restore(t, b, A, same);
  // ---- 押す所と、石の数
  const human = A.view.human && !A.view.outcome, legal = new Set(human ? A.view.legal : []); let html = '';
  for (let i = 0; i < 14; i++) { const w = WELLS[i], [x, z] = xz(i); if (!w.s) html += T.hit(`data-pit="${i}"`, [x, 0, z, PITCH * .96, 1.6], legal.has(i), `${i < 6 ? '先手' : '後手'}の穴${i % 7 + 1}、石${b.pits[i]}個`); const nz = w.s ? (i === 6 ? 1 : -1) * sg() * (LS + RS + .245) : Math.sign(z) * (ZP + LP + RP + .215); html += `<b class="mnum${w.s ? ' big' : ''}" data-mn="${i}" data-at="${[x, 0, nz].map((v) => +v.toFixed(3)).join()}">${t.shown[i] || ''}</b>`; }
  if (later) { const mv = A.view.moves; setTimeout(() => { if (t.state && t.state.h === A.handle && t.state.mv === mv && T.current() === t) A.redraw(); }, Math.max((dur + 60) * A.speed, t.busyTo - performance.now() + 40)); }
  const M = []; if (b.last >= 0 && A.view.moves > 0) M.push(markOf('last', b.last, .015, .05, '#c8372a', .9)); if (A.hints) for (const i of legal) M.push(markOf('able', i, .015, .05, '#4fdcf3', .85));
  t.setMarks(M, dur ? performance.now() + dur * A.speed : 0);
  T.board(t, A, html, (e) => { if (human && e.pit != null && legal.has(+e.pit)) A.play(+e.pit); });
  window.BOARDKIT.pair(A, '先手', '#7B5233', '後手', '#B98F4C', [t.shown[6], t.shown[13]]); return true;
}
const want = (lay) => { const o = []; lay.forEach((ids, i) => ids.forEach((id, k) => { o[id] = [i, k]; })); return o; };
function place(t, lay, glide = 0) { const w = want(lay); while (t.stones.length > w.length) t.drop(t.stones.pop()); w.forEach(([i, k], id) => { const fresh = !t.stones[id], p = fresh ? (t.stones[id] = stone(t, id)) : t.stones[id], e = poseOf(i, k, id); if (glide && !fresh && p.g.position.distanceTo(e.p) > .02) t.go(p, e, { at: performance.now() + (id % 7) * 14, dur: glide, hop: .55, ease: 'fly' }); else t.put(p, e); }); T.dirty(); }
// 待った・続きから・途中からの観戦: 手の記録をたどって、石の色まで元の並びに戻す
async function restore(t, b, A, glide) {
  const hd = A.handle, mv = A.view.moves; let lay = null;
  if (mv > 0) try { const h = A.isOnline ? mainCore.onlineMovesFrom(hd, 0) : await A.call('onlineMovesFrom', hd, 0); await coreReady; if (h) lay = restoreLayout(mainCore, b, h.split(',').map(Number)); } catch (e) { lay = null; }
  if (T.current() !== t || !t.state || t.state.h !== hd || t.state.mv !== mv || t.state.lay) return; lay = lay || deal(b.pits); t.state.lay = lay; place(t, lay, glide && !A.reduce ? 420 * A.speed : 0);
}
export const defs = () => [def];
