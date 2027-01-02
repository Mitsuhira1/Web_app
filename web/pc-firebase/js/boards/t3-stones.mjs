/* 石を置くゲームの場面: リバーシ・碁・五目ならべ・ナインメンズモリス。盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as H from './t3-hand.mjs';
const { THREE, V } = T;
const { pair } = window.BOARDKIT;
const QX = (a) => new THREE.Quaternion().setFromAxisAngle(T.X, a);
// ------------------------------------------------------------ そろった列(五目ならべ・モリス)。ユーザーが 2026-11-15 に選び、2027-01-02 に「残して」と決めた形: 順にはねる・輪がポンと付く・金の線が伸びる・線の上を光が流れ続ける
const HOP = 1 / 1.3; // はねて下りるまで : 小さくもう一度はねて止まるまで(同じ重さの落ち方なので、2 度目の高さは 1 度目の .3 × .3)
/** その場で真上にはねる。T1 = 初めに盤へ触れるまでの長さ */
function jump(t, p, h, at, T1) { const to = p.home; t.go(p, to, { at, dur: T1 / HOP, ease: (k, z) => { if (k >= 1) return t.pose(z, to); const u = k < HOP ? k / HOP : (k - HOP) / (1 - HOP); z.g.position.set(to.p.x, to.p.y + 4 * u * (1 - u) * h * (k < HOP ? 1 : .09), to.p.z); z.g.quaternion.copy(to.q); } }); }
/** 印を、はねて下りた時に 1 つずつポンと出す。steps = [印, 時刻] */
function reveal(t, steps, now, sp) {
  const D = 190 * sp, show = steps.filter((x) => x[1] + D > now), set = (m, u) => { m.visible = u > 0; m.children[0].scale.setScalar(u >= 1 ? 1 : .74 + .44 * T.ss(0, .5, u) - .18 * T.ss(.5, 1, u)); }; for (const [m] of steps) { m.visible = true; m.userData.late = 0; } if (!show.length) return;
  for (const [m, a] of show) set(m, (now - a) / D); H.every(t, (tn) => { let on = false; for (const [m, a] of show) { const u = (tn - a) / D; set(m, u); if (u < 1) on = true; } return on; });
}
/** 金の線と、その上を流れる光。盤を描き直さないように、画面の上に重ねる(css/board3d.css の .t3wl)。a・b = [x, z]、w = 太さ、wait = 伸び始めるまで(ミリ秒。負 = もう伸びている)、grow = 伸びる長さ、out = 消え始めるまで */
const streak = (a, b, y, w, wait, grow, out = null) => `<div class="t3wl${out == null ? '' : ' out'}" data-l="${[a[0], y, a[1], b[0], b[1], w].map((v) => +v.toFixed(3)).join()}" style="--t:${Math.round(wait)}ms;--g:${Math.round(grow)}ms${out == null ? '' : `;--o:${Math.round(out)}ms`}"><span><i></i></span></div>`;
/** 線を、今のカメラの所へ合わせる */
function lay5(t, root) { for (const e of root.querySelectorAll('.t3wl')) { const [x0, y, z0, x1, z1, w] = e.dataset.l.split(',').map(Number), g = t.region, p = T.toRegion(new THREE.Vector3(x0, y, z0)), q = T.toRegion(new THREE.Vector3(x1, y, z1)), dx = (q[0] - p[0]) * g.w, dy = (q[1] - p[1]) * g.h, h = T.pxAt(new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2)) * w; Object.assign(e.style, { left: (p[0] * 100).toFixed(3) + '%', top: (p[1] * 100).toFixed(3) + '%', width: (Math.hypot(dx, dy) / g.w * 100).toFixed(3) + '%', height: (h / g.h * 100).toFixed(3) + '%', transform: `translateY(-50%) rotate(${Math.atan2(dy, dx).toFixed(4)}rad)` }); } }
const turnXZ = (t, W, H = W) => (i) => { let r = Math.floor(i / W), c = i % W; if (t.flip) { r = H - 1 - r; c = W - 1 - c; } return [c - (W - 1) / 2, r - (H - 1) / 2]; };

