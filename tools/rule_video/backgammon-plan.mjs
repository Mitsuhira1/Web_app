// バックギャモン(3D 盤面)のルール動画(5 本)の局面を探す(node tools/rule_video/backgammon-plan.mjs → backgammon-steps.json)。
// 0 = サイコロを振る、1000 + from*10 + die (from=0..23, 24=バー)。白(先手=0)=あなた、黒(後手=1)=CPU。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
const mk = (s) => C.newMatchNamed('backgammon', '', String(s), '0', 1, 'あなた');
const V = (h) => JSON.parse(C.viewJson(h, 0));
const dec = (m) => ({ from: Math.floor((m - 1000) / 10), die: (m - 1000) % 10 });
const destW = (from, die) => (from === 24 ? 24 - die : from - die);

const out = {};

// Step 1: 初期盤面
{
  const h = mk(1);
  out[1] = { seed: '1', rec: C.matchRecord(h), show: [], note: { desc: 'init' } };
  C.dropMatch(h);
}

// Step 2: サイコロを振って進める(初手: ゾロ目以外で分かりやすい2手。例: 異なる2つの駒を大きく動かす)
for (let s = 1; s <= 30 && !out[2]; s++) {
  const h = mk(s);
  const rec = C.matchRecord(h);
  C.playMove(h, 0); // roll
  const v1 = V(h);
  const d = v1.board.dice;
  if (d.length === 2 && d[0] !== d[1]) {
    // 1手目: 12(13ポイント)や7(8ポイント)など白の多い所から大きく動く手
    const m1 = v1.legal.find((m) => {
      const { from, die } = dec(m);
      return from === 12 && die >= 3 && v1.board.points[destW(from, die)] >= 0;
    });
    if (m1 != null) {
      C.playMove(h, m1);
      const v2 = V(h);
      const m2 = v2.legal.find((m) => {
        const { from, die } = dec(m);
        return from !== dec(m1).from && from !== destW(dec(m1).from, dec(m1).die) && from === 7 && die >= 2 && v2.board.points[destW(from, die)] >= 0;
      }) || v2.legal.find((m) => {
        const { from } = dec(m);
        return from !== destW(dec(m1).from, dec(m1).die);
      });
      if (m2 != null) {
        const a = dec(m1), b = dec(m2);
        out[2] = {
          seed: String(s),
          rec,
          show: [[0, 0], [0, m1], [0, m2]],
          note: {
            dice: d,
            m1: { m: m1, from: a.from, to: destW(a.from, a.die), die: a.die },
            m2: { m: m2, from: b.from, to: destW(b.from, b.die), die: b.die },
          },
        };
      }
    }
  }
  C.dropMatch(h);
}

