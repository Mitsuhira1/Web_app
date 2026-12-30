/* 人生すごろく(2026-12-28 に最初から作り直した規則)。中身は life-data.mjs。
 * 1 手 = 押す 1 回(ルーレット・カード・選ぶ)。1 手で起きた事は ev に順番に入れ、画面はそれを順に動かして見せる。
 * 手の番号: 0 = 回す / 3 = 借用書を 1 枚返す / 10+k = 手札の種類 k を使う / 20+n = 「好きな数」で n / 100+i = i 番目を選ぶ / 199 = やめておく */
import { brainLevel, rngFloat, withView } from './_utils.mjs';
import { FORK, HAND_MAX, HOUSES, INTEREST, JOBS, KID_END, KID_GIFT, LOAN, MEMORIES, PRIZE, RAISE, SPOUSE_PAY, START, START_MONEY, TILES, drawCard, houseRate, nextOf } from './life-data.mjs';

export const M_SPIN = 0, M_REPAY = 3, M_CARD = 10, M_PICK = 20, M_CHOOSE = 100, M_NO = 199;
const PICK = 0, BONUS = 1, GUARD = 2, AGAIN = 3, BEG = 4;
const SPIN_ASK = new Set(['spin', 'lottery', 'betspin', 'startspin', 'stockspin', 'duelspin']);

const roll = (s) => { let x = (s.rng | 0) || 0x9e3779b9; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; s.rng = (x >>> 0) || 1; return s.rng / 4294967296; };
const wheel = (s) => 1 + Math.floor(roll(s) * 10);
export const perkOf = (p) => (p.job >= 0 ? JOBS[p.job].perk : null);
/** 給料日にもらう額(借用書の利子は別)。last = 直前の出目(漁師) */
export const payOf = (p, last) => (p.job < 0 ? 0 : (perkOf(p).k === 'catch' ? perkOf(p).n * last : JOBS[p.job].pay) + p.raise * RAISE + (p.spouse === 1 ? SPOUSE_PAY : 0));
const housePrice = (p, h) => (p.job >= 0 && perkOf(p).k === 'disc' ? Math.round(HOUSES[h].price * .8 / 10) * 10 : HOUSES[h].price);

