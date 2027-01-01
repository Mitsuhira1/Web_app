/* 人生すごろくの画面(2026-12-28 に最初から作り直した)。規則は core/games/life.mjs、中身は life-data.mjs。
 * 盤は 2 通り: 立体(t3-life.mjs の solid)と、立体が使えない時の平面(下の flat)。どちらも同じ名前の動き(歩く・回す・お札…)を持つ。
 * 1 手で起きた事(b.ev)を、ここの進行役が順に見せる。持ち物・所持金の表示(show)は、その場面が来てから変える(結果が先に見えないように)。
 * 視点を勝手に動かさない(ユーザーの指示 2026-12-03)。拡大・移動はホイール・ピンチ・ドラッグだけ。 */
import { CARDS, FORK, GOAL, HOUSES, INTEREST, JOBS, LOAN, MEMORIES, RAISE, ROADS, START, TILES, man, nextOf } from '../../core/games/life-data.mjs';
import { MEM_ART, svg, tintOf } from './life-art.mjs';
import * as M from './life-map.mjs';
import * as SP from './life-spin.mjs';

const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const CARS = ['#c8402f', '#2f66a8', '#e2ab2b', '#3f8c57', '#7d5296', '#cfc3a6'];
const pic = (n) => new URL(`../../assets/life/${n}.webp`, import.meta.url).href;
const carPic = (i, cls = '') => `<img class="lf-car ${cls}" src="${pic('car-' + i)}" alt="" draggable="false">`;
const signed = (n) => (n < 0 ? '−' : '+') + man(Math.abs(n));
const SPINS = new Set(['spin', 'lottery', 'betspin', 'startspin', 'stockspin', 'duelspin']);
const M_CARD = 10, M_PICK = 20, M_CHOOSE = 100, M_NO = 199;
const sleepers = new Set();

let st = null; // 今の対局の画面の状態 { h, moves, P(見せている人たち), turn, A, b, stage, root, ov, run }
const STOP = Symbol('stop');

export function life(b, A, stage) {
  if (!st || st.h !== A.handle || st.n !== b.n) {
    if (st && st.run) { st.run.dead = true; st.run = null; }
    A.animClear();
    st = { h: A.handle, n: b.n, moves: -1, P: null, money: [], ov: null, run: null, pinfo: null, pending: false };
  }
  const first = !st.P, fresh = !first && A.view.moves === st.moves + 1 && b.ev && b.ev.length > 0, same = !first && A.view.moves === st.moves;
  if (st.run && !same) {
    st.run.dead = true; st.run = null; st.pending = false; A.animClear();
    try { if (st.stage && st.stage.finish) st.stage.finish(); } catch (e) {}
  }
  st.A = A; st.b = b; st.stage = stage; st.moves = A.view.moves; st.k = A.speed; st.h0 = A.reduce ? A.speed * 100 : A.speed; /* 読むための時間(動きを減らす設定でも縮めない) */ A.land(-1);
  if (first) { st.P = clone(b.players); st.turn = b.turn; } else if (!fresh && !same) { st.P = clone(b.players); st.turn = b.turn; }
  st.money = st.P.map((p) => p.money);
  const running = !!(st.run && !st.run.dead), human = !!A.view.human && !A.view.outcome, spin = !fresh && !running && human && A.view.legal.includes(0);
  if (!running && !fresh) st.pending = false;
  if (running) A.anim(200000 / Math.max(.001, A.speed));
  if (!st.ov) { st.ov = document.createElement('div'); st.ov.className = 'lf-ov'; }
  const root = stage.mount(b, A, '', onTap, { spin, tap: (k) => tileTap(k), moved: () => { if (st.pinfo != null) closeInfo(); } }); if (root === false) return false; st.root = root; if (!root) return; root.append(st.ov);
  if (!root._lfCap) {
    root._lfCap = true;
    root.addEventListener('click', (e) => {
      if (st.pinfo != null) {
        closeInfo(); st.A.sfx('BACK');
        if (!e.target.closest('.lf-panel,.lf-band')) { e.stopImmediatePropagation(); e.preventDefault(); }
      } else if (st.run && st.run.hold) { st.run.hold(); e.stopPropagation(); e.preventDefault(); }
    }, true);
  }
  if (!running) stage.sync(st.P, fresh ? 0 : b.lastSpin); if (stage.at0) stage.at0(st.P); strip(); side();
  if (running) return; clearOv(true); if (fresh) { start(b); return; } settle();
}
export function leaveLife() {
  if (st && st.run) { st.run.dead = true; st.run = null; }
  if (st) st.pending = false;
}
const clone = (P) => P.map((p) => Object.assign({}, p, { cards: p.cards.slice(), mem: p.mem.slice() }));
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return document.adoptNode(t.content.firstElementChild); };
const mineSeat = (i) => { const s = st.A.view.seats[i]; return st.A.isOnline ? i === st.A.mySeat : !!(s && s.human); };
const meSeat = () => { const { A, b } = st; if (A.isOnline) return A.mySeat; if (b.turn >= 0 && mineSeat(b.turn)) return b.turn; return A.view.seats.findIndex((s) => s.human); };
const clearOv = (keepPanel) => { [...st.ov.children].forEach((e) => { if (!(e.classList.contains('lf-info') || keepPanel && e.classList.contains('lf-panel') || keepPanel && e.classList.contains('lf-band'))) gone(e); }); };

