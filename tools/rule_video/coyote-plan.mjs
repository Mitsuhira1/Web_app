// コヨーテのルール動画の局面(node tools/rule_video/coyote-plan.mjs → coyote-steps.json)。4 人・標準のルール。手: 0 = コヨーテ!、1〜 = 宣言する数
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs')), out = {};
const mk = (seed) => C.newMatchNamed('coyote', 'players=4', String(seed), '0', 2, 'あなた'), V = (h, s = 0) => JSON.parse(C.viewJson(h, s)).board;
const cards = (h) => { const a = V(h, 1).cards, b = V(h, 0).cards; return [a[0], b[1], b[2], b[3]]; }, num = (c) => c.kind === 'num', sum = (cs) => cs.reduce((q, c) => q + c.value, 0);
const find = (k, f) => { for (let seed = 1; seed < 90000; seed++) { const h = mk(seed), r = f(h, cards(h)); C.dropMatch(h); if (r) { out[k] = { seed: String(seed), ...r }; console.log(k, seed, JSON.stringify(r.note)); return; } } throw new Error(k); };
const play = (h, ms) => { for (const [s, m] of ms) { if (V(h).turn !== s) throw new Error('席 ' + s); C.playMove(h, m); } return V(h); };
const plain = (cs, lo, hi) => cs.every((c) => num(c) && c.value > 0) && sum(cs) >= lo && sum(cs) <= hi && new Set(cs.map((c) => c.value)).size === 4;
find(1, (h, cs) => (plain(cs, 14, 20) ? { prefix: [], show: [], note: cs.map((c) => c.short) } : null));
// 2: あなたが 5、次の人が 8、その次が 11
find(2, (h, cs) => (plain(cs, 16, 22) ? { prefix: [], show: [[0, 5], [1, 8], [2, 11]], note: cs.map((c) => c.short) } : null));
// 3: 4 番が合計を超える宣言 → あなたがコヨーテ → 4 番の負け
find(3, (h, cs) => { if (!plain(cs, 13, 18) || cs[0].value > 4) return null; const s = sum(cs), prefix = [[0, 6], [1, 9], [2, s - 1], [3, s + 4]], b = play(h, [...prefix, [0, 0]]); return b.lastRound && b.lastRound.loser === 3 ? { prefix, show: [[0, 0]], note: { cs: cs.map((c) => c.value), s, bid: s + 4 } } : null; });
// 4: 宣言は合計の中。あなたの札が大きかった → あなたの負け
find(4, (h, cs) => { if (!plain(cs, 18, 26) || cs[0].value !== 10) return null; const s = sum(cs), prefix = [[0, 5], [1, 8], [2, 11], [3, s - 3]], b = play(h, [...prefix, [0, 0]]); return s - 3 > 11 && b.lastRound && b.lastRound.loser === 0 ? { prefix, show: [[0, 0]], note: { cs: cs.map((c) => c.value), s, bid: s - 3 } } : null; });
// 5: ×2 の札
find(5, (h, cs) => { const d = cs.filter((c) => c.kind === 'double'); if (d.length !== 1 || cs[0].kind === 'double' || cs.some((c) => c.kind !== 'double' && !(num(c) && c.value > 0))) return null; const s = sum(cs); if (s < 8 || s > 13) return null; const prefix = [[0, 5], [1, 8], [2, s + 1], [3, 2 * s + 3]], b = play(h, [...prefix, [0, 0]]); return b.lastRound && b.lastRound.loser === 3 ? { prefix, show: [[0, 0]], note: { cs: cs.map((c) => c.short), s, bid: 2 * s + 3 } } : null; });
fs.writeFileSync(path.join(dir, 'coyote-steps.json'), JSON.stringify(out));
