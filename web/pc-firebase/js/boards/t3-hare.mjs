/* ウサギと猟犬の場面(2026-12-31 作り直し): オークの机に、紫檀の額縁と横木目の楓の盤。線は黒檀と楓の象嵌、11 交点は真ちゅうの輪と黒檀の皿。
 * 駒はろくろ挽きの木製円盤(猟犬 3 個 = 黒檀＋真ちゅう輪＋駆ける猟犬の紋章、ウサギ 1 個 = 楓＋真ちゅう輪＋野ウサギの紋章)。
 * 動きはチェス・モリスと同じく持ち上げて置く自然な動き。長さの単位 = 横のとなりの点との間。盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V } = T, RZ = 1.0, W = 5.5, D = 3.56, TB = -.38, MH = .20, PR = .335;
const YY = [1, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1], XX = [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4];
const pos = (i, y = 0) => V(XX[i] - 2, y, (YY[i] - 1) * RZ);
const EDGE = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [1, 5], [3, 5], [4, 5], [5, 6], [4, 7], [5, 8], [6, 9], [5, 7], [5, 9], [7, 8], [8, 9], [7, 10], [8, 10], [9, 10]];

/** 駒上面の木口と版画調シルエット紋章(P.plate の UV は +z が V 増なので上下反転して正立させる) */
function crestTex(kind) {
  const S = Math.min(512, Math.round(256 * T.fineness())), c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = 128, dog = kind === 'dog';
  g.scale(S / 256, S / 256);
  const gr = g.createRadialGradient(R * .9, R * .88, 6, R, R, R);
  if (dog) { gr.addColorStop(0, '#453127'); gr.addColorStop(.75, '#33221a'); gr.addColorStop(1, '#251711'); }
  else { gr.addColorStop(0, '#f5e6c6'); gr.addColorStop(.75, '#e8d2a8'); gr.addColorStop(1, '#d6ba88'); }
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  // 繊細な木口の年輪
  g.strokeStyle = dog ? 'rgba(18,10,6,.25)' : 'rgba(138,94,48,.16)'; g.lineWidth = 1.5;
  for (let r = 14; r < R; r += 11) { g.beginPath(); g.arc(R + Math.sin(r) * 2.5, R + Math.cos(r) * 2, r, 0, Math.PI * 2); g.stroke(); }
  // 版画調シルエット(猟犬 = 右向き、ウサギ = 左向き)
  g.save(); g.translate(R, R); g.scale(1, -1);
  const ink = dog ? '#dfc07c' : '#4a2e1c', hi = dog ? 'rgba(16,9,5,.48)' : 'rgba(255,248,230,.52)';
  const drawMark = (ox, oy, col) => {
    g.save(); g.translate(ox, oy); g.fillStyle = col; g.beginPath();
    if (dog) {
      g.moveTo(46, -24);
      g.bezierCurveTo(54, -22, 57, -15, 53, -10); g.bezierCurveTo(47, -7, 38, -8, 33, -6); g.bezierCurveTo(28, -2, 24, 6, 28, 16);
      g.bezierCurveTo(37, 22, 46, 28, 49, 34); g.bezierCurveTo(50, 38, 44, 40, 40, 36); g.bezierCurveTo(32, 28, 22, 22, 16, 18);
      g.bezierCurveTo(4, 15, -10, 15, -20, 18);
      g.bezierCurveTo(-30, 26, -42, 34, -48, 37); g.bezierCurveTo(-53, 38, -54, 33, -49, 29); g.bezierCurveTo(-40, 22, -32, 14, -28, 6);
      g.bezierCurveTo(-38, 2, -49, -6, -54, -14); g.bezierCurveTo(-56, -18, -51, -20, -47, -15); g.bezierCurveTo(-40, -7, -30, -3, -22, -4);
      g.bezierCurveTo(-8, -8, 8, -9, 20, -14); g.bezierCurveTo(24, -22, 27, -29, 33, -31); g.bezierCurveTo(38, -32, 41, -27, 46, -24);
    } else {
      g.moveTo(-24, -22);
      g.bezierCurveTo(-18, -38, -4, -52, 4, -49); g.bezierCurveTo(8, -45, -2, -30, -10, -18);
      g.bezierCurveTo(0, -34, 14, -46, 21, -41); g.bezierCurveTo(24, -36, 12, -22, 2, -11);
      g.bezierCurveTo(18, -8, 34, 2, 38, 16); g.bezierCurveTo(45, 14, 51, 19, 49, 26); g.bezierCurveTo(47, 32, 39, 32, 35, 29);
      g.bezierCurveTo(26, 36, 10, 38, -6, 36);
      g.bezierCurveTo(-18, 36, -34, 37, -39, 33); g.bezierCurveTo(-43, 29, -37, 25, -28, 25); g.bezierCurveTo(-22, 25, -18, 22, -18, 14);
      g.bezierCurveTo(-26, 8, -36, 4, -44, 0); g.bezierCurveTo(-50, -4, -49, -12, -42, -16); g.bezierCurveTo(-36, -20, -29, -22, -24, -22);
    }
    g.closePath(); g.fill(); g.restore();
  };
  drawMark(0, -2, hi); drawMark(0, 0, ink); g.restore();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16; return tx;
}