// ------------------------------------------------------------ 席の札・右の欄
function chips(p) {
  const c = [], add = (icon, n, t, cls = '') => c.push(`<span class="${cls}" title="${t}">${svg(icon)}${n > 1 || n === 0 ? n : ''}</span>`);
  if (p.spouse) add(p.spouse === 2 ? 'cat' : 'heart', 1, p.spouse === 2 ? 'ねこと暮らしている' : '結婚している'); if (p.kids) add('baby', p.kids, `子ども ${p.kids} 人`); if (p.house >= 0) add('house', 1, HOUSES[p.house].name); if (p.mem.length) c.push(`<span title="思い出カード ${p.mem.length} 枚"><i class="lf-mc"></i>${p.mem.length}</span>`); if (p.cards.length) c.push(`<span title="おたすけカード ${p.cards.length} 枚"><i class="lf-hc"></i>${p.cards.length}</span>`); if (p.loans) c.push(`<span class="warn" title="借用書 ${p.loans} 枚"><i class="lf-lc"></i>${p.loans}</span>`); return c.join('');
}
function plate(p, i) {
  const { A } = st, on = i === st.turn && !st.b.done, job = p.job >= 0 ? JOBS[p.job] : null;
  return `<div class="pl lf-pl${on ? ' turn' : ''}" data-seat="${i}"><span class="dot" style="background:${CARS[i]}"></span><span class="lf-av">${carPic(i)}</span><span class="who"><span class="nm">${E(A.name(i))}${p.finish ? `<i class="lf-fin">${p.finish}着</i>` : ''}</span><span class="lf-job">${job ? `${svg(job.id)}${job.name}${p.raise ? `<em>昇給 ${p.raise}</em>` : ''}` : ''}</span></span><span class="lf-r"><b class="lf-m${st.money[i] >= 10000 ? ' long' : ''}" data-lfm="${i}">${man(st.money[i])}</b><span class="lf-ch">${chips(p)}</span></span></div>`;
}
function strip() { st.A.strip(st.P.map(plate).join('')); }
function hand(i, live) {
  const { A, b } = st, p = st.P[i]; if (!p) return []; return [...new Set(p.cards)].map((c) => ({ c, n: p.cards.filter((x) => x === c).length, on: live && A.view.legal.includes(M_CARD + c) }));
}
function side() {
  const { A, b } = st, run = st.run && !st.run.dead, i = meSeat(), live = !run && !st.pending && A.view.human && !A.view.outcome && b.turn === i, legal = A.view.legal, canSpin = live && legal.includes(0), canPay = live && legal.includes(3), p = st.P[i], L = p ? hand(i, live) : [];
  if (A.mob || !document.getElementById('sidenote')) {
    A.side(''); const a = []; if (p && p.cards.length) a.push({ label: `カード ${p.cards.length}枚`, cls: '', free: true, enabled: true, fn: () => handSheet(i) }); if (p && p.loans) a.push({ label: '借用書を返す', cls: '', move: 3, enabled: canPay }); a.push({ label: '回す', move: 0, enabled: canSpin }); A.acts(a); return;
  }
  A.side(`<div class="lf-side"><div class="lf-hand">${L.map((q) => `<button class="lf-hcard" data-lm="${M_CARD + q.c}" ${q.on ? '' : 'disabled'}>${svg(CARDS[q.c].id)}<span><b>${CARDS[q.c].name}${q.n > 1 ? ` ×${q.n}` : ''}</b><small>${CARDS[q.c].text}</small></span></button>`).join('')}</div><div class="lf-go">${p && p.loans ? `<button class="btn" data-repay="1" ${canPay ? '' : 'disabled'}>借用書を 1 枚返す<small>${man(LOAN)}</small></button>` : ''}<button class="btn gold lf-spin" data-spin="1" ${canSpin ? '' : 'disabled'}>回す</button></div></div>`, (d) => { if (!live) return; if (d.repay != null) return A.play(3); if (d.spin != null) return canSpin && A.play(0); if (d.lm != null) return A.play(+d.lm); });
}
function handSheet(i) { // スマホ・通信対戦: 手札を盤の上に広げる
  const old = st.ov.querySelector('.lf-panel.hand'); if (old) { gone(old); return; } const run = st.run && !st.run.dead, live = !run && !st.pending && st.A.view.human && !st.A.view.outcome && st.b.turn === i, L = hand(i, live); const e = el(`<div class="lf-panel hand up" data-noz><div class="lf-opts col">${L.map((q) => `<button class="lf-opt lf-row" data-lm="${M_CARD + q.c}" ${q.on ? '' : 'disabled'}>${svg(CARDS[q.c].id)}<span><b>${CARDS[q.c].name}${q.n > 1 ? ` ×${q.n}` : ''}</b><small>${CARDS[q.c].text}</small></span></button>`).join('')}</div><button class="btn lf-x">閉じる</button></div>`); e.querySelector('.lf-x').onclick = (v) => { v.stopPropagation(); gone(e); }; st.ov.append(e); st.A.sfx('CARD'); pop(e);
}
function count(i, to, ms) { // 所持金を数え上げる
  const from = st.money[i], t0 = performance.now(), my = st; st.money[i] = to; const f = () => { if (st !== my || st.money[i] !== to) return; const u = Math.min(1, (performance.now() - t0) / ms), v = Math.round((from + (to - from) * (1 - Math.pow(1 - u, 3))) / 10) * 10; document.querySelectorAll(`[data-lfm="${i}"]`).forEach((e) => { e.textContent = man(u < 1 ? v : to); e.classList.toggle('long', to >= 10000); e.classList.toggle('up', u < 1 && to > from); e.classList.toggle('dn', u < 1 && to < from); }); if (u < 1) requestAnimationFrame(f); }; if (ms > 0 && !document.hidden) requestAnimationFrame(f); else document.querySelectorAll(`[data-lfm="${i}"]`).forEach((e) => { e.textContent = man(to); });
}

// ------------------------------------------------------------ 進行役
function start(b) {
  const D = st.run = { dead: false, hold: null }, my = st, A = st.A; A.anim(200000 / Math.max(.001, A.speed)); st.pending = true; side();
  (async () => {
    try { await tell(b, D); } catch (e) { if (e !== STOP) console.warn('[life]', e); }
    finally {
      if (my === st && !D.dead) {
        const curA = st.A || A;
        D.dead = true; st.run = null; st.pending = false; curA.animClear();
        st.P = clone(b.players); st.money = st.P.map((p) => p.money); st.turn = b.turn;
        if (st.root && st.root.isConnected) {
          try { st.stage.finish(); st.stage.sync(st.P, 0); } catch (e) { console.warn('[life]', e); }
          strip(); settle();
          const s = st.root.querySelector('.t3b[data-spin],.lf-fspin');
          if (s) s.disabled = !(curA.view.human && !curA.view.outcome && curA.view.legal.includes(0));
        }
        side(); if (typeof updateStatus === 'function') updateStatus();
      }
    }
  })();
}
/** ms 待つ(速さは掛け済み)。窓を開いている間は performance.now() が止まるので、待ちも止まる。hold = 押すと先へ */
function sleep(ms, D, hold) {
  if (!Number.isFinite(ms) || ms <= 0) return D.dead ? Promise.reject(STOP) : Promise.resolve();
  return new Promise((ok, no) => { const end = performance.now() + ms; let done = false; const fin = () => { if (done) return; done = true; if (hold) D.hold = null; if (D.dead) no(STOP); else ok(); }; if (hold) D.hold = fin; const t = () => { if (done) return; const w = end - performance.now(); if (D.dead || !(w > 0) || (document.hidden && !st.A.isOnline ? false : document.hidden)) return fin(); setTimeout(t, Math.min(w, 60)); }; t(); });
}
const still = () => st.A.reduce, K = () => (still() ? 0 : st.k);
async function act(ms, D) { if (still()) { st.stage.finish(); return; } await sleep(ms, D); }

