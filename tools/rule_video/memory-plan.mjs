// 神経衰弱のルール動画の局面(node tools/rule_video/memory-plan.mjs → memory-steps.json)。2 人・26 枚。手 = めくる札の場所(0〜25。左上から右へ 7 枚ずつ)
// 6 本とも同じ配り方。あなた [9,12] 外れ → CPU [17,4] 外れ → あなた [11,17] ペア → あなた [1,20] 外れ → … → 残り 1 組・あなたの番・7 組対 5 組
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
const V = (h) => JSON.parse(C.viewJson(h, 0)), A = 9, B = 12, X = 17, Y = 4, X2 = 11, E = 1, F = 20;
const mk = (seed) => C.newMatchNamed('memory', 'cards=26', String(seed), '0', 2, 'あなた');
const deck = (seed) => { const d = []; for (let i = 0; i < 26; i++) { const h = mk(seed); C.playMove(h, i); d.push(V(h).board.zones[0].cards[i].t.slice(1)); C.dropMatch(h); } return d; };
let seed = 1, d; for (;; seed++) { d = deck(seed); if (d[X] === d[X2] && new Set([A, B, X, Y, E, F].map((i) => d[i])).size === 6 && [A, B, X, Y, E, F].every((i) => /^\d+$/.test(d[i]))) break; }
let r = 7; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (a) => a[Math.floor(rnd() * a.length)];
const head = [[0, A], [0, B], [1, X], [1, Y], [0, X2], [0, X], [0, E], [0, F]];
let all = null;
for (let n = 0; n < 20000 && !all; n++) {
  const left = new Set(d.keys()), seen = new Set([A, B, Y, E, F]), sc = [1, 0], mv = head.slice(); left.delete(X); left.delete(X2); let p = 1;
  while (left.size > 2 && mv.length < 60) {
    const un = [...left].filter((i) => !seen.has(i)), a = pick(un.length ? un : [...left]), m = [...left].find((i) => i !== a && d[i] === d[a]);
    const b = seen.has(m) && rnd() < .8 ? m : pick([...left].filter((i) => i !== a)); seen.add(a); seen.add(b); mv.push([p, a], [p, b]);
    if (b === m) { sc[p]++; left.delete(a); left.delete(b); } else p = 1 - p;
  }
  if (left.size === 2 && p === 0 && sc[0] === 7 && sc[1] === 5) all = { mv, last: [...left].reverse() };
}
if (!all) throw new Error('終わりの局面が見つからない');
const cut = (a, b) => ({ seed: String(seed), prefix: head.slice(0, a), show: head.slice(a, b), d });
const out = { 1: cut(0, 0), 2: cut(0, 2), 3: cut(1, 4), 4: cut(4, 6), 5: cut(6, 8), 6: { seed: String(seed), prefix: all.mv, show: all.last.map((i) => [0, i]), d } };
const h = mk(seed); for (const [p, m] of [...all.mv, ...out[6].show]) { if (V(h).toMove !== p || !C.playMove(h, m)) throw new Error('手順が合わない'); } // 規則で通るか
console.log('seed', seed, '札', d.join(' '), '\n手', all.mv.length, '終わり', V(h).board.scores.map((s) => s.v).join(' 対 '));
fs.writeFileSync(path.join(dir, 'memory-steps.json'), JSON.stringify(out));
