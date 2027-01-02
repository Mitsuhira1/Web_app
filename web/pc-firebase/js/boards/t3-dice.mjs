/* サイコロの部品(2026-12-29): 角の丸いサイコロ・革のコップ・コップで振って投げる動き。動きの計算は dice-sim.mjs。長さの単位は 1 辺 = 1。 */
import * as T from './table3d.mjs';
import * as D from './dice-sim.mjs';
const { THREE, V, ss } = T;
const PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
export const Q = (q) => new THREE.Quaternion(...q);
export const upQ = (v) => Q(D.up(v));
let G = null;
/** 目のくぼみ: 下の縁が明るく、上の縁が暗い、丸く彫った跡の絵 */
function pipTex(c, lo, hi) { const s = 96, k = document.createElement('canvas'); k.width = k.height = s; const g = k.getContext('2d'), r = s / 2; g.fillStyle = c; g.beginPath(); g.arc(r, r, r - 1.5, 0, 7); g.fill(); const a = g.createLinearGradient(0, 0, s, s); a.addColorStop(0, lo); a.addColorStop(.5, c); a.addColorStop(1, hi); g.fillStyle = a; g.beginPath(); g.arc(r, r, r - 3, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(r, r, r * .66, 0, 7); g.fill(); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function geos() {
  if (G) return G; const H = .5, r = .13, g = T.cube(1, r), p = g.attributes.position, nn = g.attributes.normal, a = V(0, 0, 0), b = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.copy(a).clampScalar(-(H - r), H - r); a.sub(b).normalize(); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z); nn.setXYZ(i, a.x, a.y, a.z); }
  const red = [], ink = []; for (const v of [1, 2, 3, 4, 5, 6]) { const q = upQ(v).invert(); for (const [x, z] of PIP[v]) { const c = new THREE.CircleGeometry(v === 1 ? .165 : .098, T.sm(26, 16)); c.rotateX(-Math.PI / 2); c.translate(x * .255, H + .0025, z * .255); c.applyQuaternion(q); (v === 1 ? red : ink).push(c); } }
  return (G = { body: g, red: T.merge(red), ink: T.merge(ink) });
}
/** 色の組。場面を作り直すたびに作る(材質は場面と一緒に捨てられる) */
export function skin(body = '#fbf7ec', one = '#c8261c', pip = '#1d1b1c', o = {}) {
  const m = (t) => T.std({ map: t, roughness: .5, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), dark = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString(), lite = (c) => '#' + new THREE.Color(c).lerp(new THREE.Color('#fff'), .28).getHexString();
  return { body: T.phy(Object.assign({ color: body, roughness: .2, clearcoat: .7, clearcoatRoughness: .1 }, o)), red: m(pipTex(one, dark(one, .45), lite(one))), ink: m(pipTex(pip, dark(pip, .3), lite(pip))) };
}
export function die(s) { const { body, red, ink } = geos(), g = new THREE.Group(); body.userData.keep = red.userData.keep = ink.userData.keep = 1; T.mesh(body, s.body, { parent: g }); T.mesh(red, s.red, { parent: g, cast: false }); T.mesh(ink, s.ink, { parent: g, cast: false }); return g; }
export const paint = (g, s) => { const m = g.children; m[0].material = s.body; m[1].material = s.red; m[2].material = s.ink; };
export const drop = () => { G = null; };

/** 革のコップ。口が上、底が y = 0。r = 口の半径、h = 高さ */
export function cup(r = 1.3, h = 2.7, { color = '#8a4b2a', trim = '#5d2f1a', felt = '#2c2a33', thread = '#e8d3a4', base = r * .84, lid = false } = {}) {
  const g = new THREE.Group(), rb = base, lea = (c) => T.phy({ map: T.tex('leather', { rep: [3.2, 1.1] }), normalMap: T.tex('leather-n', { color: false, rep: [3.2, 1.1] }), normalScale: new THREE.Vector2(.7, .7), color: c, roughness: .5, clearcoat: .22, clearcoatRoughness: .4 }), at = (y) => rb + (r - rb) * y / h;
  T.mesh(T.lathe(T.curve([[rb - .081, 0], [rb - .08, 0, 'c'], [rb, .06], [at(h * .5), h * .5], [r, h - .1], [r + .01, h - .03], [r - .05, h + .015], [r - .12, h - .03], [r - .14, h - .12, 'c']], T.sm(5, 3)), T.sm(64, 44)), lea(color), { parent: g });
  T.mesh(T.lathe([[r - .14, h - .1], [r - .15, h - .11], [rb - .12, .2], [rb - .13, .19], [0, .19]], T.sm(48, 36)), T.std({ map: T.tex('felt', { rep: [3, 1.4] }), color: felt, roughness: .95, envMapIntensity: .3, side: THREE.DoubleSide }), { parent: g });
  { const c = new THREE.CircleGeometry(rb - .08, 48), u = c.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .55 + .2, u.getY(i) * .55 * 1.6 + .1); c.rotateX(Math.PI / 2); const m = lea(color); T.mesh(c, m, { parent: g }); } // 底の円い革(回して作ると、模様が放射状にのびる)
  // 口と底の帯、縫い目
  const band = (y0, y1) => T.mesh(T.lathe([[at(y0) - .02, y0], [at(y0) + .035, y0 + .02], [at(y0) + .045, y0 + .05], [at(y1) + .045, y1 - .05], [at(y1) + .035, y1 - .02], [at(y1) - .02, y1]], T.sm(64, 44)), lea(trim), { parent: g }); band(h - .62, h - .2); band(.12, .5);
  const st = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.016, .1, T.sm(3, 1), T.sm(6, 4)).rotateZ(Math.PI / 2), T.std({ color: thread, roughness: .85 }), 44 * 4), o = new THREE.Object3D(); let k = 0; for (const y of [h - .56, h - .26, .18, .44]) for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2, R = at(y) + .046; o.position.set(Math.sin(a) * R, y, Math.cos(a) * R); o.rotation.set(0, a, 0); o.updateMatrix(); st.setMatrixAt(k++, o.matrix); } st.castShadow = false; st.receiveShadow = true; g.add(st);
  if (lid) { // 革のふた。口のふちで蝶番のように開く(hinge.rotation.x = 開いた角、yaw.rotation.y = 蝶番の向き)
    const yaw = new THREE.Group(), hinge = new THREE.Group(), R = r + .07, top = h + .3, k = new THREE.Group(); yaw.add(hinge); g.add(yaw); hinge.position.set(0, h - .06, R + .02); k.position.set(0, -h + .06, -R - .02); hinge.add(k);
    T.mesh(T.lathe(T.curve([[R - .05, h - .14], [R, h - .15], [R + .02, h - .08], [R + .01, top - .12], [R - .05, top - .03], [R - .16, top - .005, 'c'], [R - .3, top, 'c']], T.sm(5, 3)), T.sm(64, 44)), lea(trim), { parent: k }); T.mesh(T.lathe([[R - .28, top - .02], [R - .28, top + .03], [R - .32, top + .045], [R - .36, top + .03], [R - .36, top]], T.sm(64, 44)), lea(trim), { parent: k });
    const disc = (y, m, up) => { const c = new THREE.CircleGeometry(R - .3, 48), u = c.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .8 + .1, u.getY(i) * .8 * 2.4 + .1); c.rotateX(up ? -Math.PI / 2 : Math.PI / 2); const d = T.mesh(c, m, { parent: k }); d.position.y = y; return d; }; disc(top + .005, lea(color), true);
    T.mesh(T.lathe([[R - .05, h - .14], [R - .07, top - .12], [R - .2, top - .06], [0, top - .05]], 48), T.std({ map: T.tex('felt', { rep: [3, 1.4] }), color: '#' + new THREE.Color(felt).lerp(new THREE.Color('#8a7f86'), .34).getHexString(), roughness: .95, envMapIntensity: .3, side: THREE.DoubleSide }), { parent: k });
    const s2 = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.016, .1, T.sm(3, 1), T.sm(6, 4)).rotateZ(Math.PI / 2), T.std({ color: thread, roughness: .85 }), 40); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; o.position.set(Math.sin(a) * (R - .42), top + .012, Math.cos(a) * (R - .42)); o.rotation.set(0, a, 0); o.updateMatrix(); s2.setMatrixAt(i, o.matrix); } s2.castShadow = false; s2.receiveShadow = true; k.add(s2);
    const strap = T.mesh(new THREE.BoxGeometry(.56, .5, .06), lea(trim), { parent: yaw }); strap.position.set(0, h - .3, R + .01); strap.rotation.x = .18; for (const x of [-.16, .16]) { const b = T.mesh(new THREE.SphereGeometry(.05, 12, 8), T.std({ color: '#b08a4a', metalness: .9, roughness: .35 }), { parent: yaw }); b.position.set(x, h - .36, R + .03); }
    g.userData.lid = { yaw, hinge };
  }
  g.userData.size = { r, h, rb }; return g;
}

