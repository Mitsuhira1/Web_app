/* 人生すごろくの動きの計算(2027-01-02)。立体の盤(t3-life.mjs)と平面の盤(life.mjs の flat)の両方が使う。画面を使わないので、node でも試せる(tools/tests/test_life_motion.mjs)。
 * 実物と同じに考える: 車は木のおもちゃで、大きさは変わらない。指で押すと車輪で転がり、角では少しゆっくりになり、止まっている車はよけて通る。よけられない所だけ、手で持ち上げて越える。
 * 札・人・家は、盤の外から手で持って来て置き、盤の外へ持って行く(空から降らない・空へ消えない)。長さは盤の座標(life-map.mjs) */
import { FORK, GOAL } from '../../core/games/life-data.mjs';
import * as M from './life-map.mjs';
export const CAR = .8, LEN = .94 * CAR, WID = .47 * CAR, TIRE = .095 * CAR; // 車の大きさ(いつも同じ)・車輪の半径
const LEFT = new Set([0, 21, FORK]), LANE = .43, PASS = .5, ROW = .39, TAU = Math.PI * 2, DT = 1 / 120;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
export const ease = (u) => { u = clamp(u, 0, 1); return u * u * u * (10 + u * (6 * u - 15)); }; // 手の動き(始めも終わりもなめらか)
export const near = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d; }; // a から見て近い方の b

// ------------------------------------------------------------ 止まる場所
/** マスの中の場所: f = 前後、l = 左右(右が +)。a = 向き(y のまわり) */
export function spot(id, f = 0, l = 0, turn = 0) {
  const o = M.SPOT[id], [x, z, tx, tz] = M.along(M.ROAD[o.road], o.s); return { x: x + tx * f - tz * l, z: z + tz * f + tx * l, a: Math.atan2(-tz, tx) + turn, l };
}
// ゴール: 灯台のまわりに、着いた順に奥から止まる。[角度, 1 = 灯台の方を向いたまま](縦の画面は、灯台の場所が違う)
const FAN = { land: [[165], [117], [69], [-75], [21, 1], [-27, 1]], port: [[159], [207], [111], [255], [63], [15, 1]] };
export function park(k, port) { const [d, face] = FAN[port ? 'port' : 'land'][k % 6], a = d * Math.PI / 180, g = M.SPOT[GOAL]; return { x: g.x + Math.cos(a) * .875, z: g.z + Math.sin(a) * .875, a: -a + (face ? Math.PI : 0), out: !face }; }
/** 車の並び。1 台目は真ん中、2 台目は左、3 台目は右。4 台目からは後ろの列(前の列が少し前へつめる)。離れても、残りの車は動かさない */
export function lots(n, port = false, flat = false) { // flat = 平面の盤(車は横から見た絵なので、上下に並ぶ道では奥行きへ少しずらす)
  const s = Array.from({ length: n }, () => null), here = (id, not) => s.filter((q, j) => q && j !== not && q.id === id);
  const L = {
    s,
    /** i がマス id へ入る。返り値 = 場所をゆずって動く車 */
    enter(i, id, rank = 0) {
      if (id === GOAL) { s[i] = { id, g: Math.max(0, rank - 1) }; return []; } const H = here(id, i), was = s[i] && s[i].k % 3 === 2, k = (LEFT.has(id) ? [1, 0, 2, 4, 3, 5] : was ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]).find((q) => !H.some((o) => o.k === q)) ?? 0, mv = []; if (id === FORK) s.forEach((q, j) => { if (q && j !== i && q.id === id && Math.abs(q.turn) > .12) { q.turn = .12; mv.push(j); } }); if (k > 2) s.forEach((q, j) => { if (q && j !== i && q.id === id && q.k < 3 && q.f !== ROW) { q.f = ROW; if (!mv.includes(j)) mv.push(j); } });
      const fr = H.find((q) => q.k < 3); s[i] = { id, k, f: k > 2 ? -ROW : H.some((q) => q.k > 2) ? ROW : fr ? fr.f : 0, turn: 0 }; return mv;
    },
    pose(i) { const q = s[i]; if (q.g != null) return park(q.g, port); const l = [0, -LANE, LANE][q.k % 3], o = spot(q.id, q.f, l, q.turn || 0); if (flat) o.z += l * .6 * Math.abs(Math.sin(o.a)); return o; },
    /** 今の様子に合わせる(同じマスにいる車の場所は、そのまま) */
    sync(P) { const late = P.filter((p) => p.finish).length; P.forEach((p, i) => { const q = s[i]; if (q && (q.id !== p.pos || (p.pos === GOAL && p.finish && q.g !== p.finish - 1))) s[i] = null; }); P.forEach((p, i) => { if (!s[i]) L.enter(i, p.pos, p.finish || late + 1); const q = s[i]; if (p.pos === FORK && q.g == null) q.turn = p.road2 >= 0 ? L.nose(i, p.road2) : 0; }); return L; },
    /** 分かれ道で選んだ道の方へ、鼻先を向ける角度(隣に車がいれば少しだけ) */
    nose(i, k) { return k ? (here(FORK, i).length ? .12 : .62) : 0; },
  }; return L;
}

