/* チェス・チェッカーの場面。1 マス = 1、盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V } = T;
const TY = -.5; // 卓の高さ
const { pair } = window.BOARDKIT;
// ------------------------------------------------------------ 盤
function boardOf(sc, { light, dark, line = '#1c0f09', frame, trim }) {
  const a = [], b = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) ((r + c) % 2 ? b : a).push([c - 3.5, r - 3.5]);
  sc.add(T.mesh(P.tiles(a), light, { cast: false })); sc.add(T.mesh(P.tiles(b), dark, { cast: false }));
  sc.add(T.drawn(8.3, 8.3, 96, (g) => { g.strokeStyle = line; g.lineWidth = .018; g.globalAlpha = .8; g.beginPath(); for (let i = 1; i < 8; i++) { g.moveTo(i - 4, -4); g.lineTo(i - 4, 4); g.moveTo(-4, i - 4); g.lineTo(4, i - 4); } g.stroke(); })).position.y = .001;
  // 縁: 内側の金の筋 → 段のある額ぶち
  sc.add(T.mesh(P.moulding(8, 8, [[0, -.02], [.0, .02, 1], [.075, .02, 1]], { r1: .02 }), trim)); // 筋
  sc.add(T.mesh(P.moulding(8.15, 8.15, [[0, -.05], [0, .085, 1], [.05, .125], [.13, .13, 1], [.15, .105, 1], [.24, .10], [.40, .095], [.52, .10, 1], [.54, .125, 1], [.62, .125], [.70, .09], [.73, .02], [.735, -.12, 1], [.78, -.14, 1], [.80, -.2], [.80, TY + .03]], { r0: .02, r1: .16 }), frame));
}
// ------------------------------------------------------------ 駒の形
// スマホでは駒が小さいので、丸みの分け方を粗くする(ふちのずれは 1 画素より小さい)
const SM = T.phone(), SEG = SM ? 26 : 42, CRV = SM ? 2 : 4;
const foot = (r) => [[0, 0, 1], [r * .96, 0, 1], [r, .02], [r, .055], [r * .965, .078, 1], [r * .90, .084, 1], [r * .935, .112], [r * .90, .15], [r * .74, .195], [r * .66, .212, 1]];
const ringG = (r, y, h) => T.lathe(T.curve([[r - .05, y - h / 2, 1], [r - .012, y - h / 2], [r, y], [r - .012, y + h / 2], [r - .05, y + h / 2, 1]], SM ? 2 : 3), SM ? 24 : 36);
const ball = (r, x, y, z) => { const g = new THREE.SphereGeometry(r, SM ? 10 : 20, SM ? 7 : 14); g.translate(x, y, z); return g; };
const L = (list) => T.lathe(T.curve(list, CRV), SEG);
function shapes() {
  const pawn = [T.merge([L([...foot(.285), [.165, .245], [.108, .34], [.088, .45, 1], [.150, .465, 1], [.156, .485], [.148, .505, 1], [.088, .52, 1], ...Array.from({ length: 9 }, (_, i) => { const t = -1.02 + (Math.PI / 2 + 1.02) * i / 8; return [Math.cos(t) * .138, .645 + Math.sin(t) * .138]; })])]), ringG(.292, .028, .036)];
  const rook = [T.merge([L([...foot(.335), [.245, .25], [.205, .36], [.196, .52], [.212, .60, 1], [.262, .615, 1], [.270, .64], [.262, .665, 1], [.235, .675, 1], [.232, .70], [.262, .77], [.268, .80, 1], [.178, .80, 1], [.172, .73, 1], [0, .722]]),
    ...Array.from({ length: 6 }, (_, i) => { const a0 = i * Math.PI / 3 + .17, a1 = a0 + Math.PI / 3 - .34, s = new THREE.Shape(); s.absarc(0, 0, .262, a0, a1, false); s.absarc(0, 0, .184, a1, a0, true); const g = new THREE.ExtrudeGeometry(s, { depth: .085, bevelEnabled: true, bevelSize: .006, bevelThickness: .008, bevelSegments: 2, curveSegments: 10 }); g.rotateX(-Math.PI / 2); g.translate(0, .795, 0); return g; })]), T.merge([ringG(.342, .028, .036), ringG(.276, .64, .038)])];
  const bish = [T.merge([L([...foot(.315), [.200, .245], [.128, .36], [.098, .48], [.094, .545, 1], [.10, .55, 1], [.09, .62], [0, .63]]), T.model('bishop'), ball(.042, 0, 1.012, 0)]), T.merge([ringG(.322, .028, .036), ringG(.165, .575, .044)])];
  const kni = [T.merge([L([...foot(.33).slice(0, 7), [.285, .155, 1], [0, .156]]), T.model('knight')]), ringG(.337, .028, .036)];
  const queen = [T.merge([L([...foot(.35), [.225, .26], [.150, .40], [.112, .58], [.104, .755, 1], [.16, .765, 1], [.165, .785], [.155, .80, 1], [.115, .815, 1], [.112, .88], [.140, .97], [.190, 1.06], [.222, 1.105, 1], [.196, 1.115, 1], [.150, 1.095], [.10, 1.115], [.045, 1.15], [0, 1.16]]), ...Array.from({ length: 9 }, (_, i) => ball(.033, Math.cos(i / 9 * 6.2832) * .207, 1.12, Math.sin(i / 9 * 6.2832) * .207))]), T.merge([ringG(.357, .028, .036), ringG(.182, .785, .046), ball(.052, 0, 1.195, 0)])];
  const cr = new THREE.Shape(); [[-.028, 0], [-.020, .062], [-.075, .055], [-.075, .118], [-.020, .111], [-.028, .178], [.028, .178], [.020, .111], [.075, .118], [.075, .055], [.020, .062], [.028, 0]].forEach(([x, y], i) => (i ? cr.lineTo(x, y) : cr.moveTo(x, y))); const cg = new THREE.ExtrudeGeometry(cr, { depth: .036, bevelEnabled: true, bevelSize: .009, bevelThickness: .011, bevelSegments: 2 }); cg.translate(0, 1.275, -.018);
  const king = [T.merge([L([...foot(.365), [.240, .27], [.160, .42], [.122, .62], [.114, .82, 1], [.172, .83, 1], [.178, .85], [.168, .865, 1], [.124, .88, 1], [.122, .95], [.150, 1.05], [.196, 1.15], [.206, 1.185, 1], [.196, 1.20, 1], [.150, 1.235], [.075, 1.262], [.045, 1.275, 1], [.03, 1.285], [0, 1.286]])]), T.merge([ringG(.372, .028, .036), ringG(.196, .85, .046), cg])];
  return { 1: pawn, 2: kni, 3: bish, 4: rook, 5: queen, 6: king };
}
let SH = null, MT = null;
function pieceMesh(v) { const k = Math.abs(v), g = new THREE.Group(), [a, b] = SH[k]; T.mesh(a, MT[v > 0 ? 0 : 1], { parent: g }); T.mesh(b, MT[2], { parent: g }); return g; }
const RAD = { 1: .285, 2: .33, 3: .315, 4: .335, 5: .35, 6: .365 };

const cFrom = (m) => m & 63, cTo = (m) => (m >> 6) & 63, cPro = (m) => (m >> 12) & 15, CN = { 5: 'クイーン', 4: 'ルーク', 3: 'ビショップ', 2: 'ナイト' };
const cell = (p, t) => { if (!p) return null; const c = Math.floor(p.x + 4), r = Math.floor(p.z + 4); if (c < 0 || c > 7 || r < 0 || r > 7) return null; return 'i' + (t.flip ? (7 - r) * 8 + 7 - c : r * 8 + c); };
const F = 4.96; // 盤の外の半分
const view = ({ port, mob }) => {
  const w = F, P = [[-w, 0, -w], [w, 0, -w], [-w, TY, w], [w, TY, w], [-w, 0, w], [w, 0, w]];
  if (port) return { pitch: 1.02, fov: 20, pts: [...P, [-4, .9, -w - 1.2], [4, .9, -w - 1.2], [-4, TY, w + 1.55], [4, TY, w + 1.55]], pad: [0, .008, 0, .008], key: 'p' };
  return { pitch: 1.0, fov: 19, pts: [...P, [6.62, TY, 4.6], [-6.62, TY, -4.6], [6.62, TY, 0], [-6.62, TY, 0], [-3.5, 1.05, -3.6], [3.5, 1.05, -3.6]], pad: [.0, .0, .012, .0], key: 'w' };
};
const chessDef = {
  name: 'chess', fine: true, phone: true, ink: ['#fff6e4', '#ecdcc2'], bg: '#5a2e24',
  light: { at: [-5.8, 10.5, -4.2], key: 2.45, color: '#fff3df', fill: .5, sky: '#fff8ec', ground: '#8a5a48', env: .46, span: 9.5 },
  need() { T.model('knight'); T.model('bishop'); for (const k of ['maple', 'walnut', 'rosewood', 'ornament']) T.tex(k, k === 'ornament' ? { color: false } : {}); T.tex('cloth'); },
  build(sc) {
    SH = shapes(); MT = [P.marble('#fbf7ee', '#bdb3a0', { rough: .24, k: .85, s: 3.4 }), P.marble('#2a2c32', '#8a8f9a', { rough: .22, k: .62, s: 3.0, thin: .8 }), P.gold()];
    P.ground(sc, TY - .06, 'hide', '#2e2422'); P.runner(sc, TY - .05, 15.4, { color: '#8f1424' });
    boardOf(sc, { light: T.std({ map: T.tex('maple'), color: '#f6e8cf', roughness: .36 }), dark: T.std({ map: T.tex('walnut'), color: '#9d7560', roughness: .34 }), frame: T.phy({ map: T.tex('rosewood'), color: '#c79a80', roughness: .34, clearcoat: .35, clearcoatRoughness: .25 }), trim: P.gold() });
  },
  view, cell: (ray, t, on, cx, cy) => cell(on(cx, cy, 0), t),
  hover(k, t) { const [x, z] = t.xz(+k.slice(1)); return T.mark('hover', V(x, .01, z)); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
};
// 取った駒の置き場。big = 歩以外の列
function sidePos(t, mine, big, n, cols = 8) {
  const s = mine ? 1 : -1; if (t.port) return V(s * (-3.55 + n * 1.0) * (big ? .98 : 1), TY + .055, s * (F + (big ? 1.18 : .5))); return V(s * (F + (big ? 1.22 : .52)), TY + .055, s * (4.35 - n * .78));
}
const INIT = { 1: 8, 2: 2, 3: 2, 4: 2, 5: 1 }, BIGAT = { 5: 0, 4: 1, 3: 3, 2: 5 };
function lost(cells, sign) { const now = {}; for (const v of cells) if (v * sign > 0) now[Math.abs(v)] = (now[Math.abs(v)] || 0) + 1; let ex = 0; const o = {}; for (const k of [2, 3, 4, 5]) { const d = INIT[k] - (now[k] || 0); if (d < 0) ex -= d; else o[k] = d; } o[1] = Math.max(0, 8 - (now[1] || 0) - ex); return o; }

function chess(b, A) {
  const t = T.show(chessDef, A); if (!t) return false; pair(A, '白', '#F6F2E8;border:1px solid #B9AC8C', '黒', '#15151A');
  const flip = t.flip = A.mySeat === 1, me = A.mySeat, xz = t.xz = (i) => { let r = i >> 3, c = i & 7; if (flip) { r = 7 - r; c = 7 - c; } return [c - 3.5, r - 3.5]; }, sel = A.sel, human = A.view.human, legal = A.view.legal;
  const targets = new Map(); if (sel != null && human) for (const m of legal) if (cFrom(m) === sel) { const q = cTo(m); (targets.get(q) || targets.set(q, []).get(q)).push(m); }
  const movable = new Set(human ? legal.map(cFrom) : []), lf = b.last >= 0 ? cFrom(b.last) : -1, lt = b.last >= 0 ? cTo(b.last) : -1;
  // ナイトは、鼻先が斜め前を向く(横顔が見える)
  const face = (v) => { const a = (v > 0) === (me !== 1) ? 1 : -1; return Math.abs(v) === 2 ? T.yaw(a > 0 ? 2.45 : -.70) : Math.abs(v) === 3 ? T.yaw(a > 0 ? 2.2 : -.9) : T.yaw(0); };
  const mk = (v) => () => t.piece(pieceMesh(v), '', { foot: RAD[Math.abs(v)] * 2.75, blobOp: .6 });
  const wants = (cells, sel) => {
    const w = new Map(); cells.forEach((v, i) => { if (!v) return; const [x, z] = xz(i); w.set('c' + i, { key: '' + v, pose: { p: V(x, sel === i && human ? .3 : 0, z), q: face(v), floor: 0 }, cell: 'i' + i, make: mk(v) }); });
    for (const sg of [1, -1]) { const L = lost(cells, sg), mine = (sg > 0 ? 0 : 1) !== me; for (const k of [1, 2, 3, 4, 5]) for (let n = 0; n < (L[k] || 0); n++) { const p = sidePos(t, mine, k > 1, k > 1 ? BIGAT[k] + n : n); w.set(`x${sg}-${k}-${n}`, { key: '' + k * sg, pose: { p, q: face(k * sg), floor: p.y, s: .94 }, cell: null, make: mk(k * sg) }); } }
    return w;
  };
  const st = t.state, fresh = st && st.h === A.handle && t.pieces.size > 0 && st.port === t.port, moved = fresh && b.last !== st.last && b.last >= 0, now = performance.now(), hold = moved && st.dragged === lf, sp = A.speed; let landAt = 0, end = 0, capAt = 0;
  if (moved && st.flip !== flip) T.sync(t, wants(st.cells, null), { fresh: true, reduce: true });
  T.sync(t, wants(b.board, sel), { fresh, speed: sp, reduce: A.reduce, plan: !moved ? null : (c) => {
    const w = c.need('c' + lt), p = c.take('c' + lf); if (!w || !p) return; const v = b.board[lt], kind = Math.abs(v), was = Math.abs(st.cells[lf]), kn = was === 2; let start = now;
    // 取られた駒: 先に持ち上げて、盤の外へ運んで置く(アンパッサンは、着いた所と別のマスの歩)
    let cap = c.take('c' + lt); if (!cap) for (const q of c.left) if (q.slot[0] === 'c' && +q.key * v < 0) { cap = q; c.left.delete(q); break; }
    if (cap) { const s0 = +cap.key; let slot = c.miss.find(([s, x]) => s[0] === 'x' && x.key === cap.key) || c.miss.find(([s]) => s.startsWith('x' + Math.sign(s0) + '-')); start = now + (hold ? 40 : 170) * sp; const d = 620 * sp;
      if (slot) { const wh = c.need(slot[0]); if (wh.key === cap.key) { c.adopt(cap, slot[0], wh); capAt = t.go(cap, wh.pose, { at: now, dur: d, hop: 1.5, ease: 'fly' }); } else { const n = c.make(slot[0], wh); n.g.visible = false; if (n.shadow) n.shadow.visible = false; cap.slot = null; cap.cell = null; capAt = t.go(cap, wh.pose, { at: now, dur: d, hop: 1.5, ease: 'fly', land: (z) => { n.g.visible = true; t.ground(n); t.drop(z); } }); } } }
    const [x0, z0] = [p.g.position.x, p.g.position.z], far = Math.hypot(x0 - w.pose.p.x, z0 - w.pose.p.z), d = (hold ? 160 : kn ? 460 : 320 + Math.min(far, 8) * 26) * sp;
    if (kind !== was) { // 昇格: 歩が着いてから、新しい駒に置きかえる
      const n = c.make('c' + lt, w); n.g.visible = false; n.shadow.visible = false; p.slot = null; p.cell = null; landAt = t.go(p, { ...w.pose, q: p.g.quaternion.clone() }, { at: start, dur: d, hop: .4 }); t.go(p, { p: w.pose.p.clone().add(V(0, 1.5, 0)), q: p.g.quaternion.clone(), s: .01 }, { dur: 240 * sp, hop: 0, ease: 'plain', land: (z) => t.drop(z) });
      end = t.go(n, w.pose, { at: landAt + 120 * sp, dur: 380 * sp, hop: 1.3, ease: 'drop', start: (q) => { q.g.visible = true; } });
    } else { c.adopt(p, 'c' + lt, w); landAt = t.go(p, w.pose, { at: start, dur: d, hop: hold ? .05 : kn ? 1.25 : .42 }); }
    if (kind === 6 && Math.abs((lt & 7) - (lf & 7)) === 2) { const rf = lt > lf ? lt + 1 : lt - 2, rt = lt > lf ? lt - 1 : lt + 1, rw = c.need('c' + rt), rp = c.take('c' + rf); if (rw && rp) { c.adopt(rp, 'c' + rt, rw); end = t.go(rp, rw.pose, { at: landAt - 40 * sp, dur: 420 * sp, hop: 1.4 }); A.sfx('WOOD', (end - now) / sp - 30, { volume: .7 }); } }
  } });
  if (moved && !A.reduce) { end = Math.max(end, landAt, capAt); A.anim((end - now) / sp + 60); A.land(Math.max(0, (landAt - now) / sp - 20)); if (capAt) A.sfx('WOOD', (capAt - now) / sp - 30, { volume: .55, rate: 1.1 }); }
  t.state = { h: A.handle, last: b.last, cells: b.board.slice(), flip, dragged: null, port: t.port };
  const M = [], at = (i, y = .006) => { const [x, z] = xz(i); return V(x, y, z); };
  if (lt >= 0) M.push(T.mark('last', at(lt)), T.mark('from', at(lf))); if (b.check && !A.view.outcome) { const k = b.board.indexOf(b.turn === 0 ? 6 : -6); if (k >= 0) M.push(T.mark('chk', at(k))); }
  if (sel != null && human) M.push(T.mark('sel', at(sel))); const enemy = (i) => b.board[i] && (b.board[i] > 0) !== (me === 0); for (const i of targets.keys()) M.push(T.mark(enemy(i) && A.caps ? 'cap' : 'can', at(i))); t.setMarks(M, moved ? end : 0);
  let html = ''; for (let i = 0; i < 64; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, 1], human && (targets.has(i) || movable.has(i)), 'abcdefgh'[i & 7] + (8 - (i >> 3))); }
  const moveTo = (from, i) => {
    const ms = from != null ? legal.filter((m) => cFrom(m) === from && cTo(m) === i) : []; if (!ms.length) return 0; if (ms.length === 1) { A.sel = null; A.play(ms[0]); return 1; }
    t.state.dragged = null; A.sheet(`<h2>何に変えますか</h2><div class="btns promo">${ms.map((m) => `<button class="btn" data-m="${m}">${CN[cPro(m)] || '成らない'}</button>`).join('')}</div>`, (el) => el.querySelectorAll('button[data-m]').forEach((x) => (x.onclick = () => { A.closeSheet(); A.sel = null; (A.playSoon || A.play)(+x.dataset.m); }))); return 2;
  };
  const code = (k) => +k.slice(1), drag = human ? { lift: .45, cellAt: (p, t) => cell(p, t), can: (k) => movable.has(code(k)), ok: (k, to) => legal.some((m) => cFrom(m) === code(k) && cTo(m) === code(to)), start: (k) => { const f = code(k); A.sel = f; const l = [...t.marks.children].filter((m) => !/can|cap|sel/.test(m.userData.mark)), seen = new Set(); l.push(T.mark('sel', at(f))); for (const m of legal) if (cFrom(m) === f && !seen.has(cTo(m))) { seen.add(cTo(m)); l.push(T.mark(enemy(cTo(m)) && A.caps ? 'cap' : 'can', at(cTo(m)))); } t.setMarks(l); }, drop: (k, to) => { t.state.dragged = code(k); const r = moveTo(code(k), code(to)); if (r === 2) { A.sel = null; A.redraw(); } return r > 0; }, cancel: () => { A.sel = null; A.redraw(); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (moveTo(sel, i)) return; A.sel = movable.has(i) && sel !== i ? i : null; A.redraw(); }, { drag }); return true;
}

// ------------------------------------------------------------ チェッカー
let CG = null, CM = null; const MH = .2;
function man(v) { const g = new THREE.Group(), m = CM[v >= 3 ? 1 : 0]; T.mesh(CG, m, { parent: g, at: [0, MH / 2, 0] }); if (v % 2 === 0) T.mesh(CG, m, { parent: g, at: [0, MH * 1.5 + .004, 0] }); return g; }
const checkDef = {
  name: 'checkers', phone: 1536, ink: ['#fff6e4', '#ecdcc2'], bg: '#35506e', light: { at: [-5.6, 11, -4.6], key: 2.4, color: '#fff4e2', fill: .56, ground: '#c09a6c', env: .42, span: 9.5 },
  need() { for (const k of ['maple', 'walnut', 'rosewood']) T.tex(k);  },
  build(sc) {
    CG = P.discGeo(.4, MH, { groove: [.82, .60, .34] }); CM = [T.phy({ color: '#26262a', roughness: .42, clearcoat: .25, clearcoatRoughness: .3 }), T.phy({ color: '#f2e9d3', roughness: .38, clearcoat: .3, clearcoatRoughness: .25 })];
    P.ground(sc, TY, 'twill', '#35506e'); boardOf(sc, { light: T.std({ map: T.tex('maple'), color: '#fbf0da', roughness: .38 }), dark: T.std({ map: T.tex('maple'), color: '#a3281f', roughness: .34 }), frame: T.phy({ map: T.tex('walnut'), color: '#6e4a3c', roughness: .36, clearcoat: .3, clearcoatRoughness: .3 }), trim: T.std({ color: '#ead9b4', roughness: .5 }), line: '#4a1a10' });
  },
  view: (o) => { const v = view(o); return Object.assign(v, { pitch: o.port ? 1.12 : 1.08, pts: v.pts.map(([x, y, z]) => [x, Math.min(y, .3), z]) }); }, cell: chessDef.cell, hover: chessDef.hover, cancel: chessDef.cancel,
};
function checkers(b, A) {
  const t = T.show(checkDef, A); if (!t) return false; pair(A, '黒', '#15151A', '白', '#F6F2E8;border:1px solid #B9AC8C');
  const flip = t.flip = A.mySeat === 1, me = A.mySeat, xz = t.xz = (i) => { let r = i >> 3, c = i & 7; if (flip) { r = 7 - r; c = 7 - c; } return [c - 3.5, r - 3.5]; }, human = A.view.human, paths = human ? b.paths : [];
  const prefix = Array.isArray(A.sel) && paths.some((p) => A.sel.every((v, j) => p[j] === v)) ? A.sel : null, cand = prefix ? paths.map((p, k) => [p, k]).filter(([p]) => prefix.every((v, j) => p[j] === v)) : [], next = new Set(cand.filter(([p]) => p.length > prefix.length).map(([p]) => p[prefix.length])), starts = new Set(paths.map((p) => p[0]));
  const mk = (v) => () => t.piece(man(v), '', { foot: 1.02, blobOp: .6 }), side = (v) => (v >= 3 ? 1 : 0);
  const wants = (cells, pre) => {
    const w = new Map(); cells.forEach((v, i) => { if (!v) return; let [x, z] = xz(i), y = 0; if (pre && pre[0] === i && human) { [x, z] = xz(pre[pre.length - 1]); y = .3; } w.set('c' + i, { key: '' + v, pose: { p: V(x, y, z), q: T.yaw(T.rnd(i) * 3), floor: 0 }, cell: 'i' + i, make: mk(v), alt: (q) => side(+q) === side(v) }); });
    for (const o of [0, 1]) { const n = 12 - cells.filter((v) => v && side(v) === o).length, mine = o !== me; for (let i = 0; i < n; i++) { const k = i % 6, l = Math.floor(i / 6), s = mine ? 1 : -1, p = t.port ? V(s * (-3.0 + k * 1.0 + l * .5), TY, s * (F + .52 + l * .8)) : V(s * (F + .55 + l * .92), TY, s * (4.2 - k * .92 - l * .46)); w.set(`x${o}-${i}`, { key: '' + (o ? 3 : 1), pose: { p, floor: TY, q: T.yaw(i * 1.3), s: .97 }, cell: null, make: mk(o ? 3 : 1) }); } } return w;
  };
  const st = t.state, lp = b.lastPath || [], sig = lp.join(), fresh = st && st.h === A.handle && t.pieces.size > 0 && st.port === t.port, moved = fresh && A.view.moves !== st.mv && lp.length > 1 && st.cells[lp[0]] && b.cells[lp[lp.length - 1]], now = performance.now(), sp = A.speed; let landAt = 0, end = 0;
  if (moved && st.flip !== flip) T.sync(t, wants(st.cells, null), { fresh: true, reduce: true });
  T.sync(t, wants(b.cells, prefix), { fresh, speed: sp, reduce: A.reduce, plan: !moved ? null : (c) => {
    const to = lp[lp.length - 1], w = c.need('c' + to), p = c.take('c' + lp[0]); if (!w || !p) return; const v0 = st.cells[lp[0]], v1 = b.cells[to], jump = Math.abs(lp[1] - lp[0]) > 9 || lp.length > 2, done = st.pre ? Math.max(0, st.pre.length - 1) : 0; let tt = now; // 自分で途中のマスまで進めてあれば、その続きから
    for (let k = Math.max(0, Math.min(done, lp.length - 2)); k < lp.length - 1; k++) { const [x, z] = xz(lp[k + 1]), last = k === lp.length - 2; tt = t.go(p, last ? { ...w.pose } : { p: V(x, 0, z), q: p.g.quaternion.clone(), floor: 0 }, { at: tt, dur: (st.dragged ? 150 : jump ? 340 : 330) * sp, hop: st.dragged ? .05 : jump ? .85 : .38, ease: jump ? 'fly' : 'hand' }); }
    landAt = tt; const gone = [...c.left].filter((q) => q.slot[0] === 'c' && side(+q.key) !== side(v0)); gone.forEach((q, k) => { c.left.delete(q); const s0 = side(+q.key), slot = c.miss.find(([s]) => s.startsWith('x' + s0)); const at = now + (landAt - now) * (k + .75) / gone.length; if (!slot) { t.drop(q); return; } const wh = c.need(slot[0]); if (+q.key % 2 === 0) { const n = c.make(slot[0], wh); n.g.visible = false; n.shadow.visible = false; q.slot = q.cell = null; end = Math.max(end, t.go(q, wh.pose, { at, dur: 560 * sp, hop: 1.4, ease: 'fly', land: (z) => { n.g.visible = true; t.ground(n); t.drop(z); } })); } else { c.adopt(q, slot[0], wh); end = Math.max(end, t.go(q, wh.pose, { at, dur: 560 * sp, hop: 1.4, ease: 'fly' })); } A.sfx('WOOD', (at - now) / sp + 530, { volume: .5, rate: 1.15 }); });
    if (v1 !== v0) { // 成り: もう 1 枚を上に重ねる
      const top = t.piece(man(v0), '', { foot: 0 }); top.g.position.copy(w.pose.p).setY(1.6); top.g.visible = false; const n = c.make('c' + to, w); n.g.visible = false; n.shadow.visible = false; p.slot = p.cell = null; end = Math.max(end, t.go(top, { p: w.pose.p.clone().setY(MH), q: w.pose.q }, { at: landAt + 80 * sp, dur: 320 * sp, hop: 1.3, ease: 'drop', start: (q) => { q.g.visible = true; }, land: (z) => { n.g.visible = true; t.ground(n); t.drop(z); t.drop(p); } }));
    } else c.adopt(p, 'c' + to, w);
  } });
  if (moved && !A.reduce) { end = Math.max(end, landAt); A.anim((end - now) / sp + 60); A.land(Math.max(0, (landAt - now) / sp - 20)); }
  t.state = { h: A.handle, mv: A.view.moves, cells: b.cells.slice(), flip, port: t.port, pre: prefix, dragged: false };
  const M = [], at = (i) => { const [x, z] = xz(i); return V(x, .006, z); }; if (lp.length) { M.push(T.mark('last', at(lp[lp.length - 1]))); for (const i of new Set(lp.slice(0, -1))) M.push(T.mark('from', at(i), { color: '#ffd27a', op: .5 })); }
  if (prefix) M.push(T.mark('sel', at(prefix[prefix.length - 1]))); else for (const i of starts) M.push(T.mark('able', at(i), { shape: 'spot', r: .485, color: '#7fe3f4', op: .85 })); for (const i of next) M.push(T.mark('can', at(i), { op: .5 })); t.setMarks(M, moved ? end : 0);
  let html = ''; for (let i = 0; i < 64; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, 1], human && (next.has(i) || starts.has(i)), 'abcdefgh'[i & 7] + (8 - (i >> 3))); }
  const step = (i) => { const np = prefix.concat(i), done = paths.findIndex((p) => p.length === np.length && p.every((v, j) => v === np[j])), longer = paths.some((p) => p.length > np.length && np.every((v, j) => p[j] === v)); if (done >= 0 && !longer) { A.sel = null; A.play(done); return; } A.sel = np; A.redraw(); };
  const code = (k) => +k.slice(1), drag = human ? { lift: .35, cellAt: (p, t) => cell(p, t), can: (k) => (prefix ? prefix.length > 1 ? code(k) === prefix[0] : starts.has(code(k)) : starts.has(code(k))), ok: (k, to) => { const pre = prefix && prefix.length > 1 ? prefix : [code(k)]; return paths.some((p) => pre.every((v, j) => p[j] === v) && p[pre.length] === code(to)); }, start: () => {}, drop: (k, to) => { const pre = prefix && prefix.length > 1 ? prefix : [code(k)], np = pre.concat(code(to)), done = paths.findIndex((p) => p.length === np.length && p.every((v, j) => v === np[j])), longer = paths.some((p) => p.length > np.length && np.every((v, j) => p[j] === v)); t.state.pre = pre; if (done >= 0 && !longer) { t.state.dragged = true; A.sel = null; A.play(done); return true; } A.sel = np; A.redraw(); return true; }, cancel: () => { A.redraw(); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (prefix && next.has(i)) return step(i); A.sel = starts.has(i) && !(prefix && prefix[0] === i && prefix.length === 1) ? [i] : null; A.redraw(); }, { drag }); return true;
}
export const defs = (k) => [k === 'chess' ? chessDef : checkDef];
export const render = (b, A) => (b.kind === 'chess' ? chess(b, A) : checkers(b, A));
