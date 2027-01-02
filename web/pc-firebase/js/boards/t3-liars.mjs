/* ライアーズダイスの場面(2026-12-29、2027-01-02 に動きを作り直し): 革の卓。席ごとに革の敷物と、伏せた革のコップ。手前は自分のダイスを並べる革の受け皿。長さの単位 = サイコロの 1 辺。
 * ラウンドの初め: 手で寄せ集めて、コップをかぶせ、伏せたまま卓の上で強く振る(中は見えない)。相手は奥のふちを上げてのぞき、自分はコップを開けて 1 個ずつ列に並べる。
 * ダウト・ジャスト: 全員のコップを、持ち主の方へ傾けて開ける。合う目を指で 1 個ずつ前へ引き出しながら数える。失う 1 個は、持ち主が拾って卓の外へ放る。
 * 中のサイコロは dice-sim.mjs の計算(伏せたコップ・床をすべらせる)で、開けた時の散らばり方も、寄せた時の詰まり方も計算どおり。
 * 名札・宣言の欄・ボタンは nine.js の LIARS.ui(平面の盤と同じ物)。相手の目は、見せる時まで場面に作らない。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
const SIM = K.sim, { THREE, V, ss } = T, H = .5, CR = 1.95, CH = 3.05, MAT = .09, PAD = .05;
const RIM = CR + .045, TH = .7, IN = { r0: 1.51, r1: 1.8, y0: .19, h: CH }, FLIP = SIM.axis(1, 0, 0, Math.PI); // ふちの外の半径、開ける時の傾き、コップの内側、逆さ
const SHAKE = 1250, GATHER = 300, COVER = 400, OPEN = 500, BACK = 520; // ミリ秒
const LEA = [['#8f5030', '#5d2f1a'], ['#4d6684', '#2c3d52'], ['#96413a', '#5b2320'], ['#5f7340', '#384624'], ['#775588', '#46304f'], ['#a0813a', '#5f4a1d']];
/** 席の場所。k = 相手の人数、i = 左から何番目。port = 0(横長)・1(縦長)・2・3(縦長だが盤の高さが足りない。3 = 相手が 4 人以上) */
function seatAt(i, k, port) {
  if (port >= 2) { const x = i - (k - 1) / 2; return V(x * (k > 3 ? 4.25 : k === 2 ? 6 : 5.4), 0, -3.7); }
  if (!port) { const s = [0, 0, 8.4, 7.4, 5.7, 4.72][k] || 4.72, x = (i - (k - 1) / 2) * s; return V(x, 0, -4.3 + 1.1 * (x / 10) * (x / 10)); }
  if (k <= 3) { const x = (i - (k - 1) / 2) * (k === 2 ? 5.6 : 4.92); return V(x, 0, -5.4); }
  const top = Math.ceil(k / 2), r = i < top ? 0 : 1, j = r ? i - top : i, n = r ? k - top : top; return V((j - (n - 1) / 2) * (n === 2 ? 5.6 : 4.92), 0, r ? -3.2 : -10.4);
}
const trayAt = (port) => V(0, 0, port === 1 ? 4.9 : port === 2 ? 4.3 : port ? 5.8 : 4.5), sideAt = (port) => (port ? V(port >= 2 ? 19 : 11.5, 0, 3.4) : V(-6.9, 0, 4.2));
const rowAt = (i, n, port, m = 1) => { const t = trayAt(port); return V((i - (n - 1) / 2) * 1.55 * m, MAT + H * m, t.z + [.06, -.05, .04, -.06, .03][i % 5]); }, rowYaw = (i) => [.1, -.07, .05, -.09, .06][i % 5];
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
/** 席のサイコロ n 個(見えている物から使う)。keep = 余りを、まだ隠さない */
function diceOf(t, s, n, m = 1, keep = false) { s.dice.sort((a, b) => b.g.visible - a.g.visible); while (s.dice.length < n) { const p = t.piece(K.die(t.sk), 'die', { foot: 1.22, blobOp: .5 }); show(t, p, false); s.dice.push(p); } s.dice.forEach((p, i) => { if (i >= n && !keep) { p.g.visible = p.seen = false; t.ground(p); } }); return s.dice.slice(0, n).map((p) => { p.rest = H * m; p.g.scale.setScalar(m); return p; }); }
const cutOn3 = () => typeof S !== 'undefined' && S.set.cutin && !S.set.reduce; // 「対局開始」の帯が消えてから振る
const show = (t, p, v) => { p.g.visible = v; p.seen = false; t.ground(p); };
/** 計算した姿 k(置き場の真ん中から見た、サイコロ 1 個分の長さ)を、場面の c に写す。m = 大きさ、y = 床の高さ */
const put = (t, p, c, k, m = 1, y = 0) => { const g = p.g, x = c.x + k.p[0] * m, Y = y + k.p[1] * m, z = c.z + k.p[2] * m, q = k.q, r = g.quaternion; if (p.seen && Math.abs(g.position.x - x) + Math.abs(g.position.y - Y) + Math.abs(g.position.z - z) < .002 && Math.abs(r.x * q[0] + r.y * q[1] + r.z * q[2] + r.w * q[3]) > .9999995) return; p.seen = true; g.position.set(x, Y, z); r.set(q[0], q[1], q[2], q[3]); t.ground(p); }; // 止まっている物は描き直させない
const REST = { p: [0, 0, 0], q: [0, 0, 0, 1] };

