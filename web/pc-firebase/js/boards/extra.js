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
  // 描き直す前の札の位置(と見た目)を覚えておく
  function solSnap() {
    solLand();
    const all = [...document.querySelectorAll('#boardwrap [data-cid]')];
    const stock = document.querySelector('#boardwrap .slot[data-draw]');
    return {
      cid: new Map(all.filter((e) => !e.hasAttribute('data-wid')).map((e) => [+e.dataset.cid, { r: e.getBoundingClientRect(), html: e.outerHTML }])),
      wid: new Map([...document.querySelectorAll('#boardwrap .waste [data-wid]')].map((e) => [+e.dataset.wid, { r: e.getBoundingClientRect(), html: e.outerHTML }])),
      stock: stock ? stock.getBoundingClientRect() : null,
    };
  }
  // 盤の外に浮かせた札(消える札・組札へ飛ぶ札)
  function solFloat(html, r) {
    const g = document.createElement('div'); g.innerHTML = html;
    const el = g.firstElementChild;
    el.removeAttribute('data-cid'); el.removeAttribute('data-src'); el.removeAttribute('data-wid'); el.classList.remove('tap', 'on', 'dragsrc');
    Object.assign(el.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, zIndex: 30, pointerEvents: 'none', willChange: 'transform, opacity' });
    // CSS の変数は Object.assign では入らない(入らないと字・マークが既定の小さい札の大きさになり、着いた時に大きさが飛ぶ)
    el.style.setProperty('--w', r.width + 'px');
    document.body.appendChild(el);
    return el;
  }
  // 動いた札をすべらせる。ドラッグで置いた札は、指を離した所から行き先へ。
  // 列の欄は札がはみ出さないよう切り取っているので、動く間は盤の外に浮かせた複製を飛ばし、本物は着くまで隠す。
  // o.deal: 山札から配った札(スパイダー)、o.reveal: 新しく表になった列の札をめくる
  let solFlying = [];
  function solLand() { const f = solFlying; solFlying = []; f.forEach((x) => x()); }
  function solFly(A, e, from, ms, delay, rot, flip, preR) {
    const r = preR || e.getBoundingClientRect();
    const el = solFloat(e.outerHTML, r);
    el.style.zIndex = 40 + solFlying.length;
    e.style.visibility = 'hidden';
    let done = false;
    const land = () => { if (done) return; done = true; e.style.visibility = ''; el.remove(); };
    solFlying.push(land);
    el.animate([{ transform: `translate3d(${(from.left - r.left).toFixed(2)}px,${(from.top - r.top).toFixed(2)}px,0)${rot ? ` rotate(${rot}deg)` : ''}` }, { transform: 'translate3d(0,0,0)' }], { duration: ms, delay, easing: rot || ms < 200 * A.speed ? 'cubic-bezier(.22,.9,.3,1)' : 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' }).onfinish = land;
    // 配る札は、山札を離れる時に表へ返す(それまでは山札の裏に隠れている)
    if (flip) { if (delay) { el.style.visibility = 'hidden'; setTimeout(() => { if (!done) { el.style.visibility = ''; A.flipCard(el, 260, 'pcard'); } }, delay); } else A.flipCard(el, 260, 'pcard'); }
  }
  function solSlide(A, snap, o = {}) {
    const drop = A.takeDrop ? A.takeDrop() : null;
    if (A.reduce) return;
    const dropMap = new Map(((drop && drop.items) || []).filter((i) => i.cid != null).map((i) => [+i.cid, i.rect]));
    const flyJobs = [], flips = [];
    let longest = 0, k = 0;
    document.querySelectorAll('#boardwrap [data-cid]').forEach((e) => {
      if (e.hasAttribute('data-wid')) return;
      const id = +e.dataset.cid, d = dropMap.get(id), old = snap.cid.get(id), from = d || (old && old.r);
      if (!from) {
        if (o.deal && snap.stock && e.closest('.spile')) {
          const delay = (k++) * 45 * A.speed, ms = 280 * A.speed;
          flyJobs.push([e, snap.stock, ms, delay, 0, true, e.getBoundingClientRect()]);
          longest = Math.max(longest, delay + ms);
        } else if (o.reveal && snap.cid.size && e.closest('.spile')) {
          flips.push(e);
          longest = Math.max(longest, 240 * A.speed);
        }
        return;
      }
      const r = e.getBoundingClientRect();
      if (!d && Math.hypot(from.left - r.left, from.top - r.top) <= 4) return;
      // ドラッグで置いた札は短く収め、クリック・ダブルクリックで動かした札はスーッと飛ぶ様子が見える長さにする
      const ms = (d ? 170 : 360) * A.speed;
      flyJobs.push([e, from, ms, 0, d ? drop.rot || 0 : 0, false, r]);
      longest = Math.max(longest, ms);
    });
    for (const e of flips) A.flipCard(e, 240, 'pcard');
    for (const [e, from, ms, delay, rot, flip, r] of flyJobs) solFly(A, e, from, ms, delay, rot, flip, r);
    if (longest) A.anim(longest / A.speed + 20);
    return drop;
  }

  let solPrevWasteN = 0;
  // 札を選ぶと少し持ち上がるので、ダブルタップの2回目は1枚上の札(同じ列)に当たることがある。
  // 選んでから 0.45 秒以内に同じ列を押したら、別の札を選び直さず、選んだ札のダブルタップとして扱う
  let solSelAt = 0;
  const solQuickAgain = () => performance.now() - solSelAt < 450;
  function solitaire(b, A) {
    if (b.variant === 'spider') return spider(b, A);
    const SEAT = 1000000, seat = b.me;
    const legal = new Set(A.view.legal);
    const enc = (src, n, dest) => seat * SEAT + src * 10000 + n * 100 + dest;
    const sel = A.sel && A.sel.sol ? A.sel : null;
    A.strip(b.others.map(([i, f, g]) => `<div class="pl ${i === seat ? 'turn' : ''}"><span class="dot" style="background:${['#C8463C', '#3F78C4', '#3E9B63', '#E0AE36', '#7A5AC0', '#5A3A22'][i]}"></span><span class="who"><span class="nm">${E(A.name(i))}</span><span class="nt">${g ? 'やめた' : `組札 ${f}/52`}</span></span></div>`).join(''));
    const destsFor = (src, n) => { const out = []; for (let d = 2; d <= 12; d++) if (legal.has(enc(src, n, d))) out.push(d); return out; };
    const hl = new Set(sel ? destsFor(sel.src, sel.n) : []);
    const found = b.found.map((f, i) => `<div class="slot ${hl.has(2 + i) ? 'can' : ''}" data-dest="${2 + i}">${f.length ? cardHtml(f[0], `data-cid="${f[0].c}" data-src="${2 + i}" data-n="1"`) : `<span class="pcard empty"><b>${SU[i]}</b></span>`}</div>`).join('');
    const stock = `<div class="slot" data-draw="1">${b.stock ? backHtml('data-draw="1"', 'tap') : `<span class="pcard empty redo" data-draw="1">${legal.has(seat * SEAT) ? '↻' : ''}</span>`}</div>`;
    // 捨て札は上の 3 枚を左から右へ少しずつずらして重ね、下の 2 枚の数字・マークも見えるようにする
    const snap = solSnap();
    const vis = b.waste.slice(-3), topI = vis.length - 1;
    const waste = `<div class="slot waste">${vis.map((c, i) => cardHtml(c, `data-cid="${c.c}" data-wid="${c.c}" ${i === topI ? 'data-src="1" data-n="1"' : ''}`, `${i === topI ? 'tap' : ''} ${sel && sel.src === 1 && i === topI ? 'on' : ''}`)).join('') || '<span class="pcard empty"></span>'}</div>`;
    const piles = b.piles.map((p, k) => {
      const closed = p.length - b.open[k];
      return `<div class="spile ${hl.has(6 + k) ? 'can' : ''}" data-dest="${6 + k}">${p.length ? p.map((c, i) => i < closed ? backHtml('', 'pil') : cardHtml(c, `data-cid="${c.c}" data-src="${6 + k}" data-n="${p.length - i}"`, `pil open tap ${sel && sel.src === 6 + k && p.length - i <= sel.n ? 'on' : ''}`)).join('') : '<span class="pcard empty">K</span>'}</div>`;
    }).join('');
    const autoMove = (src, n) => {
      const ds = destsFor(src, n), f = ds.find((x) => x < 6) ?? ds[0];
      if (f != null) { A.sel = null; A.play(enc(src, n, f)); return true; }
      return false;
    };
    A.board(`<div class="felt-table sol"${solWStyle(7)}><div class="soltop">${stock}${waste}<span class="grow"></span>${found}</div><div class="soltab">${piles}</div></div>`, (d, el) => {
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
    // 捨て札が流れ、山札から引いた札は表を返しながら手前に重なる。
    if (!A.reduce && (snap.wid.size || vis.length)) {
      const now = new Set(vis.map((c) => c.c));
      const wJobs = [...document.querySelectorAll('#boardwrap .waste [data-wid]')].map((e) => [e, +e.dataset.wid, e.getBoundingClientRect()]);
      for (const [e, id, r] of wJobs) {
        const o = snap.wid.get(id);
        if (o && (o.r.left !== r.left)) e.animate([{ transform: `translate3d(${(o.r.left - r.left).toFixed(2)}px,${(o.r.top - r.top).toFixed(2)}px,0)` }, { transform: 'translate3d(0,0,0)' }], { duration: 220 * A.speed, easing: 'ease-out' });
        // 山札から引いて捨て札が増えた時だけ山札から飛ばす。捨て札を出して下から見えてきた札は動かさない
        else if (!o && snap.stock && !snap.cid.has(id) && b.wasteN > solPrevWasteN) {
          A.flipCard(e,260,'pcard');
          e.animate([{transform:`translate3d(${(snap.stock.left-r.left).toFixed(2)}px,${(snap.stock.top-r.top).toFixed(2)}px,0)`}, {transform:'translate3d(0,0,0)'}],
            {duration:260*A.speed,easing:'cubic-bezier(.3,.8,.4,1)'});
        }
      }
      // 見えている 3 枚から押し出された札だけを薄く消す(出した札は行き先へすべるので消さない)
      for (const [id, o] of snap.wid) if (!now.has(id) && !document.querySelector(`#boardwrap [data-cid="${id}"]`)) {
        const el = solFloat(o.html, o.r);
        el.animate([{ opacity: 1, transform: 'translate3d(0,0,0)' }, { opacity: 0, transform: `translate3d(${(-o.r.width * .4).toFixed(2)}px,0,0)` }], { duration: 280 * A.speed, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
      }
      if (vis.length && [...snap.wid.keys()].join() !== vis.map((c) => c.c).join()) A.anim(300);
    }
    solPrevWasteN = b.wasteN;
    // 捨て札から出した札も、列・組札へすべらせる
    for (const [id, o] of snap.wid) if (!snap.cid.has(id)) snap.cid.set(id, o);
    // 列・組札へ移動したカードのスライドアニメーション(ダブルクリック・タップ・ドラッグ共通)。開いた札はめくる
    solSlide(A, snap, { reveal: true });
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
    const snap = solSnap();
    const canDeal = legal.has(seat * SEAT);
    const stock = `<div class="slot" data-draw="1">${b.stock ? `<span class="pcard back tap ${canDeal ? '' : 'dim'}" data-draw="1"><em class="deals">${b.deals}</em></span>` : '<span class="pcard empty" data-draw="1"></span>'}</div>`;
    const done = Array.from({ length: 8 }, (_, i) => `<div class="slot" data-done="${i}">${b.done[i] != null ? cardHtml({ r: 13, s: b.done[i] }) : '<span class="pcard empty"></span>'}</div>`).join('');
    const runOf = (p, open) => { let n = p.length ? 1 : 0; for (let i = p.length - 1; i > p.length - open; i--) { const a = p[i - 1], c = p[i]; if (a.s === c.s && rk(a) === rk(c) + 1) n++; else break; } return n; };
    const piles = b.piles.map((p, k) => {
      const closed = p.length - b.open[k], run = runOf(p, b.open[k]);
      return `<div class="spile ${hl.has(6 + k) ? 'can' : ''}" data-dest="${6 + k}">${p.length ? p.map((c, i) => i < closed ? backHtml('', 'pil')
        : p.length - i <= run ? cardHtml(c, `data-cid="${c.c}" data-src="${6 + k}" data-n="${p.length - i}"`, `pil open tap ${sel && sel.src === 6 + k && p.length - i <= sel.n ? 'on' : ''}`)
        : cardHtml(c, `data-cid="${c.c}"`, 'pil open')).join('') : '<span class="pcard empty"></span>'}</div>`;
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
    solSlide(A, snap, { deal: b.last === 0, reveal: b.last !== 0 });
    // そろった 13 枚は、列から組札の置き場へ飛ばす
    if (!A.reduce && snap.cid.size) {
      const gone = [...snap.cid].filter(([id]) => !document.querySelector(`#boardwrap [data-cid="${id}"]`));
      const slot = document.querySelector(`#boardwrap [data-done="${b.done.length - 1}"]`);
      if (gone.length >= 13 && slot) {
        const to = slot.getBoundingClientRect();
        gone.sort((x, y) => y[1].r.top - x[1].r.top).forEach(([, o], i) => {
          const el = solFloat(o.html, o.r), delay = i * 30 * A.speed, ms = 320 * A.speed;
          el.animate([{ transform: 'none' }, { transform: `translate(${to.left - o.r.left}px,${to.top - o.r.top}px)` }], { duration: ms, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' }).onfinish = () => el.remove();
        });
        const last = slot.firstElementChild;
        if (last) last.animate([{ opacity: 0 }, { opacity: 0, offset: .99 }, { opacity: 1 }], { duration: (gone.length * 30 + 320) * A.speed });
        A.anim(gone.length * 30 + 340);
      }
    }
    solDrag(A, legal, enc);
    A.acts([]);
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