function make(n) {
  const ev = (s, e) => { s.ev.push(e); };
  // ---- お金。from/to: 人の番号、-1 = 銀行。why = 画面に出す理由(マスの出来事そのものなら空)
  const gain = (s, i, amt, why = '', from = -1) => { if (amt <= 0) return; s.players[i].money += amt; ev(s, { e: 'cash', p: i, d: amt, from, why }); };
  function lose(s, i, amt, why = '', to = -1) {
    if (amt <= 0) return; const p = s.players[i];
    if (p.money < amt) { const k = Math.ceil((amt - p.money) / LOAN); p.loans += k; p.money += k * LOAN; ev(s, { e: 'loan', p: i, n: k }); }
    p.money -= amt; if (to >= 0) s.players[to].money += amt; ev(s, { e: 'cash', p: i, d: -amt, to, why });
  }
  /** マスで「はらう」時。お守り・弁護士・医者がここで働く */
  function charge(s, i, amt, tile) {
    const p = s.players[i], k = p.cards.indexOf(GUARD);
    if (amt >= 100 && k >= 0) { p.cards.splice(k, 1); ev(s, { e: 'guard', p: i }); return; }
    if (p.job >= 0 && perkOf(p).k === 'half') amt = Math.round(amt / 2);
    let to = -1; if (tile && tile.body) { const d = s.players.findIndex((q, j) => j !== i && q.job >= 0 && perkOf(q).k === 'doctor'); if (d >= 0) to = d; }
    lose(s, i, amt, '', to); if (to >= 0) ev(s, { e: 'perk', p: to });
  }
  const perks = (s, test, by) => s.players.forEach((q, j) => { const k = q.job >= 0 && perkOf(q); if (k && test(k)) { ev(s, { e: 'perk', p: j }); gain(s, j, k.n, JOBS[q.job].name); } });
  const giveCard = (s, i) => { const p = s.players[i]; if (p.cards.length >= HAND_MAX) { gain(s, i, 100, 'カードがいっぱい'); return; } const c = drawCard(roll(s)); p.cards.push(c); p.cards.sort(); ev(s, { e: 'card', p: i, c }); };
  const giveMem = (s, i, k) => { for (let q = 0; q < k && s.mems.length; q++) { const m = s.mems.pop(); s.players[i].mem.push(m); ev(s, { e: 'mem', p: i, m }); } };
  const fromAll = (s, i, amt, why) => { s.players.forEach((_, j) => { if (j !== i) { lose(s, j, amt, why, i); } }); };
  function payday(s, i) {
    const p = s.players[i], base = payOf(p, s.lastSpin); ev(s, { e: 'payday', p: i });
    if (p.job < 0) gain(s, i, 100, '仕送り'); else gain(s, i, p.bonus ? base * 2 : base, p.bonus ? '給料 2 倍' : '給料');
    p.bonus = 0; if (p.loans) lose(s, i, p.loans * INTEREST, '利子');
  }
  const ask = (s, a) => { s.ask = a; };
  const offer = (s, pool, k) => { const L = JOBS.map((_, j) => j).filter((j) => (pool < 0 || JOBS[j].pool === pool) && !s.players.some((p) => p.job === j)), o = []; while (o.length < k && L.length) o.push(L.splice(Math.floor(roll(s) * L.length), 1)[0]); return o.sort((a, b) => a - b); };
  const others = (s, i) => s.players.map((_, j) => j).filter((j) => j !== i);

  // ---- 止まったマス。true = まだ選ぶ事がある
  function land(s, i, depth = 0) {
    const p = s.players[i], t = TILES[p.pos]; ev(s, { e: 'land', p: i, id: p.pos });
    if (t.cash) charge(s, i, -t.cash, t);
    switch (t.type) {
      case 'cash': if (!t.pass) { if (t.n > 0) gain(s, i, t.n); else charge(s, i, -t.n, t); } break;
      case 'mem': giveMem(s, i, t.n); break;
      case 'card': giveCard(s, i); break;
      case 'child': p.kids += t.n; ev(s, { e: 'child', p: i, n: t.n }); fromAll(s, i, KID_GIFT * t.n, 'お祝い'); for (let k = 0; k < t.n; k++) perks(s, (q) => q.k === 'birth' || q.k === 'party', i); break;
      case 'gift': fromAll(s, i, t.n, 'お祝い'); break;
      case 'kids': if (p.kids) { if (t.n > 0) gain(s, i, t.n * p.kids); else charge(s, i, -t.n * p.kids, t); } break;
      case 'raise': { const k = p.job >= 0 && perkOf(p).k === 'raise' ? 2 : 1; p.raise += k; ev(s, { e: 'raise', p: i, n: k }); break; }
      case 'back': if (depth < 1) { const path = []; for (let q = 0; q < t.n; q++) { const b = TILES.findIndex((x) => x.next.includes(p.pos)); if (b < 0) break; p.pos = b; path.push(b); } ev(s, { e: 'walk', p: i, path, back: 1 }); return land(s, i, depth + 1); } break;
      case 'spin': ask(s, { t: 'spin', mul: t.mul }); return true;
      case 'lottery': ask(s, { t: 'lottery' }); return true;
      case 'bet': ask(s, { t: 'bet', opts: t.opts }); return true;
      case 'stock': ask(s, { t: 'stock', opts: t.opts }); return true;
      case 'startup': ask(s, { t: 'startup', cost: t.cost, mul: t.mul }); return true;
      case 'duel': ask(s, { t: 'duel', n: t.n, opts: others(s, i) }); return true;
      case 'job': { const o = offer(s, t.pool, 3), o2 = o.length ? o : offer(s, -1, 3); if (o2.length) { ask(s, { t: 'job', opts: o2 }); return true; } break; }
      case 'jobchange': { const o = offer(s, -1, 2); if (o.length) { ask(s, { t: 'jobchange', opts: o }); return true; } break; }
      case 'wedding': ask(s, { t: 'wedding' }); return true;
      case 'house': if (HOUSES.some((_, h) => !s.players.some((q) => q.house === h))) { ask(s, { t: 'house' }); return true; } break;
      case 'fork': ask(s, { t: 'road2' }); return true;
      case 'goal': p.finish = 1 + s.players.filter((q) => q.finish).length; ev(s, { e: 'goal', p: i, k: p.finish }); gain(s, i, PRIZE[p.finish - 1] || 100, `${p.finish} 着のお祝い金`); break;
      default:
    }
    return false;
  }
  function advance(s, i, n) {
    const p = s.players[i]; let path = [], left = n;
    const flush = () => { if (path.length) ev(s, { e: 'walk', p: i, path }); path = []; };
    while (left > 0) {
      const nx = nextOf(p.pos, p); if (nx < 0) break; p.pos = nx; path.push(nx); left--; const t = TILES[nx];
      if (t.type === 'payday') { flush(); payday(s, i); } else if (t.pass) { flush(); ev(s, { e: 'pass', p: i, id: nx }); charge(s, i, -t.n, t); }
      if (t.stop) break;
    }
    flush(); return land(s, i);
  }
  function endTurn(s) {
    s.ask = null; const p = s.players[s.turn]; s.used = 0;
    if (s.players.every((q) => q.finish)) return settle(s);
    if (p.again && !p.finish) { p.again = 0; ev(s, { e: 'again', p: s.turn }); } else { p.again = 0; do s.turn = (s.turn + 1) % n; while (s.players[s.turn].finish); }
    begin(s);
  }
  const begin = (s) => { const p = s.players[s.turn]; if (p.pos === START && p.road1 < 0) ask(s, { t: 'road1' }); };
  // ---- 決算
  function settle(s) {
    s.final = s.players.map((p, i) => { const h = p.house, r = h >= 0 ? wheel(s) : 0, house = h >= 0 ? Math.round(HOUSES[h].price * houseRate(r)) : 0, kids = p.kids * KID_END, mem = p.mem.reduce((a, m) => a + MEMORIES[m][1], 0), loans = -p.loans * LOAN; return { i, cash: p.money, house, spin: r, kids, mem, loans, total: p.money + house + kids + mem + loans }; });
    const o = s.final.slice().sort((a, b) => b.total - a.total || s.players[a.i].finish - s.players[b.i].finish); o.forEach((f, k) => { f.rank = k + 1; });
    s.winner = o[0].i; s.done = 1; s.turn = -1; ev(s, { e: 'final' });
  }

  // ---- 打てる手
  function legal(s) {
    if (s.done) return []; const p = s.players[s.turn], a = s.ask;
    if (!a) { const o = [M_SPIN]; if (p.loans && p.money >= LOAN) o.push(M_REPAY); if (!s.used) for (const c of new Set(p.cards)) if (c !== GUARD && !(c === BEG && others(s, s.turn).every((j) => s.players[j].money <= 0)) && !(c === BONUS && p.bonus) && !(c === AGAIN && p.again)) o.push(M_CARD + c); return o; }
    if (SPIN_ASK.has(a.t)) return [M_SPIN];
    switch (a.t) {
      case 'pick': return Array.from({ length: 10 }, (_, k) => M_PICK + k + 1);
      case 'road1': case 'road2': case 'wedding': case 'startup': return [M_CHOOSE, M_CHOOSE + 1];
      case 'job': return a.opts.map((_, k) => M_CHOOSE + k);
      case 'jobchange': return [...a.opts.map((_, k) => M_CHOOSE + k), M_NO];
      case 'duel': return a.opts.map((_, k) => M_CHOOSE + k);
      case 'bet': case 'stock': return a.opts.map((_, k) => M_CHOOSE + k).filter((m, k) => a.opts[k] <= Math.max(0, p.money));
      case 'house': return [...HOUSES.map((_, h) => h).filter((h) => !s.players.some((q) => q.house === h)).map((h) => M_CHOOSE + h), M_NO];
      default: return [];
    }
  }
  function step(s, m) {
    const i = s.turn, p = s.players[i], a = s.ask, k = m - M_CHOOSE;
    if (!a) {
      if (m === M_REPAY) { p.loans--; p.money -= LOAN; ev(s, { e: 'repay', p: i }); return; }
      if (m >= M_CARD && m < M_PICK) {
        const c = m - M_CARD; p.cards.splice(p.cards.indexOf(c), 1); s.used = 1; ev(s, { e: 'use', p: i, c });
        if (c === PICK) ask(s, { t: 'pick' }); else if (c === BONUS) p.bonus = 1; else if (c === AGAIN) p.again = 1;
        else { const j = others(s, i).sort((x, y) => s.players[y].money - s.players[x].money)[0], amt = Math.min(300, Math.max(0, s.players[j].money)); lose(s, j, amt, 'おねだり', i); }
        return;
      }
      const r = wheel(s); s.lastSpin = r; s.spins++; ev(s, { e: 'spin', p: i, n: r }); perks(s, (q) => q.k === 'num' && q.nums.includes(r), i); if (!advance(s, i, r)) endTurn(s); return;
    }
    s.ask = null; const spin = () => { const r = wheel(s); s.spins++; ev(s, { e: 'spin', p: i, n: r }); return r; };
    switch (a.t) {
      case 'pick': ev(s, { e: 'picked', p: i, n: m - M_PICK }); s.lastSpin = m - M_PICK; if (!advance(s, i, m - M_PICK)) endTurn(s); return;
      case 'road1': p.road1 = k; ev(s, { e: 'road', p: i, k }); return;
      case 'road2': p.road2 = k; ev(s, { e: 'road', p: i, k }); break;
      case 'job': p.job = a.opts[k]; ev(s, { e: 'job', p: i, j: p.job }); break;
      case 'jobchange': if (m !== M_NO) { p.job = a.opts[k]; ev(s, { e: 'job', p: i, j: p.job }); } break;
      case 'wedding':
        if (k === 0) { p.spouse = 1; ev(s, { e: 'marry', p: i }); fromAll(s, i, 100, 'ご祝儀'); lose(s, i, 200, '式の費用'); perks(s, (q) => q.k === 'party', i); }
        else { p.spouse = 2; ev(s, { e: 'cat', p: i }); giveCard(s, i); giveCard(s, i); giveMem(s, i, 1); } break;
      case 'house': if (m !== M_NO) { const pr = housePrice(p, k); if (p.house >= 0) { gain(s, i, HOUSES[p.house].price, '前の家を売った'); } lose(s, i, pr, HOUSES[k].name); p.house = k; ev(s, { e: 'house', p: i, h: k }); perks(s, (q) => q.k === 'house', i); } break;
      case 'spin': { const r = spin(); gain(s, i, r * a.mul); break; }
      case 'lottery': { const r = spin(); if (r === 10) { ev(s, { e: 'jackpot', p: i }); gain(s, i, 2000, '1 等'); } else if (r >= 7) gain(s, i, 200, '当たり'); else ev(s, { e: 'miss', p: i }); break; }
      case 'bet': if (a.opts[k]) { ask(s, { t: 'betspin', x: a.opts[k] }); return; } break;
      case 'betspin': { const r = spin(); if (r >= 6) gain(s, i, a.x); else lose(s, i, a.x); break; }
      case 'stock': if (a.opts[k]) { ask(s, { t: 'stockspin', x: a.opts[k] }); return; } break;
      case 'stockspin': { const r = spin(); if (r >= 7) gain(s, i, a.x * 1.5, '2.5 倍'); else if (r <= 3) lose(s, i, a.x, '紙くず'); else ev(s, { e: 'miss', p: i }); break; }
      case 'startup': if (k === 0) { lose(s, i, a.cost, '会社をつくる'); ask(s, { t: 'startspin', mul: a.mul }); return; } break;
      case 'startspin': { const r = spin(); gain(s, i, r * a.mul); break; }
      case 'duel': ask(s, { t: 'duelspin', n: a.n, vs: a.opts[k] }); ev(s, { e: 'vs', p: i, q: a.opts[k] }); return;
      case 'duelspin': { let x, y; do { x = wheel(s); y = wheel(s); } while (x === y); s.spins += 2; ev(s, { e: 'spin', p: i, n: x }); ev(s, { e: 'spin', p: a.vs, n: y }); const w = x > y ? i : a.vs, l = x > y ? a.vs : i; ev(s, { e: 'win', p: w, q: l, x, y }); lose(s, l, a.n, '', w); break; }
      default:
    }
    endTurn(s);
  }
  const attach = (state) => withView(state, (r, me, s) => JSON.stringify({
    kind: 'life', me, n, turn: s.turn, ask: s.ask, players: s.players, lastSpin: s.lastSpin, spins: s.spins, used: s.used, ev: s.ev, evBy: s.evBy, done: !!s.done, final: s.final || null,
  }));
  return {
    playerCount: n,
    initial(rng) {
      const s = { n, rng: Math.max(1, Math.floor(rngFloat(rng) * 0x7fffffff)), turn: 0, ask: null, used: 0, lastSpin: 0, spins: 0, ev: [], evBy: -1, winner: -1, done: 0, final: null,
        players: Array.from({ length: n }, () => ({ pos: START, road1: -1, road2: -1, money: START_MONEY, job: -1, raise: 0, spouse: 0, kids: 0, house: -1, loans: 0, cards: [], mem: [], bonus: 0, again: 0, finish: 0 })) };
      const d = MEMORIES.map((_, k) => k); for (let k = d.length - 1; k > 0; k--) { const j = Math.floor(roll(s) * (k + 1)); [d[k], d[j]] = [d[j], d[k]]; } s.mems = d; begin(s); return attach(s);
    },
    toMove: (s) => (s.done ? -1 : s.turn), legalMoves: legal, isLegal: (s, m) => legal(s).includes(m),
    play(s0, m) { if (!legal(s0).includes(m)) return s0; const s = JSON.parse(JSON.stringify(s0)); s.ev = []; s.evBy = s.turn; step(s, m); return attach(s); },
    outcome: (s) => (s.done ? { winner: s.winner, reason: '' } : null),
    scores: (s) => (s.final ? s.final.map((f) => f.total) : s.players.map((p) => p.money + (p.house >= 0 ? HOUSES[p.house].price : 0) - p.loans * LOAN)),
  };
}

