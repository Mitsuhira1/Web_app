// 人生すごろくのルール動画(7 本)の局面を探す(node tools/rule_video/life-plan.mjs → life-steps.json)。
// 4 人・標準ルール。各ステップの直前の状態を matchRecord(rec) として保存し、アプリ本体の restoreMatch で再現する。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
const { TILES, JOBS, HOUSES } = await import(path.join(dir, '../../web/pc-firebase/core/games/life-data.mjs'));

const mk = (s) => C.newMatchNamed('life', 'players=4', String(s), '0', 1, 'あなた');
const V = (h) => JSON.parse(C.viewJson(h, 0));
const out = {};

// 1 手進めて戻す代わりに、コピーしたハンドルで先読みする
function peek(rec, moves) {
  const h = C.restoreMatch(rec);
  const vs = [];
  for (const m of moves) {
    const v0 = V(h);
    if (!v0.legal.includes(m)) { C.dropMatch(h); return null; }
    C.playMove(h, m);
    vs.push(V(h));
  }
  const lastRec = C.matchRecord(h);
  C.dropMatch(h);
  return { vs, rec: lastRec };
}

// ------------------------------------------------------------ Step 2: 開始直後(すぐ働く道 → 就職)
for (let s = 1; s < 500 && !out[2]; s++) {
  const h = mk(s);
  const rec0 = C.matchRecord(h);
  const res = peek(rec0, [100, 0]); // すぐ働く道 → 回す(必ずマス1「就職」で止まる)
  C.dropMatch(h);
  if (!res) continue;
  const vJob = res.vs[1], bJob = vJob.board;
  if (!bJob.ask || bJob.ask.t !== 'job') continue;
  // 選択肢に分かりやすい職業(パン職人0 / 大工1 / 美容師4 など)が含まれる seed
  const opts = bJob.ask.opts;
  if (opts.includes(0) && opts.includes(4)) {
    const pickIdx = opts.indexOf(0);
    const spinEv = bJob.ev.find((e) => e.e === 'spin');
    if (spinEv && spinEv.n >= 3 && spinEv.n <= 6) {
      out[2] = {
        seed: String(s), rec: rec0,
        show: [[0, 100], [0, 0], [0, 100 + pickIdx]],
        note: { spin: spinEv.n, jobs: opts.map((j) => JOBS[j].name), pick: JOBS[opts[pickIdx]].name, pickIdx },
      };
    }
  }
}