// ------------------------------------------------------------ 手の動き
/** 伏せたコップの姿。d の側のふちが上がり、反対のふちが支えになる。(x, y, z) = 口の真ん中、th = 傾き。計算と絵で同じ物を使う */
const tip = (x, y, z, dx, dz, th) => { const q = SIM.axis(-dz, 0, dx, th), r = SIM.turn(q, dx, 0, dz); return { p: [x + RIM * (r[0] - dx), y + RIM * r[1], z + RIM * (r[2] - dz)], q }; };
/** 計算で使うコップ(底が原点で、口の方が +y)の姿にする */
const upside = (k) => { const b = SIM.turn(k.q, 0, CH, 0); return { p: [k.p[0] + b[0], k.p[1] + b[1], k.p[2] + b[2]], q: SIM.mul(k.q, FLIP) }; };
/** 開ける: 置き場の側のふちを支えに傾けて中を見せ、そのままサイコロの上を越えて運び、平らにもどして置く。d = 上がる側の向き、l = 置き場までの長さ */
const opening = (d, l) => (u) => { const h = ss(.2, .94, u) * l; return tip(-d.x * h, (.34 + l * .05) * ss(.14, .5, u) * (1 - ss(.62, .97, u)), -d.z * h, d.x, d.z, TH * ss(0, .36, u) * (1 - ss(.5, .95, u))); };
/** かぶせる: 進む側のふちを上げて越えて来て、後ろのふちから着き、前のふちが落ちて閉まる(u = 1 で音) */
const covering = (d, l) => (u) => { const h = (1 - ss(.04, .76, u)) * l, k = Math.max(0, (u - .7) / .3); return tip(-d.x * h, (.34 + l * .05) * ss(0, .3, u) * (1 - ss(.48, .8, u)), -d.z * h, d.x, d.z, TH * ss(0, .34, u) * (1 - k * k)); };
/** 伏せたまま振る: 卓の上をすべらせて 1 秒に約 4 回。上を持って押すので、進む向きへ少し倒れ、後ろのふちが浮く。回ごとの大きさと間は、人ごとに少しずつ違う */
function shaking(own, seed) {
  const r = SIM.rng(seed), sec = own ? SHAKE / 1000 : 1.13 + r() * .17, hz = own ? 5 / sec : 3.9 + r() * .5, ph = r() * 6.3, sd = r() < .5 ? -1 : 1, amp = .95 + r() * .1, ax = own ? .8 : .34, az = own ? .3 : .56, lx = own ? sd : ax * sd / .655, lz = own ? 0 : az / .655;
  return { sec, at: (t) => { const e = ss(0, .09, t) * (1 - ss(sec - .14, sec - .01, t)), f = Math.PI * 2 * hz * (t + .007 * Math.sin(t * 6 + ph)), w = (Math.sin(f) + .15 * Math.sin(2 * f + .5)) * e * amp * (1 + .09 * Math.sin(t * 5.1 + ph)), l = (.72 * Math.cos(f) - .7 * Math.sin(f)) * e, g = l < 0 ? 1 : -1;
    return tip(w * ax * sd, 0, (own ? Math.sin(2 * f) * e : w * .9 + Math.cos(f) * e * .3) * az, lx * g, lz * g, Math.abs(l) * .078); } };
}
/** 振っている間に、中でサイコロが当たる時刻(絵には出さないので、音だけに使う) */
const rattle = (n, K0, seed) => { const S = SIM.settle(n, { seed, g: 190, max: K0.sec, least: 9, cup: { ...IN, over: true, free: 1e9, at: (t) => upside(K0.at(t)) }, start: (r, i) => ({ p: [Math.cos(i * 6.28 / n) * (n > 1 ? .9 : 0), H, Math.sin(i * 6.28 / n) * (n > 1 ? .9 : 0)], q: SIM.axis(0, 1, 0, r() * 6) }) }); let last = -1; return S.hits.filter((h) => h.k > .2 && h.t - last > .045 && (last = h.t)); };
/** のぞく: 持ち主の側(奥)のふちを少し上げて、目を確かめてもどす */
const peeking = (k) => (u) => { const v = Math.max(0, (u - .68) / .32); return tip(0, 0, 0, 0, -1, k * ss(0, .36, u) * (1 - v * v)); };

