/* EOP-04 の手順 1〜3: 進路の転てつ器 1 組を手回し、ほかを単独でそろえ、停止信号越えで通す。割出しが出ないこと、終わった後に PRC で残りが無く戻ること。
 * あわせて、手回しの向きを間違えた時は割出し(または違う番線)になることも数える。node tools/test_crank.js [路線 0/1/2] [種の数] [始めの種]。1 回 80 秒まで */
'use strict';
const W = require('../js/world.js'), LN = +process.argv[2] || 0, L = require('../js/' + ['layout.js', 'net-jr.js', 'net-sanyo.js'][LN]), MAX = +process.argv[3] || 40; let n = 0, ng = 0, wrong = 0, wn = 0; const seen = new Set();
const T0 = Date.now(), FROM = +process.argv[4] || 1; for (let seed = FROM; seed < FROM + MAX && Date.now() - T0 < 80000; seed++) for (const miss of [0, 1]) {
  const w = new W(L, { start: 10 * 3600, seed, fault: 0 }), il = w.il; w.fail = () => {}; w.run((seed * 97) % 900);
  const c = w.trains.filter(t => t.trip.type !== '入換' && t.state === 'run').sort((a, b) => a.trip.no < b.trip.no ? -1 : 1), t = c[(seed * 5) % c.length]; if (!t) continue; const st = t.trip.steps.slice(t.i).map(q => q.s).find(s => w.mode[s] !== undefined); if (st === undefined) continue;
  w.setMode(st, 'C'); let sig = null; for (let i = 0; i < 700; i++) { w.run(1); const N = t.nextSignal(); if (t.v < 0.1 && N && N.s.st === st && !il.sig[N.s.id].route) { sig = N.s; break; } } if (!sig) continue;
  const free = r => r.tcs.every(x => !il.tc[x] || !il.tc[x].down), r = Object.values(w.g.routes).filter(r => r.sig === sig.id && Object.keys(r.pts).length && free(r))[(seed >> 1) % 2] || Object.values(w.g.routes).filter(r => r.sig === sig.id && Object.keys(r.pts).length && free(r))[0]; if (!r) continue;
  const ids = Object.keys(r.pts), id = ids[seed % ids.length], to = x => (r.pts[x] === 'R') !== (!!miss && x === id) ? 'R' : 'N', out = s => { ng++; console.log('NG', seed, t.trip.no, w.sigName(sig.id), w.ptName(id), s); };
  if (miss === 0) { n++; seen.add(sig.id); } else wn++;
  let e = w.crank(id, to(id)); if (e) { out('手回し ' + e); continue; } ids.filter(x => x !== id).forEach(x => w.pointCmd(x, to(x))); for (let i = 0; i < 330 && !il.pt[id].hand; i++) w.run(1); for (let i = 0; i < 600 && !miss && ids.some(x => il.pt[x].pos !== r.pts[x]); i++) { w.run(1); if (!il.pt[id].hand && !w.jobs.some(j => j.key === 'crank' + id)) w.crank(id, to(id)); }
  if (!il.pt[id].hand) { if (!miss) n--; continue; }   // ほかの列車が鎖錠している間は断られるのが正しい if (!miss && ids.some(x => il.pt[x].pos !== r.pts[x])) { n--; continue; }
  e = w.cmd(t.trip.no, 'pass'); if (e) { if (!miss) out('停止信号越え ' + e); continue; } for (let i = 0; i < 240 && !w.over; i++) w.run(1);
  const burst = Object.keys(il.pt).filter(x => il.pt[x].burst); if (miss) { if (burst.length) wrong++; continue; } if (burst.length || w.over) { out('割出し ' + burst.join() + (w.over || '')); continue; }
  // 戻す
  const pr = w.setMode(st, 'PRC'); if (!pr) out('手回しのまま PRC に戻せた'); w.crank(id, 'off'); w.run(70); ids.forEach(x => w.pointCmd(x, 'C')); e = w.setMode(st, 'PRC'); if (e) out('PRC ' + e); w.run(600); if (w.over) out('事故 ' + w.over);
}
console.log('路線' + LN, '通した', n, '信号機', seen.size, '向きを間違えた', wn, 'うち割出し', wrong, ng ? 'NG ' + ng : 'OK'); process.exit(ng ? 1 : 0);