// ============================================================ リバーシ
const RT = -.62, SH = .19, SR = .41, BLACK = Q(0), WHITE = QX(Math.PI); function Q(a) { return QX(a); }
const RACKX = 5.86, RACKN = 32, RSTEP = SH + .012;
let revG = null, revM = null;
function revStone() { return T.mesh(revG, revM); }
const rackPose = (t, mine, k) => { const s = mine ? 1 : -1, l = RSTEP * (RACKN - 1); return { p: V(s * RACKX, RT + .16 + SR, s * (l / 2 - k * RSTEP)), q: QX(Math.PI / 2), floor: RT + .16 }; };
const revDef = {
  name: 'reversi', phone: 1536, ink: ['#2b2118', '#463721'], bg: '#e3d8c2', light: { at: [-5.4, 11, -4.8], key: 2.4, color: '#fff5e6', fill: .56, ground: '#b99a6a', env: .44, span: 8.5 },
  need() { T.tex('rosewood');  T.tex('felt'); T.tex('felt-n', { color: false }); },
  build(sc) {
    P.ground(sc, RT, 'linen', '#e3d8c2'); const f = 1 / 3.2;
    const felt = T.mesh(T.flat(8.5, 8.5), T.std({ map: T.tex('felt', { rep: [8.5 * f, 8.5 * f] }), normalMap: T.tex('felt-n', { color: false, rep: [8.5 * f, 8.5 * f] }), normalScale: new THREE.Vector2(.28, .28), color: '#12a350', roughness: .95, envMapIntensity: .4 }), { cast: false }); sc.add(felt);
    sc.add(T.drawn(8.5, 8.5, 110, (g) => { g.strokeStyle = '#06331a'; g.fillStyle = '#06331a'; g.lineWidth = .036; g.beginPath(); for (let i = 0; i <= 8; i++) { g.moveTo(i - 4, -4); g.lineTo(i - 4, 4); g.moveTo(-4, i - 4); g.lineTo(4, i - 4); } g.stroke(); for (const x of [-2, 2]) for (const z of [-2, 2]) { g.beginPath(); g.arc(x, z, .085, 0, 7); g.fill(); } })).position.y = .002;
    const wood = T.phy({ map: T.tex('rosewood'), color: '#a97a68', roughness: .3, clearcoat: .55, clearcoatRoughness: .18 });
    sc.add(T.mesh(P.moulding(8.3, 8.3, [[0, -.05], [.02, .15], [.07, .21], [.15, .235], [.42, .235], [.56, .20], [.66, .10], [.70, -.05], [.70, RT + .06], [.66, RT]], { r0: .12, r1: .62, seg: 14 }), wood));
    // 石の入れ物(左 = 相手、右 = 自分)
    if (!sc.port && !document.querySelector('.play-screen.mp')) { const l = RSTEP * RACKN; for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * RACKX, 0, 0); sc.add(g); T.mesh(P.moulding(SR * 2 + .06, l + .1, [[0, RT + .1], [0, RT + .46], [.02, RT + .50], [.09, RT + .51], [.13, RT + .48], [.14, RT + .42], [.14, RT]], { r0: .04, r1: .16 }), wood, { parent: g }); T.mesh(T.flat(SR * 2 + .1, l + .12), T.std({ color: '#0d5a2e', roughness: .95 }), { parent: g, at: [0, RT + .16, 0] }); } sc.racks = true; }
    const NB = T.sm(5, 3), pr = (sg) => { const h = SH / 2, b = .045, o = [[SR, 0]]; o.push([SR, h - b]); for (let i = 1; i <= NB; i++) { const t = i / NB * Math.PI / 2; o.push([SR - b + Math.cos(t) * b, h - b + Math.sin(t) * b]); } o.push([SR * .8, h + .003], [0, h + .006]); return (sg > 0 ? o : o.slice().reverse()).map(([x, y]) => [x, y * sg]); };
    const a = T.lathe(pr(-1), T.sm(56, 36)), b = T.lathe(pr(1), T.sm(56, 36)); revG = T.merge([a, b]); revG.addGroup(0, a.index.count, 1); revG.addGroup(a.index.count, b.index.count, 0); revM = [T.phy({ fin: 'stone', color: '#1b1c20', roughness: .4, clearcoat: .2, clearcoatRoughness: .3 }), T.phy({ fin: 'stone', color: '#f5f2e9', roughness: .34, clearcoat: .3, clearcoatRoughness: .25 })];
  },
  view({ port, sc }) { const w = 4.86, p = [[-w, .2, -w], [w, .2, -w], [-w, RT, w], [w, RT, w], [-w, .2, w], [w, .2, w]]; if (!sc.racks) return { pitch: 1.2, fov: 20, pts: p, pad: [.008, .012, .008, .012] }; const x = RACKX + .62, l = 3.4; return { pitch: 1.14, fov: 18, pts: [...p, [-x, -.1, -l], [x, -.1, -l], [-x, RT, l], [x, RT, l]], pad: [.0, .01, .008, .01] }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, .05); if (!p) return null; const c = Math.floor(p.x + 4), r = Math.floor(p.z + 4); return c < 0 || c > 7 || r < 0 || r > 7 ? null : 'i' + (t.flip ? (7 - r) * 8 + 7 - c : r * 8 + c); },
  hover(k, t) { const [x, z] = t.xz(+k.slice(1)), g = new THREE.Group(); g.add(T.mark('hover', V(x, .008, z))); const s = new THREE.Mesh(revG, revM.map((m, i) => { const c = m.clone(); c.transparent = true; c.opacity = .42; c.depthWrite = false; return c; })); s.position.set(x, SH / 2, z); s.quaternion.copy(t.turn === 1 ? BLACK : WHITE); s.renderOrder = 5; g.add(s); return g; },
};
/** 手前に座っている人。手番ごとに交代で、盤を回さない時は、いつも 1 人目が手前(石の入れ物・碁笥・取った物が、手番ごとに左右で入れ替わらない) */
const seatOf = (A) => (!A.turned && typeof mode !== 'undefined' && mode === 'pass' ? 0 : A.mySeat);
/** 裏返す: 置いた石に近い縁を指で起こし、向こうの縁を支えに立てて、頂点を越えたら手を離れてパタッと寝る。中心の高さは、縁が盤に触れたままの高さ。ax = 起こす軸、dx・dz = 倒れて行く向き */
function flipOver(t, p, w, at, { ax, dx, dz, dur, land }) {
  const e = at + dur, x = w.pose.p.x, z = w.pose.p.z, y0 = w.pose.p.y - SH / 2, TURN = 2.05, A1 = .6, A2 = .84, q = new THREE.Quaternion(); let base = null;
  t.go(p, w.pose, { at, dur, land: land ? () => land(Math.abs(performance.now() - e) < 250) : null, ease: (k, o, a, b) => {
    if (!base) base = a.q.clone(); if (k >= 1) { o.g.position.copy(b.p); o.g.quaternion.copy(b.q); return; }
    let r; if (k < A1) { const u = k / A1; r = TURN * (.45 * u * u * (3 - 2 * u) + .55 * u * u); } else if (k < A2) { const u = (k - A1) / (A2 - A1); r = TURN + (Math.PI - TURN) * (.55 * u + .45 * u * u); } else { const u = (k - A2) / (1 - A2); r = Math.PI - .1 * 4 * u * (1 - u) * (1 - u); } // 起こす → 手を離れて倒れる → 当たって少しだけ浮いて寝る
    const s = Math.sin(r), c = Math.abs(Math.cos(r)); o.g.position.set(x + dx * .11 * s * s, y0 + SR * s + SH / 2 * c + .014 * s, z + dz * .11 * s * s); o.g.quaternion.copy(q.setFromAxisAngle(ax, r)).multiply(base);
  } }); return at + dur * A2;
}
function reversi(b, A) {
  const t = T.show(revDef, A); if (!t) return false; t.flip = A.turned; t.turn = A.view.toMove + 1; const me = seatOf(A), xz = t.xz = turnXZ(t, 8), now = performance.now(), sp = A.speed, quick = A.reduce || H.still(t, A), count = (c, v) => c.filter((q) => q === v).length;
  const tags = (n) => pair(A, '黒', 'radial-gradient(circle at 34% 26%,#7d7d7d,#262626 36%,#060606 78%)', '白', 'radial-gradient(circle at 34% 26%,#fff,#f3efe3 48%,#bdb5a0)', n);
  const again = H.again(t, A), st = again ? { ...t.state } : t.state, was = again || (st && st.h === A.handle && t.pieces.size > 0 && st.port === t.port), total = 64 - count(b.cells, 0), rem = 64 - total, d0 = was ? total - (64 - count(st.cells, 0)) : 0, moved = was && d0 === 1 && b.last >= 0 && !st.cells[b.last] && b.cells[b.last] > 0, fresh = was && (moved || (st.me === me && st.flip === t.flip)), changed = fresh && b.cells.some((v, i) => v !== st.cells[i]);
  if (again && st.flip !== t.flip) { st.cells = st.cells.slice().reverse(); st.flip = t.flip; for (const p of t.pieces.values()) if (p.slot && p.slot[0] === 'c') p.slot = 'c' + (63 - +p.slot.slice(1)); }
  if (again && st.me !== me) { st.rack = [st.rack[1], st.rack[0]]; st.me = me; for (const p of t.pieces.values()) if (p.slot && p.slot[0] === 'r') p.slot = `r${1 - +p.slot[1]}${p.slot.slice(2)}`; } // もう一度で席が替わった時: 入れ物の左右はそのままで、持ち主だけ替わる
  // 手元の石: 置いた人の入れ物から 1 枚減り(空なら相手の物を使う)、待ったでは少ない方へ返す
  const f = A.view.toMove; let rack = was ? st.rack.slice() : [0, 0]; if (!was) { rack[f] = Math.ceil(rem / 2); rack[1 - f] = rem - rack[f]; } else if (moved) { const who = b.cells[b.last] - 1; rack[rack[who] > 0 ? who : 1 - who]--; } else for (let n = d0; n; n += n < 0 ? 1 : -1) { const k = rack[f] === rack[1 - f] ? (n < 0 ? f : 1 - f) : (rack[f] < rack[1 - f]) === n < 0 ? f : 1 - f; rack[k] += n < 0 ? 1 : -1; }
  const own = (s) => (s === me ? 1 : -1), up = (v) => (v === 1 ? BLACK : WHITE), mk = () => t.piece(revStone(), '', { foot: SR * 2.4, blobOp: .55 }), pose = (v, i) => { const [x, z] = xz(i); return { p: V(x, SH / 2 + .002, z), q: up(v).clone(), floor: 0 }; };
  const wants = (cells, rk) => { const w = new Map(); cells.forEach((v, i) => { if (v) w.set('c' + i, { key: 's' + v, pose: pose(v, i), cell: null, make: mk }); }); if (t.racks) for (const s of [0, 1]) for (let k = 0; k < rk[s]; k++) w.set(`r${s}-${k}`, { key: 'r', pose: rackPose(t, s === me, k), cell: null, make: mk }); return w; };
  // ---- 動き: 手元の入れ物から 1 枚抜き、運びながら向きをそろえ、後ろの縁から当ててパチッと寝かせる
  let landAt = 0, end = 0; const snd = (ok, v, rate = 1) => { if (ok) A.sfx('STONE', 0, { volume: v, rate: rate * (1 + (T.rnd(total + Math.round(rate * 90)) - .5) * .05) }); }, hand = (s, v, x = .1) => ({ p: H.outside(own(s), x, .6), q: up(v).clone(), floor: RT });
  const trip = (a, to, { low = .42, flat = false } = {}) => { const dx = to.p.x - a.p.x, dz = to.p.z - a.p.z, d = Math.hypot(dx, dz), o = { sp, dur: (185 + 104 * Math.sqrt(d) + 14 * Math.max(0, d - 5)) * sp, lag: a.p.y < -.05 ? .62 : .3, put: flat ? 0 : 46 * sp, tilt: .2, hit: .68, brake: .03, ...H.rim(dx, dz, SR - .02) }; o.top = Math.max(a.p.y, to.p.y) + low; return o; };
  const place = (p, w, at) => { const a = H.from(p); landAt = Math.max(landAt, H.carry(t, p, w.pose, { ...trip(a, w.pose), at, land: (z, ok) => snd(ok, 1) })); end = Math.max(end, landAt); };
  const turn = (q, w, at, x0, z0, v, late = 0) => { // 置いた石 (x0, z0) から見て、向こうへ倒す
    const dx = Math.sign(Math.round(w.pose.p.x - x0)), dz = Math.sign(Math.round(w.pose.p.z - z0)), l = Math.hypot(dx, dz) || 1; end = Math.max(end, H.free(q, at) + 340 * sp); return flipOver(t, q, w, H.free(q, at), { ax: V(dz / l, 0, -dx / l), dx: dx / l, dz: dz / l, dur: 340 * sp, land: null }) + late;
  };
  if (moved && (st.me !== me || st.flip !== t.flip)) H.sync(t, wants(st.cells, st.rack), { fresh: false });
  const plan = !moved ? null : (c) => {
    const v = b.cells[b.last], w = c.need('c' + b.last), s = rack[v - 1] < st.rack[v - 1] ? v - 1 : 2 - v; let p = c.take(`r${s}-${rack[s]}`); if (p) c.adopt(p, 'c' + b.last, w); else p = c.make('c' + b.last, w, hand(v - 1, v)); place(p, w, H.free(p, now));
    // はさんだ石: 置いた所から外へ、列ごとに少しずつずれて順に
    const [x0, z0] = xz(b.last), L = []; for (const q of [...c.left]) { if (q.slot[0] !== 'c') continue; const w2 = c.need(q.slot); if (!w2) continue; c.left.delete(q); c.adopt(q, q.slot, w2); const dx = w2.pose.p.x - x0, dz = w2.pose.p.z - z0; L.push({ q, w2, d: Math.round(Math.max(Math.abs(dx), Math.abs(dz))), a: Math.atan2(dz, dx) }); }
    const ang = [...new Set(L.map((o) => o.a.toFixed(2)))], n = {}; L.sort((p, q) => p.d - q.d || p.a - q.a); for (const o of L) { const k = n[o.d] = (n[o.d] || 0) + 1, at = landAt + (34 + (o.d - 1) * 82 + ang.indexOf(o.a.toFixed(2)) * 15) * sp, hit = turn(o.q, o.w2, at, x0, z0); A.sfx('STONE', (hit - now) / sp, { volume: k > 1 ? .2 : .36, rate: 1.1 + .05 * T.rnd(o.d * 7 + k) }); }
  };
  // 待った・2 手以上進んだ時: 石を裏返して戻し、置いた石は入れ物へ返す
  const gap = b.cells.map((v, i) => (!v !== !(st && st.cells[i]) ? i : -1)).filter((i) => i >= 0), near = (w) => { let r = null, bd = 99; for (const i of gap) { const [x, z] = xz(i), d = Math.hypot(w.pose.p.x - x, w.pose.p.z - z); if (d < bd) { bd = d; r = [x, z]; } } return r ? [r[0], r[1], bd] : [w.pose.p.x - 1, w.pose.p.z, 1]; };
  const match = (q, slot, w) => { const a = q.slot && q.slot[0], s = slot[0]; return q.slot === slot ? 0 : a === 'c' && s === 'c' ? 1e9 : (a === 'r' && s === 'r' ? 50 : 2) + q.g.position.distanceTo(w.pose.p) * .01; }; let nf = 0, back = now;
  const ord = (slot) => { const [s, k] = slot.slice(1).split('-'); return +k - st.rack[s]; }, most = again ? Math.max(1, rack[0] - st.rack[0], rack[1] - st.rack[1]) : 1, tidy = Math.min(80, 460 / most), loud = Math.ceil(most / 8); // もう一度: 両方の入れ物へ、下の段から次々に返す

  const move = (p, slot, w, i, at) => {
    if (!p) { p = w.make(); p.slot = slot; p.key = w.key; t.put(p, slot[0] === 'c' ? hand(b.cells[+slot.slice(1)] - 1, b.cells[+slot.slice(1)]) : w.pose); if (slot[0] === 'r') return at; }
    else if (slot[0] === 'c' && Math.hypot(p.g.position.x - w.pose.p.x, p.g.position.z - w.pose.p.z) < .5) { const [x, z] = near(w), hit = turn(p, w, now + nf++ * 46 * sp, 2 * w.pose.p.x - x, 2 * w.pose.p.z - z); A.sfx('STONE', (hit - now) / sp, { volume: nf > 1 ? .2 : .34, rate: 1.1 }); back = Math.max(back, now + 120 * sp); return at; }
    if (slot[0] === 'c') { place(p, w, Math.max(at, H.free(p, now)) + i * 60 * sp); return at; }
    const a = H.from(p), e = H.carry(t, p, w.pose, { ...trip(a, w.pose, { low: .5, flat: true }), lag: .5, at: Math.max(H.free(p, at), back) + (again ? ord(slot) * tidy : i * 70) * sp, land: (z, ok) => { if (!again || ord(slot) % loud === 0) snd(ok, .34, .92); } }); landAt = Math.max(landAt, e); end = Math.max(end, e); return e;
  };
  const gone = (p) => { const i = +p.slot.slice(1), s = st.cells[i] - 1, to = hand(s, s + 1), at = Math.max(H.free(p, now), now + 120 * sp); p.slot = p.cell = null; const e = H.carry(t, p, to, { ...trip(H.from(p), to, { low: .6, flat: true }), lag: .5, at, land: (z) => t.drop(z) }); end = Math.max(end, e); return e; };
  H.sync(t, wants(b.cells, rack), { fresh, reduce: quick, plan, pair: match, move, gone, adjust: (p, w) => { if (p.segs.length) p.home = w.pose; else H.shift(t, p, w.pose, 200 * sp, { soft: true }); } });
  // 石の数は、動きが終わってから新しい数にする
  const live = fresh && !quick, before = again ? null : changed ? [count(st.cells, 1), count(st.cells, 2)] : fresh && now < st.cntAt ? st.cnt : null, cntAt = changed && !again ? end : fresh && !again ? st.cntAt || 0 : 0;
  if (live && before && cntAt > now) { tags(before); const mv = A.view.moves, hd = A.handle; A.later((cntAt - now) / sp, () => { if (view && view.moves === mv && hd === h) tags([b.black, b.white]); }); } else tags([b.black, b.white]);
  if (live && changed) { A.land(-1); A.anim(Math.max(0, end - now) / sp + 40); }
  t.state = { h: A.handle, cells: b.cells.slice(), rack, me, flip: t.flip, port: t.port, cnt: before, cntAt };
  const legal = A.view.human ? A.view.legal.filter((i) => i < 64) : [], M = [], at = (i, y = .006) => { const [x, z] = xz(i); return V(x, y, z); }, late = /^(last|can)$/; if (b.last >= 0) M.push(T.mark('last', at(b.last))); if (A.hints) for (const i of legal) M.push(T.mark('can', at(i), { shape: 'spot', r: .15, color: '#c9f7d6', op: .75 }));
  const can = new Set(legal); let html = ''; for (let i = 0; i < 64; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, 1], can.has(i), 'abcdefgh'[i % 8] + ((i >> 3) + 1)); }
  T.board(t, A, html, (d) => { if (d.i != null && can.has(+d.i)) A.play(+d.i); }); H.marks(t, M, again ? end : fresh ? cntAt : 0, late);
  // ---- 始まり: 両者が、入れ物から 2 枚ずつ、真ん中へ互い違いに置く
  if (!was && total === 4 && !A.view.moves && !quick) {
    const S0 = [...t.pieces.values()].filter((p) => p.slot[0] === 'c').sort((p, q) => q.home.p.z - p.home.p.z || p.home.p.x - q.home.p.x), L = [S0[0], S0[3], S0[1], S0[2]]; for (const p of L) p.g.visible = false; for (const m of t.marks.children) m.visible = false;
    H.ready(t, () => {
      const t0 = performance.now() + 90; let e1 = 0; L.forEach((p, n) => { if (!p || p.gone || p.segs.length) return; const s = n % 2 ? 1 - me : me, to = p.home, a = t.racks ? rackPose(t, s === me, rack[s] + 1 - (n >> 1)) : hand(s, +p.key.slice(1), .05), show = () => { p.g.visible = true; }; t.pose(p, a); if (t.racks) show(); t.ground(p); e1 = Math.max(e1, H.carry(t, p, to, { ...trip(a, to), at: t0 + n * 130 * sp, start: show, land: (z, ok) => { show(); snd(ok, .7); } })); });
      H.marks(t, M, e1, late); if (S.screen === 'play') A.anim((e1 - performance.now()) / sp);
    });
  }
  return true;
}

