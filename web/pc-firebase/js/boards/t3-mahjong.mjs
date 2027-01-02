/* 麻雀の場面: 木の机の上の、くるみの縁とフェルトの卓。牌は 1 枚ずつ立体で、象牙色の表と琥珀色の背の 2 層(絵は assets/table3d/mj.webp。もとは FluffyStuff/riichi-mahjong-tiles、CC0)。
 * PC は、残りの山(王牌とドラ表示を含む)を積み、自分の手牌は手前の木の牌立てに並べる。スマホは手牌を下に大きく出すので、卓には山を置かず、河と鳴きと相手の手牌だけ。
 * 大きさの単位は牌の幅 = 1。卓の面が y = 0。席 k = 0 自分・1 右(下家)・2 向かい・3 左(上家)。席の向きの座標は、z = 卓の真ん中からその人の方へ、x = その人から見て右。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V } = T;
const H = 1.34, D = .84, PI = Math.PI, TY = -1.1, C = 3.05, R0 = 3.62, WZ = 8.72;
const X = (a) => new THREE.Quaternion().setFromAxisAngle(T.X, a), Zq = (a) => new THREE.Quaternion().setFromAxisAngle(T.Z, a), yaw = T.yaw;
/** 牌の絵の縮小版を、見た目の明るさのまま平均して作る(GPU 任せだと、筒子の細い線が明るく薄まって灰色に見える) */
function inkTex() {
  const src = T.tex('mj', { clamp: true }).image, lv = []; let c = src; while (c) { const w = Math.max(1, c.width >> 1), h = Math.max(1, c.height >> 1), d = document.createElement('canvas'); if (!lv.length) { d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); lv.push(d); c = d; continue; } d.width = w; d.height = h; const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); lv.push(d); c = w * h > 1 ? d : null; }
  const t = new THREE.CanvasTexture(lv[0]); t.mipmaps = lv; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