// ------------------------------------------------------------ 全対局シミュレーションで Step 1, 3, 4, 5, 6, 7 を探す
for (let s = 1; s < 5000 && !(out[1] && out[3] && out[4] && out[5] && out[6] && out[7]); s++) {
  const h = mk(s);
  let v = V(h);
  let guard = 0;

  while (v.toMove >= 0 && guard++ < 500) {
    const b = v.board, me = b.players[0], turn = v.toMove;
    const rec = C.matchRecord(h);

    // ---- Step 1: 序盤、自分がマス1(就職済み)で回すと3が出てマス4(+80 皆勤賞)に止まる
    if (!out[1] && turn === 0 && !b.ask && me.pos === 1 && me.job >= 0 && me.loans === 0 && b.players.every((p) => p.pos <= 10)) {
      const p1 = peek(rec, [0]);
      if (p1) {
        const ev = p1.vs[0].board.ev;
        const sp = ev.find((e) => e.e === 'spin');
        const hasPerk = ev.some((e) => e.e === 'perk');
        if (sp && sp.n === 3 && p1.vs[0].board.players[0].pos === 4 && !hasPerk) {
          out[1] = {
            seed: String(s), rec,
            show: [[0, 0]],
            note: { pos: me.pos, spin: sp.n, to: 4, job: JOBS[me.job].name, money: me.money },
          };
        }
      }
    }

    // ---- Step 3: 給料日(マス15)を通過し、さらに出た数が余って紺色マス21(結婚・STOP)で止まる
    if (!out[3] && turn === 0 && !b.ask && (me.pos === 4 || me.pos === 5) && me.job >= 0 && me.loans === 0 && me.cards.length === 0) {
      const p3 = peek(rec, [0]);
      if (p3) {
        const ev = p3.vs[0].board.ev;
        const sp = ev.find((e) => e.e === 'spin');
        const hasPay = ev.some((e) => e.e === 'payday');
        const hasPerk = ev.some((e) => e.e === 'perk');
        const distToWed = 21 - 15 + (6 - me.pos); // pos 5 -> 15(1),16..21(7); pos 4 -> 5(1),15(2)..21(8)
        if (sp && sp.n >= distToWed + 2 && hasPay && p3.vs[0].board.players[0].pos === 21 && !hasPerk) {
          out[3] = {
            seed: String(s), rec,
            show: [[0, 0]],
            note: { pos: me.pos, spin: sp.n, dist: distToWed, money: me.money, job: JOBS[me.job].name },
          };
        }
      }
    }

    // ---- Step 4: 自分がマス21(結婚)で ask='wedding' → 結婚する(100) → 次の CPU2(席1)がルーレットで赤ちゃん(マス23)に止まる
    if (!out[4] && turn === 0 && b.ask && b.ask.t === 'wedding' && me.money % 10 === 0 && b.players[1].pos >= 16 && b.players[1].pos <= 22 && !b.players[1].finish) {
      const p4 = peek(rec, [100, 0]);
      if (p4) {
        const vAfterWed = p4.vs[0], vAfterCpu = p4.vs[1];
        const hasPerk1 = vAfterWed.board.ev.some((e) => e.e === 'perk');
        const hasPerk2 = vAfterCpu.board.ev.some((e) => e.e === 'perk');
        const cpuEv = vAfterCpu.board.ev;
        const cpuSp = cpuEv.find((e) => e.e === 'spin');
        const cpuChild = cpuEv.find((e) => e.e === 'child');
        if (vAfterWed.toMove === 1 && !vAfterWed.board.ask && cpuChild && vAfterCpu.board.players[1].pos === 23 && !hasPerk1 && !hasPerk2) {
          out[4] = {
            seed: String(s), rec,
            show: [[0, 100], [1, 0]],
            note: { myMoney: me.money, cpu1Pos: b.players[1].pos, cpu1Spin: cpuSp && cpuSp.n, cpu1To: 23 },
          };
        }
      }
    }

    // ---- Step 5: 自分がマス28(わが家)で ask='house'。CPUが既に1軒以上買っていて、借用書1枚で買える家がある
    if (!out[5] && turn === 0 && b.ask && b.ask.t === 'house' && me.house < 0 && me.loans === 0 && JOBS[me.job]?.perk?.k !== 'disc') {
      const soldCount = b.players.filter((p) => p.house >= 0).length;
      if (soldCount >= 1 && soldCount <= 2) {
        // 借用書1枚で買える空きの家(値段が me.money + 100〜450 くらい)を探す
        const cand = HOUSES.findIndex((h2, idx) =>
          !b.players.some((p) => p.house === idx) && h2.price > me.money && h2.price <= me.money + 450 && h2.price >= 1000
        );
        if (cand >= 0) {
          const p5 = peek(rec, [100 + cand]);
          if (p5 && p5.vs[0].board.players[0].loans === 1 && !p5.vs[0].board.ev.some((e) => e.e === 'perk')) {
            out[5] = {
              seed: String(s), rec,
              show: [[0, 100 + cand]],
              note: { money: me.money, sold: b.players.map((p, i) => p.house >= 0 ? [i, HOUSES[p.house].name] : null).filter(Boolean), buy: HOUSES[cand].name, buyIdx: cand, price: HOUSES[cand].price },
            };
          }
        }
      }
    }

    // ---- Step 6: 自分の番で「好きな数」(カード0)＋他カード1〜2枚を持ち、2マス先に+700(自伝61)がある
    if (!out[6] && turn === 0 && !b.ask && me.cards.includes(0) && me.cards.length >= 2 && me.cards.length <= 3) {
      if (me.pos === 59) {
        const p6 = peek(rec, [10, 22]);
        if (p6 && p6.vs[1].board.players[0].pos === 61 && !p6.vs[1].board.ev.some((e) => e.e === 'perk')) {
          out[6] = {
            seed: String(s), rec,
            show: [[0, 10], [0, 22]],
            note: { pos: me.pos, cards: me.cards, pick: 2, to: 61, title: TILES[61].title },
          };
        }
      }
    }

    // ---- Step 7: CPU 3人が既にゴール済み、自分がゴール直前(マス61〜65)で次のスピンでゴール＆決算になり自分が1位！
    if (!out[7] && turn === 0 && !b.ask && me.pos >= 61 && me.pos <= 65 && b.players.slice(1).every((p) => p.finish > 0)) {
      const p7 = peek(rec, [0]);
      if (p7) {
        const b7 = p7.vs[0].board;
        if (b7.done && b7.final) {
          const myF = b7.final.find((f) => f.i === 0);
          const hasHouse = b7.players[0].house >= 0;
          const hasKids = b7.players[0].kids >= 1;
          const hasMem = b7.players[0].mem.length >= 2 && b7.players[0].mem.length <= 5;
          const anyLoan = b7.players.some((p) => p.loans >= 1);
          const allFewMem = b7.players.every((p) => p.mem.length <= 5);
          if (myF && myF.rank === 1 && hasHouse && hasKids && hasMem && allFewMem && (anyLoan || s > 2500)) {
            const sp = b7.ev.find((e) => e.e === 'spin');
            out[7] = {
              seed: String(s), rec,
              show: [[0, 0]],
              note: { pos: me.pos, spin: sp && sp.n, anyLoan, final: b7.final.map((f) => ({ i: f.i, r: f.rank, tot: f.total, h: f.house, k: f.kids, m: f.mem, l: f.loans })) },
            };
          }
        }
      }
    }

    // 次の手を決める（席0もルール通りに自然に進行させる。Step 1/3/4/5/6/7 の条件が出やすいよう少し誘導）
    let m;
    if (turn === 0) {
      if (b.ask && b.ask.t === 'road1') m = (s % 2 === 0 ? 100 : 101); // すぐ働く道と大学を半々
      else if (b.ask && b.ask.t === 'wedding') m = 100; // 結婚する
      else if (!b.ask && me.cards.includes(0) && !out[6] && me.pos < 59) m = 0; // 好きな数カードを温存
      else m = C.cpuChoose(h, 0, 1);
    } else {
      m = C.cpuChoose(h, turn, 1);
    }
    C.playMove(h, m);
    v = V(h);
  }
  C.dropMatch(h);
}

for (let k = 1; k <= 7; k++) {
  if (!out[k]) console.log('MISSING step', k);
  else console.log('step', k, 'seed=' + out[k].seed, 'show=' + JSON.stringify(out[k].show), JSON.stringify(out[k].note));
}
if (Object.keys(out).length === 7) {
  fs.writeFileSync(path.join(dir, 'life-steps.json'), JSON.stringify(out));
  console.log('Saved life-steps.json');
}
