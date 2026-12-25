/* 連動の検査。node tools/test_lock.js [種]
 * 1) 支障し合う進路は同時に鎖錠できない 2) 時素・接近鎖錠 3) でたらめに扱っても、列車のいる/進路のある転てつ器は動かず、衝突・脱線が起きない */
const World = require('../js/world.js'), L = require('../js/layout.js'), IL = require('../js/interlock.js'), build = require('../js/track.js'), seed = +process.argv[2] || 1, bad = []; const ok = (c, s) => { if (!c) bad.push(s); };
if (seed === 1) {
  const g = build(L), R = Object.values(g.routes); let n = 0;
  for (const a of R) for (const b of R) { if (a.st !== b.st || a.id >= b.id) continue; const share = a.tcs.some(t => b.tcs.includes(t)), pt = Object.keys(a.pts).some(p => b.pts[p] && b.pts[p] !== a.pts[p]); if (!share && !pt) continue; n++; const il = new IL(g, L, () => {}); for (const r of [a, b]) il.signalLever(r.sig, true); il.setRoute(a.id); for (let i = 0; i < 28; i++) il.step(.25); ok(il.act[a.id] && il.act[a.id].state === 'locked', a.id + ' 鎖錠しない'); ok(!il.setRoute(b.id) && !il.act[b.id], a.id + ' と ' + b.id + ' が同時'); }
  // 解錠: 列車なし=場内はすぐ、出発は時素。列車が接近=場内も時素
  for (const r of R) for (const near of [0, 1]) { const il = new IL(g, L, () => {}), s = g.signals[r.sig]; if (near && (r.kind !== 'home' || !s.approach.length)) continue; if (near) il.tc[s.approach[0]].train = true; il.signalLever(r.sig, true); il.setRoute(r.id); for (let i = 0; i < 28; i++) il.step(.25); const lit = il.sig[r.sig].cleared; ok(lit, r.id + ' 現示しない'); il.signalLever(r.sig, false); ok(il.sig[r.sig].aspect === 'R', r.id + ' 取消しても停止にならない'); const held = !!il.act[r.id]; ok(held === (r.kind !== 'home' || !!near), r.id + ' 鎖錠 ' + held + near); let t = 0; while (il.act[r.id] && t < 400) { il.step(.25); t += .25; } ok(!held || Math.abs(t - s.lockT) < 1, r.id + ' 時素 ' + t + '/' + s.lockT); }
  console.log('進路', R.length, '支障の組', n);
}
const w = new World(L, { start: [25200, 36000, 61200][seed % 3], seed, fault: 0 }); let S = seed * 7919; const rnd = () => (S = (S * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
for (const s of L.stations) if (s.inter) w.setMode(s.i, 'C'); const R = Object.values(w.g.routes), P = Object.keys(w.il.pt); let set = 0, moves = 0, was = {};
for (let i = 0; i < 1500 && !w.over; i++) {
  for (let k = 0; k < 4; k++) { const r = pick(R); if (!w.setRoute(r.sig, r.exit)) set++; } if (rnd() < .25) w.clearRoute(pick(Object.keys(w.il.act).map(k => w.il.act[k].r.sig).concat('01.1R'))); if (rnd() < .3) w.pointCmd(pick(P), pick(['N', 'R', 'C', 'C']));
  if (rnd() < .1) for (const t of w.trains) if (t.eb && t.v === 0) w.cmd(t.trip.no, 'resume');
  for (let q = 0; q < 4; q++) { const before = {}; for (const p of P) before[p] = [w.il.pt[p].cmd, w.il.ptLocked(p)]; w.tick(); for (const p of P) if (w.il.pt[p].cmd !== before[p][0]) { moves++; ok(!w.g.points[p].tcs.some(t => w.il.tc[t].train && w.il.tc[t].down), p + ' 列車の下で転換'); } }
}
ok(!w.over, '事故 ' + (w.over && w.over.s)); console.log('種', seed, '進路設定', set, '転換', moves, '列車', w.trains.length); console.log(bad.length ? ['NG', ...bad.slice(0, 12)].join('\n') : 'OK'); process.exitCode = bad.length ? 1 : 0;