// ============================================================ 碁・五目ならべ
const CZ = 1.075; let stG = null, stM = null; const SHH = .365, GR = .485, TILT = .27, heapK = (R) => Math.min(1, R / 1.5), heapTop = (R) => Math.min(R * .80 + heapK(R) * .78, R * 1.235); // 碁笥の中の石の山の高さ(ふたを閉めても当たらない)
/** 碁石を th だけ傾けて、縁を盤に付けた時の中心の高さ */
const restY = (th) => { const s = Math.abs(Math.sin(th)), c = Math.cos(th); let y = SHH / 2 * c; if (s > .001) for (let i = 1; i <= 14; i++) { const a = i / 14 * Math.PI / 2; y = Math.max(y, GR * Math.pow(Math.sin(a), .82) * s + SHH / 2 * Math.pow(Math.cos(a), 1.15) * c); } return y; };
/** ふたの中に取った石が積もる所: 空いている低い所へ 1 つずつ入れて行く(石どうしがめり込まない)。返り値 = [x, y, z, 傾き] の並び */
const heaps = new Map(); function heapOf(R) {
  if (heaps.has(R)) return heaps.get(R); const A = [], B = R * .8 - GR * .86, seats = []; for (let i = 0; i < 90; i++) { const r = Math.sqrt(i / 90) * Math.max(.1, B), a = i * 2.39996; seats.push([Math.cos(a) * r, Math.sin(a) * r]); }
  for (let k = 0; k < 42; k++) { let best = null; seats.forEach(([x, z], j) => { const r = Math.hypot(x, z); let y = R * .07 + Math.max(0, r + GR * .5 - R * .5) * .3 + SHH / 2; for (const q of A) { const d = Math.hypot(q[0] - x, q[2] - z) / (GR * 2); if (d < 1) y = Math.max(y, q[1] + SHH * Math.sqrt(1 - d * d)); } const v = y + r * .05 + T.rnd(k * 97 + j) * .03; if (!best || v < best[0]) best = [v, x, y, z]; }); A.push([best[1], best[2], best[3], k ? (T.rnd(k + 50) - .5) * .16 : 0]); }
  heaps.set(R, A); return A;
}
const goDef = (N, five) => {
  const W = N - 1 + (N > 15 ? 1.5 : 1.7), D = (N - 1) * CZ + (N > 15 ? 1.55 : 1.75), F = -Math.max(1.6, W * .13), R = W * .122, bx = W / 2 + R * 1.1, bz = D / 2 - R * 1.1, lz = bz - R * 2.15;
  return {
    name: (five ? 'gomoku' : 'go') + N, phone: 2048, placed: five ? lay5 : null, N, W, D, F, R, bx, bz, lz, ink: ['#1f1f0e', '#3b3a20'], bg: '#a7a368', light: { at: [-W * .55, W * 1.1, -W * .47], key: 2.3, color: '#fff4e0', fill: .5, sky: '#fff9ee', ground: '#a08c60', env: .42, span: W * .98, soft: 2.6 },
    need() { T.tex('tatami'); T.tex('tatami-n', { color: false }); T.tex('kaya'); T.tex('rosewood'); T.tex('cloth'); },
    build(sc) {
      const s = W / 10; P.tatami(sc, F, { s, hx: null }); const L = this.light; Object.assign(sc.key.shadow.camera, { far: W * 4 }); sc.key.shadow.camera.updateProjectionMatrix();
      const wood = T.std({ map: T.tex('kaya', { rep: [.19 / s, .19 / s] }), color: '#f6e2bf', roughness: .46 }); sc.add(T.mesh(T.slab(T.rectPts(W, D), .05 * s, F + .24 * s, 0, .035 * s), wood));
      const legs = T.std({ map: T.tex('kaya', { rep: [.3, .3] }), color: '#e9c88f' }); for (const x of [-1, 1]) for (const z of [-1, 1]) sc.add(T.mesh(new THREE.CylinderGeometry(.42 * s, .3 * s, .3 * s, 28), legs, { at: [x * (W / 2 - .8 * s), F + .13 * s, z * (D / 2 - .8 * s)] }));
      const h = (N - 1) / 2, st = five ? [3, 7, 11] : N === 19 ? [3, 9, 15] : N === 13 ? [3, 6, 9] : [2, 4, 6];
      sc.add(T.drawn(N, N * CZ, N > 15 ? 100 : 130, (g) => { g.strokeStyle = g.fillStyle = '#1d140b'; g.lineCap = 'square'; g.lineWidth = .032; g.beginPath(); for (let i = 1; i < N - 1; i++) { g.moveTo(i - h, -h * CZ); g.lineTo(i - h, h * CZ); g.moveTo(-h, (i - h) * CZ); g.lineTo(h, (i - h) * CZ); } g.stroke(); g.lineWidth = .052; g.strokeRect(-h, -h * CZ, h * 2, h * CZ * 2); for (const r of st) for (const c of st) { if (five && (r === 7) !== (c === 7)) continue; g.beginPath(); g.arc(c - h, (r - h) * CZ, .095, 0, 7); g.fill(); } })).position.y = .003;
      stG = P.stoneGeo(GR, SHH); stM = P.stoneMats();
      // 碁笥: 右の手前 = 自分、左の奥 = 相手。中の石は動かないので、まとめて描く
      sc.bw = [];
      for (const mine of [1, 0]) { const q = mine ? 1 : -1, g = P.bowl(R); g.position.set(q * bx, F, q * bz); sc.add(g); sc.bw[mine] = { g }; const n = 74, im = new THREE.InstancedMesh(stG, stM[0], n), o = new THREE.Object3D(), rr = R * .74, k1 = heapK(R), dy = heapTop(R) - (R * .80 + k1 * .78); o.scale.setScalar(k1); /* 9 路は石が大きいので、碁笥の中の石を少し小さく */ let k = 0; for (let l = 0; l < 3; l++) for (let i = 0; i < [36, 26, 12][l]; i++) { const a = i * 2.39996 + l, r = Math.sqrt((i + .5) / [36, 26, 12][l]) * (rr - .4 * k1 - l * .12 * k1); o.position.set(Math.cos(a) * r, R * .66 + l * .3 * k1 + (1 - r / rr) * R * .14 + dy, Math.sin(a) * r); o.rotation.set((T.rnd(k) - .5) * .8, 0, (T.rnd(k + 9) - .5) * .8); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); } im.castShadow = im.receiveShadow = true; g.add(im); sc[mine ? 'myBowl' : 'opBowl'] = im;
        sc.bw[mine].l = Object.assign(sc.piece(P.lidOf(R), 'lid', { foot: 0, floor: F }), { free: true }); } // ふた: 対局の始めに取って、返して横に置く。取った石を入れる
    },
    view({ port }) { const w = W / 2, d = D / 2, p = [[-w, 0, -d], [w, 0, -d], [-w, 0, d], [w, 0, d], [-w, F * .55, d], [w, F * .55, d]]; if (port) return { pitch: 1.2, fov: 20, pts: [...p, [0, 0, -d - R * .7], [0, F, d + R * .7]], pad: [0, .008, 0, .008] }; return { pitch: 1.13, fov: 18, pts: document.querySelector('.play-screen.mp-h') ? p : [...p, ...[bz, lz].flatMap((z) => [[bx + R * 1.02, F, z], [-bx - R * 1.02, F, -z]])], pad: [.0, .0, .012, .0] }; },
    cell(ray, t, on, cx, cy) { const p = on(cx, cy, .08); if (!p) return null; const c = Math.round(p.x + (N - 1) / 2), r = Math.round(p.z / CZ + (N - 1) / 2); return c < 0 || c >= N || r < 0 || r >= N ? null : 'i' + (t.flip ? N * N - 1 - (r * N + c) : r * N + c); },
    hover(k, t) { const [x, z] = t.xz(+k.slice(1)), g = P.ghost(stG, stM[t.turn], 'go' + t.turn); g.position.set(x, SHH / 2, z); return g; },
  };
};
/** 碁笥とふたの場所。横持ちのスマホは、左上の相手の名札・右下の自分の名札とボタンをよけて、相手を下げ、自分を上げる */
function goPlaces(t, def) { const out = t.port ? 1.55 : 1 /* 縦長の画面は横に置く所が無いので、端で切れて見えないように画面の外に置く(石はそこから飛んで来る) */, land = !t.port && !!document.querySelector('.play-screen.mp-h'), { R, D, bx, bz, lz } = def, z = land ? [[R * .35, D / 2 - R * .75], [-R * 1.05, -D / 2 - R * .15 + R * .3]] : [[-bz, -lz], [bz, lz]]; t.at = [0, 1].map((m) => ({ x: (m ? 1 : -1) * bx * out, z: z[m][0], lx: (m ? 1 : -1) * bx * out, lz: z[m][1] })); [0, 1].forEach((m) => { const o = t.bw[m], a = t.at[m]; o.g.position.set(a.x, def.F, a.z); const to = V(a.lx, def.F, a.lz); if (!o.l.home || o.l.home.p.distanceToSquared(to) > 1e-8) t.put(o.l, { p: to, q: T.yaw(.5), floor: def.F }); }); }
const goDefs = {}; const goOf = (N, five) => goDefs[N + (five ? 'f' : '')] || (goDefs[N + (five ? 'f' : '')] = goDef(N, five));
function go(b, A) {
  const five = b.kind === 'gomoku', N = five ? 15 : b.n, def = goOf(N, five), t = T.show(def, A); if (!t) return false; const { F, R, W, D } = def;
  // 終局: 死に石は、取り上げて相手のふたへ(アゲハマに加えて数える)
  const cells = five ? b.cells : b.board.map((v, i) => (b.dead && b.dead[i] ? 0 : v)), caps = five ? [0, 0] : [0, 1].map((s) => b.captures[s] + (b.dead ? b.board.filter((v, i) => v === 2 - s && b.dead[i]).length : 0));
  pair(A, '黒', '#15151A', '白', '#F6F2E8;border:1px solid #B9AC8C', five ? undefined : caps);
  const again = H.again(t, A) && t.state.n === N, st = again ? { ...t.state } : t.state, was = again || (st && st.h === A.handle && st.n === N && st.port === t.port); goPlaces(t, def); t.flip = A.turned; t.turn = A.view.toMove; const me = seatOf(A), base = turnXZ(t, N), xz = t.xz = (i) => { const [x, z] = base(i); return [x, z * CZ]; }, fill = () => { t.myBowl.material = stM[me === 1 ? 1 : 0]; t.opBowl.material = stM[me === 1 ? 0 : 1]; }, seat0 = again ? st.me : me, swap = seat0 !== me; if (!swap) fill();
  if (again) { st.me = me; st.flip = t.flip; } // もう一度: 石はみな碁笥へ戻るので、席・向きの違いは気にしない
  const own = (s) => (s === me ? 1 : -1), box = { x: 0, z: 0, hx: W / 2, hz: D / 2, top: 0 }, heap = heapOf(R), mk = (v) => () => t.piece(T.mesh(stG, stM[v - 1]), '', { foot: 1.12, blobOp: .5 }), lidAt = (mine, k) => { const o = t.at[mine ? 1 : 0], [x, y, z, a] = heap[Math.min(k, heap.length - 1)]; return { p: V(o.lx + x, F + y, o.lz + z), q: QX(a), floor: F + R * .1 }; };
  const wants = (cs, cp) => { const w = new Map(); cs.forEach((v, i) => { if (!v) return; const [x, z] = xz(i); w.set('c' + i, { key: '' + v, pose: { p: V(x + (T.rnd(i) - .5) * .03, SHH / 2, z + (T.rnd(i + 400) - .5) * .03), q: T.yaw(0), floor: 0 }, cell: null, make: mk(v) }); }); if (!five && !t.port) for (const s of [0, 1]) for (let k = 0; k < Math.min(cp[s], heap.length); k++) w.set(`k${s}-${k}`, { key: '' + (2 - s), pose: lidAt(s === me, k), cell: null, make: mk(2 - s) }); return w; };
  const now = performance.now(), sp = A.speed, quick = A.reduce || H.still(t, A), added = was ? cells.map((v, i) => (v && !st.cells[i] ? i : -1)).filter((i) => i >= 0) : [], moved = was && added.length === 1 && added[0] === b.last, fresh = was && (moved || (st.me === me && st.flip === t.flip)); let landAt = 0, end = 0, dotAt = 0;
  if (moved && (st.me !== me || st.flip !== t.flip)) H.sync(t, wants(st.cells, st.caps), { fresh: false });
  // ---- 動き。far = 盤の大きさに合わせた長さ。石は碁笥の山から 1 つつまみ、打つ人から遠い縁を先に当て、下の指を抜いてパチッと打つ。丸い底なので、少し揺れて止まる
  const far = (a, c) => H.dist(a, c) / (W / 10), on = () => [...t.pieces.values()].filter((p) => p.slot && p.slot[0] === 'c').map((p) => ({ x: p.home.p.x, z: p.home.p.z, top: SHH, r: GR, p })), say = (name, v, r = 1) => (z, ok) => { if (ok !== false) A.sfx(name, 0, { volume: v, rate: r * (1 + (T.rnd(z.id) - .5) * .06) }); };
  const bowlAt = (s, m = me) => { const o = t.at[s === m ? 1 : 0], q = s === m ? 1 : -1; return t.port ? { p: H.outside(q, q * .16, .9), q: QX(0), floor: F } : { p: V(o.x, F + heapTop(R) - .40, o.z), q: QX(0), floor: F }; };
  const place = (p, w, s, at, vol = 1) => {
    const a = H.from(p), q = own(s), f = V(-.34 * q, 0, -.94 * q), ax = V(f.z, 0, -f.x), to = w.pose, tip = { p: V(to.p.x - f.x * .08, restY(TILT) + .004, to.p.z - f.z * .08), q: new THREE.Quaternion().setFromAxisAngle(ax, TILT), floor: 0 }, d = far(a, tip), o = { sp, dur: (136 + 82 * Math.sqrt(d) + 6 * Math.max(0, d - 5)) * sp, lag: t.port ? .1 : .66, brake: .04, hit: .7, axis: ax, grip: .16 };
    o.top = H.over(a, tip, o, { r: GR, under: .3 }, [...on().filter((z) => z.p !== p), box], Math.max(.74 + .03 * d, a.p.y + .3)); const e0 = H.carry(t, p, tip, { ...o, at }), P = 44 * sp, e1 = e0 + P, K = 150 * sp, turn = new THREE.Quaternion();
    const pose = (g, th) => { const u = Math.max(0, th) / TILT; g.position.set(to.p.x - f.x * .08 * u, restY(th), to.p.z - f.z * .08 * u); g.quaternion.copy(turn.setFromAxisAngle(ax, th)); };
    t.go(p, to, { at: e0, dur: P, ease: (k, z) => pose(z.g, TILT * (1 - k * k)), land: (z) => say('GO', vol)(z, Math.abs(performance.now() - e1) < 250) });
    t.go(p, to, { at: e1, dur: K, ease: (k, z) => { if (k >= 1) t.pose(z, to); else pose(z.g, -.085 * vol * Math.sin(k * 7.9) * Math.exp(-2.6 * k) * (1 - k)); } });
    landAt = Math.max(landAt, e1); dotAt = Math.max(dotAt, e1 + K); end = Math.max(end, e1); return e0;
  };
  /** 取った石・死に石: 盤から 1 つずつつまみ上げ、盤の縁を越えてから、ふたの中へ置く */
  const gather = (p, to, at, obs, land) => { const a = H.from(p), d = far(a, to), o = { sp, dur: (156 + 78 * Math.sqrt(d) + 6 * Math.max(0, d - 5)) * sp, lag: .5, brake: .13, fall: .22, hit: .55 }; o.top = H.over(a, to, o, { r: GR, under: SHH / 2 }, [...obs.filter((z) => z.p !== p), box], .66 + .02 * d); const e = H.carry(t, p, to, { ...o, at, land }); end = Math.max(end, e); return e; };
  const click = (z, ok) => say('STONE', .3, 1.14)(z, ok), away = (s) => ({ p: H.outside(own(s), own(s) * .2, .7), q: QX(0), floor: F });
  const plan = !moved ? null : (c) => {
    const w = c.need('c' + b.last), v = cells[b.last], s = v - 1, p = c.make('c' + b.last, w, bowlAt(s)); place(p, w, s, Math.max(now, (t.lidTo || 0) - 240 * sp));
    const [x0, z0] = xz(b.last), L = [...c.left].filter((q) => q.slot[0] === 'c' && +q.key !== v).sort((q, r) => Math.hypot(q.home.p.x - x0, q.home.p.z - z0) - Math.hypot(r.home.p.x - x0, r.home.p.z - z0)), obs = on(), step = Math.min(92, 640 / L.length) * sp;
    L.forEach((q, k) => { const slot = c.miss.find(([m]) => m.startsWith('k' + s)), at = landAt + 130 * sp + k * step; c.left.delete(q); if (slot) { const wh = c.need(slot[0]); c.adopt(q, slot[0], wh); gather(q, wh.pose, at, obs, click); } else { q.slot = q.cell = null; gather(q, t.port ? away(s) : lidAt(s === me, 99), at, obs, (z, ok) => { if (!t.port) click(z, ok); t.drop(z); }); } });
  };
  // 待った: 打った石を碁笥へ戻し、取られていた石を盤へ戻す。終局: 死に石を順に取り上げる
  const nDead = five || !b.dead ? 0 : b.dead.filter(Boolean).length, match = (p, slot, w) => (p.key !== w.key || p.slot[0] === slot[0] ? 1e9 : p.g.position.distanceTo(w.pose.p)); let nd = 0, obs0 = null;
  const move = (p, slot, w, i, at) => {
    if (!p && slot[0] === 'k') return false; if (slot[0] === 'k') return gather(p, w.pose, now + (240 + nd++ * Math.min(105, 900 / nDead)) * sp, obs0 || (obs0 = on()), click);
    const s = p ? 2 - +w.key : +w.key - 1; if (!p) { p = w.make(); p.slot = slot; p.key = w.key; t.put(p, bowlAt(s)); } return place(p, w, s, Math.max(at, H.free(p, now)) + (150 + i * 80) * sp, .6);
  };
  const tidy = new Map(); let loud = 1; if (again) for (const k of ['1', '2']) { const o = bowlAt(k - 1, seat0), L = [...t.pieces.values()].filter((p) => p.slot && p.key === k).sort((p, q) => H.dist(H.from(p), o) - H.dist(H.from(q), o)), step = Math.min(46, 520 / L.length); loud = Math.max(loud, Math.ceil(L.length / 8)); L.forEach((p, i) => tidy.set(p, { at: now + (30 + i * step) * sp, n: i })); }
  const gone = (p) => { const s = +p.key - 1, dead = nDead > 0 && t.port, r = tidy.get(p); if (r) { p.slot = p.cell = null; return gather(p, bowlAt(s, seat0), r.at, obs0 || (obs0 = on()), (z, ok) => { if (!t.port && r.n % loud === 0) say('GO', .34, .9)(z, ok); t.drop(z); }); } if (p.slot[0] === 'k') return false; p.slot = p.cell = null; const at = H.free(p, now) + (dead ? 240 + nd++ * Math.min(105, 900 / nDead) : 0) * sp; return gather(p, dead ? away(1 - s) : bowlAt(s), at, obs0 || (obs0 = on()), (z, ok) => { if (!t.port) say('GO', .34, .9)(z, ok); t.drop(z); }); };
  H.sync(t, wants(cells, caps), { fresh, reduce: quick, plan, pair: match, move, gone, adjust: (p, w) => { if (p.segs.length) p.home = w.pose; else t.put(p, w.pose); } });
  // ---- 印: 最後の石の点(揺れが止まってから)、終局の地(石を片付けてから、上から順に)、そろった 5 つの輪
  const legal = new Set(A.view.human ? A.view.legal : []), M = [], at = (i, y) => { const [x, z] = xz(i); return V(x, y, z); }, live = fresh && !quick; t.fx = null; if (t.each) t.each.clear();
  if (b.last >= 0 && b.last < N * N && cells[b.last]) M.push(T.mark('can', at(b.last, SHH + .012), { shape: 'spot', r: .13, color: '#e2442f', op: 1 }));
  const steps = []; // [印, 出す時刻]
  if (!five && b.owner) { const K = A.handle + ':' + A.view.moves, L = [1, 2].map((o) => b.owner.map((v, i) => (v === o && !cells[i] ? i : -1)).filter((i) => i >= 0).sort((p, q) => xz(p)[1] - xz(q)[1] || xz(p)[0] - xz(q)[0])), n = Math.max(1, L[0].length, L[1].length); if (live && st.ended !== K) t.terr = { K, t0: Math.max(now + 200 * sp, end + 90 * sp), step: Math.min(26, 520 / n) * sp }; const r = t.terr && t.terr.K === K ? t.terr : null; L.forEach((l, o) => l.forEach((i, k) => { const m = T.mark('can', at(i, .01), { w: .36, d: .36, color: o ? '#fbf8ef' : '#1d1e21', op: 1 }); M.push(m); if (r && !quick) steps.push([m, r.t0 + k * r.step]); })); if (r) end = Math.max(end, r.t0 + n * r.step); }
  let line = '';
  if (five && b.win && b.win.length > 1) { // そろった 5 つ: 端から順にはね、下りた所まで金の線が伸び、線の上を光が流れ続ける
    let w = b.win.slice().sort((x, y) => x - y); if (b.last === w[0]) w.reverse(); const K = A.handle + ':' + w.join(), n1 = w.length - 1; if (live && moved) t.won = { K, t0: landAt + 200 * sp }; const r = t.won && t.won.K === K && !quick ? t.won : null;
    w.forEach((i, n) => { const m = T.mark('win', at(i, .02), { shape: 'spot', r: .66, thin: .11 }); M.push(m); if (r) steps.push([m, r.t0 + (n * 95 + 300) * sp]); });
    if (live && moved) { w.forEach((i, n) => { const p = [...t.pieces.values()].find((z) => z.slot === 'c' + i), e = r.t0 + n * 95 * sp; if (!p) return; jump(t, p, .85, Math.max(e, H.free(p, now)), 300 * sp); A.sfx('STONE', (e + 300 * sp - now) / sp, { volume: .34, rate: 1.06 + n * .03 }); if (i === b.last) dotAt = Math.max(dotAt, e + 300 / HOP * sp); }); end = Math.max(end, r.t0 + (n1 * 95 + 300 + 720) * sp); }
    line = streak(xz(w[0]), xz(w[n1]), SHH + .015, .17, r ? r.t0 + 300 * sp - now : -9999, n1 * 95 * sp);
  }
  H.marks(t, M, live ? dotAt : 0, /^can$/); reveal(t, steps, now, sp);
  if (live && end > now) { A.anim((end - now) / sp + 40); A.land(-1); }
  t.state = { h: A.handle, n: N, cells: cells.slice(), caps: caps.slice(), me, flip: t.flip, port: t.port, ended: !five && b.owner ? A.handle + ':' + A.view.moves : null };
  let html = ''; for (let i = 0; i < N * N; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, CZ], legal.has(i) && !cells[i], `${(i % N) + 1}-${Math.floor(i / N) + 1}`); }
  T.board(t, A, html + line, (d) => { if (d.i != null && legal.has(+d.i)) A.play(+d.i); }); if (!five) A.acts([{ label: 'パス', move: N * N, enabled: legal.has(N * N) }]);
  // ---- 始まり: 両者が碁笥のふたを取り、返して横に置く
  const shut = (m) => { const o = t.at[m]; return { p: V(o.x, F + R * 1.325, o.z), q: new THREE.Quaternion().setFromAxisAngle(T.X, (m ? 1 : -1) * Math.PI).multiply(T.yaw(.5)), floor: F }; };
  const lid = (l, to, q, at, open) => H.carry(t, l, to, { sp, dur: (open ? 620 : 430) * sp, top: F + R * 1.95, lift: (open ? 230 : 160) * sp, lag: .5, brake: .05, hit: .35, ...(open ? { put: 70 * sp, tilt: .16, ...H.rim(0, -q, R * .42) } : {}), rot: (h, a, c, z) => { const k = H.mj((h - .06) / .84); z.setFromAxisAngle(T.X, q * Math.PI * (open ? 1 - k : k)).multiply(T.yaw(.5)); }, at, land: say('WOOD', .2, .8) });
  // もう一度で席が替わった時: 石を戻したら、ふたをして碁笥を取り替え、またふたを取る
  if (swap && t.port) fill(); else if (swap) { const t1 = Math.max(now, end) + 40 * sp; let t2 = 0, e1 = 0; for (const m of [1, 0]) t2 = Math.max(t2, lid(t.bw[m].l, shut(m), m ? 1 : -1, t1, 0)); H.every(t, (tn) => { if (tn < t2) return true; fill(); T.dirty(); return false; }); for (const m of [1, 0]) { const o = t.at[m]; e1 = Math.max(e1, lid(t.bw[m].l, { p: V(o.lx, F, o.lz), q: T.yaw(.5), floor: F }, m ? 1 : -1, t2 + 60 * sp, 1)); } t.lidTo = e1; A.anim((e1 - now) / sp); }
  if (!was) { t.lidTo = 0; for (const m of [1, 0]) { const o = t.at[m], l = t.bw[m].l; t.put(l, { p: V(o.lx, F, o.lz), q: T.yaw(.5), floor: F }); } }
  if (!was && !A.view.moves && !quick && !t.port) {
    const L = [1, 0].map((m) => { const l = t.bw[m].l, to = l.home; t.put(l, shut(m)); return [l, to, m ? 1 : -1]; });
    H.ready(t, () => {
      const t0 = performance.now() + 130; let e1 = 0; L.forEach(([l, to, q], n) => { if (l.gone || l.segs.length || l.home === to) return; e1 = Math.max(e1, lid(l, to, q, t0 + n * 120 * sp, 1)); });
      t.lidTo = e1; if (e1 && S.screen === 'play') A.anim((e1 - performance.now()) / sp);
    });
  }
  return true;
}

