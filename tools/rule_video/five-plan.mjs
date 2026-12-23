// コヨーテ・スカル・バトルシップ・6ニムト・インカの黄金の、ルールの動画の台本の手を作る。規則どおりに打てるか確かめて five-steps.json に書く。
// 使い方: node tools/rule_video/five-plan.mjs
// 手は「見せない手(pre)」と「見せる手(plays)」。席 0 があなた、ほかは CPU。at は、見せる手の前の盤(アプリで開いた時に同じ盤かを比べる)
import * as core from '../../web/pc-firebase/core/asobi-pc-core.mjs';
import fs from 'node:fs';

const cy = ['coyote', 'lives=3;moveSeconds=0;players=4;specialCards=on;timeoutRule=move'];
const sk = ['skull', 'moveSeconds=0;players=4;targetPoints=2;timeoutRule=move'];
const t6 = ['take6', 'endMode=single;moveSeconds=0;players=4;professional=off;timeoutRule=move'];
const ig = ['incangold', 'artifacts=on;moveSeconds=0;players=4;timeoutRule=move'];
const bs = ['battleship', 'chain=off;moveSeconds=0;noAdjacent=off;salvo=off;timeoutRule=move'];

// スカル: 花を置く = 100、ドクロを置く = 101、宣言 = 枚数、パス = 0、めくる = 200 + 席、花を捨てる = 300
const F = 100, D = 101, put2 = [F, F, F, F, F, F, F, F], bid3 = [3, 0, 0, 0];
// 6ニムト(seed 579): 1 ターン分 = あなた・CPU 2・CPU 3・CPU 4 の順。列を選ぶ手は 0〜3
const T = [[49, 90, 23, 81], [16, 64, 12, 6], [68, 97, 58, 28], [75, 102, 72, 66], [33, 31, 38, 21], [77, 99, 84, 78], [40, 55, 82, 65], [70, 69, 93, 98], [1, 80, 86, 2, 1], [63, 95, 32, 41]];
const upTo = (n) => T.slice(0, n).flat();
// インカ(seed 1): 道は 5・4・遺物・15・3・炎・落石・2、次も炎。進む = 1、帰る = 0
const on = (n) => Array(n * 4).fill(1);
// バトルシップ: 置く = 艦 × 1000 + 向き(縦 100) + マス(行 × 10 + 列)、撃つ = マス
const MY = [11, 1127, 2052, 3161, 4085], FOE = [2, 1140, 2125, 3097, 4068], place = [...MY, ...FOE];
const zip = (a, b) => a.flatMap((x, i) => (b[i] == null ? [x] : [x, b[i]]));

const STEPS = {
  coyote: {
    1: [cy, 22, [], []],
    2: [cy, 22, [], [3, 7, 10, 12, 13]],
    3: [cy, 22, [3, 7, 10], [20, 0]],
    4: [cy, 22, [3, 7, 10], [13, 0]],
    5: [cy, 71, [5, 9, 16], [24, 0]],
  },
  skull: {
    1: [sk, 5, [], [F, F, F, F]],
    2: [sk, 5, [F, F, F, F], [F, F, F, F, ...bid3]],
    3: [sk, 5, [...put2, ...bid3], [200, 200, 201]],
    4: [sk, 5, [D, F, F, F, F, F, F, F, 2, 0, 0, 0], [200, 200, 300]],
    5: [sk, 5, [...put2, ...bid3, 200, 200, 201, ...put2, ...bid3], [200, 200, 203]],
  },
  take6: {
    1: [t6, 579, [], []],
    2: [t6, 579, [], T[0]],
    3: [t6, 579, upTo(2), T[2]],
    4: [t6, 579, upTo(3), T[3]],
    5: [t6, 579, upTo(8), T[8]],
    6: [t6, 579, upTo(9), T[9]],
  },
  incangold: {
    1: [ig, 1, [], on(1)],
    2: [ig, 1, on(2), on(1)],
    3: [ig, 1, on(1), [0, 1, 1, 1]],
    4: [ig, 1, on(7), on(1)],
    5: [ig, 1, on(2), [0, 1, 1, 1]],
  },
  battleship: {
    1: [bs, 1, [...place, ...zip([55, 23, 68, 69], [36, 44, 27, 92])], []],
    2: [bs, 1, [], place],
    3: [bs, 1, place, [55, 36, 68]],
    4: [bs, 1, [...place, 55, 36, 68, 44], [69]],
    5: [bs, 1, [...place, ...zip([55, 23, 68, 69, 87, 97, 98, 99, 3, 2, 4, 5, 6, 40, 50, 60, 70, 25, 35], [36, 44, 27, 17, 37, 47, 57, 92, 86, 85, 84, 33, 62, 8, 90, 5, 66, 93, 14])], [45]],
  },
};
const out = {};
for (const [id, L] of Object.entries(STEPS)) {
  out[id] = {};
  for (const [n, [[game, opts], seed, pre, plays]] of Object.entries(L)) {
    const h = core.newMatch(game, opts, String(seed), '0', 'normal'), who = [];
    const st = (s = 0) => JSON.parse(core.viewJson(h, s));
    const go = (m) => { const s = st().toMove, v = st(s); if (!v.legal.includes(m)) throw new Error(`${id} ${n}: 席 ${s} は ${m} を打てない(${v.legal.slice(0, 20)})`); core.playMove(h, m); return s === 0; };
    pre.forEach((m) => who.push(go(m)));
    const at = JSON.stringify(st().board), mine = plays.map((m) => go(m)), v = st();
    out[id][n] = { opts, seed: String(seed), prefix: pre, who, cpu: plays.filter((_, k) => !mine[k]), human: plays.filter((_, k) => mine[k]), at };
    console.log(id, n, `見せない ${pre.length} 手・見せる ${plays.length} 手`, 'あなた:', out[id][n].human.join(' '), v.outcome ? '終わり ' + JSON.stringify(v.outcome) : '', id === 'incangold' ? JSON.stringify([v.board.pathCards.length, v.board.tentGems, v.board.roundGems, v.board.pathGems, v.board.lastStep && v.board.lastStep.busted]) : id === 'take6' ? JSON.stringify([v.board.rows, v.board.totalScores]) : id === 'coyote' ? JSON.stringify([v.board.lives, v.board.turn, v.board.lastRound && v.board.lastRound.finalTotal]) : id === 'skull' ? JSON.stringify([v.board.phase, v.board.turn, v.board.points, v.board.totalCards]) : '');
    core.dropMatch(h);
  }
}
fs.writeFileSync(new URL('./five-steps.json', import.meta.url), JSON.stringify(out));