// ------------------------------------------------------------ ぶつかり
/** 上から見た車の四角どうしが重なるか(g = すき間) */
export function hit(a, b, g = 0) {
  const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 1) return false; const ax = [[Math.cos(a.a), -Math.sin(a.a)], [Math.sin(a.a), Math.cos(a.a)], [Math.cos(b.a), -Math.sin(b.a)], [Math.sin(b.a), Math.cos(b.a)]], h = [LEN / 2, WID / 2];
  for (const [x, z] of ax) { const r = (o) => h[0] * Math.abs(Math.cos(o.a) * x - Math.sin(o.a) * z) + h[1] * Math.abs(Math.sin(o.a) * x + Math.cos(o.a) * z); if (Math.abs(dx * x + dz * z) > r(a) + r(b) + g) return false; } return true;
}

// ------------------------------------------------------------ 車で走る
const V0 = 8.2, ACC = 46, BRK = 27, SIDE = 46, SPIN = 10; // 速さ・押し出す強さ・止まる強さ・曲がる時の横の強さ・向きを変える速さ(1 秒に進む長さ)
/** from・to = { x, z, a }、ids = [今のマス, 通るマス…, 止まるマス]、others = 止まっている車。back = 後ろへ下がる */
export function drive(from, ids, to, { back = false, others = [] } = {}) {
  const n = ids.length - 1, dir = back ? -1 : 1, legs = [], from0 = from; for (let j = 0; j < n; j++) legs.push(M.leg(ids[j], ids[j + 1], 16));
  const point = (j, i, l) => { const [x, z, tx, tz] = legs[j][i]; return { x: x - tz * l, z: z + tx * l, tx: tx * dir, tz: tz * dir }; };
  const yaw = Math.atan2(-legs[0][1][3], legs[0][1][2]), face = back ? from.a : near(from.a, yaw), swing = Math.abs(face - from.a) > .8; if (swing) from = { ...from, a: face, l: 0 }; const to0 = to, Z = legs[n - 1][15], yaw2 = Math.atan2(-Z[3], Z[2]), swing2 = ids[n] !== GOAL && !back && Math.abs(near(yaw2, to.a) - yaw2) > .8; if (swing2) to = { ...to, a: yaw2, l: 0 }; // 道が横へ出る所(スタート・分かれ道)は、手で鼻先をその道へ向けてから押す
  // 通るマスごとに、車のいない列を選ぶ(なるべく真ん中・なるべく横へ動かない)
  const free = (j, l) => { const [x, z] = legs[j][16], O = others.filter((o) => Math.hypot(o.x - x, o.z - z) < 1.6); for (let i = 8; i <= 24 && O.length; i++) { const q = i > 16 ? point(j + 1, i - 16, l) : point(j, i, l); q.a = Math.atan2(-q.tz * dir, q.tx * dir); if (O.some((o) => hit(q, o, .02))) return false; } return true; };
  const side = (l) => Math.sign(l || 0) * PASS, step = (a, b) => (a * b < 0 ? 3 : Math.abs(a - b)), C = [0, PASS, -PASS], best = []; // 始めと終わりの列もあわせて、全体で横の動きがいちばん少ない列を選ぶ
  for (let j = 0; j < n - 1; j++) best.push(C.map((l) => { const own = Math.abs(l) * .3 + (free(j, l) ? 0 : 6); let m = null; (j ? best[j - 1] : [{ l: side(from.l), v: 0 }]).forEach((p, i) => { const v = p.v + step(p.l, l) + own; if (!m || v < m.v) m = { l, v, p: i }; }); return m; }));
  const lane = [0]; if (n > 1) { let i = 0, v = 1e9; best[n - 2].forEach((m, q) => { const w = m.v + step(m.l, side(to.l)); if (w < v) { v = w; i = q; } }); for (let j = n - 2; j >= 0; j--) { lane[j + 1] = best[j][i].l; i = best[j][i].p; } }
  const K = [], goal = ids[n] === GOAL, busy = (j) => { const [x, z] = j ? legs[j - 1][16] : legs[0][0]; return others.some((o) => Math.hypot(o.x - x, o.z - z) < .95); }, mix = (a, b, p, q) => (p && !q ? a : q && !p ? b : a * b < 0 ? 0 : p && q ? (Math.abs(a) > Math.abs(b) ? a : b) : (a + b) / 2); // 車のいるマスのそばでは、よけた列のまま。いない所では、ゆっくり列を変える
  for (let j = 0; j < n; j++) { const la = j ? lane[j] : Math.cos(from.a) * legs[0][0][2] - Math.sin(from.a) * legs[0][0][3] > .7 ? from.l || 0 : 0, lb = j < n - 1 ? lane[j + 1] : goal ? -.2 : to.l || 0; K.push(point(j, 8, mix(la, lb, busy(j), busy(j + 1)))); if (j < n - 1) { const p = Object.assign(point(j, 16, lane[j + 1]), { c: j + 1 }), q = point(j + 1, 0, lane[j + 1]), x = p.tx + q.tx, z = p.tz + q.tz, h = Math.hypot(x, z) || 1; if (p.tx * q.tx + p.tz * q.tz < .9) { p.x += (q.tx - p.tx) * .24 + (q.x - p.x) * .5; p.z += (q.tz - p.tz) * .24 + (q.z - p.z) * .5; p.tx = x / h; p.tz = z / h; } K.push(p); } } // 道が直角に曲がる所は、内側を丸く回る
  const A = { x: from.x, z: from.z, tx: Math.cos(from.a) * dir, tz: -Math.sin(from.a) * dir }, B = { x: to.x, z: to.z, tx: Math.cos(to.a) * dir, tz: -Math.sin(to.a) * dir };
  if (goal && to.out) { const g = M.SPOT[GOAL], p = K[K.length - 1], x = p.tx + B.tx, z = p.tz + B.tz, h = Math.hypot(x, z) || 1; K.push({ x: g.x + .1, z: g.z, tx: x / h, tz: z / h, g: 1 }); } // 灯台の前で向きを変えてから、奥へ止まる
  const far = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) > .55, N = [A, ...K.filter((q) => far(q, A) && (far(q, B) || q.g)), B];
  // 点をなめらかにつなぐ
  const X = [[A.x, A.z]], mid = []; for (let j = 1; j < N.length; j++) { const p = N[j - 1], q = N[j], d = Math.hypot(q.x - p.x, q.z - p.z), c0 = (p.tx * (q.x - p.x) + p.tz * (q.z - p.z)) / (d || 1), c1 = (q.tx * (q.x - p.x) + q.tz * (q.z - p.z)) / (d || 1), d0 = d * clamp(.75 + c0 * .5, .35, 1), d1 = d * clamp(.75 + c1 * .5, .35, 1); for (let i = 1; i <= 24; i++) { const t = i / 24, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = (t3 - 2 * t2 + t) * d0, c = 3 * t2 - 2 * t3, e = (t3 - t2) * d1; X.push([a * p.x + b * p.tx + c * q.x + e * q.tx, a * p.z + b * p.tz + c * q.z + e * q.tz]); } if (q.c) mid[q.c] = X.length - 1; }
  const S = [0]; for (let i = 1; i < X.length; i++) S.push(S[i - 1] + Math.hypot(X[i][0] - X[i - 1][0], X[i][1] - X[i - 1][1])); const all = S[S.length - 1] || 1e-6;
  const head = X.map((_, i) => { const p = X[Math.max(0, i - 1)], q = X[Math.min(X.length - 1, i + 1)]; return Math.atan2(-(q[1] - p[1]) * dir, (q[0] - p[0]) * dir); }); head[0] = from.a; for (let i = 1; i < head.length; i++) head[i] = near(head[i - 1], head[i]); { const e = near(head[head.length - 1], to.a); head[head.length - 1] = e; }
  // 速さ: 曲がりがきつい所ほどゆっくり。押し出しと止まり方の強さに上限を付ける
  const v = X.map((_, i) => { const p = Math.max(0, i - 2), q = Math.min(X.length - 1, i + 2), c = Math.abs(head[q] - head[p]) / Math.max(.02, S[q] - S[p]); return Math.min(V0, Math.sqrt(SIDE / Math.max(.05, c)), SPIN / Math.max(.05, c)); }); v[0] = v[v.length - 1] = 0;
  for (let i = 1; i < v.length; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * ACC * (S[i] - S[i - 1]))); for (let i = v.length - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * BRK * (S[i + 1] - S[i])));
  const tm = [0]; for (let i = 1; i < v.length; i++) tm.push(tm[i - 1] + 2 * (S[i] - S[i - 1]) / Math.max(.25, v[i] + v[i - 1]));
  // 時刻ごとの進み。手の押し始めと止まりぎわが急にならないよう、前後 70 ミリ秒でならす
  const raw = [], W = 8; { let i = 1; const T = tm[tm.length - 1]; for (let t = -W * DT; t <= T + W * DT * 1.01; t += DT) { const q = clamp(t, 0, T); while (i < tm.length - 1 && tm[i] < q) i++; const d = tm[i] - tm[i - 1] || 1, u = clamp((q - tm[i - 1]) / d, 0, 1), a = v[i - 1], b = v[i]; raw.push(S[i - 1] + (S[i] - S[i - 1]) * (a + b > 1e-4 ? (2 * a * u + (b - a) * u * u) / (a + b) : u)); } }
  const w = Array.from({ length: W * 2 + 1 }, (_, i) => 1 + Math.cos((i - W) / (W + 1) * Math.PI)), ws = w.reduce((a, b) => a + b, 0), go = raw.map((_, i) => { let a = 0; for (let j = -W; j <= W; j++) a += raw[clamp(i + j, 0, raw.length - 1)] * w[j + W]; return a / ws; }); go[0] = 0; go[go.length - 1] = all;
  // 場所・向き
  let c = 1; const F = go.map((s) => { while (c < S.length - 1 && S[c] < s) c++; const u = clamp((s - S[c - 1]) / (S[c] - S[c - 1] || 1), 0, 1); return { x: lerp(X[c - 1][0], X[c][0], u), z: lerp(X[c - 1][1], X[c][1], u), a: lerp(head[c - 1], head[c], u), d: s * dir, y: 0 }; });
  if (swing) { const k = 22, g = []; for (let i = 0; i < k; i++) { const u = ease(i / k); g.push({ x: from.x, z: from.z, a: lerp(from0.a, from.a, u), d: 0, y: 0, w: Math.sin(i / k * Math.PI) * .07 }); } F.unshift(...g); go.unshift(...g.map(() => 0)); }
  if (swing2) { const k = 22, e = F[F.length - 1], a1 = near(e.a, to0.a); for (let i = 1; i <= k; i++) { F.push({ x: to0.x, z: to0.z, a: lerp(e.a, a1, ease(i / k)), d: e.d, y: 0, w: Math.sin(i / k * Math.PI) * .07 }); go.push(all); } }
  // よけられない所は、手で持ち上げて越える
  const HOLD = 4, RAMP = 16, run = (L) => L.map((q) => others.some((o) => hit(q, o, -.04))); let bad = run(F), pre = 0; const lift = bad.some((x) => x);
  if (lift) {
    const one = bad.indexOf(true), end = F.length - 1 - bad.lastIndexOf(true), ext = HOLD + RAMP; pre = Math.max(0, ext - one); const post = Math.max(0, ext - end); for (let i = 0; i < pre; i++) { F.unshift(Object.assign({}, F[0])); go.unshift(0); } for (let i = 0; i < post; i++) { F.push(Object.assign({}, F[F.length - 1])); go.push(all); } // 始めや終わりでぶつかる時は、その場で持ち上げてから・下ろしてから
    bad = run(F); const up = F.map(() => 0); bad.forEach((x, i) => { if (x) for (let j = Math.max(0, i - HOLD - RAMP); j < Math.min(F.length, i + HOLD + RAMP + 1); j++) up[j] = Math.max(up[j], 1 - Math.max(0, Math.abs(i - j) - HOLD) / RAMP); }); F.forEach((q, i) => { q.y = .5 * ease(up[i]); });
  }
  F.forEach((q) => { q.y = Math.max(q.y, q.w || 0); });
  // 乗っている人の傾き: 差しこんだ棒なので、押し出すと後ろへ、止まると前へ、少しゆれる
  const acc = (i) => (go[Math.min(go.length - 1, i + 1)] - 2 * go[i] + go[Math.max(0, i - 1)]) / (DT * DT) * dir; let l = 0, lv = 0, m = 0, mv = 0; const lean = [], roll = []; for (let i = 0; i < go.length + 36; i++) { const j = Math.min(i, go.length - 1), on = i < go.length, k = Math.min(go.length - 1, j + 1), sp = (go[k] - go[Math.max(0, j - 1)]) / (2 * DT), turn = (F[k].a - F[Math.max(0, j - 1)].a) / (2 * DT); lv += ((on ? acc(j) * .0026 : 0) - l) * 900 * DT - lv * 17 * DT; l += lv * DT; mv += ((on ? sp * turn * .0022 : 0) - m) * 900 * DT - mv * 17 * DT; m += mv * DT; lean.push(clamp(l, -.17, .17)); roll.push(clamp(m, -.14, .14)); }
  const fi = (t) => clamp(t / DT, 0, F.length - 1.0001), dur = (F.length - 1) * DT, cross = (s) => { for (let i = 0; i < go.length; i++) if (go[i] >= s) return i * DT; return dur; };
  return {
    dur, len: all, lift, pts: F, wobble: 36 * DT,
    at(t) { const x = fi(t), i = Math.floor(x), u = x - i, p = F[i], q = F[i + 1] || p; return { x: lerp(p.x, q.x, u), z: lerp(p.z, q.z, u), a: lerp(p.a, q.a, u), y: lerp(p.y, q.y, u), d: lerp(p.d, q.d, u) }; },
    lean(t) { const i = Math.min(lean.length - 1, Math.max(0, Math.round(t / DT))); return [lean[i], roll[i]]; },
    /** 前の車輪が、次のマスの境を越える時刻(秒) */
    ticks: Array.from({ length: n }, (_, j) => cross(Math.max(0, (mid[j + 1] ? S[mid[j + 1]] : all) - .75 - .22 * CAR))),
  };
}

