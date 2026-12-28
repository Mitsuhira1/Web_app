/* クアルトの場面: 卓の上の木の盤(丸いくぼみ 16)、残りの駒は盤の横の台に、渡された駒は手前(相手は奥)の丸い台に立つ。
 * 駒の番号 0〜15 の 4 ビット: 1 = 濃い木、2 = 高い、4 = 四角い、8 = 上に穴。マスの間 = 1.12、盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V } = T;
const S = 1.12, B = 2.56, TY = -.52, RT = TY + .13, CT = TY + .11, HR = .455, HD = .065, HT = 1.36, HS = .74, PR = .305, PH = .272;
const cellXZ = (i) => [((i & 3) - 1.5) * S, ((i >> 2) - 1.5) * S];
let G = null, M = null, W = null;
function geoOf(id) { // 形 8 通り(高さ × 丸/四角 × 穴)
  const k = id >> 1; if (G[k]) return G[k]; const h = id & 2 ? HT : HS, hole = id & 8, r0 = .148, hd = .34, b = .035; let g;
  if (id & 4) {
    const o = T.rounded(T.rectPts(PH * 2, PH * 2), .045, 5), inner = hole ? [T.circlePts(r0 + .018, 32).map((p) => [p[0], p[1]])] : null, rings = [{ y: 0, d: .02, a: -.6 }, { y: .02, d: 0 }, ...[0, .35, .7, 1].map((t) => ({ y: h - b + Math.sin(t * Math.PI / 2) * b, d: b - Math.cos(t * Math.PI / 2) * b, a: t * Math.PI / 2 }))];
    g = T.loft(o, rings, { uvs: .42, hole: inner });
  } else { const p = [[PR - .02, 0], [PR, .02]]; for (const t of [0, .35, .7, 1]) p.push([PR - b + Math.cos(t * Math.PI / 2) * b, h - b + Math.sin(t * Math.PI / 2) * b]); p.push([PR - b - .001, h]); p.push([hole ? r0 + .018 : 0, h]); g = T.lathe(p, 48); }
  const l = [g]; if (hole) { const c = T.lathe([[r0 + .018, h], [r0 + .006, h - .006], [r0, h - .02], [r0, h - .021], [r0, h - hd], [r0 - .001, h - hd], [0, h - hd]], 32); l.push(c); }
  // 旋盤の模様は u が 1 周なので、木目の細かさを四角い駒とそろえる
  if (!(id & 4)) { const uv = l[0].attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .8, uv.getY(i) * h * .5); } if (hole) { const uv = l[1].attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .4, uv.getY(i) * .2); }
  return (G[k] = T.merge(l));
}
const pieceMesh = (id) => { const g = new THREE.Group(); T.mesh(geoOf(id), M[id & 1], { parent: g }); g.rotation.y = 0; return g; };
/** 残りの駒の置き場。横長: 左の台に明るい木、右の台に濃い木(外の列が高い駒)。縦長: 手前の 1 枚の台に 2 列 */
function rackAt(id, port) { const dark = id & 1, tall = id & 2, k = (id >> 2) & 3; if (port) return V((dark ? .33 + k * .66 : -.33 - (3 - k) * .66), RT, B + (tall ? 2.3 : 3.14)); return V((dark ? 1 : -1) * (B + (tall ? 1.83 : .83)), RT, (k - 1.5) * S * .98); }
const dishAt = (mine, port) => V(0, CT, (mine ? 1 : -1) * (B + (port ? .7 : .82)));

