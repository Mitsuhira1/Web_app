/* コネクトフォーの場面(2026-12-29): 木の卓に立つ盤。前後 2 枚の板(丸い穴 7×6)の間へ、赤と青の円盤を上から落とす。
 * 円盤は重さで落ちて、下で小さくはねる。残りの円盤は、盤の横(縦長は手前)に積んである。
 * 次の対局(もう一度)では、下の棒が横へ抜けて円盤がばらばらと落ち、山へ戻る。待ったは、円盤が上へ抜けて山へ戻る。
 * そろった 4 つ: 端から順に金の輪、最後に線(平面の盤で決まった見せ方と同じ)。長さの単位 = 穴の間。x = 列、y = 高さ。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, HR = .405, DR = .465, DT = .21, PZ = .125, PT = .13, Y0 = 1.12, G = 46, E1 = .3;
const cx = (c) => c - 3, cy = (r) => Y0 + r, TOP = Y0 + 5.92, FRONT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), COL = { 1: '#c22d24', 2: '#2b5cb0' };
/** 穴のあいた板 1 枚。1 マスずつ作って並べる(大きい 1 枚に穴を 42 個あけると、面の割り方がくずれる) */
function plate() {
  const sh = new THREE.Shape([new THREE.Vector2(-.5, -.5), new THREE.Vector2(.5, -.5), new THREE.Vector2(.5, .5), new THREE.Vector2(-.5, .5)]), h = new THREE.Path(); h.absarc(0, 0, HR + .055, 0, Math.PI * 2, true); sh.holes.push(h);
  const f = new THREE.ShapeGeometry(sh, 28), rim = T.lathe([[HR + .055, PT / 2], [HR + .03, PT / 2 - .006], [HR + .012, PT / 2 - .024], [HR, PT / 2 - .055], [HR, -PT / 2 + .055], [HR + .012, -PT / 2 + .024], [HR + .03, -PT / 2 + .006], [HR + .055, -PT / 2]].reverse(), 48); rim.rotateX(Math.PI / 2);
  // 穴の内側を向ける(回して作った面は外を向くため)
  { const n = rim.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); const ix = rim.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; } }
  const list = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const s of [1, -1]) { const g = f.clone(); if (s < 0) g.rotateY(Math.PI); g.translate(cx(c), cy(r), s * PT / 2); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .13 + .5 + s * .2, p.getY(i) * .13); list.push(g); if (s > 0) { const q = rim.clone(); q.translate(cx(c), cy(r), 0); const v = q.attributes.uv; for (let i = 0; i < v.count; i++) v.setXY(i, q.attributes.position.getX(i) * .13 + .5, q.attributes.position.getY(i) * .13); list.push(q); } }
  // 上と下の縁
  for (const [y, h2, dz] of [[Y0 + 5.5 + .1, .2, PT], [Y0 - .5 - .03, .06, PT]]) { const b = new THREE.BoxGeometry(7, h2, dz); b.translate(0, y, 0); const p = b.attributes.position, u = b.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .13 + .5, p.getY(i) * .13 + p.getZ(i) * .13); list.push(b); }
  return T.merge(list);
}
/** 山の場所。k 個目(0 が一番下)。横長 = 盤の左右、縦長 = 手前の左右。7 枚ずつ 3 つの山 */
function pileAt(col, k, port) { const s = col === 1 ? -1 : 1, j = Math.floor(k / 7), y = DT / 2 + (k % 7) * (DT + .004), w = T.rnd(k * 3 + col) - .5, w2 = T.rnd(k * 5 + col) - .5; const p = port ? V(s * (.78 + j * 1.06), y, 3.1) : V(s * (5.05 + (j === 1 ? .55 : 0)), y, .95 - j * 1.02); p.x += w * .05; p.z += w2 * .05; return { p, q: T.yaw(w * 6) }; }
const inAt = (i) => ({ p: V(cx(i % 7), cy(Math.floor(i / 7)), 0), q: FRONT }), overAt = (c, y = TOP + .62) => ({ p: V(cx(c), y, 0), q: FRONT });
const tFall = (h) => Math.sqrt(2 * h / G) * 1000 * 1.0;
/** 高さ h から落ちて、2 回はねて止まる。t = 秒 → 下からの高さ */
function fallY(h, t) { let a = Math.sqrt(2 * h / G); if (t < a) return h - G * t * t / 2; t -= a; let v = E1 * G * a; for (let i = 0; i < 3; i++) { const d = 2 * v / G; if (t < d) return v * t - G * t * t / 2; t -= d; v *= E1; } return 0; }
const fallMs = (h) => { const a = Math.sqrt(2 * h / G); return (a + 2 * a * (E1 + E1 * E1 + E1 * E1 * E1)) * 1000; };

