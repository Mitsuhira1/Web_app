// 戦争(新カード机)のルール動画 5 本の局面を作る。出力: tools/rule_video/war-steps.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const newG = (seed) => C.newMatchNamed('war', '', String(seed), '0', 1, 'あなた');
const view = (h) => JSON.parse(C.viewJson(h, 0));
const rankOf = (c) => (c.id % 13) + 1;

let s1 = null, s2 = null, s3 = null, s4 = null, s5 = null;

for (let seed = 1; seed <= 3000; seed++) {
  const h = newG(seed);
  if (!s1) {
    s1 = { rec: C.matchRecord(h), live: [], meta: { seed } };
  }

  const hist = [];
  for (let step = 0; step < 900; step++) {
    const v = view(h);
    if (v.outcome) break;
    const rec = C.matchRecord(h);
    const b = v.board;
    hist.push({ rec, toMove: v.toMove, deckCounts: b.deckCounts.slice(), wonCounts: b.wonCounts.slice(), totalCounts: b.totalCounts.slice(), war: b.war, faceUp: b.faceUp, lastWinner: b.lastWinner, potCount: b.potCount, battles: b.battles });

    C.playMove(h, 0);
    const vn = view(h);
    const bn = vn.board;

    // Step 2: Battle 1 (moves 0 -> 2), seat 0 wins cleanly with A or K vs <= 9, plus 3rd move (gather animation)
    if (!s2 && step === 1 && bn.lastWinner === 0 && !bn.war && bn.faceUp[0] && bn.faceUp[1]) {
      const r0 = rankOf(bn.faceUp[0]), r1 = rankOf(bn.faceUp[1]);
      if ((r0 === 1 || r0 >= 12) && r1 >= 2 && r1 <= 9) {
        s2 = {
          rec: hist[0].rec,
          live: [{ seat: 0, m: 0 }, { seat: 1, m: 0 }, { seat: 0, m: 0 }],
          meta: { seed, c0: bn.faceUp[0].t, c1: bn.faceUp[1].t },
        };
      }
    }

    // Step 3: Clean 1-level war starting from clean battle where seat 0 leads, tie occurs, 1 blind each, seat 0 wins 6 cards
    if (!s3 && hist.length >= 6 && bn.lastWinner === 0 && !bn.war && bn.potCount === 0) {
      const hStart = hist[hist.length - 6];
      const hTie = hist[hist.length - 4];
      if (!hStart.war && hStart.toMove === 0 && ((!hStart.faceUp[0] && !hStart.faceUp[1]) || hStart.lastWinner >= 0) && hTie.war && hTie.potCount === 2) {
        const live = [];
        for (let k = hist.length - 6; k < hist.length; k++) live.push({ seat: hist[k].toMove, m: 0 });
        if (!vn.outcome) live.push({ seat: vn.toMove, m: 0 });
        s3 = {
          rec: hStart.rec,
          live,
          meta: { seed, battleStart: hStart.battles, winCards: [bn.faceUp[0]?.t, bn.faceUp[1]?.t] },
        };
      }
    }

    // Step 4: Seat 0 deck empty (deckCounts[0] === 0 && wonCounts[0] >= 8) -> reshuffles on Seat 0's play
    if (!s4 && !b.war && v.toMove === 0 && b.deckCounts[0] === 0 && b.wonCounts[0] >= 8 && bn.deckCounts[0] >= 7 && bn.wonCounts[0] === 0 && !vn.outcome) {
      s4 = {
        rec,
        live: [{ seat: 0, m: 0 }, { seat: 1, m: 0 }],
        meta: { seed, beforeDeck: b.deckCounts[0], beforeWon: b.wonCounts[0], afterDeck: bn.deckCounts[0] },
      };
    }

    // Step 5: Game ends with winner === 0 cleanly (CPU actually runs out of cards, NOT 300-battle timeout!)
    if (!s5 && vn.outcome && vn.outcome.winner === 0 && (bn.totalCounts[1] === 0 || !/300/.test(vn.outcome.reason))) {
      for (let back = 2; back <= Math.min(6, hist.length); back++) {
        const hs = hist[hist.length - back];
        if (!hs.war && hs.toMove === 0 && (!hs.faceUp[0] || !hs.faceUp[1] || hs.lastWinner >= 0)) {
          const live = [];
          for (let k = hist.length - back; k < hist.length; k++) live.push({ seat: hist[k].toMove, m: 0 });
          s5 = {
            rec: hs.rec,
            live,
            meta: { seed, back, reason: vn.outcome.reason, finalCounts: bn.totalCounts },
          };
          break;
        }
      }
    }
  }
  C.dropMatch(h);
  if (s1 && s2 && s3 && s4 && s5) break;
}

if (!s1 || !s2 || !s3 || !s4 || !s5) {
  console.error('MISSING:', { s1: !!s1, s2: !!s2, s3: !!s3, s4: !!s4, s5: !!s5 });
  process.exit(1);
}

const out = { game: 'war', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'war-steps.json'), JSON.stringify(out, null, 2));
console.log('war-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, v.meta])));
