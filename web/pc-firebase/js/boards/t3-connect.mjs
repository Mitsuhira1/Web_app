/* コネクトフォーの場面(2027-01-02 作り直し。前の、濃い木目・星の象嵌・穴の輪の盤は、ユーザーが「気持ち悪い」と却下): 無地の青い盤。穴のあいた板 2 枚を向かい合わせ、両わきの柱と足で立てる。穴は向こうが見える。
 * 使っていない円盤は置かない(ユーザー「周りにチップを置くな」)。自分の円盤は選んだ列の上に出て、落ちる。相手の円盤は画面の上から来て、落ちる。下で小さくはねる。
 * 次の対局(もう一度)では、底の板が開いて、円盤が卓へすべり出て手前へ去る。待ったは、円盤が上へ抜けて去る。
 * そろった 4 つ: 端から順に真ちゅうの輪、最後に真ちゅうの棒。長さの単位 = 穴の間。x = 列、y = 高さ、z = 手前。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, HR = .405, DR = .465, DT = .21, PZ = .125, PT = .12, FL = .012, Y0 = 1.3, HW = 3.62, G = 46, E1 = .25, UV = .15;
const cx = (c) => c - 3, cy = (r) => Y0 + r, BOT = Y0 - .6, TOP = Y0 + 5.72, FZ = PZ + PT, FRONT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), PLA = { roughness: .32, clearcoat: .5, clearcoatRoughness: .2, fin: false }, BLUE = '#1a62d6', COL = { 1: '#d8261c', 2: '#ffc81f' }, BG = '#e6dcc8';
// ------------------------------------------------------------ 形
/** 木目を (x, y) から決める */
const planar = (g, k = UV, off = [0, 0], rot = 0) => { const p = g.attributes.position, u = new Float32Array(p.count * 2), c = Math.cos(rot), s = Math.sin(rot); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); u[i * 2] = (x * c + y * s) * k + off[0]; u[i * 2 + 1] = (y * c - x * s + z) * k + off[1]; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };
const box = (x0, x1, y0, y1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
/** 前を向いた象嵌(点は [x, 高さ])。z = 面の場所 */
const face = (g) => { g.rotateX(Math.PI / 2); return g; }, up = (l) => l.map(([x, y]) => [x, -y]);
/** 穴のあいた板: 1 マスずつ作って並べる(大きい 1 枚に穴を 42 個あけると、面の割り方がくずれる)。穴のふちは丸くする */
function plate() {
  const e = .05, ho = HR + e, sh = new THREE.Shape([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map((p) => new THREE.Vector2(...p))), h = new THREE.Path(); h.absarc(0, 0, ho, 0, Math.PI * 2, true); sh.holes.push(h);
  const f = new THREE.ShapeGeometry(sh, T.sm(28, 18)), rim = T.lathe([...[0, 1, 2, 3, 4, 5].map((i) => [ho - Math.sin(i * Math.PI / 10) * e, -e + Math.cos(i * Math.PI / 10) * e]), [HR, -PT]], T.sm(56, 36)); rim.rotateX(Math.PI / 2);
  { const n = rim.attributes.normal, x = rim.index.array, A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), p = rim.attributes.position; for (let i = 0; i < n.count; i++) if (n.getX(i) * p.getX(i) + n.getY(i) * p.getY(i) > 0 || n.getZ(i) < -.01) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); /* 穴の内側を向ける */
    for (let i = 0; i < x.length; i += 3) { A.fromBufferAttribute(p, x[i]); B.fromBufferAttribute(p, x[i + 1]).sub(A); C.fromBufferAttribute(p, x[i + 2]).sub(A); B.cross(C); const q = x[i + 2]; if (B.x * n.getX(q) + B.y * n.getY(q) + B.z * n.getZ(q) < 0) [x[i + 1], x[i + 2]] = [x[i + 2], x[i + 1]]; } }
  const L = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const q of [f, rim]) { const g = q.clone(); g.translate(cx(c), cy(r), FZ); L.push(g); }
  const y0 = Y0 - .5, y1 = Y0 + 5.5; for (const s of [-1, 1]) L.push(box(Math.min(s * 3.5, s * HW), Math.max(s * 3.5, s * HW), BOT, y1, PZ, FZ)); L.push(box(-3.5, 3.5, BOT, y0, PZ, FZ));
  L.push(box(-HW, HW, y1, y1 + .2, PZ, FZ));
  // 内側の面(円盤の通る側)。穴からのぞいた時に見える
  { const q = new THREE.Shape([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map((p) => new THREE.Vector2(...p))), k = new THREE.Path(); k.absarc(0, 0, HR, 0, Math.PI * 2, true); q.holes.push(k); const g0 = new THREE.ShapeGeometry(q, T.sm(28, 18)); g0.rotateY(Math.PI); for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) { const g = g0.clone(); g.translate(cx(c), cy(r), PZ); L.push(g); } }
  return planar(T.merge(L), UV, [.52, .1]);
}
/** 円盤: 縁だけが少し高い、平らな物 */
function discGeo() {
  const h = DT / 2, b = .05, half = (s) => [[DR, 0], [DR, h - b], ...[1, 2, 3, 4, 5].map((i) => [DR - b + Math.cos(i * Math.PI / 10) * b, h - b + Math.sin(i * Math.PI / 10) * b]), [.385, h], [.37, h - .004], [.35, h - .018], [.335, h - .022], [0, h - .022]].map(([x, y]) => [x, y * s]);
  const g = T.lathe([...half(-1).slice(1).reverse(), ...half(1)], T.sm(48, 32)), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .42 + .5, (p.getZ(i) + p.getY(i) * .8) * .42 + .3); return g;
}
/** 画面の外(上) */
const AWAY = TOP + 8;
const spin = (i) => (T.rnd(i * 11 + 3) - .5) * 2.2, stand = (a) => FRONT.clone().multiply(T.yaw(a));
const inAt = (i) => ({ p: V(cx(i % 7), cy(Math.floor(i / 7)), 0), q: stand(spin(i)) }), overAt = (c, y = TOP + .62, a = .4) => ({ p: V(cx(c), y, 0), q: stand(a) });
const tFall = (h) => Math.sqrt(2 * h / G) * 1000 * 1.0;
/** 高さ h から落ちて、2 回はねて止まる。t = 秒 → 下からの高さ */
function fallY(h, t) { let a = Math.sqrt(2 * h / G); if (t < a) return h - G * t * t / 2; t -= a; let v = E1 * G * a; for (let i = 0; i < 3; i++) { const d = 2 * v / G; if (t < d) return v * t - G * t * t / 2; t -= d; v *= E1; } return 0; }
const fallMs = (h) => { const a = Math.sqrt(2 * h / G); return (a + 2 * a * (E1 + E1 * E1 + E1 * E1 * E1)) * 1000; };