/** 1 回当たった音。強さ k は 0〜1 */
export const clack = (kind, k, rate = 1, pan = 0) => { try { sfx.chinchiroImpact({ kind: kind === 'floor' ? 'felt' : kind === 'wall' ? 'wood' : 'dice', strength: k, rate, pan }); } catch (e) { } };

/** コップの口から出る時の、最初の置き方。m = 口の真ん中、d = 出る向き(長さ 1)、r = コップの内側の半径、v = 速さ */
export function pour(m, d, { r = .42, v = 15, spread = 3.4, spin = 26, gap = .74 } = {}) {
  const D3 = new THREE.Vector3(...d).normalize(), a = V(0, 1, 0).cross(D3).normalize(), b = D3.clone().cross(a);
  return (rnd, i) => { const an = i * 2.5 + rnd() * .5, back = .3 + i * gap + rnd() * .1, R = r * (.8 + rnd() * .2), p = V(...m).addScaledVector(D3, -back).addScaledVector(a, Math.cos(an) * R).addScaledVector(b, Math.sin(an) * R), vel = D3.clone().multiplyScalar(v * (.86 + rnd() * .3)).addScaledVector(a, (rnd() - .5) * spread * 2).addScaledVector(b, (rnd() - .5) * spread); return { p: [p.x, Math.max(p.y, .9), p.z], q: D.mul(D.axis(rnd() - .5, rnd() - .5, rnd() - .5, rnd() * 6), D.axis(1, 0, 0, rnd() * 6)), v: [vel.x, vel.y, vel.z], w: [(rnd() - .5) * spin * 2, (rnd() - .5) * spin, (rnd() - .5) * spin * 2].map((x, j) => x + (j === 0 ? -d[2] : j === 2 ? d[0] : 0) * -v * .9), t0: 0 }; };
}
/** 動きの台本。list = [{ a, b, f(u, now), end(cut) }](a・b = 始まりからのミリ秒)。after = 前の台本が終わるまで待つミリ秒(t.rush の返り値)。
 *  t.stop() = すぐ終わりの姿にする、t.rush(k) = 残りを k 倍の速さで済ませる(次の手が早く来た時。途中で飛ばさない) */