// ---- CPU
const jobWorth = (j, players) => { const J = JOBS[j], k = J.perk, left = 5; let v = (k.k === 'catch' ? k.n * 5 : J.pay) * left; if (k.k === 'num') v += k.n * k.nums.length * .1 * players * 8; else if (k.k === 'house') v += k.n * players * .8; else if (k.k === 'party') v += k.n * players * 1.4; else if (k.k === 'birth') v += k.n * players * 1; else if (k.k === 'doctor') v += 500; else if (k.k === 'half') v += 700; else if (k.k === 'disc') v += 700; else if (k.k === 'raise') v += 500; return v; };
const tileWorth = (s, p, id) => { const t = TILES[id], pay = payOf(p, 5); switch (t.type) { case 'cash': return t.pass ? 0 : t.n; case 'mem': return 430 * t.n + (t.cash || 0); case 'card': return 180; case 'child': return t.n * (KID_END + KID_GIFT * (s.n - 1)); case 'spin': return t.mul * 5.5; case 'lottery': return 260; case 'raise': return 300; case 'gift': return t.n * (s.n - 1); case 'kids': return t.n * p.kids; case 'startup': return 350; case 'stock': return 250; case 'goal': return PRIZE[s.players.filter((q) => q.finish).length] || 100; case 'payday': return pay * .2; case 'house': return p.house < 0 ? 400 : 0; default: return 0; } };
function choose(r, s, seat, level, rng) {
  const L = r.legalMoves(s); if (L.length <= 1) return L[0]; const lv = brainLevel(level), p = s.players[seat], a = s.ask, x = rngFloat(rng);
  if (lv <= 0 && x < .35) return L[Math.floor(rngFloat(rng) * L.length)];
  const ahead = (n) => { let id = p.pos; for (let k = 0; k < n; k++) { const q = nextOf(id, p); if (q < 0) break; id = q; if (TILES[id].stop) break; } return id; };
  if (!a) {
    if (L.includes(M_REPAY) && p.money >= LOAN + 250) return M_REPAY;
    const at = (c) => L.includes(M_CARD + c);
    if (at(BEG) && Math.max(...s.players.map((q, j) => (j === seat ? 0 : q.money))) >= 300) return M_CARD + BEG;
    if (at(BONUS) && p.job >= 0 && [1, 2, 3, 4, 5, 6, 7].some((n) => TILES[ahead(n)].type === 'payday')) return M_CARD + BONUS;
    if (at(AGAIN)) return M_CARD + AGAIN;
    if (at(PICK) && lv > 0) { const v = Math.max(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => tileWorth(s, p, ahead(n)))); if (v >= 600 || p.cards.length >= 4) return M_CARD + PICK; }
    return M_SPIN;
  }
  const best = (f) => { let b = L[0], bv = -1e9; for (const m of L) { const v = f(m) + rngFloat(rng) * (lv > 1 ? 1 : lv === 1 ? 150 : 600); if (v > bv) { bv = v; b = m; } } return b; };
  switch (a.t) {
    case 'pick': return best((m) => tileWorth(s, p, ahead(m - M_PICK)));
    case 'road1': return M_CHOOSE + (x < .6 ? 1 : 0);
    case 'road2': { const rich = Math.max(...s.players.map((q) => q.money)); return M_CHOOSE + (p.kids >= 2 ? (x < .7 ? 1 : 0) : p.money < rich * .7 ? (x < .7 ? 0 : 1) : x < .5 ? 0 : 1); }
    case 'job': return best((m) => jobWorth(a.opts[m - M_CHOOSE], s.n));
    case 'jobchange': return best((m) => (m === M_NO ? (p.job >= 0 ? jobWorth(p.job, s.n) * .5 : 0) : jobWorth(a.opts[m - M_CHOOSE], s.n) * .5));
    case 'wedding': return M_CHOOSE + (x < .68 ? 0 : 1);
    case 'house': return best((m) => { if (m === M_NO) return 0; const h = m - M_CHOOSE, pr = housePrice(p, h), old = p.house >= 0 ? HOUSES[p.house].price : 0, have = p.money + old, debt = Math.max(0, Math.ceil((pr - have) / LOAN)); return HOUSES[h].price * 1.36 - pr - old * .36 - debt * INTEREST * (p.pos > FORK ? 3 : 6); });
    case 'bet': return M_CHOOSE + (L.length > 1 && x < .75 ? (L.length > 2 && x < .3 ? 2 : 1) : 0);
    case 'stock': return L[L.length - 1];
    case 'startup': return p.money >= 1000 ? M_CHOOSE : M_CHOOSE + 1;
    case 'duel': return best((m) => s.players[a.opts[m - M_CHOOSE]].money);
    default: return L[0];
  }
}

