/* 折返し専用の番線(その向きの出発信号機が無い)へ、手動の進路で列車を入れた時: 止まる列車も通過する列車もそこで止まり、連絡が来て、途中打切りで折返せること。node tools/test_noexit.js [種の数] */
'use strict';
const W = require('../js/world.js'), L = require('../js/net-sanyo.js'); let ng = 0, n = 0; const kinds = new Set();
for (let seed = 1; seed <= (+process.argv[2] || 6); seed++) for (const [st, P] of [[2, '03.'], [3, '04.']]) {
  const w = new W(L, { start: 10 * 3600, seed, fault: 0 }), il = w.il; w.fail = () => {}; w.run(seed * 240); w.setMode(st, 'C'); let t = null, x = null; const on = k => il.tc[w.g.edges[k].tc].down;
  for (let i = 0; i < 2400 && !t; i++) { w.run(1); t = w.trains.find(t => t.v < 0.1 && t.stopSig && t.stopSig.id === P + '1R'); if (t) { const side = P + (st === 2 ? '12' : '11'); x = (t.trip.steps[t.i].stop ? [side] : [P + '上本', side]).find(k => !on(k) && w.setRoute(P + '1R', k) === null); if (!x) t = null; } }
  if (!t) { console.log('試せない', seed, L.stations[st].name); continue; } n++; const q = t.trip.steps[t.i]; kinds.add(t.trip.type + (q.stop ? ' 停車' : ' 通過')); const bad = s => { ng++; console.log('NG', seed, L.stations[st].name, t.trip.no, s); };
  w.run(500); if (!w.alarms.some(a => a.s.includes(t.trip.no) && /進路なし$/.test(a.s)) && il.now > q.dep + 90 + 120) bad('警報 進路なし が出ない'); if (t.state !== 'dwell' || w.g.edges[t.head()].id !== x) bad('番線で止まらない ' + t.state + ' ' + t.head()); if (!w.calls.some(c => /先へ出られません/.test(c.s))) bad('連絡が無い'); if (Object.values(il.pt).some(p => p.burst) || w.over) bad('割出し・事故');
  if (!w.turnsFor(t.trip).includes(st)) { bad('途中打切りに出ない'); continue; } const e = w.opTurn(t.trip, st); if (e === '帰りの列車がありません') { console.log('  ' + t.trip.no + ' ' + e); continue; } if (e) { bad('打切り ' + e); continue; } const no = t.trip.no; let out = false;
  for (let k = 0; k < 9000 && !out && (k < 2400 || il.now < t.trip.steps[0].dep + 600); k++) { w.run(1); if (t.trip.no !== no && k % 20 === 0) { const g = w.g, r = Object.values(g.routes).find(r => r.kind === 'start' && r.dir === 'L' && r.st === st && g.signals[r.sig].node === g.endNode(x, 'L')); if (!il.sig[r.sig].route) w.setRoute(r.sig, r.exit); } out = !w.trains.includes(t) || !t.path.includes(x); }
  if (!t.trip.next && t.trip.no === no) console.log('  ' + no + ' 帰りの列車なし(OP-06 で充当)'); else if (!out) bad('折返して出ない ' + t.trip.no); if (w.alarms.some(a => a.s.includes(no) && /進路なし$/.test(a.s)) && out) bad('警報が残る'); if (w.over || Object.values(il.pt).some(p => p.burst)) bad('後で事故');
}
console.log('試した', n, [...kinds].join('、'), ng ? 'NG ' + ng : 'OK'); process.exit(ng || !n ? 1 : 0);