/** 中で落ち着いてから開けた時の、サイコロの残り方。vals の目は deal(止まった場所) で付ける。t0 秒までは伏せたまま(見えない。振り終わりの所だけを計算して、並びをばらけさせる) */
function under(vals, seed, d, l, deal) {
  const n = vals.length, t0 = .56, sec = OPEN / 1000, go = opening(d, l); let a0 = 0, wd = [1, 0];
  const S = SIM.throwDice(vals, { seed, tries: 40, max: 1.9, g: 190, deal, fit: (B) => B.every((b) => Math.hypot(b.p[0], b.p[2]) < 1.5 && Math.hypot(b.p[0] + d.x * l, b.p[2] + d.z * l) > RIM + .62),
    make: (r) => { const a = r() * 6.3, h = (n > 4 ? .68 : .97) + r() * .2; wd = [Math.cos(a), Math.sin(a)]; return { cup: { ...IN, over: true, free: t0 + sec * .56, at: (t) => { if (t < .4) { const e = (1 - ss(.24, .4, t)) * Math.sin(Math.PI * 2 * 4.2 * t) * h; return upside(tip(wd[0] * e, 0, wd[1] * e, 1, 0, 0)); } return upside(go(Math.max(0, Math.min(1, (t - t0) / sec)))); } } }; },
    start: (r, i) => { if (!i) a0 = r() * 6.3; const mid = n > 3 && seed % 2, a = a0 + i / (mid ? n - 1 : n) * Math.PI * 2 + (r() - .5) * .5, R = n === 1 ? r() * .8 : mid && i === n - 1 ? .1 : .62 + r() * .4 + (mid ? .25 : 0); return { p: [Math.cos(a) * R, H + .02, Math.sin(a) * R], q: SIM.axis(0, 1, 0, r() * 6.3), v: [0, 0, 0], w: [0, 0, 0] }; } });
  S.t0 = t0; return S;
}
/** 床の上を手で寄せ集める(ぶつかった所で詰まって止まる)。dice = 置き場の真ん中から見た姿 */
const gathering = (dice) => { const n = dice.length, R = [0, .1, .56, .68, .8, .94][n] || .94; return SIM.settle(n, { flat: true, g: 190, max: GATHER / 1000, least: 1, start: (r, i) => ({ p: [dice[i].p[0], H, dice[i].p[2]], q: dice[i].q, sleep: true }), drive: (i, t, x, y, z) => { const D = Math.hypot(x, z); if (D < R || t > .28) return null; const v = Math.min(14, (D - R) * 24 + 2) / D; return [-x * v, 0, -z * v, 0]; } }); };
/** 合わない目を手でまとめて奥へ寄せ(0 秒から)、合う目を指で 1 個ずつ手前の列へ引き出す。when[i] = 引き始める秒(合わない目は null)。当たった物は押されてずれる。cup = 脇に置いたコップ(越えて寄せない) */
function pulling(dice, when, cup) {
  const on = dice.map((d, i) => i).filter((i) => when[i] != null).sort((a, b) => dice[a].p[0] - dice[b].p[0]), m = on.length, top = m > 4 ? 3 : m, cx = Math.max(-.4, Math.min(.4, on.reduce((s, i) => s + dice[i].p[0], 0) / Math.max(1, m))) * .5, slot = new Map(), back = dice.length - m > 3 ? -.3 : -.45;
  on.slice().sort((a, b) => dice[b].p[2] - dice[a].p[2]).slice(0, top).sort((a, b) => dice[a].p[0] - dice[b].p[0]).forEach((i, j) => { const x = cx + (j - (top - 1) / 2) * 1.17; slot.set(i, [x, 1.56 - .06 * x * x + [.04, -.05, .03, -.03][j]]); });
  on.filter((i) => !slot.has(i)).forEach((i, j, l) => slot.set(i, [cx + (j - (l.length - 1) / 2) * 1.2, .32])); const last = Math.max(.2, ...when.filter((v) => v != null));
  return SIM.settle(dice.length, { flat: true, g: 190, posts: [cup], max: last + .34, least: last + .34, start: (r, i) => ({ p: [dice[i].p[0], H, dice[i].p[2]], q: dice[i].q, sleep: true }), drive: (i, t, x, y, z) => { const s = slot.get(i); if (!s) { if (t > .3 || z <= back || m === 0) return null; return [-x * 1.5, 0, -Math.min(9, (z - back) * 16 + 1), 0]; } if (t < when[i]) return null; const dx = s[0] - x, dz = s[1] - z, D = Math.hypot(dx, dz); if (D < .03) return [0, 0, 0, 0]; const v = Math.min(10, D * 20 + .6) / D; return [dx * v, 0, dz * v, 0]; } });
}