export function play(t, list, { after = 0 } = {}) {
  const L = t.tracks && t.tracks.length ? t.tracks : (t.tracks = []); for (const e of list) e.done = false; L.push({ t0: performance.now() + after, x0: 0, rate: 1, list, len: Math.max(0, ...list.map((e) => e.b)) });
  const at = (k, now) => k.x0 + (now - k.t0) * k.rate, done = () => { t.tracks = []; if (t.fx === t.reel) t.fx = null; t.stop = t.rush = null; };
  t.reel = t.reel || ((now) => { let live = false; for (const k of [...(t.tracks || [])]) { const x = at(k, now); let on = false; for (const e of k.list) { if (e.done) continue; const u = (x - e.a) / Math.max(1, e.b - e.a); if (u < 0) { on = true; continue; } e.f(Math.min(1, u), now); if (u >= 1) { e.done = true; if (e.end) e.end(false); } else on = true; } if (on) live = true; else if (t.tracks) t.tracks = t.tracks.filter((q) => q !== k); } if (!live && !(t.tracks && t.tracks.length)) done(); return live; });
  t.fx = t.reel; t.stop = () => { const q = t.tracks || []; done(); for (const k of q) for (const e of k.list) if (!e.done) { e.f(1, k.t0 + e.b); e.done = true; if (e.end) e.end(true); } T.dirty(); };
  t.rush = (r = 2.6) => { const now = performance.now(); let m = 0; for (const k of t.tracks || []) { const x = at(k, now), left = k.len - x; if (left <= 0) continue; if (x >= 0) { k.x0 = x; k.t0 = now; k.rate = Math.max(k.rate, r); m = Math.max(m, left / k.rate); } else m = Math.max(m, left); } return m; };
  T.dirty(); return after + L[L.length - 1].len;
}
/** 音の時刻表: 当たった時刻(秒)を過ぎたら鳴らす。遅れすぎた物は鳴らさない */
export const ringer = (hits, fn) => { const l = hits.slice().sort((a, b) => a.t - b.t); let i = 0; return (x) => { while (i < l.length && l[i].t <= x) { const h = l[i++]; if (x - h.t < .07) fn(h, i); } }; };
/** 指でつまんで運ぶ: まっすぐ持ち上げ → 横へ → 真上から下ろして、最後だけ指を離して落とす。lift = 途中の高さ、lean = 進む向きへの傾き、drop = 指を離す高さ */
export const pinch = ({ lift = 1, lean = .16, drop = .06, up = .34, down = .56 } = {}) => { const ax = V(0, 0, 0), q = new THREE.Quaternion(); return (u, p, a, b) => {
  const g = p.g, top = Math.max(a.p.y, b.p.y) + lift, r = Math.min(1, u / up), h = ss(.1, .82, u); let y;
  if (u < up) y = a.p.y + (top - a.p.y) * (1 - Math.pow(1 - r, 2.2)); else if (u < down) y = top; else if (u < .94) { const k = (u - down) / (.94 - down); y = top + (b.p.y + drop - top) * (k * k * (3 - 2 * k)); } else { const k = (u - .94) / .06; y = b.p.y + drop * (1 - k * k); }
  g.position.set(a.p.x + (b.p.x - a.p.x) * h, y, a.p.z + (b.p.z - a.p.z) * h); g.quaternion.slerpQuaternions(a.q, b.q || T.Q0, ss(.06, .74, u)); const l = ax.set(b.p.z - a.p.z, 0, a.p.x - b.p.x).length(); if (l > .05 && u < 1) g.quaternion.premultiply(q.setFromAxisAngle(ax.divideScalar(l), Math.sin(Math.PI * 2 * ss(.05, .86, u)) * lean)); if (b.floor != null && u > .5) p.floor = b.floor; }; };

