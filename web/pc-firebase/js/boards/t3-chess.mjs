/* チェス・チェッカーの場面。1 マス = 1、盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as H from './t3-hand.mjs';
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

// ---- 駒の動き(2027-01-02 に全部作り直した)
// 重さの違い: 重い駒ほどゆっくり動き出し、低く運び、そっと置かれて、低い音がする。数は形と重りから(歩 = .6、キング = 1.25)
const MASS = { 1: .6, 2: .86, 3: .84, 4: .98, 5: 1.12, 6: 1.25 }, PITCH = { 1: 1.14, 2: 1.0, 3: 1.05, 4: .94, 5: .9, 6: .84 }, TALL = { 1: .785, 2: 1.125, 3: 1.055, 4: .89, 5: 1.25, 6: 1.465 };
const body = (k) => ({ r: RAD[k] * .94, lo: 0, hi: TALL[k], under: 0 });
const EDGE = [[4.47, 0, .48, 4.95], [-4.47, 0, .48, 4.95], [0, 4.47, 4.95, .48], [0, -4.47, 4.95, .48]].map(([x, z, hx, hz]) => ({ x, z, hx, hz, top: .135 })); // 盤の額ぶち
/** 負けた側が、自分のキングを指で倒す: 底の縁を支えに倒れ、滑りながら横になる。f.a = 倒れる向き(盤の向き)、f.s = 底の滑り方(0 = 滑らない、1 = よく滑る)。th = 傾き、ro = 倒れた後の転がり */
const LIE = Math.PI / 2 + .1426, ROLL = .16, KR = .365, KB = [[0, .37], [.14, .33], [.28, .24], [.45, .16], [.62, .125], [.8, .15], [.95, .16], [1.08, .18], [1.2, .206], [1.32, .09], [1.46, .08]];
const slid = (th, s) => s * (KR * (1 - Math.cos(th)) + .45 * Math.sin(th));
function tipped(pose, f, flip, th, ro = 0) {
  const a = f.a + (flip ? Math.PI : 0), x = Math.sin(a), z = Math.cos(a), h = H.hinge(pose, V(z, 0, -x), V(x * KR, 0, z * KR), th), d = slid(th, f.s), e = ro * KR * f.r;
  h.p.add(V(-x * d + z * e, .011 * th / LIE, -z * d - x * e)); h.q.multiply(T.yaw(-ro * f.r)).premultiply(T.yaw(-.14 * ro * f.r)); return { p: h.p, q: h.q, floor: 0 };
}
/** 倒れる向き: 相手の方へ。ほかの駒にぶつからず、盤からはみ出さない向きを探す(混んでいれば底を滑らせて、自分のマスの近くに横になる) */
function fallWay(cells, i, seat) {
  const at = (j) => [(j & 7) - 3.5, (j >> 3) - 3.5], [x, z] = at(i), near = cells.map((v, j) => (v && j !== i ? [...at(j), RAD[Math.abs(v)]] : null)).filter((q) => q && Math.hypot(q[0] - x, q[1] - z) < 2.9); let best = null, cost = 1e9;
  for (let n = 0; n < 32; n++) for (const s of [0, .3, .6, 1]) for (const r of [1, -1]) {
    const a = n / 16 * Math.PI, dx = Math.sin(a), dz = Math.cos(a), e = KR - slid(LIE, s), c = s * .8 + (1 - Math.cos(a - (seat === 0 ? Math.PI : 0))) * .5 + (r < 0 ? .01 : 0); if (c >= cost) continue;
    if (KB.every(([y, w]) => { const px = x + dx * (e + y) + dz * .06 * r, pz = z + dz * (e + y) - dx * .06 * r; return Math.abs(px) + w < 4.06 && Math.abs(pz) + w < 4.06 && near.every((q) => Math.hypot(px - q[0], pz - q[1]) > w + q[2] + .02); })) { cost = c; best = { i, a, s, r }; }
  }
  return best;
}

