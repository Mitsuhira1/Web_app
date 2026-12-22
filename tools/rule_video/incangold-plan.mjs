// インカの黄金のルール動画の局面を探す(node tools/rule_video/incangold-plan.mjs → incangold-steps.json)。4 人・標準のルール。
// prefix = 見せない手、show = 見せる手([席, 手])。手は 1 = 進む、0 = 帰る。席 0 があなた
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url)), C = await import(path.join(dir, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
const mk = (seed) => C.newMatchNamed('incangold', 'players=4;artifacts=on', String(seed), '0', 2, 'あなた'), V = (h) => JSON.parse(C.viewJson(h, 0));
const act = (h, f, log) => { const n = V(h).board.inCave.filter(Boolean).length; for (let k = 0; k < n; k++) { const s = V(h).toMove, m = f(s); C.playMove(h, m); log.push([s, m]); } return V(h).board; };
const go = () => 1, rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, out = {};
const find = (k, f) => { for (let seed = 1; seed < 60000; seed++) { const h = mk(seed), r = f(h, seed); C.dropMatch(h); if (r) { out[k] = { seed: String(seed), ...r }; console.log(k, seed, r.show.length, JSON.stringify(r.note || '')); return; } } throw new Error('見つからない ' + k); };
const gem = (c, v) => c && c.kind === 'gem' && (v == null || v.includes(c.value));
// 1: 始めの盤(宝石の札 1 枚)から、2 回進む。どちらも宝石か障害 1 枚目
find(1, (h) => { const b = V(h).board, show = []; if (!gem(b.pathCards[0], [9, 11, 13])) return; const c = act(h, go, show); return c.pathCards.length === 2 && gem(c.pathCards[1]) ? { prefix: [], show, note: c.pathCards } : null; });
// 2: 15 が出て、1 人 3 個ずつ・3 個余る
find(2, (h) => { const b = V(h).board, show = []; if (!gem(b.pathCards[0], [4, 5])) return; const c = act(h, go, show); return gem(c.pathCards[1], [15]) ? { prefix: [], show, note: c.pathCards } : null; });
// 3: 余りが 5 個以上たまった道から、あなた 1 人だけ帰る。その後に札が出ても探検は続く
find(3, (h) => { const prefix = [], show = []; let b = V(h).board; for (let i = 0; i < 3; i++) b = act(h, go, prefix); if (b.roundNo !== 1 || b.pathCards.length !== 4 || b.pathArtifactsCount || b.pathGems < 5 || b.pathGems > 8 || b.roundGems[0] < 6 || !gem(b.pathCards[3])) return; const c = act(h, (s) => (s ? 1 : 0), show); return c.roundNo === 1 && gem(c.pathCards[4]) ? { prefix, show, note: { gems: b.roundGems[0], left: b.pathGems, got: c.tentGems[0] } } : null; });
// 4: 2 ラウンド目(1 ラウンド目に、あなたは宝石を持ち帰ってある)。障害が 1 枚ある道で進んで、同じ障害の 2 枚目
find(4, (h) => { const prefix = [], show = []; let b = V(h).board; for (let i = 0; i < 2; i++) b = act(h, go, prefix); if (b.roundNo !== 1 || b.pathArtifactsCount || b.roundGems[0] < 5) return; b = act(h, () => 0, prefix); if (b.roundNo !== 2) return; for (let i = 0; i < 3; i++) b = act(h, go, prefix); if (b.roundNo !== 2 || b.pathArtifactsCount || b.pathCards.filter((c) => c.kind === 'hazard').length !== 1 || b.roundGems[0] < 7 || b.tentGems[0] < 5) return; act(h, go, show); const s = V(h).board.lastStep; return s.busted && V(h).board.roundNo === 3 ? { prefix, show, note: { h: s.bustHazard, lost: b.roundGems[0], tent: b.tentGems[0], path: b.pathCards.map((c) => c.label) } } : null; });
// 5: 遺物のある道から、あなた 1 人だけ帰る
find(5, (h) => { const prefix = [], show = []; let b = V(h).board; for (let i = 0; i < 3; i++) b = act(h, go, prefix); if (b.roundNo !== 1 || b.pathCards.length !== 4 || b.pathArtifactsCount !== 1 || b.pathGems < 1 || b.pathGems > 5 || b.roundGems[0] < 3 || b.pathCards[3].kind === 'artifact') return; const c = act(h, (s) => (s ? 1 : 0), show); return c.roundNo === 1 && gem(c.pathCards[4]) ? { prefix, show, note: { gems: b.roundGems[0], left: b.pathGems, got: c.tentGems[0] } } : null; });
// 6: 5 ラウンド目の最後。残っているのはあなただけで、帰ると終わり・1 位
find(6, (h, seed) => { const prefix = [], R = rnd(seed + 9); let b = V(h).board; for (let i = 0; i < 60 && !b.done; i++) { if (b.roundNo === 5 && b.inCave[0] && b.inCave.filter(Boolean).length === 1 && b.pathCards.length >= 5 && b.pathCards.length <= 7) { const show = []; const before = [...b.tentGems]; const c = act(h, () => 0, show); const mx = Math.max(...c.tentGems.slice(1)); return c.done && before[0] < mx && c.tentGems[0] > mx ? { prefix, show, note: { before, after: c.tentGems } } : null; } b = act(h, (s) => (R() < (b.pathCards.length < 4 ? .05 : s === 0 ? .15 : .35) ? 0 : 1), prefix); } return null; });
fs.writeFileSync(path.join(dir, 'incangold-steps.json'), JSON.stringify(out));