/** 席 k の向きの姿にする */
const seat = (k, x, y, z, q, s = 1) => ({ p: V(x, y, z).applyQuaternion(yaw(k * PI / 2)), q: yaw(k * PI / 2).multiply(q), s, floor: 0 });
const UP = new THREE.Quaternion(), DOWN = Zq(PI), YOKO = yaw(PI / 2);
const geoOf = new Map(); let bodyG = null, M = null;
const keyOf = (id, red) => (window.MJ.isRed(id, red) ? 34 + { 16: 0, 52: 1, 88: 2 }[id] : id >> 2);
function body() {
  if (bodyG) return bodyG; const o = T.rounded(T.rectPts(.985, H - .015), .1, 5), b = .055, a = -D / 2, m = a + .30, t = D / 2, arc = (y, s) => [0, .35, .7, 1].map((u) => ({ y: y + s * Math.sin(u * PI / 2) * b, d: b - Math.cos(u * PI / 2) * b, a: s * u * PI / 2 }));
  const lo = T.loft(o, [...arc(a + b, -1).reverse(), { y: m, d: 0 }], { base: true, cap: false }), hi = T.loft(o, [{ y: m, d: 0 }, ...arc(t - b, 1)]), paint = (g, c) => { const n = g.attributes.position.count, q = new THREE.Color(c), l = new Float32Array(n * 3); for (let i = 0; i < n; i++) l.set([q.r, q.g, q.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(l, 3)); return g; };
  const join = [paint(lo, '#d8912a'), paint(hi, '#f7efdc')], g = new THREE.BufferGeometry(), idx = []; let at = 0; for (const k of ['position', 'normal', 'uv', 'color']) { const it = k === 'uv' ? 2 : 3; g.setAttribute(k, new THREE.Float32BufferAttribute(join.flatMap((q) => [...q.attributes[k].array]), it)); } for (const q of join) { for (const i of q.index.array) idx.push(i + at); at += q.attributes.position.count; } g.setIndex(idx); return (bodyG = g);
}
function face(k) { let g = geoOf.get(k); if (!g) { g = T.flat(.985, H - .015); const u = g.attributes.uv, c = k % 10, r = Math.floor(k / 10); for (let i = 0; i < u.count; i++) u.setXY(i, (c + u.getX(i)) / 10, 1 - (r + 1 - u.getY(i)) / 4); g.translate(0, D / 2 + .004, 0); geoOf.set(k, g); } return g; }
const tile = (id, red, dim) => { const g = new THREE.Group(); T.mesh(body(), dim ? M.dim : M.body, { parent: g }); if (id != null) { const f = T.mesh(face(keyOf(id, red)), dim ? M.inkDim : M.ink, { parent: g, cast: false }); f.renderOrder = 1; } return g; };

// ---- 山: 136 枚。切れ目から、上・下・上・下…の順に取る。王牌は最後の 14 枚
const slotOf = (start, i) => { const j = (start + (i >> 1)) % 68, w = Math.floor(j / 17), c = j % 17; return { k: (4 - w) % 4, x: 8 - c + .72, top: !(i & 1) }; };
const wallPose = (start, i, open) => { const s = slotOf(start, i); return seat(s.k, s.x, D / 2 + (s.top ? D : 0), WZ, open ? UP : DOWN); };
const mix = (b, h) => { let n = b.round * 31 + b.honba * 17 + (b.dealer + 1) * 7; for (const c of String(h)) n = (n * 33 + c.charCodeAt(0)) >>> 0; return n % 68; };

const defs0 = {};
const def = (big) => defs0[big] || (defs0[big] = {
  name: 'mahjong' + (big ? '' : 's'), phone: 2048, ink: ['#fff6e4', '#ecdcc2'], bg: '#4a2f3c',
  light: { at: [-8, 16, 5], key: 2.25, color: '#fff5e6', fill: .6, sky: '#fffdf6', ground: '#8d9c80', env: .5, span: 18, soft: 2.6 },
  need() { for (const k of ['walnut']) T.tex(k); T.tex('mj', { clamp: true }); T.tex('felt', { rep: [9, 9] }); T.tex('felt-n', { color: false, rep: [9, 9] }); },
  build(sc) {
    P.ground(sc, TY, 'twill', '#4a2f3c'); bodyG = null; geoOf.clear(); const F = sc.F = big ? 11.9 : 9.3, w = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .4, clearcoat: .4, clearcoatRoughness: .2 }, o));
    const bo = { fin: false, vertexColors: true, roughness: .3, clearcoat: .55, clearcoatRoughness: .2 }, ink = { map: inkTex(), transparent: true, roughness: 1, envMapIntensity: .25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    M = { body: T.phy(bo), dim: T.phy({ ...bo, color: '#a8a49a' }), ink: T.std(ink), inkDim: T.std({ ...ink, opacity: .55 }) };
    const felt = T.std({ map: T.tex('felt', { rep: [9, 9] }), normalMap: T.tex('felt-n', { color: false, rep: [9, 9] }), color: '#2f7f5a', roughness: .95, envMapIntensity: .35 }), rim = w('walnut', 1, '#9a6c52');
    sc.add(T.mesh(T.flat(F * 2, F * 2), felt, { cast: false }));
    sc.add(T.mesh(P.moulding(F * 2, F * 2, [[0, -.05], [0, .18], [.03, .27], [.1, .31], [.62, .31], [.72, .28], [.78, .2], [.8, 0], [.78, TY + .12], [.7, TY]], { r0: .1, r1: .8, seg: 10, uvs: .11 }), rim));
    sc.add(T.mesh(P.moulding(F * 2, F * 2, [[.19, .311], [.2, .324], [.235, .324], [.245, .311]], { r0: .25, r1: .25, seg: 6 }), P.brass(), { cast: false }));
    // 真ん中の表示盤
    const box = T.phy({ fin: false, color: '#20242a', roughness: .38, clearcoat: .5, clearcoatRoughness: .25 }); sc.add(T.mesh(T.slab(T.rectPts(C * 2, C * 2), .34, 0, .22, .07), box));
    const px = Math.round(150 * T.fineness()); sc.lcd = document.createElement('canvas'); sc.lcd.width = sc.lcd.height = px * 6; sc.lcdT = new THREE.CanvasTexture(sc.lcd); sc.lcdT.colorSpace = THREE.SRGBColorSpace; sc.lcdT.anisotropy = 16;
    const m = T.mesh(T.flat(C * 2 - .3, C * 2 - .3), new THREE.MeshBasicMaterial({ map: sc.lcdT, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { cast: false, recv: false }); m.position.y = .224; m.renderOrder = 1; sc.add(m);
    // 山(並べる数が多いので、まとめて描く)
    if (big) { sc.wall = new THREE.InstancedMesh(body(), M.body, 136); sc.wall.castShadow = sc.wall.receiveShadow = true; sc.wall.frustumCulled = false; sc.add(sc.wall);
      // 牌立て: 手牌の下の段と、背を受ける斜めの板
      const s = T.loft(T.rounded(T.rectPts(1, 1.5), .02, 2), [{ y: 0, d: 0 }, { y: .2, d: 0 }, { y: .24, d: .02, a: 1.2 }], { uvs: .2 }), bk = T.loft(T.rounded(T.rectPts(1, .2), .02, 2), [{ y: 0, d: 0 }, { y: 1.05, d: 0 }, { y: 1.1, d: .03, a: 1.2 }], { uvs: .2 }); sc.rack = new THREE.Group(); T.mesh(s, rim, { parent: sc.rack }); const q = T.mesh(bk, rim, { parent: sc.rack, at: [0, .12, -.5] }); q.rotation.x = -LEAN; sc.add(sc.rack); }
    const st = T.slab(T.rectPts(2.6, .17), .03, 0, .07, .02); sc.stick = [0, 1, 2, 3].map((k) => { const g = new THREE.Group(); T.mesh(st, T.phy({ fin: false, color: '#f5f1e6', roughness: .35 }), { parent: g }); const d = T.mesh(P.inlay([T.circlePts(.055, 20).map((p) => [p[0], p[1]])], { y: .0715 }), P.lay(T.std({ color: '#c62f2a', roughness: .4 })), { parent: g, cast: false }); g.position.copy(V(0, .222, C - .17).applyQuaternion(yaw(k * PI / 2))); g.quaternion.copy(yaw(k * PI / 2)); sc.add(g); g.visible = false; return g; });
  },
  view({ sc }) { const F = sc.F; if (!big) return { pitch: 1.3, fov: 14, pts: [[-F - .7, 0, -F - .5], [F + .7, 0, -F - .5], [-F - .7, 0, F + .7], [F + .7, 0, F + .7]], pad: [.004, .004, .004, .004] }; return { pitch: 1.0, fov: 15, pts: [[-F - .4, .3, -F - .4], [F + .4, .3, -F - .4], [-F - .8, TY, F + .8], [F + .8, TY, F + .8]], pad: [.0, .0, .036, .0] }; },
  cell() { return null; }, hover() { return null; },
});
const LEAN = .56, HS = 1.5; // 手牌の傾き・大きさ
/** 表示盤の字。座標は真ん中が 0、幅 6 */
function drawLcd(t, c) {
  const { b, me, red, wind, A } = c, sig = JSON.stringify([b.round, b.honba, b.sticks, b.left, b.dora, b.turn, b.phase, b.dealer, me, document.fonts.check('40px "Yuji Boku"')]); if (t.lcdSig === sig) return; t.lcdSig = sig;
  const g = t.lcd.getContext('2d'), s = t.lcd.width / 6; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, t.lcd.width, t.lcd.width); g.setTransform(s, 0, 0, s, t.lcd.width / 2, t.lcd.width / 2); g.textAlign = 'center'; g.textBaseline = 'middle';
  const tx = (v, x, y, z, col, f = '700') => { g.font = `${f} ${z * 100}px "Zen Kaku Gothic New",sans-serif`; g.fillStyle = col; g.save(); g.translate(x, y); g.scale(.01, .01); g.fillText(v, 0, 0); g.restore(); };
  for (let k = 0; k < 4; k++) { const p = (me + k) % 4, on = p === b.turn && b.phase < 2; g.save(); g.rotate(-k * PI / 2); g.fillStyle = on ? '#ffb52e' : '#39414a'; g.beginPath(); g.roundRect(-1.05, 2.28, 2.1, .13, .06); g.fill(); tx(wind(p), -2.45, 2.42, .62, p === b.dealer ? '#ff7a5c' : '#e9e3d2'); g.restore(); }
  tx(`${b.round < 4 ? '東' : '南'}${b.round % 4 + 1}局`, 0, -1.22, .98, '#ffe2a0', '900'); tx(`残り ${b.left}`, 0, -.42, .56, '#dfe7ea'); tx(`${b.honba}本場・供託${b.sticks}`, 0, .16, .42, '#aeb9be');
  tx('ドラ', -2.08, 1.24, .4, '#aeb9be'); const im = T.tex('mj', { clamp: true }).image, cw = im.width / 10, ch = im.height / 4; for (let i = 0; i < 5; i++) { const x = -1.52 + i * .78, y = .74, id = b.dora[i]; g.fillStyle = id != null ? '#f7efdc' : '#8a6328'; g.beginPath(); g.roundRect(x, y, .72, .97, .08); g.fill(); if (id != null) { const k = keyOf(id, red); g.drawImage(im, (k % 10) * cw, Math.floor(k / 10) * ch, cw, ch, x, y, .72, .97); } }
  t.lcdT.needsUpdate = true;
}
/** 鳴いた牌: 右端(x1)から左へ詰めて並べる */
function meldPoses(list, k, x1, z, s) { const out = []; let x = x1; for (const m of list.slice()) { const w = m.tiles.length; m.tiles.forEach((id, i) => out.push([id, seat(k, x - (w - i - .5) * 1.005 * s, D / 2 * s, z, UP, s)])); x -= w * 1.005 * s + .22; } return out; }

