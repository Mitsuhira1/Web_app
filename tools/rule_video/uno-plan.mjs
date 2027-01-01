// Oh, No!(新カード机)のルール動画 7 本の局面を作る。出力: tools/rule_video/uno-steps.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const newG = (seed) => C.newMatchNamed('uno', '', String(seed), '0', 1, 'あなた');
const view = (h, seat = 0) => JSON.parse(C.viewJson(h, seat));
const rawCard = (c) => Math.floor(c.id / 10);
const colOf = (c) => { const x = rawCard(c); return x < 100 ? Math.floor(x / 25) : 4; };
const rankOf = (c) => { const x = rawCard(c); if (x >= 100) return x < 104 ? 13 : 14; const k = x % 25; return k === 0 ? 0 : (k + 1) >> 1; };
// rank: 0..9 = number, 10 = Skip, 11 = Reverse, 12 = +2, 13 = Wild, 14 = +4
const OCN = ['赤', '黄', '緑', '青'];

function cpuMove(h) {
  const r = C.cpuChoose(h, 1, 100);
  return typeof r === 'number' ? r : JSON.parse(r).move;
}

function playableCards(v) {
  const hand = v.board.zones[1].cards;
  const legal = v.legal || [];
  const res = [];
  hand.forEach((c, k) => {
    const ms = legal.filter((m) => m >= 100 && m < 1000000 && Math.floor((m - 100) / 4) === k);
    if (!ms.length) return;
    const rank = rankOf(c);
    if (rank >= 13) {
      res.push({ k, c, col: colOf(c), rank, m: null, opts: ms.map((m) => [OCN[m % 4], m]) });
    } else {
      res.push({ k, c, col: colOf(c), rank, m: ms[0], opts: [] });
    }
  });
  return res;
}

let s1 = null, s2 = null, s3 = null, s4 = null, s5 = null, s6 = null, s7 = null;

