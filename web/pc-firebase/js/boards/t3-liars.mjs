/* ライアーズダイスの場面(2026-12-29): 木の卓。席ごとに革の敷物と、伏せた革のコップ。手前は自分のダイスを並べる革の受け皿。長さの単位 = サイコロの 1 辺。
 * ラウンドの初め: 全員がコップを伏せたまま(飛び出さず、中も見えない)卓の上で強く振り、自分のコップだけ開けて目を並べる。
 * ダウト・ジャスト: 全員のコップを順に開け、合う目が 1 つずつ跳ねて数が上がる。ダイスを失う人の 1 個は、卓の外へはじかれる。
 * 名札・宣言の欄・ボタンは nine.js の LIARS.ui(平面の盤と同じ物)。相手の目は、見せる時まで場面に作らない。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const { THREE, V, ss } = T, H = .5, CR = 1.95, CH = 3.05, MAT = .09;
const LEA = [['#8f5030', '#5d2f1a'], ['#4d6684', '#2c3d52'], ['#96413a', '#5b2320'], ['#5f7340', '#384624'], ['#775588', '#46304f'], ['#a0813a', '#5f4a1d']];
const SHAKE = 1250, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), X = V(1, 0, 0), Z = V(0, 0, 1);
/** 席の場所。k = 相手の人数、i = 左から何番目。port = 0(横長)・1(縦長)・2・3(縦長だが盤の高さが足りない。3 = 相手が 4 人以上) */
function seatAt(i, k, port) {
  if (port >= 2) { const x = i - (k - 1) / 2; return V(x * (k > 3 ? 4.25 : k === 2 ? 6 : 5.4), 0, -3.7); }
  if (!port) { const s = [0, 0, 8.4, 7.4, 5.7, 4.72][k] || 4.72, x = (i - (k - 1) / 2) * s; return V(x, 0, -4.3 + 1.1 * (x / 10) * (x / 10)); }
  if (k <= 3) { const x = (i - (k - 1) / 2) * (k === 2 ? 5.6 : 4.92); return V(x, 0, -5.4); }
  const top = Math.ceil(k / 2), r = i < top ? 0 : 1, j = r ? i - top : i, n = r ? k - top : top; return V((j - (n - 1) / 2) * (n === 2 ? 5.6 : 4.92), 0, r ? -3.2 : -10.4);
}
const trayAt = (port) => V(0, 0, port === 1 ? 4.9 : port === 2 ? 4.3 : port ? 5.8 : 4.5), sideAt = (port) => (port ? V(port >= 2 ? 19 : 11.5, 0, 3.4) : V(-6.9, 0, 4.2));
const rowAt = (i, n, port, m = 1) => { const t = trayAt(port); return V((i - (n - 1) / 2) * 1.55 * m, MAT + H * m, t.z + [.06, -.05, .04, -.06, .03][i % 5]); }, rowYaw = (i) => [.1, -.07, .05, -.09, .06][i % 5];
/** 伏せたコップの中の並び(中心からのずれと向き) */
function heap(n, seed) { const R = [0, 0, .66, .8, .88, 1.03][n] || 1.03, a0 = T.rnd(seed) * 6.3; return Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2, r = R + T.rnd(seed + i * 7) * .08; return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: -a + (T.rnd(seed + i * 3 + 1) - .5) * .35 }; }); }
const lay = (v, yaw) => new THREE.Quaternion().setFromAxisAngle(T.Y, yaw).multiply(K.upQ(v));

