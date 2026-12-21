/* マルチプレイの差分配信(js/snap-delta.js)の試験
 *   node tools/test_snap_delta.js
 * - 前の状態に差分を当てると、次の状態と同じになる(Firebase と同じ規則: 空・null は消える)
 * - 要約(hash)は、配列がオブジェクトに化けても、キーの順が変わっても同じ。1 か所でも違えば違う
 * - 2・3・8〜10号機の sim(JSON の文字列)は分けて戻すと元と同じ
 * - 変わった所が少ない時、差分は全量よりずっと小さい */
"use strict";
const D = require("../js/snap-delta.js");
let fails = 0;
function ok(c, m) { console.log((c ? "ok " : "NG ") + m); if (!c) fails++; }

/* 乱数(決まった種) */
let seed = 12345;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function randVal(d) {
  const r = rnd();
  if (d > 3 || r < 0.35) return rnd() < 0.5 ? Math.round(rnd() * 100) : rnd() * 1000 - 500;
  if (r < 0.45) return rnd() < 0.5 ? "s" + Math.floor(rnd() * 9) : (rnd() < 0.5);
  if (r < 0.5) return null;
  if (r < 0.7) { const a = []; const n = Math.floor(rnd() * 5); for (let i = 0; i < n; i++) a.push(randVal(d + 1)); return a; }
  const o = {}; const n = Math.floor(rnd() * 6); for (let i = 0; i < n; i++) o["k" + Math.floor(rnd() * 8)] = randVal(d + 1); return o;
}
function mutate(v, d) {
  if (v === null || typeof v !== "object") return rnd() < 0.3 ? randVal(d) : v;
  const c = Array.isArray(v) ? v.slice() : Object.assign({}, v);
  const ks = Object.keys(c);
  ks.forEach(k => { if (rnd() < 0.3) c[k] = mutate(c[k], d + 1); });
  if (rnd() < 0.15) { if (Array.isArray(c)) c.push(randVal(d + 1)); else c["n" + Math.floor(rnd() * 5)] = randVal(d + 1); }
  if (rnd() < 0.1 && ks.length) { if (Array.isArray(c)) c.pop(); else delete c[ks[0]]; }
  return c;
}
/* Firebase の往復: 配列のうち穴のある物・一部をオブジェクトに化けさせる */
function firebaseLike(v) {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) {
    if (rnd() < 0.5) { const o = {}; v.forEach((x, i) => { if (x !== null && x !== undefined) o[i] = firebaseLike(x); }); return o; }
    return v.map(firebaseLike);
  }
  const o = {}; Object.keys(v).reverse().forEach(k => { o[k] = firebaseLike(v[k]); }); return o;
}

/* 1. 差分を重ねると全量と同じ */
let bad = 0, steps = 0;
for (let trial = 0; trial < 200; trial++) {
  let cur = { a: randVal(0), b: randVal(0), c: { x: randVal(1), y: randVal(1) }, arr: [randVal(1), randVal(1), randVal(1)] };
  let sent = D.norm(cur) || {};
  let server = { snap: JSON.parse(JSON.stringify(sent)) };
  for (let s = 0; s < 30; s++) {
    cur = mutate(cur, 0);
    const next = D.norm(cur) || {};
    const ops = D.diff(sent, next, "snap");
    server = D.applyOps(server, ops);
    sent = next; steps++;
    if (D.hash(server.snap || {}) !== D.hash(next)) { bad++; break; }
  }
}
ok(bad === 0, `差分を 30 回重ねても全量と同じ (200 通り・${steps} 回・違い ${bad})`);

/* 2. 要約: Firebase で配列がオブジェクトに化けても同じ */
let bad2 = 0;
for (let i = 0; i < 300; i++) {
  const v = D.norm({ a: randVal(0), b: [randVal(1), null, randVal(1)], c: randVal(0) }) || {};
  if (D.hash(v) !== D.hash(firebaseLike(v))) bad2++;
}
ok(bad2 === 0, `要約は配列の化け・キーの順で変わらない (300 通り・違い ${bad2})`);

/* 3. 要約: 1 か所違えば違う */
const base = D.norm({ s: { t: 123.25, p: [1, 2, 3], q: { r: "x" } }, u: 5 });
const altered = JSON.parse(JSON.stringify(base)); altered.s.p[1] = 2.0000001;
const altered2 = JSON.parse(JSON.stringify(base)); delete altered2.s.q;
ok(D.hash(base) !== D.hash(altered) && D.hash(base) !== D.hash(altered2), "要約は値が 1 つ違う・項目が 1 つ無いと違う");
ok(D.hash(Object.assign({ seq: 1, at: 2, epoch: 3, chk: { h: "x" } }, base)) === D.hash(base), "要約は seq・at・epoch・chk を含めない");

/* 4. 2・3・8〜10号機の sim の分割と復元 */
const sim = { t: 1234.5678912345, pv: { "a.b": 1.5, "c/d": [1, 2, null], "": 3 }, big: {}, events: [{ m: "x" }], _ppfl: {} };
for (let i = 0; i < 40; i++) sim._ppfl["v" + i] = { x: rnd(), y: rnd() * 1e-9, z: null };
for (let i = 0; i < 30; i++) sim.big["k" + i] = i;
const js = JSON.stringify(sim);
const w = D.toWire({ plant: "pwr", sim: js, vars: "{}" });
const back = D.fromWire(firebaseLike(JSON.parse(JSON.stringify(w))));
const a1 = JSON.parse(js), b1 = JSON.parse(back.sim);
function close(x, y) {
  if (typeof x === "number") return typeof y === "number" && (x === y || Math.abs(x - y) <= Math.abs(x) * 1e-7);
  if (x === null || typeof x !== "object") return x === y;
  if (y === null || typeof y !== "object") return false;
  const kx = Object.keys(x), ky = Object.keys(y);
  return kx.length === ky.length && kx.every(k => close(x[k], y[k]));
}
ok(close(a1, b1), "sim を項目ごとに分けて送り、戻すと元と同じ(数は 8 桁に丸める・特別な字のキーも)");
ok(D.hash(w) === D.hash(firebaseLike(JSON.parse(JSON.stringify(w)))), "分けた sim の要約も Firebase の往復で変わらない");

/* 5. 大きさ: 1 つだけ変わった時 */
const big = {}; for (let i = 0; i < 500; i++) big["v" + i] = { a: i * 1.37, b: [i, i + 1] };
const n1 = D.norm({ state: big }), big2 = JSON.parse(JSON.stringify(n1)); big2.state.v42.a = 9.5;
const ops = D.diff(n1, big2, "snap");
ok(ops.length === 1 && ops[0][0] === "snap/state/v42/a", `1 つ変わった時は 1 か所だけ送る (${JSON.stringify(ops)})`);
ok(JSON.stringify(ops).length * 50 < JSON.stringify(n1).length, `差分は全量の 1/50 未満 (${JSON.stringify(ops).length} / ${JSON.stringify(n1).length} 字)`);

/* 6. 数の丸め: 整数(時刻など)は丸めない */
const nn = D.norm({ at: 1765432109876, t: 25447.123456789, inf: Infinity, nan: NaN });
ok(nn.at === 1765432109876 && nn.t === 25447.123 && nn.inf === 999999 && nn.nan === 0, "整数はそのまま・小数は 8 桁・∞ は 999999・NaN は 0");

console.log(fails ? `${fails} 件 NG` : "すべて ok");
process.exit(fails ? 1 : 0);
