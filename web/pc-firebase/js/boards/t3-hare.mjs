/* ウサギと猟犬の場面(2026-12-29): くるみの机に、浅いくぼみのある明るい木の盤。線は濃い木の象嵌、四隅は焼き印の足あと。
 * 駒は木彫りの猟犬 3 匹と白いウサギ。猟犬は小走りで進み、ウサギはしゃがんでから跳ねる。動いた後は、猟犬がみんなウサギの方を向く。
 * 長さの単位 = 横のとなりの点との間。盤の上の面が y = 0。盤は手前へ傾けて見るので、その分だけ奥行きを長くしてある(画面での大きさは平面の盤と同じ)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T, RZ = 1.02, W = 5.33, D = 3.5, TB = -.34, HOLE = .29, DEEP = .05, YY = [1, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1], XX = [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4];
const pos = (i, y = 0) => V(XX[i] - 2, y, (YY[i] - 1) * RZ);
const EDGE = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [1, 5], [3, 5], [4, 5], [5, 6], [4, 7], [5, 8], [6, 9], [5, 7], [5, 9], [7, 8], [8, 9], [7, 10], [8, 10], [9, 10]];

/** 盤の面: 点のまわりは四角の板に円い穴(1 枚の面に穴を多くあけると欠けるので、分けて張る) */
function faces() {
  const up = (g) => { g.rotateX(-Math.PI / 2); return g; }, full = [], sh = (hole) => { const s = new THREE.Shape(T.rectPts(1, RZ).map(([x, z]) => new THREE.Vector2(x, z))); if (hole) { const h = new THREE.Path(); h.absarc(0, 0, HOLE + .035, 0, Math.PI * 2, true); s.holes.push(h); } return up(new THREE.ShapeGeometry(s, 40)); }, a = sh(true), b = sh(false);
  for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) { const g = (XX.some((x, i) => x === c && YY[i] === r) ? a : b).clone(); g.translate(c - 2, 0, (r - 1) * RZ); full.push(g); }
  const pit = T.lathe([[0, -DEEP], [HOLE - .05, -DEEP], [HOLE - .025, -DEEP + .004], [HOLE - .008, -DEEP + .018], [HOLE, -.014], [HOLE + .012, -.004], [HOLE + .035, 0]].reverse(), 48), pits = XX.map((_, i) => { const g = pit.clone(), p = pos(i); g.translate(p.x, 0, p.z); return g; });
  const wood = (g) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .17 + .5, p.getZ(i) * .17 + .4); return g; }; return [wood(T.merge(full)), wood(T.merge(pits))];
}
/** 線の象嵌と、四隅の焼き印(左 = 猟犬の足あと、右 = ウサギの足あと) */
function paint() {
  return T.drawn(W, D, 210, (g) => {
    g.lineCap = 'butt'; const seg = (c, w, o) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const [a, b] of EDGE) { const p = pos(a), q = pos(b); g.moveTo(p.x + o, p.z + o); g.lineTo(q.x + o, q.z + o); } g.stroke(); }; seg('rgba(255,244,216,.6)', .062, .012); seg('#5a3420', .056, 0); seg('rgba(122,74,44,.55)', .02, -.008);
    const box = (k, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.roundRect(-W / 2 + k, -D / 2 + k, W - 2 * k, D - 2 * k, .1); g.stroke(); }; box(.105, .03, '#5a3420'); box(.15, .01, 'rgba(90,52,32,.75)');
    // 焼き印: ふちが少し濃い
    const el = (x, y, a, b, r) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); g.stroke(); }; g.fillStyle = 'rgba(96,54,28,.62)'; g.strokeStyle = 'rgba(66,34,16,.8)'; g.lineWidth = .008;
    const dog = (x, y, r, s) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); el(0, .055, .072, .056, 0); el(-.083, -.022, .026, .037, -.45); el(-.032, -.078, .026, .04, -.12); el(.032, -.078, .026, .04, .12); el(.083, -.022, .026, .037, .45); g.restore(); };
    const rab = (x, y, r, s) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); el(-.055, -.085, .03, .088, -.06); el(.055, -.085, .03, .088, .06); el(-.012, .07, .024, .033, 0); el(.016, .16, .024, .033, 0); g.restore(); };
    const R = Math.PI / 2; for (const s of [-1, 1]) { dog(-2.2, s * 1.18, R, 1); dog(-1.9, s * 1.38, R, 1); dog(-2.23, s * .74, R, 1); rab(2.02, s * 1.32, -R, 1); rab(2.2, s * .82, -R, 1); }
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (let i = 0; i < 11; i++) { const p = pos(i); g.beginPath(); g.arc(p.x, p.z, HOLE + .03, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#5a3420'; g.lineWidth = .026; for (let i = 0; i < 11; i++) { const p = pos(i); g.beginPath(); g.arc(p.x, p.z, HOLE + .045, 0, 7); g.stroke(); }
  });
}
// ------------------------------------------------------------ 駒
const ball = (r, s, at, rot) => { const g = new THREE.SphereGeometry(r, 28, 20); g.scale(...s); if (rot) { g.rotateX(rot[0]); g.rotateZ(rot[2] || 0); g.rotateY(rot[1] || 0); } g.translate(...at); return g; };
let KIT = null;
function kit() {
  if (KIT) return KIT; const lac = (c, r = .34, k = .45) => T.phy({ color: c, roughness: r, clearcoat: k, clearcoatRoughness: .22 }), m = { dog: lac('#2c2522'), tan: lac('#b97a40', .42, .3), red: lac('#b8322a', .4, .4), ink: lac('#0d0b0b', .16, .8), white: lac('#f4ede0', .4, .35), pink: lac('#e2a49b', .5, .2), eye: lac('#fbf6ea', .3, .5) }, all = (l) => T.merge(l);
  // 猟犬: おすわりの形。胸・足先・鼻先・眉が茶色、垂れ耳、赤い首輪
  const body = T.lathe(T.curve([[0, 0], [.205, 0, 'c'], [.232, .018], [.238, .07], [.222, .2], [.176, .33], [.13, .43], [.1, .5], [0, .52]], 6), 40), dogB = { dog: all([body, ball(.075, [1, .8, 1.35], [-.15, .06, .13]), ball(.075, [1, .8, 1.35], [.15, .06, .13]), ball(.034, [1, 1, 3.1], [0, .13, -.27], [-.75, 0, 0])]), tan: all([ball(.12, [.86, 1.5, .55], [0, .27, .135], [-.32, 0, 0]), ball(.05, [1, .72, 1.45], [-.078, .036, .235]), ball(.05, [1, .72, 1.45], [.078, .036, .235])]) }, col = new THREE.TorusGeometry(.128, .026, 12, 36); col.rotateX(Math.PI / 2 - .12); col.translate(0, .43, .004); dogB.red = col;
  const dogH = { dog: all([ball(.172, [1, .94, 1.02], [0, .075, 0])]), tan: all([ball(.094, [.92, .74, 1.3], [0, .035, .165]), ball(.024, [1.15, .8, .8], [-.062, .182, .122]), ball(.024, [1.15, .8, .8], [.062, .182, .122])]), eye: all([ball(.034, [1, 1.1, .7], [-.068, .125, .142]), ball(.034, [1, 1.1, .7], [.068, .125, .142])]), ink: all([ball(.036, [1.2, .85, .9], [0, .072, .282]), ball(.021, [1, 1.1, .8], [-.066, .128, .163]), ball(.021, [1, 1.1, .8], [.066, .128, .163])]) }, dogE = { dog: ball(.1, [.42, 1.28, .82], [.022, -.1, .01], [0, 0, .16]) };
  // ウサギ: 丸い体、長い耳、しっぽ
  const hb = T.lathe(T.curve([[0, 0], [.2, 0, 'c'], [.228, .02], [.238, .09], [.218, .22], [.16, .33], [.1, .39], [0, .41]], 6), 40), harB = { white: all([hb, ball(.082, [1, .78, 1.5], [-.15, .06, .13]), ball(.082, [1, .78, 1.5], [.15, .06, .13]), ball(.046, [1, .8, 1.2], [-.062, .13, .2]), ball(.046, [1, .8, 1.2], [.062, .13, .2]), ball(.078, [1, 1, 1], [0, .13, -.245])]) };
  const harH = { white: all([ball(.182, [1, .92, 1], [0, .08, 0]), ball(.06, [1.35, .85, .9], [0, .035, .142])]), pink: ball(.022, [1.3, .85, .9], [0, .07, .196]), ink: all([ball(.027, [1, 1.25, .8], [-.082, .122, .142]), ball(.027, [1, 1.25, .8], [.082, .122, .142])]) }, harE = { white: ball(.1, [.6, 2.05, .34], [0, .19, 0]), pink: ball(.1, [.36, 1.6, .2], [0, .19, .022]) };
  return KIT = { m, dog: { b: dogB, h: dogH, e: dogE, hy: .5, tilt: -.36, ear: [.142, .15, -.01], er: [0, .42] }, hare: { b: harB, h: harH, e: harE, hy: .375, tilt: -.3, ear: [.074, .2, -.03], er: [-.2, .2] } };
}
function figure(kind) {
  const K = kit(), k = K[kind], put = (g, set) => { for (const n in set) g.add(T.mesh(set[n], K.m[n])); return g; }, g = new THREE.Group(), body = put(new THREE.Group(), k.b), neck = new THREE.Group(), head = put(new THREE.Group(), k.h), ears = [-1, 1].map((s) => { const e = put(new THREE.Group(), k.e); e.position.set(k.ear[0] * s, k.ear[1], k.ear[2]); if (kind === 'dog' && s < 0) e.scale.x = -1; head.add(e); return e; });
  neck.position.y = k.hy; head.rotation.x = k.tilt; neck.add(head); body.add(neck); g.add(body); g.userData.f = { kind, k, body, neck, head, ears, look: 0, bow: 0, droop: 0 }; ear(g.userData.f, 0); return g;
}
/** 耳: up = 後ろへなびく(0〜1)、droop = しょげて垂れる(0〜1) */
function ear(f, back, droop = f.droop, tw = 0) { f.ears.forEach((e, i) => { const s = i ? 1 : -1; if (f.kind === 'hare') e.rotation.set(f.k.er[0] - back * 1.05 - droop * .35 + (i ? tw : 0), 0, -s * (f.k.er[1] + droop * 1.35)); else e.rotation.set(back * .5, 0, s * (f.k.er[1] * .35 + back * .75 - droop * .12)); }); }
const def = {
  name: 'hare', ink: ['#f6ead6', '#d8c3a4'], bg: '#5a3b2b', light: { at: [-4.2, 9, -3.4], key: 2.3, color: '#fff3df', fill: .58, sky: '#fdfaf0', ground: '#7a5a44', env: .42, span: 5.2, soft: 3 },
  need() { T.tex('kaya'); T.tex('walnut'); },
  build(sc) {
    P.darkTable(sc, TB, { s: .72 });
    const [face, pits] = faces(), wood = { map: T.tex('kaya'), color: '#f3e2c4', roughness: .44, clearcoat: .25, clearcoatRoughness: .3 }; sc.add(T.mesh(face, T.phy(wood))); sc.add(T.mesh(pits, T.phy(Object.assign({}, wood, { color: '#cdb28c', roughness: .55, clearcoat: .1 }))));
    // まわりの板: 縁を丸く、下を少しすぼめる
    const e = T.rounded(T.rectPts(W, D), .17, 8), b = .07, ring = [{ y: TB, d: .1 }, { y: TB + .05, d: .06, a: -.6 }, { y: TB + .11, d: 0 }, ...[0, .25, .5, .75, 1].map((t) => ({ y: -b + Math.sin(t * Math.PI / 2) * b, d: b - Math.cos(t * Math.PI / 2) * b, a: t * Math.PI / 2 }))]; sc.add(T.mesh(T.loft(e, ring, { uvs: .17, hole: [T.rectPts(5, RZ * 3)] }), T.phy(Object.assign({}, wood, { map: T.tex('kaya', { off: [.5, .4] }) }))));
    const dc = paint(); dc.position.y = .002; sc.add(dc); kit();
  },
  view({ port }) { const x = W / 2, z = D / 2; return { pitch: 1.0, fov: 16, pts: [[-x, 0, -z], [x, 0, -z], [-x, 0, z], [x, 0, z], [-x, TB, z], [x, TB, z]], pad: port ? [.05, .004, .01, .004] : [.01, .012, .01, .012], key: String(port) }; },
  cell(ray, t, on, cx, cy) { const near = (y, r, ok) => { const p = on(cx, cy, y); let b = null, bd = r; if (p) for (let i = 0; i < 11; i++) { if (!ok(i)) continue; const q = pos(i), d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; b = i; } } return b; }, B = t.state ? t.state.b : []; let i = near(.42, .25, (k) => B[k]); if (i == null) i = near(0, .48, () => true); return i == null ? null : 'i' + i; },
  hover(k) { return T.mark('hover', pos(+k.slice(1), .012), { shape: 'spot', r: .4 }); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
};
const FACE = [`<ellipse cx="-14" cy="0" rx="6" ry="13" fill="#1d1715" transform="rotate(12 -14 0)"/><ellipse cx="14" cy="0" rx="6" ry="13" fill="#1d1715" transform="rotate(-12 14 0)"/><circle cx="0" cy="-3" r="14.500" fill="#352c28"/><ellipse cx="0" cy="6" rx="8" ry="6.500" fill="#b97a40"/><ellipse cx="0" cy="2.500" rx="3.600" ry="2.500" fill="#0d0b0b"/><circle cx="-6" cy="-5" r="2.600" fill="#fbf6ea"/><circle cx="6" cy="-5" r="2.600" fill="#fbf6ea"/><circle cx="-5.700" cy="-4.800" r="1.500" fill="#0d0b0b"/><circle cx="5.700" cy="-4.800" r="1.500" fill="#0d0b0b"/>`,
  `<g stroke="#b9ad97" stroke-width="1"><ellipse cx="-6" cy="-16" rx="4.600" ry="12" fill="#f7f2e7" transform="rotate(-10 -6 -16)"/><ellipse cx="6" cy="-16" rx="4.600" ry="12" fill="#f7f2e7" transform="rotate(10 6 -16)"/><circle cx="0" cy="3" r="14" fill="#f7f2e7"/></g><ellipse cx="-6.400" cy="-15" rx="2" ry="8" fill="#e2a49b" transform="rotate(-10 -6 -16)"/><ellipse cx="6.400" cy="-15" rx="2" ry="8" fill="#e2a49b" transform="rotate(10 6 -16)"/><circle cx="-5.400" cy="1" r="1.900" fill="#15151a"/><circle cx="5.400" cy="1" r="1.900" fill="#15151a"/><ellipse cx="0" cy="5.500" rx="2.200" ry="1.500" fill="#d98f86"/>`];
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const out = A.view.outcome, esc = window.esc || ((s) => s);
  A.strip([0, 1].map((s) => `<div class="pl${A.view.toMove === s && !out ? ' turn' : ''}"><span class="dot pic"><svg viewBox="-24 -30 48 50">${FACE[s]}</svg></span><span class="who"><span class="nm">${esc(A.name(s))}</span><span class="nt">${s === 0 ? '猟犬(先手)' : 'ウサギ(後手)'}</span></span></div>`).join(''));
  const human = A.view.human, legal = human ? A.view.legal : [], sel = human && A.sel != null ? A.sel : null, mv = new Set(legal.map((m) => Math.floor(m / 11))), to = (f) => legal.filter((m) => Math.floor(m / 11) === f).map((m) => m % 11);
  const st = t.state, now = performance.now(), sp = A.speed, lf = b.last >= 0 ? Math.floor(b.last / 11) : -1, lt = b.last >= 0 ? b.last % 11 : -1, fresh = st && st.h === A.handle && t.pieces.size === 4, moved = fresh && lt >= 0 && st.last !== b.last && st.b[lf] && !st.b[lt] && b.board[lt] === st.b[lf]; let end = 0;
  const base = -DEEP, hareAt = b.board.indexOf(2), hounds = b.board.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0), side = (v) => T.yaw(v === 1 ? .5 : -.5), pose = (i, v) => ({ p: pos(i, base + (sel === i ? .13 : 0)), q: side(v), floor: base });
  const w = new Map(); b.board.forEach((v, i) => { if (v) w.set('c' + i, { key: 'm' + v, cell: 'i' + i, pose: pose(i, v), make: () => t.piece(figure(v === 1 ? 'dog' : 'hare'), '', { foot: .6, floor: base }) }); });
  /** 顔を向ける: 相手の方。ただし、いつも顔が見えるように、手前から左右 70 度まで */
  const aim = (i, v) => { const p = pos(i); let q; if (v === 1) q = pos(hareAt); else { q = V(0, 0, 0); let k = 0; for (const h of hounds) { const o = pos(h), g = 1 / (.4 + o.distanceToSquared(p)); q.addScaledVector(o, g); k += g; } q.divideScalar(k || 1); } const a = Math.atan2(q.x - p.x, q.z - p.z), lim = 1.2; return Math.max(-lim, Math.min(lim, a)) - (v === 1 ? .5 : -.5); };
  /** 猟犬: 小走りで 2 歩。ウサギ: しゃがむ → 跳ぶ → 着地でつぶれて戻る */
  const run = (p, a, z, v, o) => {
    const d = z.p.clone().sub(a), f = p.g.userData.f, q0 = z.q, ax = V(d.z, 0, -d.x).normalize(), head = Math.atan2(d.x, d.z) - (v === 1 ? .5 : -.5), h0 = f.neck.rotation.y, q = new THREE.Quaternion(), wr = (x) => Math.atan2(Math.sin(x), Math.cos(x)), h1 = Math.max(-1.7, Math.min(1.7, wr(head)));
    return v === 1 ? t.go(p, z, { at: o.at, dur: 520 * sp, hop: 0, ease: (u, x) => { x.g.visible = true; const k = ss(0, 1, u), s = Math.sin(u * Math.PI * 2), y = Math.abs(s) * .2; x.g.position.set(a.x + d.x * k, a.y + (z.p.y - a.y) * k + y, a.z + d.z * k); x.g.quaternion.setFromAxisAngle(ax, Math.sin(u * Math.PI * 4) * .13 * (1 - u * .3)).multiply(q0); f.neck.rotation.y = h0 + (h1 - h0) * ss(0, .25, u); f.neck.rotation.x = -Math.sin(u * Math.PI * 4) * .1; ear(f, y * 3.6); if (u >= 1) f.neck.rotation.x = 0; } })
      : t.go(p, z, { at: o.at, dur: 600 * sp, hop: 0, ease: (u, x) => { x.g.visible = true; const c = ss(0, .14, u) * (1 - ss(.14, .24, u)), j = Math.max(0, Math.min(1, (u - .17) / .55)), land = u > .72 ? Math.sin((u - .72) / .28 * Math.PI) * (1 - (u - .72) / .28 * .6) : 0, sq = 1 - c * .2 - land * .16 + Math.sin(j * Math.PI) * .09, y = 4 * j * (1 - j) * .72; x.g.position.set(a.x + d.x * j, a.y + (z.p.y - a.y) * j + y, a.z + d.z * j); x.g.quaternion.setFromAxisAngle(ax, (j > 0 && j < 1 ? Math.sin(j * Math.PI * 2) * -.2 : 0)).multiply(q0); f.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); f.neck.rotation.y = h0 + (h1 - h0) * ss(0, .16, u); ear(f, Math.sin(Math.min(1, j * 1.1) * Math.PI) * .9 + c * .35 - land * .3); if (u >= 1) { f.body.scale.setScalar(1); ear(f, 0); } } });
  };
  T.sync(t, w, { fresh, speed: sp * .6, reduce: A.reduce, plan: !moved || A.reduce ? null : (c) => {
    const n = c.need('c' + lt), p = c.take('c' + lf); if (!n || !p) { if (n) c.miss.push(['c' + lt, n]); return; } const v = b.board[lt], a = p.g.position.clone(); c.adopt(p, 'c' + lt, n); const z = { p: pos(lt, base), q: side(v), floor: base };
    if (st.dragged) { end = t.go(p, z, { at: now, dur: 170 * sp, hop: 0 }); A.land(110); } else { end = run(p, a, z, v, { at: now }); A.land(v === 1 ? 470 : 430); if (v === 1) A.sfx('WOOD', 230, { volume: .45, rate: 1.2 }); }
  } });
  const fig = (i) => [...t.pieces.values()].find((p) => p.slot === 'c' + i), all = [...hounds, hareAt].map((i) => [fig(i), i, b.board[i]]).filter((x) => x[0]);
  // 新しい対局: 猟犬は左、ウサギは右から、盤の上へ跳び乗る
  if (!fresh) { t.fxs = []; all.forEach(([p, i, v]) => { const f = p.g.userData.f; f.neck.rotation.set(0, aim(i, v), 0); f.droop = 0; ear(f, 0); }); if (lt < 0 && !A.reduce) all.forEach(([p, i, v], k) => { const z = { p: pos(i, base), q: side(v), floor: base }, s = V(v === 1 ? -3.7 : 3.7, TB, z.p.z), at = now + (v === 1 ? [1, 0, 2][k] * 190 : 620) * sp; p.g.position.copy(s); p.floor = TB; p.g.visible = false; t.ground(p); end = Math.max(end, run(p, s, z, v, { at })); A.sfx('WOOD', (at - now) / sp + (v === 1 ? 470 : 430), { volume: .5, rate: v === 1 ? 1 + k * .04 : 1.25 }); }); }
  // ---- 印
  const M = []; if (lt >= 0 && b.board[lt]) { M.push(T.mark('last', pos(lt, .012), { shape: 'spot', r: .4 })); M.push(T.mark('from', pos(lf, .012 - DEEP), { shape: 'spot', r: .24, op: .3 })); } if (sel != null) M.push(T.mark('sel', pos(sel, .013), { shape: 'spot', r: .4 }));
  const dots = (f) => to(f).flatMap((i) => [T.mark('can', pos(i, .006 - DEEP), { shape: 'spot', r: .065, color: '#2b1e12', op: .92 }), T.mark('can', pos(i, .006 - DEEP), { shape: 'spot', r: .17, ring: true, color: '#2b1e12', op: .5 })]); if (sel != null) M.push(...dots(sel)); // 黒い小さな点と、うすい輪(前からの印)
  // ---- 動いた後: みんなが相手の方を向く。決着: 勝った方が跳ね、負けた方はしょげる
  if (fresh && (moved || st.last !== b.last)) {
    const T0 = Math.max(now, end - 60 * sp), L = []; for (const [p, i, v] of all) { const f = p.g.userData.f, a = aim(i, v), own = p.slot === 'c' + lt; L.push({ f, a, h: null, at: own ? Math.max(now, end) : T0 - (v === 2 ? 0 : 120) * sp, d: 340 * sp, tw: v === 2 && !own }); } t.fxs = L;
    if (out && !A.reduce) {
      const win = out.winner, T1 = T0 + 420 * sp; all.filter((x) => (x[2] === 1) === (win === 0)).forEach(([p, i, v], k) => { const z = { p: pos(i, base), q: side(v), floor: base }, f = p.g.userData.f; for (let n = 0; n < (v === 1 ? 2 : 3); n++) { const at = T1 + (k * 130 + n * 340) * sp, spin = v === 2 && n === 1; end = Math.max(end, t.go(p, z, { at, dur: 330 * sp, hop: 0, ease: (u, x) => { const y = 4 * u * (1 - u) * (v === 1 ? .26 : .44); x.g.position.set(z.p.x, z.p.y + y, z.p.z); x.g.quaternion.copy(T.yaw((spin ? ss(0, 1, u) * Math.PI * 2 : 0) + (v === 1 ? .5 : -.5))); ear(f, v === 2 ? Math.sin(u * Math.PI) * .5 : y * 3); } })); A.sfx('WOOD', (at - now) / sp + 320, { volume: .4, rate: (v === 1 ? 1 : 1.25) + n * .06 }); } });
      t.sad = { at: T1, d: 620 * sp, l: all.filter((x) => (x[2] === 1) !== (win === 0)).map((x) => x[0].g.userData.f) };
    }
  } else if (fresh && A.reduce) all.forEach(([p, i, v]) => { p.g.userData.f.neck.rotation.y = aim(i, v); });
  if (!out || !fresh) { t.sad = null; for (const [p] of all) { const f = p.g.userData.f; if (f.droop) { f.droop = 0; f.neck.rotation.x = 0; ear(f, 0); } } } if (A.reduce) all.forEach(([p, i, v]) => { p.g.userData.f.neck.rotation.set(0, aim(i, v), 0); });
  t.fx = (n) => { let live = false; for (const q of t.fxs || []) { if (q.done) continue; if (n < q.at) { live = true; continue; } if (q.h == null) q.h = q.f.neck.rotation.y; const u = Math.min(1, (n - q.at) / q.d); q.f.neck.rotation.y = q.h + (q.a - q.h) * ss(0, 1, u); if (q.tw) ear(q.f, 0, q.f.droop, Math.sin(u * Math.PI * 3) * .3 * (1 - u)); if (u < 1) live = true; else q.done = true; } const s = t.sad; if (s) { const u = Math.max(0, Math.min(1, (n - s.at) / s.d)), k = ss(0, 1, u); for (const f of s.l) { f.droop = k; f.neck.rotation.x = k * .34; ear(f, 0, k); } if (u < 1) live = true; } return live; };
  t.setMarks(M, moved ? end : 0); if (end > now && !A.reduce) A.anim((end - now) / sp + 20); t.state = { h: A.handle, b: b.board.slice(), last: b.last, dragged: false };
  let html = ''; for (let i = 0; i < 11; i++) { const p = pos(i); html += T.hit(`data-i="${i}"`, [p.x, 0, p.z, .84, .8, b.board[i] ? .3 : 0], human && (mv.has(i) || (sel != null && legal.includes(sel * 11 + i))), b.board[i] === 1 ? '猟犬' : b.board[i] ? 'ウサギ' : '空いた点'); }
  const code = (k) => +k.slice(1), drag = human ? { can: (k) => mv.has(code(k)), ok: (k, o) => legal.includes(code(k) * 11 + code(o)), start: (k) => { const f = code(k); A.sel = f; t.setMarks([...M.filter((m) => !/can|sel/.test(m.userData.mark)), T.mark('sel', pos(f, .013), { shape: 'spot', r: .4 }), ...dots(f)]); }, drop: (k, o) => { t.state.dragged = true; A.sel = null; A.play(code(k) * 11 + code(o)); return true; }, cancel: () => { A.sel = null; A.redraw(); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (sel != null && legal.includes(sel * 11 + i)) { A.sel = null; return A.play(sel * 11 + i); } A.sel = mv.has(i) && sel !== i ? i : null; A.redraw(); }, { drag }); return true;
}
export const defs = () => [def];