const def = {
  name: 'hare', phone: 1536, ink: ['#2b2118', '#463721'], bg: '#d9a94e',
  light: { at: [-4.8, 10.5, -4.2], key: 2.35, color: '#fff4e4', fill: .55, sky: '#fffaf0', ground: '#b99a6a', env: .44, span: 6, soft: 2.8 },
  need() { for (const k of ['walnut', 'maple', 'rosewood']) T.tex(k); },
  build(sc) {
    P.ground(sc, TB, 'linen', '#d9a94e');
    const w = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .48, clearcoat: .35, clearcoatRoughness: .3 }, o));
    const rose = w('rosewood', 1, '#d8aa8a'), brass = P.brass(), FW = 4.94, FD = 3.0;
    // 内側の盤面(明るい楓の一枚板・木目は横方向)
    sc.add(T.mesh(P.plate(T.rectPts(FW, FD), { y: 0, uvs: .20, rot: Math.PI / 2, off: [.3, .4] }), w('maple', 1, '#ebd4ad', { grain: 1.25 })));
    // 内枠の細い象嵌枠
    const rimBar = (hw, hd, t, y) => P.inlay([
      [[-hw, -hd], [hw, -hd], [hw, -hd + t], [-hw, -hd + t]], [[-hw, hd - t], [hw, hd - t], [hw, hd], [-hw, hd]],
      [[-hw, -hd + t], [-hw + t, -hd + t], [-hw + t, hd - t], [-hw, hd - t]], [[hw - t, -hd + t], [hw, -hd + t], [hw, hd - t], [hw - t, hd - t]],
    ], { y, uvs: .5 });
    sc.add(T.mesh(rimBar(FW / 2 - .06, FD / 2 - .06, .02, .002), P.lay(w('walnut', 1, '#4a3125')), { cast: false }));
    // 線: 黒檀の帯の両わきに明るい楓の象嵌
    const bars = (h, e, y) => P.inlay(EDGE.map(([a, b]) => {
      const p = pos(a), q = pos(b), dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz), u = dx / l, v = dz / l;
      return [[p.x - u * e - v * h, p.z - v * e + u * h], [q.x + u * e - v * h, q.z + v * e + u * h], [q.x + u * e + v * h, q.z + v * e - u * h], [p.x - u * e + v * h, p.z - v * e - u * h]];
    }), { y, uvs: .6 });
    sc.add(T.mesh(bars(.056, .04, .002), P.lay(w('maple', 1, '#fff1d6')), { cast: false }));
    sc.add(T.mesh(bars(.034, .03, .004), P.lay(w('walnut', 1, '#3c271d'), 2), { cast: false }));
    // 11 交点: 真ちゅうの輪＋黒檀の浅い皿
    const rg = T.lathe([[.235, .003], [.228, .016], [.206, .020], [.188, .014], [.182, .002]], T.sm(36, 24));
    const allN = (g) => T.merge(XX.map((_, i) => { const c = g.clone(), p = pos(i); c.translate(p.x, 0, p.z); return c; }));
    sc.add(T.mesh(allN(rg), brass, { cast: false }));
    sc.add(T.mesh(allN(P.plate(T.circlePts(.185, 28).map((p) => [p[0], p[1]]), { y: .006, uvs: .6 })), P.lay(w('walnut', 1, '#473024'), 3), { cast: false }));
    // 外枠(紫檀の端正な額縁＋真ちゅうの細い縁線)
    const e = (W - FW) / 2;
    sc.add(T.mesh(P.moulding(FW, FD, [[0, -.02], [.004, .018], [.018, .034], [.05, .034], [.062, .022, 1], [.18, .022, 1], [.205, .038], [.245, .028], [e, -.02], [e, TB + .08], [e - .03, TB + .03, 1], [e - .05, TB]], { r0: .03, r1: .22, seg: 8, uvs: .22 }), rose));
    sc.add(T.mesh(P.moulding(FW, FD, [[.066, .023], [.070, .029], [.080, .029], [.084, .023]], { r0: .03, r1: .03, seg: 4 }), brass, { cast: false }));
    // 駒の形状(ろくろ挽き木製円盤)
    const R = PR, h = MH / 2, bv = .038;
    const prof = (sg) => { const o = [[R - .01, 0], [R, .016]]; for (const t of [0, .35, .7, 1]) o.push([R - bv + Math.cos(t * Math.PI / 2) * bv, h - bv + Math.sin(t * Math.PI / 2) * bv]); return o.map(([x, y]) => [x, y * sg]); };
    const sideG = T.lathe([...prof(-1).slice(1).reverse(), ...prof(1)], T.sm(44, 32));
    const u = sideG.attributes.uv, pp = sideG.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1.1, pp.getY(i) * .45);
    const topG = P.plate(T.circlePts(R - bv + .002, T.sm(44, 32)).map((p) => [p[0], p[1]]), { y: h + .001, uvs: 1 / ((R - bv) * 2), off: [.5, .5] });
    const ringG = T.lathe([[R * .80 + .015, h], [R * .80 + .009, h + .007], [R * .80 - .009, h + .007], [R * .80 - .015, h]], T.sm(44, 32));
    sc.pG = { sideG, topG, ringG };
    sc.pM = {
      dog: [w('walnut', 1, '#3f2b22'), T.phy({ map: crestTex('dog'), roughness: .42, clearcoat: .32, clearcoatRoughness: .28 })],
      hare: [w('maple', 1, '#f4e4c4', { grain: 1.3 }), T.phy({ map: crestTex('hare'), roughness: .44, clearcoat: .28, clearcoatRoughness: .3 })],
      brass,
    };
  },
  view({ port }) { const x = W / 2, z = D / 2; return { pitch: 1.08, fov: 16, pts: [[-x, 0, -z], [x, 0, -z], [-x, 0, z], [x, 0, z], [-x, TB, z], [x, TB, z]], pad: port ? [.05, .004, .01, .004] : [.01, .012, .01, .012], key: String(port) }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, 0); if (!p) return null; let b = null, bd = .48; for (let i = 0; i < 11; i++) { const q = pos(i), d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; b = i; } } return b == null ? null : 'i' + b; },
  hover(k) { return T.mark('hover', pos(+k.slice(1), .016), { shape: 'spot', r: .39, thin: .13 }); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
};