/** 盤に使える所の形(スマホの縦で、宣言の欄を引いた残りが低い時は、席を 1 列にして前後をつめる) */
function shape(t, b) { if (!t.port) return 0; const w = document.querySelector('#boardwrap'); if (!w) return 1; const h = w.clientHeight - 140, r = h / Math.max(1, w.clientWidth); return r < (b.n > 4 ? 1.12 : .92) ? (b.n > 4 ? 3 : 2) : 1; }
/** 初めて描く時は、まわりの欄がまだ無くて盤が高く測れる。描き終わってから測り直し、形が違えば、画面に出る前に描き直す(2 回目の描画で席が飛ばないように)。同じ画面の間は、その形を使い続ける */
let fit = null; const fitKey = (b, A) => [innerWidth, innerHeight, b.n, A.isOnline ? 1 : 0].join();
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const L = window.LIARS, lr = b.lastRound, now = performance.now(), fk = fitKey(b, A), known = !!fit && fit.k === fk, port = t.lay = known && t.port ? fit.port : shape(t, b), st9 = t.st, sh9 = t.shook, sp = A.speed, me = Math.max(0, b.me), gate = !!document.getElementById('passgate'), bids = (b.bidHistory || []).length;
  const st = t.st && t.st.h === A.handle && t.st.port === port && t.st.me === me && t.st.n === b.n ? t.st : null, re = !!t.st && t.st.h !== A.handle && t.st.port === port && t.st.me === me && t.st.n === b.n && !A.view.moves && !A.reduce && !document.hidden && !window.__DEMO__ /* もう一度: 前の対局のコップとサイコロを、持ち主がもどす所から */, hold = !!(st && now < st.until && st.mv === A.view.moves), going = hold && st.rev, news = !hold && st && lr && lr.roundNo !== st.lr;
  const revealing = going || news, ui = L.ui(b, A, revealing), who = (s) => A.name(s);
  // ---- 席
  const opps = []; for (let k = 1; k < b.n; k++) opps.push((me + k) % b.n); t.seats = opps.map((s, i) => seatAt(i, opps.length, port)); const at = new Map(opps.map((s, i) => [s, t.seats[i]])), tray = trayAt(port); at.set(me, tray); t.mat.position.copy(tray);
  const seats = [me, ...opps], S = new Map(seats.map((s) => [s, setOf(t, s)])), had = (s) => (revealing ? lr.allDice[s] || [] : []).length, live = (s) => (revealing ? had(s) > 0 : b.diceCounts[s] > 0);
  t.sets.forEach((x, i) => { if (x && !seats.some((s) => s % LEA.length === i)) { x.pad.visible = false; show(t, x.cup, false); x.dice.forEach((p) => show(t, p, false)); } });
  const mine = revealing ? lr.allDice[me] || [] : b.myDice || [], shut = gate || !mine.length, MS = port >= 2 ? Math.min(1.7, Math.max(1.15, opps.length * .34)) : 1, ms = (s) => (s === me ? MS : 1), base = (s) => (s === me ? MAT : PAD);
  /** 開けたコップの置き場(自分は脇、相手は持ち主の手前。スマホで 2 段の下の席は、上の席に重ならないよう外側)と、上がる側の向き d・そこまでの長さ l */
  const geo = new Map(seats.map((s) => { const c = at.get(s), to = s === me ? sideAt(port) : port === 1 && c.z > -4 ? V(c.x + (c.x < 0 ? -3.95 : 3.95), 0, c.z) : V(c.x, 0, c.z - 3.9), x = c.x - to.x, z = c.z - to.z, l = Math.hypot(x, z); return [s, { d: { x: x / l, z: z / l }, l: l / ms(s), pan: Math.max(-1, Math.min(1, c.x / 9)) }]; }));
  t.mat.scale.set(MS, 1, MS); for (const s of seats) { const x = S.get(s), p = at.get(s); x.cup.g.scale.setScalar(ms(s)); x.pad.visible = s !== me; x.pad.position.set(p.x, 0, p.z); }
  const cup = (s, k) => { const x = S.get(s), g = geo.get(s); x.cup.g.visible = true; put(t, x.cup, at.get(s), k, ms(s), base(s) * Math.max(0, 1 - Math.hypot(k.p[0], k.p[2]) / g.l)); }, aside = (s) => opening(geo.get(s).d, geo.get(s).l)(1);
  const myPose = (i, n, v) => ({ p: rowAt(i, n, port, MS), q: lay(v, rowYaw(i)), s: MS }), seen = (s) => S.get(s).dice.filter((d) => d.g.visible), rel = (s, d) => { const c = at.get(s), m = ms(s), p = d.g.position, q = d.g.quaternion; return { p: [(p.x - c.x) / m, H, (p.z - c.z) / m], q: [q.x, q.y, q.z, q.w] }; };
  const sdOf = (s, r = b.roundNo) => r * 31 + s * 7 + 1, hitOf = (bid, v) => v === bid.face || (b.wildOnes && v === 1 && bid.face !== 1);
  // ---- 台本。a・ms はふつうの速さのミリ秒
  const list = [], add = (a, ms, f, end) => { list.push({ a: a * sp, b: (a + ms) * sp, f, end: (cut) => { if (end) end(cut); } }); return a + ms; }, nop = () => { }, once = (a, f) => add(a, 0, nop, f);
  const knock = (s, kind, k, r = 1) => K.clack(kind, k * (s === me ? 1 : .8), r * (.97 + Math.random() * .06), geo.get(s).pan);
  if (!hold) {
    const key = A.handle + ':' + b.roundNo, begin = !revealing && !b.done && !gate && !bids && t.shook !== key, unveil = !begin && !revealing && st && st.shut && !shut;
    let total = 0;
    if (news) total = open();
    else if (begin && !A.reduce && (A.view.moves || !window.__DEMO__)) { /* ルール説明のデモの始まりは幕の裏なので、振って待たせない */ if (t.stop) t.stop(); if (!re && (!st || st.shut)) still(true); total = shake(); }
    else if (unveil && !A.reduce) { if (t.stop) t.stop(); still(true); uncover(120); }
    else if (!st || (!t.fx && !(b.done && !A.reduce))) { if (t.stop) t.stop(); still(shut); }
    if (begin || bids) t.shook = key;
    const was = st || {}; t.st = { h: A.handle, port, me, n: b.n, lr: lr ? lr.roundNo : 0, mv: A.view.moves, rev: !!news, until: now + total * sp, bids, shut };
    if (st && !revealing && !begin && !b.done && bids > (was.bids || 0) && !A.reduce) say();
    if (list.length) K.play(t, list); if (total) A.anim(total + 40);
    if (news && !b.done) A.later(total, () => { if (t.st && t.st.mv === A.view.moves) { t.st.until = 0; A.redraw(); } });
  }
  /** 動きなし: いまの姿。all = 自分のコップも伏せておく */
  function still(all) {
    t.count = null; for (const s of seats) { const x = S.get(s); if (!live(s)) { show(t, x.cup, false); x.dice.forEach((d) => show(t, d, false)); continue; }
      if (s !== me || all) { cup(s, REST); x.dice.forEach((d) => show(t, d, false)); } else { cup(s, aside(s)); diceOf(t, x, mine.length, MS).forEach((d, i) => { K.paint(d.g, t.sk); d.g.visible = true; t.put(d, myPose(i, mine.length, mine[i])); }); } }
  }
  /** 自分のコップを開けて、1 個ずつ指で列に並べる。a = 始まり。返り値 = 終わり */
  function uncover(a, a0 = 0) {
    const s = me, x = S.get(s), c = at.get(s), g = geo.get(s), n = mine.length, ds = diceOf(t, x, n, MS, !!a0), go = opening(g.d, g.l); let o = [];
    const U = under(mine, sdOf(s), g.d, g.l, (B) => { const v = []; o = B.map((_, i) => i).sort((p, q) => B[p].p[0] - B[q].p[0]); o.forEach((i, k) => { v[i] = mine[k]; }); return v; });
    ds.forEach((d, k) => { d.on = false; // 列の k 番目 = 左から k 番目に止まったサイコロ。横の面の付き方は、まっすぐに直す回し方がいちばん小さくなるように選ぶ(上の目は同じ)
      const i = o[k], to = myPose(k, n, mine[k]), y = U.rest[i].yaw, side = Math.round((rowYaw(k) - y) / (Math.PI / 2)), fix = SIM.mul(SIM.back(SIM.up(mine[k])), SIM.mul(SIM.axis(0, 1, 0, side * Math.PI / 2), SIM.up(mine[k]))), e = Math.min(k, n - 1 - k), wait = 290 + e * 55, far = Math.hypot(U.rest[i].p[0] * MS + c.x - to.p.x, U.rest[i].p[2] * MS + c.z - to.p.z), sec = 170 + far * 42, q = new THREE.Quaternion();
      if (!a0) show(t, d, false); add(a, wait + sec, (u) => { const ms = u * (wait + sec), r = SIM.pose(U, i, U.t0 + Math.min(ms, wait) / 1000); if (!d.on) { d.on = true; K.paint(d.g, t.sk); d.g.visible = true; d.segs = []; d.floor = MAT; } r.q = SIM.mul(r.q, fix); put(t, d, c, r, MS, MAT); if (ms > wait) { const h = 1 - Math.pow(1 - (ms - wait) / sec, 2.4), w = h * h * (3 - 2 * h) * .35 + h * .65; d.g.position.lerp(to.p, w); d.g.quaternion.slerp(q.copy(to.q), w); t.ground(d); } }, (cut) => { t.put(d, to); if (!cut && k % 2 === 0) knock(s, 'floor', .16, 1.1); });
    });
    add(a, OPEN, (u) => cup(s, go(u)), (cut) => { if (!cut) knock(s, 'wall', .34, .95); }); return a + 290 + 110 + 300;
  }
  /** ラウンドの初め */
  function shake() {
    t.count = null; const inn = seats.filter(live), lead = A.view.moves ? 0 : T3D.lead() / A.speed, a0 = re ? (cutOn3() ? 1340 + lead : 0) : !A.view.moves && cutOn3() && !st ? 1500 + lead : st && !st.shut ? 0 : 260; let end = 0;
    inn.forEach((s, j) => {
      const x = S.get(s), c = at.get(s), g = geo.get(s), m = ms(s), y = base(s), own = s === me, r = SIM.rng(sdOf(s)), out = seen(s), off = x.cup.g.visible && Math.hypot(x.cup.g.position.x - c.x, x.cup.g.position.z - c.z) > .4, gone = re && !x.cup.g.visible, lack = re && off && out.length ? b.diceCounts[s] - out.length : 0; let a = (re ? 130 : a0) + (own ? 0 : 20 + r() * 110);
      if (lack > 0) a = bring(s, x, out, lack, a);
      if (out.length) { const G = gathering(out.map((d) => { const k = d.at0; d.at0 = null; return k || rel(s, d); })), ring = own && K.ringer(G.hits, (h) => knock(s, h.kind, h.k * .5)); out.forEach((d) => { d.segs = []; d.floor = y; }); add(a, GATHER, (u) => { out.forEach((d, i) => put(t, d, c, SIM.pose(G, i, u * G.dur), m, y)); if (ring) ring(u * G.dur); }); }
      if (off) { const go = covering(g.d, g.l); add(a + 30, COVER, (u) => cup(s, go(u)), (cut) => { out.forEach((d) => show(t, d, false)); if (!cut) knock(s, 'wall', own ? .46 : .24, .9); }); } else if (gone) { const go = covering(g.d, g.l + (own ? 9 / m : 8)); add(a, BACK, (u) => cup(s, go(u)), (cut) => { if (!cut) knock(s, 'wall', own ? .46 : .24, .9); }); } else { cup(s, REST); out.forEach((d) => show(t, d, false)); }
      const t0 = Math.max(a0, a + (off ? 30 + COVER + 20 : gone ? BACK + 20 : 60)), K0 = shaking(own, sdOf(s)), ring = j < 2 && K.ringer(rattle(b.diceCounts[s], K0, sdOf(s)), (h) => knock(s, h.kind === 'cup' ? 'wall' : h.kind, h.k * (j ? .34 : .72), h.kind === 'dice' ? 1.04 : .96)), t1 = t0 + K0.sec * 1000;
      add(t0, K0.sec * 1000, (u) => { cup(s, K0.at(u * K0.sec)); if (ring) ring(u * K0.sec); });
      add(t1, 120, (u) => cup(s, { p: [0, Math.sin(Math.PI * u) * .12, 0], q: REST.q }), (cut) => { if (!cut && j < 3) knock(s, 'wall', own ? .55 : .26, .87); });
      if (own) end = Math.max(end, mine.length ? uncover(t1 + 190, 1) : t1 + 160); else { peek(s, t1 + 190 + r() * 190, .18 + r() * .05, 330); end = Math.max(end, t1 + 400); }
    }); return end;
  }
  /** もう一度: 失ったぶんのサイコロを、持ち主の方から 1 個ずつ、残っている目のとなりの空いた所へもどす。返り値 = 集め始める時刻 */
  function bring(s, x, out, lack, a) {
    const c = at.get(s), g = geo.get(s), m = ms(s), y = base(s), own = s === me, r = SIM.rng(sdOf(s, 3)), spot = out.map((d) => rel(s, d).p), lid = [-g.d.x * g.l, -g.d.z * g.l], all = diceOf(t, x, out.length + lack, m, true);
    for (const d of all.slice(out.length)) {
      let p = [0, 0], best = 1e9; for (let q = 0; q < 60; q++) { const e = q * 2.4, h = .3 * Math.sqrt(q), X = Math.cos(e) * h, Z = Math.sin(e) * h * .8; if (spot.some((k) => Math.hypot(k[0] - X, k[2] - Z) < 1.24) || Math.hypot(X - lid[0], Z - lid[1]) < RIM + .75) continue; if (h < best) { best = h; p = [X, Z]; } }
      spot.push([p[0], H, p[1]]); const to = { p: V(c.x + p[0] * m, y + H * m, c.z + p[1] * m), q: lay(1 + Math.floor(r() * 6), r() * 1.2 - .6) }, f = { p: to.p.clone().add(own ? V(2.5, 2.6, 7) : Math.abs(g.d.x) > .5 ? V(-g.d.x * 9, 8, 0) : V(c.x < 0 ? 5.5 : -5.5, 3, -5.5)), q: to.q.clone() }, mv = K.pinch({ lift: 1.4, drop: .1 }); show(t, d, false); out.push(d);
      add(a, 360, (u) => { if (!d.g.visible) { K.paint(d.g, t.sk); d.g.visible = true; d.segs = []; d.floor = y; } mv(u, d, f, to); t.ground(d); }, (cut) => { t.put(d, to); if (!cut) knock(s, 'floor', .3); }); d.at0 = { p: [p[0], H, p[1]], q: to.q.toArray() }; a += 105;
    }
    return a + 275;
  }
  /** のぞく(音はコップのふちがもどった時) */
  function peek(s, a, k = .2, ms = 430) { const f = peeking(k), x = S.get(s); x.until = now + (a + ms) * sp; add(a, ms, (u) => cup(s, f(u)), (cut) => { if (!cut) knock(s, 'wall', .1, 1.02); }); }
  /** 宣言: 言った人はコップを卓に軽く打ち付ける。次の人は、もう一度のぞいて考える */
  function say() {
    const q = b.lastBidder, x = S.get(q), nx = b.turn;
    if (q !== me && x && live(q)) { const a = Math.max(0, (x.until || 0) - now) / sp; add(a, 130, (u) => cup(q, { p: [0, Math.sin(Math.PI * Math.pow(u, .8)) * .2, 0], q: REST.q })); A.land(a + 125); x.until = now + (a + 130) * sp; }
    if (nx !== me && nx >= 0 && live(nx)) peek(nx, 140, .17, 380);
  }
  /** ダウト・ジャスト */
  function open() {
    const bid = lr.bid, hit = (v) => hitOf(bid, v), inn = seats.filter(live), k0 = inn.indexOf(lr.bidder); inn.push(...inn.splice(0, Math.max(0, k0))); const calm = A.reduce, T0 = calm ? 0 : cutOn3() ? 1120 : 220, R0 = lr.roundNo, info = new Map(); let late = 0;
    t.count = 0; t.setMarks([], 0); A.land(-1); A.cut({ who: { name: who(lr.caller) }, text: `${lr.action === 'exact' ? 'ジャスト' : 'ダウト'}!`, tone: 'red', font: 'mo', ms: 1250 });
    // 1. 全員のコップを開ける(自分の目は、もう開いている)。中の並びは、帯が出ている間に 1 人ずつ計算しておく
    inn.forEach((s) => {
      const x = S.get(s), v = lr.allDice[s] || [], n = v.length, c = at.get(s), g = geo.get(s), m = ms(s), y = base(s), ds = diceOf(t, x, n, m), i = { s, x, v, n, c, g, m, y, ds, hits: v.filter(hit).length, row: s === me && !st.shut }; info.set(s, i); ds.forEach((d) => K.paint(d.g, t.sk));
      if (i.row) { i.vals = v; ds.forEach((d, k) => { d.g.visible = true; if (!d.segs.length) t.put(d, myPose(k, n, v[k])); }); return; }
      i.get = () => i.U || (i.U = under(v, sdOf(s, R0), g.d, g.l, (B) => { const o = B.map((_, k) => k).sort((p, q) => B[q].p[2] - B[p].p[2]), w = v.slice().sort((p, q) => hit(q) - hit(p)), r = []; o.forEach((k, j) => { r[k] = w[j]; }); return r; }));
      ds.forEach((d) => { show(t, d, false); d.segs = []; d.floor = y; });
      const a = Math.max(T0 + late * 115, (Math.max(0, (x.until || 0) - now)) / sp), go = opening(g.d, g.l), ms1 = OPEN + 120; i.a = a; A.later(Math.min(a, 30 + late * 40), () => i.get()); late++;
      add(a, ms1, (u) => { const U = i.get(); ds.forEach((d, k) => { d.g.visible = true; put(t, d, c, SIM.pose(U, k, U.t0 + u * ms1 / 1000), m, y); }); }); add(a, OPEN, (u) => cup(s, go(u)), (cut) => { if (!cut) knock(s, 'wall', .36, .93); });
    });
    // 2. 合う目を 1 個ずつ前へ引き出して数える。人ごとに続けて、人が替わる所は少しあける
    const good = inn.reduce((q, s) => q + info.get(s).hits, 0), step = Math.max(125, Math.min(235, 2300 / Math.max(1, good))); let x = late ? T0 + (late - 1) * 115 + OPEN + 130 : T0 + 200, no = 0;
    const tick = (k) => { t.count = k; const e = document.querySelector('#boardwrap .ld4-n'); if (e) { e.textContent = k; if (!calm) e.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 130 * sp, easing: 'ease-out' }); } };
    for (const s of inn) {
      const i = info.get(s); if (!i.hits) continue; const when = Array.from({ length: i.hits }, () => { const q = x; x += step; return q; }), c = i.c; x += 95;
      when.forEach((q) => { const k = ++no; once(q, (cut) => { tick(k); if (!cut) knock(s, 'dice', .34, 1); }); });
      if (i.row) { let j = 0; i.ds.forEach((d, k) => { if (!hit(i.v[k])) return; const p = myPose(k, i.n, i.v[k]), z = p.p.z, z1 = z - .72 * MS; add(when[j++], 210, (u) => { const h = 1 - Math.pow(1 - u, 2.6); d.g.position.z = z + (z1 - z) * h; t.ground(d); }); }); continue; }
      const a = Math.min(when[0], i.a + OPEN * .74), sec = (when[i.hits - 1] - a) / 1000 + .34; i.pull = () => { if (i.P) return i.P; const U = i.get(), w = U.vals.map(() => null); U.vals.map((_, k) => k).filter((k) => hit(U.vals[k])).sort((p, q) => U.rest[p].p[0] - U.rest[q].p[0]).forEach((k, j) => { w[k] = (when[j] - a) / 1000; }); return (i.P = pulling(U.rest, w, { x: -i.g.d.x * i.g.l, z: -i.g.d.z * i.g.l, r: RIM, h: CH })); };
      add(a, sec * 1000, (u) => { const Q = i.pull(); i.ds.forEach((d, k) => put(t, d, c, SIM.pose(Q, k, u * sec), i.m, i.y)); });
    }
    if (calm) { list.forEach((e) => { e.f(1); e.end(true); }); list.length = 0; return 2600 / sp; }
    // 3. 失う 1 個は、持ち主が拾って放る。最後の 1 個だった人は、コップも下げる
    let Te = x + 420, tail = 0; const losers = (lr.losers || []).filter((s) => info.get(s) && info.get(s).n);
    losers.forEach((s, j) => {
      const i = info.get(s), a = Te + j * 90, own = s === me; let F = null, d = null; const sec = own ? 930 : 640;
      once(a, () => { const e = document.querySelectorAll(`#boardwrap .ld4-seat[data-public-seat="${s}"] .ld3-slots i`); if (e[i.n - 1]) e[i.n - 1].classList.add('lost'); });
      add(a, sec, (u) => { if (!F) { const w = i.row ? i.v : i.get().vals, o = i.ds.map((_, k) => k).sort((p, q) => hit(w[p]) - hit(w[q]) || (own ? i.ds[q].g.position.x - i.ds[p].g.position.x : i.ds[p].g.position.z - i.ds[q].g.position.z)); d = i.ds[o[0]]; d.segs = []; F = discard(s, d, own); } F.go(u * sec / 1000); t.ground(d); }, () => { if (d) show(t, d, false); });
      tail = Math.max(tail, j * 90 + sec); if (i.n === 1) { const x0 = opening(i.g.d, i.g.l)(1), b0 = j * 90 + sec * .55; add(Te + b0, 430, (u) => { const h = Math.pow(u, 1.6), l = own ? 9 / i.m : 8; cup(s, { p: [x0.p[0] - i.g.d.x * l * h, ss(0, .5, u) * .8, x0.p[2] - i.g.d.z * l * h], q: SIM.axis(-i.g.d.z, 0, i.g.d.x, .22 * ss(0, .6, u)) }); }, () => show(t, i.x.cup, false)); tail = Math.max(tail, b0 + 430); }
    });
    // ジャストで 1 個もどる人: 卓の外から持って来て、自分のダイスのとなりに置く
    if (lr.gained >= 0 && info.get(lr.gained)) { const s = lr.gained, i = info.get(s), n = i.n + 1; let f = null, to = null, d = null; const mv = K.pinch({ lift: 1.6, drop: .1 }); add(Te, 460, (u) => { if (!f) { d = diceOf(t, i.x, n, i.m)[n - 1]; K.paint(d.g, t.sk); d.g.visible = true; d.segs = []; d.floor = i.y; to = s === me ? myPose(n - 1, n - 1, 4) : { p: V(i.c.x + 1.75, i.y + H, i.c.z - .75), q: lay(4, .3) }; if (s === me) to.p.x = rowAt(n - 2, n - 1, port, MS).x + 1.55 * MS; f = { p: to.p.clone().add(s === me ? V(5, 2.4, 7) : V(3, 3, -8)), q: lay(4, .9) }; } mv(u, d, f, to); t.ground(d); }, (cut) => { if (!cut) knock(s, 'floor', .34); }); tail = 460; }
    A.info(Te + 60); return Te + tail + (b.done ? 640 : 170);
  }
  /** 1 個を拾い、構えて、卓の外へ放る。自分は右の空いた所へ転がし、相手は持ち主の方(奥)へ投げる。sec = 全部の秒。画面の外へ出たら見えなくする */
  function discard(s, d, own) {
    const c = at.get(s), m = ms(s), y = base(s), g = geo.get(s), r = rel(s, d), o = V(c.x, own ? 0 : y, c.z), D = own ? [1, .07] : [-g.d.x + (g.d.x ? 0 : c.x < 0 ? -.14 : .14), -g.d.z], rx = own ? Math.max(r.p[0] + .7, 3.1) : r.p[0], rdy = V(o.x + (rx - .1) * m, o.y + 1.95 * m, o.z + (r.p[2] - (own ? .3 : 0)) * m), t1 = .15 + .028 * (rx - r.p[0]), t2 = t1 + .13, R = t.region, edge = R ? [-R.x / R.w - .05, (R.W - R.x) / R.w + .05, -R.y / R.h - .06] : [-.1, 1.1, -.2];
    let S1 = null, out = 9; for (let k = 0; k < 14; k++) { const q = SIM.rng(sdOf(s, 7) + k * 5), v = own ? 25 + k * .8 : 23; S1 = SIM.settle(1, { g: 190, grip: .3, max: own ? 1 : .5, least: 2, start: () => ({ p: [rx + D[0] * .9, 1.8, r.p[2] + D[1] * .9 - (own ? .3 : 0)], q: SIM.mul(SIM.axis(q() - .5, q() - .5, q() - .5, .8), r.q), v: [D[0] * v, own ? 9 : 24, D[1] * v], w: [D[1] * 17 + (q() - .5) * 9, (q() - .5) * 9, -D[0] * 17 + (q() - .5) * 9] }) });
      out = 9; for (let f = 0; f < S1.f.length; f++) { const p = S1.f[f][0].p, e = T.toRegion(V(o.x + p[0] * m, o.y + p[1] * m, o.z + p[2] * m)); if (e[0] < edge[0] || e[0] > edge[1] || e[1] < edge[2]) { out = t2 + f * SIM.STEP; break; } } if (out < 9) break; }
    const p0 = d.g.position.clone(), q0 = d.g.quaternion.clone(), q1 = new THREE.Quaternion().setFromAxisAngle(V(-D[1], 0, D[0]).normalize(), .5).multiply(q0), ring = K.ringer(S1.hits.map((h) => ({ ...h, t: h.t + t2 })), (h) => knock(s, 'floor', h.k * .8)); let fly = null;
    return { go: (x) => { if (x < t1) { const u = x / t1, a = 1 - Math.pow(1 - Math.min(1, u / .7), 2.2), b = ss(.2, 1, u); d.g.position.set(p0.x + (rdy.x - p0.x) * b, p0.y + (rdy.y - p0.y) * a, p0.z + (rdy.z - p0.z) * b); d.g.quaternion.slerpQuaternions(q0, q1, b); return; } if (!fly) { d.g.position.copy(rdy); d.g.quaternion.copy(q1); fly = K.toss(d.g, S1, 0, { at: o, s: m, lift: t2 - t1, up: 0 }); } fly(x - t1); if (x < out) ring(x); else d.g.visible = false; } };
  }
  // ---- 文字
  const tag = (s) => { const p = at.get(s); return `<div class="ld4-seat${b.alive[s] || (revealing && had(s)) ? '' : ' out'}${!revealing && s === b.turn && !b.done ? ' turn' : ''}" data-public-seat="${s}" data-at="${[p.x, 0, p.z + 2.25].map((v) => v.toFixed(2))}">${L.slots(revealing ? had(s) : b.diceCounts[s])}<div class="ld3-nm">${esc(who(s))}</div></div>`; };
  const bid = !revealing && b.currentBid; let html = opps.map(tag).join('');
  if (bid && b.lastBidder >= 0) { const p = at.get(b.lastBidder), own = b.lastBidder === me, bx = port === 1 ? 4.9 : port ? Math.max(5, Math.abs(t.seats[0].x) - .9) : 9; html += `<div class="ld3-bubble ld4-bub ${own ? 'b' : 't'}${st && (b.bidHistory || []).length > st.bids && !A.reduce ? ' in' : ''}" data-at="${(own ? [port ? -2.3 : -2.6, 0, tray.z - (port >= 2 ? 1.95 : 2.15)] : [Math.max(-bx, Math.min(bx, p.x)), 0, p.z + (port >= 2 ? -.5 : port ? 3.95 : 3.75)]).map((v) => v.toFixed(2))}">${L.die(bid.face, 30, { shadow: false })}<span class="x">×</span><span class="q">${bid.qty}</span><span class="u">個</span></div>`; }
  if (revealing) html += `<div class="ld4-count" data-at="0,0,${(port === 1 ? 1.6 : port === 3 ? 2.1 : port ? 1.5 : 1.15).toFixed(2)}">${L.die(lr.bid.face, 40, { shadow: false })}<span class="x">×</span><b class="ld4-n">${t.count ?? 0}</b><span class="small">宣言は ${lr.bid.qty} 個</span></div>`;
  T.board(t, A, html, ui.tap, { wrap: (v) => `<div class="ld4"><div class="ld4-view">${v}</div><div class="ld3-pick ld4-pick${ui.mob ? ' mob' : ''}${ui.canPick ? '' : ' off'}">${ui.inner}</div></div>` }); ui.acts();
  if (!known && t.port) queueMicrotask(() => { if (T.current() !== t) return; fit = { k: fk, port: shape(t, b) }; if (fit.port !== port) { if (t.stop) t.stop(); t.st = st9; t.shook = sh9; A.redraw(); } });
  if (!revealing) { const M = []; if (bid && !gate) mine.forEach((v, i) => { if (v === bid.face || (b.wildOnes && v === 1 && bid.face !== 1)) { const p = rowAt(i, mine.length, port, MS), m = T.mark('win', V(p.x, MAT + .012, p.z), { w: 1.4 * MS, d: 1.4 * MS }); m.children[0].rotation.y = rowYaw(i); M.push(m); } }); t.setMarks(M, 0); }
  return true;
}
export const defs = () => [def];