function chess(b, A) {
  const t = T.show(chessDef, A); if (!t) return false; pair(A, '白', '#F6F2E8;border:1px solid #B9AC8C', '黒', '#15151A');
  const flip = t.flip = A.mySeat === 1, me = A.mySeat, xz = t.xz = (i) => { let r = i >> 3, c = i & 7; if (flip) { r = 7 - r; c = 7 - c; } return [c - 3.5, r - 3.5]; }, sel = A.sel, human = A.view.human, legal = A.view.legal, out = A.view.outcome, moves = A.view.moves, sp = A.speed, now = performance.now(), quick = A.reduce || H.still(t, A);
  const targets = new Map(); if (sel != null && human) for (const m of legal) if (cFrom(m) === sel) { const q = cTo(m); (targets.get(q) || targets.set(q, []).get(q)).push(m); }
  const movable = new Set(human ? legal.map(cFrom) : []), lf = b.last >= 0 ? cFrom(b.last) : -1, lt = b.last >= 0 ? cTo(b.last) : -1;
  // ナイトは、鼻先が斜め前を向く(横顔が見える)
  const face = (v) => { const a = (v > 0) === (me !== 1) ? 1 : -1; return Math.abs(v) === 2 ? T.yaw(a > 0 ? 2.45 : -.70) : Math.abs(v) === 3 ? T.yaw(a > 0 ? 2.2 : -.9) : T.yaw(0); };
  const mk = (v) => () => t.piece(pieceMesh(v), '', { foot: RAD[Math.abs(v)] * 2.75, blobOp: .6 }), stand = (v, x, z) => ({ p: V(x, 0, z), q: face(v), floor: 0 }), mine = (v) => (v > 0 ? 0 : 1) === me;
  const st = t.state, fresh = !!st && st.h === A.handle && t.pieces.size > 0 && st.port === t.port, moved = fresh && moves > st.moves && b.last >= 0;
  // 「何に変えますか」の窓が出ている間は、歩を行き先まで運んで、つまんだまま待つ(取る時は、相手の駒の手前で)
  const ask = fresh && !moved && st.ask && human ? st.ask : null;
  const before = (x, z, from, d, y) => { const dx = from.x - x, dz = from.z - z, n = Math.hypot(dx, dz) || 1; return V(x + dx / n * d, y, z + dz / n * d); };
  // 詰み・投了: 負けた側のキングが倒れる
  const loser = out && out.winner >= 0 && /チェックメイト|降参/.test(out.reason || '') ? 1 - out.winner : -1, ki = loser >= 0 ? b.board.indexOf(loser === 0 ? 6 : -6) : -1, fall = ki < 0 ? null : fresh && st.fall && st.fall.i === ki ? st.fall : fallWay(b.board, ki, loser), falling = fall && fresh && !quick && fall !== st.fall;
  const wants = (cells, sel, ask, fall) => {
    const w = new Map(); cells.forEach((v, i) => {
      if (!v) return; const [x, z] = xz(i), k = Math.abs(v); let pose = stand(v, x + (T.rnd(i + 3) - .5) * .03, z + (T.rnd(i * 5 + 1) - .5) * .03);
      if (ask && ask.from === i) { const [x1, z1] = xz(ask.to), c = cells[ask.to]; pose = { ...pose, p: before(x1, z1, pose.p, c ? RAD[1] + RAD[Math.abs(c)] + .06 : 0, c ? .42 : .26), up: 1 }; } else if (sel === i && human) pose = { ...pose, p: pose.p.clone().setY(.34 - .1 * MASS[k]), up: 1 }; else if (fall && fall.i === i) pose = tipped(pose, fall, flip, LIE, ROLL);
      w.set('c' + i, { key: '' + v, pose, cell: 'i' + i, make: mk(v) });
    });
    for (const sg of [1, -1]) { const L = lost(cells, sg); for (const k of [1, 2, 3, 4, 5]) for (let n = 0; n < (L[k] || 0); n++) { const p = sidePos(t, !mine(sg), k > 1, k > 1 ? BIGAT[k] + n : n); w.set(`x${sg}-${k}-${n}`, { key: '' + k * sg, pose: { p, q: face(k * sg), floor: p.y }, cell: null, make: mk(k * sg) }); } }
    return w;
  };
  // ---- 押す所
  const at = (i, y = .006) => { const [x, z] = xz(i); return V(x, y, z); }, enemy = (i) => b.board[i] && (b.board[i] > 0) !== (me === 0);
  let html = ''; for (let i = 0; i < 64; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, 1], human && (targets.has(i) || movable.has(i)), 'abcdefgh'[i & 7] + (8 - (i >> 3))); }
  const moveTo = (from, to) => {
    const ms = from != null ? legal.filter((m) => cFrom(m) === from && cTo(m) === to) : []; if (!ms.length) return false; if (ms.length === 1) { A.sel = null; return H.play(A, ms[0]); }
    // 歩を行き先まで運んでから聞く(窓を開いている間は、対局の時計も動きも止まる)
    const a0 = t.state.ask; if (a0 && a0.from === from && a0.to === to) return true; const q = t.state.ask = { from, to, at: 0 }, mine = () => t.state && t.state.ask === q; A.sel = from; A.redraw();
    const open = () => { if (mine()) A.sheet(`<h2>何に変えますか</h2><div class="btns promo">${ms.map((m) => `<button class="btn" data-m="${m}">${CN[cPro(m)] || '成らない'}</button>`).join('')}</div>`, (el) => {
      if (!mine()) return A.closeSheet(); el.querySelectorAll('button[data-m]').forEach((x) => (x.onclick = () => { q.done = true; A.closeSheet(); A.sel = null; (A.playSoon || A.play)(+x.dataset.m); }));
      const look = () => { if (q.done || !mine()) return; if (A.sheetOpen()) return void setTimeout(look, 120); t.state.ask = null; A.sel = null; A.redraw(); }; setTimeout(look, 200); // 選ばずに閉じたら、歩を元のマスへ戻す
    }); };
    const ms1 = (q.at - performance.now()) / A.speed; if (ms1 > 8 && !A.reduce) A.later(ms1, open); else open(); return true;
  };
  const code = (k) => +k.slice(1), drag = human ? { lift: .45, cellAt: (p, t) => cell(p, t), can: (k) => movable.has(code(k)), ok: (k, to) => legal.some((m) => cFrom(m) === code(k) && cTo(m) === code(to)), start: (k) => { const f = code(k); t.state.ask = null; A.sel = f; const l = [...t.marks.children].filter((m) => !/can|cap|sel/.test(m.userData.mark)), seen = new Set(); l.push(T.mark('sel', at(f))); for (const m of legal) if (cFrom(m) === f && !seen.has(cTo(m))) { seen.add(cTo(m)); l.push(T.mark(enemy(cTo(m)) && A.caps ? 'cap' : 'can', at(cTo(m)))); } t.setMarks(l); },
    // ほかの駒の上を通る時は、その頭を越える高さまで持ち上げる
    to: (p, x, y, z) => { const r = RAD[kindOf(p)]; let top = y; for (const q of solids(p)) if (q.r) top = Math.max(top, y + (q.top + .06 - y) * T.ss(r + q.r + .42, r + q.r + .04, Math.hypot(q.x - x, q.z - z))); H.follow(t, p, x, top, z, p.home.q); },
    drop: (k, to, p) => { p.goal = null; return moveTo(code(k), code(to)); }, back: (k, p) => { p.goal = null; A.sel = null; A.redraw(); if (!p.segs.length) lay(p); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (moveTo(sel, i)) return; t.state.ask = null; A.sel = movable.has(i) && sel !== i ? i : null; A.redraw(); }, { drag });
  // ---- 動き
  let landAt = 0, doneAt = 0; const end = (e) => { doneAt = Math.max(doneAt, e); return e; }, kindOf = (p) => Math.abs(+p.key), snd = (ok, k, v) => { if (ok) A.sfx('CHESS', 0, { volume: v * (.72 + .26 * MASS[k]), rate: PITCH[k] * (1 + (T.rnd(moves + k) - .5) * .05) }); };
  const solids = (...skip) => { const L = EDGE.slice(); for (const q of t.pieces.values()) { if (skip.includes(q) || q.slot == null) continue; const o = (q.home || { p: q.g.position }).p, k = kindOf(q); L.push({ x: o.x, z: o.z, r: RAD[k] * .94, top: o.y + TALL[k] }); } return L; };
  /** k の駒を a から to へ運ぶ動き。low = 何も無い所での持ち上げ、obs = 通り道にある物、slow = 時間の足し */
  const trip = (k, a, to, obs, { low = .09, slow = 0, bow = null } = {}) => {
    const dx = to.p.x - a.p.x, dz = to.p.z - a.p.z, d = Math.hypot(dx, dz), m = MASS[k], o = { sp, bow, dur: Math.max(150, (206 + 116 * Math.sqrt(d + (bow ? 1.2 : 0)) + 15 * Math.max(0, d - 5)) * (.85 + .2 * m) - (a.p.y > .12 ? 46 : 0) + slow) * sp, put: (40 + 14 * m) * sp, tilt: .125 - .045 * m, hit: .6 - .2 * m, lean: Math.min(.09, .032 * d), ...H.rim(dx, dz, RAD[k] * .96) };
    o.top = H.over(a, to, o, body(k), obs, Math.max(a.p.y, to.p.y + low + Math.min(d, 7) * .012)); return o;
  };
  /** 画面の外(その人の手元)の姿 */
  const hand = (v, x = 0) => ({ p: H.outside(mine(v) ? 1 : -1, x, .5), q: face(v), floor: TY }), lay = (p, v = .5) => { const k = kindOf(p), a = H.from(p), to = p.home; end(H.carry(t, p, to, { ...trip(k, a, to, solids(p)), at: H.free(p, performance.now()), land: (z, ok) => snd(ok, k, v) })); };
  const off = (p, at, side = mine(+p.key) ? 1 : -1) => { const k = kindOf(p), a = H.from(p), to = { ...hand(+p.key), p: H.outside(side, 0, .5) }, o = trip(k, a, to, solids(p), { low: .5 }); p.slot = p.cell = null; end(H.carry(t, p, to, { ...o, put: 0, at, land: (z) => t.drop(z) })); return o; }; // 画面の外へ
  if (moved && st.flip !== flip) H.sync(t, wants(st.cells, null), { fresh: false }); // 手番ごとに向きを変える時は、まず前の盤を新しい向きに置き直してから動かす
  const plan = !moved ? null : (c) => {
    const w = c.need('c' + lt), p = c.take('c' + lf); if (!w || !p) { if (w) c.miss.push(['c' + lt, w]); if (p) c.left.add(p); return; }
    const v = b.board[lt], kind = Math.abs(v), v0 = st.cells[lf], was = Math.abs(v0), pro = kind !== was, ep = was === 1 && !st.cells[lt] && (lf & 7) !== (lt & 7), cap = c.take('c' + (ep ? (lf & 56) | (lt & 7) : lt)), t1 = H.free(p, now), to = pro ? stand(v0, w.pose.p.x, w.pose.p.z) : w.pose;
    const a = H.from(p), near = a.p.y > .12 && H.dist(a, to) < .75; let go = t1;
    if (!pro) c.adopt(p, 'c' + lt, w); else p.slot = p.cell = null;
    if (near && cap && !ep) { const back = { p: before(to.p.x, to.p.z, { x: xz(lf)[0], z: xz(lf)[1] }, RAD[was] + RAD[kindOf(cap)] + .1, Math.max(a.p.y, .4)), q: a.q, floor: 0 }; go = H.shift(t, p, back, 130 * sp, { soft: true }); a.p.copy(back.p); } // ドラッグで相手の駒の上まで運んだ時: 少し引いて、場所をあける
    const o = trip(was, a, to, solids(p, cap)); if (near && !cap) o.dur = Math.max(150 * sp, o.dur * .75);
    if (cap) { // 取る: 相手の駒を真上に抜き取り、入れかわりに自分の駒を置く。自分の駒が着く少し前まで、相手の駒は待つ
      const kc = kindOf(cap), s = c.miss.find(([s, x]) => s[0] === 'x' && x.key === cap.key), a1 = H.from(cap), t2 = H.free(cap, now); let pose, oc;
      if (s) { const wh = c.need(s[0]); pose = wh.pose; oc = trip(kc, a1, pose, solids(p, cap), { low: .5 }); c.adopt(cap, s[0], wh); } else { pose = { ...hand(+cap.key), p: H.outside(mine(v) ? 1 : -1, 0, .5) }; oc = { ...trip(kc, a1, pose, solids(p, cap), { low: .5 }), put: 0 }; cap.slot = cap.cell = null; }
      oc.lag = .5; const g = ep ? -o.dur * .82 : H.gap(H.path(a1, pose, oc), H.path(a, to, o), body(kc), body(was), { from: near ? 0 : -o.dur * .6, max: 420 * sp, step: 16 }), t3 = Math.max(near ? now : t2, go - g); go = Math.max(go, t3 + g);
      const e3 = end(H.carry(t, cap, pose, { ...oc, at: t3, land: (z, ok) => { if (s) snd(ok, kc, .42); else t.drop(z); } })), sx = s ? null : c.miss.find(([s]) => s.startsWith(`x${Math.sign(+cap.key)}-1-`));
      if (sx) { const wh = c.need(sx[0]), z0 = c.make(sx[0], wh, { ...hand(+cap.key), p: pose.p.clone() }); end(H.carry(t, z0, wh.pose, { ...trip(1, H.from(z0), wh.pose, solids(z0), { low: .3 }), at: e3 + 40 * sp, land: (z, ok) => snd(ok, 1, .42) })); } // 昇格していた駒は手元へ下げて、代わりに歩を置き場に置く
    }
    landAt = end(H.carry(t, p, to, { ...o, at: go, land: (z, ok) => snd(ok, was, 1) }));
    if (kind === 6 && Math.abs((lt & 7) - (lf & 7)) === 2) { // キャスリング: キングを置いた手で、ルークをキングの手前から回して隣へ
      const rw = c.need('c' + (lt > lf ? lt - 1 : lt + 1)), rp = c.take('c' + (lt > lf ? lt + 1 : lt - 2)); if (rw && rp) { c.adopt(rp, 'c' + (lt > lf ? lt - 1 : lt + 1), rw); landAt = end(H.carry(t, rp, rw.pose, { ...trip(4, H.from(rp), rw.pose, solids(rp), { low: .2, bow: [0, Math.sign(rw.pose.p.z) * .92] }), at: Math.max(H.free(rp, now), landAt - 90 * sp), land: (z, ok) => snd(ok, 4, 1) })); }
    }
    if (pro) { // 昇格: 歩を最後の列に置いてから、歩をどけて新しい駒を置く。新しい駒は、取られていた同じ駒があればそれを、無ければ手元から
      const sg = Math.sign(v), sx = c.miss.find(([s]) => s.startsWith(`x${sg}-1-`)); let n = [...c.left].find((q) => q.slot && q.slot[0] === 'x' && q.key === w.key); if (n) { c.left.delete(n); c.adopt(n, 'c' + lt, w); } else n = c.make('c' + lt, w, hand(v, w.pose.p.x / 16));
      const t4 = landAt + 70 * sp, an = H.from(n), on = trip(kind, an, w.pose, solids(n, p), { low: .4 }), wh = sx ? c.need(sx[0]) : null, pt = wh ? wh.pose : { ...hand(v0), p: H.outside(mine(v0) ? 1 : -1, .12, .5) }, op = trip(1, to, pt, solids(n, p), { low: .5 }); op.lag = .5; if (wh) c.adopt(p, sx[0], wh);
      const g = H.gap(H.path(to, pt, op), H.path(an, w.pose, on), body(1), body(kind), { from: -on.dur * .7, max: 420 * sp, step: 16 }); end(H.carry(t, p, pt, { ...op, put: wh ? op.put : 0, at: t4, land: (z, ok) => { if (wh) snd(ok, 1, .4); else t.drop(z); } })); landAt = end(H.carry(t, n, w.pose, { ...on, at: Math.max(now, t4 + g), land: (z, ok) => snd(ok, kind, 1) }));
    }
  };
  // 待った・2 手以上進んだ時: 実物と同じに、手で元へ戻す(同じ種類の駒の、近い方から)
  const back = fresh && moves < st.moves, tray = (s) => s[0] === 'x', match = (q, slot, w) => (q.slot == null || q.key !== w.key ? 1e9 : (tray(slot) === tray(q.slot) ? 0 : 3) + Math.hypot(q.g.position.x - w.pose.p.x, q.g.position.z - w.pose.p.z) * .1);
  // キャスリングを戻す時は、指した時の逆: ルークをキングの手前から回して戻し、空いた所をキングが戻る
  const uncast = new Map(); if (back) for (const sg of [1, -1]) { const k0 = st.cells.indexOf(6 * sg), k1 = b.board.indexOf(6 * sg); if (k0 >= 0 && k1 >= 0 && Math.abs(k0 - k1) === 2 && k0 >> 3 === k1 >> 3) uncast.set('c' + k1, 6).set('c' + (k0 > k1 ? k0 + 1 : k0 - 2), 4); }
  const move = (p, slot, w, i, at) => {
    const v = +w.key, k = Math.abs(v), unc = uncast.get(slot) === k; at += unc ? (k === 6 ? 250 * sp : 0) : i * 60 * sp; if (!p) { const s = tray(slot) ? !mine(v) : mine(v); p = w.make(); p.slot = slot; p.key = w.key; p.cell = w.cell; t.put(p, { ...hand(v), p: H.outside(s ? 1 : -1, w.pose.p.x / 16, .5) }); } else at = Math.max(at, H.free(p, now));
    const a = H.from(p), mid = (a.p.x + w.pose.p.x) / 2, o = trip(k, a, w.pose, unc && k === 6 ? solids(p).filter((q) => Math.abs(q.z - a.p.z) > .3 || Math.abs(q.x - mid) > .3) : solids(p), { low: unc && k === 6 ? .09 : .2, bow: unc && k === 4 ? [0, Math.sign(a.p.z) * .92] : null }); landAt = Math.max(landAt, end(H.carry(t, p, w.pose, { ...o, at, land: (z, ok) => snd(ok, k, tray(slot) ? .4 : .7) }))); return at + o.dur * .4;
  };
  const gone = (p) => { const at = H.free(p, now); return at + off(p, at).dur * .4; };
  const adjust = (p, w) => {
    const k = kindOf(p); if (p.goal) { p.home = w.pose; return; } const a = H.from(p), d = H.dist(a, w.pose);
    if (ask && p.slot === 'c' + ask.from) { const o = trip(k, a, w.pose, solids(p), { low: 0 }); ask.at = H.carry(t, p, w.pose, { ...o, put: 0, hit: .1, at: H.free(p, now) }); p.adj = true; return; }
    if (p.fade === 0 || (d > .5 && !w.pose.up)) { const o = trip(k, a, w.pose, solids(p), { low: p.fade === 0 ? .3 : .09, slow: p.fade === 0 ? 120 : 0 }); landAt = Math.max(landAt, end(H.carry(t, p, w.pose, { ...o, at: H.free(p, now), land: (z, ok) => { z.fade = 1; t.ground(z); snd(ok, k, .6); } }))); return; } // 倒れたキングを起こす・行き先まで運んでいた駒を戻す
    H.shift(t, p, w.pose, (w.pose.up ? 120 : 140) * (.8 + .25 * MASS[k]) * sp, { soft: d > .02, land: w.pose.up ? null : (z, ok) => snd(ok, k, .3) });
  };
  const sweep = H.again(t, A) ? H.clear(t, sp, .5) : null;
  H.sync(t, wants(b.board, sel, ask, falling ? null : fall), { fresh, reduce: quick, plan, adjust, pair: match, move, gone });
  if (!fresh || quick) for (const p of t.pieces.values()) { p.fade = fall && p.slot === 'c' + ki ? 0 : 1; t.ground(p); }
  if (falling) { const p = [...t.pieces.values()].find((q) => q.slot === 'c' + ki); if (p) { // 指で押されてゆっくり傾き、支えを越えると自分の重さで倒れる。盤に当たって小さくはね、少し転がって止まる
    const A0 = p.home, T1 = 520 * sp, T2 = 300 * sp, at = Math.max(H.free(p, now), (landAt || now) + 230 * sp), to = tipped(A0, fall, flip, LIE, ROLL); let hit = false;
    end(t.go(p, to, { at, dur: T1 + T2, ease: (k, q) => {
      const x = k * (T1 + T2), y = x - T1, u = y / (105 * sp), u2 = (y - 105 * sp) / (65 * sp), th = y < 0 ? LIE * Math.pow(x / T1, 2.5) : LIE - (u < 1 ? .062 * 4 * u * (1 - u) : u2 < 1 ? .018 * 4 * u2 * (1 - u2) : 0), ro = y < 0 ? 0 : ROLL * (1 - Math.pow(1 - y / T2, 2.2)), s = k >= 1 ? to : tipped(A0, fall, flip, th, ro); q.g.position.copy(s.p); q.g.quaternion.copy(s.q); q.fade = 1 - T.ss(0, .7, th);
      if (y >= 0 && !hit) { hit = true; if (performance.now() - at - T1 < 120) A.sfx('CHESS', 0, { volume: 1, rate: .76 }); }
    } })); } }
  if (fresh && !quick && (moves !== st.moves || falling)) { A.land(-1); A.anim(Math.max(0, doneAt - now) / sp + 30); }
  t.state = { h: A.handle, moves, last: b.last, cells: b.board.slice(), flip, port: t.port, ask, fall, landAt: Math.max(landAt, fresh ? st.landAt || 0 : 0) };
  // ---- 始まり: 両者が両手で、真ん中から左右へ、歩・奥の列の順に並べる
  if (!fresh && !moves && !quick) {
    const sides = [[], []]; for (const p of t.pieces.values()) { if (!p.slot) continue; const x = p.home.p.x, z = p.home.p.z, k = kindOf(p); sides[z > 0 ? 0 : 1].push({ p, k, n: (k === 1 ? 0 : 4) + Math.round(Math.abs(x) - .5), r: x > 0 ? 1 : 0 }); p.g.visible = false; }
    t.clearTo = 0; if (sweep) sweep(); // もう一度: 前の対局の駒を引き上げてから並べる
    H.ready(t, () => {
      const t0 = Math.max(performance.now() + 80, t.clearTo); let e1 = 0;
      sides.forEach((L, s) => { for (const q of L) { const { p, k } = q, to = p.home, a = { p: H.outside(s ? -1 : 1, to.p.x / 15, .7), q: to.q.clone(), floor: 0 }; if (p.gone || p.segs.length) continue; t.pose(p, a); const show = () => { p.g.visible = true; }, o = trip(k, a, to, [], { low: .42, slow: -60 }); e1 = Math.max(e1, H.carry(t, p, to, { ...o, lift: 40 * sp, lag: 0, at: t0 + (q.n * 84 + q.r * 30 + s * 12) * sp, start: show, land: (z, ok) => { show(); if (!s) snd(ok, k, q.r ? .3 : .42); } })); } });
      if (S.screen === 'play') A.anim((e1 - performance.now()) / sp);
    });
  }
  const M = [];
  if (lt >= 0) M.push(T.mark('last', at(lt)), T.mark('from', at(lf))); if (b.check && !out) { const k = b.board.indexOf(b.turn === 0 ? 6 : -6); if (k >= 0) M.push(T.mark('chk', at(k))); }
  if (sel != null && human) M.push(T.mark('sel', at(sel))); for (const i of targets.keys()) if (!ask || i === ask.to) M.push(T.mark(enemy(i) && A.caps ? 'cap' : 'can', at(i))); H.marks(t, M, t.state.landAt);
  return true;
}