const FACE = [
  `<circle cx="0" cy="0" r="19" fill="#3a271e" stroke="#caa258" stroke-width="2"/><circle cx="0" cy="0" r="15" fill="none" stroke="#d8b26a" stroke-width="1.2"/><g transform="scale(.23)"><path d="M46 -24 C54 -22 57 -15 53 -10 C47 -7 38 -8 33 -6 C28 -2 24 6 28 16 C37 22 46 28 49 34 C50 38 44 40 40 36 C32 28 22 22 16 18 C4 15 -10 15 -20 18 C-30 26 -42 34 -48 37 C-53 38 -54 33 -49 29 C-40 22 -32 14 -28 6 C-38 2 -49 -6 -54 -14 C-56 -18 -51 -20 -47 -15 C-40 -7 -30 -3 -22 -4 C-8 -8 8 -9 20 -14 C24 -22 27 -29 33 -31 C38 -32 41 -27 46 -24 Z" fill="#dfc07c"/></g>`,
  `<circle cx="0" cy="0" r="19" fill="#ebd6ad" stroke="#8a653e" stroke-width="2"/><circle cx="0" cy="0" r="15" fill="none" stroke="#b68d4c" stroke-width="1.2"/><g transform="scale(.24)"><path d="M-24 -22 C-18 -38 -4 -52 4 -49 C8 -45 -2 -30 -10 -18 C0 -34 14 -46 21 -41 C24 -36 12 -22 2 -11 C18 -8 34 2 38 16 C45 14 51 19 49 26 C47 32 39 32 35 29 C26 36 10 38 -6 36 C-18 36 -34 37 -39 33 C-43 29 -37 25 -28 25 C-22 25 -18 22 -18 14 C-26 8 -36 4 -44 0 C-50 -4 -49 -12 -42 -16 C-36 -20 -29 -22 -24 -22 Z" fill="#4a2e1c"/></g>`,
];

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const out = A.view.outcome, esc = window.esc || ((s) => s);
  A.strip([0, 1].map((s) => `<div class="pl${A.view.toMove === s && !out ? ' turn' : ''}"><span class="dot pic"><svg viewBox="-22 -22 44 44">${FACE[s]}</svg></span><span class="who"><span class="nm">${esc(A.name(s))}</span><span class="nt">${s === 0 ? '猟犬(先手)' : 'ウサギ(後手)'}</span></span></div>`).join(''));
  const human = A.view.human, legal = human ? A.view.legal : [], sel = human && A.sel != null ? A.sel : null, mv = new Set(legal.map((m) => Math.floor(m / 11))), to = (f) => legal.filter((m) => Math.floor(m / 11) === f).map((m) => m % 11);
  const st = t.state, now = performance.now(), sp = A.speed, lf = b.last >= 0 ? Math.floor(b.last / 11) : -1, lt = b.last >= 0 ? b.last % 11 : -1, fresh = st && st.h === A.handle && t.pieces.size === 4, moved = fresh && lt >= 0 && st.last !== b.last && st.b[lf] && !st.b[lt] && b.board[lt] === st.b[lf]; let end = 0;
  const mk = (v) => () => { const g = new THREE.Group(), m = v === 1 ? t.pM.dog : t.pM.hare; T.mesh(t.pG.sideG, m[0], { parent: g }); T.mesh(t.pG.topG, m[1], { parent: g, cast: false }); T.mesh(t.pG.ringG, t.pM.brass, { parent: g, cast: false }); return t.piece(g, '', { foot: .85, floor: 0, blobOp: .55 }); };
  const pose = (i) => ({ p: pos(i, MH / 2 + (sel === i ? .14 : 0)), q: T.Q0, floor: 0 });
  const w = new Map(); b.board.forEach((v, i) => { if (v) w.set('c' + i, { key: 'm' + v, cell: 'i' + i, pose: pose(i), make: mk(v) }); });
  T.sync(t, w, { fresh, speed: sp * .6, reduce: A.reduce, plan: !moved || A.reduce ? null : (c) => {
    const n = c.need('c' + lt), p = c.take('c' + lf); if (!n || !p) { if (n) c.miss.push(['c' + lt, n]); return; } c.adopt(p, 'c' + lt, n);
    end = t.go(p, { p: pos(lt, MH / 2), q: T.Q0, floor: 0 }, { at: now, dur: (st.dragged ? 150 : 340) * sp, hop: st.dragged ? .05 : .42 });
    A.land(st.dragged ? 110 : 300);
  } });
  // ---- 印
  const M = [];
  if (lt >= 0 && b.board[lt]) { M.push(T.mark('last', pos(lt, .016), { shape: 'spot', r: .41, thin: .13 })); M.push(T.mark('from', pos(lf, .014), { shape: 'spot', r: .24, op: .3 })); }
  if (sel != null) M.push(T.mark('sel', pos(sel, .017), { shape: 'spot', r: .41, thin: .13 }));
  if (out) b.board.forEach((v, i) => { if (v && (v === 1) === (out.winner === 0)) M.push(T.mark('win', pos(i, .018), { shape: 'spot', r: .42, thin: .13 })); });
  const dots = (f) => to(f).flatMap((i) => [T.mark('can', pos(i, .016), { shape: 'spot', r: .06, color: '#5bd8ee', op: .92 }), T.mark('can', pos(i, .016), { shape: 'spot', r: .29, ring: true, thin: .18, color: '#19b9d8', op: .95 })]);
  if (sel != null) M.push(...dots(sel));
  t.setMarks(M, moved ? end : 0); if (end > now && !A.reduce) A.anim((end - now) / sp + 20); t.state = { h: A.handle, b: b.board.slice(), last: b.last, dragged: false };
  let html = ''; for (let i = 0; i < 11; i++) { const p = pos(i); html += T.hit(`data-i="${i}"`, [p.x, 0, p.z, .82, .78, b.board[i] ? MH : 0], human && (mv.has(i) || (sel != null && legal.includes(sel * 11 + i))), b.board[i] === 1 ? '猟犬' : b.board[i] ? 'ウサギ' : '空いた点'); }
  const code = (k) => +k.slice(1), drag = human ? { can: (k) => mv.has(code(k)), ok: (k, o) => legal.includes(code(k) * 11 + code(o)), start: (k) => { const f = code(k); A.sel = f; t.setMarks([...M.filter((m) => !/can|sel/.test(m.userData.mark)), T.mark('sel', pos(f, .017), { shape: 'spot', r: .41, thin: .13 }), ...dots(f)]); }, drop: (k, o) => { t.state.dragged = true; A.sel = null; A.play(code(k) * 11 + code(o)); return true; }, cancel: () => { A.sel = null; A.redraw(); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (sel != null && legal.includes(sel * 11 + i)) { A.sel = null; return A.play(sel * 11 + i); } A.sel = mv.has(i) && sel !== i ? i : null; A.redraw(); }, { drag }); return true;
}
export const defs = () => [def];