const def = {
  name: 'connect', ink: ['#2b1a0e', '#3f2814'], bg: '#d9bf92', light: { at: [-5.5, 11, 9.5], key: 2.2, color: '#fff3df', fill: .62, sky: '#fffaf2', ground: '#b99b74', env: .5, span: 13, soft: 2.8 },
  need() { for (const k of ['oak', 'maple', 'walnut']) T.tex(k); },
  build(sc) {
    { const m = T.mesh(T.flat(110, 210), T.std({ map: T.tex('oak', { rep: [110 / 28.8, 210 / 14.4], off: [.13, .31] }), color: '#f4e6cf', roughness: .5 }), { cast: false }); m.position.z = -75; sc.add(m);
      // 奥へ行くほど板の目を消して、地の色へ(穴から見える板の筋で、円盤が見にくくならないように)
      const zs = [-2.2, -4, -6, -9, -13, -190], al = [0, .3, .62, .88, 1, 1], pos = [], col = [], ix = [], c = new THREE.Color('#d9bf92'); zs.forEach((z, i) => { for (const x of [-70, 70]) { pos.push(x, [.004, .01, .03, .08, .16, 6][i], z); col.push(c.r, c.g, c.b, al[i]); } if (i) { const a = i * 2 - 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ix); const f = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false })); f.renderOrder = -1; sc.add(f); } const oak = T.phy({ map: T.tex('maple', { rep: [1, 1] }), color: '#c58a55', grain: 1.6, roughness: .46, clearcoat: .22, clearcoatRoughness: .35 }), wal = T.phy({ map: T.tex('walnut', { rep: [1, 1], rot: Math.PI / 2 }), color: '#a6745a', roughness: .42, clearcoat: .28, clearcoatRoughness: .35 });
    const g = plate(), rack = new THREE.Group(); for (const s of [1, -1]) rack.add(T.mesh(g, oak, { at: [0, 0, s * (PZ + PT / 2)] })); sc.add(rack);
    // 左右の柱と足、柱をとめる真ちゅうのねじ
    const post = T.slab(T.rectPts(.5, .74), .09, .2, TOP + .02, .07, { uvs: .2 }), foot = T.slab(T.rectPts(.86, 3.0), .2, 0, .34, .09, { uvs: .2 }), sr = T.lathe([[.085, 0], [.085, .02], [.06, .05], [0, .06]].reverse().reverse(), 20), brass = P.gold();
    for (const s of [-1, 1]) { rack.add(T.mesh(post, wal, { at: [s * 3.76, 0, 0] })); rack.add(T.mesh(foot, wal, { at: [s * 3.76, 0, 0] })); for (const y of [Y0 + .2, Y0 + 4.9]) { const m = T.mesh(sr, brass, { at: [s * 3.76, y, .37] }); m.rotation.x = Math.PI / 2; rack.add(m); } }
    // 下の棒(抜くと円盤が落ちる)。つまみは右の外
    const bar = sc.bar = new THREE.Group(); { const b = T.slab(T.rectPts(7.1, .3), .06, Y0 - .5 - .16, Y0 - .5 + .03, .03, { uvs: .2 }); bar.add(T.mesh(b, wal)); const k = T.lathe([[0, -.12], [.15, -.11], [.2, 0], [.15, .11], [0, .12]], 24); const m = T.mesh(k, brass, { at: [4.13, Y0 - .57, 0] }); m.rotation.z = Math.PI / 2; bar.add(m); } sc.add(bar);
    const dg = P.discGeo(DR, DT, { groove: [.78, .5], b: .05, dish: .012 }), dm = {}; for (const c of [1, 2]) dm[c] = T.phy({ color: COL[c], roughness: .3, clearcoat: .6, clearcoatRoughness: .18 }); sc.dg = dg; sc.dm = dm;
    sc.discs = { 1: [], 2: [] }; for (const c of [1, 2]) for (let i = 0; i < 21; i++) { const p = sc.piece(T.mesh(dg, dm[c]), 'disc', { foot: 0 }); p.col = c; sc.discs[c].push(p); }
    sc.on = new Map(); sc.win = new THREE.Group(); sc.add(sc.win);
  },
  view({ port }) { return { pitch: port ? .36 : .3, fov: 17, pts: port ? [[-4.2, 0, 1.4], [4.2, 0, 1.4], [-4.05, TOP + 1.05, 0], [4.05, TOP + 1.05, 0], [-3.4, 0, 3.7], [3.4, 0, 3.7]] : [[-6.1, 0, 1.4], [6.1, 0, 1.4], [-4.1, TOP + 1.05, 0], [4.1, TOP + 1.05, 0]], pad: port ? [.006, .006, .006, .006] : [.012, .008, .012, .012], key: String(port) }; },
  cell(ray) { const k = (.2 - ray.origin.z) / ray.direction.z; if (!(k > 0)) return null; const x = ray.origin.x + ray.direction.x * k, y = ray.origin.y + ray.direction.y * k, c = Math.floor(x + 3.5); return c >= 0 && c < 7 && y > .1 && y < TOP + 1.2 ? 'col' + c : null; },
  hover(k, t) { const c = +k.slice(3), g = new THREE.Group(); if (!t.next || t.pre === c) return null; const m = new THREE.Mesh(t.dg, t.dm[t.next]); m.position.copy(overAt(c).p); m.quaternion.copy(FRONT); m.castShadow = true; g.add(m); if (t.A.hints) { const e = P.ghost(t.dg, t.dm[t.next], 'c4' + t.next); e.position.copy(inAt(t.land(c) * 7 + c).p); e.quaternion.copy(FRONT); g.add(e); } return g; },
  before(R, t) { const p = t.topOf && t.topOf(t.next); if (t.hid && t.hid !== p) { t.hid.g.visible = true; t.hid = null; } if (p && !p.segs.length) { p.g.visible = !(t.hover && t.next); t.hid = p; } },
  tick(t, now) { let live = false; if (t.slideBar) { const [a, d] = t.slideBar, u = (now - a) / d; if (u >= 1) { t.slideBar = null; t.bar.position.x = 0; } else { t.bar.position.x = u < 0 ? 0 : 7.2 * (ss(0, .18, u) - ss(.8, 1, u)); live = true; } } for (const m of t.win.children) if (m.userData.a != null) { const u = (now - m.userData.a) / m.userData.d; m.userData.f(Math.max(0, Math.min(1, u)), m); if (u >= 1) m.userData.a = null; else live = true; } return live; },
};
let pre = null;
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; window.BOARDKIT.pair(A, '赤', '#C8362E', '青', '#2F5FAE');
  const port = t.port, human = A.view.human && !A.view.outcome, legal = new Set(human ? A.view.legal : []), sp = A.speed, now = performance.now(), st = t.st && t.st.port === port ? t.st : null, same = st && st.h === A.handle, old = same ? st.cells : null, moved = old && old.some((v, i) => v !== b.cells[i]);
  t.land = (c) => { for (let r = 0; r < 6; r++) if (!b.cells[r * 7 + c]) return r; return 5; }; if (moved || !same || !A.pre || !legal.has(pre)) pre = null; t.pre = pre;
  if (A.reduce || !same) t.finish(); let end = 0; const used = new Set(t.on.values()), pileN = (c) => t.discs[c].filter((p) => !used.has(p)), clack = (ms, k, r) => A.later(ms, () => K.clack('wood', k, r));
  t.topOf = (c) => { if (!c) return null; const on = new Set(t.on.values()), l = t.discs[c].filter((p) => !on.has(p)); return l[l.length - 1] || null; };
  // ---- 前の対局の円盤が残っていて、新しい対局が始まった: 棒を抜いて落とす
  const spill = !same && st && t.on.size && !b.cells.some(Boolean) && !A.reduce;
  // ---- 無くなった円盤(待った・新しい対局・読み直し)
  const gone = [...t.on].filter(([i, p]) => b.cells[i] !== p.col); if (!spill) gone.sort((a, c) => c[0] - a[0]);
  if (spill) {
    t.slideBar = [now, 1500 * sp]; clack(120, .5, .8); const cnt = { 1: 0, 2: 0 }; for (const c of [1, 2]) cnt[c] = pileN(c).length;
    [...t.on].sort((x, y) => x[0] - y[0]).forEach(([i, p], n) => { const r = Math.floor(i / 7), c = i % 7, d0 = (200 + T.rnd(i) * 60 + r * 42) * sp, h = cy(r) - DR, tf = tFall(h), sd = T.rnd(i * 7 + 2) - .5, x1 = cx(c) + sd * 1.6, z1 = 1.0 + T.rnd(i * 3 + 1) * 1.1 + r * .1, k = cnt[p.col]++, home = pileAt(p.col, k, port);
      t.go(p, { p: V(cx(c), DR, .05), q: FRONT }, { at: now + d0, dur: tf * sp, hop: 0, ease: (u, x, f, o) => { x.g.position.set(cx(c), f.p.y + (o.p.y - f.p.y) * u * u, 0); } });
      t.go(p, { p: V(x1, DT / 2 + .012 * (n % 5), z1), q: T.yaw(sd * 5) }, { dur: (300 + T.rnd(i * 9) * 90) * sp, hop: 0, ease: (u, x, f, o) => { const h2 = 1 - (1 - u) * (1 - u); x.g.position.lerpVectors(f.p, o.p, h2); x.g.position.y = f.p.y + (o.p.y - f.p.y) * ss(.25, .95, u) + Math.sin(Math.PI * Math.min(1, u * 1.6)) * .16 * (u < .63 ? 1 : 0); x.g.quaternion.slerpQuaternions(f.q, o.q, ss(.2, .95, u)); } });
      if (n % 2 === 0) clack((d0 + tf * sp) / sp, .22 + T.rnd(i) * .25, .85 + T.rnd(i + 4) * .3);
      const e = t.go(p, home, { dur: 420 * sp, delay: (330 + (n % 9) * 26) * sp, hop: .9, ease: 'fly' }); end = Math.max(end, e); if (n % 3 === 0) clack((e - now) / sp - 30, .24, 1.12 + T.rnd(n) * .1); });
    t.on.clear();
  } else for (const [i, p] of gone) { t.on.delete(i); const c = i % 7, left = pileN(p.col).filter((q) => q !== p && ![...t.on.values()].includes(q)).length; used.delete(p); const home = pileAt(p.col, Math.min(20, pileN(p.col).indexOf(p)), port); if (moved && !A.reduce && left >= 0) { t.go(p, overAt(c), { dur: 320 * sp, hop: 0, ease: 'plain' }); end = Math.max(end, t.go(p, home, { dur: 460 * sp, hop: .5, ease: 'fly', land: () => K.clack('floor', .3, 1.05) })); } else t.put(p, home); }
  // ---- 新しい円盤
  let hitAt = 0; b.cells.forEach((v, i) => {
    if (!v || t.on.has(i)) return; const p = t.topOf(v); if (!p) return; t.on.set(i, p); p.g.visible = true; if (t.hid === p) t.hid = null; const c = i % 7, r = Math.floor(i / 7), to = inAt(i);
    if (!moved || i !== b.last || A.reduce) { t.put(p, to); return; }
    const o = overAt(c), h = o.p.y - to.p.y, mine = t.from === c; if (mine) t.put(p, o); else { const u = t.go(p, o, { dur: 430 * sp, hop: port ? 1.2 : .9, ease: (k, x, f, q) => { const e = ss(0, 1, k); x.g.position.set(f.p.x + (q.p.x - f.p.x) * e, f.p.y + (q.p.y - f.p.y) * (1 - (1 - k) * (1 - k)), f.p.z + (q.p.z - f.p.z) * e + Math.sin(Math.PI * k) * (port ? .6 : 1.1)); x.g.quaternion.slerpQuaternions(f.q, q.q, ss(0, .7, k)); } }); end = u; }
    const d0 = mine ? 0 : 430 + 60, dur = fallMs(h), a = tFall(h); t.go(p, to, { delay: mine ? 0 : 60 * sp, dur: dur * sp, hop: 0, ease: (k, x, f, q) => { x.g.position.set(q.p.x, q.p.y + (k >= 1 ? 0 : fallY(h, k * dur / 1000)), 0); x.g.quaternion.copy(FRONT); } });
    A.sfx('MANCALA_DROP', d0 + a, { volume: .75 }); clack(d0 + a, .5, .82); clack(d0 + a + 2 * a * E1, .26, .95); clack(d0 + a + 2 * a * (E1 + E1 * E1), .12, 1.05); hitAt = now + (d0 + a) * sp; end = Math.max(end, now + (d0 + dur) * sp);
  }); t.from = null;
  // ---- 山(残りの円盤)をそろえる
  for (const c of [1, 2]) { const on = new Set(t.on.values()); t.discs[c].filter((p) => !on.has(p)).forEach((p, k) => { if (!p.segs.length) t.put(p, pileAt(c, k, port)); }); }
  // ---- 仮置き: 列の上に浮かせておく
  t.next = human ? b.turn + 1 : 0; if (pre != null && t.next) { const p = t.topOf(t.next); if (p) t.put(p, overAt(pre)); }
  // ---- そろった 4 つ
  const wk = (b.win || []).length ? A.handle + ':' + b.win.join() : ''; if (wk !== t.wk || !same) { t.wk = wk; t.win.clear(); if (wk) { const ord = b.win.slice().sort((x, y) => x % 7 - y % 7 || x - y), ani = moved && !A.reduce, a0 = Math.max(end, now) + 140 * sp, zf = PZ + PT + .02, gold = new THREE.MeshBasicMaterial({ color: '#ffd94f' }), pale = new THREE.MeshBasicMaterial({ color: '#fff3b0' });
    ord.forEach((i, n) => { const p = inAt(i).p, m = new THREE.Mesh(new THREE.TorusGeometry(DR * 1.02, .055, 10, 48), gold); m.position.set(p.x, p.y, zf); m.scale.z = .5; t.win.add(m); if (ani) { m.visible = false; m.userData = { a: a0 + n * 160 * sp, d: 380 * sp, f: (u, q) => { q.visible = u > 0; const s = u < .5 ? .5 + .72 * ss(0, .5, u) : 1.22 - .22 * ss(.5, 1, u); q.scale.set(s, s, .5); } }; A.sfx('PEG', (a0 - now) / sp + n * 160, { volume: .7, rate: .95 + n * .12 }); } });
    const A0 = inAt(ord[0]).p, B0 = inAt(ord[ord.length - 1]).p, len = A0.distanceTo(B0), g = new THREE.CapsuleGeometry(.062, len, 6, 12); g.translate(0, len / 2, 0); const l = new THREE.Mesh(g, pale); l.position.set(A0.x, A0.y, zf + .05); l.quaternion.setFromUnitVectors(V(0, 1, 0), B0.clone().sub(A0).normalize()); t.win.add(l); if (ani) { l.visible = false; l.userData = { a: a0 + (ord.length * 160 + 60) * sp, d: 320 * sp, f: (u, q) => { q.visible = u > 0; q.scale.y = Math.max(.02, ss(0, 1, u)); } }; end = a0 + (ord.length * 160 + 60 + 320 + 200) * sp; } } }
  if (moved && !A.reduce) A.land(-1); if (end > now && !A.reduce) A.anim((end - now) / 1 + 30);
  t.st = { h: A.handle, port, cells: b.cells.slice() };
  // ---- 最後に落とした円盤の印
  t.setMarks([], 0);
  let html = ''; for (let c = 0; c < 7; c++) html += T.hit(`data-col="${c}"`, [cx(c), .5, 0, 1, .5, TOP + .4], legal.has(c), `${c + 1}列`);
  T.board(t, A, html, (d) => { if (d.col == null || !human) return; const c = +d.col; if (!legal.has(c)) return; if (A.pre && pre !== c) { pre = c; A.redraw(); return; } t.from = pre === c || t.hk === 'col' + c ? c : null; pre = null; A.play(c); });
  return true;
}
export const defs = () => [def];