const def = {
  name: 'liars', phone: 2048, noTap: true, ink: ['#fff6e4', '#ecdcc2'], bg: '#54362a', light: { at: [-7, 15, -5.2], key: 2.35, color: '#fff2dd', fill: .62, sky: '#fff8ec', ground: '#8a6a50', env: .5, span: 14, soft: 2.6 },
  need() { for (const n of ['walnut', 'felt', 'leather']) T.tex(n); for (const n of ['felt-n', 'leather-n']) T.tex(n, { color: false }); },
  build(sc) {
    P.ground(sc, 0, 'hide', '#54362a'); sc.sk = K.skin(); sc.dim = K.skin('#857b6b', '#7a3029', '#2a2524', { roughness: .5, clearcoat: .1 }); sc.sets = LEA.map(() => null);
    const lea = (rx, ry, c) => T.phy({ map: T.tex('leather', { rep: [rx, ry] }), normalMap: T.tex('leather-n', { color: false, rep: [rx, ry] }), normalScale: new THREE.Vector2(.5, .5), color: c, roughness: .55, clearcoat: .15, clearcoatRoughness: .5 }); sc.lea = lea;
    // 受け皿: 縁を縫った革
    const w = 9.0, d = 2.7, g = sc.mat = new THREE.Group(); g.add(T.mesh(T.slab(T.rectPts(w, d), .42, 0, MAT, .05, { uvs: .3 }), lea(1, 1, '#5b3726'))); const s = T.drawn(w, d, 90, (c) => { c.strokeStyle = '#dcc08c'; c.lineWidth = .045; c.lineCap = 'round'; c.setLineDash([.16, .13]); c.beginPath(); c.roundRect(-w / 2 + .2, -d / 2 + .2, w - .4, d - .4, .3); c.stroke(); }); s.position.y = MAT + .004; g.add(s); sc.add(g);
  },
  view({ sc }) { const port = sc.lay,  o = sc.seats || [], x = port === 1 ? 7.2 : Math.max(port ? 7.6 : 10.4, ...o.map((s) => Math.abs(s.x) + (port ? 2.3 : 2.7))), z0 = Math.min(-4, ...o.map((s) => s.z)), t = trayAt(port); return { pitch: port ? 1.06 : .98, fov: 17, pts: [[-x, 0, 0], [x, 0, 0], ...o.map((s) => [s.x, CH + .3, z0 - (port === 1 ? 3.1 : port ? 1.6 : 1)]), [-4.5, 0, t.z + (port >= 2 ? 2.2 : 1.45)], [4.5, 0, t.z + (port >= 2 ? 2.2 : 1.45)]], pad: [.01, .005, .02, .005], key: [port, o.length, z0].join() }; },
  cell: () => null,
};
/** 席のコップと敷物(色は席ごと) */
function setOf(t, seat) {
  const i = seat % LEA.length; if (t.sets[i]) return t.sets[i]; const [c, trim] = LEA[i], g = new THREE.Group(), k = K.cup(CR, CH, { color: c, trim }); k.rotation.x = Math.PI; k.position.y = CH; g.add(k); const rb = CR * .84; T.mesh(T.lathe([[rb - .5, -.012], [rb - .46, -.03], [rb - .42, -.012]], T.sm(48, 36)), t.lea(1, 1, trim), { parent: k, cast: false });
  const p = t.piece(g, 'cup', { foot: 4.3, blobOp: .55 }), pad = new THREE.Group(); T.mesh(T.lathe([[2.42, 0], [2.42, .03], [2.38, .05], [0, .05]], 64), t.lea(1.4, 1.4, trim), { parent: pad, cast: false }); const st = T.drawn(5, 5, 70, (q) => { q.strokeStyle = '#dcc08c'; q.lineWidth = .045; q.lineCap = 'round'; q.setLineDash([.16, .13]); q.beginPath(); q.arc(0, 0, 2.2, 0, 7); q.stroke(); }); st.position.y = .054; pad.add(st); t.add(pad); t.applyEnv(pad);
  return (t.sets[i] = { cup: p, pad, dice: [] });
}
function diceOf(t, s, n, m = 1) { while (s.dice.length < n) { const p = t.piece(K.die(t.sk), 'die', { foot: 1.22, blobOp: .5 }); s.dice.push(p); } s.dice.forEach((p, i) => { if (i >= n) { p.g.visible = false; t.ground(p); } }); return s.dice.slice(0, n).map((p) => { p.rest = H * m; p.g.scale.setScalar(m); return p; }); }
const cutOn3 = () => typeof S !== 'undefined' && S.set.cutin && !S.set.reduce; // 「対局開始」の帯が消えてから振る
const show = (t, p, v) => { p.g.visible = v; t.ground(p); };
const setCup = (t, c, p, q) => { c.g.visible = true; c.g.position.copy(p); c.g.quaternion.copy(q || T.Q0); t.ground(c); };
/** 1 つの物を from(始める時の姿)から to へ。hop = 途中の高さ */
function slide(t, p, a, d, to, { hop = 0, ease = (u) => ss(0, 1, u), spin = 0, start, end } = {}) { let f = null; return { a, b: a + d, f: (u) => { if (!f) { f = { p: p.g.position.clone(), q: p.g.quaternion.clone() }; if (start) start(); } const h = ease(u); p.g.position.lerpVectors(f.p, to.p, h); p.g.position.y += Math.sin(Math.PI * u) * hop; p.g.quaternion.slerpQuaternions(f.q, to.q, h); if (spin) p.g.quaternion.premultiply(qa.setFromAxisAngle(X, spin * Math.sin(Math.PI * u))); t.ground(p); }, end }; }