export const LIFE_SPEC = {
  id: 'life', no: 20, name: '人生すごろく', category: 'BOARD', players: '2〜6人', intro: 'ルーレットを回して車で進み、仕事・家族・家・思い出を集める。最後にいちばん財産の多い人が勝ち。',
  seatNames: ['1番', '2番', '3番', '4番', '5番', '6番'], undoAllowed: false, seatsFor: (o) => Math.max(2, Math.min(6, o.it('players', 4))),
  options: [{ key: 'players', label: '人数', default: '4', group: 'rule', values: [['2', '2人'], ['3', '3人'], ['4', '4人'], ['5', '5人'], ['6', '6人']] }],
  sections: [
    ['概要と目的', '車のコマに乗って、ふるさとの駅から夕日の灯台まで進みます。止まったマスで、お金・仕事・家族・家・思い出が増えたり減ったりします。全員がゴールしたら決算をして、財産のいちばん多い人が勝ちです。'],
    ['手番の操作', 'ルーレットを回し、出た数(1〜10)だけ進みます。回す前に、おたすけカードを 1 枚使えます。お金があれば、借用書も返せます。'],
    ['マスの見方', '給料日(赤)は、通り過ぎるだけでも給料が入ります。紺色のマス(就職・結婚・わが家・分かれ道・住みかえ・ゴール)では、数が余っても必ず止まります。ほかのマスは、止まった時だけ起きます。'],
    ['2 つの分かれ道', '最初に「すぐ働く道」か「大学の道」を選びます。大学は学費 300万円と遠回りの代わりに、給料の高い職業に就けます。まん中の分かれ道では、大きく動く「海の道」か、おだやかな「里の道」を選びます。'],
    ['職業', '3 つの中から 1 つ選びます。職業には特技があり、「だれかが 7 を出すたびに 200万円」のように、ほかの人の番にもお金が入ります。同じ職業には 1 人しか就けません。昇給すると、給料が 100万円ずつ上がります。'],
    ['結婚・家・子ども', '結婚すると、全員からご祝儀をもらい、給料日ごとに 100万円増えます。しない時は、ねこを飼い、カード 2 枚と思い出 1 枚をもらいます。家は 1 人 1 軒、早い者勝ちです。最後に買った値段の 1〜1.8 倍で売れます。子どもは、最後に 1 人 300万円になります。'],
    ['借用書', 'お金が足りない時は、自動で 500万円ずつ借ります。給料日のたびに、1 枚につき 50万円の利子をはらいます。'],
    ['決算', '持っているお金+家+子ども+思い出カード−借用書(1 枚 500万円)が財産です。思い出カードの値打ち(100万〜1,000万円)は、ここで初めて分かります。早くゴールした人には、着いた順に 1,000万・700万・500万・300万・200万・100万円のお祝い金が出ます。同じ額なら、先にゴールした人が上です。'],
  ],
  makeRules: (opts) => make(Math.max(2, Math.min(6, opts.it('players', 4)))),
  brain: { choose },
};

