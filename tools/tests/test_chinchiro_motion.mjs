/* チンチロリンのサイコロの動き(js/boards/chin-bowl.mjs)の試験。node tools/tests/test_chinchiro_motion.mjs [1/3](分けて走らせる時)
 * 全部の目(216 通り)を、立体の盤と平らな盤の茶碗で投げ続けて(前に止まった所から拾う)、次を確かめる:
 *  出る目が規則の目と同じ・始まりが前の姿と同じ・1 コマで飛ばない・サイコロどうしがめり込まない・茶碗の壁をすり抜けない・こぼれるのはションベンの時に 1 個だけ・同じ種なら同じ動き */
import * as C from '../../web/pc-firebase/js/boards/chin-bowl.mjs'; import * as D from '../../web/pc-firebase/js/boards/dice-sim.mjs';
const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), LP = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) LP.push([x * .35, y * .35, z * .35]);
const over = (A, B) => { if (len(A.p, B.p) > 1.75) return 0; let m = 0; const q = D.back(B.q); for (const l of LP) { const w = D.turn(A.q, ...l), g = D.turn(q, A.p[0] + w[0] - B.p[0], A.p[1] + w[1] - B.p[1], A.p[2] + w[2] - B.p[2]), d = Math.hypot(...g.map((v) => v - Math.max(-.35, Math.min(.35, v)))); m = Math.max(m, .3 - d); } return m; };
const A = [0, -1.57, 1.57, 3.14, 2.4, -2.4], bad = []; let n = 0, most = 0, far = 0, ms = 0, slow = 0;
for (const [name, w, to] of [['立体', C.BOWL, [5.3, 4.5]], ['平ら', C.FLAT, [4.9, 1.8]]]) for (const out of [false, true]) {
  let prev = C.lay({ vals: [1, 3, 5], to, dir: [.88, .475], seed: 12 }).rest;
  for (let k = part - 1; k < (out ? 72 : 216); k += parts) {
    const j = out ? k * 3 : k, vals = [1 + j % 6, 1 + (j / 6 | 0) % 6, 1 + (j / 36 | 0) % 6], o = { vals, seed: k * 53 + 7, ang: A[k % 6], out, from: prev, bowl: w }, t = performance.now(), S = C.plan(o), e = performance.now() - t, tag = `${name}${out ? '・こぼれる' : ''} ${vals}`; ms += e; slow = Math.max(slow, e); n++;
    const fail = (m) => bad.push(`${tag}: ${m}`); if (!S.good) fail('止まらない・はみ出す'); S.rest.forEach((r, i) => { if (D.top(r.q).v !== vals[i]) fail('目が違う'); if (len(S.f[0][i].p, prev[i].p) > .02) fail('始まりが前の所と違う'); });
    const p0 = Math.round(S.pick / D.STEP); let m = 0, f = 0, wall = false; S.f.forEach((fr, x) => { if (x >= p0) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) m = Math.max(m, over(fr[a], fr[b])); if (x) fr.forEach((d, i) => { f = Math.max(f, len(d.p, S.f[x - 1][i].p)); }); if (x < p0) for (const d of fr) { const r = Math.hypot(d.p[0], d.p[2]); if (Math.abs(r - w.R) < .35 && d.p[1] < w.top + .2) wall = true; } });
    most = Math.max(most, m); far = Math.max(far, f); if (m > .22) fail('めり込み ' + m.toFixed(2)); if (f > .8) fail('1 コマで飛ぶ ' + f.toFixed(2)); if (wall) fail('拾う時に茶碗の壁に当たる'); if (S.rest.filter((r) => Math.hypot(r.p[0], r.p[2]) > w.R).length !== (out ? 1 : 0)) fail('こぼれた数が違う');
    if (k % 40 === 0 && JSON.stringify(C.plan(o).rest) !== JSON.stringify(S.rest)) fail('同じ種で違う動き'); prev = S.rest;
    { const d = w === C.BOWL ? [.88, .475] : [.97, .243], L = C.lay({ vals: [1, 3, 5], to, dir: d, seed: 12 }), U = C.takeUp(S.rest, L, d, w); let o0 = S.rest; // もう一度: 止まった 3 個を拾って、画面の外へ引き取る
      for (let x = 0; x <= U.dur + .001; x += 1 / 60) { const P = [0, 1, 2].map((i) => U.at(i, x)); P.forEach((q, i) => { if (len(q.p, o0[i].p) > (x ? .95 : .02)) fail('拾う時に飛ぶ ' + x.toFixed(2) + ' ' + len(q.p, o0[i].p).toFixed(2)); const R = Math.hypot(q.p[0], q.p[2]); if (Math.abs(R - w.R) < .6 && q.p[1] < w.top + .35) fail('拾う時に、ふちをすり抜ける'); if (q.p[1] < .4) fail('拾う時に沈む'); for (let j = 0; j < i; j++) if (over(q, P[j]) > .3) fail('拾う時にめり込む'); }); o0 = P; } }
  }
}
console.log(`${n} 投 めり込みの最大 ${most.toFixed(2)}・1 コマの最大 ${far.toFixed(2)}・計算 平均 ${(ms / n).toFixed(1)}ms 最大 ${slow.toFixed(0)}ms`); if (bad.length) { console.log(bad.slice(0, 12).join('\n')); console.log(`NG ${bad.length}`); process.exit(1); } console.log('OK チンチロリンの動き');
