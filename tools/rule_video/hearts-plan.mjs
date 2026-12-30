// ハーツ(新カード机)のルール動画 6 本の局面を作る。出力: tools/rule_video/hearts-steps.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as C from '../../web/pc-firebase/core/asobi-pc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUIT = (id) => Math.floor(id / 13); // 0=♠ 1=♥ 2=♦ 3=♣
const RANK = (id) => (id % 13) + 1;
const RV = (id) => (RANK(id) === 1 ? 14 : RANK(id));
const SPADE_Q = 11;
const CLUB2 = 40;

const newG = (seed) => C.newMatchNamed('hearts', '', String(seed), '0', 1, 'あなた');
const view = (h, seat = 0) => JSON.parse(C.viewJson(h, seat));
const cardStr = (id) => ['♠', '♥', '♦', '♣'][SUIT(id)] + (['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][RANK(id)]);

function cpuMove(h) {
  const r = C.cpuChoose(h, 1, 100);
  if (typeof r === 'number') return r;
  return JSON.parse(r).move;
}

// 1 局シミュレーションして局面イベントを探す
function simRound(seed, customPass0 = null) {
  const h = newG(seed);
  const events = {
    seed,
    initHand0: view(h, 0).board.myHand.map((c) => c.id),
    passStartRec: C.matchRecord(h),
    passLive: [],
    trick1Rec: null,
    trick1Live: [],
    sqRec: null,
    sqLive: null,
    hbRec: null,
    hbLive: null,
    endRec: null,
    endLive: null,
  };

  // Pass phase
  while (true) {
    const v = view(h, 0);
    if (v.board.phase !== 'pass') break;
    const p = v.toMove;
    let m;
    if (p === 0 && customPass0) {
      const picks = v.board.myPassPicks;
      m = picks.length < 3 ? customPass0[picks.length] : 52;
    } else {
      m = cpuMove(h);
    }
    events.passLive.push({ seat: p, m });
    C.playMove(h, m);
  }

  // Trick 1 start
  events.trick1Rec = C.matchRecord(h);
  events.trick1Hand0 = view(h, 0).board.myHand.map((c) => c.id);
  events.trick1Starter = view(h, 0).toMove;

  // Play all 13 tricks of round 1
  for (let t = 1; t <= 13; t++) {
    const vStart = view(h, 0);
    if (vStart.board.roundNo !== 1 || vStart.board.phase !== 'play') break;
    const tRec = C.matchRecord(h);
    const brokenBefore = vStart.board.broken;
    const ptsBefore = vStart.board.roundPts.slice();
    const live = [];
    let sqBy = -1;
    let heartPlayed = false;
    for (let k = 0; k < 4; k++) {
      const vt = view(h, 0);
      const p = vt.toMove;
      // If we want a clean SPADE_Q dump by seat 0, check if seat 0 can legally dump SPADE_Q when not winning
      let m = cpuMove(h);
      if (p === 0 && t > 1 && vt.legal.includes(SPADE_Q)) {
        const leadSuit = vt.board.trick.length ? SUIT(vt.board.trick[0].card.id) : -1;
        const someoneHigherSpade = vt.board.trick.some((x) => SUIT(x.card.id) === 0 && RV(x.card.id) > 12);
        if ((leadSuit >= 0 && leadSuit !== 0) || someoneHigherSpade) m = SPADE_Q;
      }
      if (m === SPADE_Q) sqBy = p;
      if (SUIT(m) === 1) heartPlayed = true;
      live.push({ seat: p, m, card: cardStr(m) });
      C.playMove(h, m);
    }
    const vAfter = view(h, 0);
    const ptsAfter = vAfter.board.roundNo === 1 ? vAfter.board.roundPts : vAfter.board.totalScores;
    const delta = ptsAfter.map((x, i) => x - ptsBefore[i]);

    if (t === 1) {
      events.trick1Live = live;
      events.trick1Delta = delta;
    }

    // ♠Q 13点トリック: 誰かが ♠Q を出して CPU(1..3) がちょうど 13 点取る
    if (!events.sqRec && t > 1 && sqBy >= 0) {
      const taker = delta.findIndex((d) => d >= 13);
      if (taker >= 1 && delta[taker] === 13) {
        events.sqRec = tRec;
        events.sqLive = live;
        events.sqMeta = { trickNo: t, sqBy, taker, delta };
      }
    }

    // ハートブレイク + 次のトリック先頭がハート出し
    if (!events.hbRec && !brokenBefore && heartPlayed && vAfter.board.roundNo === 1 && vAfter.board.broken) {
      const taker = delta.findIndex((d) => d >= 1 && d <= 4);
      if (taker >= 0 && t < 13) {
        // Peek next trick's first lead: can the leader lead a heart?
        const vNextLead = view(h, vAfter.toMove);
        const heartLeads = vNextLead.legal.filter((c) => SUIT(c) === 1);
        if (heartLeads.length > 0) {
          const nextLeadM = heartLeads[0];
          events.hbRec = tRec;
          events.hbLive = [...live, { seat: vAfter.toMove, m: nextLeadM, card: cardStr(nextLeadM), isNextLead: true }];
          events.hbMeta = { trickNo: t, taker, delta, nextLeader: vAfter.toMove, nextLeadCard: cardStr(nextLeadM) };
        }
      }
    }

    // ラウンド終了 (Trick 13): あなたが 0〜4 点で最下位(いちばん少ない点)かつシュートザムーン無し
    if (t === 13 && vAfter.board.roundNo === 2) {
      const tot = vAfter.board.totalScores;
      const sum = tot.reduce((a, b) => a + b, 0);
      if (sum === 26 && tot[0] <= 4 && tot[0] === Math.min(...tot)) {
        events.endRec = tRec;
        events.endLive = live;
        events.endMeta = { totalScores: tot };
      }
    }
  }

  C.dropMatch(h);
  return events;
}

let s1 = null, s2 = null, s3 = null, s4 = null, s5 = null, s6 = null;

for (let seed = 1; seed <= 300; seed++) {
  // Check if initial hand 0 has ♠Q + at least 2 high hearts or high cards for Step 2
  const h0 = newG(seed);
  const hand0 = view(h0, 0).board.myHand.map((c) => c.id);
  C.dropMatch(h0);
  let customPass = null;
  if (!s2 && hand0.includes(SPADE_Q)) {
    const highHearts = hand0.filter((c) => SUIT(c) === 1 && RV(c) >= 11).sort((a, b) => RV(b) - RV(a));
    if (highHearts.length >= 2) customPass = [SPADE_Q, highHearts[0], highHearts[1]];
  }

  const ev = simRound(seed, customPass);

  if (!s1 && ev.trick1Hand0.includes(SPADE_Q) && ev.trick1Hand0.filter((c) => SUIT(c) === 1).length >= 3) {
    s1 = { rec: ev.trick1Rec, live: [], meta: { seed, hearts: ev.trick1Hand0.filter((c) => SUIT(c) === 1), sq: SPADE_Q } };
  }
  if (!s2 && customPass) {
    s2 = { rec: ev.passStartRec, live: ev.passLive, meta: { seed, passCards: customPass, passNames: customPass.map(cardStr) } };
  }
  if (!s3 && ev.trick1Starter === 0 && ev.trick1Delta.every((d) => d === 0)) {
    s3 = { rec: ev.trick1Rec, live: ev.trick1Live, meta: { seed, starter: 0 } };
  }
  if (!s4 && ev.sqRec && ev.sqMeta.sqBy === 0) {
    s4 = { rec: ev.sqRec, live: ev.sqLive, meta: { seed, ...ev.sqMeta } };
  }
  if (!s5 && ev.hbRec) {
    s5 = { rec: ev.hbRec, live: ev.hbLive, meta: { seed, ...ev.hbMeta } };
  }
  if (!s6 && ev.endRec) {
    s6 = { rec: ev.endRec, live: ev.endLive, meta: { seed, ...ev.endMeta } };
  }
  if (s1 && s2 && s3 && s4 && s5 && s6) break;
}

if (!s1 || !s2 || !s3 || !s4 || !s5 || !s6) {
  console.error('MISSING:', { s1: !!s1, s2: !!s2, s3: !!s3, s4: !!s4, s5: !!s5, s6: !!s6 });
  process.exit(1);
}

const out = { game: 'hearts', steps: { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6 } };
fs.writeFileSync(path.join(__dirname, 'hearts-steps.json'), JSON.stringify(out, null, 2));
console.log('hearts-steps.json OK:', Object.fromEntries(Object.entries(out.steps).map(([k, v]) => [k, v.meta])));
