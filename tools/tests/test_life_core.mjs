// 人生すごろくの規則の試験: 最後まで終わるか・同じ手から同じ局面になるか・決算の計算・1 人 1 つの物が重ならないか
import assert from 'node:assert/strict';
import { LIFE_SPEC } from '../../web/pc-firebase/core/games/life.mjs';

const opts = (n) => ({ it: (key, def) => (key === 'players' ? n : def), jt: (key, def) => def });
const makeRng = (seed) => { let a = seed >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; };
let games = 0, moves = 0;
for (const n of [2, 3, 4, 5, 6]) for (let g = 0; g < 60; g++) {
  const R = LIFE_SPEC.makeRules(opts(n)), seed = n * 1000 + g, pick = makeRng(seed + 7);
  const play = (list) => { const rng = makeRng(seed); let s = R.initial(rng), k = 0; const out = [];
    while (!R.outcome(s)) {
      const L = R.legalMoves(s); assert.ok(L.length, '打てる手が無い'); assert.equal(new Set(L).size, L.length, '同じ手が 2 つある');
      const m = list ? list[k] : L[Math.floor(pick() * L.length)]; assert.ok(R.isLegal(s, m)); assert.ok(!R.isLegal(s, 9999));
      const before = JSON.stringify(s), t = R.play(s, m); assert.equal(JSON.stringify(s), before, '前の局面が書きかわった'); s = t; out.push(m); assert.ok(++k < 3000, '終わらない');
      const on = (key) => s.players.map((p) => p[key]).filter((v) => v != null && v >= 0); for (const key of ['job', 'house']) { const v = on(key); assert.equal(new Set(v).size, v.length, `${key} が重なった`); }
      for (const p of s.players) assert.ok(Number.isFinite(p.money) && p.money >= 0 && p.loans >= 0, 'お金がおかしい');
    } return [s, out]; };
  const [a, list] = play(null), [b] = play(list); assert.equal(JSON.stringify(a), JSON.stringify(b), '同じ手なのに局面がちがう');
  for (const x of a.final) assert.equal(x.total, x.cash + x.house + x.kids + x.mem - Math.abs(x.loans), '決算の合計');
  const best = Math.max(...a.final.map((x) => x.total)); const o = a.final.slice().sort((x, y) => x.rank - y.rank); assert.equal(o[0].total, best, '1 位'); assert.equal(o[0].i, a.winner);
  for (let k = 1; k < o.length; k++) { const x = o[k - 1], y = o[k]; assert.equal(y.rank, x.rank + 1); assert.ok(x.total > y.total || (x.total === y.total && a.players[x.i].finish < a.players[y.i].finish), '同じ額なら先にゴールした人が上'); }
  games++; moves += list.length;
}
console.log(`OK: 人生すごろく ${games} 局・${moves} 手`);
