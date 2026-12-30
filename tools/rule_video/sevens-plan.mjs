// 7ならべ(新カード机)のルール動画 5 本の局面を作る。出力: tools/rule_video/sevens-steps.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const newG = (seed) => C.newMatchNamed('sevens', '', String(seed), '0', 1, 'あなた');
const view = (h, seat = 0) => JSON.parse(C.viewJson(h, seat));
const SU = ['♠', '♥', '♦', '♣'];
const RK = (id) => ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][id % 13];
const cname = (id) => (id === 52 ? 'パス' : SU[Math.floor(id / 13)] + RK(id));
const rankOf = (id) => id % 13; // 0=2, 3=5, 4=6, 5=7, 6=8, 7=9, 12=A

function cpuMove(h) {
  const r = C.cpuChoose(h, 1, 100);
  return typeof r === 'number' ? r : JSON.parse(r).move;
}

let s1 = null, s2 = null, s3 = null, s4 = null, s5 = null;

for (let seed = 1; seed <= 400; seed++) {
  const h = newG(seed);
  const v0 = view(h, 0);

  // Step 1 & Step 2: Seat 0 starts (held ♦7)
  if (!s1 && v0.toMove === 0) {
    s1 = { rec: C.matchRecord(h), live: [], meta: { seed } };
  }

  // Step 2: Seat 0 starts, plays a 6 or 8 (adjacent to 7), then CPU 1..3 play, then Seat 0 plays a 5 or 9 extending an outer end!
  if (!s2 && v0.toMove === 0) {
    const startRec = C.matchRecord(h);
    const adj7 = v0.legal.filter((m) => m < 52 && (rankOf(m) === 4 || rankOf(m) === 6));
    if (adj7.length > 0) {
      const m0 = adj7[0];
      const live = [{ seat: 0, m: m0, card: cname(m0) }];
      C.playMove(h, m0);
      let ok = true;
      for (let k = 0; k < 3; k++) {
        const vk = view(h, 0);
        if (vk.toMove === 0 || vk.outcome) { ok = false; break; }
        const mc = cpuMove(h);
        live.push({ seat: vk.toMove, m: mc, card: cname(mc) });
        C.playMove(h, mc);
      }
      if (ok) {
        const vNext = view(h, 0);
        const ext = vNext.legal.filter((m) => m < 52 && (rankOf(m) === 3 || rankOf(m) === 7));
        if (vNext.toMove === 0 && ext.length > 0) {
          const m4 = ext[0];
          live.push({ seat: 0, m: m4, card: cname(m4) });
          s2 = { rec: startRec, live, meta: { seed, first: cname(m0), second: cname(m4) } };
        }
      }
    }
  }
  C.dropMatch(h);

  // Full simulation for Steps 3, 4, 5
  const h2 = newG(seed);
  for (let ply = 0; ply < 120; ply++) {
    const v = view(h2, 0);
    if (v.outcome) break;
    const t = v.board.tbl;
    const p = v.toMove;

    // Step 3: Seat 0 early/mid-game turn with pass[0]===0 and legal includes 52
    if (!s3 && p === 0 && ply >= 6 && ply <= 16 && t.pass[0] === 0 && v.legal.includes(52)) {
      const rec = C.matchRecord(h2);
      const hTest = C.restoreMatch(rec);
      C.playMove(hTest, 52);
      const vn = view(hTest, 0);
      const mc = cpuMove(hTest);
      C.dropMatch(hTest);
      if (vn.board.tbl.pass[0] === 1 && !vn.outcome) {
        s3 = { rec, live: [{ seat: 0, m: 52, card: 'パス' }, { seat: vn.toMove, m: mc, card: cname(mc) }], meta: { seed, ply } };
      }
    }

    // Step 4: Any player with pass[p] === 3 and >= 3 cards left passes a 4th time -> 失格!
    if (!s4 && t.pass[p] === 3 && t.n[p] >= 3 && v.legal.includes(52)) {
      const rec = C.matchRecord(h2);
      const hTest = C.restoreMatch(rec);
      C.playMove(hTest, 52);
      const vn = view(hTest, 0);
      C.dropMatch(hTest);
      if (vn.board.tbl.out[p]) {
        s4 = { rec, live: [{ seat: p, m: 52, card: 'パス(4回目失格)' }], meta: { seed, ply, seat: p, cardsSpilled: t.n[p] } };
      }
    }

    // Step 5: Seat 0 has 1 card left, nobody finished yet (1位!), and plays last card
    if (!s5 && p === 0 && t.n[0] === 1 && t.place.every((x) => x < 0)) {
      const playCard = v.legal.find((m) => m < 52);
      if (playCard != null) {
        const rec = C.matchRecord(h2);
        s5 = { rec, live: [{ seat: 0, m: playCard, card: cname(playCard) }], meta: { seed, ply, lastCard: cname(playCard) } };
      }
    }

    let m;
    if (!s4 && seed > 80 && p === 1 && v.legal.includes(52) && ply >= 4) {
      m = 52;
    } else {
      m = cpuMove(h2);
    }
    C.playMove(h2, m);
  }
  C.dropMatch(h2);
  if (s1 && s2 && s3 && s4 && s5) break;
}

if (!s1 || !s2 || !s3 || !s4 || !s5) {
  console.error('MISSING:', { s1: !!s1, s2: !!s2, s3: !!s3, s4: !!s4, s5: !!s5 });
  process.exit(1);
}

const out = { game: 'sevens', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5 } };
fs.writeFileSync(path.join(__dirname, 'sevens-steps.json'), JSON.stringify(out, null, 2));
console.log('sevens-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, v.meta])));
