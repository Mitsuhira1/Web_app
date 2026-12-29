/* チャイニーズチェッカーの場面(2026-12-29): 布をかけた机に、円い木の盤。穴は本当にくぼませ、線と 6 つの陣地の色は木に染めてある。ガラス玉は転がりながら進む。
 * 飛び越す時は、実際に跳べる穴を 1 つずつたどって弾む。自分の陣地がいつも手前に来るように盤を回す(2 人で 1 台の時は回さない)。
 * 長さの単位 = となりの穴との間。盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T, S3 = Math.sqrt(3) / 2, HR = .3, RM = .405, PY = .292, RT = 7.72, TB = -.6, COL = ['#c4281e', '#2458b8', '#1c8848', '#e3a21c', '#7647b4', '#2a2a30'];
const TRI = [[0, 1], [-1, 1], [-1, -1], [0, -1], [1, -1], [1, 1]]; // 陣地 0〜5: 手前から時計回り
const xy = ([q, r]) => [q + r / 2, r * S3];
let PTS = null, KEY = null;
/** 盤の面: 穴のまわりは六角の板に円い穴、その外は星の形をくり抜いた円い板 */
function top(pts) {
  const hx = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i + Math.PI / 6; return [Math.cos(a) / Math.sqrt(3), Math.sin(a) / Math.sqrt(3)]; }), sh = new THREE.Shape(hx.map((p) => new THREE.Vector2(...p))), h = new THREE.Path(); h.absarc(0, 0, HR + .03, 0, Math.PI * 2, true); sh.holes.push(h);
  const hexG = new THREE.ShapeGeometry(sh, 18); hexG.rotateX(-Math.PI / 2); // 上向き。z は裏返るが、六角も円も対称
  const RR = .43, D = RR - Math.sqrt(RR * RR - HR * HR), prof = [[.0001, -D]]; for (let i = 1; i <= 7; i++) { const r = HR * i / 7; prof.push([r, -D + RR - Math.sqrt(RR * RR - r * r)]); } prof[7][1] = -.012; prof.push([HR + .014, -.004], [HR + .03, 0]); const pit = T.lathe(prof, 26);
  const up = (g) => { const n = g.attributes.normal, p = g.attributes.position; let s = 0; for (let i = 0; i < n.count; i++) s += n.getY(i); if (s < 0) { for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } const ix = g.index.array, A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0); A.fromBufferAttribute(p, ix[0]); for (let k = 0; k < ix.length; k += 3) { A.fromBufferAttribute(p, ix[k]); B.fromBufferAttribute(p, ix[k + 1]).sub(A); C.fromBufferAttribute(p, ix[k + 2]).sub(A); B.cross(C); if (B.y < 0) { const a = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = a; } } return g; }; up(hexG); up(pit);
  const L = [], P2 = [], edge = new Map(), key = (a) => Math.round(a[0] * 1000) + ',' + Math.round(a[1] * 1000); for (const pt of pts) { const [x, z] = xy(pt), a = hexG.clone(), b = pit.clone(); a.translate(x, 0, z); b.translate(x, 0, z); L.push(a); P2.push(b); hx.forEach((p, i) => { const q = hx[(i + 1) % 6], u = [p[0] + x, p[1] + z], w = [q[0] + x, q[1] + z], k = [key(u), key(w)].sort().join('|'); edge.has(k) ? edge.delete(k) : edge.set(k, [u, w]); }); }
  // 星の輪郭を 1 周につなぐ
  const nx = new Map(); for (const [a, b] of edge.values()) nx.set(key(a), b); const s0 = [...edge.values()][0][0], loop = [s0]; let c = nx.get(key(s0)); while (c && key(c) !== key(s0) && loop.length < 400) { loop.push(c); c = nx.get(key(c)); }
  const disc = new THREE.Shape(); disc.absarc(0, 0, RT, 0, Math.PI * 2, false); const hole = new THREE.Path(loop.map((p) => new THREE.Vector2(p[0], -p[1]))); disc.holes.push(hole); const g = new THREE.ShapeGeometry(disc, 96); g.rotateX(-Math.PI / 2); L.push(up(g));
  const wood = (g2) => { const p = g2.attributes.position, u = g2.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .085 + .5, p.getZ(i) * .085 + .37); return g2; }; return [wood(T.merge(L)), wood(T.merge(P2))];
}
/** 線と陣地の色。穴の所は抜く */
function paint(pts, camps) {
  const at = new Map(pts.map((p) => [p.join(), 1])), R = RT;
  return T.drawn(R * 2, R * 2, 108, (g) => {
    TRI.forEach((_, k) => { const own = camps.indexOf(k); g.save(); g.rotate(k * Math.PI / 3); /* 手前の三角(先が下) */ const y0 = 5 * S3 - .36, y1 = 8 * S3 + .64, w = (y1 - y0) / Math.sqrt(3); g.beginPath(); g.moveTo(-w, y0); g.lineTo(w, y0); g.lineTo(0, y1); g.closePath(); g.lineJoin = 'round'; if (own >= 0) { g.fillStyle = COL[own]; g.globalAlpha = own === 5 ? .4 : .36; g.fill(); g.globalAlpha = .75; g.strokeStyle = COL[own]; g.lineWidth = .07; g.stroke(); } else { g.globalAlpha = .55; g.strokeStyle = '#5b3518'; g.lineWidth = .05; g.stroke(); } g.restore(); });
    g.lineCap = 'round'; const line = (c, w, o) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const [q, r] of pts) for (const [a, b] of [[1, 0], [0, 1], [1, -1]]) if (at.has([q + a, r + b].join())) { const u = xy([q, r]), v = xy([q + a, r + b]); g.moveTo(u[0] + o, u[1] + o); g.lineTo(v[0] + o, v[1] + o); } g.stroke(); }; line('rgba(255,240,208,.5)', .05, .016); line('rgba(66,36,16,.82)', .045, 0);
    g.globalCompositeOperation = 'destination-out'; for (const p of pts) { const [x, y] = xy(p); g.beginPath(); g.arc(x, y, HR + .022, 0, 7); g.fill(); }
  });
}
/** ガラス玉: 中にねじれた筋。光の来る反対側が、通り抜けた光で明るくなる */
function marble(k) {
  const c = new THREE.Color(COL[k]), cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d'), css = (l, a = 1) => { const q = c.clone(), h = {}; q.getHSL(h); q.setHSL(h.h, k === 5 ? .08 : Math.min(1, h.s * 1.05), Math.max(0, Math.min(1, h.l * l))); return `rgba(${Math.round(q.r ** (1 / 2.2) * 255)},${Math.round(q.g ** (1 / 2.2) * 255)},${Math.round(q.b ** (1 / 2.2) * 255)},${a})`; };
  g.fillStyle = css(.92); g.fillRect(0, 0, 512, 256); g.lineCap = 'round'; for (let j = 0; j < 4; j++) for (const [w, l, a] of [[46, 1.35, .45], [26, 1.7, .5], [9, 2.5, k === 5 ? .4 : .55]]) { g.strokeStyle = css(l, a); g.lineWidth = w; g.beginPath(); for (let y = -8; y <= 264; y += 8) { const x = j * 128 + 40 + Math.sin(y / 256 * Math.PI * 1.1 + j) * 34 + y * .34; y < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.save(); g.translate(-512, 0); g.stroke(); g.restore(); }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; tx.anisotropy = 4; const m = T.phy({ map: tx, roughness: .07, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.7 }), hi = c.clone().multiplyScalar(k === 5 ? 2.2 : 1.5);
  m.onBeforeCompile = (h) => { h.uniforms.uT = { value: hi }; h.fragmentShader = 'uniform vec3 uT;\n' + h.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    { vec3 nW = inverseTransformDirection(normal, viewMatrix); float a = clamp(dot(nW, normalize(vec3(.62, -.12, .56))), 0., 1.); totalEmissiveRadiance += uT * (pow(a, 2.2) * .62 + pow(a, 9.) * .5); }`); }; m.customProgramCacheKey = () => 'ccm'; return m;
}
let SG = null, SM = null;
const def = {
  name: 'chinese', ink: ['#f3efe2', '#d4d8cf'], bg: '#4c6468', light: { at: [-6.2, 11, -5.2], key: 2.35, color: '#fff3e0', fill: .56, sky: '#fdfaf2', ground: '#8a8578', env: .46, span: 10.5, soft: 2.8 },
  need() { T.tex('cloth'); T.tex('cloth-n', { color: false }); T.tex('kaya'); T.tex('walnut'); },
  build(sc) {
    const cl = T.std({ map: T.tex('cloth', { rep: [26, 26] }), normalMap: T.tex('cloth-n', { color: false, rep: [26, 26] }), normalScale: new THREE.Vector2(.5, .5), color: '#6c8a8e', roughness: .95, envMapIntensity: .3 }); sc.add(T.mesh(T.flat(90, 90), cl, { cast: false, at: [0, TB, 0] }));
    const [face, pits] = top(PTS), wood = { map: T.tex('kaya'), color: '#f0deba', roughness: .42, clearcoat: .28, clearcoatRoughness: .3 }; sc.add(T.mesh(face, T.phy(wood))); sc.add(T.mesh(pits, T.phy(Object.assign({}, wood, { color: '#a9794a', roughness: .55, clearcoat: .1 })))); // くぼみの中は、玉でみがかれて少し濃い
    // ふち: 浅い溝をはさんで、くるみの輪
    const rim = T.lathe([[RT + .62, TB], [RT + .66, TB + .08], [RT + .66, TB + .36], [RT + .62, -.02], [RT + .53, .08], [RT + .38, .13], [RT + .22, .12], [RT + .1, .06], [RT + .05, 0], [RT + .03, -.035], [RT, -.03], [RT - .03, 0]], 128), u = rim.attributes.uv, p = rim.attributes.position; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .11, p.getZ(i) * .11 + p.getY(i) * .2); sc.add(T.mesh(rim, T.phy({ map: T.tex('walnut'), color: '#b98a66', roughness: .36, clearcoat: .4, clearcoatRoughness: .24 })));
    SG = SG || new THREE.SphereGeometry(RM, 40, 28); SM = SM || COL.map((_, k) => marble(k));
  },
  view({ port }) { const r = RT + .62, p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; p.push([Math.cos(a) * r, 0, Math.sin(a) * r]); } p.push([0, TB, r], [r * .7, TB, r * .7], [-r * .7, TB, r * .7]); return { pitch: 1.3, fov: 16, pts: p, pad: port ? [.004, .006, .004, .006] : [.006, .01, .008, .01], key: String(port) }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, .12); if (!p) return null; let b = null, bd = .56; PTS.forEach((_, i) => { const [x, z] = t.xz(i), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = i; } }); return b == null ? null : 'i' + b; },
  hover(k, t) { const [x, z] = t.xz(+k.slice(1)); return T.mark('hover', V(x, .014, z), { shape: 'spot', r: .55 }); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
};
export function render(b, A) {
  PTS = b.pts; const t = T.show(def, A); if (!t) return false; const me = A.mySeat, n = b.camps.length, C = window.CHINESE;
  A.strip(Array.from({ length: n }, (_, k) => `<div class="pl${A.view.toMove === k ? ' turn' : ''}"><span class="dot" style="background:${COL[k]}"></span><span class="who"><span class="nm">${window.esc ? window.esc(A.name(k)) : A.name(k)}</span><span class="nt">${A.note(k) || ''}</span></span></div>`).join(''));
  const turn = mode !== 'pass' && me >= 0 && me < n ? b.camps[me] : 0, ck = b.camps.join(); if (t.ck !== ck) { if (t.decal) t.root.remove(t.decal); t.ck = ck; t.decal = paint(PTS, b.camps); t.decal.position.y = .003; t.add(t.decal); } t.decal.rotation.y = turn * Math.PI / 3;
  const ca = Math.cos(turn * Math.PI / 3), sa = Math.sin(turn * Math.PI / 3), xz = t.xz = (i) => { const [x, z] = xy(PTS[i]); return [x * ca + z * sa, z * ca - x * sa]; }, at = (i, y = .014) => { const [x, z] = xz(i); return V(x, y, z); };
  const human = A.view.human, legal = human ? A.view.legal : [], sel = human && A.sel != null ? A.sel : null, mv = new Set(legal.map((m) => Math.floor(m / 128))), to = (f) => legal.filter((m) => Math.floor(m / 128) === f).map((m) => m % 128);
  const st = t.state, fresh = st && st.h === A.handle && t.pieces.size > 0 && st.turn === turn, now = performance.now(), sp = A.speed, lf = b.last >= 0 ? Math.floor(b.last / 128) : -1, lt = b.last >= 0 ? b.last % 128 : -1, moved = fresh && lt >= 0 && st.b[lf] && !st.b[lt] && b.board[lt] === st.b[lf] && !b.board[lf]; let end = 0;
  const pose = (i, up) => ({ p: at(i, PY + (up ? .5 : 0)), q: t.q && t.q.get(i) || new THREE.Quaternion().setFromEuler(new THREE.Euler(T.rnd(i) * 6, T.rnd(i + 40) * 6, 0)), floor: -.1 }); if (!fresh) t.q = new Map();
  const wants = (bd, s) => { const w = new Map(); bd.forEach((v, i) => { if (v) w.set('c' + i, { key: 'm' + v, cell: 'i' + i, pose: pose(i, s === i), make: () => t.piece(T.mesh(SG, SM[v - 1]), '', { foot: 0 }) }); }); return w; };
  /** 転がりながら弾む。q0 からの回転を、進む向きに足していく */
  const hop = (p, a, z, o) => { const d = z.p.clone().sub(a), l = Math.hypot(d.x, d.z), ax = V(d.z, 0, -d.x).normalize(), q0 = o.q0, rot = l / RM * .55; const q1 = new THREE.Quaternion().setFromAxisAngle(ax, rot).multiply(q0); return [q1, t.go(p, { p: z.p, q: q1, floor: -.1 }, { at: o.at, dur: o.dur, hop: 0, ease: (u, x) => { x.g.position.set(a.x + d.x * u, a.y + d.y * u + o.h * 4 * u * (1 - u), a.z + d.z * u); x.g.quaternion.setFromAxisAngle(ax, rot * u).multiply(q0); } })]; };
  T.sync(t, wants(b.board, sel), { fresh, speed: sp * .6, reduce: A.reduce, plan: !moved || A.reduce ? null : (c) => {
    const w = c.need('c' + lt), p = c.take('c' + lf); if (!w || !p) { if (w) c.miss.push(['c' + lt, w]); return; } c.adopt(p, 'c' + lt, w); const path = st.dragged ? [lf, lt] : C.path(b, lf, lt), one = path.length === 2 && Math.hypot(xz(lf)[0] - xz(lt)[0], xz(lf)[1] - xz(lt)[1]) < 1.4; let a = p.g.position.clone(), q = p.g.quaternion.clone(), clock = now;
    for (let k = 1; k < path.length; k++) { const last = k === path.length - 1, z = { p: at(path[k], PY) }, dur = (st.dragged ? 150 : one ? 300 : 340) * sp; const [q1, e] = hop(p, a, z, { q0: q, at: clock, dur, h: st.dragged ? .02 : one ? .42 : 1.0 }); clock = e; if (!last) A.sfx('MARBLE', (e - now) / sp - 10, { volume: .5, rate: 1 + k * .03 }); else A.land((e - now) / sp - 10); a = z.p; q = q1; if (last && !st.dragged) clock = t.go(p, { p: z.p, q, floor: -.1 }, { dur: 150 * sp, hop: 0, ease: (u, x) => { x.g.position.set(z.p.x, z.p.y + .3 * u * (1 - u), z.p.z); } }); }
    t.q.delete(lf); t.q.set(lt, q); p.home = { p: at(lt, PY), q, floor: -.1 }; end = clock;
  } });
  // 新しい対局: 奥の先から順に、玉をくぼみへ落とす
  if (!fresh && b.ply === 0 && !A.reduce) { const l = [...t.pieces.values()].filter((p) => p.slot); const cnt = {}; l.sort((x, y) => Math.hypot(y.home?.p.x ?? y.g.position.x, y.home?.p.z ?? y.g.position.z) - Math.hypot(x.home?.p.x ?? x.g.position.x, x.home?.p.z ?? x.g.position.z)).forEach((p) => { const k = cnt[p.key] = (cnt[p.key] ?? -1) + 1, h = { p: p.g.position.clone(), q: p.g.quaternion.clone(), floor: -.1 }, a = now + (120 + k * 58 + (+p.key[1] - 1) * 24) * sp; p.g.visible = false; const e = t.go(p, h, { at: a, dur: 330 * sp, hop: 0, ease: (u, x) => { x.g.visible = true; const f = .52, y = u < f ? 2.4 * (1 - (u / f) ** 2) : u < .82 ? .32 * 4 * ((u - f) / .3) * (1 - (u - f) / .3) * .5 : .03 * Math.sin((u - .82) / .18 * Math.PI); x.g.position.set(h.p.x, h.p.y + y, h.p.z); } }); end = Math.max(end, e); if (p.key[1] === '1' || k % 2) A.sfx('MARBLE', (a - now) / sp + 170, { volume: .26, rate: .95 + T.rnd(k + +p.key[1]) * .2 }); }); }
  // ---- 印
  const M = []; t.fx = null; if (lt >= 0 && b.board[lt]) { M.push(T.mark('last', at(lt), { shape: 'spot', r: .53 })); M.push(T.mark('from', at(lf), { shape: 'spot', r: .5, op: .3 })); } if (sel != null) M.push(T.mark('sel', at(sel), { shape: 'spot', r: .55 })); const dots = (f) => to(f).map((i) => T.mark('can', at(i, .02), { shape: 'spot', r: .3, op: .62 })); if (sel != null) M.push(...dots(sel));
  // 玉が全部そろった: 奥から順にはねる
  if (moved) { const v = b.board[lt], g = TRI[(b.camps[v - 1] + 3) % 6], inG = (i) => { const [q, r] = PTS[i], k = (b.camps[v - 1] + 3) % 6, s = -q - r; return [r > 4, q < -4, s > 4, r < -4, q > 4, s < -4][k]; }, l = b.board.map((x, i) => (x === v && inG(i) ? i : -1)).filter((i) => i >= 0); void g;
    if (l.length === 10 && !A.reduce) { l.sort((x, y) => Math.hypot(...xz(y)) - Math.hypot(...xz(x))); const T0 = end + 60 * sp, rs = []; l.forEach((i, k) => { const p = [...t.pieces.values()].find((q) => q.slot === 'c' + i), m = T.mark('win', at(i, .016), { shape: 'spot', r: .56 }); m.visible = false; M.push(m); rs.push(m); if (p) end = Math.max(end, t.go(p, p.home || pose(i), { at: T0 + k * 80 * sp, dur: 420 * sp, hop: .9, ease: 'plain' })); A.sfx('MARBLE', (T0 - now) / sp + k * 80 + 400, { volume: .45, rate: 1 + k * .05 }); }); t.fx = (tn) => { let live = false; rs.forEach((m, k) => { const u = (tn - T0) / (80 * sp) - k - 4; m.visible = u > 0; if (u < 1) live = true; }); return live; }; } }
  t.setMarks(M, moved ? end : 0); if (end > now && !A.reduce) A.anim((end - now) / sp + 30); t.state = { h: A.handle, b: b.board.slice(), turn, dragged: false };
  const on = (i) => human && (mv.has(i) || (sel != null && legal.includes(sel * 128 + i))); let html = ''; PTS.forEach((_, i) => { const [x, z] = xz(i); html += T.hit(`data-i="${i}"`, [x, 0, z, .96, .9], on(i), `${i + 1}`); });
  const code = (k) => +k.slice(1), drag = human ? { can: (k) => mv.has(code(k)), ok: (k, o) => legal.includes(code(k) * 128 + code(o)), start: (k) => { const f = code(k); A.sel = f; t.setMarks([...M.filter((m) => !/can|sel/.test(m.userData.mark)), T.mark('sel', at(f), { shape: 'spot', r: .55 }), ...dots(f)]); }, drop: (k, o) => { t.state.dragged = true; A.sel = null; A.play(code(k) * 128 + code(o)); return true; }, cancel: () => { A.sel = null; A.redraw(); } } : null;
  T.board(t, A, html, (e) => { if (e.i == null || !human) return; const i = +e.i; if (sel != null && legal.includes(sel * 128 + i)) { A.sel = null; return A.play(sel * 128 + i); } A.sel = mv.has(i) && sel !== i ? i : null; A.redraw(); }, { drag }); return true;
}
export const defs = (k, b) => { if (b && b.pts) PTS = b.pts; return PTS ? [def] : []; };