/** 同時に見せる事をまとめる: 全員からのお祝い(お金が 1 人へ集まる) */
function group(ev) { const o = []; for (const e of ev) { const l = o[o.length - 1]; if (e.e === 'cash' && e.d < 0 && e.to >= 0 && l && l.e === 'many' && l.to === e.to && l.why === e.why) l.list.push(e); else if (e.e === 'cash' && e.d < 0 && e.to >= 0 && e.why && e.why !== 'おねだり') o.push({ e: 'many', to: e.to, why: e.why, list: [e] }); else if (e.e === 'loan' && l && l.e === 'many') l.loans = (l.loans || []).concat(e); else o.push(e); } return o; }
async function tell(b, D) {
  const { A, stage } = st, P = st.P, k = K(), snd = (n, v = 1, r = 1) => A.sfx(n, 0, { volume: v, rate: r }), by = b.evBy, mine = mineSeat(by); let card = null; const list = group(b.ev);
  const panel = st.ov.querySelector('.lf-panel'), band0 = st.ov.querySelector('.lf-band'); let band = band0; if (stage.glow) stage.glow([]); stage.turn(-1);
  const goOn = async () => { if (!card) return; const c = card; card = null; const left = Math.max(c.end - performance.now(), 650 * st.h0); const bar = c.el.querySelector('.lf-bar i'); if (bar) bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: left, fill: 'forwards' }); await sleep(left, D, true); shut(c.el); await act(140 * k, D); };
  const stamp = (html, cls = '') => { if (!card) return; const s = el(`<span class="lf-stamp ${cls}">${html}</span>`); card.el.querySelector('.lf-get').append(s); if (!still()) s.animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' }); };
  if (panel) await leavePanel(panel, b, D);
  for (let q = 0; q < list.length; q++) {
    const e = list[q], p = e.p != null ? P[e.p] : null;
    switch (e.e) {
      case 'spin': {
        await goOn(); st.turn = by; const two = band && band.dataset.t === 'duelspin'; if (two) band.querySelectorAll('.lf-vs>span').forEach((x) => x.classList.toggle('on', +x.dataset.p === e.p));
        const ms = still() ? 0 : stage.spin(e.n, k, (v) => snd('PEG', .62 - v * .3, .82 + v * .5), { long: mine }); if (still()) stage.sync(P, e.n); else await sleep(ms + 180 * k, D); snd('KNOCK', .8, 1); stage.won(e.n, 960 * st.h0, k); if (band) light(band, e.n, e.p); await sleep(560 * st.h0, D); break;
      }
      case 'picked': if (still()) stage.sync(P, e.n); else await sleep(stage.turnTo(e.n, k), D); snd('KNOCK', .8); stage.won(e.n, 960 * st.h0, k); await sleep(560 * st.h0, D); break;
      case 'walk': await goOn(); if (e.path.length) { const ms = still() ? 0 : stage.walk(e.p, e.back ? e.path : e.path, P, k, (id, end) => snd('WOOD', end ? .75 : .5, end ? .85 : 1 + (id % 3) * .05)); await act(ms, D); p.pos = e.path[e.path.length - 1]; if (still()) stage.sync(P, 0); } break;
      case 'payday': tag(e.p, '給料日', 'pay'); snd('TURN', .5, 1.2); await act(180 * k, D); break;
      case 'pass': tag(e.p, TILES[e.id].title, 'bad'); await act(260 * k, D); break;
      case 'land': {
        const t = TILES[e.id], rest = list.slice(q + 1), asks = b.ask && b.evBy === b.turn && b.ask.t !== 'road1' && b.ask.t !== 'pick' && !rest.some((x) => x.e === 'walk' || x.e === 'land'); if (t.type === 'start' || t.type === 'fork' || (asks && !rest.length)) break;
        await act(120 * k, D); if (t.icon === 'dolphin' && stage.prop) stage.prop('dolphin', k || 1); if (t.icon === 'ship' && stage.prop) stage.prop('ship', k || 1); card = { el: landCard(t, e.p), p: e.p, end: performance.now() + (mineSeat(e.p) ? 4200 : 2300) * st.h0 }; snd('CARD', .8); await act(520 * k, D); break;
      }
      case 'cash': {
        const why = e.why === '給料' || e.why === '給料 2 倍' || e.why === '仕送り' || e.why === '利子' || !card ? e.why : ''; if (e.why === '前の家を売った') { stage.house(b_house(P, e.p), -1, k); p.house = -1; }
        p.money += e.d; float(e.p, `${why ? `<small>${E(why)}</small>` : ''}${signed(e.d)}`, e.d > 0 ? 'plus' : 'minus'); if (card && card.p === e.p) stamp(signed(e.d), e.d > 0 ? 'plus' : 'minus'); const to = e.d < 0 && e.to >= 0 ? e.to : -1; if (to >= 0) P[to].money -= e.d;
        const ms = still() ? 0 : e.d > 0 ? stage.money(-1, e.p, e.d, k, () => snd('CHIP', .45)) : stage.money(e.p, to, -e.d, k, () => snd('DEAL', .4)); if (e.d < 0) { count(e.p, p.money, 420 * k); snd('TAKE', .5); } await act(Math.min(ms * .55, 420 * k), D); if (e.d > 0) count(e.p, p.money, 480 * k); if (to >= 0) { await act(ms * .3, D); count(to, P[to].money, 480 * k); float(to, signed(-e.d), 'plus'); } await act(Math.max(380 * k, ms * .5), D); break;
      }
      case 'many': {
        let sum = 0; const each = e.list[0].d; for (const l of e.loans || []) { P[l.p].loans += l.n; P[l.p].money += l.n * LOAN; } let ms = 0; e.list.forEach((c, j) => { P[c.p].money += c.d; sum -= c.d; count(c.p, P[c.p].money, 420 * k); float(c.p, signed(c.d), 'minus'); if (!still()) ms = Math.max(ms, stage.money(c.p, e.to, 90, k, () => snd('CHIP', .4)) + j * 40); }); await act(ms * .7, D); P[e.to].money += sum; count(e.to, P[e.to].money, 520 * k); float(e.to, `<small>${E(e.why)}</small>${signed(sum)}`, 'plus'); if (card && card.p === e.to) stamp(`${signed(-each)}<i>× ${e.list.length}人</i>`, 'plus'); strip(); await act(620 * k, D); break;
      }
      case 'loan': p.loans += e.n; p.money += e.n * LOAN; snd('PEN', .8); float(e.p, `<small>借用書 ${e.n} 枚</small>${signed(e.n * LOAN)}`, 'loan'); if (card && card.p === e.p) stamp(`借用書 ${e.n} 枚`, 'loan'); count(e.p, p.money, 420 * k); strip(); await act(720 * k, D); break;
      case 'guard': { const j = p.cards.indexOf(2); if (j >= 0) p.cards.splice(j, 1); snd('CARD_FLIP'); await showCard(2, D, e.p); if (card) stamp('お守りが身代わり', 'plus'); strip(); break; }
      case 'perk': { const j = P[e.p] && P[e.p].job >= 0 ? P[e.p].job : b.players[e.p] ? b.players[e.p].job : -1; if (j >= 0 && JOBS[j]) tag(e.p, `${svg(JOBS[j].id)}特技`, 'perk'); flash(e.p); break; }
      case 'card': p.cards.push(e.c); p.cards.sort(); snd('DEAL'); if (card) stamp(mineSeat(e.p) ? `${svg(CARDS[e.c].id)}${CARDS[e.c].name}` : 'おたすけカード +1', 'card'); else float(e.p, 'カード +1', 'info'); strip(); side(); await act(420 * k, D); break;
      case 'mem': p.mem.push(e.m); snd('CARD_FLIP'); if (card) stamp(`${svg(MEM_ART[e.m])}${MEMORIES[e.m][0]}`, 'mem'); else float(e.p, '思い出 +1', 'info'); strip(); await act(480 * k, D); break;
      case 'child': p.kids += e.n; if (!still()) { const ms = stage.crew(e.p, P, k, () => snd('WOOD', .7, 1.4)); stage.fest(e.p, k); await act(ms, D); } else stage.crew(e.p, P, 0); strip(); break;
      case 'raise': p.raise += e.n; if (card) stamp(`給料 +${man(e.n * RAISE)}`, 'plus'); snd('TURN', .6, 1.3); flash(e.p); strip(); await act(520 * k, D); break;
      case 'goal': p.finish = e.k; if (card) stamp(`${e.k} 着`, 'rank'); if (!still()) stage.fest(e.p, k, true); snd('WIN', .6); stage.arrange(P, -1, k || .01); strip(); await act(700 * k, D); break;
      case 'again': await goOn(); tag(e.p, 'もう 1 回', 'info'); snd('TURN', .7); await act(620 * k, D); break;
      case 'repay': p.loans--; p.money -= LOAN; count(e.p, p.money, 420 * k); float(e.p, `<small>借用書を返した</small>${signed(-LOAN)}`, 'minus'); if (!still()) stage.money(e.p, -1, LOAN, k, () => snd('DEAL', .4)); strip(); await act(700 * k, D); break;
      case 'use': { const j = p.cards.indexOf(e.c); if (j >= 0) p.cards.splice(j, 1); if (e.c === 1) p.bonus = 1; if (e.c === 3) p.again = 1; strip(); side(); snd('CARD_FLIP'); await showCard(e.c, D, e.p); break; }
      case 'road': if (p.pos === START) p.road1 = e.k; else p.road2 = e.k; break;
      case 'job': p.job = e.j; strip(); flash(e.p); tag(e.p, `${svg(JOBS[e.j].id)}${JOBS[e.j].name}`, 'info'); snd('KNOCK', .8, 1.1); await act(820 * k, D); break;
      case 'marry': case 'cat': p.spouse = e.e === 'cat' ? 2 : 1; if (!still()) { const ms = stage.crew(e.p, P, k, () => snd('WOOD', .8, 1.3)); if (p.spouse === 1) stage.fest(e.p, k, true); await act(ms + 200 * k, D); } else stage.crew(e.p, P, 0); strip(); break;
      case 'house': p.house = e.h; if (!still()) { const ms = stage.house(e.h, e.p, k, () => snd('KNOCK', 1, .7)); await act(ms + 300 * k, D); } else stage.sync(P, 0); strip(); flash(e.p); break;
      case 'jackpot': if (!still()) stage.fest(e.p, k, true); tag(e.p, '1 等', 'pay'); snd('WIN', .7); await act(520 * k, D); break;
      case 'miss': tag(e.p, band && band.dataset.t === 'stockspin' ? 'そのまま' : 'はずれ', 'bad'); snd('BACK', .6); await act(760 * k, D); break;
      case 'vs': break;
      case 'win': tag(e.p, '勝ち', 'pay'); flash(e.p); if (band) band.querySelectorAll('.lf-vs>span').forEach((x) => x.classList.toggle('on', +x.dataset.p === e.p)); await act(420 * k, D); break;
      case 'final': await goOn(); if (band) { shut(band); band = null; } await reckon(b, D); break;
      default:
    }
  }
  await goOn(); if (band0) { await act(200 * k, D); shut(band0); }
}
const b_house = (P, i) => P[i].house;