/** 車 i が path(通るマスの列)を走る。並びの場所も取る。mv = 同じマスで、前へつめて場所を空ける車(着く前に動かす) */
export function depart(L, i, path, P, back = false) {
  const from = L.pose(i), ids = [L.s[i].id, ...path], end = path[path.length - 1], mv = L.enter(i, end, end === GOAL ? 1 + P.filter((p, j) => j !== i && p.finish).length : 0), to = L.pose(i), others = []; L.s.forEach((q, j) => { if (q && j !== i) others.push(L.pose(j)); });
  return { D: drive(from, ids, to, { back, others }), to, mv };
}

// ------------------------------------------------------------ 手で運ぶ物(札・人・家・始めの車)
/** 盤の外(画面の外)の、いちばん近い所。out = 盤の縁からの遠さ [x, z] */
export function edge(x, z, port, out) { const a = M.W / 2 + (out ? out[0] : port ? 5.5 : 1.9), b = M.D / 2 + (out ? out[1] : port ? 1.9 : 4), L = [[-a, z, x + a], [a, z, a - x], [x, -b, z + b], [x, b, b - z]].sort((p, q) => p[2] - q[2])[0]; return { x: L[0], z: L[1], far: L[2] }; }
/** 手で運ぶ道。a → b(x, y, z)。up = 途中の高さ、pick・put = 持ち上げる・下ろす時間の割合(0 = もう手に持っている・持ったまま)。u = 0〜1 → { x, y, z, v: 横の速さ(0〜1) } */
export function carry(a, b, u, { up = .9, pick = .2, put = .28 } = {}) {
  const h0 = pick ? pick * .55 : 0, h1 = put ? 1 - put * .62 : 1, w = clamp((u - h0) / (h1 - h0), 0, 1), e = ease(w), top = pick && put ? Math.max(a.y, b.y) + up : pick ? b.y : a.y;
  const y = a.y + (top - a.y) * (pick ? ease(u / (pick * 1.5)) : 1) + (b.y - top) * (put ? ease((u - 1 + put * 1.45) / (put * 1.45)) : 0);
  return { x: lerp(a.x, b.x, e), z: lerp(a.z, b.z, e), y, v: Math.sin(w * Math.PI) };
}
/** 運ぶのにかかる時間(ミリ秒)。遠いほど長いが、遠い所ほど速く運ぶ */
export const reach = (d, base = 300) => base + 95 * Math.sqrt(Math.max(0, d));