// Step 3 (ヒット & ブロック), Step 4 (バーから戻す), Step 5 (盤の外へ上げて勝ち)
for (let s = 1; s <= 120 && !(out[3] && out[4] && out[5]); s++) {
  const h = mk(s);
  let v = V(h);
  let guard = 0;
  while (v.toMove >= 0 && guard++ < 400) {
    if (v.toMove === 0 && v.legal.length === 1 && v.legal[0] === 0) {
      const recBeforeRoll = C.matchRecord(h);
      const ptsBefore = v.board.points.slice();
      const barBefore = v.board.bar.slice();
      const offBefore = v.board.off.slice();

      // 試すために今の局面を実際に振る
      C.playMove(h, 0);
      const v1 = V(h);
      if (v1.toMove === 0 && v1.board.dice.length === 2 && v1.board.dice[0] !== v1.board.dice[1]) {
        const dice = v1.board.dice.slice();

        // Step 3: 白バーなし、黒のブロック(<= -2)があり、1手目で黒のブロット(-1)をヒットできる手
        if (!out[3] && barBefore[0] === 0 && v.moves >= 6 && v.moves <= 70) {
          const hitMove = v1.legal.find((m) => {
            const { from, die } = dec(m);
            const to = destW(from, die);
            return from < 24 && to >= 0 && ptsBefore[to] === -1;
          });
          // 白の動く駒の近くにある黒ブロック(>=2個)を探す
          if (hitMove != null) {
            const hm = dec(hitMove);
            const hitTo = destW(hm.from, hm.die);
            const blockPt = ptsBefore.findIndex((x, i) => x <= -2 && i >= 6 && i <= 18);
            if (blockPt >= 0) {
              // 2手目も存在するか確認(別ハンドルで試す)
              const hTry = C.restoreMatch(recBeforeRoll);
              C.playMove(hTry, 0);
              C.playMove(hTry, hitMove);
              const v2 = V(hTry);
              const m2 = v2.toMove === 0 && v2.legal.length ? v2.legal[0] : null;
              C.dropMatch(hTry);
              if (m2 != null) {
                const a2 = dec(m2);
                out[3] = {
                  seed: String(s),
                  rec: recBeforeRoll,
                  show: [[0, 0], [0, hitMove], [0, m2]],
                  note: {
                    dice,
                    blockPt,
                    hit: { m: hitMove, from: hm.from, to: hitTo, die: hm.die },
                    m2: { m: m2, from: a2.from, to: destW(a2.from, a2.die), die: a2.die },
                  },
                };
              }
            }
          }
        }

        // Step 4: 白がバーに1個いる状態から振って復帰でき、さらに2手目も動かせる
        if (!out[4] && barBefore[0] === 1) {
          const enterMove = v1.legal.find((m) => dec(m).from === 24);
          if (enterMove != null) {
            const hTry = C.restoreMatch(recBeforeRoll);
            C.playMove(hTry, 0);
            C.playMove(hTry, enterMove);
            const v2 = V(hTry);
            const m2 = v2.toMove === 0 && v2.legal.length ? v2.legal[0] : null;
            C.dropMatch(hTry);
            if (m2 != null) {
              const em = dec(enterMove), a2 = dec(m2);
              out[4] = {
                seed: String(s),
                rec: recBeforeRoll,
                show: [[0, 0], [0, enterMove], [0, m2]],
                note: {
                  dice,
                  enter: { m: enterMove, from: 24, to: destW(24, em.die), die: em.die },
                  m2: { m: m2, from: a2.from, to: destW(a2.from, a2.die), die: a2.die },
                },
              };
            }
          }
        }

        // Step 5: 白の残り駒が2個(off[0] === 13)で、この1ターンで2個とも上げて勝ちになる局面!
        if (!out[5] && offBefore[0] === 13 && barBefore[0] === 0) {
          const bear1 = v1.legal.find((m) => {
            const { from, die } = dec(m);
            return destW(from, die) < 0;
          });
          if (bear1 != null) {
            const hTry = C.restoreMatch(recBeforeRoll);
            C.playMove(hTry, 0);
            C.playMove(hTry, bear1);
            const v2 = V(hTry);
            const bear2 = v2.toMove === 0 ? v2.legal.find((m) => destW(dec(m).from, dec(m).die) < 0) : null;
            if (bear2 != null) {
              C.playMove(hTry, bear2);
              const v3 = V(hTry);
              if (v3.outcome && v3.outcome.winner === 0) {
                const b1 = dec(bear1), b2 = dec(bear2);
                out[5] = {
                  seed: String(s),
                  rec: recBeforeRoll,
                  show: [[0, 0], [0, bear1], [0, bear2]],
                  note: {
                    dice,
                    bear1: { m: bear1, from: b1.from, die: b1.die },
                    bear2: { m: bear2, from: b2.from, die: b2.die },
                    outcome: v3.outcome,
                    oppOff: offBefore[1],
                  },
                };
              }
            }
            C.dropMatch(hTry);
          }
        }
      }
      v = v1;
      continue;
    }
    const m = C.cpuChoose(h, 30);
    C.playMove(h, m);
    v = V(h);
  }
  C.dropMatch(h);
}

for (let i = 1; i <= 5; i++) {
  if (!out[i]) throw new Error('step ' + i + ' が見つかりません');
}
fs.writeFileSync(path.join(dir, 'backgammon-steps.json'), JSON.stringify(out, null, 2));
for (let i = 1; i <= 5; i++) console.log(`step${i}: seed=${out[i].seed}`, JSON.stringify(out[i].note));