function scene(c) {
  const { b, A, me, red, st, myTurn, legal, RIICHI, order } = c, big = !A.mob, t = T.show(def(big), A); if (!t) return false; const F = t.F, start = mix(b, A.handle), taken = 122 - b.left; drawLcd(t, c);
  const w = new Map(), put = (slot, id, pose, o = {}) => w.set(slot, { key: (id == null ? 'b' : 'f' + keyOf(id, red)) + (o.dim ? 'd' : ''), pose, cell: o.cell || null, id, make: () => t.piece(tile(id, red, o.dim), '', { foot: [1.25 * (pose.s || 1), 1.6 * (pose.s || 1)], blobOp: .34 }) });
  const OZ = big ? 10.55 : 8.5, lie = []; let lastAt = null;
  for (let k = 0; k < 4; k++) {
    const p = (me + k) % 4, decl = b.riichi[p], riv = b.rivers[p], side = decl != null ? riv.slice(riv.indexOf(decl)).find((x) => !b.claimed.includes(x)) : null, show = riv.filter((x) => !b.claimed.includes(x)); t.stick[k].visible = decl != null;
    let x = 0, row = -1; show.forEach((id, i) => { if (i % 6 === 0 && i < 18) { row++; x = -3.02; } const y = id === side, wd = y ? H : 1, pose = seat(k, x + wd / 2, D / 2, R0 + H / 2 + row * 1.37 + (y ? (H - 1) / 2 : 0), y ? YOKO : UP); x += wd + .006; put('r' + id, id, pose); if (id === b.lastDiscard) lastAt = { pose, y, k }; });
    const ms = k === 0 && big ? 1.12 : 1, mz = k === 0 ? (big ? F - .86 : OZ) : OZ + .15; for (const [id, pose] of meldPoses(b.melds[p], k, F - (k === 0 && big ? .3 : .5), mz, ms)) put('m' + id, id, pose);
    if (k) { const n = b.counts[p], x0 = b.melds[p].length ? -F + .9 : -n / 2; for (let i = 0; i < n; i++) put(`h${p}:${i}`, null, seat(k, x0 + i * 1.004 + .5 + (i === n - 1 && n % 3 === 2 ? .3 : 0), H / 2, OZ, X(PI / 2))); }
  }
  // 自分の手牌(PC)
  const mine = [], drawn = b.turn === me ? b.drawn : -1; if (big) { const n = order.length, ex = n % 3 === 2 ? .35 : 0, W = n * HS * 1.004 + ex, x0 = b.melds[me].length ? -F + .55 : -W / 2, z = F - 1.15, q = X(PI / 2 - LEAN); order.forEach((id, i) => { const on = st.tile === id, dim = myTurn && !legal.has(id + (st.riichi ? RIICHI : 0)), up = .24 + Math.cos(LEAN) * H * HS / 2 + Math.sin(LEAN) * D * HS / 2 - .06, l = on ? .46 : 0, pose = { p: V(x0 + (i + .5) * HS * 1.004 + (i === n - 1 ? ex : 0), up + Math.cos(LEAN) * l, z - Math.sin(LEAN) * l + .1), q, s: HS, floor: .24 }; put('t' + id, id, pose, { cell: 't' + id, dim }); mine.push([id, pose]); }); t.rack.scale.x = W + .3; t.rack.position.set(x0 + W / 2, 0, z + .1); t.rack.visible = n > 0; }
  // 動き
  const s0 = t.state, now = performance.now(), sp = A.speed, sum = b.rivers.reduce((a, r) => a + r.length, 0), deal = `${A.handle}:${b.round}:${b.honba}:${b.points}`, fresh = !!s0 && s0.h === A.handle && s0.deal === deal && s0.me === me; let end = now;
  const from = (i) => (big ? wallPose(start, Math.max(0, Math.min(135, i)), false) : { p: V(0, .7, 0), q: DOWN, s: 1, floor: 0 });
  T.sync(t, w, { fresh, speed: sp * .8, reduce: A.reduce, glide: false, plan: (o) => {
    let d = 0;
    // 切った牌: 手の中から河へ
    for (const [slot, n] of o.miss.slice()) if (slot[0] === 'r') { const k = b.rivers.findIndex((r) => r.includes(n.id)), rel = (k - me + 4) % 4, old = rel === 0 ? [...o.left].find((p) => p.slot === 't' + n.id) : [...o.left].filter((p) => p.slot && p.slot.startsWith(`h${k}:`)).pop(), v = o.need(slot), a = old ? { p: old.g.position.clone(), q: old.g.quaternion.clone(), s: old.g.scale.x, floor: old.floor } : seat(rel, T.rnd(sum) * 9 - 4.5, H / 2, OZ, X(PI / 2)); if (old) { o.left.delete(old); t.drop(old); } const p = o.make(slot, v); t.put(p, a); t.go(p, v.pose, { dur: 330 * sp, hop: 1.1, ease: 'hand' }); A.land(270); end = Math.max(end, now + 340 * sp); d = 250 * sp; }
    // 鳴いた牌: 河と手から
    for (const [slot, n] of o.miss.slice()) if (slot[0] === 'm') { const old = [...o.left].find((p) => p.slot === 'r' + n.id || p.slot === 't' + n.id) || [...o.left].filter((p) => p.slot && p.slot[0] === 'h').pop(), v = o.need(slot); const a = old && { p: old.g.position.clone(), q: old.g.quaternion.clone(), s: old.g.scale.x, floor: old.floor }; if (old) { o.left.delete(old); t.drop(old); } const p = o.make(slot, v); if (a) { t.put(p, a); t.go(p, v.pose, { dur: 360 * sp, hop: .9, ease: 'hand' }); end = Math.max(end, now + 370 * sp); } }
    // ツモ: 山から
    for (const [slot, n] of o.miss.slice()) if (slot[0] === 't' && !(s0.hand || []).includes(n.id) || slot[0] === 'h') { const v = o.need(slot), p = o.make(slot, v); t.put(p, from(taken - 1)); t.go(p, v.pose, { delay: d + 40 * sp, dur: 340 * sp, hop: 1.3, ease: 'hand' }); end = Math.max(end, now + d + 390 * sp); }
  } });
  // 配る: 山から 4 枚ずつ
  const begin = b.phase === 0 && !sum && b.melds.every((m) => !m.length) && t.dealt !== deal; if (begin) { t.dealt = deal; if (!A.reduce) { A.sfx('MJ_MIX', 0, { volume: .8 }); let last = 0; const by = [0, 1, 2, 3].map((k) => { const p = (b.dealer + k) % 4, rel = (p - me + 4) % 4; return rel === 0 ? (big ? order.map((id) => 't' + id) : []) : Array.from({ length: b.counts[p] }, (_, i) => `h${p}:${i}`); }), q = new Map([...t.pieces.values()].map((p) => [p.slot, p])); by.forEach((l, j) => l.forEach((slot, i) => { const p = q.get(slot), g = Math.floor(i / 4), at = now + (380 + Math.min(g, 3) * 260 + (i > 12 ? 260 : 0) + j * 60 + (i % 4) * 14) * sp, to = p && p.home; if (!p) return; t.put(p, from(i < 12 ? g * 16 + j * 4 + i % 4 : i === 12 ? 48 + j : 52)); t.go(p, to, { at, dur: 300 * sp, hop: 1.6, ease: 'hand' }); last = Math.max(last, at + 300 * sp); })); for (let g = 0; g < 4; g++) A.sfx('MJ', 520 + g * 260, { volume: .6 }); end = last; } }
  if (end > now) A.anim((end - now) / sp + 40);
  // 山
  if (big) { const m4 = new THREE.Matrix4(), one = V(1, 1, 1), nil = V(1e-4, 1e-4, 1e-4), open = new Set(); b.dora.forEach((id, i) => { if (id != null) open.add((65 - i) * 2); }); for (let i = 0; i < 136; i++) { const q = wallPose(start, i, open.has(i)); m4.compose(q.p, q.q, i < taken ? nil : one); t.wall.setMatrixAt(i, m4); } t.wall.instanceMatrix.needsUpdate = true; b.dora.forEach((id, i) => { const k = 'w' + i, old = t[k], q = id != null ? keyOf(id, red) : null; if (old && old.userData.k === q) return; if (old) old.removeFromParent(); t[k] = null; if (q == null) return; const f = T.mesh(face(q), M.ink, { cast: false }); f.userData.k = q; f.renderOrder = 1; t.add(f); t[k] = f; }); for (let i = 0; i < 5; i++) if (t['w' + i]) { const q = wallPose(start, (65 - i) * 2, true); t['w' + i].position.copy(q.p); t['w' + i].quaternion.copy(q.q); t['w' + i].visible = b.dora[i] != null; } }
  t.state = { h: A.handle, deal, me, hand: b.hand.slice() };
  const marks = []; if (lastAt && b.phase < 2) marks.push(T.mark('last', lastAt.pose.p.clone().setY(D + .02), { w: ((lastAt.k % 2) ^ lastAt.y ? H : 1) + .1, d: ((lastAt.k % 2) ^ lastAt.y ? 1 : H) + .1 })); t.setMarks(marks, end);
  let html = ''; for (const [id, q] of mine) html += T.hit(`data-t="${id}"`, [q.p.x, q.p.y, q.p.z, HS, .5, 0], myTurn, '手牌'); const info = `<div class="mjinfo">${c.info}${b.furiten ? '<em>フリテン</em>' : ''}</div>`;
  T.board(t, A, html, c.tap, { keyOf: (d) => 't' + d.t, wrap: (inner) => (A.mob ? c.mobile(inner) : `<div class="mjw3">${inner}${info}</div>`) }); return true;
}
export function render(b, A) { let ok = true; window.MJ.main(b, A, (c) => { ok = scene(c); }); return ok; }
export const defs = () => [def(!(window.MOBUI && window.MOBUI.on()))];