/** 置いてあるサイコロを拾って投げる動き。x 秒の時の姿を g に写す関数を返す(lift 秒で拾って放し、その後は計算どおり)。at = 計算の原点の場所、s = サイコロの大きさ */
export function toss(g, S, k, { at, s = 1, lift = .3, up = 5 }) {
  const A = S.f[0][k], B = S.f[1][k], p0 = g.position.clone().sub(at).divideScalar(s), q0 = g.quaternion.clone(), p1 = V(...A.p), v1 = V(...B.p).sub(p1).divideScalar(D.STEP), qa = Q(A.q), qb = Q(B.q), dq = qb.clone().multiply(qa.clone().invert()), an = 2 * Math.acos(Math.min(1, Math.abs(dq.w))) * Math.sign(dq.w || 1), ax = V(dq.x, dq.y, dq.z).normalize(), w = (ax.lengthSq() ? an : 0) / D.STEP, t = new THREE.Quaternion(), o = V(0, 0, 0), v0 = V(0, up, 0);
  return (x) => { if (x >= lift) { const r = D.pose(S, k, x - lift); o.set(...r.p); g.quaternion.set(...r.q); } else { const u = x / lift, u2 = u * u, u3 = u2 * u; o.copy(p0).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(v0, (u3 - 2 * u2 + u) * lift).addScaledVector(p1, -2 * u3 + 3 * u2).addScaledVector(v1, (u3 - u2) * lift); t.setFromAxisAngle(ax, w * (x - lift)).multiply(qa); g.quaternion.slerpQuaternions(q0, t, Math.min(1, u * 1.6)); } g.position.copy(o).multiplyScalar(s).add(at); };
}
export { D as sim };
/** 駒の中から、ふたの部品を探す */
export const lidOf = (g) => { let l = null; g.traverse((o) => { if (o.userData.lid) l = o.userData.lid; }); return l; };