for (let seed = 1; seed <= 1200; seed++) {
  const h = newG(seed);
  const v0 = view(h, 0);

  if (!s1 && v0.toMove === 0 && rankOf(v0.board.zones[0].cards[0]) <= 9) {
    s1 = { rec: C.matchRecord(h), live: [], meta: { seed, top: v0.board.zones[0].cards[0].t } };
  }

  for (let ply = 0; ply < 110; ply++) {
    const v = view(h, 0);
    if (v.outcome) break;
    const t = v.board.tbl;
    const p = v.toMove;
    const vp = view(h, p);
    const plays = playableCards(vp);
    const top = v.board.zones[0].cards[0];

    // Step 2: Same color (Seat 0) -> Same number different color (CPU 1)
    if (!s2 && p === 0 && ply <= 8 && t.dir === 1 && t.pending === 0 && rankOf(top) <= 9) {
      const sameColNum = plays.find((x) => x.col === t.color && x.rank <= 9 && x.rank !== rankOf(top));
      if (sameColNum) {
        const rec = C.matchRecord(h);
        const ht = C.restoreMatch(rec);
        C.playMove(ht, sameColNum.m);
        const v1 = view(ht, 1);
        const p1 = playableCards(v1);
        const diffColSameNum = p1.find((x) => x.rank === sameColNum.rank && x.col !== sameColNum.col && x.col < 4);
        C.dropMatch(ht);
        if (diffColSameNum) {
          s2 = {
            rec,
            live: [
              { seat: 0, m: sameColNum.m, k: sameColNum.k, card: sameColNum.c.t },
              { seat: 1, m: diffColSameNum.m, card: diffColSameNum.c.t },
            ],
            meta: { seed, ply, top: top.t, m0: sameColNum.c.t, m1: diffColSameNum.c.t },
          };
        }
      }
    }

    // Step 3: Cannot play -> draw -> still cannot play -> PASS
    if (!s3 && p === 0 && ply <= 20 && t.pending === 0 && t.draw && plays.length === 0) {
      const rec = C.matchRecord(h);
      const ht = C.restoreMatch(rec);
      C.playMove(ht, t.mDraw);
      const vd = view(ht, 0);
      const afterPlays = playableCards(vd);
      C.dropMatch(ht);
      if (vd.toMove === 0 && vd.board.tbl.pass && afterPlays.length === 0) {
        const drawnCard = vd.board.zones[1].cards.find((c) => c.hi);
        s3 = {
          rec,
          live: [
            { seat: 0, m: t.mDraw, kind: 'draw' },
            { seat: 0, m: vd.board.tbl.mPass, kind: 'pass' },
          ],
          meta: { seed, ply, top: top.t, drawn: drawnCard?.t },
        };
      }
    }

    // Step 4: Skip (Seat 0) -> CPU 1 skipped -> CPU 2 plays Reverse -> direction flips!
    if (!s4 && p === 0 && t.dir === 1 && t.pending === 0 && t.n[0] >= 3) {
      const skip = plays.find((x) => x.rank === 10);
      if (skip) {
        const rec = C.matchRecord(h);
        const ht = C.restoreMatch(rec);
        C.playMove(ht, skip.m);
        const vAfterSkip = view(ht, 0);
        if (vAfterSkip.toMove === 2) {
          const v2 = view(ht, 2);
          const rev = playableCards(v2).find((x) => x.rank === 11);
          if (rev) {
            C.playMove(ht, rev.m);
            const vAfterRev = view(ht, 0);
            if (vAfterRev.board.tbl.dir === -1 && vAfterRev.toMove === 1) {
              s4 = {
                rec,
                live: [
                  { seat: 0, m: skip.m, k: skip.k, card: skip.c.t },
                  { seat: 2, m: rev.m, card: rev.c.t },
                ],
                meta: { seed, ply, skip: skip.c.t, rev: rev.c.t },
              };
            }
          }
        }
        C.dropMatch(ht);
      }
    }

    // Step 5: +2 (Seat 0) -> CPU 1 draws 2 & skipped -> CPU 2 turn
    if (!s5 && p === 0 && t.dir === 1 && t.pending === 0 && t.n[0] >= 3) {
      const plus2 = plays.find((x) => x.rank === 12);
      if (plus2) {
        const rec = C.matchRecord(h);
        const ht = C.restoreMatch(rec);
        const n1Before = t.n[1];
        C.playMove(ht, plus2.m);
        const v1 = view(ht, 0);
        const live = [{ seat: 0, m: plus2.m, k: plus2.k, card: plus2.c.t }];
        // Check if CPU 1 immediately drew or has pending > 0
        if (v1.toMove === 1 && v1.board.tbl.pending === 2) {
          live.push({ seat: 1, m: v1.board.tbl.mDraw, kind: 'draw2' });
          C.playMove(ht, v1.board.tbl.mDraw);
        }
        const v2 = view(ht, 0);
        C.dropMatch(ht);
        if (v2.board.tbl.n[1] === n1Before + 2 && v2.toMove === 2) {
          s5 = {
            rec,
            live,
            meta: { seed, ply, card: plus2.c.t, pendingMode: live.length > 1, n1Before, n1After: v2.board.tbl.n[1] },
          };
        }
      }
    }

    // Step 6: Wild (Seat 0 chooses color via sheet) -> CPU 1 plays +4 (changes color & CPU 2 draws 4!)
    if (!s6 && p === 0 && t.dir === 1 && t.pending === 0 && !t.pass && t.n[0] >= 3) {
      const wild = plays.find((x) => x.rank === 13 && x.opts.length === 4);
      if (wild) {
        const rec = C.matchRecord(h);
        for (let ci = 0; ci < 4; ci++) {
          if (ci === t.color) continue; // pick a DIFFERENT color so color change is obvious!
          const wMove = wild.opts[ci][1];
          const ht = C.restoreMatch(rec);
          C.playMove(ht, wMove);
          const v1 = view(ht, 1);
          const p4 = playableCards(v1).find((x) => x.rank === 14 && x.opts.length === 4);
          if (p4) {
            const c2 = (ci + 1) % 4;
            const p4Move = p4.opts[c2][1];
            const n2Before = v1.board.tbl.n[2];
            C.playMove(ht, p4Move);
            const live = [
              { seat: 0, m: wMove, k: wild.k, card: 'ワイルド', color: ci, colorName: OCN[ci] },
              { seat: 1, m: p4Move, card: '+4', color: c2, colorName: OCN[c2] },
            ];
            const v2 = view(ht, 0);
            if (v2.toMove === 2 && v2.board.tbl.pending === 4) {
              live.push({ seat: 2, m: v2.board.tbl.mDraw, kind: 'draw4' });
              C.playMove(ht, v2.board.tbl.mDraw);
            }
            const v3 = view(ht, 0);
            C.dropMatch(ht);
            if (v3.board.tbl.n[2] === n2Before + 4 && v3.toMove === 3) {
              s6 = {
                rec,
                live,
                meta: { seed, ply, wildColor: OCN[ci], p4Color: OCN[c2], n2Before, n2After: v3.board.tbl.n[2] },
              };
              break;
            }
          } else {
            C.dropMatch(ht);
          }
        }
      }
    }

    // Step 7: Seat 0 has 2 cards, declares Oh, No! -> plays plain number 1st -> CPUs play plain numbers (no cut-ins!) -> Seat 0 plays plain number last card and wins!
    if (!s7 && p === 0 && t.n[0] === 2 && !t.pass && t.decl !== 0 && t.declare && t.pending === 0 && plays.length > 0) {
      const first = plays.find((x) => x.m != null && x.rank <= 9);
      if (first) {
        const rec = C.matchRecord(h);
        const ht = C.restoreMatch(rec);
        const live = [{ seat: 0, m: t.mDeclare, kind: 'declare' }];
        C.playMove(ht, t.mDeclare);
        const vAfterDecl = view(ht, 0);
        const fPlay = playableCards(vAfterDecl).find((x) => x.c.id === first.c.id);
        if (fPlay && fPlay.m != null) {
          live.push({ seat: 0, m: fPlay.m, k: fPlay.k, card: fPlay.c.t });
          C.playMove(ht, fPlay.m);
          let ok = true;
          for (let guard = 0; guard < 6; guard++) {
            const vg = view(ht, 0);
            if (vg.outcome) { ok = false; break; }
            if (vg.toMove === 0) break;
            const vc = view(ht, vg.toMove);
            const cPlays = playableCards(vc);
            // Pick a plain number card (no Skip/Reverse/+2/Wild/+4, no Oh, No! declaration) so CPUs produce zero distracting cut-ins!
            const plain = vc.board.tbl.n[vg.toMove] >= 3 ? cPlays.find((x) => x.m != null && x.rank <= 9) : null;
            if (!plain) { ok = false; break; }
            live.push({ seat: vg.toMove, m: plain.m, card: plain.c.t });
            C.playMove(ht, plain.m);
          }
          const vFinal = view(ht, 0);
          if (ok && !vFinal.outcome && vFinal.toMove === 0 && vFinal.board.tbl.n[0] === 1) {
            const last = playableCards(vFinal).find((x) => x.m != null && x.rank <= 9);
            if (last) {
              C.playMove(ht, last.m);
              const vWin = view(ht, 0);
              if (vWin.outcome && vWin.outcome.winner === 0) {
                live.push({ seat: 0, m: last.m, k: last.k, card: last.c.t });
                s7 = { rec, live, meta: { seed, ply, first: first.c.t, last: last.c.t, cpuCount: live.length - 3 } };
              }
            }
          }
        }
        C.dropMatch(ht);
      }
    }

    // Advance match
    const m = cpuMove(h);
    C.playMove(h, m);
  }
  C.dropMatch(h);
  if (s1 && s2 && s3 && s4 && s5 && s6 && s7) break;
}

if (!s1 || !s2 || !s3 || !s4 || !s5 || !s6 || !s7) {
  console.error('MISSING:', { s1: !!s1, s2: !!s2, s3: !!s3, s4: !!s4, s5: !!s5, s6: !!s6, s7: !!s7 });
  process.exit(1);
}

const out = { game: 'uno', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6, 7: s7 } };
fs.writeFileSync(path.join(__dirname, 'uno-steps.json'), JSON.stringify(out, null, 2));
console.log('uno-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, v.meta])));
