// ババ抜き(新カード机)のルール動画 5 本の局面を作る。出力: tools/rule_video/oldmaid-steps.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const newG = (seed) => C.newMatchNamed('oldmaid', '', String(seed), '0', 1, 'あなた');
const view = (h, seat = 0) => JSON.parse(C.viewJson(h, seat));
const isJoker = (c) => c.id >= 52;
const rankOf = (c) => (c.id % 13) + 1;

let s1 = null, s2 = null, s3 = null, s4 = null, s5 = null;

for (let seed = 1; seed <= 600; seed++) {
  const h = newG(seed);
  const v0 = view(h, 0);
  const b0 = v0.board;

  // Step 1: Clean start where Seat 0 holds Joker (so we can ring the Joker!) and 5-8 cards
  if (!s1 && v0.toMove === 0 && b0.myHand.length >= 5 && b0.myHand.length <= 8) {
    const jkIdx = b0.myHand.findIndex(isJoker);
    if (jkIdx >= 0) {
      s1 = { rec: C.matchRecord(h), live: [], meta: { seed, handLen: b0.myHand.length, jkIdx } };
    }
  }

  // Step 2: Seat 0 draws a card from target that MATCHES a card in Seat 0's hand -> pair discarded!
  if (!s2 && v0.toMove === 0 && b0.myHand.length >= 5 && b0.myHand.length <= 8) {
    const vt = view(h, b0.target);
    const tHand = vt.board.myHand;
    const myRanks = new Set(b0.myHand.filter((c) => !isJoker(c)).map(rankOf));
    const idx = tHand.findIndex((c) => !isJoker(c) && myRanks.has(rankOf(c)));
    if (idx >= 0) {
      const mateIdx = b0.myHand.findIndex((c) => !isJoker(c) && rankOf(c) === rankOf(tHand[idx]));
      s2 = {
        rec: C.matchRecord(h),
        live: [{ seat: 0, m: idx, drawn: tHand[idx].t, mateIdx, mate: b0.myHand[mateIdx].t }],
        meta: { seed, idx, drawn: tHand[idx].t, handBefore: b0.myHand.length, handAfter: b0.myHand.length - 1 },
      };
    }
  }

  // Step 3: Seat 0 shuffles hand (100) then draws a non-matching non-Joker card -> stays in hand!
  if (!s3 && v0.toMove === 0 && b0.myHand.length >= 4 && b0.myHand.length <= 7 && v0.legal.includes(100)) {
    const vt = view(h, b0.target);
    const tHand = vt.board.myHand;
    const myRanks = new Set(b0.myHand.filter((c) => !isJoker(c)).map(rankOf));
    const idx = tHand.findIndex((c) => !isJoker(c) && !myRanks.has(rankOf(c)));
    if (idx >= 0) {
      s3 = {
        rec: C.matchRecord(h),
        live: [{ seat: 0, m: 100, kind: 'shuffle' }, { seat: 0, m: idx, drawn: tHand[idx].t }],
        meta: { seed, idx, drawn: tHand[idx].t, handBefore: b0.myHand.length, handAfter: b0.myHand.length + 1 },
      };
    }
  }

  // Simulate full game for Steps 4 & 5
  for (let ply = 0; ply < 180; ply++) {
    const v = view(h, 0);
    if (v.outcome) break;
    const b = v.board;
    const p = v.toMove;

    // Step 4: Target has 1 card left (and 0 players out yet -> 1位で上がり!) and Seat 0 draws it!
    if (!s4 && p === 0 && b.outOrder.length === 0 && b.handCounts[b.target] === 1 && b.myHand.length >= 2) {
      const vt = view(h, b.target);
      if (!isJoker(vt.board.myHand[0])) {
        s4 = {
          rec: C.matchRecord(h),
          live: [{ seat: 0, m: 0, target: b.target, card: vt.board.myHand[0].t }],
          meta: { seed, ply, target: b.target, card: vt.board.myHand[0].t },
        };
      }
    }

    // Step 5: Final 2 players: Seat 0 has 1 non-Joker card, target CPU has 2 cards (matching + Joker) -> Seat 0 draws matching card and wins!
    if (!s5 && p === 0 && b.outOrder.length === 2 && b.myHand.length === 1 && !isJoker(b.myHand[0]) && b.handCounts[b.target] === 2) {
      const vt = view(h, b.target);
      const tHand = vt.board.myHand;
      const winIdx = tHand.findIndex((c) => !isJoker(c) && rankOf(c) === rankOf(b.myHand[0]));
      if (winIdx >= 0) {
        const rec = C.matchRecord(h);
        const ht = C.restoreMatch(rec);
        C.playMove(ht, winIdx);
        const vw = view(ht, 0);
        C.dropMatch(ht);
        if (vw.outcome && vw.board.loser === b.target) {
          s5 = {
            rec,
            live: [{ seat: 0, m: winIdx, drawn: tHand[winIdx].t, loser: b.target }],
            meta: { seed, ply, winIdx, drawn: tHand[winIdx].t, loser: b.target },
          };
        }
      }
    }

    // Pick a deterministic legal draw (never shuffle during simulation)
    const draws = v.legal.filter((m) => m !== 100);
    const pick = draws[(seed + ply * 7) % draws.length];
    C.playMove(h, pick);
  }
  C.dropMatch(h);
  if (s1 && s2 && s3 && s4 && s5) break;
}

if (!s1 || !s2 || !s3 || !s4 || !s5) {
  console.error('MISSING:', { s1: !!s1, s2: !!s2, s3: !!s3, s4: !!s4, s5: !!s5 });
  process.exit(1);
}

const out = { game: 'oldmaid', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'oldmaid-steps.json'), JSON.stringify(out, null, 2));
console.log('oldmaid-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, v.meta])));