// ============================================================ ナインメンズモリス
const MP = [[0, 0], [3, 0], [6, 0], [1, 1], [3, 1], [5, 1], [2, 2], [3, 2], [4, 2], [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3], [2, 4], [3, 4], [4, 4], [1, 5], [3, 5], [5, 5], [0, 6], [3, 6], [6, 6]];
const ML = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23], [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23]];
const MT = -.62, MH = .25, MF = 4.2; let mG = null, mM = null;
const morDef = {
  name: 'morris', phone: 1536, placed: lay5, ink: ['#fff6e4', '#ecdcc2'], bg: '#39567a', light: { at: [-5.4, 11, -4.8], key: 2.4, color: '#fff4e4', fill: .54, ground: '#b99a6a', env: .44, span: 8 },
  need() { for (const k of ['walnut', 'maple', 'rosewood', 'endgrain', 'felt']) T.tex(k); T.tex('felt-n', { color: false, rep: [1.6, 1.6] }); },
  build(sc) { // 作り直し(2026-12-29「安っぽい」「プラスチック感を消す」): 木目が辺にそう 4 枚はぎを三重に、線は黒檀と楓の象嵌、交点は真ちゅうの輪、枠は紫檀に菱形の帯
    P.ground(sc, MT, 'twill', '#39567a'); const w = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .5, clearcoat: .4, clearcoatRoughness: .3 }, o)), rose = w('rosewood', 1, '#e3b99c'), brass = P.brass(), F = 3.62;
    // 面: 外から 楓・桜色・楓、真ん中はくるみ。辺ごとに木目の向きを変えて、角は斜めに合わせる
    const zone = (r0, r1, mat, sd) => { const sq = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]], A = sq(r0), B = sq(r1); sc.add(T.mesh(T.merge([0, 1, 2, 3].map((i) => { const j = (i + 1) % 4; return P.plate(r1 ? [A[i], A[j], B[j], B[i]] : [A[i], A[j], [0, 0]], { uvs: .17, rot: i % 2 ? 0 : Math.PI / 2, off: [T.rnd(sd + i) * 3, T.rnd(sd * 7 + i) * 3] }); })), mat)); };
    zone(F, 3, w('maple', 1, '#e6cda2', { grain: 1.2 }), 3); zone(3, 2, w('maple', 1, '#bb8a5e', { grain: 1.6 }), 11); zone(2, 1, w('maple', 1, '#e6cda2', { grain: 1.2 }), 23); zone(1, 0, w('walnut', 1, '#b58d72'), 31);
    // 線: 黒檀の帯の両わきに、楓の細い線
    const seg = []; for (const k of [3, 2, 1]) seg.push([-k, -k, k, -k], [k, -k, k, k], [k, k, -k, k], [-k, k, -k, -k]); for (const [a, b] of [[1, 7], [16, 22], [9, 11], [12, 14]]) seg.push([MP[a][0] - 3, MP[a][1] - 3, MP[b][0] - 3, MP[b][1] - 3]);
    const bars = (h, e, y) => P.inlay(seg.map(([x0, z0, x1, z1]) => { const l = Math.hypot(x1 - x0, z1 - z0), u = (x1 - x0) / l, v = (z1 - z0) / l, E = e; return [[x0 - u * E - v * h, z0 - v * E + u * h], [x1 + u * E - v * h, z1 + v * E + u * h], [x1 + u * E + v * h, z1 + v * E - u * h], [x0 - u * E + v * h, z0 - v * E - u * h]]; }), { y, uvs: .6 });
    sc.add(T.mesh(bars(.062, .062, .002), P.lay(w('maple', 1, '#fff0d4')), { cast: false })); sc.add(T.mesh(bars(.04, .04, .004), P.lay(w('walnut', 1, '#3d291f'), 2), { cast: false }));
    // 交点: 真ちゅうの輪に、黒檀の浅い皿
    const rg = T.lathe([[.215, .004], [.21, .016], [.19, .02], [.17, .014], [.165, .002]], T.sm(40, 24)), dk = T.lathe([[.166, .006], [.12, .003], [0, .002]], T.sm(32, 20)); { const n = dk.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } const all = (g) => T.merge(MP.map(([x, y]) => { const c = g.clone(); c.translate(x - 3, 0, y - 3); return c; })); sc.add(T.mesh(all(rg), brass, { cast: false })); sc.add(T.mesh(all(P.plate(T.circlePts(.168, 32).map((p) => [p[0], p[1]]), { y: .006, uvs: .6 })), P.lay(w('walnut', 1, '#4a3226'), 3), { cast: false }));
    // 真ん中の星
    P.star(.74, { y: .003, n: 8 }).forEach((g, i) => sc.add(T.mesh(g, P.lay(w('maple', 1, i ? '#a87446' : '#f6e2bf'), 2), { cast: false })));
    // 枠
    const e = MF - F; sc.add(T.mesh(P.moulding(F * 2, F * 2, [[0, -.03], [.004, .02], [.02, .035], [.05, .035], [.06, .02, 1], [.33, .02, 1], [.345, .036], [.40, .05], [.47, .04], [.52, .0], [.545, -.07, 1], [.56, -.08, 1], [e, -.12], [e, MT + .2], [e - .03, MT + .12, 1], [e - .06, MT + .1], [e - .07, MT]], { r0: .02, r1: .34, seg: 10, uvs: .2 }), rose));
    const c0 = F + .195, n = 25, st = c0 * 2 / n, D = [[], []]; for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) { const a = -c0 + i * st, [x, z, vx, vz] = [[a, -c0, 1, 0], [c0, a, 0, 1], [-a, c0, 1, 0], [-c0, -a, 0, 1]][s], q = i ? .095 : .11, p = i ? (i % 2 ? .115 : .05) : .11; D[i % 2 || !i ? 0 : 1].push([[x - vx * p, z - vz * p], [x + vz * q * (i % 2 || !i ? 1 : .55), z + vx * q * (i % 2 || !i ? 1 : .55)], [x + vx * p, z + vz * p], [x - vz * q * (i % 2 || !i ? 1 : .55), z - vx * q * (i % 2 || !i ? 1 : .55)]]); }
    sc.add(T.mesh(P.inlay(D[0], { y: .021, uvs: .8 }), P.lay(w('maple', 1, '#f2dcb8')), { cast: false })); sc.add(T.mesh(P.inlay(D[1], { y: .021, uvs: .8 }), P.lay(w('maple', 1, '#b9743f')), { cast: false }));
    for (const q of [.062, .318]) sc.add(T.mesh(P.moulding(F * 2, F * 2, [[q, .021], [q + .003, .027], [q + .012, .027], [q + .015, .021]], { r0: .02, r1: .02, seg: 4 }), brass, { cast: false }));
    // 駒: 楓と黒檀のろくろ。上の面は木口、溝に真ちゅうの輪
    const R = .4, h = MH / 2, bv = .045, body = (sg) => { const o = [[R - .012, 0], [R, .02]]; for (const t of [0, .35, .7, 1]) o.push([R - bv + Math.cos(t * Math.PI / 2) * bv, h - bv + Math.sin(t * Math.PI / 2) * bv]); return o.map(([x, y]) => [x, y * sg]); }; const sideG = T.lathe([...body(-1).slice(1).reverse(), ...body(1)], T.sm(56, 36)), topG = T.merge([P.plate(T.circlePts(R - bv + .001, T.sm(56, 36)).map((p) => [p[0], p[1]]), { y: h, uvs: 1.15, off: [.5, .5] })]), ringG = T.lathe([[R * .70 + .018, h], [R * .70 + .012, h + .006], [R * .70 - .012, h + .006], [R * .70 - .018, h]], T.sm(56, 36)), dish = T.lathe([[R * .24, h], [R * .2, h + .012], [R * .1, h + .02], [0, h + .022]], T.sm(32, 20));
    { const u = sideG.attributes.uv, p = sideG.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1.1, p.getY(i) * .4); } mG = { sideG, topG, ringG, dish }; const end = T.tex('endgrain');
    mM = [[w('maple', 1, '#fff4de', { grain: 1.4 }), T.phy({ map: end, color: '#fffaf0', roughness: .5, clearcoat: .3 }), w('maple', 1, '#d9b98c')], [w('walnut', 1, '#4a342a'), T.phy({ map: end, color: '#3f2a20', roughness: .5, clearcoat: .3 }), w('walnut', 1, '#8a6550')]]; mM.brass = brass;
  },
  view({ port }) { const w = MF, p = [[-w, 0, -w], [w, 0, -w], [-w, 0, w], [w, 0, w], [-w, MT, w], [w, MT, w]]; if (port) return { pitch: 1.16, fov: 20, pts: [...p, [0, MT, -w - 1.1], [0, MT, w + 1.1]], pad: [0, .01, 0, .01], key: 'p' }; return { pitch: 1.1, fov: 18, pts: [...p, [w + 1.2, MT, w], [-w - 1.2, MT, w], [-w - 1.2, MT, -w]], pad: [.0, .0, .012, .0], key: 'w' }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, 0); if (!p) return null; let b = null, bd = .55; for (let i = 0; i < 24; i++) { const [x, z] = t.xz(i), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = i; } } return b == null ? null : 'i' + b; },
  hover(k, t) { const [x, z] = t.xz(+k.slice(1)); return T.mark('hover', V(x, .014, z), { shape: 'spot', r: .5, thin: .13 }); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
};
const MRIM = [[3.91, 0, .29, MF], [-3.91, 0, .29, MF], [0, 3.91, MF, .29], [0, -3.91, MF, .29]].map(([x, z, hx, hz]) => ({ x, z, hx, hz, top: .05 })), MNEXT = (a, b) => ML.some((l) => { const i = l.indexOf(a), j = l.indexOf(b); return i >= 0 && j >= 0 && Math.abs(i - j) === 1; }); // 盤の額ぶち / 線でつながった隣どうしか
/** 平たい駒の後ろの縁(角の丸みの内側)を支えにして起こす */
const mrim = (dx, dz) => { const r = H.rim(dx, dz, .36); r.arm.y = -MH / 2; return r; };
function morris(b, A) {
  const t = T.show(morDef, A); if (!t) return false; pair(A, '白', '#F6F2E8;border:1px solid #B9AC8C', '黒', '#15151A', [0, 1].map((s) => b.inHand[s] + b.board.filter((v) => v === s + 1).length));
  const sg = A.turned ? -1 : 1, me = seatOf(A), who = A.mySeat, xz = t.xz = (i) => [(MP[i][0] - 3) * sg, (MP[i][1] - 3) * sg], human = A.view.human, legal = new Set(human ? A.view.legal : []), moves = A.view.moves, sp = A.speed, now = performance.now(), quick = A.reduce || H.still(t, A), idx = (sl) => +sl.slice(1), own = (s) => (s === me ? 1 : -1);
  const sel = A.sel != null && b.board[A.sel] === who + 1 && human ? A.sel : -1, turnOf = (i) => T.yaw((T.rnd(i + 2) - .5) * .8);
  const mk = (s) => () => { const g = new THREE.Group(), m = mM[s]; T.mesh(mG.sideG, m[0], { parent: g }); T.mesh(mG.topG, m[1], { parent: g, cast: false }); T.mesh(mG.ringG, mM.brass, { parent: g, cast: false }); T.mesh(mG.dish, m[2], { parent: g, cast: false }); return t.piece(g, '', { foot: 1.0, blobOp: .6 }); }, row = (q, k) => (t.port ? V(q * (-3.4 + k * .85), MT + MH / 2, q * (MF + .62)) : V(q * (MF + .72), MT + MH / 2, q * (MF - .5 - k * .9))), side = (s, k) => ({ p: row(own(s), k), floor: MT, q: turnOf(k + 30) });
  // 盤の横: 手前から、まだ置いていない自分の駒。取った相手の駒は、奥の端から
  const wants = (bd, hand, sel) => { const w = new Map(); bd.forEach((v, i) => { if (!v) return; const [x, z] = xz(i), up = sel === i; w.set('c' + i, { key: '' + (v - 1), pose: { p: V(x, MH / 2 + (up ? .17 : 0), z), q: turnOf(i), floor: 0, up }, cell: 'i' + i, make: mk(v - 1) }); }); for (const s of [0, 1]) { for (let k = 0; k < hand[s]; k++) w.set(`h${s}-${k}`, { key: '' + s, pose: side(s, k), cell: null, make: mk(s) }); const lost = 9 - hand[1 - s] - bd.filter((v) => v === 2 - s).length; for (let k = 0; k < lost; k++) w.set(`x${s}-${k}`, { key: '' + (1 - s), pose: side(s, 8 - k), cell: null, make: mk(1 - s) }); } return w; };
  const again = H.again(t, A), st = t.state, was = again || (!!st && st.h === A.handle && t.pieces.size > 0 && st.port === t.port), moved = was && moves > st.moves && b.last >= 0, fresh = was && (again || moved || (st.me === me && st.sg === sg)); let landAt = 0, doneAt = 0; if (moved && (st.me !== me || st.sg !== sg)) H.sync(t, wants(st.board, st.hand, -1), { fresh: false });
  // ---- 動き: 置く・飛ぶ = 縁をつまんで運び、後ろの縁から触れてパタッと寝かせる。隣へ = 指で押さえて、線の上を滑らせる。取る = つまみ上げて、盤の縁を越えて机へ
  const end = (e) => { doneAt = Math.max(doneAt, e); return e; }, snd = (ok, v, rate = 1) => { if (ok) A.sfx('WOOD', 0, { volume: v, rate: rate * (1 + (T.rnd(moves + Math.round(v * 50)) - .5) * .06) }); }, solids = (p) => { const L = MRIM.slice(); for (const q of t.pieces.values()) if (q !== p && q.slot != null && q.home) L.push({ x: q.home.p.x, z: q.home.p.z, r: .4, top: q.home.p.y + MH / 2 }); return L; };
  const trip = (a, to, obs, { low = .34, slow = 0 } = {}) => { const dx = to.p.x - a.p.x, dz = to.p.z - a.p.z, d = Math.hypot(dx, dz), o = { sp, dur: Math.max(150, 176 + 106 * Math.sqrt(d) + 14 * Math.max(0, d - 5) - (a.p.y > .25 ? 40 : 0) + slow) * sp, put: 52 * sp, tilt: .17, hit: .6, brake: .05, ...mrim(dx, dz) }; o.top = H.over(a, to, o, { r: .4, under: MH / 2 }, obs, Math.max(a.p.y, to.p.y + low)); return o; };
  const carry = (p, to, at, o, v, rate) => { const a = H.from(p); return end(H.carry(t, p, to, { ...trip(a, to, solids(p), o), ...(o && o.lag ? { lag: o.lag } : {}), at: Math.max(H.free(p, now), at), land: (z, ok) => snd(ok, v, rate) })); };
  const slide = (p, to, at, v) => {
    const a = H.from(p), d = H.dist(a, to), dn = a.p.y > to.p.y + .02 ? 80 * sp : 0, dur = (176 + 88 * d) * sp + dn * .5, e = Math.max(H.free(p, now), at) + dur; p.adj = false;
    t.go(p, to, { at: e - dur, dur, land: (z) => snd(Math.abs(performance.now() - e) < 250, v, 1.1), ease: (k, z, a, c) => { const x = k * dur, h = H.mj((x - dn * .5) / (dur - dn * .5)), y = dn ? Math.min(1, x / dn) : 1; z.g.position.set(a.p.x + (c.p.x - a.p.x) * h, a.p.y + (c.p.y - a.p.y) * y * y, a.p.z + (c.p.z - a.p.z) * h); z.g.quaternion.slerpQuaternions(a.q, c.q, h); } }); return end(e);
  };
  const off = (p, at, sd) => { const a = H.from(p), to = { p: H.outside(sd, 0, .5), q: T.yaw(0), floor: MT }; p.slot = p.cell = null; return end(H.carry(t, p, to, { ...trip(a, to, solids(p), { low: .5 }), put: 0, at: Math.max(H.free(p, now), at), land: (z) => t.drop(z) })); };
  const ended = !!A.view.outcome, near = (a, i) => { const [x, z] = xz(i); return Math.hypot(a.p.x - x, a.p.z - z) < .2 && a.p.y < .4; };
  const plan = !moved ? null : (c) => {
    const m = b.last;
    if (m >= 1000) { const p = c.take('c' + (m - 1000)); if (!p) return; const s = 1 - +p.key, slot = c.miss.find(([x]) => x.startsWith('x' + s)); if (!slot) return void off(p, now, own(s)); const w = c.need(slot[0]); c.adopt(p, slot[0], w); landAt = carry(p, w.pose, now, { low: .5, lag: .5, slow: ended ? 110 : 20 }, .4, .84); return; }
    const to = m >= 100 ? (m - 100) % 24 : m, f = m >= 100 ? Math.floor((m - 100) / 24) : -1, w = c.need('c' + to); if (!w) return; const p = f >= 0 ? c.take('c' + f) : c.take(`h${w.key}-${b.inHand[+w.key]}`); if (!p) return void c.miss.push(['c' + to, w]);
    c.adopt(p, 'c' + to, w); landAt = f >= 0 && MNEXT(f, to) && near(H.from(p), f) ? slide(p, w.pose, now, .5) : carry(p, w.pose, now, { low: f >= 0 ? .42 : .34 }, 1);
  };
  // 待った・2 手以上進んだ時: 手で元へ戻す(置いた駒は手元へ、取られていた駒は元の点へ。手元の数が変わる時は、盤の上の駒どうしを組にしない)
  const held = was && st.hand.join() === b.inHand.join(), match = (q, slot, w) => (q.slot == null || q.key !== w.key ? 1e9 : ({ cc: held ? 0 : 50, xh: 60, hx: 60 }[q.slot[0] + slot[0]] ?? 3) + Math.hypot(q.g.position.x - w.pose.p.x, q.g.position.z - w.pose.p.z) * .1), from = new Map(); for (const p of t.pieces.values()) from.set(p, p.slot || '');
  const move = (p, slot, w, i, at) => { const s0 = p ? from.get(p) : ''; if (!p) { p = w.make(); p.slot = slot; p.key = w.key; p.cell = w.cell; t.put(p, { p: H.outside(own(+w.key), w.pose.p.x / 18, .5), q: T.yaw(0), floor: MT }); } at = Math.max(at, H.free(p, now)) + i * (again ? 30 : 80) * sp; const t1 = s0[0] === 'c' && slot[0] === 'c' && MNEXT(idx(s0), idx(slot)) && near(H.from(p), idx(s0)) ? slide(p, w.pose, at, .4) : carry(p, w.pose, at, { low: .45 }, slot[0] === 'c' ? .7 : .4, slot[0] === 'c' ? 1 : .84); landAt = Math.max(landAt, t1); return at + (t1 - at) * .4; };
  const gone = (p) => { const at = H.free(p, now); return at + (off(p, at, own(+p.key)) - at) * .4; };
  let nb = 0; const adjust = (p, w) => { if (p.goal) { p.home = w.pose; return; } if (H.dist(H.from(p), w.pose) > .3) { landAt = Math.max(landAt, carry(p, w.pose, now + (again ? nb++ * 24 * sp : 0), { low: again ? (+p.key === me ? .4 : 1.1) : .3 }, again ? .3 : .6)); return; } H.shift(t, p, w.pose, (w.pose.up ? 110 : 120) * sp, { land: w.pose.up ? null : (z, ok) => snd(ok, .3) }); };
  H.sync(t, wants(b.board, b.inHand, sel), { fresh, reduce: quick, plan, pair: match, move, gone, adjust });
  // ---- 印。3 つそろった列は、端から順にはね、下りた駒から輪が付き、最後に金の線が伸びて光が流れる(取る駒を選ぶ間も)。取ったら線は消え、輪は次の手まで残る
  const M = [], at = (i, y = .022) => { const [x, z] = xz(i); return V(x, y, z); }, Z = { shape: 'spot', r: .53, thin: .13 }, dest = b.last >= 0 && b.last < 24 ? b.last : b.last >= 100 && b.last < 1000 ? (b.last - 100) % 24 : -1, can = (i) => T.mark('can', at(i), { shape: 'spot', r: .3, ring: true, thin: .17, op: 1 }), steps = []; t.fx = null; if (t.each) t.each.clear();
  if (dest >= 0) M.push(T.mark('last', at(dest), Z)); if (b.last >= 100 && b.last < 1000) M.push(T.mark('from', at(Math.floor((b.last - 100) / 24)), { shape: 'spot', r: .3 })); if (sel >= 0) M.push(T.mark('sel', at(sel), Z));
  for (let i = 0; i < 24; i++) { if ((sel >= 0 && legal.has(100 + sel * 24 + i)) || (legal.has(i) && !b.board[i])) M.push(can(i)); if (legal.has(1000 + i)) M.push(T.mark('cap', at(i), { shape: 'spot', r: .56, op: .6 })); }
  let tri = null, lines = [], line = ''; if (dest >= 0 && b.board[dest]) { const L = ML.filter((l) => l.includes(dest) && l.every((j) => b.board[j] === b.board[dest])).map((l) => (l[0] === dest ? l.slice().reverse() : l)); if (L.length) { tri = [...new Set(L.flat())]; lines = L; } } if (!tri && b.last >= 1000 && t.tri && t.tri.h === A.handle && t.tri.l.every((j) => b.board[j] === t.tri.v)) { tri = t.tri.l; lines = t.tri.ls; }
  if (tri) {
    const k = A.handle + ':' + tri.join(); if (moved && fresh && !quick && dest >= 0) t.mill = { k, t0: landAt + 130 * sp }; const r = t.mill && t.mill.k === k && !quick ? t.mill : null; t.tri = { h: A.handle, l: tri, ls: lines, v: b.board[tri[0]] };
    const t1 = (tri.length - 1) * 115 + 270 + 50, past = b.last >= 1000, out = past && !quick ? (t.triOut && t.triOut.k === A.handle + moves ? t.triOut : (t.triOut = { k: A.handle + moves, t0: now })) : null;
    tri.forEach((i, n) => { const m = T.mark('win', at(i, .012), { shape: 'spot', r: .53 }); M.push(m); if (r) steps.push([m, r.t0 + (n * 115 + 270) * sp]); });
    if (!past || out) line = lines.map((l) => streak(xz(l[0]), xz(l[2]), MH + .02, .15, r ? r.t0 + t1 * sp - now : -9999, 240 * sp, out ? out.t0 - now : null)).join('');
    if (moved && r && dest >= 0) { tri.forEach((i, n) => { const p = [...t.pieces.values()].find((z) => z.slot === 'c' + i), e = r.t0 + n * 115 * sp; if (!p) return; jump(t, p, .6, Math.max(e, H.free(p, now)), 270 * sp); A.sfx('WOOD', (e + 270 * sp - now) / sp, { volume: .46, rate: 1.16 + n * .03 }); }); end(r.t0 + (t1 + 240) * sp); }
  } else t.tri = null;
  const back = was && moves < st.moves; landAt = Math.max(landAt, was ? st.landAt || 0 : 0); H.marks(t, M, moved || back ? Math.max(landAt, doneAt) : landAt, /^(last|from|can|cap)$/);
  if (!moved && !back) for (const m of M) if (/can|cap/.test(m.userData.mark) && landAt <= now) { m.visible = true; m.userData.late = 0; }
  reveal(t, steps, now, sp);
  if (fresh && !quick && moves !== st.moves) { A.land(-1); A.anim(Math.max(0, doneAt - now) / sp + 30); }
  t.state = { h: A.handle, moves, board: b.board.slice(), hand: b.inHand.slice(), me, sg, port: t.port, landAt: Math.max(landAt, fresh && !moved && !back ? 0 : doneAt) };
  // ---- 押す所
  const mv = new Set(); for (const m of legal) if (m >= 100 && m < 1000) mv.add(Math.floor((m - 100) / 24)); const on = (i) => legal.has(1000 + i) || legal.has(i) || (sel >= 0 && legal.has(100 + sel * 24 + i)) || (b.board[i] === who + 1 && mv.has(i));
  let html = ''; for (let i = 0; i < 24; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, .95, .95], human && on(i), `${MP[i][0] + 1}-${MP[i][1] + 1}`); }
  const lay = (p) => { const a = H.from(p), to = p.home; H.carry(t, p, to, { ...trip(a, to, solids(p)), at: H.free(p, performance.now()), land: (z, ok) => snd(ok, .5) }); }, drag = human ? { lift: .35, cellAt: (p) => { let c = null, bd = .62; for (let i = 0; i < 24; i++) { const [x, z] = xz(i), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; c = 'i' + i; } } return c; }, can: (k) => b.board[idx(k)] === who + 1 && mv.has(idx(k)), ok: (k, to) => legal.has(100 + idx(k) * 24 + idx(to)),
    start: (k) => { const f = idx(k); A.sel = f; const l = [...t.marks.children].filter((m) => !/can|sel/.test(m.userData.mark)); l.push(T.mark('sel', at(f), Z)); for (let i = 0; i < 24; i++) if (legal.has(100 + f * 24 + i)) l.push(can(i)); t.setMarks(l); },
    to: (p, x, y, z) => { let top = y; for (const q of solids(p)) if (q.r) top = Math.max(top, y + (q.top + MH / 2 + .06 - y) * T.ss(1.2, .82, Math.hypot(q.x - x, q.z - z))); H.follow(t, p, x, top, z, p.home.q); }, drop: (k, to, p) => { p.goal = null; A.sel = null; return H.play(A, 100 + idx(k) * 24 + idx(to)); }, back: (k, p) => { p.goal = null; A.sel = null; A.redraw(); if (!p.segs.length && p.home) lay(p); } } : null;
  T.board(t, A, html + line, (e) => { if (e.i == null) return; const i = +e.i; if (legal.has(1000 + i)) return A.play(1000 + i); if (legal.has(i)) return A.play(i); if (sel >= 0 && legal.has(100 + sel * 24 + i)) { A.sel = null; if (!H.play(A, 100 + sel * 24 + i)) A.redraw(); return; } A.sel = b.board[i] === who + 1 && mv.has(i) && sel !== i ? i : null; A.redraw(); }, { drag });
  // ---- 始まり: 両者が 9 枚の山を持ち、画面の手前から奥へ送りながら、下の 1 枚ずつを並べて置いて行く(相手の山も手前から。奥から始めると、山が画面の上で切れる)
  if (!was && !moves && !quick && b.inHand[0] === 9 && b.inHand[1] === 9) {
    const L = [], spot = (s, k) => row(own(s), s === me || t.port ? k : 8 - k); for (const s of [me, 1 - me]) for (let k = 0; k < 9; k++) { const p = [...t.pieces.values()].find((q) => q.slot === `h${s}-${s === me || t.port ? k : 8 - k}`), a = spot(s, 0); if (!p) return true; const to = p.home; t.put(p, { p: V(a.x, a.y + k * MH, a.z), q: to.q, floor: MT + k * MH }); L.push([p, to, s, k]); }
    H.ready(t, () => {
      const t0 = performance.now() + 120, up = 130 * sp, all = 8 * 62 * sp, fall = 62 * sp, S1 = (x) => (x <= 0 ? 0 : x >= 1 ? 8 : 8 * (.55 * x + .45 * H.mj(x))), rel = (k) => { let a = 0, c = 1; for (let i = 0; i < 20; i++) { const m = (a + c) / 2; if (S1(m) < k) a = m; else c = m; } return up * .7 + c * all; }; let e1 = 0;
      for (const [p, to, s, k] of L) {
        if (p.gone || p.segs.length || p.home === to) continue; const g = t0 + (s === me ? 0 : 110 * sp); if (!k) { t.put(p, to); continue; } const r = rel(k), A0 = spot(s, 0), A8 = spot(s, 8), dur = r + fall, e = g + dur; e1 = Math.max(e1, e);
        t.go(p, to, { at: g, dur, land: () => snd(Math.abs(performance.now() - e) < 250, .17, .9), ease: (q, z) => { if (q >= 1) return t.pose(z, to); const x = q * dur, n = x >= r ? k : S1((x - up * .7) / all), h = .31 * H.mj(Math.min(1, x / up)), f = x > r ? ((x - r) / fall) ** 2 : 0, u = n / 8; z.g.position.set(A0.x + (A8.x - A0.x) * u, A0.y + (h + (k - n) * MH) * (1 - f), A0.z + (A8.z - A0.z) * u); z.floor = MT; } });
      }
      if (e1 && S.screen === 'play') A.anim((e1 - performance.now()) / sp);
    });
  }
  return true;
}
export const defs = (k, b) => [k === 'reversi' ? revDef : k === 'morris' ? morDef : goOf(k === 'gomoku' ? 15 : (b && b.n) || 9, k === 'gomoku')];
export const render = (b, A) => ({ reversi, go, gomoku: go, morris })[b.kind](b, A);