const def = {
  name: 'connect', phone: 2048, ink: ['#2b2118', '#463721'], bg: BG, light: { at: [-5.2, 9.5, 11.5], key: 2.35, color: '#fff1dc', fill: .6, sky: '#fdf6ea', ground: '#7a5a44', env: .46, span: 9.5, soft: 2.8 },
  need() {},
  build(sc) {
    { const m = P.ground(sc, 0, 'linen', BG); m.position.z = -24;
      // 灯の届かない奥は暗い(板の筋が遠くで詰まって、ちらつかないように)
      const zs = [-3, -6, -9, -13, -19, -69], al = [0, .16, .42, .72, .94, 1], pos = [], col = [], ix = [], c = new THREE.Color(def.bg); zs.forEach((z, i) => { for (const x of [-70, 70]) { pos.push(x, .01 + i * .012, z); col.push(c.r, c.g, c.b, al[i]); } if (i) { const a = i * 2 - 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ix); const f = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false })); f.renderOrder = -1; sc.add(f); }
    const board = T.phy({ ...PLA, color: BLUE });
    // 穴のあいた板を 2 枚、間をあけて向かい合わせる。両わきの柱と足
    const pl = plate(); sc.add(T.mesh(pl, board)); { const m = T.mesh(pl, board); m.rotation.y = Math.PI; sc.add(m); }
    const pt = TOP + .02, post = T.slab(T.rectPts(.34, .62), .12, .1, pt, .06, { uvs: .2 }), foot = T.slab(T.rectPts(.42, 2.7), .2, 0, .26, .09, { uvs: .2 });
    for (const s of [-1, 1]) for (const g of [post, foot]) sc.add(T.mesh(g, board, { at: [s * (HW + .1), 0, 0] }));
    // 底の板(奥の辺が軸)。次の対局で開く
    const bar = sc.bar = new THREE.Group(); bar.position.set(0, Y0 - DR - .02, -PZ + .012); bar.add(T.mesh(planar(box(-HW + .02, HW - .02, -.018, .018, 0, .22), .3), board)); sc.add(bar);
    const dg = discGeo(), dm = {}; for (const c of [1, 2]) dm[c] = T.phy({ ...PLA, color: COL[c] }); sc.dg = dg; sc.dm = dm;
    sc.discs = { 1: [], 2: [] }; for (const c of [1, 2]) for (let i = 0; i < 21; i++) { const p = sc.piece(T.mesh(dg, dm[c]), 'disc', { foot: 0 }); p.col = c; sc.discs[c].push(p); }
    sc.on = new Map(); sc.win = new THREE.Group(); sc.add(sc.win);
  },
  view({ port }) { return { pitch: port ? .4 : .33, fov: 17, pts: port ? [[-4.05, 0, 1.45], [4.05, 0, 1.45], [-4.05, TOP + 1.05, 0], [4.05, TOP + 1.05, 0]] : [[-4.2, 0, 1.6], [4.2, 0, 1.6], [-4.1, TOP + 1.05, 0], [4.1, TOP + 1.05, 0]], pad: port ? [.006, .006, .006, .006] : [.012, .008, .012, .012], key: String(port) }; },
  cell(ray) { const k = (.2 - ray.origin.z) / ray.direction.z; if (!(k > 0)) return null; const x = ray.origin.x + ray.direction.x * k, y = ray.origin.y + ray.direction.y * k, c = Math.floor(x + 3.5); return c >= 0 && c < 7 && y > .1 && y < TOP + 1.2 ? 'col' + c : null; },
  hover(k, t) { const c = +k.slice(3), g = new THREE.Group(); if (!t.next || t.pre === c) return null; const m = new THREE.Mesh(t.dg, t.dm[t.next]); { const o = overAt(c); m.position.copy(o.p); m.quaternion.copy(o.q); } m.castShadow = true; g.add(m); if (t.A.hints) { const e = P.ghost(t.dg, t.dm[t.next], 'c4' + t.next); e.position.copy(inAt(t.land(c) * 7 + c).p); e.quaternion.copy(inAt(t.land(c) * 7 + c).q); g.add(e); } return g; },
  /** 見えるのは、盤の中・落とす前・動いている円盤だけ */
  before(R, t) { const on = new Set(t.on.values()); for (const c of [1, 2]) for (const p of t.discs[c]) p.g.visible = on.has(p) || p.segs.length > 0 || p === t.held; },
  tick(t, now) { let live = false; if (t.slideBar) { const [a, d] = t.slideBar, u = (now - a) / d; if (u >= 1) { t.slideBar = null; t.bar.rotation.x = 0; } else { t.bar.rotation.x = u < 0 ? 0 : 1.5 * (ss(0, 130 / d, u) - ss(1 - 260 / d, 1, u)); live = true; } } for (const m of t.win.children) if (m.userData.a != null) { const u = (now - m.userData.a) / m.userData.d; m.userData.f(Math.max(0, Math.min(1, u)), m); if (u >= 1) m.userData.a = null; else live = true; } return live; },
};
let pre = null;
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; window.BOARDKIT.pair(A, '赤', '#D8261C', '黄', '#F0B81C');
  const port = t.port, human = A.view.human && !A.view.outcome, legal = new Set(human ? A.view.legal : []), sp = A.speed, now = performance.now(), st = t.st && t.st.port === port ? t.st : null, same = st && st.h === A.handle, old = same ? st.cells : null, moved = old && old.some((v, i) => v !== b.cells[i]);
  t.land = (c) => { for (let r = 0; r < 6; r++) if (!b.cells[r * 7 + c]) return r; return 5; }; if (moved || !same || !A.pre || !legal.has(pre)) pre = null; t.pre = pre;
  if (A.reduce || !same) t.finish(); let end = 0; const clack = (ms, k, r) => A.later(ms, () => K.clack('wood', k, r));
  t.topOf = (c) => { if (!c) return null; const on = new Set(t.on.values()), l = t.discs[c].filter((p) => !on.has(p)); return l[l.length - 1] || null; };
  // ---- 前の対局の円盤が残っていて、新しい対局が始まった: 棒を抜いて落とす
  const spill = !same && st && t.on.size && !b.cells.some(Boolean) && !A.reduce;
  // ---- 無くなった円盤(待った・新しい対局・読み直し)
  const gone = [...t.on].filter(([i, p]) => b.cells[i] !== p.col); if (!spill) gone.sort((a, c) => c[0] - a[0]);
  if (spill) {
    // 底の板が開く → 列ごとに下の円盤から受け皿へすべり出る(下の辺が手前へ、上の辺が背板をすべり下りる)→ 皿へ戻る
    clack(60, .4, 1.25); const at = [], ST = 185; let last = 0;
    [...t.on].sort((x, y) => x[0] - y[0]).forEach(([i, p]) => { const r = Math.floor(i / 7), c = i % 7, s0 = 110 + T.rnd(c * 5 + 2) * 95 + r * 40, a = r ? Math.max(s0 + tFall(cy(r) - DR - FL), at[c] + ST) : s0 + tFall(cy(0) - DR - FL); at[c] = a; last = Math.max(last, a); p.out = { i, c, r, s0, a }; });
    t.slideBar = [now, (last + 420) * sp]; clack(last + 200, .4, 1.1); let n = 0;
    [...t.on.values()].sort((x, y) => x.out.a - y.out.a).forEach((p) => { const { i, c, r, s0, a } = p.out, x1 = cx(c) + (T.rnd(i * 7 + 2) - .5) * .06, z1 = 1.02 + T.rnd(i * 3 + 1) * .12, y1 = FL + DT / 2 + (r % 2) * DT, home = { p: V(x1 * 1.25, y1, 15), q: T.yaw(spin(i) + 2) }, k = n++;
      t.go(p, { p: V(cx(c), FL + DR, 0), q: stand(spin(i) + .5) }, { at: now + s0 * sp, dur: (a - s0) * sp, hop: 0, ease: (u, x, f, o) => { x.g.position.set(cx(c), f.p.y + (o.p.y - f.p.y) * u * u, 0); x.g.quaternion.copy(stand(spin(i) + .5 * u * u)); } });
      t.go(p, { p: V(x1, y1, z1), q: T.yaw(spin(i) + .5) }, { dur: 240 * sp, hop: 0, ease: (u, x, f, o) => { const w = Math.PI / 2 * (1 - ss(0, .74, u)), h = DR * Math.cos(w) + (z1 - DR) * ss(.25, 1, u); x.g.position.set(cx(c) + (x1 - cx(c)) * u, FL + DR * Math.sin(w) + (y1 - FL) * Math.cos(w), h); x.g.quaternion.setFromAxisAngle(V(1, 0, 0), w).multiply(T.yaw(spin(i) + .5)); } });
      if (k % 2 === 0) clack(a, .2 + T.rnd(i) * .2, .85 + T.rnd(i + 4) * .3);
      end = Math.max(end, t.go(p, home, { delay: 40 * sp, dur: 460 * sp, hop: 0, ease: (u, x, f, o) => { const w = u * u; x.g.position.lerpVectors(f.p, o.p, w); x.g.quaternion.slerpQuaternions(f.q, o.q, w); } })); });
    t.on.clear();
  } else for (const [i, p] of gone) { t.on.delete(i); if (moved && !A.reduce) end = Math.max(end, t.go(p, overAt(i % 7, AWAY, spin(i)), { dur: 460 * sp, hop: 0, ease: (u, x, f, o) => { x.g.position.lerpVectors(f.p, o.p, u * u * (1.6 - .6 * u)); } })); }
  // ---- 新しい円盤
  let hitAt = 0; b.cells.forEach((v, i) => {
    if (!v || t.on.has(i)) return; const p = t.topOf(v); if (!p) return; t.on.set(i, p); const c = i % 7, r = Math.floor(i / 7), to = inAt(i);
    if (!moved || i !== b.last || A.reduce) { t.put(p, to); return; }
    const o = overAt(c), h = o.p.y - to.p.y, mine = t.from === c; if (mine) t.put(p, o); else { t.put(p, overAt(c, AWAY)); end = t.go(p, o, { dur: 420 * sp, hop: 0, ease: (u, x, f, q) => { x.g.position.lerpVectors(f.p, q.p, 1 - (1 - u) ** 2); x.g.quaternion.copy(q.q); } }); }
    const a0 = .4, d0 = mine ? 0 : 420 + 60, dur = fallMs(h), a = tFall(h); t.go(p, to, { delay: mine ? 0 : 60 * sp, dur: dur * sp, hop: 0, ease: (k, x, f, q) => { x.g.position.set(q.p.x, q.p.y + (k >= 1 ? 0 : fallY(h, k * dur / 1000)), 0); const w = Math.min(1, k * dur / a); x.g.quaternion.copy(stand(a0 + (spin(i) - a0) * w * w)); } });
    A.sfx('MANCALA_DROP', d0 + a, { volume: .75 }); clack(d0 + a, .5, .82); clack(d0 + a + 2 * a * E1, .26, .95); clack(d0 + a + 2 * a * (E1 + E1 * E1), .12, 1.05); hitAt = now + (d0 + a) * sp; end = Math.max(end, now + (d0 + dur) * sp);
  }); t.from = null;
  // ---- 仮置き: 列の上に浮かせておく
  t.next = human ? b.turn + 1 : 0; t.held = null; if (pre != null && t.next) { const p = t.topOf(t.next); if (p) { t.held = p; t.put(p, overAt(pre)); } }
  // ---- そろった 4 つ
  const wk = (b.win || []).length ? A.handle + ':' + b.win.join() : ''; if (wk !== t.wk || !same) { t.wk = wk; t.win.clear(); if (wk) { const ord = b.win.slice().sort((x, y) => x % 7 - y % 7 || x - y), ani = moved && !A.reduce, a0 = Math.max(end, now) + 140 * sp, zf = FZ + .015, gold = t.gold || (t.gold = P.brass({ color: '#e8b85a', roughness: .24, envMapIntensity: 1.5 }));
    ord.forEach((i, n) => { const p = inAt(i).p, m = new THREE.Mesh(new THREE.TorusGeometry(HR + .055, .05, 10, 56), gold); m.position.set(p.x, p.y, zf); m.castShadow = true; m.scale.z = .7; t.win.add(m); if (ani) { m.visible = false; m.userData = { a: a0 + n * 160 * sp, d: 380 * sp, f: (u, q) => { q.visible = u > 0; const s = u < .5 ? .5 + .72 * ss(0, .5, u) : 1.22 - .22 * ss(.5, 1, u); q.scale.set(s, s, .7); } }; A.sfx('PEG', (a0 - now) / sp + n * 160, { volume: .7, rate: .95 + n * .12 }); } });
    const A0 = inAt(ord[0]).p, B0 = inAt(ord[ord.length - 1]).p, len = A0.distanceTo(B0), g = T.lathe(T.curve([[0, -.12], [.07, -.09], [.098, -.02], [.075, .05], [.045, .1, 1], [.05, len - .1, 1], [.075, len - .05], [.098, len + .02], [.07, len + .09], [0, len + .12]], 5), 24); const l = new THREE.Mesh(g, gold); l.castShadow = true; l.position.set(A0.x, A0.y, zf + .05); l.quaternion.setFromUnitVectors(V(0, 1, 0), B0.clone().sub(A0).normalize()); t.win.add(l); if (ani) { l.visible = false; l.userData = { a: a0 + (ord.length * 160 + 60) * sp, d: 320 * sp, f: (u, q) => { q.visible = u > 0; q.scale.y = Math.max(.02, ss(0, 1, u)); } }; end = a0 + (ord.length * 160 + 60 + 320 + 200) * sp; } } }
  if (moved && !A.reduce) A.land(-1); if (end > now && !A.reduce) A.anim((end - now) / 1 + 30);
  t.st = { h: A.handle, port, cells: b.cells.slice() };
  // ---- 最後に落とした円盤の印
  t.setMarks([], 0);
  let html = ''; for (let c = 0; c < 7; c++) html += T.hit(`data-col="${c}"`, [cx(c), .5, 0, 1, .5, TOP + .4], legal.has(c), `${c + 1}列`);
  T.board(t, A, html, (d) => { if (d.col == null || !human) return; const c = +d.col; if (!legal.has(c)) return; if (A.pre && pre !== c) { pre = c; A.redraw(); return; } t.from = pre === c || t.hk === 'col' + c ? c : null; pre = null; A.play(c); });
  return true;
}
export const defs = () => [def];
