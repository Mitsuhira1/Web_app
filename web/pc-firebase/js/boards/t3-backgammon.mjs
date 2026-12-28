/* バックギャモンの場面: 革のケースの中に、フェルトの盤・厚い駒・本物の形のサイコロ。1 ポイントの幅 = 1、フェルトの面が y = 0。
 * 駒は 1 段に 5 枚まで。6 枚目からは、実物と同じように上へ積む(枠や隣の駒に重ならない)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V } = T;
const { pair } = window.BOARDKIT;
const BW = 1.16, ZH = 5.2, XF = 6 + BW / 2, DV = .36, TW = 1.34, WH = .44, R = .445, H = .22, LEN = 4.55, TY = -.7, XT = XF + DV + TW / 2, XC = (DV + TW) / 2; // XC = ケースの真ん中
const X = (i) => { const c = i >= 12 ? i - 12 : 11 - i; return c < 6 ? -XF + c + .5 : BW / 2 + (c - 6) + .5; }, top = (i) => i >= 12;
const CAP = [5, 4, 3, 2, 1], layer = (k, cap = CAP) => { let l = 0; while (l < cap.length - 1 && k >= cap[l]) k -= cap[l++]; return [l, k]; };
const pileAt = (i, k) => { const [l, j] = layer(k), z = ZH - R - .03 - (j + l / 2) * .9; return V(X(i), l * (H + .004), top(i) ? -z : z); };
const barAt = (side, k) => { const [l, j] = layer(k, [4, 3, 2, 1, 5]), z = .98 + (j + l / 2) * .9; return V(0, WH + l * (H + .004), side ? -z : z); };
// far = 奥の溝。立てた駒の上が奥の枠に重なって見えないように、手前へ寄せる
const offAt = (side, k, far) => V(XT, R + .01, (side ? -1 : 1) * (ZH - (far ? 1.02 : .28) - k * (H + .008)));
const QE = new THREE.Quaternion().setFromAxisAngle(T.X, Math.PI / 2);
let CG = null, CM = null, DG = null, PG = null, DM = null;
// ---- サイコロ
const DS = .74, HF = DS / 2, FACE = { 1: [T.X, 0], 6: [T.X, Math.PI], 2: [T.X, -Math.PI / 2], 5: [T.X, Math.PI / 2], 3: [T.Z, Math.PI / 2], 4: [T.Z, -Math.PI / 2] };
const PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const faceQ = (v) => new THREE.Quaternion().setFromAxisAngle(FACE[v][0], FACE[v][1]);
function dieGeo() { const n = 14, g = new THREE.BoxGeometry(DS, DS, DS, n, n, n), p = g.attributes.position, nn = g.attributes.normal, r = .13, a = V(0, 0, 0), b = V(0, 0, 0); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.copy(a).clampScalar(-(HF - r), HF - r); a.sub(b).normalize(); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z); nn.setXYZ(i, a.x, a.y, a.z); } return g; }
function pipGeo() { const red = [], ink = []; for (const v of [1, 2, 3, 4, 5, 6]) { const q = faceQ(v).invert(); for (const [x, z] of PIP[v]) { const c = new THREE.CircleGeometry(v === 1 ? .125 : .072, 22); c.rotateX(-Math.PI / 2); c.translate(x * .19, HF + .002, z * .19); c.applyQuaternion(q); (v === 1 ? red : ink).push(c); } } return [T.merge(red), T.merge(ink)]; }
function die() { const g = new THREE.Group(); T.mesh(DG, DM.body, { parent: g }); T.mesh(PG[0], DM.red, { parent: g, cast: false }); T.mesh(PG[1], DM.ink, { parent: g, cast: false }); return g; }
const dim = (p, on) => { const m = p.g.children, w = on ? DM.off : DM; m[0].material = w.body; m[1].material = w.red; m[2].material = w.ink; };
const support = (q) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements; return (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9])) * (HF - .13) + .13; };
const triShape = (k = .47, len = LEN) => { const s = new THREE.Shape(); s.moveTo(-k, 0); s.lineTo(k, 0); s.lineTo(.035, len); s.lineTo(-.035, len); s.closePath(); return s; };
let TG = null; const tri = (i, color, op) => { if (!TG) { TG = new THREE.ShapeGeometry(triShape()); TG.rotateX(-Math.PI / 2); TG.userData.keep = 1; } const m = new THREE.Mesh(TG, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.position.set(X(i), .012, top(i) ? -ZH : ZH); if (top(i)) m.rotation.y = Math.PI; m.renderOrder = 4; const g = new THREE.Group(); g.add(m); return g; };

const def = {
  name: 'backgammon', ink: ['#fff4e2', '#e2cdb6'], bg: '#4e352a', light: { at: [-6.4, 12.5, -5.4], key: 2.45, color: '#fff3df', fill: .56, sky: '#fff8ec', ground: '#8a6a50', env: .46, span: 12, soft: 2.4 },
  need() { T.tex('walnut'); for (const n of ['leather', 'felt', 'cloth']) T.tex(n); for (const n of ['leather-n', 'felt-n']) T.tex(n, { color: false }); },
  build(sc) {
    P.darkTable(sc, TY, { color: '#a07a63', s: 1.3 });
    const lea = (color) => T.phy({ map: T.tex('leather', { rep: [.4, .4] }), normalMap: T.tex('leather-n', { color: false, rep: [.4, .4] }), normalScale: new THREE.Vector2(.55, .55), color, roughness: .52, clearcoat: .18, clearcoatRoughness: .45 }), red = lea('#a3372a'), inside = lea('#8a2c22');
    const f = 1 / 3, felt = (c) => T.std({ map: T.tex('felt', { rep: [f * 13, f * 10] }), normalMap: T.tex('felt-n', { color: false, rep: [f * 13, f * 10] }), normalScale: new THREE.Vector2(.25, .25), color: c, roughness: .95, envMapIntensity: .4 });
    for (const s of [-1, 1]) sc.add(T.mesh(T.flat(6.04, ZH * 2 + .04), felt('#2f7a55'), { cast: false, at: [s * (BW / 2 + 3), 0, 0] })); sc.add(T.mesh(T.flat(TW + .04, ZH * 2 + .04), felt('#235c40'), { cast: false, at: [XT, 0, 0] }));
    sc.add(T.drawn(13.2, ZH * 2, 96, (g) => { for (let i = 0; i < 24; i++) { const x = X(i), s = top(i) ? -1 : 1, z = s * ZH, on = (i % 2 === 1); g.beginPath(); g.moveTo(x - .47, z); g.lineTo(x + .47, z); g.lineTo(x + .035, z - s * LEN); g.lineTo(x - .035, z - s * LEN); g.closePath(); g.fillStyle = on ? '#a23a2c' : '#efe1bf'; g.fill(); g.lineWidth = .03; g.strokeStyle = on ? '#6f2219' : '#b99a5e'; g.stroke(); } }, { mat: (t) => T.std({ map: t, transparent: true, roughness: .72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) })).position.y = .003;
    // ケースの縁・真ん中のバー・駒を上げる箱の仕切り
    const W = XF * 2 + DV + TW, rim = [[0, -.02], [0, WH - .06, 1], [.02, WH - .015], [.07, WH], [.52, WH], [.66, WH - .04], [.74, WH - .16], [.76, WH - .3], [.76, TY + .1], [.72, TY]];
    const fr = T.mesh(P.moulding(W, ZH * 2, rim, { r0: .06, r1: .62, seg: 12, uvs: 1 }), red); fr.position.x = XC; sc.add(fr);
    const wall = (w, d, x, z, h) => sc.add(T.mesh(T.slab(T.rectPts(w, d), .05, -.02, h, .05), inside, { at: [x, 0, z] })); wall(BW, ZH * 2 + .02, 0, 0, WH - .012); wall(DV, ZH * 2 + .02, XF + DV / 2, 0, WH - .012); wall(TW + .02, .6, XT, 0, WH - .02);
    // 縫い目(生成りの糸)
    const pts = []; const run = (w, d, r, cx) => { const q = T.rounded(T.rectPts(w, d), r, 10); let acc = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; acc < l; acc += .27) pts.push([a[0] + (b[0] - a[0]) * acc / l + cx, a[1] + (b[1] - a[1]) * acc / l, Math.atan2(-(b[1] - a[1]), b[0] - a[0])]); acc -= l; } }; run(W + .24, ZH * 2 + .24, .14, XC); run(W + .98, ZH * 2 + .98, .5, XC);
    const st = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.018, .14, 3, 6).rotateZ(Math.PI / 2), T.std({ color: '#e9d6ab', roughness: .8 }), pts.length), o = new THREE.Object3D(); pts.forEach(([x, z, a], i) => { o.position.set(x, WH - (Math.abs(z) > ZH + .4 || Math.abs(x - XC) > W / 2 + .4 ? .004 : -.002), z); o.rotation.set(0, a, 0); o.updateMatrix(); st.setMatrixAt(i, o.matrix); }); st.receiveShadow = true; sc.add(st);
    // バーの金具(ちょうつがい)
    const br = P.gold(); for (const z of [-ZH + .62, ZH - .62]) { sc.add(T.mesh(T.slab(T.rectPts(.62, .5), .05, WH - .012, WH + .012, .01), br, { at: [0, 0, z] })); const c = new THREE.CylinderGeometry(.052, .052, .5, 16); c.rotateX(Math.PI / 2); sc.add(T.mesh(c, br, { at: [0, WH + .03, z] })); for (const a of [-1, 1]) for (const b of [-1, 1]) sc.add(T.mesh(new THREE.SphereGeometry(.032, 10, 8), br, { at: [a * .2, WH + .008, z + b * .15] })); }
    CG = P.discGeo(R, H, { groove: [.80, .42], b: .05, dish: .02 }); CM = [T.phy({ color: '#f3ead5', roughness: .3, clearcoat: .45, clearcoatRoughness: .18 }), T.phy({ color: '#2b2322', roughness: .3, clearcoat: .45, clearcoatRoughness: .2 })];
    DG = dieGeo(); PG = pipGeo(); const dm = (b, r, k) => ({ body: T.phy({ color: b, roughness: .22, clearcoat: .6, clearcoatRoughness: .12 }), red: T.std({ color: r, roughness: .4 }), ink: T.std({ color: k, roughness: .4 }) }); DM = dm('#fbf7ec', '#cf2a1e', '#1c1a1a'); DM.off = dm('#a59c87', '#8d4a40', '#6a6355');
  },
  view({ port }) { const w = (XF * 2 + DV + TW) / 2 + .78, d = ZH + .78, p = []; for (const x of [XC - w, XC + w]) for (const z of [-d, d]) p.push([x, WH, z], [x, TY, z]); if (port) return { pitch: 1.24, yaw: Math.PI / 2, fov: 19, pts: p, pad: [.004, .01, .004, .01], key: 'v' }; return { pitch: 1.12, fov: 17, pts: p, pad: [.0, .008, .008, .008], key: 'h' }; },
  cell(ray, t, on, cx, cy) { let p = on(cx, cy, HF); if (p && t.ready && t.ready.length && Math.abs(p.z) < .85 && Math.abs(p.x - (t.side ? -1 : 1) * (BW / 2 + 3)) < 1.35) return 'roll1'; p = on(cx, cy, WH); if (p && Math.abs(p.z) < ZH + .1 && Math.abs(p.x) < BW / 2) return 'p24'; p = on(cx, cy, .08); if (!p || Math.abs(p.z) > ZH + .2) return null; if (p.x > XF + DV - .1 && p.x < XT + TW / 2 + .2) return 'off1'; const ax = Math.abs(p.x) - BW / 2; if (ax < 0 || ax > 6) return null; const c = p.x < 0 ? 5 - Math.floor(ax) : 6 + Math.floor(ax); return 'p' + (p.z > 0 ? 11 - Math.min(11, c) : 12 + Math.min(11, c)); },
  hover(k, t) { if (k === 'roll1') { const g = new THREE.Group(); for (const p of t.ready || []) g.add(T.mark('hover', V(p.g.position.x, .014, p.g.position.z), { w: .98, d: .98 })); return g; } if (k === 'off1') return T.mark('hover', V(XT, .03, t.off * (ZH - 2.45)), { w: TW, d: 4.7 }); const i = +k.slice(1), b = t.b; if (i === 24) { const n = b.bar[t.side]; return n ? T.mark('hover', barAt(t.side, n - 1).add(V(0, .01, 0)), { w: 1, d: 1 }) : null; } const n = Math.abs(b.points[i]), own = b.points[i] * (t.side ? -1 : 1) > 0, to = t.tg.has(i); return T.mark('hover', pileAt(i, to ? (own ? n : 0) : Math.max(0, n - 1)).add(V(0, .012, 0)), { w: 1.0, d: 1.0 }); },
  cancel(t) { t.A.sel = null; t.A.redraw(); },
};
const restOf = (seat, k, n, seed) => { const cx = (seat ? -1 : 1) * (BW / 2 + 3); return { p: V(cx + (k - (n - 1) / 2) * 1.12 + (T.rnd(seed + k) - .5) * .14, HF, (T.rnd(seed + k + 7) - .5) * .26), yaw: (T.rnd(seed + k + 3) - .5) * .9 }; };
const diePose = (seat, k, n, v, seed) => { const r = restOf(seat, k, n, seed); return { p: r.p, q: T.yaw(r.yaw).multiply(faceQ(v)), floor: 0 }; };
/** 投げる: 手前(相手は奥)から入り、弾みながら転がって、出た目で止まる */
function throwDie(t, p, seat, k, n, v, seed, at, sp) {
  const s = seat ? -1 : 1, end = diePose(seat, k, n, v, seed), a = V(end.p.x + (T.rnd(seed + k + 21) - .5) * 1.4 - s * .8, 2.3, s * (ZH + 2.2)), ax = V(-s, (T.rnd(seed + k + 5) - .5) * .5, (T.rnd(seed + k + 11) - .5) * .9).normalize(), turns = (2.1 + T.rnd(seed + k + 2) * .7) * Math.PI * 2, q = new THREE.Quaternion(), seg = [[0, .34, 2.0, 1], [.34, .62, .95, 0], [.62, .8, .3, 0], [.8, .9, .07, 0]];
  t.go(p, { p: a, q: p.g.quaternion.clone(), floor: 0 }, { at, dur: 150 * sp, hop: .4, ease: 'plain' });
  return t.go(p, end, { dur: (900 + k * 70) * sp, hop: 0, ease: (u, o, f, z) => {
    const h = 1 - Math.pow(1 - Math.min(1, u / .97), 2.1), w = Math.pow(1 - Math.min(1, u / .93), 1.75); q.setFromAxisAngle(ax, turns * w); o.g.quaternion.copy(q).multiply(z.q); o.g.position.lerpVectors(f.p, z.p, h);
    let y = 0; for (const [u0, u1, hh, first] of seg) if (u >= u0 && u < u1) { const e = (u - u0) / (u1 - u0); y = first ? hh * (1 - e * e) : hh * 4 * e * (1 - e); } const zz = Math.abs(o.g.position.z); o.g.position.y = support(o.g.quaternion) + y + .5 * T.ss(.75, 1.5, zz); if (u >= 1) { o.g.position.copy(z.p); o.g.quaternion.copy(z.q); }
  } });
}

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const me = A.mySeat; pair(A, '白(先手)', '#F6F2E8;border:1px solid #B9AC8C', '黒(後手)', '#15151A', [b.off[0], b.off[1]]);
  const human = A.view.human, legal = human ? A.view.legal : [], turn = A.view.toMove, side = t.side = turn === 1 ? 1 : 0, dest = (f, d) => { const to = side === 0 ? (f === 24 ? 24 : f) - d : f === 24 ? d - 1 : f + d; return to < 0 || to > 23 ? -1 : to; };
  const moves = legal.filter((m) => m >= 1000).map((m) => ({ m, from: Math.floor((m - 1000) / 10), die: (m - 1000) % 10 })), sel = A.sel != null && moves.some((x) => x.from === A.sel) ? A.sel : null, froms = new Set(moves.map((x) => x.from)), tgOf = (f) => { const r = new Map(); for (const x of moves) if (x.from === f) r.set(dest(f, x.die), x.m); return r; }, tg = t.tg = sel != null ? tgOf(sel) : new Map(), canRoll = legal.includes(0);
  t.b = b; t.off = side ? -1 : 1;
  const make = (s) => () => { const g = new THREE.Group(); T.mesh(CG, CM[s], { parent: g, at: [0, H / 2, 0] }); return t.piece(g, '', { foot: 1.05, blobOp: .55 }); };
  const wants = (S, sel) => { // S = { points, bar, off }
    const w = new Map(); for (let i = 0; i < 24; i++) { const n = Math.abs(S.points[i]), s = S.points[i] > 0 ? 0 : 1; for (let k = 0; k < n; k++) { const p = pileAt(i, k), l = layer(k)[0]; if (sel === i && k === n - 1) p.y += .42; w.set(`p${i}-${k}`, { key: '' + s, pose: { p, q: T.yaw(i + k), floor: l * H }, cell: k === n - 1 ? 'p' + i : null, make: make(s) }); } }
    for (const s of [0, 1]) { for (let k = 0; k < S.bar[s]; k++) { const p = barAt(s, k); if (sel === 24 && s === side && k === S.bar[s] - 1) p.y += .4; w.set(`b${s}-${k}`, { key: '' + s, pose: { p, q: T.yaw(k), floor: WH + layer(k, [4, 3, 2, 1, 5])[0] * H }, cell: k === S.bar[s] - 1 ? 'p24' : null, make: make(s) }); } for (let k = 0; k < S.off[s]; k++) { const p = offAt(s, k, s !== side && !t.port); w.set(`o${s}-${k}`, { key: '' + s, pose: { p: p.clone().add(V(0, 0, -H / 2)), q: QE, floor: 0 }, cell: null, make: make(s) }); } }
    return w;
  };
  const st = t.state, fresh = st && st.h === A.handle && t.pieces.size > 0, stepd = fresh && A.view.moves === st.mv + 1, moved = stepd && b.last >= 1000, rolled = stepd && b.last === 0, now = performance.now(), sp = A.speed; let landAt = 0, end = 0;
  T.sync(t, wants(b, sel), { fresh, speed: sp, reduce: A.reduce, plan: !moved ? null : (c) => {
    // 1 手: 当てられた駒を先にバーへ、それから動く駒
    const s = st.side, m = [...c.left].find((p) => +p.key === s), hit = [...c.left].find((p) => +p.key !== s); let start = now;
    if (hit) { const slot = c.miss.find(([q]) => q.startsWith('b' + (1 - s))); if (slot) { c.left.delete(hit); const w = c.need(slot[0]); c.adopt(hit, slot[0], w); end = t.go(hit, w.pose, { at: now, dur: 600 * sp, hop: 1.35, ease: 'fly' }); start = now + 200 * sp; A.sfx('WOOD', 560, { volume: .55, rate: .92 }); } }
    const mi = c.miss.find(([, w]) => +w.key === s); if (!m || !mi) return; c.left.delete(m); const w = c.need(mi[0]), far = Math.hypot(m.g.position.x - w.pose.p.x, m.g.position.z - w.pose.p.z), drag = st.dragged; c.adopt(m, mi[0], w);
    landAt = t.go(m, w.pose, { at: start, dur: (drag ? 160 : 330 + far * 26) * sp, hop: drag ? .06 : mi[0][0] === 'o' ? 1.1 : .75 }); end = Math.max(end, landAt);
  } });
  // ---- サイコロ: 白の組は右、黒の組は左に置いたまま
  const vals = fresh ? st.vals.map((v) => v.slice()) : [[3, 4], [5, 2]], who = b.dice.length ? b.turn : b.shown.length ? (rolled ? st.side : 1 - b.turn) : -1, four = b.shown.length === 2 && b.shown[0] === b.shown[1]; if (who >= 0) vals[who] = four ? [b.shown[0], b.shown[0], b.shown[0], b.shown[0]] : b.shown.slice();
  const seeds = fresh ? st.seeds.slice() : [11, 47]; if (rolled) seeds[who] = (A.view.moves * 13 + 5) % 997; if (!fresh || !t.dice) { if (t.dice) for (const l of t.dice) for (const p of l) if (!p.gone) t.drop(p); t.dice = [[], []]; }
  t.ready = [];
  for (const s of [0, 1]) {
    const rem = s === b.turn ? b.dice.slice() : [], ready = s === turn && !b.dice.length && !A.view.outcome && !(rolled && s === who); let v = vals[s]; if (ready && v.length === 4) v = vals[s] = v.slice(0, 2); const L = t.dice[s];
    while (L.length > v.length) t.drop(L.pop()); while (L.length < v.length) { const p = t.piece(die(), 'die', { foot: 1.0, blobOp: .5 }); p.rest = HF; L.push(p); t.put(p, diePose(s, L.length - 1, v.length, v[L.length - 1], seeds[s])); }
    L.forEach((p, k) => {
      const pose = diePose(s, k, v.length, v[k], seeds[s]); p.home = pose; const j = rem.indexOf(v[k]), live = j >= 0; if (live) rem.splice(j, 1);
      if (rolled && s === who && !A.reduce) { dim(p, false); landAt = Math.max(landAt, throwDie(t, p, s, k, v.length, v[k], seeds[s], now + k * 45 * sp, sp)); } else { if (!p.segs.length) t.put(p, pose); dim(p, !live && !ready); }
      p.cell = ready && canRoll ? 'roll1' : null; if (ready && canRoll) t.ready.push(p);
    });
  }
  if (moved && !A.reduce) { A.anim((end - now) / sp + 40); A.land(Math.max(0, (landAt - now) / sp - 20)); } if (rolled) { A.land(0); if (!A.reduce) { end = landAt; A.anim((end - now) / sp + 120); if (!b.dice.length) A.later((end - now) / sp, () => { for (const p of t.dice[who]) if (!p.gone) dim(p, true); T.dirty(); }); } }
  t.state = { h: A.handle, mv: A.view.moves, side, vals, seeds, dragged: false };
  // ---- 印
  const marksFor = (f) => { const M = [], m = f != null ? tgOf(f) : new Map(); for (const i of m.keys()) { if (i < 0) { const k = T.mark('can', V(XT, .02, t.off * (ZH - 2.45)), { w: TW, d: 4.7, op: .5 }); M.push(k); } else { const g = tri(i, '#35d2ef', .62); g.userData.mark = 'can'; M.push(g); } } if (f != null) { const n = f === 24 ? b.bar[side] : Math.abs(b.points[f]); M.push(T.mark('sel', (f === 24 ? barAt(side, n - 1) : pileAt(f, n - 1)).add(V(0, .012, 0)), { shape: 'spot', r: .56 })); } return M; };
  const M = marksFor(sel); if (sel == null && human && A.hints) for (const f of froms) { const n = f === 24 ? b.bar[side] : Math.abs(b.points[f]); if (n) M.push(T.mark('able', (f === 24 ? barAt(side, n - 1) : pileAt(f, n - 1)).add(V(0, .012, 0)), { shape: 'spot', r: .535, color: '#4fdcf3', op: .95 })); }
  for (const p of t.ready) M.push(T.mark('able', V(p.home.p.x, .012, p.home.p.z), { shape: 'spot', r: .62, color: '#4fdcf3', op: .5 }));
  t.setMarks(M, (moved || rolled) && !A.reduce ? end : 0);
  // ---- 押す所
  let html = ''; for (let i = 0; i < 24; i++) html += T.hit(`data-p="${i}"`, [X(i), 0, (top(i) ? -1 : 1) * (ZH - LEN / 2), 1, LEN], human && (froms.has(i) || tg.has(i)), 'ポイント' + (i + 1));
  html += T.hit('data-p="24"', [0, WH, 0, BW, ZH * 2], human && froms.has(24), 'バー') + T.hit('data-off="1"', [XT, .2, t.off * (ZH - 2.45), TW, 4.8], human && tg.has(-1), '上がり') + T.hit('data-roll="1"', [(side ? -1 : 1) * (BW / 2 + 3), 0, 0, 2.4, 1.2, .6], canRoll, 'サイコロを振る');
  const tap = (to) => { if (to != null && sel != null && tg.has(to)) { A.sel = null; A.play(tg.get(to)); return true; } return false; }, code = (k) => (k === 'off1' ? -1 : +k.slice(1));
  const drag = human && moves.length ? { lift: .5, can: (k) => k[0] === 'p' && froms.has(code(k)), ok: (k, to) => to !== 'roll1' && tgOf(code(k)).has(code(to)), start: (k) => { A.sel = code(k); t.setMarks(marksFor(code(k))); t.tg = tgOf(code(k)); }, cellAt: (p) => def.cell(null, t, () => V(p.x, 0, p.z)), drop: (k, to) => { const m = tgOf(code(k)).get(code(to)); if (m == null) return false; t.state.dragged = true; A.sel = null; A.play(m); return true; }, cancel: () => { A.sel = null; A.redraw(); } } : null;
  T.board(t, A, html, (e) => { if (!human) return; if (e.roll != null) { if (canRoll) A.play(0); return; } if (tap(e.off != null ? -1 : e.p != null ? +e.p : null)) return; if (e.p != null) { const i = +e.p; A.sel = froms.has(i) && sel !== i ? i : null; A.redraw(); } }, { drag });
  A.acts([{ label: 'サイコロを振る', move: 0, enabled: canRoll }]); return true;
}
export const defs = () => [def];
