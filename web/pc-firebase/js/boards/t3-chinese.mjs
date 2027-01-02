/* チャイニーズチェッカーの場面(2026-12-29): 明るい板の机に、紫檀の輪をはめた円い盤(前は緑の布の上に置いていて「背景がださい」と言われた)。穴は本当にくぼませてある。玉は転がりながら進む。
 * 作り直し(同じ日、「安っぽい」「プラスチック感を消す」の指摘): 穴を 1 つずつ持つ六角の寄せ木で星を組み、陣地は使う人の色の染め木、外側は木目が中心へ向く 6 枚のくるみ、真ちゅうの線と八つの角の星。玉は磨いた天然石。
 * 飛び越す時は、実際に跳べる穴を 1 つずつたどって弾む。自分の陣地がいつも手前に来るように盤を回す(2 人で 1 台の時は回さない)。
 * 長さの単位 = となりの穴との間。盤の上の面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T, S3 = Math.sqrt(3) / 2, HR = .3, RM = .405, PY = .292, RT = 7.72, TB = -.6, COL = ['#a8301f', '#2a5597', '#2f7a46', '#d3952c', '#6a4597', '#2b2a2e'];
const TRI = [[0, 1], [-1, 1], [-1, -1], [0, -1], [1, -1], [1, 1]]; // 陣地 0〜5: 手前から時計回り
const xy = ([q, r]) => [q + r / 2, r * S3];
let PTS = null, KEY = null;
const HX = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i + Math.PI / 6; return [Math.cos(a) / Math.sqrt(3), Math.sin(a) / Math.sqrt(3)]; }), campOf = ([q, r]) => { const s = -q - r; return [r > 4, q < -4, s > 4, r < -4, q > 4, s < -4].indexOf(true); };
/** 穴のまわりの六角の板。k = 大きさ、r = 穴の半径。uv は寄せ木の絵(hexwood)の 1 枚の中 */
const cell = (k, r, y) => { const g = P.plate(HX.map((p) => [p[0] * k, p[1] * k]), { y, uvs: 1, holes: [Array.from({ length: T.sm(26, 18) }, (_, i) => { const a = -i / T.sm(26, 18) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; })] }); return g; };
/** 星の線: 先を切った 6 つの山と、谷。d = 外の列の穴の中心からの距離 */
const star = (d, tip) => { const o = [], t = (8 * S3 + 2 * d - tip) / Math.sqrt(3), v = 4 + d / S3; for (let k = 0; k < 6; k++) { const c = Math.cos(k * Math.PI / 3), s = Math.sin(k * Math.PI / 3), R = (x, z) => [x * c - z * s, x * s + z * c]; o.push(R(t, tip), R(-t, tip), R(-v * .5, v * S3)); } return o; };
/** 動かない所: 真ん中の六角の板・くぼみ・黒檀の地・真ちゅうの線・くるみの扇はぎ */
function base(sc, pts, wood) {
  const RR = .43, D = RR - Math.sqrt(RR * RR - HR * HR), prof = [[.0001, -D]], NP = T.sm(7, 4); for (let i = 1; i <= NP; i++) { const r = HR * i / NP; prof.push([r, -D + RR - Math.sqrt(RR * RR - r * r)]); } prof[NP][1] = -.03; prof.push([HR + .012, -.008], [HR + .034, .001]); const pit = T.lathe(prof, T.sm(26, 18));
  { const n = pit.attributes.normal, ix = pit.index.array; let s = 0; for (let i = 0; i < n.count; i++) s += n.getY(i); if (s < 0) { for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); for (let k = 0; k < ix.length; k += 3) [ix[k + 1], ix[k + 2]] = [ix[k + 2], ix[k + 1]]; } }
  const mid = [], pits = [], back = [], edge = new Map(), key = (a) => Math.round(a[0] * 1000) + ',' + Math.round(a[1] * 1000), tile = cell(.972, HR + .02, .004), under = cell(1, HR + .02, -.006);
  pts.forEach((pt, j) => { const [x, z] = xy(pt), a = under.clone(), b = pit.clone(); a.translate(x, 0, z); back.push(a); b.rotateY(T.rnd(j) * 6); b.translate(x, 0, z); pits.push(b); if (campOf(pt) < 0) { const c = tile.clone(); atlas(c, Math.floor(T.rnd(j + 3) * 8)); c.translate(x, 0, z); mid.push(c); }
    HX.forEach((p, i) => { const q = HX[(i + 1) % 6], u = [p[0] + x, p[1] + z], w = [q[0] + x, q[1] + z], k = [key(u), key(w)].sort().join('|'); edge.has(k) ? edge.delete(k) : edge.set(k, [u, w]); }); });
  const nx = new Map(); for (const [a, b] of edge.values()) nx.set(key(a), b); const s0 = [...edge.values()][0][0], loop = [s0]; let c = nx.get(key(s0)); while (c && key(c) !== key(s0) && loop.length < 400) { loop.push(c); c = nx.get(key(c)); }
  const S0 = star(.612, 7.53), S1 = star(.66, 7.575), eb = wood('walnut', .6, '#3a261d'); back.push(P.plate(S0, { y: -.006, uvs: 1, holes: [loop] }));
  sc.add(T.mesh(T.merge(mid), T.phy({ map: T.tex('hexwood', { clamp: true }), color: '#f4e6d2', roughness: .5, clearcoat: .3 }))); sc.add(T.mesh(T.merge(back), eb)); sc.add(T.mesh(T.merge(pits), wood('walnut', .8, '#a98060')));
  sc.add(T.mesh(P.strip(S0, S1, { y: .006 }), P.lay(P.brass({ roughness: .36 })), { cast: false }));
  // 外側: 谷ごとに、木目が中心へ向く 6 枚のくるみ。真ん中に八つの角の星と、縁にそった楓の線
  const L = [], arc = (r, a0, a1, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [-Math.sin(a) * r, Math.cos(a) * r]; }), line = [], ST = [[], []];
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, b = (k + 1) * Math.PI / 3, m = (a + b) / 2, i = k * 3, tipA = S1[i + 1], val = S1[i + 2], tipB = S1[(i + 3) % 18], midA = [(S1[i][0] + tipA[0]) / 2, (S1[i][1] + tipA[1]) / 2], n = ((k + 1) % 6) * 3, midB = [(S1[n][0] + S1[n + 1][0]) / 2, (S1[n][1] + S1[n + 1][1]) / 2]; L.push(P.plate([midA, tipA, val, tipB, midB, ...arc(RT + .02, b, a)], { uvs: .16, rot: m, off: [k * .37, k * .21] }));
    const r0 = arc(7.36, a + .145, b - .145), r1 = arc(7.42, a + .145, b - .145); for (let j = 0; j < r0.length - 1; j++) line.push([r0[j], r0[j + 1], r1[j + 1], r1[j]]); P.star(.92, { y: .004, at: [-Math.sin(m) * 6.22, Math.cos(m) * 6.22] }).forEach((g, j) => ST[j].push(g)); }
  sc.add(T.mesh(T.merge(L), wood('walnut', 1, '#b08a70'))); const mp = P.lay(wood('maple', 1, '#f2dcb8')); sc.add(T.mesh(P.inlay(line, { y: .004, uvs: .8 }), mp, { cast: false })); sc.add(T.mesh(T.merge(ST[0]), mp, { cast: false })); sc.add(T.mesh(T.merge(ST[1]), P.lay(wood('maple', 1, '#a87446')), { cast: false }));
}
const atlas = (g, k) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) / 1.17 + .5 + k % 4) / 4, 1 - (p.getZ(i) / 1.17 + .5 + Math.floor(k / 4)) / 4); };
/** 6 つの陣地の板。使う人の色の染め木、空いている所は桜の 6 枚はぎ */
function camps(pts, own) {
  const g = new THREE.Group(), tile = cell(.972, HR + .02, .004), by = Array.from({ length: 7 }, () => []); pts.forEach((pt, j) => { const k = campOf(pt); if (k < 0) return; const o = own.indexOf(k), [x, z] = xy(pt), c = tile.clone(); if (o < 0) atlas(c, 8 + Math.floor(T.rnd(j) * 8)); else { const u = c.attributes.uv, a = k * Math.PI / 3 + Math.floor(T.rnd(j + 9) * 3) * Math.PI / 3; for (let i = 0; i < u.count; i++) { const q = u.getX(i), w = u.getY(i); u.setXY(i, (q * Math.cos(a) + w * Math.sin(a)) * .5 + T.rnd(j), (w * Math.cos(a) - q * Math.sin(a)) * .5 + T.rnd(j + 60)); } } c.translate(x, 0, z); by[o < 0 ? 6 : o].push(c); });
  by.forEach((l, o) => l.length && T.mesh(T.merge(l), o === 6 ? T.phy({ map: T.tex('hexwood', { clamp: true }), color: '#e9d8c4', roughness: .5, clearcoat: .3 }) : P.dyed(new THREE.Color(COL[o]).lerp(new THREE.Color('#d8b98c'), o === 5 ? .3 : .24)), { parent: g })); return g;
}
/** 玉: STONE = 磨いた天然石(碧玉・ラピス・孔雀石・琥珀・紫水晶・黒瑪瑙) */
const STONE = [['#8f2417', '#d98a66'], ['#1b3b86', '#8fb0e0'], ['#17603a', '#7fc79a'], ['#b87a1c', '#f3d48c'], ['#54307f', '#b79bdc'], ['#1d1c20', '#8c8a8e']];
const ball = (k) => P.marble(STONE[k][0], STONE[k][1], { s: 1.9, thin: .85, coat: .6, rough: .24 });
let SG = null, SM = null;
const def = {
  name: 'chinese', phone: 1536, ink: ['#2b2118', '#463721'], bg: '#a9c6d2', light: { at: [-6.2, 11, -5.2], key: 2.35, color: '#fff3e0', fill: .56, sky: '#fdfaf2', ground: '#b99b74', env: .46, span: 10.5, soft: 2.8 },
  need() { for (const k of ['maple', 'rosewood', 'walnut', 'hexwood']) T.tex(k); },
  build(sc) {
    P.ground(sc, TB, 'linen', '#a9c6d2'); const wood = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .5, clearcoat: .4, clearcoatRoughness: .3 }, o)); base(sc, PTS, wood);
    // ふち: 浅い溝をはさんで、紫檀の輪。内側に真ちゅうの線
    const rim = T.lathe([[RT + .62, TB], [RT + .66, TB + .08], [RT + .66, TB + .36], [RT + .62, -.02], [RT + .53, .08], [RT + .38, .13], [RT + .22, .12], [RT + .1, .06], [RT + .05, 0], [RT + .03, -.035], [RT, -.03], [RT - .03, 0]], 128), u = rim.attributes.uv, p = rim.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)) / Math.PI * 6, k = Math.floor(a); u.setXY(i, Math.hypot(p.getX(i), p.getZ(i)) * .2 + p.getY(i) * .2 + k * .31, a * .7); } sc.add(T.mesh(rim, wood('rosewood', 1, '#e0a98a', { bumpScale: .012 })));
    sc.add(T.mesh(T.lathe([[RT + .13, .075], [RT + .12, .1], [RT + .08, .1], [RT + .06, .04]], T.sm(128, 84)), P.brass(), { cast: false }));
    if (!SG) { SG = new THREE.SphereGeometry(RM, T.sm(40, 22), T.sm(28, 14)); const q = SG.attributes.position, w = SG.attributes.uv; for (let i = 0; i < q.count; i++) w.setXY(i, q.getX(i) * .8 + q.getZ(i) * .3, q.getY(i) * .5); } SM = SM || COL.map((_, k) => ball(k));
  },
  view({ port }) { const r = RT + .62, p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; p.push([Math.cos(a) * r, 0, Math.sin(a) * r]); } p.push([0, TB, r], [r * .7, TB, r * .7], [-r * .7, TB, r * .7]); return { pitch: 1.3, fov: 16, pts: p, pad: port ? [.004, .006, .004, .006] : [.006, .01, .008, .01], key: String(port) }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, .12); if (!p) return null; let b = null, bd = .56; PTS.forEach((_, i) => { const [x, z] = t.xz(i), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = i; } }); return b == null ? null : 'i' + b; },
  hover(k, t) { const [x, z] = t.xz(+k.slice(1)); return T.mark('hover', V(x, .014, z), { shape: 'spot', r: .55 }); }, cancel(t) { t.A.sel = null; t.A.redraw(); },
};
export function render(b, A) {
  PTS = b.pts; const t = T.show(def, A); if (!t) return false; const me = A.mySeat, n = b.camps.length, C = window.CHINESE;
  A.strip(Array.from({ length: n }, (_, k) => `<div class="pl${A.view.toMove === k ? ' turn' : ''}"><span class="dot" style="background:${COL[k]}"></span><span class="who"><span class="nm">${window.esc ? window.esc(A.name(k)) : A.name(k)}</span><span class="nt">${A.note(k) || ''}</span></span></div>`).join(''));
  const turn = mode !== 'pass' && me >= 0 && me < n ? b.camps[me] : 0, ck = b.camps.join(); if (t.ck !== ck) { if (t.decal) t.root.remove(t.decal); t.ck = ck; t.decal = camps(PTS, b.camps); t.add(t.decal); } t.decal.rotation.y = turn * Math.PI / 3;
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