/** 動きが終わった後の画面: 選ぶ画面・ルーレットの札・番の印 */
function settle() {
  const { A, b, stage } = st, old = [...st.ov.querySelectorAll('.lf-panel,.lf-band,.lf-final')]; if (stage.glow) stage.glow([]);
  // 同じ窓がもう出ている時はそのまま。替わる時は、前の窓を薄れさせて消す
  const put = (e, f) => { if (!e) return; e.__k = e.outerHTML; const o = old.findIndex((q) => q.__k === e.__k); if (o >= 0) { old.splice(o, 1); return; } st.ov.append(e); if (f) f(e); };
  try {
  if (b.done) { closeInfo(); stage.turn(-1); if (b.final) put(finalSheet(b)); return; } if (A.view.outcome) { stage.turn(-1); return; } stage.turn(b.turn);
  if (!b.ask) return; if (SPINS.has(b.ask.t)) { put(bandOf(b), (e) => pop(e, 'top')); return; }
  put(panelOf(b), (e) => { pop(e); animPanel(e, b); }); } finally { old.forEach(gone); } // 札の動きは、画面に入れてから掛ける(入れる前だと、Chrome・Edge で透明のまま残る)
}

// ------------------------------------------------------------ 盤の上に出す物
const pct = (i) => { const [x, y] = st.stage.at(i); return [x * 100, y * 100]; };
const clampP = (v, a, z) => Math.max(a, Math.min(z, v));
function pop(e, from) { if (still()) return; const at = 'translate(var(--tx,0),var(--ty,0))'; e.animate([{ transform: `${at} ${from === 'top' ? 'translateY(-24px)' : 'scale(.92)'}` }, { transform: at }], { duration: 300, easing: 'cubic-bezier(.3,.9,.4,1.2)' }); e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); } // 透け方は同じ速さで(はじめが速いと、1 コマで出たように見える)
/** 窓や札をしまう: 1 コマで消さず、上に重ねた別の層へ移して薄れさせる(移した後は、もう無い物として扱える) */
function gone(e) { if (!e || !e.isConnected) return; if (still() || document.hidden || e.parentNode !== st.ov) { e.remove(); return; } const g = st.ov.cloneNode(false); g.inert = true; g.append(e); st.ov.after(g); g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = () => g.remove(); setTimeout(() => g.remove(), 1200); }
const shut = gone;
/** ほかの字とかぶらない高さまで上げて置く(上に余りが無ければ下へ) */
function free(e) { const H = st.ov.clientHeight || 1, o = st.ov.getBoundingClientRect(), L = [...st.ov.querySelectorAll('.lf-fl,.lf-tag')].map((q) => q.__r).filter(Boolean); st.ov.append(e); const w = e.offsetWidth, h = e.offsetHeight, x = parseFloat(e.style.left) / 100 * o.width - w / 2; let y = parseFloat(e.style.top) / 100 * H - h; const y0 = y, hit = () => L.find((r) => x < r.x + r.w - 2 && x + w > r.x + 2 && y < r.y + r.h - 2 && y + h > r.y + 2); for (let q, n = 0; n < 12 && (q = hit()); n++) y = q.y - h; if (y < H * .02) { y = y0; for (let q, n = 0; n < 12 && (q = hit()); n++) y = q.y + q.h; } e.style.top = (y + h) / H * 100 + '%'; e.__r = { x, y, w, h }; }
function rise(e, ms) { const a = e.animate(still() ? [{ opacity: 1, transform: 'translate(-50%,-100%)' }, { opacity: 1, transform: 'translate(-50%,-100%)' }] : [{ opacity: 0, transform: 'translate(-50%,-40%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-100%) scale(1.12)', offset: .14 }, { opacity: 1, transform: 'translate(-50%,-105%) scale(1)', offset: .24 }, { opacity: 1, transform: 'translate(-50%,-140%)', offset: .8 }, { opacity: 0, transform: 'translate(-50%,-165%)' }], { duration: ms, fill: 'forwards' }); a.onfinish = () => e.remove(); setTimeout(() => e.remove(), ms + 1500); }
function float(i, html, cls) { const [x, y] = pct(i), e = el(`<b class="lf-fl ${cls}" data-i="${i}" style="left:${clampP(x, 8, 92)}%;top:${clampP(y, 12, 98)}%">${html}</b>`); free(e); rise(e, 1500 * st.h0); }
function tag(i, html, cls) { const [x, y] = pct(i), e = el(`<b class="lf-tag ${cls}" style="left:${clampP(x, 8, 92)}%;top:${clampP(y, 12, 98)}%">${html}</b>`); free(e); rise(e, 1500 * st.h0); }
function flash(i) { document.querySelectorAll(`.lf-pl[data-seat="${i}"],.mp-pl[data-mpseat="${i}"]`).forEach((e) => { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); }); }
const whoTag = (i) => `<span class="lf-who" style="--c:${CARS[i]}">${carPic(i)}${E(st.A.name(i))}</span>`;
const headOf = (t, i, title) => { const [bg, fg] = tintOf(t); return `<div class="lf-hd" style="background:${bg};color:${fg}">${whoTag(i)}<b>${E(title || t.title || t.label)}</b></div>`; };
const halfOf = (i) => (pct(i)[1] < 46 ? 'dn' : 'up');
/** 止まったマスの札 */
function landCard(t, i) { const title = t.type === 'payday' ? '給料日' : t.title || (t.type === 'child' ? '赤ちゃん' : t.label), e = el(`<div class="lf-card ${halfOf(i)}">${headOf(t, i, title)}<div class="lf-bd"><span class="lf-pic">${svg(t.icon)}</span><div><p>${E(t.type === 'payday' ? '' : t.text)}</p><div class="lf-get"></div></div></div><span class="lf-bar"><i></i></span></div>`); st.ov.append(e); pop(e); return e; }
/** 使ったカードを見せる */
async function showCard(c, D, i) { const C = CARDS[c], e = el(`<div class="lf-play ${halfOf(i)}"><div class="lf-pcard">${svg(C.id)}<b>${C.name}</b><small>${C.text}</small></div></div>`); st.ov.append(e); if (!still()) e.firstElementChild.animate([{ transform: 'translateY(60px) rotateY(180deg) scale(.5)', opacity: 0 }, { transform: 'rotateY(0) scale(1.05)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'ease-out' }); await sleep((mineSeat(i) ? 1100 : 1400) * st.h0, D, true); shut(e); await act(120 * K(), D); }
/** マスを押した時の説明 */
function tileTap(key) { if (!key || !/^sq/.test(key) ) return; const id = +key.slice(2); closeInfo(); const t = TILES[id], [x, y] = pct(key), i = st.b.turn; void i; const [bg, fg] = tintOf(t); const e = el(`<div class="lf-info ${y < 50 ? 'below' : 'above'}" data-noz style="left:${clampP(x, 24, 76)}%;top:${y}%"><div class="lf-hd" style="background:${bg};color:${fg}">${svg(t.icon)}<b>${E(t.title || t.label)}</b></div><p>${E(t.text.startsWith((t.title || t.label) + '。') ? t.text.slice((t.title || t.label).length + 1) : t.text)}</p></div>`); st.ov.append(e); st.pinfo = id; st.A.sfx('TAP'); if (!still()) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 }); }
function closeInfo() { st.ov.querySelectorAll('.lf-info').forEach(gone); st.pinfo = null; }

// ------------------------------------------------------------ 選ぶ画面
const opt = (m, html, cls = '') => { const { A } = st, ok = A.view.legal.includes(m), hu = A.view.human; return `<button class="lf-opt ${cls}" data-lm="${m}" ${hu && !ok ? 'disabled' : ''} ${hu ? '' : 'tabindex="-1"'}>${html}</button>`; };
const jobPay = (j) => (JOBS[j].perk.k === 'catch' ? `出した数×${JOBS[j].perk.n}万円` : man(JOBS[j].pay));
const jobCard = (m, j, small = '') => opt(m, `${small ? `<em>${small}</em>` : ''}${svg(JOBS[j].id)}<b>${JOBS[j].name}</b><span class="lf-pay">給料 <u>${jobPay(j)}</u></span><small>${JOBS[j].text}</small>`, 'lf-job');
const ROAD_C = ['#19b9d8', '#e2442f'];
function roadIds(at, k) { const o = []; let id = TILES[at].next[k]; const p = { road1: 0, road2: 0 }, r = TILES[id].road; while (id >= 0 && TILES[id].road === r) { o.push(id); id = nextOf(id, p); } return o; }
function panelOf(b) {
  const { A, stage } = st, a = b.ask, i = b.turn, p = b.players[i], t = TILES[p.pos]; let head = headOf(t, i), body = '', cls = '', half = halfOf(i);
  switch (a.t) {
    case 'road1': case 'road2': { const at = a.t === 'road1' ? START : FORK, L = [roadIds(at, 0), roadIds(at, 1)]; head = headOf(t, i, a.t === 'road1' ? '人生の出発' : t.title); body = `<div class="lf-opts two">${ROADS[at].map((r, k) => opt(M_CHOOSE + k, `<b style="--rc:${ROAD_C[k]}">${r.name}</b><span class="lf-tiles">${L[k].map((id) => `<i style="background:${tintOf(TILES[id])[0]}">${svg(TILES[id].icon)}</i>`).join('')}</span><small>${r.text}</small>`, 'lf-road')).join('')}</div>`; stage.glow([...L[0].map((x) => [x, ROAD_C[0]]), ...L[1].map((x) => [x, ROAD_C[1]])]); if (at === START) half = 'up'; break; }
    case 'job': body = `<div class="lf-opts three">${a.opts.map((j, k) => jobCard(M_CHOOSE + k, j)).join('')}</div>`; cls = 'jobs'; break;
    case 'jobchange': body = `<div class="lf-opts three">${a.opts.map((j, k) => jobCard(M_CHOOSE + k, j)).join('')}${p.job >= 0 ? jobCard(M_NO, p.job, '今の仕事') : opt(M_NO, '<b>転職しない</b>')}</div>`; cls = 'jobs'; break;
    case 'wedding': body = `<div class="lf-opts two">${opt(M_CHOOSE, `${svg('bride')}<b>結婚する</b><small>全員からご祝儀 100万円ずつ。式の費用 200万円をはらう。給料日ごとに +100万円</small>`, 'lf-wed')}${opt(M_CHOOSE + 1, `${svg('cat')}<b>ねこと暮らす</b><small>おたすけカード 2 枚と、思い出カード 1 枚をもらう</small>`, 'lf-wed')}</div>`; break;
    case 'house': { const disc = p.job >= 0 && JOBS[p.job].perk.k === 'disc', own = p.house >= 0 ? HOUSES[p.house].price : 0; cls = 'homes'; body = `<div class="lf-opts homes">${HOUSES.map((h, k) => { const o = b.players.findIndex((q) => q.house === k), pr = disc ? Math.round(h.price * .8 / 10) * 10 : h.price, need = Math.max(0, Math.ceil((pr - p.money - own) / LOAN)); return opt(M_CHOOSE + k, `<img src="${pic('house-' + k)}" alt="" draggable="false"><b>${h.name}</b><span class="lf-pr">${man(pr)}</span>${o >= 0 ? `<i class="lf-sold" style="background:${CARS[o]}">${E(A.name(o))}</i>` : need ? `<i class="lf-need">借用書 ${need} 枚</i>` : ''}`, 'lf-home' + (o >= 0 ? ' sold' : '')); }).join('')}${opt(M_NO, `<b>${p.house >= 0 ? '今の家のまま' : '買わない'}</b>`, 'lf-home no')}</div><p class="lf-note">最後に売る時は 1〜1.8 倍。${own ? `今の家は ${man(own)}で売れる。` : ''}</p>`; break; }
    case 'bet': case 'stock': body = `<p class="lf-txt">${E(t.text)}</p><div class="lf-opts ${a.opts.length > 3 ? 'four' : 'three'}">${a.opts.map((x, k) => opt(M_CHOOSE + k, `<b>${x ? man(x) : a.t === 'bet' ? 'かけない' : '買わない'}</b>`, 'lf-amt')).join('')}</div>`; break;
    case 'startup': body = `<p class="lf-txt">${E(t.text)}</p><div class="lf-opts two">${opt(M_CHOOSE, `<b>会社をつくる</b><small>${man(a.cost)}はらう</small>`, 'lf-amt')}${opt(M_CHOOSE + 1, '<b>やめておく</b>', 'lf-amt')}</div>`; break;
    case 'duel': body = `<p class="lf-txt">${E(t.text)}</p><div class="lf-opts five">${a.opts.map((j, k) => opt(M_CHOOSE + k, `${carPic(j)}<b>${E(A.name(j))}</b><small>${man(b.players[j].money)}</small>`, 'lf-foe')).join('')}</div>`; break;
    case 'pick': { cls = 'pick'; const L = []; let id = p.pos; for (let n = 1; n <= 10; n++) { const last = L[n - 2]; if (last != null && (TILES[last].stop && n > 1)) { L.push(last); continue; } const q = nextOf(id, p); id = q < 0 ? id : q; L.push(id); } head = `<div class="lf-hd" style="background:#f2d27e;color:#3a2a22">${whoTag(i)}<b>好きな数</b></div>`; body = `<div class="lf-opts ten">${L.map((x, n) => opt(M_PICK + n + 1, `<b>${n + 1}</b><i style="background:${tintOf(TILES[x])[0]};color:${tintOf(TILES[x])[1]}">${svg(TILES[x].icon)}<small>${TILES[x].label}</small></i>`, 'lf-n')).join('')}</div>`; stage.glow([...new Set(L)].map((x) => [x])); break; }
    default: return null;
  }
  const e = el(`<div class="lf-panel ${cls} ${half} ${A.view.human ? '' : 'watch'}" data-t="${a.t}" data-noz>${head}<div class="lf-pb">${body}</div></div>`);
  return e;
}
/** 選択肢の札を 1 枚ずつ配る。画面に入れた後に呼ぶ(入れる前に掛けると、Chrome・Edge で透明のまま残る)。
 *  動いている間は切り抜きだけにする(札が下へはみ出して、スクロール棒が一瞬出るのを防ぐ)。最後は必ず動きを終わらせて、札が見えるようにする */
function animPanel(e, b) {
  const a = b.ask; if (still() || !a || !/^(job|jobchange|house)$/.test(a.t)) return;
  const gap = a.t === 'house' ? 45 : 110, as = [...e.querySelectorAll('.lf-opt')].map((o, j) => { if (j < 3) st.A.sfx('DEAL', 90 + j * 110, { volume: .5 }); return o.animate([{ opacity: 0, transform: 'translateY(26px) rotate(3deg) scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: 90 + j * gap, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'backwards' }); });
  e.style.overflow = 'clip'; setTimeout(() => { as.forEach((x) => x.cancel()); e.style.overflow = ''; }, 400 + as.length * gap);
}
/** 選ばれた物を残して、ほかを消す */
async function leavePanel(e, b, D) {
  if (e.classList.contains('hand')) { gone(e); return; } const ev = b.ev, f = (n) => ev.find((x) => x.e === n), J = f('job'), H = f('house'), R = f('road'), N = f('picked'), W = f('marry') || f('cat'), V = f('vs'); let m = null; const opts = [...e.querySelectorAll('[data-lm]')];
  if (J) { const c = opts.find((o) => o.querySelector('b') && o.querySelector('b').textContent === JOBS[J.j].name); m = c && +c.dataset.lm; } else if (H) m = M_CHOOSE + H.h; else if (R) m = M_CHOOSE + R.k; else if (N) m = M_PICK + N.n; else if (W) m = M_CHOOSE + (W.e === 'cat' ? 1 : 0); else if (V && b.ask && b.ask.vs != null) { const c = opts.find((o) => o.querySelector('b') && o.querySelector('b').textContent === st.A.name(V.q)); m = c && +c.dataset.lm; } else m = st.A.lastMove;
  const pick = opts.find((o) => +o.dataset.lm === m); if (pick && !still()) { opts.forEach((o) => o.getAnimations().forEach((a) => a.finish())); void pick.offsetWidth; pick.classList.add('chosen'); opts.forEach((o) => { if (o !== pick) o.classList.add('fade'); }); await sleep((mineSeat(b.evBy) ? 260 : 520) * st.k, D); } shut(e);
}
/** ルーレットで決まる物: 出た数ごとの結果 */
function bandOf(b) {
  const a = b.ask, i = b.turn, t = TILES[b.players[i].pos]; let C = [];
  if (a.t === 'spin' || a.t === 'startspin') C = [[1, 10, `出た数×${a.mul}万円`]]; else if (a.t === 'lottery') C = [[1, 6, 'はずれ'], [7, 9, '200万円'], [10, 10, '2,000万円']]; else if (a.t === 'betspin') C = [[1, 5, signed(-a.x)], [6, 10, signed(a.x)]]; else if (a.t === 'stockspin') C = [[1, 3, '紙くず'], [4, 6, 'そのまま'], [7, 10, `${man(a.x * 2.5)}になる`]];
  const mid = a.t === 'duelspin' ? `<span class="lf-vs"><span data-p="${i}">${whoTag(i)}<b></b></span><em>${man(a.n)}</em><span data-p="${a.vs}">${whoTag(a.vs)}<b></b></span></span>` : `<span class="lf-odds">${C.map(([x, y, s]) => `<span data-a="${x}" data-z="${y}"><u>${x === y ? x : `${x}〜${y}`}</u>${s}</span>`).join('')}</span>`;
  return el(`<div class="lf-band" data-t="${a.t}">${a.t === 'duelspin' ? '' : whoTag(i)}<span class="lf-bt">${svg(t.icon)}<b>${E(t.title)}</b></span>${mid}</div>`);
}
function light(band, n, p) { band.querySelectorAll('.lf-odds>span').forEach((e) => e.classList.toggle('hit', n >= +e.dataset.a && n <= +e.dataset.z)); const v = band.querySelector(`.lf-vs>span[data-p="${p}"]>b`); if (v) v.textContent = n; }

// ------------------------------------------------------------ 決算
const COLS = [['cash', '現金'], ['house', '家'], ['kids', '子ども'], ['mem', '思い出'], ['loans', '借用書']];
function finalSheet(b, anim) {
  const F = b.final.slice().sort((x, y) => (anim ? x.i - y.i : x.rank - y.rank)), row = (f) => { const p = b.players[f.i], cell = (k, h) => `<span class="lf-fc ${k}" data-k="${k}"><small>${COLS.find((c) => c[0] === k)[1]}</small>${h}</span>`; return `<div class="lf-fr" data-i="${f.i}" data-rank="${f.rank}"><span class="lf-rk">${f.rank}</span><span class="lf-fn">${carPic(f.i)}<b>${E(st.A.name(f.i))}</b></span>${cell('cash', `<b>${man(f.cash)}</b>`)}${cell('house', p.house >= 0 ? `<img src="${pic('house-' + p.house)}" alt="" title="${HOUSES[p.house].name}"><b>${man(f.house)}</b><u>${f.spin <= 3 ? '×1' : f.spin <= 7 ? '×1.3' : '×1.8'}</u>` : '<b class="no">0</b>')}${cell('kids', p.kids ? `${svg('baby')}<b>${man(f.kids)}</b>` : '<b class="no">0</b>')}${cell('mem', p.mem.length ? `<span class="lf-ms ${p.mem.length > 4 ? 'many' : ''}">${p.mem.map((m) => `<i class="lf-mm" data-v="${MEMORIES[m][1]}" title="${MEMORIES[m][0]} ${man(MEMORIES[m][1])}"><q>${svg(MEM_ART[m])}<b>${MEMORIES[m][1]}</b></q></i>`).join('')}</span>` : '<b class="no">0</b>')}${cell('loans', f.loans ? `<b class="bad">${man(f.loans)}</b>` : '<b class="no">0</b>')}<b class="lf-tt" data-v="${f.total}">${man(f.total)}</b></div>`; };
  return el(`<div class="lf-final n${F.length}" data-noz><div class="lf-hd"><b>決算</b></div><div class="lf-fl0"><div class="lf-fh"><span></span><span></span>${COLS.map((c) => `<span>${c[1]}</span>`).join('')}<span>合計</span></div>${F.map(row).join('')}</div></div>`);
}
async function reckon(b, D) {
  const { A } = st, k = K(); if (still()) { st.ov.append(finalSheet(b)); await sleep(2600 * st.h0, D, true); return; } const e = finalSheet(b, true); st.ov.append(e); pop(e); A.sfx('CARD'); const rows = [...e.querySelectorAll('.lf-fr')], F = b.final, sum = F.map(() => 0); e.classList.add('live');
  const show = (r, c) => { const x = r.querySelector(`[data-k="${c}"]`); x.classList.add('on'); x.animate([{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220 * k, easing: 'ease-out' }); }, tot = (r, v) => { const i = +r.dataset.i, t = r.querySelector('.lf-tt'), f = sum[i]; sum[i] += v; const to = sum[i], t0 = performance.now(), ms = 420 * k; t.classList.add('on'); const g = () => { if (!t.isConnected || sum[i] !== to) return; const u = Math.min(1, (performance.now() - t0) / ms); t.textContent = man(u < 1 ? Math.round((f + (to - f) * u) / 10) * 10 : to); if (u < 1) requestAnimationFrame(g); }; g(); };
  await sleep(500 * k, D, true);
  for (const c of ['cash', 'house', 'kids', 'mem', 'loans']) {
    if (c === 'mem') { rows.forEach((r) => r.querySelector('[data-k="mem"]').classList.add('on')); const N = Math.max(...rows.map((r) => r.querySelectorAll('.lf-mm').length)); await sleep(260 * k, D, true); for (let n = 0; n < N; n++) { rows.forEach((r) => { const m = r.querySelectorAll('.lf-mm')[n]; if (m) { m.classList.add('open'); tot(r, +m.dataset.v); } }); A.sfx('CARD_FLIP', 0, { volume: .8, rate: 1 + n * .05 }); await sleep((n > 5 ? 330 : 520) * k, D, true); } continue; }
    let any = false; for (const r of rows) { const f = F.find((x) => x.i === +r.dataset.i); show(r, c); if (f[c]) { any = true; tot(r, f[c]); A.sfx(c === 'loans' ? 'TAKE' : 'CHIP', 0, { volume: .6 }); await sleep((c === 'house' ? 330 : 110) * k, D, true); } } await sleep((any ? 420 : 120) * k, D, true);
  }
  // 順位どおりに並べ替える
  const box = e.querySelector('.lf-fl0'), y0 = new Map(rows.map((r) => [r, [r.offsetLeft, r.offsetTop]])); rows.sort((x, y) => x.dataset.rank - y.dataset.rank).forEach((r) => box.append(r)); rows.forEach((r) => { const [x, y] = y0.get(r); r.animate([{ transform: `translate(${x - r.offsetLeft}px,${y - r.offsetTop}px)` }, { transform: 'none' }], { duration: 560 * k, easing: 'cubic-bezier(.3,.9,.3,1)' }); }); A.sfx('SHUFFLE', 0, { volume: .5 }); await sleep(560 * k, D); e.classList.remove('live'); e.classList.add('ranked'); A.sfx('WIN', 0, { volume: .5 }); await sleep(1700 * k, D, true);
}

function onTap(d) {
  const { A } = st; if (!A.view.human || A.view.outcome || st.pending || (st.run && !st.run.dead)) return; if (d.spin != null) return A.view.legal.includes(0) && A.play(0); if (d.lm != null && A.view.legal.includes(+d.lm)) { A.sfx('TAP'); return A.play(+d.lm); }
}

// ------------------------------------------------------------ 平面の盤(立体が使えない時)
const F = { root: null, el: null };
const fx = (x) => (x / M.W + .5) * 100, fz = (z) => (z / M.D + .5) * 100;
function wheelFace(px) { const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), R = px / 2, C = M.WCOL; g.translate(R, R); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2; g.fillStyle = C[k % 5]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a - Math.PI / 10, a + Math.PI / 10); g.fill(); g.strokeStyle = '#f3e6c6'; g.lineWidth = px * .008; g.stroke(); g.save(); g.rotate(a + Math.PI / 2); g.translate(0, -R * .72); g.font = `900 ${px * .125}px "Zen Maru Gothic"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = px * .02; g.strokeStyle = '#3a2a22'; g.lineJoin = 'round'; g.strokeText(k + 1, 0, 0); g.fillStyle = '#fffaf0'; g.fillText(k + 1, 0, 0); g.restore(); } return c; }
const seatAt = (P, i) => { const p = P[i], o = M.SPOT[p.pos]; if (p.pos === GOAL && p.finish) { const [x, z] = M.PARK[p.finish - 1]; return [x, z, .6]; } const L = P.map((q, k) => (q.pos === p.pos ? k : -1)).filter((k) => k >= 0), k = L.indexOf(i), n = L.length; if (n < 2) return [o.x, o.z, 1]; const c = n > 3 ? 2 : 1, r = Math.ceil(n / c); return [o.x + ((k % c) - (c - 1) / 2) * .62, o.z + (Math.floor(k / c) - (r - 1) / 2) * (r > 2 ? .4 : .56), n > 2 ? .62 : .85]; };
export const flat = {
  mount(b, A, html, onTap2, o) {
    A.board(`<div class="lf-flat"><div class="lf-fb"><div class="lf-fz"></div><canvas class="lf-fc0"></canvas><button class="lf-fspin" data-spin="1" ${o.spin ? '' : 'disabled'} aria-label="ルーレットを回す"><canvas></canvas><i></i></button><div class="lf-fcars">${b.players.map((_, i) => `<span class="lf-fcar" data-c="${i}">${carPic(i)}</span>`).join('')}</div></div></div>`, (d, e) => onTap2(d, e)); const root = document.querySelector('#boardwrap .lf-flat'); if (!root) return undefined; F.root = root; F.P = st.P;
    const c = root.querySelector('.lf-fc0'), q = 92; c.width = M.W * q; c.height = M.D * q; const paint = () => { const g = c.getContext('2d'); g.setTransform(q, 0, 0, q, c.width / 2, c.height / 2); M.drawBoard(g, { turn: 0 }); }; paint(); document.fonts.load('900 40px "Zen Maru Gothic"', M.LABELS).then(() => c.isConnected && paint(), () => {});
    const w = root.querySelector('.lf-fspin canvas'), s = wheelFace(420); w.width = w.height = 420; w.getContext('2d').drawImage(s, 0, 0); root.querySelector('.lf-fb').addEventListener('click', (e) => { if (e.target.closest('button,.lf-ov *')) return; const r = c.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width - .5) * M.W, z = ((e.clientY - r.top) / r.height - .5) * M.D; let bi = null, bd = .8; TILES.forEach((t) => { const d = Math.hypot(M.SPOT[t.id].x - x, M.SPOT[t.id].z - z); if (d < bd) { bd = d; bi = 'sq' + t.id; } }); o.tap(bi); }); return root.querySelector('.lf-fb');
  },
  finish() { if (F.root) F.root.getAnimations({ subtree: true }).forEach((a) => { if (a.id === 'lf') try { a.finish(); } catch (e) {} }); },
  car: (i) => F.root.querySelector(`[data-c="${i}"]`),
  sync(P, last) { F.P = P; P.forEach((_, i) => this.lay(P, i)); F.root.querySelectorAll('.lf-fhome').forEach((e) => e.remove()); P.forEach((p, i) => { if (p.house >= 0) this.home(p.house, i); }); if (last) { F.a = (last - 1) * -36; F.root.querySelector('.lf-fspin canvas').style.transform = `rotate(${F.a}deg)`; } },
  lay(P, i) { const [x, z, s] = seatAt(P, i), e = this.car(i); e.style.left = fx(x) + '%'; e.style.top = fz(z) + '%'; e.style.setProperty('--s', s); },
  arrange(P) { P.forEach((_, i) => this.lay(P, i)); }, turn(i) { F.root.querySelectorAll('.lf-fcar').forEach((e) => e.classList.toggle('on', +e.dataset.c === i)); },
  walk(i, path, P, k, step) { const e = this.car(i), ids = [P[i].pos, ...path], fr = []; path.forEach((b, q) => M.leg(ids[q], b, 6).forEach(([x, z], j) => { if (j || !q) fr.push({ left: fx(x) + '%', top: fz(z) + '%' }); })); const ms = (200 * path.length + 150) * k, a = e.animate(fr, { duration: ms, easing: 'ease-in-out' }); a.id = 'lf'; path.forEach((id, q) => setTimeout(() => step && step(id, q === path.length - 1), ms * (q + 1) / path.length)); const Q = P.map((p, j) => (j === i ? Object.assign({}, p, { pos: path[path.length - 1] }) : p)); setTimeout(() => { if (e.isConnected) Q.forEach((_, j) => this.lay(Q, j)); }, ms - 30); return ms; },
  spin(n, k, tick, o = {}) { // 立体と同じ計算の動き
    const c = F.root.querySelector('.lf-fspin canvas'), U = 36, a0 = F.a || 0, r = SP.choose(-a0 / U + .5, n, { long: o.long !== false }), ms = r.dur * 1000 * k, fr = []; for (let t = 0; t <= r.dur; t += 1 / 60) fr.push({ transform: `rotate(${-(SP.at(r, t).s - .5) * U}deg)` }); const e = r.s[r.s.length - 1]; fr.push({ transform: `rotate(${-(e - .5) * U}deg)` }); F.a = -(e - .5) * U; c.style.transform = `rotate(${F.a}deg)`; c.animate(fr, { duration: ms }).id = 'lf';
    let l = Math.floor(r.s[0]), lt = -1; r.s.forEach((s, i) => { const q = Math.floor(s), t = i * SP.STEP; if (q !== l && t - lt > .042) { lt = t; const v = SP.at(r, t).v; setTimeout(() => tick(Math.min(1, Math.abs(v) / 26)), t * 1000 * k); } l = q; }); return ms;
  },
  turnTo(n, k) { const c = F.root.querySelector('.lf-fspin canvas'), a0 = F.a || 0; let a1 = (n - 1) * -36; while (a1 - a0 > 180) a1 -= 360; while (a1 - a0 < -180) a1 += 360; F.a = a1; c.style.transform = `rotate(${a1}deg)`; c.animate([{ transform: `rotate(${a0}deg)` }, { transform: `rotate(${a1}deg)` }], { duration: 300 * k, easing: 'ease-in-out' }).id = 'lf'; return 300 * k; },
  won(n, ms, k) { const c = M.drawWedge(n, 360), z = M.WEDGE.z / M.WEDGE.h * 100, at = (y, s) => ({ transform: `translate(-50%,-50%) translateY(${y}%) scale(${s})` }); F.root.querySelectorAll('.lf-fwon').forEach((e) => e.remove()); c.className = 'lf-fwon'; c.style.cssText = `left:${fx(M.WHEEL[0])}%;top:${fz(M.WHEEL[1])}%;width:${M.WEDGE.w / M.W * 100}%`; F.root.querySelector('.lf-fb').append(c); const a = c.animate(k ? [at(z, 1), Object.assign(at(0, 2.3), { offset: .2 }), Object.assign(at(0, 2.1), { offset: .3 }), Object.assign(at(0, 2.1), { offset: .75 }), at(z, 1)] : [at(0, 2.1), at(0, 2.1)], { duration: ms, easing: 'ease-in-out', fill: 'forwards' }); a.onfinish = () => c.remove(); setTimeout(() => c.remove(), ms + 1500); },
  money(from, to, amt, k, snd) { const n = Math.max(2, Math.min(9, Math.round(amt / 120) + 1)), p = (i) => { const e = this.car(i); return [parseFloat(e.style.left), parseFloat(e.style.top)]; }, a = from >= 0 ? p(from) : null, b = to >= 0 ? p(to) : null; for (let j = 0; j < n; j++) { const A0 = a || [b[0] + (j % 3 - 1) * 4, b[1] - 24], A1 = b || [a[0] + (j % 3 - 1) * 4, a[1] - 24], e = el('<i class="lf-bill">万</i>'); F.root.querySelector('.lf-fb').append(e); const q = e.animate([{ left: A0[0] + '%', top: A0[1] + '%', opacity: 0 }, { opacity: 1, offset: .2 }, { left: A1[0] + '%', top: A1[1] + '%', opacity: b ? 1 : 0, rotate: '200deg' }], { duration: 520 * k, delay: j * 60 * k, fill: 'both' }); q.onfinish = () => { e.remove(); if (snd && j % 2 === 0) snd(); }; } return (520 + 60 * (n - 1)) * k; },
  crew: () => 0, home(h, i) { const [x, z] = M.LOTS[h], e = el(`<span class="lf-fhome" data-h="${h}" style="left:${fx(x)}%;top:${fz(z - .14)}%;--c:${CARS[i]}"><img src="${pic('house-' + h)}" alt=""></span>`); F.root.querySelector('.lf-fcars').before(e); return e; },
  house(h, i, k, snd) { const o = F.root.querySelector(`[data-h="${h}"]`); if (o) o.remove(); if (i < 0) return 0; const e = this.home(h, i), a = e.animate([{ transform: 'translate(-50%,-50%) translateY(-90px)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,-50%) scale(1.06,.92)', offset: .75 }, { transform: 'translate(-50%,-50%)' }], { duration: 520 * k }); a.id = 'lf'; if (snd) setTimeout(snd, 320 * k); return 520 * k; },
  fest(i, k) { const e = this.car(i), x = parseFloat(e.style.left), y = parseFloat(e.style.top), C = ['#c8452f', '#e2ab2b', '#4f8f77', '#33597f']; for (let j = 0; j < 18; j++) { const c = el(`<i class="lf-conf" style="background:${C[j % 4]};left:${x}%;top:${y}%"></i>`), r = j * 2.4; F.root.querySelector('.lf-fb').append(c); c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(r) * 60}px,${-50 - (j % 5) * 14}px) rotate(${j * 40}deg)`, opacity: 1, offset: .4 }, { transform: `translate(${Math.cos(r) * 80}px,40px) rotate(${j * 90}deg)`, opacity: 0 }], { duration: 1200 * k }).onfinish = () => c.remove(); } return 800 * k; },
  glow(list) { F.root.querySelectorAll('.lf-glow').forEach((e) => e.remove()); if (!list.length) return; F.root.querySelector('.lf-fz').insertAdjacentHTML('afterend', `<svg class="lf-glow" viewBox="${-M.W / 2} ${-M.D / 2} ${M.W} ${M.D}">${list.map(([id, c]) => `<path d="M${M.shapeOf(id, .04).map((p) => p.map((v) => v.toFixed(2)).join()).join('L')}Z" fill="none" stroke="${c || '#19b9d8'}" stroke-width=".1"/>`).join('')}</svg>`); },
  at(i) { if (i === 'wheel') return [fx(M.WHEEL[0]) / 100, fz(M.WHEEL[1]) / 100]; if (typeof i === 'string') { const o = M.SPOT[+i.slice(2)]; return [fx(o.x) / 100, fz(o.z) / 100]; } const e = this.car(i); return [parseFloat(e.style.left) / 100, parseFloat(e.style.top) / 100 - .03]; },
};
const renderLife = window.T3D ? window.T3D.wrap('life', (b, A) => life(b, A, flat)) : (b, A) => life(b, A, flat);
renderLife.leave = leaveLife;
window.RENDER.life = renderLife;
void sleepers; void INTEREST;