// ------------------------------------------------------------ チェッカー
let CG = null, CM = null; const MH = .2, UP = MH + .004, DISC = { r: .4, lo: 0, hi: MH, under: 0 }, STACK = { r: .4, lo: 0, hi: MH + UP, under: 0 };
const disc = (o) => { const g = new THREE.Group(); T.mesh(CG, CM[o], { parent: g, at: [0, MH / 2, 0] }); return g; };
/** キングの上の 1 枚は、下の 1 枚に乗せて一緒に動かす(運ばれて乗る・外される間だけ、別に動く) */
function ride(t) {
  let live = false; for (const p of t.pieces.values()) {
    const q = p.on; if (!q || q.gone) continue; if (p.segs.length) { live = true; continue; } if (q.segs.length || q.goal) live = true;
    p.g.quaternion.copy(q.g.quaternion); p.g.position.set(0, UP, 0).applyQuaternion(q.g.quaternion).add(q.g.position); p.g.visible = q.g.visible;
  } return live;
}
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
  const flip = t.flip = A.mySeat === 1, me = A.mySeat, xz = t.xz = (i) => { let r = i >> 3, c = i & 7; if (flip) { r = 7 - r; c = 7 - c; } return [c - 3.5, r - 3.5]; }, human = A.view.human, paths = human ? b.paths : [], moves = A.view.moves, sp = A.speed, now = performance.now(), quick = A.reduce || H.still(t, A);
  const prefix = Array.isArray(A.sel) && paths.some((p) => A.sel.every((v, j) => p[j] === v)) ? A.sel : null, cand = prefix ? paths.map((p, k) => [p, k]).filter(([p]) => prefix.every((v, j) => p[j] === v)) : [], next = new Set(cand.filter(([p]) => p.length > prefix.length).map(([p]) => p[prefix.length])), starts = new Set(paths.map((p) => p[0]));
  const side = (v) => (v >= 3 ? 1 : 0), king = (v) => v === 2 || v === 4, mk = (o) => () => t.piece(disc(o), '', { foot: 1.02, blobOp: .6 }), own = (o) => (o === me ? 1 : -1), idx = (sl) => +sl.slice(1);
  const heap = (o, i) => { const k = i % 6, l = Math.floor(i / 6), s = -own(o); return t.port ? V(s * (-3.0 + k * 1.0 + l * .5), TY, s * (F + .52 + l * .8)) : V(s * (F + .55 + l * .92), TY, s * (4.2 - k * .92 - l * .46)); };
  // 駒は 1 枚ずつ(c = 盤の上、k = キングの上の 1 枚、x = 取られた駒の山)。山から 1 枚取ってキングにするので、山の数は「盤に無い枚数」
  const wants = (cells, pre) => {
    const w = new Map(), n = [0, 0]; cells.forEach((v, i) => {
      if (!v) return; const o = side(v); let [x, z] = xz(i), y = 0, up = 0; if (pre && pre[0] === i && human) { if (pre.length > 1) [x, z] = xz(pre[pre.length - 1]); else { y = .2; up = 1; } }
      const pose = { p: V(x + (T.rnd(i + 3) - .5) * .04, y, z + (T.rnd(i * 5 + 1) - .5) * .04), q: T.yaw(T.rnd(i) * 3), floor: 0, fade: 1, up }; n[o]++; w.set('c' + i, { key: '' + o, pose, cell: 'i' + i, make: mk(o) });
      if (king(v)) { n[o]++; w.set('k' + i, { key: '' + o, pose: { p: pose.p.clone().setY(y + UP), q: pose.q, fade: 0, up }, cell: null, make: mk(o) }); }
    });
    for (const o of [0, 1]) for (let i = 0; i < 12 - n[o]; i++) w.set(`x${o}-${i}`, { key: '' + o, pose: { p: heap(o, i), floor: TY, fade: 1, q: T.yaw(i * 1.3) }, cell: null, make: mk(o) }); return w;
  };
  const st = t.state, lp = b.lastPath || [], fresh = !!st && st.h === A.handle && t.pieces.size > 0 && st.port === t.port, moved = fresh && moves > st.moves && lp.length > 1, at = (i) => { const [x, z] = xz(i); return V(x, .006, z); };
  // ---- 押す所
  let html = ''; for (let i = 0; i < 64; i++) { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, 1, 1], human && (next.has(i) || starts.has(i)), 'abcdefgh'[i & 7] + (8 - (i >> 3))); }
  const play = (np, redraw = true) => { const done = paths.findIndex((p) => p.length === np.length && p.every((v, j) => v === np[j])), longer = paths.some((p) => p.length > np.length && np.every((v, j) => p[j] === v)); if (done >= 0 && !longer) { const s0 = A.sel; A.sel = null; if (H.play(A, done)) return true; A.sel = s0; return false; } A.sel = np; if (redraw) A.redraw(); return true; };
  const code = (k) => +k.slice(1), cur = (k) => (prefix && prefix.length > 1 ? prefix : [code(k)]), drag = human ? { lift: .35, cellAt: (p, t) => cell(p, t), can: (k) => (prefix && prefix.length > 1 ? code(k) === prefix[0] : starts.has(code(k))), ok: (k, to) => { const pre = cur(k); return paths.some((p) => pre.every((v, j) => p[j] === v) && p[pre.length] === code(to)); },
    start: (k) => { const pre = cur(k); A.sel = pre; t.state.pre = pre; const l = [...t.marks.children].filter((m) => !/can|sel|able/.test(m.userData.mark)), seen = new Set(); l.push(T.mark('sel', at(pre[pre.length - 1]))); for (const p of paths) if (p.length > pre.length && pre.every((v, j) => p[j] === v)) seen.add(p[pre.length]); for (const i of seen) l.push(T.mark('can', at(i), { op: .5 })); t.setMarks(l); },
    to: (p, x, y, z) => { let top = y; for (const q of solids(p)) if (q.r) top = Math.max(top, y + (q.top + .06 - y) * T.ss(1.2, .82, Math.hypot(q.x - x, q.z - z))); H.follow(t, p, x, top, z, p.home.q); riding(); },
    drop: (k, to, p) => { p.goal = null; t.state.pre = cur(k); return play(cur(k).concat(code(to))); }, back: (k, p) => { p.goal = null; if (!(prefix && prefix.length > 1)) A.sel = null; A.redraw(); if (!p.segs.length) lay(p); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (prefix && next.has(i)) return play(prefix.concat(i)); A.sel = starts.has(i) && !(prefix && prefix[0] === i && prefix.length === 1) ? [i] : null; A.redraw(); }, { drag });
  // ---- 動き: 平たい駒は縁をつまんで低く運び、後ろの縁から触れてパタッと寝かせる。跳ぶ時は、跳んだ先のマスを 1 つずつ打つ
  const riding = () => { t.ride = t.ride || (() => ride(t)); H.every(t, t.ride); };
  let landAt = 0, doneAt = 0; const end = (e) => { doneAt = Math.max(doneAt, e); return e; }, snd = (ok, v, rate = 1) => { if (ok) A.sfx('WOOD', 0, { volume: v, rate: rate * (1 + (T.rnd(moves + Math.round(v * 50)) - .5) * .06) }); };
  const solids = (...skip) => { const L = EDGE.slice(); for (const q of t.pieces.values()) { if (skip.includes(q) || skip.includes(q.on) || q.slot == null) continue; const o = (q.home || { p: q.g.position }).p; L.push({ x: o.x, z: o.z, r: .4, top: o.y + MH }); } return L; };
  const trip = (a, to, obs, { low = .13, slow = 0, tap = false, flat = false } = {}) => {
    const dx = to.p.x - a.p.x, dz = to.p.z - a.p.z, d = Math.hypot(dx, dz), o = { sp, dur: Math.max(150, 178 + 108 * Math.sqrt(d) + 15 * Math.max(0, d - 5) - (a.p.y > .12 ? 40 : 0) + slow) * sp, put: flat ? 0 : (tap ? 30 : 50) * sp, tilt: tap ? .1 : .15, hit: .62, brake: tap ? .02 : .05, ...H.rim(dx, dz, .39) };
    o.top = H.over(a, to, o, DISC, obs, Math.max(a.p.y, to.p.y + low)); return o;
  };
  const hand = (o, x = 0) => ({ p: H.outside(own(o), x, .5), q: T.yaw(0), floor: TY, fade: 1 }), crownOf = (p) => [...t.pieces.values()].find((q) => q.on === p && !q.gone), ready = (p) => { const k = crownOf(p); return Math.max(H.free(p, now), k && k.segs.length ? k.segs[k.segs.length - 1].t1 : now); };
  const lay = (p, v = .5) => { const a = H.from(p), to = p.home; end(H.carry(t, p, to, { ...trip(a, to, solids(p)), at: H.free(p, performance.now()), land: (z, ok) => snd(ok, v) })); riding(); };
  const off = (p, at, sd) => { const a = H.from(p), to = { ...hand(0), p: H.outside(sd, 0, .5) }, o = trip(a, to, solids(p), { low: .5, flat: true }); p.slot = p.cell = p.on = null; end(H.carry(t, p, to, { ...o, at, land: (z) => t.drop(z) })); return o; };
  if (moved && st.flip !== flip) H.sync(t, wants(st.cells, null), { fresh: false });
  const plan = !moved ? null : (c) => {
    const f = lp[0], to = lp[lp.length - 1], p = f === to ? [...t.pieces.values()].find((q) => q.slot === 'c' + to) : c.take('c' + f), w = f === to ? p && { key: p.key, pose: wants(b.cells, null).get('c' + to).pose, cell: p.cell } : c.need('c' + to); if (!w || !p) { if (w) c.miss.push(['c' + to, w]); if (p) c.left.add(p); return; } // 一回りして元のマスへ戻る手もある
    const o = +p.key, kp = f === to ? null : c.take('k' + f), kw = f === to ? null : c.need('k' + to); let tt = ready(p), a = H.from(p); c.adopt(p, 'c' + to, w); if (kp && kw) { c.adopt(kp, 'k' + to, kw); kp.home = kw.pose; } const big = !!crownOf(p);
    const pre = st.pre && st.pre.length > 1 && st.pre.every((v, j) => lp[j] === v) ? st.pre.length - 1 : 0, caps = []; // 自分で途中のマスまで進めてあれば、その続きから
    for (let k = 0; k < lp.length - 1; k++) {
      const jump = Math.abs(lp[k + 1] - lp[k]) > 9, last = k === lp.length - 2, [x, z] = xz(lp[k + 1]), g = last ? w.pose : { p: V(x, 0, z), q: a.q.clone(), floor: 0 }; if (jump) caps.push((lp[k] + lp[k + 1]) / 2); if (k < pre) continue;
      tt = H.carry(t, p, g, { ...trip(a, g, solids(p), { low: jump ? .4 : .13, tap: !last, slow: big ? 20 : 0 }), at: tt, land: (q, ok) => snd(ok, last ? 1 : .8, big ? .88 : 1) }); a = g;
    }
    landAt = end(tt); let n = 0;
    for (const i of caps) for (const q of [c.take('k' + i), c.take('c' + i)]) { // 跳び終えてから、取った駒を跳んだ順に集める。キングは上の 1 枚から
      if (!q) continue; const t1 = Math.max(H.free(q, now), landAt + (20 + 112 * n++) * sp), s = c.miss.find(([s]) => s.startsWith(`x${q.key}-`)); q.on = null; if (!s) { off(q, t1, -own(+q.key)); continue; }
      const wh = c.need(s[0]), a1 = H.from(q); c.adopt(q, s[0], wh); end(H.carry(t, q, wh.pose, { ...trip(a1, wh.pose, solids(q, p), { low: .5 }), lag: .5, at: t1, land: (z, ok) => snd(ok, .34, .86) }));
    }
    if (kw && !kp) { // キングになる: 相手が、取った駒の山から 1 枚取って上に重ねる(山に無ければ手元から)
      const q = [...c.left].filter((q) => q.slot.startsWith(`x${o}-`)).pop(); let z = q; if (q) { c.left.delete(q); c.adopt(q, 'k' + to, kw); } else z = c.make('k' + to, kw, { ...hand(1 - o), fade: 1 });
      const a1 = H.from(z); doneAt = Math.max(doneAt, H.carry(t, z, kw.pose, { ...trip(a1, kw.pose, solids(z), { low: .34, slow: 30 }), at: Math.max(H.free(z, now), landAt + 70 * sp), land: (y, ok) => snd(ok, .9, 1.16) }));
    }
  };
  // 待った・2 手以上進んだ時: 手で元へ戻す。キングの上の 1 枚は、外して山へ返してから下の駒を動かす
  const was = new Map(); for (const p of t.pieces.values()) was.set(p, p.slot || ''); const back = fresh && moves < st.moves, COST = { kk: 0, cc: 0, xx: 0, xc: 3, xk: 3.2, kx: 1, cx: 4, kc: 20, ck: 20 };
  const match = (q, slot, w) => (q.slot == null || q.key !== w.key ? 1e9 : COST[q.slot[0] + slot[0]] + Math.hypot(q.g.position.x - w.pose.p.x, q.g.position.z - w.pose.p.z) * .1);
  const move = (p, slot, w, i, at) => {
    const s1 = slot[0], s0 = p ? was.get(p)[0] : ''; if (s0 === 'k' && s1 === 'k') { p.home = w.pose; return at; } // 下の駒に乗ったまま
    if (!p) { const mine = s1 === 'x' ? -own(+w.key) : own(+w.key); p = w.make(); p.slot = slot; p.key = w.key; p.cell = w.cell; t.put(p, { ...hand(0), p: H.outside(mine, w.pose.p.x / 16, .5) }); } else at = Math.max(at, ready(p));
    if (s0 === 'k') p.on = null; else if (s1 === 'k') { const q = [...t.pieces.values()].find((q) => q.slot === 'c' + idx(slot)); if (q && q.segs.length) at = Math.max(at, q.segs[q.segs.length - 1].t1 - 60 * sp); } else { at += i * 70 * sp; const k = s1 === 'c' && s0 === 'c' && b.cells[idx(slot)] && !king(b.cells[idx(slot)]) && crownOf(p); if (k) at = Math.max(at, now + 240 * sp); }
    const a = H.from(p), o = trip(a, w.pose, solids(p), { low: s0 === 'c' && s1 === 'c' ? .3 : .45 }); landAt = Math.max(landAt, end(H.carry(t, p, w.pose, { ...o, at, land: (z, ok) => snd(ok, s1 === 'x' ? .34 : .7, s1 === 'k' ? 1.16 : s1 === 'x' ? .86 : 1) }))); return at + o.dur * .4;
  };
  const gone = (p) => { const at = H.free(p, now); return at + off(p, at, back ? own(+p.key) : -own(+p.key)).dur * .4; };
  const adjust = (p, w) => {
    if (p.slot[0] === 'k' || p.goal) { p.home = w.pose; return; } const a = H.from(p), d = H.dist(a, w.pose);
    if (d > .3) { const o = trip(a, w.pose, solids(p), { low: prefix && prefix.length > 1 ? .4 : .3, tap: !!(prefix && prefix.length > 1) }); landAt = Math.max(landAt, end(H.carry(t, p, w.pose, { ...o, at: H.free(p, now), land: (z, ok) => snd(ok, .8, crownOf(z) ? .88 : 1) }))); return; } // 途中のマスまで跳ぶ・やめて元のマスへ戻す
    H.shift(t, p, w.pose, (w.pose.up ? 110 : 130) * sp, { land: w.pose.up ? null : (z, ok) => snd(ok, .3) });
  };
  const sweep = H.again(t, A) ? H.clear(t, sp, .5) : null;
  H.sync(t, wants(b.cells, prefix), { fresh, reduce: quick, plan, adjust, pair: match, move, gone });
  const base = new Map(); for (const p of t.pieces.values()) if (p.slot && p.slot[0] === 'c') base.set(idx(p.slot), p); for (const p of t.pieces.values()) { p.on = p.slot && p.slot[0] === 'k' ? base.get(idx(p.slot)) : null; if (!fresh || quick) { p.fade = p.on ? 0 : 1; t.ground(p); } } riding();
  if (fresh && !quick && moves !== st.moves) { A.land(-1); A.anim(Math.max(0, doneAt - now) / sp + 30); }
  t.state = { h: A.handle, moves, cells: b.cells.slice(), flip, port: t.port, pre: prefix, landAt: Math.max(landAt, fresh ? st.landAt || 0 : 0) };
  const M = []; if (lp.length) { M.push(T.mark('last', at(lp[lp.length - 1]))); for (const i of new Set(lp.slice(0, -1))) M.push(T.mark('from', at(i), { color: '#ffd27a', op: .5 })); }
  if (prefix) M.push(T.mark('sel', at(prefix[prefix.length - 1]))); else for (const i of starts) M.push(T.mark('able', at(i), { shape: 'spot', r: .485, color: '#7fe3f4', op: .85 })); for (const i of next) M.push(T.mark('can', at(i), { op: .5 }));
  const late = /^(last|from|able)$/; H.marks(t, M, moved || back ? Math.max(t.state.landAt, doneAt) : t.state.landAt, late);
  // ---- 始まり: 両者が、前の列から順に、端から端へ折り返しながら 1 枚ずつ並べる
  if (!fresh && !moves && !quick) {
    const sides = [[], []]; for (const p of t.pieces.values()) { if (!p.slot) continue; sides[p.home.p.z > 0 ? 0 : 1].push(p); p.g.visible = false; } const row = (p) => Math.round(Math.abs(p.home.p.z) - .5); for (const m of t.marks.children) m.visible = false; sides.forEach((L) => L.sort((p, q) => row(p) - row(q) || (row(p) % 2 ? -1 : 1) * (p.home.p.x - q.home.p.x)));
    t.clearTo = 0; if (sweep) sweep(); // もう一度: 前の対局の駒を引き上げてから並べる
    H.ready(t, () => {
      const t0 = Math.max(performance.now() + 80, t.clearTo); let e1 = 0;
      sides.forEach((L, s) => L.forEach((p, n) => { if (p.gone || p.segs.length) return; const to = p.home, a = { p: H.outside(s ? -1 : 1, to.p.x / 15, .6), q: to.q.clone(), floor: 0 }, show = () => { p.g.visible = true; }; t.pose(p, a); e1 = Math.max(e1, H.carry(t, p, to, { ...trip(a, to, [], { low: .34, slow: -40 }), lift: 40 * sp, lag: 0, at: t0 + (n * 66 + s * 20) * sp, start: show, land: (z, ok) => { show(); if (!s) snd(ok, n % 2 ? .3 : .42); } })); }));
      H.marks(t, M, e1, late); if (S.screen === 'play') A.anim((e1 - performance.now()) / sp);
    });
  }
  return true;
}
export const defs = (k) => [k === 'chess' ? chessDef : checkDef];
export const render = (b, A) => (b.kind === 'chess' ? chess(b, A) : checkers(b, A));