/** 盤に使える所の形(スマホの縦で、宣言の欄を引いた残りが低い時は、席を 1 列にして前後をつめる) */
function shape(t, b) { if (!t.port) return 0; const w = document.querySelector('#boardwrap'); if (!w) return 1; const h = w.clientHeight - 140, r = h / Math.max(1, w.clientWidth); return r < (b.n > 4 ? 1.12 : .92) ? (b.n > 4 ? 3 : 2) : 1; }
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const L = window.LIARS, lr = b.lastRound, now = performance.now(), port = t.lay = shape(t, b), sp = A.speed, me = Math.max(0, b.me), gate = !!document.getElementById('passgate');
  const st = t.st && t.st.h === A.handle && t.st.port === port && t.st.me === me && t.st.n === b.n ? t.st : null, known = st ? st.lr : lr ? lr.roundNo : 0, fresh = !st, hold = !!(st && now < st.until && st.mv === A.view.moves), going = hold && st.rev, news = !hold && st && lr && lr.roundNo !== known;
  const revealing = going || news, ui = L.ui(b, A, revealing), who = (s) => A.name(s);
  // ---- 席
  const opps = []; for (let k = 1; k < b.n; k++) opps.push((me + k) % b.n); t.seats = opps.map((s, i) => seatAt(i, opps.length, port)); const at = new Map(opps.map((s, i) => [s, t.seats[i]])), tray = trayAt(port); at.set(me, tray); t.mat.position.copy(tray);
  const seats = [me, ...opps], S = new Map(seats.map((s) => [s, setOf(t, s)])), had = (s) => (revealing ? lr.allDice[s] || [] : []).length, live = (s) => (revealing ? had(s) > 0 : b.diceCounts[s] > 0);
  t.sets.forEach((x, i) => { if (x && !seats.some((s) => s % LEA.length === i)) { x.pad.visible = false; show(t, x.cup, false); x.dice.forEach((p) => show(t, p, false)); } });
  const mine = revealing ? lr.allDice[me] || [] : b.myDice || [], MS = port >= 2 ? Math.min(1.7, Math.max(1.15, opps.length * .34)) : 1, ms = (s) => (s === me ? MS : 1), home = (s) => (s === me ? sideAt(port) : at.get(s)), away = (s) => at.get(s).clone().add(V(0, 0, port >= 2 ? -3 : -3.5));
  t.mat.scale.set(MS, 1, MS); for (const q of seats) S.get(q).cup.g.scale.setScalar(ms(q));
  const myPose = (i, n, v) => ({ p: rowAt(i, n, port, MS), q: lay(v, rowYaw(i)), s: MS });
  if (!hold) {
    if (t.stop) t.stop(); t.fx = null; const list = [];
    for (const s of seats) { const x = S.get(s), p = at.get(s); x.pad.visible = s !== me; x.pad.position.set(p.x, 0, p.z); if (!live(s)) { show(t, x.cup, false); if (!news) x.dice.forEach((d) => show(t, d, false)); } }
    const begin = !revealing && (fresh ? A.view.moves === 0 : st.round !== b.roundNo || st.after); let total = 0;
    if (news) total = open(list); else if (begin && !A.reduce && !gate) total = shake(list); else still();
    t.st = { h: A.handle, port, me, n: b.n, round: b.roundNo, lr: lr ? lr.roundNo : 0, mv: A.view.moves, rev: !!news, until: now + total * sp, after: news, bids: (b.bidHistory || []).length };
    if (st && !revealing && !begin && (b.bidHistory || []).length > st.bids && b.lastBidder >= 0 && !A.reduce) { const x = S.get(b.lastBidder); if (x && b.lastBidder !== me) list.push({ a: 0, b: 300 * sp, f: (u) => { const h = home(b.lastBidder); setCup(t, x.cup, V(h.x, Math.sin(Math.PI * Math.min(1, u * 1.35)) * .42, h.z), qa.setFromAxisAngle(X, Math.sin(Math.PI * u) * .13)); } }); }
    if (list.length) { K.play(t, list); if (total) A.anim(total + 40); }
    if (news && !b.done) A.later(total, () => { if (t.st && t.st.mv === A.view.moves) { t.st.until = 0; A.redraw(); } });
  }
  /** 動きなし: いまの姿 */
  function still() { t.count = null; for (const s of seats) if (live(s)) { const x = S.get(s); setCup(t, x.cup, gate && s === me ? tray.clone().setY(MAT) : home(s)); if (s !== me || gate) x.dice.forEach((d) => show(t, d, false)); else diceOf(t, x, mine.length, MS).forEach((d, i) => { K.paint(d.g, t.sk); d.g.visible = true; t.put(d, myPose(i, mine.length, mine[i])); }); } }
  /** ラウンドの初め: コップをかぶせる → 卓の上ですべらせて振る → 自分だけ開ける */
  function shake(L1) {
    t.count = null; let end = 0; seats.filter(live).forEach((s, j) => {
      const x = S.get(s), c = at.get(s).clone().setY(s === me ? MAT : 0), n = b.diceCounts[s], a = j * 18 + (fresh ? (A.view.moves === 0 && cutOn3() ? 1500 : 700) : 0), up = st && x.cup.g.visible && x.cup.g.position.distanceTo(c) > .4, cov = up ? 430 : 60, dice = x.dice.filter((d) => d.g.visible), hp = heap(n, b.roundNo * 31 + s * 7), M = ms(s);
      if (up) { dice.forEach((d, i) => { const h = heap(dice.length, b.roundNo * 17 + s)[i]; L1.push(slide(t, d, a * sp, 230 * sp, { p: V(c.x + h.x * M, c.y + H * M, c.z + h.z * M), q: d.g.quaternion.clone() })); }); L1.push(slide(t, x.cup, a * sp, cov * sp, { p: c, q: T.Q0 }, { hop: 2.6, spin: -.25, end: (cut) => { dice.forEach((d) => show(t, d, false)); if (!cut) K.clack('wood', .4, .9); } })); } else { setCup(t, x.cup, c); dice.forEach((d) => show(t, d, false)); }
      // 伏せたまま(飛び出さない・中は見えない)、1 秒に約 4 回の速さで強く振る。ヨットの筒と同じ速さ。最後にとんと止める
      const t0 = a + cov, sd = T.rnd(b.roundNo * 3) < .5 ? -1 : 1, N = 5, own = s === me, ax = own ? .8 : .34, az = own ? .3 : .56; let last = 0; L1.push({ a: t0 * sp, b: (t0 + SHAKE) * sp, f: (u) => { const e = ss(0, .07, u) * (1 - ss(.9, 1, u)) * (.94 + .06 * Math.sin(u * 23 + s)), w = Math.sin(u * Math.PI * 2 * N) * e, z = (own ? Math.sin(u * Math.PI * 4 * N) : w * .9 + Math.cos(u * Math.PI * 2 * N) * e * .3), tl = w * (own ? .07 : .045);
        setCup(t, x.cup, V(c.x + w * ax * sd, c.y + Math.abs(tl) * CR * M, c.z + z * az), qa.setFromAxisAngle(Z, -tl * sd).multiply(qb.setFromAxisAngle(T.Y, w * .16)));
        const k = Math.floor(u * 2 * N + .5); if (j < 2 && k !== last && u < .96) { last = k; for (let q = 0; q < (own ? 3 : 2); q++) A.later(q * 31 + T.rnd(k * 3 + q) * 16, () => K.clack(q ? 'dice' : 'wall', (own ? .42 : .24) + T.rnd(k * 5 + q + j) * .28, .88 + T.rnd(k + q * 3) * .24)); } } });
      const t1 = t0 + SHAKE; L1.push({ a: t1 * sp, b: (t1 + 130) * sp, f: (u) => setCup(t, x.cup, c.clone().add(V(0, Math.sin(Math.PI * u) * .13, 0))), end: (cut) => { if (!cut && j < 2) K.clack('wood', .55, .86); } }); end = Math.max(end, t1 + 170);
      if (s === me && mine.length) { const t2 = t1 + 210, ds = diceOf(t, x, mine.length, MS), o = mine.map((_, i) => (i * 3 + b.roundNo) % mine.length), ok = new Set(o).size === mine.length ? o : mine.map((_, i) => i); ds.forEach((d) => { if (!up) show(t, d, false); });
        L1.push({ a: t2 * sp, b: t2 * sp, f: () => ds.forEach((d, i) => { const h = hp[ok[i]]; K.paint(d.g, t.sk); d.g.visible = true; d.floor = MAT; t.pose(d, { p: V(c.x + h.x * M, MAT + H * M, c.z + h.z * M), q: lay(mine[i], h.yaw), s: MS }); }) });
        L1.push(slide(t, x.cup, (t2 + 20) * sp, 520 * sp, { p: sideAt(port), q: T.Q0 }, { hop: 2.5, spin: .5, end: (cut) => { if (!cut) K.clack('wood', .32, .95); } })); ds.forEach((d, i) => L1.push(slide(t, d, (t2 + 420 + i * 34) * sp, 330 * sp, myPose(i, mine.length, mine[i]), { hop: .12, end: (cut) => { if (!cut && i % 2 === 0) K.clack('floor', .22, 1.1); } }))); end = Math.max(end, t2 + 420 + 34 * 5 + 330); }
    }); return end;
  }
  /** ダウト・ジャスト: 開ける → 合う目を 1 つずつ数える → 失う人の 1 個がはじかれる */
  function open(L1) {
    const bid = lr.bid, hit = (v) => v === bid.face || (b.wildOnes && v === 1 && bid.face !== 1), order = seats.filter(live), k0 = order.indexOf(lr.bidder); order.push(...order.splice(0, Math.max(0, k0))); const T0 = A.reduce ? 0 : 1180, all = [], marks = []; t.count = 0; t.setMarks([], 0);
    order.forEach((s, j) => {
      const x = S.get(s), v = lr.allDice[s] || [], c = at.get(s), hp = heap(v.length, lr.roundNo * 31 + s * 7), ds = diceOf(t, x, v.length, ms(s)), a = T0 + j * 130; ds.forEach((d, i) => { K.paint(d.g, t.sk); if (s === me) { d.g.visible = true; d.floor = MAT; if (!d.segs.length) t.put(d, myPose(i, v.length, v[i])); } else { d.floor = .05; t.put(d, { p: V(c.x + hp[i].x * 1.12, .05 + H, c.z + hp[i].z * 1.12 + .1), q: lay(v[i], hp[i].yaw) }); show(t, d, false); } all.push({ d, s, hit: hit(v[i]) }); });
      if (s === me) return; if (A.reduce) { ds.forEach((d) => show(t, d, true)); setCup(t, x.cup, away(s)); return; }
      setCup(t, x.cup, c); L1.push({ a: a * sp, b: a * sp, f: () => ds.forEach((d) => show(t, d, true)) }, slide(t, x.cup, (a + 10) * sp, 560 * sp, { p: away(s), q: T.Q0 }, { hop: 2.3, spin: -.55, end: (cut) => { if (!cut) K.clack('wood', .34, .92); } })); if (j < 9) A.later(a, () => K.clack('wood', .2, 1.12));
    });
    A.land(-1); A.cut({ who: { name: who(lr.caller) }, text: `${lr.action === 'exact' ? 'ジャスト' : 'ダウト'}!`, tone: 'red', font: 'mo', ms: 1250 });
    const good = all.filter((q) => q.hit), Tc = T0 + (order.length - 1) * 130 + 700, step = Math.min(300, Math.max(150, 2600 / Math.max(1, good.length))), ring = (d) => { const m = T.mark('win', V(d.g.position.x, d.floor + .02, d.g.position.z), { w: 1.42 * d.g.scale.x, d: 1.42 * d.g.scale.x }); m.children[0].rotation.y = new THREE.Euler().setFromQuaternion(d.g.quaternion, 'YXZ').y; return m; };
    const tick = (n) => { t.count = n; const e = document.querySelector('#boardwrap .ld4-n'); if (e) { e.textContent = n; if (!A.reduce) e.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' }); } };
    const dim = () => all.forEach((q) => { if (!q.hit) K.paint(q.d.g, t.dim); }); if (A.reduce) { dim(); good.forEach((q) => t.marks.add(ring(q.d))); t.count = good.length; T.dirty(); return 3000; }
    L1.push({ a: (Tc - 120) * sp, b: (Tc - 120) * sp, f: dim });
    good.forEach((q, i) => { let y0 = 0; const a = Tc + i * step; L1.push({ a: a * sp, b: (a + 260) * sp, f: (u) => { if (!y0) { y0 = q.d.g.position.y; const m = ring(q.d); marks.push(m); t.marks.add(m); tick(i + 1); A.sfx('PEG', 0, { volume: .6, rate: .9 + i * .045 }); } q.d.g.position.y = y0 + Math.sin(Math.PI * u) * .85; t.ground(q.d); } }); });
    let Te = Tc + good.length * step + 620;
    // 失うダイス: 合っていない 1 個(無ければ最後の 1 個)が、卓の外へ転がり出る
    for (const s of lr.losers || []) { const L2 = all.filter((q) => q.s === s), q = L2.filter((z) => !z.hit).pop() || L2[L2.length - 1]; if (!q) continue; const c = at.get(s), out = s === me ? V((port ? 1 : -.35) * 6, 0, 8) : V((c.x || .4) > 0 ? 12 : -12, 0, c.z - 7), ax = V(out.z, 0, -out.x).normalize(); let f = null; L1.push({ a: Te * sp, b: (Te + 900) * sp, f: (u) => { if (!f) { f = { p: q.d.g.position.clone(), q: q.d.g.quaternion.clone() }; A.sfx('PEG', 0, { volume: .7, rate: .7 }); K.paint(q.d.g, t.sk); } const h = u, y = u < .42 ? Math.sin(Math.PI * u / .42) * 2.1 : u < .72 ? Math.sin(Math.PI * (u - .42) / .3) * .7 : 0; q.d.g.position.set(f.p.x + out.x * h, f.p.y + y, f.p.z + out.z * h); q.d.g.quaternion.setFromAxisAngle(ax, u * 9).multiply(f.q); q.d.floor = 0; t.ground(q.d); }, end: () => show(t, q.d, false) }); for (const h of [.42, .72]) A.later(Te + 900 * h, () => K.clack('wood', .5 - h * .3, 1)); }
    if ((lr.losers || []).length) Te += 1000; return Te + (b.done ? 700 : 260);
  }
  // ---- 文字
  const tag = (s) => { const p = at.get(s); return `<div class="ld4-seat${b.alive[s] || (revealing && had(s)) ? '' : ' out'}${!revealing && s === b.turn && !b.done ? ' turn' : ''}" data-public-seat="${s}" data-at="${[p.x, 0, p.z + 2.25].map((v) => v.toFixed(2))}">${L.slots(revealing ? had(s) : b.diceCounts[s])}<div class="ld3-nm">${esc(who(s))}</div></div>`; };
  const bid = !revealing && b.currentBid; let html = opps.map(tag).join('');
  if (bid && b.lastBidder >= 0) { const p = at.get(b.lastBidder), own = b.lastBidder === me, bx = port === 1 ? 4.9 : port ? Math.max(5, Math.abs(t.seats[0].x) - .9) : 9; html += `<div class="ld3-bubble ld4-bub ${own ? 'b' : 't'}${st && (b.bidHistory || []).length > st.bids && !A.reduce ? ' in' : ''}" data-at="${(own ? [port ? -2.3 : -2.6, 0, tray.z - (port >= 2 ? 1.95 : 2.15)] : [Math.max(-bx, Math.min(bx, p.x)), 0, p.z + (port >= 2 ? -.5 : port ? 3.95 : 3.75)]).map((v) => v.toFixed(2))}">${L.die(bid.face, 30, { shadow: false })}<span class="x">×</span><span class="q">${bid.qty}</span><span class="u">個</span></div>`; }
  if (revealing) html += `<div class="ld4-count" data-at="0,0,${(port === 1 ? 1.6 : port === 3 ? 2.1 : port ? 1.5 : 1.15).toFixed(2)}">${L.die(lr.bid.face, 40, { shadow: false })}<span class="x">×</span><b class="ld4-n">${t.count ?? 0}</b><span class="small">宣言は ${lr.bid.qty} 個</span></div>`;
  T.board(t, A, html, ui.tap, { wrap: (v) => `<div class="ld4"><div class="ld4-view">${v}</div><div class="ld3-pick ld4-pick${ui.mob ? ' mob' : ''}${ui.canPick ? '' : ' off'}">${ui.inner}</div></div>` }); ui.acts();
  if (!revealing) { const M = []; if (bid && !gate) mine.forEach((v, i) => { if (v === bid.face || (b.wildOnes && v === 1 && bid.face !== 1)) { const p = rowAt(i, mine.length, port, MS), m = T.mark('win', V(p.x, MAT + .012, p.z), { w: 1.4 * MS, d: 1.4 * MS }); m.children[0].rotation.y = rowYaw(i); M.push(m); } }); t.setMarks(M, 0); }
  return true;
}
export const defs = () => [def];
