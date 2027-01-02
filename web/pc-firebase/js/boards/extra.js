/* 麻雀・人生すごろく・スピード・ソリティア(PC 版で描いた盤。規則は持たない) */
(() => {
  const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const RK = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r));
  const SU = ['♠', '♥', '♦', '♣'];
  const cardHtml = (c, attrs = '', cls = '') => c ? `<span class="pcard f ck${c.r - 2} cs${c.s} ${c.s === 1 || c.s === 2 ? 'r' : ''} ${cls}" ${attrs}><i>${RK(c.r)}</i><i>${SU[c.s]}</i><b>${SU[c.s]}</b></span>` : `<span class="pcard empty ${cls}" ${attrs}></span>`;
  const backHtml = (attrs = '', cls = '') => `<span class="pcard back ${cls}" ${attrs}></span>`;

  // ---------------------------------------------------------------- スピード
  // 実物と同じに、手札の 4 つの場所は動かさない: 出した札は台札へ低く運んでぺたんと置き、空いた所へ、自分の山の上の札を返しながら置く。
  // 台札は重なっていく(下の札が少しずつずれて見える)。台札を替える時は、2 人が自分の山から同時にめくる
  const sp = { h: -1, moves: -1, slot: [[], []], pile: [[], []], wait: new Map() };
  function spKeep(b, A) {
    if (sp.h !== A.handle) Object.assign(sp, { h: A.handle, moves: -1, slot: [[null, null, null, null], [null, null, null, null]], pile: [[], []], wait: new Map() });
    const old = { fresh: sp.moves < 0 || A.view.moves < sp.moves, slot: sp.slot, top: sp.pile.map((p) => (p.length ? p[p.length - 1].c : null)) };
    sp.slot = b.hands.map((hand, s) => { const a = old.slot[s].map((c) => (hand.some((x) => x.c === c) ? c : null)); hand.forEach((x) => { if (a.includes(x.c)) return; const i = a.indexOf(null); if (i < 0) a.push(x.c); else a[i] = x.c; }); return a; });
    sp.pile = b.tops.map((c, i) => { const p = sp.pile[i], k = p.findIndex((x) => x.c === c.c); return k >= 0 ? p.slice(0, k + 1) : [...p, c].slice(-3); });
    sp.moves = A.view.moves; return old;
  }
  function spSetup() {
    if (DESK.HOW.speed) return;
    FLY.paper('speed', { pace: .8, lift: .27, drop: 1.9 });
    // 始まり: 切って、半分を相手へ渡す → 2 人が自分の山から 4 枚ずつ並べる → 同時に 1 枚ずつ、真ん中へめくる
    DESK.HOW.speed = { skip: '.srow .pcard.f', cuts: 4 };
    DESK.after.speed = (w, A, t, { later }) => {
      const me = A.view.board.me, dim = [...w.querySelectorAll('.srow.my .dim')]; dim.forEach((e) => e.classList.remove('dim')); let end = 0;
      [me, 1 - me].forEach((s, k) => {
        const st = w.querySelector(`.srow[data-s="${s}"] .stack`);
        w.querySelectorAll(`.srow[data-s="${s}"] .pcard.f`).forEach((e, i) => { const at = t + k * 42 + i * (96 + k * 7), ms = 300; end = Math.max(end, at + ms); later(at, () => { const a = FLY.play(e, st, A, { back: 'pcard', ms, lift: .3 }); A.sfx('CARD', a, { volume: k ? .22 : .34 }); }); });
      });
      const go = end + 170, ms = 430; later(go, () => { let a = 0; [0, 1].forEach((i) => { a = FLY.play(w.querySelector(`.sptop[data-tgt="${i}"] .pcard:last-child`), w.querySelector(`.srow[data-s="${i}"] .stack`), A, { back: 'pcard', ms, lift: .42 }); }); A.sfx('CARD', a, { volume: .8 }); });
      later(go + ms - 10, () => dim.forEach((e) => e.classList.add('dim')));
      return go + ms;
    };
  }
  function speed(b, A) {
    spSetup();
    const me = b.me, op = 1 - me, SEAT = 1000000, PLAY = 100, old = spKeep(b, A);
    const mine = new Map();
    for (const m of A.view.legal) { const code = m % SEAT; if (code >= PLAY) { const card = (code - PLAY) >> 1, tgt = (code - PLAY) & 1; (mine.get(card) || mine.set(card, []).get(card)).push([tgt, m]); } }
    const reset = A.view.legal.find((m) => m % SEAT === 0);
    const sel = A.sel && A.sel.speed != null ? A.sel.speed : null;
    A.strip(['あなた', A.name(op)].map((n, k) => { const s = k ? op : me; return `<div class="pl ${b.lastMover === s ? 'turn' : ''}"><span class="dot" style="background:${k ? '#3F78C4' : '#C8463C'}"></span><span class="who"><span class="nm">${E(k ? n : A.name(me))}</span><span class="nt">山札 ${b.reserves[s]}枚</span></span><span class="num">${b.hands[s].length + b.reserves[s]}</span></div>`; }).join(''));
    // 手札は決まった 4 つの場所に置く。空いた所は、空いたまま残す
    const row = (s, one) => sp.slot[s].map((c) => { const x = c != null && b.hands[s].find((q) => q.c === c); return x ? one(x) : cardHtml(null, 'aria-hidden="true"', s === me ? 'spgap' : 'sm spgap'); }).join('');
    const opRow = row(op, (c) => cardHtml(c, `data-cc="${c.c}"`, 'sm'));
    // 手で置いた札は、1 枚ごとに少しずつずれて傾く
    const lay = (c) => `style="transform:translate(${(DESK.jit(c.c, 2) * 2.6).toFixed(2)}%,${(DESK.jit(c.c, 3) * 1.9).toFixed(2)}%) rotate(${(DESK.jit(c.c, 1) * 4.2).toFixed(2)}deg)"`;
    const tops = b.tops.map((c, i) => { const can = sel != null && (mine.get(sel) || []).some(([t]) => t === i), p = sp.pile[i]; return `<span class="sptop" data-tgt="${i}">${p.map((x, k) => cardHtml(x, `data-cc="${x.c}" ${lay(x)}`, `big ${can && k === p.length - 1 ? 'can' : ''}`)).join('')}</span>`; }).join('');
    // 出せる札の明るさは、台札へ着いてから替える(着く前に、次に出せる札が分からないように)。引いた札は、置いてから
    const lit = new Map([...document.querySelectorAll('#boardwrap .srow.my [data-card]')].map((e) => [+e.dataset.card, e.classList.contains('dim')])), t0 = performance.now(), turned = [0, 1].filter((i) => old.top[i] !== b.tops[i].c).length;
    if (turned && !old.fresh && !A.reduce) for (const c of b.hands[me]) sp.wait.set(c.c, t0 + (lit.has(c.c) ? (turned > 1 ? 345 : 235) : 350) * A.speed);
    const shade = (c) => (sp.wait.get(c) > t0 ? lit.get(c) ?? false : !mine.has(c));
    const myRow = row(me, (c) => cardHtml(c, `data-card="${c.c}" data-cc="${c.c}"`, `${mine.has(c.c) ? 'tap' : ''} ${shade(c.c) ? 'dim' : ''} ${sel === c.c ? 'on' : ''}`));
    const stock = (s, cls) => `<span class="sres" style="--th:${Math.min(9, b.reserves[s] * .45)}px">${backHtml('', `${cls} stack ${b.reserves[s] ? '' : 'gone'}`)}<span class="cnt">${b.reserves[s]}</span></span>`;
    A.board(`<div class="felt-table speed"><div class="srow op" data-s="${op}">${stock(op, 'sm')}${opRow}</div><div class="srow mid">${tops}</div><div class="srow my" data-s="${me}">${stock(me, '')}${myRow}</div></div>`, (d) => {
      if (d.card != null) {
        const opts = mine.get(+d.card) || []; if (!opts.length) return;
        if (opts.length === 1) { A.sel = null; return A.play(opts[0][1]); }
        A.sel = { speed: +d.card }; return A.redraw();
      }
      if (d.tgt != null && sel != null) { const o = (mine.get(sel) || []).find(([t]) => t === +d.tgt); A.sel = null; if (o) return A.play(o[1]); return A.redraw(); }
    });
    A.drag({ src: '[data-card]', dst: '[data-tgt]', drop: (sEl, dEl) => { const o = (mine.get(+sEl.dataset.card) || []).find(([t]) => t === +dEl.dataset.tgt); if (o) { A.sel = null; A.play(o[1]); } } });
    document.querySelectorAll('#boardwrap .srow.my [data-card]').forEach((e) => { const c = +e.dataset.card, t = sp.wait.get(c) - t0; if (t > 0 && e.classList.contains('dim') === mine.has(c)) A.later(t / A.speed, () => { if (e.isConnected) e.classList.toggle('dim', !mine.has(c)); }); });
    if (!old.fresh) speedMove(b, A, old);
    A.acts([{ label: '台札を替える', move: reset ?? -1, enabled: reset != null }]);
  }
  function speedMove(b, A, old) {
    const wr = document.getElementById('boardwrap'), was = DESK.was, put = [0, 1].filter((i) => old.top[i] !== b.tops[i].c); if (!put.length) return;
    const turn = put.length > 1, drop = A.takeDrop(), stack = (s) => wr.querySelector(`.srow[data-s="${s}"] .stack`); let at = 0;
    for (const i of put) {
      const c = b.tops[i].c, el = wr.querySelector(`.sptop[data-tgt="${i}"] .pcard:last-child`), w = was && was.hand.get(String(c)), from = old.slot[0].includes(c) ? 0 : old.slot[1].includes(c) ? 1 : turn ? i : Math.max(0, b.lastMover);
      const d = w && drop && drop.items.find((x) => x.el && +x.el.dataset.cc === c), r = d && d.rect, p = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, rot: drop.rot, z: 1 } : w || stack(from);
      at = Math.max(at, FLY.play(el, p, A, { cut: 3, held: !!d, back: w ? null : 'pcard', ...(turn ? { ms: 400, lift: .4 } : {}) }));
    }
    A.sfx('CARD', at, { volume: turn ? .9 : b.lastMover === b.me ? .85 : .6 });
    // 空いた所へ、山の上の札を返して置く(もう一方の手で、出すのと続けて)
    b.hands.forEach((hand, s) => hand.forEach((c) => {
      if (old.slot[s].includes(c.c)) return; const el = wr.querySelector(`.srow[data-s="${s}"] [data-cc="${c.c}"]`), more = b.reserves[s] > 0;
      const t = FLY.play(el, stack(s), A, { cut: 3, back: 'pcard', ms: 270, lift: .3, delay: more ? 80 : 0, wait: more }); A.sfx('CARD', t, { volume: s === b.me ? .3 : .18 });
    }));
  }

  // ---------------------------------------------------------------- ソリティア(クロンダイク・スパイダー)
  let solRO = null;
  // 前回の札の大きさ。描き直した盤に最初から入れて、描き直しの間も札(と数字)の大きさが変わらないようにする
  const solLastW = {};
  const solWStyle = (cols) => (solLastW[cols] ? ` style="--sol-w:${solLastW[cols]}px"` : '');
  function fitSolitaire() {
    const sol = document.querySelector('#boardwrap .felt-table.sol');
    if (!sol) return;
    const topEl = sol.querySelector('.soltop'), tabEl = sol.querySelector('.soltab');
    const cols = sol.classList.contains('spider') ? 10 : 7;
    // 札が大きすぎると盤が外枠より広がるので、外枠の幅も上限にする
    const solW = Math.min(sol.clientWidth || 640, (sol.parentElement && sol.parentElement.clientWidth) || 9999), solH = sol.clientHeight || 420;
    const cardW = Math.floor(Math.max(cols > 7 ? 24 : 36, Math.min(100, (solW - 60) / (cols + 0.5), solH * 0.165)));
    sol.style.setProperty('--sol-w', cardW + 'px');
    solLastW[cols] = cardW;
    const cardH = cardW * 1.4;
    const topH = topEl ? topEl.offsetHeight : cardH + 6;
    const tabH = Math.max(110, (tabEl && tabEl.clientHeight ? tabEl.clientHeight : solH - topH - 36) - 6);
    // 縦持ちのスマホは下が大きく空くので、重なりを浅くして数字を見やすく(入りきらない時は下の計算で詰まる)
    const up = MOBUI.upright(), defClose = cardW * (up ? 0.24 : 0.16), defOpen = cardW * (up ? 0.52 : 0.37);
    sol.querySelectorAll('.spile').forEach((pile) => {
      const cards = [...pile.querySelectorAll('.pcard.pil')];
      if (cards.length <= 1) {
        pile.style.removeProperty('--sol-close');
        pile.style.removeProperty('--sol-open');
        return;
      }
      let cGaps = 0, oGaps = 0;
      for (let i = 1; i < cards.length; i++) {
        if (cards[i - 1].classList.contains('open')) oGaps++;
        else cGaps++;
      }
      const needSpan = cGaps * defClose + oGaps * defOpen;
      const availSpan = Math.max(16, tabH - cardH - 4);
      if (needSpan > availSpan && needSpan > 0) {
        const k = availSpan / needSpan;
        const stepClose = defClose * k, stepOpen = defOpen * k;
        pile.style.setProperty('--sol-close', (stepClose - cardH).toFixed(2) + 'px');
        pile.style.setProperty('--sol-open', (stepOpen - cardH).toFixed(2) + 'px');
      } else {
        pile.style.removeProperty('--sol-close');
        pile.style.removeProperty('--sol-open');
      }
    });
  }
  function watchSolitaire() {
    fitSolitaire();
    const solEl = document.querySelector('#boardwrap .felt-table.sol');
    if (solEl && typeof ResizeObserver !== 'undefined') {
      if (solRO) solRO.disconnect();
      solRO = new ResizeObserver(() => fitSolitaire());
      solRO.observe(solEl);
    }
  }
  // ---- ソリティアの動き: 手でつまんで運ぶ。1 枚なら持ち上げて置く。束なら上の札をつまみ、下の札ほど少し遅れてついて来て、そろって置かれる。
  // 札をどけた後に、下から出てきた裏の札をめくる。山札は返しながら横へ置き、捨て札は下の札を左へ寄せて重ねる
  const SOL = { h: -1, waste: [], n: 0 };
  const sq = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, rot: 0, z: 1 }), lim = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), soft = (t) => { t = lim(t); return t * t * (3 - 2 * t); };
  const solZone = (e) => { const p = e.closest('[data-dest]'); return p ? 'd' + p.dataset.dest : 'w'; };
  const solThick = (n) => `--th:calc(var(--sol-w,60px)*${Math.min(.13, n * .0042).toFixed(4)})`;
  function solSetup() {
    if (DESK.HOW.solitaire) return;
    FLY.paper('solitaire', { pace: .94, lift: .3, drop: 1.7 });
    // 配り方: 列を左から右へ 1 枚ずつ、1 段ずつ重ねていく(列ごとにまとめて配らない)
    DESK.HOW.solitaire = { cuts: 5, order: ({ field }) => field.map((e) => { const l = e.closest('.spile'), c = l ? [...l.querySelectorAll('.pil')].indexOf(e) : 0; return { e, k: c * 100 + (l ? [...l.parentElement.children].indexOf(l) : 0) }; }).sort((a, b) => a.k - b.k).map(({ e }) => ({ e })) };
  }
  // 描き直す前の札の場所を覚えておく
  function solSnap(A) {
    const wr = document.getElementById('boardwrap'), on = SOL.h === A.handle && !!(wr && wr.querySelector('.felt-table.sol')), cards = new Map(), st = on && wr.querySelector('[data-draw] .pcard.back');
    if (on) wr.querySelectorAll('[data-cid]').forEach((e) => cards.set(+e.dataset.cid, { el: e, zone: solZone(e), p: sq(e.getBoundingClientRect()) }));
    return { on, cards, stock: st ? sq(st.getBoundingClientRect()) : null, stockN: on ? SOL.n : 0 };
  }
  // 完成: 組札を 1 組ずつ机へ運び、手でなでて横に広げる(下の A はその場に残り、上の札ほど遠くまで行く)
  function solWin(A, t0) {
    const wr = document.getElementById('boardwrap'), rows = [...wr.querySelectorAll('.solwin>div')].map((r) => [...r.children].map((e) => [e, sq(e.getBoundingClientRect())]));
    const kg = rows.map((_, i) => { const e = wr.querySelector(`[data-dest="${2 + i}"] [data-cid]`); return [e, sq(e.getBoundingClientRect())]; }), nat = { w: rows[0][0][0].offsetWidth, h: rows[0][0][0].offsetHeight };
    rows.forEach((row, i) => {
      const [k, from] = kg[i], at = t0 + 190 + i * 130, a = row[0][1], end = row[12][1], w = solWay(from, a, false), T = w.T * .92, go = at + T * .93, S = 330;
      A.later(at, () => { k.closest('.slot').innerHTML = `<span class="pcard empty under"><b>${SU[i]}</b></span>`; });
      FLY.act(null, a, A, { T, delay: at, wait: true, gone: true, thick: a.w * .055, front: FLY.look(k), nat, N: 14, q: w.q });
      row.forEach(([e, p], j) => { const X = end.x - a.x, d = p.x - a.x; FLY.act(e, p, A, { T: S, delay: go, wait: true, plain: true, front: FLY.look(e), nat, N: 12, q: (t) => ({ x: Math.min(X * soft(t * 1.02), d) - d, y: 0, z: 0 }) }); });
      A.sfx('CARD', at + T * .88, { volume: .5 }); A.sfx('DEAL', go + 20, { volume: .3 });
    });
  }
  // 指で放した所。束は、傾いたまま 1 つの物として持っている
  function solDropAt(drop) {
    const m = new Map(), it = ((drop && drop.items) || []).filter((i) => i.cid != null); if (!it.length) return m;
    const L = Math.min(...it.map((i) => i.rect.left)), T = Math.min(...it.map((i) => i.rect.top)), cx = (L + Math.max(...it.map((i) => i.rect.left + i.rect.width))) / 2, cy = (T + Math.max(...it.map((i) => i.rect.top + i.rect.height))) / 2, a = (drop.rot || 0) * Math.PI / 180;
    for (const i of it) { const x = i.rect.left + i.rect.width / 2 - cx, y = i.rect.top + i.rect.height / 2 - cy; m.set(+i.cid, { x: cx + x * Math.cos(a) - y * Math.sin(a), y: cy + x * Math.sin(a) + y * Math.cos(a), w: i.rect.width, h: i.rect.height, rot: drop.rot || 0, z: 1 }); }
    return m;
  }
  // 運ぶ道すじ: t = 0〜1 の時の、着く所からのずれ。lag = 束の下の札の遅れ
  function solWay(from, to, held, lag = 0) {
    const P = FLY.paper('solitaire'), dx = from.x - to.x, dy = from.y - to.y, L = Math.hypot(dx, dy), h = to.h, H = h * (held ? .2 : P.lift), bow = held ? 0 : L * .045, px = L ? dy / L : 0, py = L ? -dx / L : 0, r0 = from.rot || 0;
    return { T: ((held ? 165 : 225) + Math.sqrt(L / h) * (held ? 60 : 84)) * P.pace, q: (t) => {
      const p = FLY.hand(Math.pow(lim((t - lag) / (.92 - lag)), held ? .7 : .88)), s = Math.sin(Math.PI * p) * bow;
      return { x: dx * (1 - p) + px * s, y: dy * (1 - p) + py * s, z: H * (held ? 1 : soft(t / .26)) * (1 - Math.pow(lim((t - (held ? .1 : .42)) / (held ? .72 : .46)), P.drop)), r: r0 * (1 - soft(t / .7)) };
    } };
  }
  const solLag = (i, n, held) => (held ? 0 : .11 * i / Math.max(4, n - 1));
  // l = [{ e, p: 着く所, from, held }](上から下の順)。机に触れる時刻を返す
  function solCarry(l, A) {
    const n = l.length, held = l[0].held; if (n === 1) return FLY.play(l[0].e, l[0].from, A, { held, cut: 1 });
    const T = solWay(l[0].from, l[0].p, held).T, fr = l.map((c) => [FLY.look(c.e), { w: c.e.offsetWidth, h: c.e.offsetHeight }]);
    l.forEach((c, i) => FLY.act(c.e, c.p, A, { T, plain: i < n - 1, cut: 1, front: fr[i][0], nat: fr[i][1], N: 14, q: solWay(c.from, c.p, held, solLag(i, n, held)).q }));
    return T * .88;
  }
  // 盤を描き直した後に、前の場所から今の場所へ動かす。o.drew = 山札をめくった、o.deal = 全部の列に配った、o.back = 捨て札を山へ戻した
  function solMove(A, snap, o = {}) {
    const drop = A.takeDrop(), wr = document.getElementById('boardwrap'); if (!snap.on || A.reduce) return 0;
    const at = solDropAt(drop), runs = new Map(), opened = [], drawn = [], settle = [], st = wr.querySelector('[data-draw] .pcard'), stock = st ? sq(st.getBoundingClientRect()) : snap.stock; let land = 0;
    for (const c of [...wr.querySelectorAll('[data-cid]')].map((e) => ({ e, id: +e.dataset.cid, zone: solZone(e), p: sq(e.getBoundingClientRect()) }))) {
      const old = snap.cards.get(c.id), d = at.get(c.id);
      if (!old) { if (c.e.classList.contains('deep')) continue; (o.drew || o.deal ? drawn : opened).push(c); continue; }
      if (old.zone !== c.zone || d) { const k = old.zone + c.zone; (runs.get(k) || runs.set(k, []).get(k)).push({ ...c, from: d || FLY.take(c.e) || old.p, held: !!d }); continue; }
      if (!FLY.flying(c.e) && Math.hypot(old.p.x - c.p.x, old.p.y - c.p.y) > 1) settle.push([c, old.p]);
    }
    const ctx = DESK.poseCtx(wr), by = settle.map(([c, p]) => [c, p, DESK.measure(c.e, ctx)]);
    for (const l of runs.values()) land = Math.max(land, solCarry(l, A));
    // 山札から: 返しながら置く。スパイダーは、左の列から 1 枚ずつ配る
    drawn.forEach((c, i) => { const t = FLY.play(c.e, stock, A, { back: 'pcard', cut: drawn.length > 1 ? 1 : 3, ms: o.deal ? 300 : 290, lift: .3, delay: i * (o.deal ? 50 : 65), wait: i > 0 }); if (!i) land = t; else A.sfx(o.deal ? 'DEAL' : 'CARD', t, { volume: o.deal ? .45 : .3 }); });
    // 選んだ札の持ち上げ・戻しは短く、列の詰まりと捨て札の寄せは手で押すくらいの速さ
    for (const [c, p, sn] of by) { const d = Math.hypot(p.x - c.p.x, p.y - c.p.y); FLY.slip(c.e, p, A, { ms: d < 22 && Math.abs(p.x - c.p.x) < 1 ? 110 : 190, snap: sn }); }
    for (const c of opened) { const t0 = o.openAt ? o.openAt(c) : land * .62; A.sfx('CARD_FLIP', t0 + 130, { volume: .4 }); FLY.flip(c.e, 'pcard', A, { delay: t0, ms: 290, cut: opened.length > 1 ? 1 : 3 }); }
    if (o.back) land = solTurnBack(A, snap, st);
    if (land) A.land(land);
    return land;
  }
  // 捨て札を山へ戻す: 広がっている 3 枚をそろえ、束ごと持ち上げて裏へ返し、山札の所に置く
  function solTurnBack(A, snap, st) {
    const l = [...snap.cards.values()].filter((c) => c.zone === 'w').sort((a, b) => a.p.x - b.p.x), to = sq(st.getBoundingClientRect()); if (!l.length) return 0;
    const P = FLY.paper('solitaire'), n = SOL.n, p0 = l[0].p, top = l[l.length - 1], th = Math.max(1.5, Math.min(.13, n * .0042) * to.w), meet = l.length > 1 ? 120 : 0, side = (c, i) => (i ? FLY.look(c.el) : `<span class="solpk" style="--th:${th.toFixed(1)}px">${FLY.look(c.el)}</span>`);
    l.forEach((c, i) => FLY.act(null, p0, A, { T: meet + 20, plain: true, gone: true, N: 8, front: side(c, i), nat: { w: p0.w, h: p0.h }, q: (t) => ({ x: (c.p.x - p0.x) * (1 - FLY.hand(Math.min(1, t * 1.15))), y: 0, z: 0 }) }));
    const T = 400 * P.pace, dx = p0.x - to.x, dy = p0.y - to.y, slot = st.closest('.thk'); if (slot) slot.classList.remove('thk');
    FLY.act(st, to, A, { T, delay: meet, wait: true, thick: th, axis: 'y', cut: 1, front: FLY.look(st), back: FLY.look(top.el), nat: { w: st.offsetWidth, h: st.offsetHeight }, N: 16, done: () => { if (slot) slot.classList.add('thk'); }, q: (t) => { const p = FLY.hand(t); return { x: dx * (1 - p), y: dy * (1 - p), z: to.w * .22 * Math.sin(Math.PI * lim(t * 1.02)), a: () => 180 - 180 * FLY.hand((t - .06) / .82) }; } });
    return meet + T * .95;
  }

  // 札を選ぶと少し持ち上がるので、ダブルタップの2回目は1枚上の札(同じ列)に当たることがある。
  // 選んでから 0.45 秒以内に同じ列を押したら、別の札を選び直さず、選んだ札のダブルタップとして扱う
  let solSelAt = 0;
  const solQuickAgain = () => performance.now() - solSelAt < 450;
  function solitaire(b, A) {
    solSetup(); if (b.variant === 'spider') return spider(b, A);
    const SEAT = 1000000, seat = b.me;
    const legal = new Set(A.view.legal);
    const enc = (src, n, dest) => seat * SEAT + src * 10000 + n * 100 + dest;
    const sel = A.sel && A.sel.sol ? A.sel : null;
    A.strip(b.others.map(([i, f, g]) => `<div class="pl ${i === seat ? 'turn' : ''}"><span class="dot" style="background:${['#C8463C', '#3F78C4', '#3E9B63', '#E0AE36', '#7A5AC0', '#5A3A22'][i]}"></span><span class="who"><span class="nm">${E(A.name(i))}</span><span class="nt">${g ? 'やめた' : `組札 ${f}/52`}</span></span></div>`).join(''));
    const destsFor = (src, n) => { const out = []; for (let d = 2; d <= 12; d++) if (legal.has(enc(src, n, d))) out.push(d); return out; };
    const hl = new Set(sel ? destsFor(sel.src, sel.n) : []);
    // 組札・捨て札・列の下には、その下にある物(1 つ小さい札・枠)を置いておく(札を運んでいる間に、置き場が空に見えないように)
    // 全部そろったら、4 組を机に広げて A から K まで見せる(最後の K が組札に乗ってから)
    const snap = solSnap(A), won = b.foundN.every((n) => n === 13), show = won && snap.on && !A.reduce && snap.cards.size > 0 && !SOL.won; SOL.won = won;
    const found = b.found.map((f, i) => { const c = won && !show ? null : f[0], r = c && (c.r === 14 ? 1 : c.r); return `<div class="slot ${hl.has(2 + i) ? 'can' : ''}" data-dest="${2 + i}">${!c || r === 1 ? `<span class="pcard empty under"><b>${SU[i]}</b></span>` : cardHtml({ r: r === 2 ? 14 : r - 1, s: c.s }, '', 'under')}${c ? cardHtml(c, `data-cid="${c.c}" data-src="${2 + i}" data-n="1"`) : ''}</div>`; }).join('');
    const stock = `<div class="slot ${b.stock ? 'thk' : ''}" style="${solThick(b.stock)}" data-draw="1">${b.stock ? backHtml('data-draw="1"', 'tap') : `<span class="pcard empty redo" data-draw="1">${legal.has(seat * SEAT) ? '↻' : ''}</span>`}</div>`;
    // 捨て札は上の 3 枚を左から右へ少しずつずらして重ね、下の 2 枚の数字・マークも見えるようにする。それより下の札は、左端の札の真下に重なっている
    const n0 = snap.on ? SOL.n : 0;
    const vis = b.waste.slice(-3), topI = vis.length - 1, log = SOL.h === A.handle ? SOL.waste : [], k0 = vis.length ? log.findIndex((c) => c.c === vis[0].c) : -1;
    SOL.waste = !vis.length ? [] : [...(k0 >= 0 ? log.slice(0, k0) : b.wasteN > vis.length ? log : []), ...vis];
    const deep = SOL.waste.slice(-6, -3);
    const waste = `<div class="slot waste ${b.wasteN > 3 ? 'thk' : ''}" style="${solThick(b.wasteN - 3)}"><span class="pcard empty under"></span>${deep.map((c) => cardHtml(c, `data-cid="${c.c}"`, 'under deep')).join('')}${vis.map((c, i) => cardHtml(c, `data-cid="${c.c}" ${i === topI ? 'data-src="1" data-n="1"' : ''}`, `${i === topI ? 'tap' : ''} ${sel && sel.src === 1 && i === topI ? 'on' : ''}`)).join('')}</div>`;
    const piles = b.piles.map((p, k) => {
      const closed = p.length - b.open[k];
      return `<div class="spile ${hl.has(6 + k) ? 'can' : ''}" data-dest="${6 + k}"><span class="pcard empty under">K</span>${p.length ? p.map((c, i) => i < closed ? backHtml('', 'pil') : cardHtml(c, `data-cid="${c.c}" data-src="${6 + k}" data-n="${p.length - i}"`, `pil open tap ${sel && sel.src === 6 + k && p.length - i <= sel.n ? 'on' : ''}`)).join('') : ''}</div>`;
    }).join('');
    const autoMove = (src, n) => {
      const ds = destsFor(src, n), f = ds.find((x) => x < 6) ?? ds[0];
      if (f != null) { A.sel = null; A.play(enc(src, n, f)); return true; }
      return false;
    };
    A.board(`<div class="felt-table sol"${solWStyle(7)}><div class="soltop">${stock}${waste}<span class="grow"></span>${found}</div><div class="soltab${won ? ' solwin' : ''}">${won ? [0, 1, 2, 3].map((k) => `<div>${Array.from({ length: 13 }, (_, i) => cardHtml({ r: i ? i + 1 : 14, s: k }, `style="--i:${i}"`)).join('')}</div>`).join('') : piles}</div></div>`, (d, el) => {
      if (d.draw != null) { if (legal.has(seat * SEAT)) { A.sel = null; A.play(seat * SEAT); } return; }
      if (d.src != null) {
        const src = +d.src, n = +d.n;
        // もう一度(同じ札、またはダブルタップで同じ列の別の札に当たった時): 組札へ。置けなければ置ける列へ
        if (sel && sel.src === src && (sel.n === n || solQuickAgain())) {
          if (autoMove(sel.src, sel.n)) return;
          A.sel = null; return A.redraw();
        }
        if (sel) { const dest = +(el.closest('[data-dest]') || {}).dataset?.dest; if (dest && legal.has(enc(sel.src, sel.n, dest))) { A.sel = null; return A.play(enc(sel.src, sel.n, dest)); } }
        if (destsFor(src, n).length) { A.sel = { sol: 1, src, n }; solSelAt = performance.now(); return A.redraw(); }
        A.sel = null; return A.redraw();
      }
      // 選んだ札は少し持ち上がるので、2回目のクリックが同じ列の地に当たった時も「もう一度押した」とみなす
      if (d.dest != null && sel && +d.dest === sel.src) { if (autoMove(sel.src, sel.n)) return; A.sel = null; return A.redraw(); }
      if (d.dest != null && sel) { const m = enc(sel.src, sel.n, +d.dest); A.sel = null; if (legal.has(m)) return A.play(m); return A.redraw(); }
    });
    // ダブルクリック: 1回目で札を選び(盤を描き直す)、2回目で上の「同じ札をもう一度」の処理が組札(無ければ置ける列)へ動かす。
    // 描き直しでブラウザの dblclick は届かないので使わない(届いた時に2回動かないよう、消しておく)
    watchSolitaire();
    SOL.h = A.handle; SOL.n = b.stock;
    const put = solMove(A, snap, { drew: b.stock < n0, back: b.stock > n0 && !b.wasteN });
    if (show) solWin(A, put);
    solDrag(A, legal, enc);
    // 盤の下のボタンは置かない(やめる=右の「降参」、組札へ=ダブルクリック、配る=山札をタップ)
    A.acts([]);
  }
  let spiDealAt = 0, spiStuck = '';
  function solDrag(A, legal, enc) {
    A.drag({
      src: '[data-src]',
      dst: '[data-dest]',
      getStack: (sEl) => {
        const src = +sEl.dataset.src, n = +sEl.dataset.n;
        if (src >= 6 && n > 1 && sEl.parentElement) {
          return [...sEl.parentElement.querySelectorAll('[data-src]')].filter((el) => +el.dataset.n <= n);
        }
        return [sEl];
      },
      canDrop: (sEl, dEl) => legal.has(enc(+sEl.dataset.src, +sEl.dataset.n, +dEl.dataset.dest)),
      drop: (sEl, dEl) => {
        const m = enc(+sEl.dataset.src, +sEl.dataset.n, +dEl.dataset.dest);
        if (legal.has(m)) { A.sel = null; A.play(m); }
      },
    });
  }

  // スパイダー: 10 列。同じマークで K〜A がそろうと自動で組札(左上の 8 か所)へ。山札は全部の列に 1 枚ずつ配る。
  function spider(b, A) {
    const SEAT = 1000000, seat = b.me;
    const legal = new Set(A.view.legal);
    const enc = (src, n, dest) => seat * SEAT + src * 10000 + n * 100 + dest;
    const rk = (c) => (c.r === 14 ? 1 : c.r);
    const sel = A.sel && A.sel.spi ? A.sel : null;
    A.strip(b.others.map(([i, f, g]) => `<div class="pl ${i === seat ? 'turn' : ''}"><span class="dot" style="background:${['#C8463C', '#3F78C4', '#3E9B63', '#E0AE36', '#7A5AC0', '#5A3A22'][i]}"></span><span class="who"><span class="nm">${E(A.name(i))}</span><span class="nt">${g ? 'やめた' : `組 ${f}/8`}</span></span></div>`).join(''));
    const destsFor = (src, n) => { const out = []; for (let d = 6; d <= 15; d++) if (legal.has(enc(src, n, d))) out.push(d); return out; };
    const hl = new Set(sel ? destsFor(sel.src, sel.n) : []);
    const snap = solSnap(A);
    const canDeal = legal.has(seat * SEAT);
    const stock = `<div class="slot ${b.stock ? 'thk' : ''}" style="${solThick(b.stock * .6)}" data-draw="1">${b.stock ? `<span class="pcard back tap ${canDeal ? '' : 'dim'}" data-draw="1"><em class="deals">${b.deals}</em></span>` : '<span class="pcard empty" data-draw="1"></span>'}</div>`;
    const done = Array.from({ length: 8 }, (_, i) => `<div class="slot" data-done="${i}"><span class="pcard empty under"></span>${b.done[i] != null ? cardHtml({ r: 13, s: b.done[i] }) : ''}</div>`).join('');
    const runOf = (p, open) => { let n = p.length ? 1 : 0; for (let i = p.length - 1; i > p.length - open; i--) { const a = p[i - 1], c = p[i]; if (a.s === c.s && rk(a) === rk(c) + 1) n++; else break; } return n; };
    const piles = b.piles.map((p, k) => {
      const closed = p.length - b.open[k], run = runOf(p, b.open[k]);
      return `<div class="spile ${hl.has(6 + k) ? 'can' : ''}" data-dest="${6 + k}"><span class="pcard empty under"></span>${p.length ? p.map((c, i) => i < closed ? backHtml('', 'pil')
        : p.length - i <= run ? cardHtml(c, `data-cid="${c.c}" data-src="${6 + k}" data-n="${p.length - i}"`, `pil open tap ${sel && sel.src === 6 + k && p.length - i <= sel.n ? 'on' : ''}`)
        : cardHtml(c, `data-cid="${c.c}"`, 'pil open')).join('') : ''}</div>`;
    }).join('');
    // 置き先の候補: 同じマークの上 > ほかの札の上 > 空いた列
    const bestDest = (src, n) => {
      const ds = destsFor(src, n); if (!ds.length) return null;
      const p = b.piles[src - 6], first = p[p.length - n];
      const score = (d) => { const q = b.piles[d - 6]; if (!q.length) return 0; return q[q.length - 1].s === first.s ? 2 : 1; };
      return ds.slice().sort((x, y) => score(y) - score(x))[0];
    };
    const autoMove = (src, n) => { const d = bestDest(src, n); if (d != null) { A.sel = null; A.play(enc(src, n, d)); return true; } return false; };
    A.board(`<div class="felt-table sol spider"${solWStyle(10)}><div class="soltop">${stock}<span class="grow"></span>${done}</div><div class="soltab">${piles}</div></div>`, (d, el) => {
      // 前の 10 枚が配り終わるまでは、次の配札をしない(QA PC-SPI-02: 続けて押すと 50→40→30 枚と 2 回配られた)
      if (d.draw != null) { if (canDeal && performance.now() - spiDealAt > 400 && !(typeof animUntil !== 'undefined' && performance.now() < animUntil)) { spiDealAt = performance.now(); A.sel = null; A.play(seat * SEAT); } return; }
      if (d.src != null) {
        const src = +d.src, n = +d.n;
        if (sel && sel.src === src && (sel.n === n || solQuickAgain())) { if (autoMove(sel.src, sel.n)) return; A.sel = null; return A.redraw(); }
        if (sel) { const dest = +(el.closest('[data-dest]') || {}).dataset?.dest; if (dest && legal.has(enc(sel.src, sel.n, dest))) { A.sel = null; return A.play(enc(sel.src, sel.n, dest)); } }
        if (destsFor(src, n).length) { A.sel = { spi: 1, src, n }; solSelAt = performance.now(); return A.redraw(); }
        A.sel = null; return A.redraw();
      }
      // 選んだ札は少し持ち上がるので、2回目のクリックが同じ列の地に当たった時も「もう一度押した」とみなす
      if (d.dest != null && sel && +d.dest === sel.src) { if (autoMove(sel.src, sel.n)) return; A.sel = null; return A.redraw(); }
      if (d.dest != null && sel) { const m = enc(sel.src, sel.n, +d.dest); A.sel = null; if (legal.has(m)) return A.play(m); return A.redraw(); }
    });
    watchSolitaire();
    // 山札も動かせる札も無くなったら、そのことを知らせる(QA PC-SPI-03: 「あなたの番です」のままで、詰んだのか分からなかった)
    if (A.view.human && !A.view.outcome && ![...legal].some((m) => Math.floor(m / SEAT) === seat && m % SEAT !== 1)) {
      const key = A.handle + ':' + A.view.moves;
      if (spiStuck !== key) { spiStuck = key; A.cut({ text: '動かせる札がありません', sub: '右の「降参」で終わりにできます', tone: 'dark', ms: 2200, afterAnim: true }); }
    }
    const fin = snap.on && b.done.length > SOL.done && !A.reduce ? spiDone(b, A, snap) : null;
    SOL.h = A.handle; SOL.n = b.stock; SOL.done = b.done.length;
    solMove(A, snap, { deal: b.last === 0, openAt: fin && fin.openAt });
    solDrag(A, legal, enc);
    A.acts([]);
  }
  // 13 枚そろった: 動かした札が列に着いてから、下の A から順に 1 枚ずつ組札の置き場へ重ね、最後に K が乗る
  function spiDone(b, A, snap) {
    const wr = document.getElementById('boardwrap'), slot = wr.querySelector(`[data-done="${b.done.length - 1}"]`), kEl = slot && slot.lastElementChild, left = new Set([...wr.querySelectorAll('[data-cid]')].map((e) => +e.dataset.cid));
    const rank = (e) => { const r = +(/\bck(\d+)/.exec(e.className) || [])[1] + 2; return r === 14 ? 1 : r; }, gone = [...snap.cards].filter(([id]) => !left.has(id)).map(([id, c]) => ({ ...c, id, r: rank(c.el) })).sort((x, y) => y.r - x.r); if (!kEl || gone.length < 12) return null;
    const last = Math.max(0, b.last || 0) % 1000000, src = 'd' + Math.floor(last / 10000), dest = last ? 'd' + last % 100 : gone[0].zone, home = gone.filter((c) => c.zone === dest), tail = home[home.length - 1], gap = home.length > 1 ? (tail.p.y - home[0].p.y) / (home.length - 1) : gone[0].p.w * .37;
    // 配った札でそろった時は、その札も山札から来る
    if (!last) for (let r = 13; r >= 1; r--) if (!gone.some((c) => c.r === r)) { gone.splice(13 - r, 0, { r, zone: 's', p: snap.stock || home[0].p, html: cardHtml({ r: r === 1 ? 14 : r, s: b.done[b.done.length - 1] }) }); break; }
    const at = solDropAt(A.takeDrop()), moved = gone.filter((c) => c.zone !== dest), rest = (c) => { const i = moved.indexOf(c); return i < 0 ? c.p : { ...tail.p, y: tail.p.y + gap * (i + 1) }; };
    const held = moved.length && at.has(moved[0].id), ways = moved.map((c, i) => solWay(at.get(c.id) || c.p, rest(c), held, solLag(i, moved.length, held))), T1 = moved.length ? ways[0].T : 0, to = sq(kEl.getBoundingClientRect()), n = gone.length, step = 32, fly = 250, t0 = T1 + 70, end = t0 + (n - 1) * step + fly, look = gone.map((c) => FLY.look(c.el || c.html)), nat = { w: to.w, h: to.h };
    gone.forEach((c, i) => { const p = rest(c), k = moved.indexOf(c), T = t0 + (n - 1 - i) * step; FLY.act(null, p, A, { T, plain: true, gone: true, front: look[i], nat, N: k < 0 ? 1 : Math.ceil(T / 20), q: k < 0 ? () => ({ x: 0, y: 0 }) : (t) => ways[k].q(Math.min(1, t * T / T1)) }); });
    for (let i = n - 1; i >= 0; i--) { const p = rest(gone[i]), at0 = t0 + (n - 1 - i) * step, T = end - at0, k = i === 0, w = solWay(p, to, false); FLY.act(k ? kEl : null, to, A, { T, delay: at0, wait: true, plain: true, gone: !k, front: k ? FLY.look(kEl) : look[i], nat, N: Math.ceil(T / 20), q: (t) => w.q(Math.min(1, t * T / fly)) }); if (!k && i % 3 === 0) A.sfx('CARD', at0 + fly * .88, { volume: .3 }); }
    A.sfx('CARD', end - fly * .12, { volume: .9 }); if (T1) A.land(T1 * .88);
    return { openAt: (c) => (c.zone === dest ? t0 + (n - 1) * step + 90 : T1 * .6) };
  }

  // ---------------------------------------------------------------- 麻雀
  const HON = ['東', '南', '西', '北', '白', '發', '中'];
  const KAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const PIN = { 1: [[15, 20]], 2: [[15, 11], [15, 29]], 3: [[8, 9], [15, 20], [22, 31]], 4: [[9, 11], [21, 11], [9, 29], [21, 29]], 5: [[9, 10], [21, 10], [15, 20], [9, 30], [21, 30]], 6: [[9, 8], [21, 8], [9, 20], [21, 20], [9, 32], [21, 32]], 7: [[7, 7], [15, 11], [23, 15], [9, 24], [21, 24], [9, 33], [21, 33]], 8: [[9, 7], [21, 7], [9, 15.5], [21, 15.5], [9, 24.5], [21, 24.5], [9, 33], [21, 33]], 9: [[7, 8], [15, 8], [23, 8], [7, 20], [15, 20], [23, 20], [7, 32], [15, 32], [23, 32]] };
  const SOU = { 2: [[15, 11], [15, 29]], 3: [[15, 11], [9, 29], [21, 29]], 4: [[9, 11], [21, 11], [9, 29], [21, 29]], 5: [[8, 11], [22, 11], [15, 20], [8, 29], [22, 29]], 6: [[7, 11], [15, 11], [23, 11], [7, 29], [15, 29], [23, 29]], 7: [[15, 7], [7, 20], [15, 20], [23, 20], [7, 33], [15, 33], [23, 33]], 8: [[6, 11], [12, 11], [18, 11], [24, 11], [6, 29], [12, 29], [18, 29], [24, 29]], 9: [[7, 8], [15, 8], [23, 8], [7, 20], [15, 20], [23, 20], [7, 32], [15, 32], [23, 32]] };
  const isRedTile = (id, red) => red && (id === 16 || id === 52 || id === 88);
  function tileFace(id, red) {
    const t = id >> 2, r = isRedTile(id, red);
    if (t >= 27) {
      const h = HON[t - 27];
      if (h === '白') return '';
      return `<text x="15" y="28" font-family="Yuji Boku,serif" font-size="21" text-anchor="middle" fill="${h === '發' ? '#1F7A45' : h === '中' ? '#C8362E' : '#15151A'}">${h}</text>`;
    }
    const n = t % 9 + 1, suit = Math.floor(t / 9);
    if (suit === 0) return `<text x="15" y="18" font-family="Yuji Boku,serif" font-size="14" text-anchor="middle" fill="${r ? '#C8362E' : '#15151A'}">${KAN[n - 1]}</text><text x="15" y="35" font-family="Yuji Boku,serif" font-size="14" text-anchor="middle" fill="#C8362E">萬</text>`;
    if (suit === 1) return PIN[n].map(([x, y], i) => { const big = n === 1, rr = big ? 9 : n <= 4 ? 5 : n <= 6 ? 4.2 : 3.6; const col = r ? '#C8362E' : n === 1 ? '#C8362E' : [ '#2F5FD0', '#1F7A45', '#C8362E'][i % 3]; return `<circle cx="${x}" cy="${y}" r="${rr}" fill="#fff" stroke="${col}" stroke-width="${big ? 2.4 : 1.6}"/><circle cx="${x}" cy="${y}" r="${rr * 0.4}" fill="${col}"/>`; }).join('');
    if (n === 1) return `<path d="M15 8c5 0 8 4 8 9 0 6-4 9-8 15-4-6-8-9-8-15 0-5 3-9 8-9z" fill="#1F7A45"/><circle cx="12.5" cy="15" r="1.6" fill="#fff"/><path d="M15 16v14M11 30h8" stroke="#C8362E" stroke-width="1.8"/>`;
    return SOU[n].map(([x, y], i) => `<rect x="${x - 1.6}" y="${y - 6.5}" width="3.2" height="13" rx="1.6" fill="${r || (n === 9 && i % 3 === 1) || (n === 7 && i === 0) || (n === 5 && i === 2) ? '#C8362E' : '#1F7A45'}"/><path d="M${x - 1.6} ${y}h3.2" stroke="#fff" stroke-width=".7"/>`).join('');
  }
  // 牌の絵(SVG)。今は使っていない(牌の画像は tools/mahjong_tiles/)
  const tileArt = (id, red) => `<svg viewBox="0 0 30 40" aria-hidden="true"><rect x="0" y="0" width="30" height="40" rx="4" fill="url(#xIv)" stroke="#B9AC8C" stroke-width=".8"/>${tileFace(id, red)}</svg>`;
  // 画像の名前: 種類(0〜33)。赤の五は r4・r13・r22。裏は back
  const tileKey = (id, red) => (isRedTile(id, red) ? 'r' : '') + (id >> 2);
  window.__mjTileArt = { art: tileArt, keys: [...Array.from({ length: 34 }, (_, t) => [String(t), t * 4, false]), ['r4', 16, true], ['r13', 52, true], ['r22', 88, true]] };
  // 画面の牌は、前もって作った画像(牌の絵+金色の厚み+影)。その場で CSS の影(drop-shadow)を計算しないので、卓の描き直しが軽い
  let mjPreloaded = false;
  const tileImg = (key) => {
    // 最初の 1 回で全部の牌を読んでおく(配る時に牌が遅れて出ないように)
    if (!mjPreloaded) { mjPreloaded = true; window.__mjTileArt.keys.map(([k]) => k).concat('back').forEach((k) => { const im = new Image(); im.src = `assets/mj/${k}.webp`; (window.__texKeep ||= []).push(im); }); }
    return `<img src="assets/mj/${key}.webp" alt="" draggable="false">`;
  };
  const tileSvg = (id, red, cls = '', attrs = '') => `<span class="mjt ${cls}" ${attrs}>${tileImg(tileKey(id, red))}</span>`;
  const backTile = (cls = '') => `<span class="mjt back ${cls}">${tileImg('back')}</span>`;
  const WIND = ['東', '南', '西', '北'];
  const CHI = 20000, PON = 40000, OPEN_KAN = 60000, ANKAN = 61000, ADDED_KAN = 62000, RIICHI = 1000, TSUMO = 500, RON = 501, PASS = 502, NEXT = 503, KYUSHU = 504;
  // 局の始まり: 真ん中の山から、親から順に 4 枚ずつ 3 回 → 1 枚ずつ、最後に親のツモ。牌を混ぜる音と、置く音(ユーザーの指示 2026-12-03)
  let mjDealSeen = '';
  function mjDeal(b, A, me) {
    const key = A.handle + ':' + b.round + ':' + b.honba + ':' + b.points.join(',');
    const fresh = b.phase === 0 && b.rivers.every((r) => !r.length) && b.melds.every((m) => !m.length);
    if (!fresh || mjDealSeen === key) { if (!fresh) mjDealSeen = ''; return false; }
    mjDealSeen = key;
    if (A.reduce) return true;
    const root = document.querySelector('#boardwrap .mjwrap'), center = root && root.querySelector('.mjcenter'); if (!center) return;
    const c0 = center.getBoundingClientRect(), cx = c0.left + c0.width / 2, cy = c0.top + c0.height / 2;
    // 席ごとの牌(画面の並び順)。自分は手牌、ほかの人は裏の牌
    const tilesOf = (p) => {
      const k = (p - me + 4) % 4;
      return k === 0 ? [...root.querySelectorAll('.mjhand > .mjt')] : [...root.querySelectorAll(`.mjseat.s${k} .ohand > .mjt`)];
    };
    const rot = (p) => [0, 90, 180, -90][(p - me + 4) % 4] * Math.PI / 180; // 席の箱を回した角度(s1 は -90° 回っているので、画面の向きを戻す角度)
    // 1 周ごとに 4 人分をまとめて、さっと配る(1 枚ずつ順に待たせない。ユーザーの指示 2026-12-03)
    const MIX = 450, ROUND = 240, SEAT = 45;
    A.sfx('MJ_MIX', 0, { volume: .8 });
    let last = 0;
    const fly = (els, p, at) => {
      const a = rot(p), cs = Math.cos(a), sn = Math.sin(a);
      els.forEach((e, i) => {
        if (!e) return;
        const r = e.getBoundingClientRect(), dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
        // 回した箱の中の牌は、箱の向きの座標で動かす
        const lx = dx * cs - dy * sn, ly = dx * sn + dy * cs;
        e.animate([{ transform: `translate(${lx}px,${ly}px) scale(.55)`, opacity: 0 }, { transform: `translate(${lx}px,${ly}px) scale(.55)`, opacity: 1, offset: .08 }, { transform: 'none', opacity: 1 }],
          { duration: 200 * A.speed, delay: (at + i * 12) * A.speed, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
      });
      last = Math.max(last, at + 220 + els.length * 12);
    };
    const seats = [0, 1, 2, 3].map((i) => (b.dealer + i) % 4), list = seats.map((p) => tilesOf(p));
    for (let r = 0; r < 4; r++) {
      const at = MIX + r * ROUND;
      seats.forEach((p, i) => fly(r < 3 ? list[i].slice(r * 4, r * 4 + 4) : [list[i][12]], p, at + i * SEAT));
      A.sfx('MJ', at + 140, { volume: .6, rate: .96 + r * .03 });
      A.sfx('MJ', at + 140 + 2 * SEAT, { volume: .45, rate: 1.02 + r * .03 });
    }
    if (list[0].length > 13) { const at = MIX + 4 * ROUND; fly(list[0].slice(13), seats[0], at); A.sfx('MJ', at + 150, { volume: .5 }); }
    root.classList.add('mjdealing');
    setTimeout(() => root.classList.remove('mjdealing'), last * A.speed);
    A.anim(last + 150);
    return true;
  }
  // 牌を切る・ツモる動き(ユーザーの指示 2026-12-03): 切った牌は手元から河へ飛び、残りの手牌はすき間を詰めるように寄る。
  // ツモった牌は真ん中の山から手元へ。前の画面の牌の位置(描き直す前)と比べて動かす
  let mjPrev = null;
  function mjSnap() {
    const root = document.querySelector('#boardwrap .mjwrap'); if (!root) return null;
    const R = (e) => e.getBoundingClientRect();
    return {
      mine: new Map([...root.querySelectorAll('.mjhand > .mjt[data-t]')].map((e) => [+e.dataset.t, R(e)])),
      oh: [1, 2, 3].map((k) => [...root.querySelectorAll(`.mjseat.s${k} .ohand > .mjt.back`)].map(R)),
    };
  }
  function mjMoves(b, A, me, old) {
    const prev = mjPrev; mjPrev = { h: A.handle, riv: b.rivers.map((r) => r.length), cnt: b.counts.slice(), hand: b.hand.join(',') };
    if (!old || !prev || prev.h !== A.handle || A.reduce) return;
    const same = prev.hand === mjPrev.hand && prev.riv.every((n, p) => n === mjPrev.riv[p]) && prev.cnt.every((n, p) => n === mjPrev.cnt[p]);
    if (same) return;
    const root = document.querySelector('#boardwrap .mjwrap'), center = root && root.querySelector('.mjcenter'); if (!center) return;
    const R = (e) => e.getBoundingClientRect(), mid = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    const rot = (k) => [0, 90, 180, -90][k] * Math.PI / 180;
    // 画面の向きの差を、回した席の箱の中の向きに直して動かす
    const from = (e, k, fr, ms, delay, opts = {}) => {
      const [nx, ny] = mid(R(e)), [ox, oy] = Array.isArray(fr) ? fr : mid(fr), dx = ox - nx, dy = oy - ny;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      const a = rot(k), lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      const base = e.classList.contains('side') ? ' rotate(90deg)' : '';
      const arc = opts.arc ? ` translateY(${-opts.arc}px)` : '';
      const kf = [{ transform: `translate(${lx}px,${ly}px)${opts.s0 ? ` scale(${opts.s0})` : ''}${base}` }];
      if (opts.arc) kf.push({ transform: `translate(${lx * .45}px,${ly * .45}px)${arc} scale(${((opts.s0 || 1) * .45 + .55 * 1.05).toFixed(3)})${base}`, offset: .5 });
      kf.push({ transform: (base.trim() || 'none') });
      e.animate(kf, { duration: ms * A.speed, delay: delay * A.speed, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' });
    };
    const wall = mid(R(center));
    let end = 0;
    for (let k = 0; k < 4; k++) {
      const p = (me + k) % 4;
      const disc = b.rivers[p].length === prev.riv[p] + 1;
      const seat = root.querySelector(`.mjseat.s${k}`);
      let gone = -1; // ほかの人の手で、切った牌があった所(どの牌かは見えないので、ツモ切りなら右端、手出しなら手の中のどこか)
      if (k > 0) {
        const o = old.oh[k - 1] || [], now = [...root.querySelectorAll(`.mjseat.s${k} .ohand > .mjt.back`)];
        if (disc && o.length === now.length + 1) {
          gone = Math.random() < .35 ? o.length - 1 : Math.floor(Math.random() * o.length);
          now.forEach((e, i) => from(e, k, o[i < gone ? i : i + 1], 240, 140));
        } else if (o.length + 1 === now.length) { // ツモ: 山から右端へ
          from(now[now.length - 1], k, wall, 260, disc ? 300 : 60, { s0: .6 }); end = Math.max(end, (disc ? 300 : 60) + 260);
        }
      }
      if (disc) {
        const t = b.rivers[p][b.rivers[p].length - 1], river = seat && seat.querySelectorAll('.river > .mjt'), el = river && river[river.length - 1];
        const src = k === 0 ? old.mine.get(t) : old.oh[k - 1] && old.oh[k - 1][gone >= 0 ? gone : old.oh[k - 1].length - 1];
        if (el && src) { if (k === 0 && A.mob) A.mob.lift(320 * A.speed); const w = R(el); from(el, k, src, 300, 0, { arc: 10, s0: Math.max(src.width, src.height) / Math.max(1, w.width, w.height) }); A.land(260); end = Math.max(end, 320); }
      }
    }
    // 自分の手: 切った後に寄る・ツモった牌は山から(新しい牌は前の画面に無い牌)
    const drewMine = b.hand.length > old.mine.size;
    root.querySelectorAll('.mjhand > .mjt[data-t]').forEach((e) => {
      const was = old.mine.get(+e.dataset.t);
      if (was) from(e, 0, was, 240, 140);
      else if (drewMine) { from(e, 0, wall, 280, 300, { s0: .6 }); end = Math.max(end, 580); }
    });
    if (end) A.anim(end + 60);
  }
  // draw = 立体の卓(t3-mahjong.mjs)。卓と手牌だけを描き、点数・ボタン・結果の窓はここの物を使う
  function mahjong(b, A, draw) {
    const me = b.me, legal = new Set(A.view.legal), red = b.red;
    const st = A.sel && A.sel.mj ? A.sel : { mj: 1, tile: -1, riichi: false };
    if (st.tile < 0 && b.riichi[me] != null && b.turn === me && b.drawn >= 0) st.tile = b.drawn;
    const myTurn = A.view.human && b.phase === 0 && b.turn === me;
    const wind = (p) => WIND[(p - b.dealer + 4) % 4];
    A.strip([0, 1, 2, 3].map((k) => { const p = (me + k) % 4; return `<div class="pl ${p === b.turn && b.phase < 2 ? 'turn' : ''}"><span class="face" style="background:${['#C8463C', '#3F78C4', '#3E9B63', '#E0AE36'][k]}">${wind(p)}</span><span class="who"><span class="nm">${E(A.name(p))}${b.riichi[p] != null ? ' ・リーチ' : ''}</span><span class="nt">${['自分', '下家', '対面', '上家'][k]}</span></span><span class="num sm">${b.points[p].toLocaleString()}</span></div>`; }).join(''));
    // 卓
    const seatBox = (k) => {
      const p = (me + k) % 4;
      const decl = b.riichi[p];
      const side = decl != null ? b.rivers[p].slice(b.rivers[p].indexOf(decl)).find((t) => !b.claimed.includes(t)) : null;
      const river = b.rivers[p].map((t) => tileSvg(t, red, `${b.claimed.includes(t) ? 'gone' : ''} ${t === side ? 'yoko' : ''} ${t === b.lastDiscard && b.phase === 1 ? 'hot' : ''}`)).join('');
      const melds = b.melds[p].map((m) => `<span class="meld">${m.tiles.map((t) => tileSvg(t, red, 'sm')).join('')}</span>`).join('');
      const hand = k === 0 ? '' : `<div class="ohand">${Array.from({ length: b.counts[p] }, () => backTile('sm')).join('')}${melds}</div>`;
      return `<div class="mjseat s${k}"><div class="river">${river}</div>${hand}${decl != null ? '<span class="stick"></span>' : ''}</div>`;
    };
    const center = `<div class="mjcenter"><b>${b.round < 4 ? '東' : '南'}${b.round % 4 + 1}局</b>${A.mob && !b.honba && !b.sticks ? '' : `<span>${b.honba}本場・供託${b.sticks}</span>`}<span>残り ${b.left}</span><div class="dora"><small>ドラ</small>${[0, 1, 2, 3, 4].map((i) => b.dora[i] != null ? tileSvg(b.dora[i], red, 'xs') : backTile('xs')).join('')}</div></div>`;
    // スマホは、ツモった牌を手牌の右端に少し離して置く(2 段に分かれるので、並びの途中を空けると段がずれる)
    const order = A.mob && b.turn === me && b.hand.includes(b.drawn) ? [...b.hand.filter((t) => t !== b.drawn), b.drawn] : b.hand;
    const hand = order.map((t) => {
      const ok = myTurn && legal.has(t + (st.riichi ? RIICHI : 0));
      return tileSvg(t, red, `big ${myTurn && !ok ? 'dim' : ''} ${st.tile === t ? 'pick' : ''} ${t === b.drawn && b.turn === me ? 'drawn' : ''}`, `data-t="${t}"`);
    }).join('');
    const myMelds = b.melds[me].map((m) => `<span class="meld" style="--mn:${m.tiles.length}">${m.tiles.map((t) => tileSvg(t, red, 'mid')).join('')}</span>`).join('');
    // 終局の後は手番の席が無い(-1)ので、名前は和了した人にする(QA5: 見返すと人の和了が「CPU: ツモ和了」になっていた)
    const actor = b.turn >= 0 && b.turn < 4 ? b.turn : (b.result && b.result.winners && b.result.winners.length ? b.result.winners[0] : -1);
    const info = b.phase === 1 ? `${E(A.name(b.discarder))} の捨て牌に応答` : b.phase === 2 ? '局の結果' : actor >= 0 ? `${E(A.name(actor))}: ${E(b.action)}` : E(b.action);
    const mjOld = mjSnap();
    const pl = (p) => ({ seat: p, sub: `<i class="mp-wind">${wind(p)}</i>${b.points[p].toLocaleString()}`, tag: b.riichi[p] != null ? 'リーチ' : p === me && b.furiten ? 'フリテン' : '' });
    // スマホ: 手牌は 7 枚 × 2 段(横向きは 1 列)。鳴いた牌は手牌の右に小さく並べ、足した幅が 14 枚分を超えないようにする
    const tap = (d) => {
      if (d.t != null && myTurn) {
        const t = +d.t;
        if (st.tile === t && legal.has(t + (st.riichi ? RIICHI : 0))) { A.sel = null; return A.play(t + (st.riichi ? RIICHI : 0)); }
        A.sel = Object.assign({}, st, { tile: t }); return A.redraw();
      }
    };
    const mobile = (board) => A.mob.layout({ opps: [3, 2, 1].map((k) => pl((me + k) % 4)), me: pl(me), cls: 'mjwrap', board, hand: `<div class="mp-hand mjhand m${b.melds[me].length}">${hand}${myMelds}</div>` });
    if (draw) draw({ b, A, me, red, st, myTurn, legal, RIICHI, wind, info, order, tap, mobile });
    else A.board(A.mob ? mobile(`<div class="mjtable">${[2, 3, 1, 0].map(seatBox).join('')}${center}</div>`) : `<div class="mjwrap"><div class="mjtable">${[2, 3, 1, 0].map(seatBox).join('')}${center}</div><div class="mjinfo">${info}${b.furiten ? '<em>フリテン</em>' : ''}</div><div class="mjhand">${hand}<span class="grow"></span>${myMelds}</div></div>`, tap);
    if (!draw && !mjDeal(b, A, me)) mjMoves(b, A, me, mjOld);
    const chi = [...legal].filter((m) => m >= CHI && m < PON), pon = [...legal].filter((m) => m >= PON && m < OPEN_KAN);
    const kan = [...legal].filter((m) => (m >= OPEN_KAN && m <= OPEN_KAN + 33) || (m >= ANKAN && m <= ANKAN + 33) || (m >= ADDED_KAN && m <= ADDED_KAN + 135));
    const discard = st.tile >= 0 ? st.tile + (st.riichi ? RIICHI : 0) : -1;
    const canRiichi = [...legal].some((m) => m >= RIICHI && m < RIICHI + 136);
    const choose = (list, label) => {
      // 見た目が同じ組(同じ牌の別の 1 枚)は、選んでも同じなので 1 つにする
      const look = (t) => (isRedTile(t, red) ? 'r' : '') + (t >> 2), seen = new Set();
      if (A.mob) list = list.filter((c) => { if (c >= OPEN_KAN) return true; const o = c - (c >= PON ? PON : CHI), k = [Math.floor(o / 136), o % 136].sort((x, y) => x - y).map(look).join(); return !seen.has(k) && seen.add(k); });
      if (list.length === 1) return A.play(list[0]);
      A.sheet(`<h2>${label}: 使う牌を選ぶ</h2><div class="mjchoices">${list.map((code) => {
        const tiles = code >= ADDED_KAN ? [code - ADDED_KAN] : code >= ANKAN ? b.hand.filter((x) => x >> 2 === code - ANKAN) : code >= OPEN_KAN ? b.hand.filter((x) => x >> 2 === code - OPEN_KAN).concat([b.lastDiscard]) : (() => { const base = code >= PON ? PON : CHI; return [Math.floor((code - base) / 136), (code - base) % 136, b.lastDiscard].sort((x, y) => x - y); })();
        return `<button class="btn" data-code="${code}">${tiles.map((x) => tileSvg(x, red, 'mid')).join('')}</button>`; }).join('')}</div><div class="btns"><button class="btn" data-sheetback>キャンセル</button></div>`, (box) => {
        box.querySelectorAll('[data-code]').forEach((x) => (x.onclick = () => { A.closeSheet(); A.play(+x.dataset.code); }));
      });
    };
    const acts = [
      { label: st.riichi ? 'リーチ取り消し' : 'リーチ', move: -1, enabled: canRiichi && myTurn, fn: () => { A.sel = Object.assign({}, st, { riichi: !st.riichi, tile: -1 }); A.redraw(); } },
      { label: 'チー', move: -1, enabled: chi.length > 0, fn: () => choose(chi, 'チー') },
      { label: 'ポン', move: -1, enabled: pon.length > 0, fn: () => choose(pon, 'ポン') },
      { label: 'カン', move: -1, enabled: kan.length > 0, fn: () => choose(kan, 'カン') },
      { label: '九種九牌', move: KYUSHU, enabled: legal.has(KYUSHU) },
      { label: 'パス', move: PASS, enabled: legal.has(PASS) },
      { label: 'ロン', move: RON, enabled: legal.has(RON) },
      { label: 'ツモ', move: TSUMO, enabled: legal.has(TSUMO) },
      // 局の結果の窓を閉じても(Esc・外を押す)、次へ進むボタンを盤の下に残す(QA MJ-02)
      { label: b.result && b.result.end ? '試合結果へ' : '次の局', move: NEXT, enabled: b.phase === 2 && legal.has(NEXT) },
      { label: '打牌', move: discard, enabled: myTurn && discard >= 0 && legal.has(discard) },
    ];
    // ほかの人の番の間は、その人が鳴ける・リーチできることが見えないように、その人の操作のボタンを出さない(PC もスマホも)。スマホは、選んだ牌をもう一度押すと切れるので「打牌」も出さない
    A.acts(A.mob ? acts.slice(0, -1).filter((x) => x.enabled && A.view.human).map((x) => ({ ...x, cls: x.label === 'パス' ? '' : 'gold' })) : acts.filter((x, i, l) => (x.enabled && (A.view.human || x.move === NEXT)) || i === l.length - 1));
    // 手番ごとに交代で次の人に渡す時は、受け取ってから結果の窓を出す(QA MJ-01: 先に出た「試合結果へ」は押しても進まず、受け取った後にもう一度押す必要があった)
    const handing = (typeof passWait !== 'undefined' && passWait) || (typeof passAhead !== 'undefined' && passAhead) || (typeof passGateOn === 'function' && passGateOn());
    if (b.phase === 2 && b.result && A.view.human && !A.sheetOpen() && !handing && legal.has(NEXT)) {
      const r = b.result;
      A.result(`<h2>${E(r.label)}</h2><div class="mjres">${[0, 1, 2, 3].map((p) => `<div class="${r.winners.includes(p) ? 'win' : ''}">${E(A.name(p))}<span class="num">${r.deltas[p] > 0 ? '+' : ''}${r.deltas[p]} → ${b.points[p].toLocaleString()}</span></div>`).join('')}
        ${r.tenpai.length ? `<p>テンパイ: ${r.tenpai.map((p) => E(A.name(p))).join('・')}</p>` : !r.winners.length && /流局/.test(r.label) && !/途中|九種|四風|四開|四家/.test(r.label) ? '<p>全員ノーテン</p>' : ''}
        ${r.scores.map((s) => `<h4>${E(A.name(s.seat))}　${E(s.desc)}</h4><p>${s.yaku.map(([n, h]) => `${E(n)} ${h >= 13 ? '役満' : h + '翻'}`).join('／')}</p><div class="mjhand small">${s.hand.map((t) => tileSvg(t, red, 'mid')).join('')}</div>`).join('')}</div>
        <div class="btns"><button class="btn gold" id="mjNext" ${legal.has(NEXT) ? '' : 'disabled'}>${r.end ? '試合結果へ' : '次の局'}</button></div>`, (box) => { box.querySelector('#mjNext').onclick = () => { A.closeSheet(); (A.playSoon || A.play)(NEXT); }; });
    }
  }

  Object.assign(window.RENDER, { speed, solitaire, mahjong });
  window.MJ = { main: mahjong, isRed: isRedTile };
  window.PCARD = { cardHtml, backHtml };
})();