const def = {
  name: 'quarto', ink: ['#3a2814', '#6b5230'], bg: '#d9b98a', light: { at: [-5.4, 10.5, 5.2], key: 2.35, color: '#fff4e2', fill: .6, ground: '#c4a677', env: .5, span: 8, soft: 2.4 },
  need() { for (const k of ['oak', 'walnut', 'maple', 'rosewood']) T.tex(k); },
  build(sc) {
    P.oakTable(sc, TY); G = {}; const w = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep], rot: o.rot || 0 }), color, roughness: .4, clearcoat: .22, clearcoatRoughness: .3 }, o.m));
    M = [w('maple', 1, '#fff1d6', { m: { roughness: .42 } }), w('walnut', 1, '#8f6048', { m: { roughness: .36 } })];
    // 盤
    const top = w('maple', .24, '#bd8455'), floor = w('maple', .4, '#a06a42'), o = T.rounded(T.rectPts(B * 2, B * 2), .3, 10), holes = []; for (let i = 0; i < 16; i++) { const [x, z] = cellXZ(i); holes.push(T.circlePts(HR + .02, 44).map((p) => [p[0] + x, p[1] + z])); }
    const b = .07, rings = [{ y: TY + .1, d: .16 }, { y: TY + .12, d: .05 }, { y: TY + .2, d: 0 }, ...[0, .25, .5, .75, 1].map((t) => ({ y: -b + Math.sin(t * Math.PI / 2) * b, d: b - Math.cos(t * Math.PI / 2) * b, a: t * Math.PI / 2 }))]; sc.add(T.mesh(T.loft(o, rings, { uvs: 1, hole: holes }), top));
    const foot = w('maple', .3, '#93603d'); sc.add(T.mesh(T.slab(T.rectPts(B * 2 - .4, B * 2 - .4), .2, TY, TY + .12, .02), foot));
    const cup = T.lathe([[HR + .02, 0], [HR + .004, -.008], [HR, -.02], [HR, -HD + .03], [HR - .008, -HD + .008], [HR - .03, -HD], [0, -HD]], 48); for (let i = 0; i < 16; i++) { const [x, z] = cellXZ(i), m = T.mesh(cup, floor, { at: [x, 0, z] }); m.rotation.y = T.rnd(i) * 6; sc.add(m); }
    // くぼみのまわりと、盤の縁に、明るい木の細い筋
    sc.add(T.drawn(B * 2, B * 2, 150, (g) => { g.strokeStyle = '#f6dfb2'; g.lineWidth = .026; for (let i = 0; i < 16; i++) { const [x, z] = cellXZ(i); g.beginPath(); g.arc(x, z, HR + .062, 0, 7); g.stroke(); } const q = B - .2, r = .16; g.lineWidth = .03; g.beginPath(); g.roundRect(-q, -q, q * 2, q * 2, r); g.stroke(); })).position.y = .002;
    // 残りの駒の台・渡す駒の台
    const tray = (w1, d1) => { const g = new THREE.Group(); T.mesh(T.slab(T.rectPts(w1, d1), .2, TY, RT, .045), foot, { parent: g }); sc.add(g); return g; }, spots = (g, list, w1, d1) => { const m = T.drawn(w1, d1, 120, (c) => { c.strokeStyle = '#e4c792'; c.globalAlpha = .55; c.lineWidth = .02; for (const [x, z] of list) { c.beginPath(); c.arc(x, z, PR + .055, 0, 7); c.stroke(); } }); m.position.y = RT + .002; g.add(m); };
    sc.wide = [-1, 1].map((s) => { const g = tray(2.06, S * 4 + .34), cx = s * (B + 1.33); g.position.set(cx, 0, 0); spots(g, [...Array(8).keys()].map((k) => { const p = rackAt(k * 2 + (s > 0 ? 1 : 0), false); return [p.x - cx, p.z]; }), 2.06, S * 4 + .34); return g; });
    { const g = tray(5.62, 1.86), cz = B + 2.72; g.position.set(0, 0, cz); spots(g, [...Array(16).keys()].map((k) => { const p = rackAt(k, true); return [p.x, p.z - cz]; }), 5.62, 1.86); sc.tall = g; }
    const dish = T.lathe([[0, 0], [.6, 0], [.64, .02], [.655, .06], [.63, .1], [.6, .11], [.52, .11], [0, .11]], 56); sc.dish = [0, 1].map(() => { const m = T.mesh(dish, foot); sc.add(m); const r = T.drawn(1.2, 1.2, 120, (c) => { c.strokeStyle = '#f0d6a4'; c.lineWidth = .024; c.beginPath(); c.arc(0, 0, .47, 0, 7); c.stroke(); }); r.position.y = .113; m.add(r); return m; });
  },
  view({ port }) { const p = [[-B, 0, -B], [B, 0, -B], [-B, TY, B], [B, TY, B]]; if (port) return { pitch: 1.04, fov: 20, pts: [...p, [-2.82, TY, B + 3.62], [2.82, TY, B + 3.62], [0, 1.0, -B - .74], [-1, HT * .6, -B - .3], [1, HT * .6, -B - .3]], pad: [.004, .01, .008, .01], key: 'p' }; const x = B + 2.36; return { pitch: .98, fov: 18, pts: [...p, [-x, TY, B - .1], [x, TY, B - .1], [-x, RT + HT, -B + .2], [x, RT + HT, -B + .2], [0, TY, B + 1.42], [0, CT + HT, -B - .82]], pad: [.0, .006, .01, .006], key: 'w' }; },
  cell(ray, t, on, cx, cy) {
    let p = on(cx, cy, 0); if (!p) return null; if (Math.abs(p.x) < B && Math.abs(p.z) < B) { const c = Math.floor(p.x / S + 2), r = Math.floor(p.z / S + 2); return c < 0 || c > 3 || r < 0 || r > 3 ? null : 'c' + (r * 4 + c); }
    p = on(cx, cy, RT + .2); let k = null, bd = .5; for (let i = 0; i < 16; i++) { const q = rackAt(i, t.port), d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; k = 'r' + i; } } return k;
  },
  hover(k, t) {
    const i = +k.slice(1); if (k[0] === 'r') { const p = rackAt(i, t.port); return T.mark('hover', p.setY(RT + .012), { shape: 'spot', r: .45 }); } if (k[0] !== 'c' || t.b.chosenPiece < 0) return null;
    const [x, z] = cellXZ(i), g = new THREE.Group(); g.add(T.mark('hover', V(x, .008, z), { shape: 'spot', r: HR + .1 })); if (!t.dragging3) { const id = t.b.chosenPiece, m = P.ghost(geoOf(id), M[id & 1], 'q' + (id & 1)); m.position.set(x, -HD, z); g.add(m); } return g;
  },
};
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const Q = window.TWELVE; Q.prep(b, A); t.b = b; const port = t.port, me = b.me >= 0 ? b.me : A.mySeat, legal = A.legal, placing = b.phase === 'place' && b.chosenPiece >= 0;
  t.wide.forEach((g) => { g.visible = !port; }); t.tall.visible = port; [0, 1].forEach((m) => t.dish[m].position.copy(dishAt(m, port)).setY(TY));
  const mk = (id) => () => t.piece(pieceMesh(id), '', { foot: .98, blobOp: .55 });
  const wants = (b) => { const w = new Map(); for (let id = 0; id < 16; id++) { const c = b.board.indexOf(id); let pose, cell = null; if (c >= 0) { const [x, z] = cellXZ(c); pose = { p: V(x, -HD, z), floor: -HD }; } else if (id === b.chosenPiece && !(c >= 0)) { pose = { p: dishAt(b.turn === me, port), floor: CT + .004 }; cell = 'x'; } else if (b.usedMask & (1 << id)) continue; else { pose = { p: rackAt(id, port), floor: RT }; cell = 'r' + id; } pose.q = T.yaw(0); w.set('q' + id, { key: 'q' + id, pose, cell, make: mk(id) }); } return w; };
  const st = t.state, fresh = st && st.h === A.handle && t.pieces.size > 0 && st.port === port && st.me === me, moved = fresh && A.view.moves === st.mv + 1, now = performance.now(), sp = A.speed; let end = 0;
  // 動いた駒は 1 つだけ(台へ渡す / 盤へ置く)。ほかはそのまま
  let mover = -1; if (moved) mover = b.phase === 'place' ? b.chosenPiece : b.lastCell >= 0 && st.b.board[b.lastCell] < 0 ? b.board[b.lastCell] : b.chosenPiece; const want = wants(b); let hold = null; if (mover >= 0) { hold = want.get('q' + mover); const p = [...t.pieces.values()].find((q) => q.slot === 'q' + mover); if (p && hold && !A.reduce) { t.finish(); p.key = 'moving'; } else hold = null; }
  T.sync(t, want, { fresh, speed: sp, reduce: A.reduce, plan: !hold ? null : (c) => { const p = c.take('q' + mover), w = c.need('q' + mover); if (!p || !w) return; c.adopt(p, 'q' + mover, w); const far = Math.hypot(p.g.position.x - w.pose.p.x, p.g.position.z - w.pose.p.z); end = t.go(p, w.pose, { at: now, dur: (st.dragged ? 170 : 360 + far * 30) * sp, hop: st.dragged ? .06 : 1.25 }); } });
  if (end) { A.anim((end - now) / sp + 50); A.land(Math.max(0, (end - now) / sp - 25)); }
  const Mk = []; if (b.lastCell >= 0) { const [x, z] = cellXZ(b.lastCell); Mk.push(T.mark('last', V(x, .008, z), { shape: 'spot', r: HR + .1 })); }
  if (placing && A.canPlay) { const p = dishAt(b.turn === me, port); Mk.push(T.mark('able', V(p.x, CT + .012, p.z), { shape: 'spot', r: .53, ring: true, color: '#35cfe8', op: 1 })); }
  t.fx = null; if (b.winLine && b.winLine.length) { // そろった 4 つ: 端から順にはねて、金の輪が残る
    const l = b.winLine, k = A.handle + ':' + l.join(), first = t.won !== k && !A.reduce; t.won = k; const T0 = Math.max(now, end) + 120 * sp, rs = l.map((i) => { const [x, z] = cellXZ(i), m = T.mark('win', V(x, .012, z), { shape: 'spot', r: HR + .12 }); Mk.push(m); return m; });
    if (first) { A.anim((T0 - now) / sp + 1350); l.forEach((i, n) => { const p = [...t.pieces.values()].find((q) => q.slot === 'q' + b.board[i]); if (p) t.go(p, p.home, { at: T0 + n * 140 * sp, dur: 460 * sp, hop: .85, ease: 'plain' }); rs[n].visible = false; }); t.fx = (tn) => { let live = false; rs.forEach((m, n) => { const u = (tn - T0) / (140 * sp) - n - 2; m.visible = u > 0; if (u < 1) live = true; }); return live; }; }
  }
  t.setMarks(Mk, end); t.state = { h: A.handle, mv: A.view.moves, b, me, port, dragged: false };
  let html = ''; for (let i = 0; i < 16; i++) { const [x, z] = cellXZ(i), on = placing && legal.has(i); html += T.hit(`data-quarto-cell="${i}"${on ? ` data-m="${i}"` : ''}`, [x, 0, z, S, S], on, `${(i >> 2) + 1}行${(i & 3) + 1}列` + (b.board[i] < 0 ? '・空きマス' : '・' + Q.qName(b.board[i]))); }
  for (let i = 0; i < 16; i++) if (!(b.usedMask & (1 << i)) && i !== b.chosenPiece) { const p = rackAt(i, port), on = b.phase === 'pick' && legal.has(i); html += T.hit(`data-quarto-rack="${i}"${on ? ` data-m="${i}"` : ''}`, [p.x, p.y, p.z, .66, .66, i & 2 ? HT : HS], on, Q.qName(i) + 'を渡す'); }
  if (b.chosenPiece >= 0) { const p = dishAt(b.turn === me, port); html += T.hit('data-quarto-chosen="1"', [p.x, p.y, p.z, .7, .7, b.chosenPiece & 2 ? HT : HS], placing && A.canPlay, '渡された駒・' + Q.qName(b.chosenPiece)); }
  const drag = A.canPlay ? { lift: .5, can: (k) => k === 'x' && placing, ok: (k, to) => to[0] === 'c' && legal.has(+to.slice(1)), start: () => { t.dragging3 = true; }, cellAt: (p, t) => { const c = Math.floor(p.x / S + 2), r = Math.floor(p.z / S + 2); return c < 0 || c > 3 || r < 0 || r > 3 ? null : 'c' + (r * 4 + c); }, drop: (k, to) => { t.dragging3 = false; t.state.dragged = true; A.play(+to.slice(1)); return true; }, cancel: () => { t.dragging3 = false; } } : null;
  T.board(t, A, html, (d) => { if (A.canPlay && d.m != null && legal.has(+d.m)) A.play(+d.m); }, { drag, keyOf: (d) => (d.quartoCell != null ? 'c' + d.quartoCell : d.quartoRack != null ? 'r' + d.quartoRack : 'x') }); Q.acts(b, A); return true;
}
export const defs = () => [def];
