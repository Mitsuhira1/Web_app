/* リバーシと将棋(見本 docs/ui-sample-pc.html の盤・駒・動きをそのまま使う) */
(() => {
  // ---------------------------------------------------------------- リバーシ
  let prevRev = null;
  function reversi(b, A) {
    const { pair } = window.BOARDKIT;
    const tags = (cnt) => pair(A, '黒', 'radial-gradient(circle at 34% 26%,#7d7d7d,#262626 36%,#060606 78%)', '白', 'radial-gradient(circle at 34% 26%,#fff,#f3efe3 48%,#bdb5a0)', cnt);
    // 石の数は、裏返しが終わってから新しい数にする(QA 2026-12-04: 反転の途中で数だけ先に変わっていた)
    const old0 = prevRev && prevRev.h === A.handle ? prevRev.cells : null;
    const flipping = old0 && old0.some((v, i) => v !== b.cells[i]) && !A.reduce;
    if (flipping) {
      tags([old0.filter((v) => v === 1).length, old0.filter((v) => v === 2).length]);
      const mv = A.view.moves, hd = A.handle;
      const upd = () => { if (typeof view !== 'undefined' && view && view.moves === mv && typeof h !== 'undefined' && h === hd) tags([b.black, b.white]); };
      // 決まった時間ではなく、画面の裏返しが本当に終わった時に数を変える(QA REV-01: 「速い」や設定で止めた時に数だけ先に変わった)
      setTimeout(() => {
        const st = [...document.querySelectorAll('#boardwrap .stone.flip, #boardwrap .stone.drop')];
        const an = st.flatMap((e) => (e.getAnimations ? e.getAnimations() : []));
        if (!an.length) return void setTimeout(upd, 650 * (A.speed || 1));
        Promise.all(an.map((a) => a.finished.catch(() => {}))).then(upd);
      }, 0);
    } else tags([b.black, b.white]);
    const hints = new Set(A.view.human && A.hints ? A.view.legal : []);
    const can = new Set(A.view.human ? A.view.legal : []);
    const old = prevRev && prevRev.h === A.handle ? prevRev.cells : null;
    let order = 0;
    const lr = b.last >= 0 ? [b.last % 8, b.last >> 3] : null;
    const cells = b.cells.map((v, i) => {
      let cls = '';
      if (old && v && old[i] === 0 && i === b.last) cls = 'drop';
      else if (old && v && old[i] && old[i] !== v) {
        const d = lr ? Math.max(Math.abs(i % 8 - lr[0]), Math.abs((i >> 3) - lr[1])) : order++;
        cls = `flip" style="--d:${((0.1 + (d - 1) * 0.05) * A.speed).toFixed(2)}s`;
      }
      const stone = v ? `<span class="stone ${v === 1 ? 'b' : 'w'} ${cls}"></span>` : '';
      return `<button class="cell ${hints.has(i) ? 'can' : ''} ${i === b.last ? 'last' : ''}" data-i="${i}" ${can.has(i) ? '' : 'disabled'} aria-label="${'abcdefgh'[i % 8]}${(i >> 3) + 1}">${stone}</button>`;
    }).join('');
    if (old && old.some((v, i) => v !== b.cells[i])) { A.anim(700); A.land(170); }
    prevRev = { h: A.handle, cells: b.cells.slice() };
    A.board(`<div class="board" style="--ghost:${A.view.toMove === 0 ? '#111' : '#f3efe3'}"><div class="cells">${cells}</div></div>`, (d) => {
      if (d.i != null && can.has(+d.i)) A.play(+d.i);
    });
  }

  // ---------------------------------------------------------------- 将棋・5五将棋
  const KN = { 1: '歩兵', 2: '香車', 3: '桂馬', 4: '銀将', 5: '金将', 6: '角行', 7: '飛車', 8: '王将', 9: 'と', 10: '成香', 11: '成桂', 12: '成銀', 13: '竜馬', 14: '竜王' };
  const HAND_ORDER = [7, 6, 5, 4, 3, 2, 1];
  const mFrom = (m) => (m >> 1) >> 7, mTo = (m) => (m >> 1) & 127, mPromo = (m) => m & 1;
  // 駒は、前もって 3D で描いた画像(assets/board/koma-*.webp。相手の駒は末尾 r = 向こう向き)。盤と同じ角度から見た形なので、180° 回して使わない
  const B3 = window.BOARDART, KAYA = B3.stage(B3.CAMS.kaya);
  const komaName = (kind, owner, away) => `koma-${kind === 8 && owner === 1 ? 15 : kind}${away ? 'r' : ''}`;
  const komaImg = (kind, owner, away) => `<img class="kimg" src="${B3.DIR}${komaName(kind, owner, away)}.webp" alt="" decoding="sync" draggable="false">`;
  const komaSvg = (kind, owner) => komaImg(kind, owner, false);
  window.KOMA_SVG = komaSvg; // ルールの「駒の一覧」(js/rules.js)でも、盤と同じ駒の絵を使う
  const BASE = { 9: 1, 10: 2, 11: 3, 12: 4, 13: 6, 14: 7 }, PROMO = { 1: 9, 2: 10, 3: 11, 4: 12, 6: 13, 7: 14 }, KOMA_UP = 'translateY(-5%) scale(1.07)', HAND_UP = 'translateY(-8%) scale(1.06)'; // *_UP = css/board3d.css の .sel の姿
  let prevSh = null;
  const escH = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function shogi(b, A) {
    const W = b.w, N = W * W;
    const me = A.mySeat, flip = me === 1;
    const disp = (i) => { const r = Math.floor(i / W), c = i % W; return flip ? [W - 1 - r, W - 1 - c] : [r, c]; };
    const tag = (seat) => { const note = A.note(seat); return `<div class="pl${A.view.toMove === seat && !A.view.outcome ? ' turn' : ''}"><span class="dot koma-dot"></span><span class="who"><span class="nm">${escH(A.name(seat))}</span><span class="nt">${seat === 0 ? '先手' : '後手'}${note && !/先手|後手/.test(note) ? '・' + escH(note) : ''}</span></span></div>`; };
    A.strip(tag(me) + tag(1 - me));
    const sel = A.sel, old = prevSh && prevSh.h === A.handle ? prevSh : null, moves = A.view.moves, moved = !!old && old.moves !== moves, ahead = moved && moves > old.moves;
    // 「成りますか」の窓が出ている間は、駒を行き先の手前まで運んで、つまんだまま待つ
    const ask = old && !moved && old.ask && A.view.human ? old.ask : null;
    const targets = new Map();
    if (sel && A.view.human) for (const m of A.view.legal) if (mFrom(m) === sel.from) { const t = mTo(m); (targets.get(t) || targets.set(t, []).get(t)).push(m); }
    const movable = new Set(A.view.human ? A.view.legal.map(mFrom) : []);
    const lastTo = b.last >= 0 ? mTo(b.last) : -1, lastFrom = b.last >= 0 ? mFrom(b.last) : -1;
    // 盤は榧の厚い板を手前から見た絵。線・マス・駒は、絵と同じカメラの計算で台形に並べる
    B3.preload(['kaya', 'komadai', ...Array.from({ length: 15 }, (_, k) => [`koma-${k + 1}`, `koma-${k + 1}r`]).flat()]);
    const CW = 9 / W, CH = 1.09 * CW, X = (c) => (c - W / 2) * CW, Y = (r) => (W / 2 - r) * CH; // c・r = 画面での列・段(マスの左上)
    const px = (x) => (x / KAYA.W * 100).toFixed(3) + '%', py = (y) => (y / KAYA.H * 100).toFixed(3) + '%';
    const quad = (r, c, e = 0) => KAYA.quad(X(c) + e, Y(r) - e, X(c + 1) - e, Y(r + 1) + e);
    // 盤の線と星
    const lines = `<path d="${Array.from({ length: W + 1 }, (_, i) => KAYA.line(X(i), Y(0), X(i), Y(W)) + KAYA.line(X(0), Y(i), X(W), Y(i))).join('')}" fill="none" stroke="#35261a" stroke-width=".2" stroke-linecap="square"/><path d="M${KAYA.quad(X(0), Y(0), X(W), Y(W)).split(' ').join('L')}Z" fill="none" stroke="#35261a" stroke-width=".34"/>`;
    const stars = W === 9 ? [[3, 3], [6, 3], [3, 6], [6, 6]].map(([c, r]) => KAYA.disc(X(c), Y(r), .075, 'fill="#35261a"')).join('') : '';
    let marks = '';
    let cells = '';
    for (let r = 0; r < W; r++) for (let c = 0; c < W; c++) {
      const i = flip ? (W - 1 - r) * W + (W - 1 - c) : r * W + c;
      const v = b.cells[i];
      const ok = targets.has(i);
      const cap = ok && v && (v > 0 ? 0 : 1) !== me && A.caps && (!ask || ask.to === i);
      const own = v && (v > 0 ? 0 : 1) === me;
      const tap = ok || (own && movable.has(i));
      const cs = [KAYA.at(X(c), Y(r)), KAYA.at(X(c + 1), Y(r)), KAYA.at(X(c + 1), Y(r + 1)), KAYA.at(X(c), Y(r + 1))], x0 = Math.min(cs[0].x, cs[3].x), x1 = Math.max(cs[1].x, cs[2].x), y0 = cs[0].y, y1 = cs[2].y;
      const clip = cs.map((p) => `${((p.x - x0) / (x1 - x0) * 100).toFixed(1)}% ${((p.y - y0) / (y1 - y0) * 100).toFixed(1)}%`).join(',');
      cells += `<button class="scell" style="left:${px(x0)};top:${py(y0)};width:${px(x1 - x0)};height:${py(y1 - y0)};clip-path:polygon(${clip})" data-i="${i}" ${tap && A.view.human ? '' : 'disabled'} aria-label="${W - (i % W)}${'一二三四五六七八九'[Math.floor(i / W)]}"></button>`;
      if (i === lastTo) marks += `<polygon class="q-last" points="${quad(r, c, .02)}"/>`;
      if (sel && sel.from === i) marks += `<polygon class="q-from" points="${quad(r, c, .02)}"/>`;
      if (cap) marks += `<polygon class="q-cap" points="${quad(r, c, .06 * CW)}"/>`;
      else if (ok && (!ask || ask.to === i)) marks += KAYA.disc(X(c + .5), Y(r + .5), .15 * CW, 'class="q-can"');
    }
    let pieces = '';
    const mid = (r, c, away) => KAYA.at(X(c + .5), Y(r + .5) - (away ? .07 : 0) * CW), KS = B3.SPR.koma;
    // 奥の段から順に置く(手前の駒が、奥の駒の影の上に来る)。data-h2 = 置き場の名前(js/boards/hand2d.js)
    for (let k = 0; k < N; k++) {
      const i = flip ? N - 1 - k : k, v = b.cells[i]; if (!v) continue;
      const kind = Math.abs(v), owner = v > 0 ? 0 : 1;
      let [r, c] = disp(i); const away = owner !== me;
      if (ask && ask.from === i) { const [r1, c1] = disp(ask.to), d = Math.max(Math.abs(r - r1), Math.abs(c - c1)) || 1, e = Math.min(.86, d) / d; r = r1 + (r - r1) * e; c = c1 + (c - c1) * e; }
      const q = mid(r, c, away), u = q.s * CW;
      pieces += `<span class="koma ${sel && sel.from === i ? 'sel' : ''}" data-h2="c${i}" style="left:${px(q.x - KS.ax * u)};top:${py(q.y - KS.ay * u)};width:${px(KS.w * u)};height:${py(KS.h * u)}">${komaImg(kind, owner, away)}</span>`;
    }
    const hand = (side) => {
      let out = '';
      for (const k of HAND_ORDER) {
        const n = b.hands[side * 8 + k]; if (!n) continue;
        const mine = side === me, isSel = sel && sel.from === N + k && mine;
        const can = mine && A.view.human && movable.has(N + k);
        out += `<button class="hk ${side !== me ? 'op' : ''} ${isSel ? 'sel' : ''}" data-hand="${k}" data-h2="h${side}-${k}" ${can ? '' : 'disabled'} aria-label="${KN[k]} ${n}枚">${komaImg(k, side, side !== me)}${n > 1 ? `<b>${n}</b>` : ''}</button>`;
      }
      return `<div class="komadai ${side !== me ? 'top' : 'bottom'}" data-side="${side}">${out}</div>`;
    };
    const s3 = (inner) => {
      if (!A.mob) return `<div class="shwrap s3d">${hand(1 - me)}${inner}${hand(me)}</div>`;
      // スマホ: 相手の札 → 盤 → 自分の札。持ち駒は札の中(js/mob-play.js)
      const pl = (seat) => { const note = A.note(seat); return { seat, sub: (seat === 0 ? '先手' : '後手') + (note && !/先手|後手|考えて/.test(note) ? '・' + escH(note) : ''), tag: b.check && A.view.toMove === seat && !A.view.outcome ? '王手' : '', body: hand(seat) }; };
      return A.mob.layout({ opps: [pl(1 - me)], me: pl(me), board: inner });
    };
    const HD = window.HAND2D, hs = HD.begin(A);
    const moveTo = (from, to) => {
      const ms = A.view.legal.filter((m) => mFrom(m) === from && mTo(m) === to); if (!ms.length) return false;
      if (ms.length === 1) { A.sel = null; A.play(ms[0]); return true; }
      // 駒を行き先の手前まで運んでから聞く(窓を開いている間は、対局の時計も動きも止まる)
      const pro = ms.find((m) => mPromo(m)), no = ms.find((m) => !mPromo(m)), a0 = prevSh.ask; if (a0 && a0.from === from && a0.to === to) return true;
      const q = prevSh.ask = { from, to, ms: 0 }, mine = () => prevSh && prevSh.ask === q; A.sel = { from }; A.redraw();
      const done = (m) => { q.done = true; A.closeSheet(); A.sel = null; (A.playSoon || A.play)(m); };
      const open = () => { if (mine()) A.sheet('<h2>成りますか</h2><div class="btns"><button class="btn gold" data-y>成る</button><button class="btn" data-n>成らない</button></div>', (box) => {
        if (!mine()) return A.closeSheet(); box.querySelector('[data-y]').onclick = () => done(pro); box.querySelector('[data-n]').onclick = () => done(no);
        const look = () => { if (q.done || !mine()) return; if (A.sheetOpen()) return void setTimeout(look, 120); prevSh.ask = null; A.sel = null; A.redraw(); }; setTimeout(look, 200); // 選ばずに閉じたら、駒を元のマスへ戻す
      }); };
      if (q.ms > 8 && !A.reduce) A.later(q.ms, open); else open(); return true;
    };
    A.board(s3(`<div class="s3board"><svg class="smarks" viewBox="0 0 ${KAYA.W} ${KAYA.H}" aria-hidden="true">${marks}${lines}${stars}</svg>${cells}${pieces}</div>`), (d) => {
      if (!A.view.human) return;
      if (d.hand != null) {
        const k = +d.hand; prevSh.ask = null;
        A.sel = sel && sel.from === N + k ? null : movable.has(N + k) ? { from: N + k } : null;
        return A.redraw();
      }
      if (d.i == null) return;
      const i = +d.i; if (sel && moveTo(sel.from, i)) return;
      const v = b.cells[i]; prevSh.ask = null;
      const own = v !== 0 && (v > 0 ? 0 : 1) === me;
      A.sel = own && movable.has(i) && !(sel && sel.from === i) ? { from: i } : null;
      A.redraw();
    });

    // ---- 動き(立体の盤 js/boards/t3-shogi.mjs と同じ手順・長さ。持ち駒は、駒台・札の上の本当の場所から打ち、取った駒は手首で半回転させて駒台へ運ぶ)
    const key = (v) => { const k = Math.abs(v); return `${BASE[k] || k}:${k > 8 ? 1 : 0}:${v > 0 ? 0 : 1}`; }, parse = (t) => { const [k, u, o] = t.split(':').map(Number); return { k, u: !!u, o, away: o !== me }; };
    const want = new Map(); b.cells.forEach((v, i) => { if (v) want.set('c' + i, key(v)); }); for (const s of [0, 1]) for (const k of HAND_ORDER) for (let n = 0; n < (b.hands[s * 8 + k] || 0); n++) want.set(`h${s}-${k}/${n}`, `${k}:0:${s}`);
    const inHand = (s) => s[0] === 'h', back = !!old && moves < old.moves, mover = back ? A.view.toMove : 1 - A.view.toMove, img = (x, away) => komaImg(x.u ? PROMO[x.k] : x.k, x.o, away), over = A.view.outcome, mate = ahead && !!over && !/降参|時間切れ/.test(over.reason || '');
    const cellW = document.querySelector('#boardwrap .s3board').getBoundingClientRect().width / KAYA.W * KAYA.at(0, 0).s * CW, HS = W === 9 ? 1 : .86, span = (d, m0, m1) => m0 + m1 * Math.sqrt(d / cellW * CW), drops = new Map(), gains = new Map();
    const cost = (s0, a, s1, c) => { // 同じ種類の駒どうし。取った駒・戻した駒は持ち主が替わる
      const x = parse(a), y = parse(c); if (x.k !== y.k) return 1e9; if (!inHand(s1)) return inHand(s0) ? (+s0[1] === (back ? 1 - y.o : y.o) ? 3 : 1e9) : x.o === y.o ? (s1 === 'c' + lastTo && ahead && s0 !== 'c' + lastFrom ? 2 : 1) : 1e9;
      const s = +s1[1]; return inHand(s0) ? (+s0[1] === s ? .5 : 1e9) : (back ? x.o === s : x.o !== s) ? 2 : 1e9;
    };
    const style = (m, px1) => {
      if (!m.from) return null; const x = parse(m.a), y = m.to && parse(m.b); if (!m.to) return null; const d = px1, fromH = inHand(m.from), toH = inHand(m.to), main = ahead && m.to === 'c' + lastTo, held = old.sel != null && m.from === (old.sel < N ? 'c' + old.sel : `h${me}-${old.sel - N}/${(old.hands[me * 8 + old.sel - N] || 1) - 1}`), away0 = fromH ? +m.from[1] !== me : x.away, away1 = toH ? +m.to[1] !== me : y.away;
      const turn = away0 !== away1, roll = x.u !== y.u, near = held && d < cellW * .9, lift = (v) => cellW * v * HS, o = { lift: 130, hit: .88, h0: held ? cellW * .06 : 0 };
      if (main) { o.ms = span(d, (roll ? 372 : fromH ? 262 : 236) - (held ? 46 : 0), roll ? 108 : 128); if (near && !roll) o.ms = Math.max(190, o.ms * .62); o.h = lift((roll ? .34 : .16) + Math.min(5, d / cellW) * .024 + (mate ? .07 : 0)); if (mate) { o.ms += 130; o.fall = .34; o.hit = 1; } o.sound = ['KOMA', mate ? 1 : .92, mate ? .95 : 1]; }
      else { o.ms = span(d, 262, 112); o.h = lift(toH && ahead ? .42 : .24); o.hit = .4; o.sound = ['KOMA', toH ? .5 : .4, toH ? .9 : 1]; o.at = m.after ? 0 : hs.n * 70; } hs.n++;
      o.tip = away1 ? 'bottom' : 'top'; o.roll = roll; if (turn) o.turn = 180 * (d && m.to && away1 ? -1 : 1);
      if (fromH || toH || turn || roll) { o.html = turn || roll ? `<span class="${turn ? 'h2back' : ''}">${img(x, away0)}</span><span>${img(y, away1)}</span>` : img(y, away1); o.stay = toH && A.mob ? 70 : 0; }
      if (fromH) drops.set(m.from.split('/')[0], +m.from.split('/')[1]);
      if (toH) { const n = +m.to.split('/')[1]; gains.set(m.to.split('/')[0], n); o.hold = (e, ms) => (n ? count(e, n, ms) : HD.hide(A, e, ms)); }
      return o;
    };
    const count = (e, n, ms) => { const t = e.querySelector('b'); if (!t || ms <= 0) return; const n1 = t.textContent; t.textContent = n; t.style.visibility = n > 1 ? '' : 'hidden'; A.later(ms, () => { t.textContent = n1; t.style.visibility = ''; }); };
    // 始まり: 大橋流の順(玉 → 金・銀・桂・香 → 角 → 飛 → 歩)に、両者が手元から並べる
    const order = new Map(); if (!old && !moves) for (const o of [0, 1]) { const L = []; b.cells.forEach((v, i) => { if (v && (v > 0 ? 0 : 1) === o) L.push({ i, k: Math.abs(v), c: o ? W - 1 - i % W : i % W, r: o ? W - 1 - Math.floor(i / W) : Math.floor(i / W) }); }); const kc = (L.find((q) => q.k === 8) || { c: 4 }).c, f = (q) => Math.abs(q.c - (q.r === W - 1 ? kc : q.r === W - 2 ? -9 : (W - 1) / 2)); L.sort((x, y) => y.r - x.r || f(x) - f(y) || x.c - y.c).forEach((q, n) => order.set('c' + q.i, [n, q.r])); }
    const start = (s, k, P) => { const q = order.get(s); if (!q) return null; const [n, r] = q, { away } = parse(k); return { from: HD.outside(away ? -1 : 1, P.x, P), ms: W === 9 ? 330 : 380, at: 80 + n * (W === 9 ? 30 : 84), lift: 40, lag: 0, h: cellW * (.16 + Math.max(.06, (W - 1 - r) * .09)) * HS, hit: .7, tip: away ? 'bottom' : 'top', wait: false, sound: !away && (W !== 9 || n % 2 === 0) ? ['KOMA', .34, .98 + (n % 3) * .03] : null }; };
    hs.n = 0; const res = hs.end(want, { cost, style, start: order.size ? start : null, wait: 120 }); if (ask && !ask.ms) { const e = res.els.get('c' + ask.from), P = hs.was.get('c' + ask.from); if (e && P && !A.reduce) ask.ms = HD.slide(A, e, P, span(Math.hypot(P.x - HD.at(e).x, P.y - HD.at(e).y), 190, 90), KOMA_UP); }
    if (res.ms) { A.anim(res.ms + 30); if (moved) A.land(-1); } res.late('.smarks .q-last');
    if (old && !moved && !A.reduce && !ask) {
      const now = sel ? sel.from : null, name = (f) => (f < N ? 'c' + f : `h${me}-${f - N}`), up = (f) => (f < N ? KOMA_UP : HAND_UP);
      if (now !== old.sel && now != null) HD.pick(A, res.els.get(name(now)), true, up(now));
      if (now !== old.sel && old.sel != null) { const e = res.els.get(name(old.sel)), P = hs.was.get(name(old.sel)), d = e && P ? Math.hypot(P.x - HD.at(e).x, P.y - HD.at(e).y) : 0; if (d > cellW * .3) HD.slide(A, e, P, span(d, 220, 90), '', cellW * .1); else HD.pick(A, e, false, up(old.sel)); }
    }
    // ほかの持ち駒が場所をゆずる。スマホの札は、動きの間は前の札が出ているので、そちらの数と並びを直す
    if (moved && hs.fresh) {
      if (!A.mob) HD.settle(A, hs.was, res.els, /^h/, new Set([...gains].filter(([, n]) => !n).map(([s]) => s))); else {
        const box = (e) => e.closest('.mp-pl').getBoundingClientRect().left, x1 = new Map(); for (const [s, e] of res.els) if (inHand(s)) x1.set(s, e.getBoundingClientRect().left - box(e));
        queueMicrotask(() => document.querySelectorAll('#boardwrap .hk[data-h2]').forEach((e) => { const s = e.dataset.h2, n = drops.get(s); if (res.els.get(s) === e) return; if (n != null) { const t = e.querySelector('b'); if (!n) e.style.visibility = 'hidden'; else if (t) { t.textContent = n; if (n < 2) t.style.visibility = 'hidden'; } } const d = x1.has(s) ? (x1.get(s) - (e.getBoundingClientRect().left - box(e))) / HD.zoom() : 0; if (Math.abs(d) > 1) e.animate([{ translate: '0 0' }, { translate: `${d}px 0` }], { duration: 200 * A.speed, delay: Math.min(180, res.ms * .4) * A.speed, easing: 'cubic-bezier(.3,0,.25,1)', fill: 'forwards' }); }));
      }
    }
    prevSh = { h: A.handle, moves, hands: b.hands.slice(), sel: sel && A.view.human ? sel.from : null, ask };
  }


  // ---------------------------------------------------------------- コネクトフォー(見本: 木の板と台、仮置き → 決定で落ちる)
  let prevC4 = null, c4pre = null;
  let c4WinSeen = '';
  function c4(b, A) {
    const { pair } = window.BOARDKIT;
    pair(A, '赤', '#C8362E', '青', '#2F5FAE');
    const legal = new Set(A.view.human ? A.view.legal : []);
    const col = (v) => (v === 1 ? 'r' : 'u');
    const lowest = (c) => { for (let r = 0; r < 6; r++) if (!b.cells[r * 7 + c]) return r; return -1; };
    const samePosition = prevC4?.h === A.handle && prevC4.cells.every((v, i) => v === b.cells[i]);
    if (!samePosition || !A.pre || !legal.has(c4pre)) c4pre = null;
    const turnCol = col(b.turn + 1);
    const old = prevC4 && prevC4.h === A.handle ? prevC4.cells : null;
    const win = new Set(b.win || []);
    let discs = '';
    b.cells.forEach((v, i) => {
      if (!v) return;
      const r = Math.floor(i / 7), c = i % 7, dr = 5 - r;
      const fresh = old && !old[i] && i === b.last;
      discs += `<span class="c4d ${col(v)} ${fresh ? 'fresh' : ''} ${win.has(i) ? 'win' : ''}" data-ci="${i}" data-r="${dr}" style="left:${c * 100 / 7}%;top:${dr * 100 / 6}%"></span>`;
    });
    const top = Array.from({ length: 7 }, (_, c) => `<div class="c4slot${c4pre === c ? ' pre' : ''}" data-col="${c}">${legal.has(c) ? `<span class="c4d ${turnCol} hov"></span>` : ''}</div>`).join('');
    const front = Array.from({ length: 42 }, (_, k) => { const dr = Math.floor(k / 7), c = k % 7, i = (5 - dr) * 7 + c; return `<button class="c4cell ${i === b.last ? 'lastc' : ''}" data-col="${c}" ${legal.has(c) && lowest(c) * 7 + c === i ? `data-land="${c}"` : ''} ${legal.has(c) ? '' : 'disabled'} aria-label="${c + 1}列"></button>`; }).join('');
    const ghostDiscs = Array.from({ length: 7 }, (_, c) => { if (!legal.has(c)) return ''; const r = lowest(c); return `<span class="c4d ${turnCol} c4gh" data-gc="${c}" style="left:${c * 100 / 7}%;top:${(5 - r) * 100 / 6}%"></span>`; }).join('');
    if (old && old.some((v, i) => v !== b.cells[i])) { A.anim(900); const fr = b.last >= 0 ? 5 - Math.floor(b.last / 7) : 3; A.land((430 + fr * 70) * 0.5); }
    // 4 つそろった所(ユーザーが見本から選んだ A): 端から順に金の輪がポンと広がって残り、最後に線が端から端へ。札(円盤)も順にふくらむ
    let wl = '', winOrder = [], winFill = null;
    if (b.win && b.win.length >= 2) {
      winOrder = b.win.slice().sort((x, y) => (x % 7) - (y % 7) || Math.floor(y / 7) - Math.floor(x / 7));
      const k = A.handle + ':' + b.win.join(','), fresh = c4WinSeen !== k; c4WinSeen = k;
      const delay = (old && old.some((v, i) => v !== b.cells[i]) ? 900 : 0) * A.speed, gap = 160;
      wl = `<svg class="c4wl"></svg>`;
      // 円盤の本当の位置(落ちる動きの途中でも動かない offset)から、輪と線を px で描く(ずれないように)
      winFill = () => {
        const bd = document.querySelector('#boardwrap .c4board'), svg = bd && bd.querySelector('.c4wl'), dz = bd && bd.querySelector('.c4discs'); if (!svg || !dz) return;
        const pts = winOrder.map((i) => { const e = dz.querySelector(`.c4d[data-ci="${i}"]`); return e ? [dz.offsetLeft + e.offsetLeft + e.offsetWidth / 2, dz.offsetTop + e.offsetTop + e.offsetHeight / 2, e.offsetWidth / 2] : null; }).filter(Boolean);
        if (pts.length < 2) return;
        const rad = pts[0][2];
        svg.setAttribute('viewBox', `0 0 ${bd.clientWidth} ${bd.clientHeight}`);
        const rings = pts.map(([x, y], n) => `<circle class="wpop" cx="${x}" cy="${y}" r="${rad * .5}" fill="none" stroke="#FFD94F" stroke-width="${rad * .24}" style="--k:${n * gap}ms"/><circle class="wrg" cx="${x}" cy="${y}" r="${rad * 1.18}" fill="none" stroke="#FFF3B0" stroke-width="${rad * .2}" style="--k:${n * gap}ms"/>`).join('');
        svg.innerHTML = `<g class="wfx pop c4 ${fresh ? 'go' : ''}" style="--wd:${delay}ms;--wl:${(pts.length - 1) * gap + 300}ms">${rings}<path class="wl" pathLength="1" d="M${pts[0][0]} ${pts[0][1]}L${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]}" stroke="#FFF3B0" stroke-width="${rad * .32}" stroke-linecap="round" fill="none"/></g>`;
      };
      if (fresh) {
        A.anim(delay + 1400);
        requestAnimationFrame(() => winOrder.forEach((i, n) => { const e = document.querySelector(`#boardwrap .c4d[data-ci="${i}"]`); if (e) e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)', offset: .4 }, { transform: 'scale(.94)', offset: .7 }, { transform: 'scale(1)' }], { duration: 450, delay: delay + n * gap, easing: 'ease-out' }); }));
      }
    }
    prevC4 = { h: A.handle, cells: b.cells.slice() };
    A.board(`<div class="c4"><div class="c4top">${top}</div><div class="c4board"><div class="c4discs">${discs}${ghostDiscs}</div><div class="c4wood"></div><div class="c4front">${front}</div>${wl}</div><div class="c4base"></div><div class="c4floor"></div></div>`, (d) => {
      if (d.col == null || !A.view.human) return;
      const c = +d.col; if (!legal.has(c)) return;
      if (A.pre && c4pre !== c) { c4pre = c; A.redraw(); return; }
      c4pre = null; A.play(c);
    });
    if (winFill) winFill();
    const root = document.querySelector('#boardwrap .c4');
    if (root && A.view.human) {
      // カーソルを合わせた列: 上に薄く浮かせる。クリックした列(仮置き): 普通の色で止めて置き、別の列をクリックするまで動かさない
      const hov = (c) => { root.querySelectorAll('.c4slot.h').forEach((e) => e.classList.remove('h')); if (c == null || !legal.has(c) || c4pre != null) return;
        const sl = root.querySelector(`.c4slot[data-col="${c}"]`); if (sl) sl.classList.add('h'); };
      root.querySelectorAll('.c4cell.land').forEach((e) => e.classList.remove('land'));
      if (c4pre != null) { const ld = root.querySelector(`[data-land="${c4pre}"]`); if (ld) ld.classList.add('land'); }
      root.onmouseover = (e) => { const t = e.target.closest('[data-col]'); hov(t ? +t.dataset.col : null); };
      root.onmouseleave = () => hov(null);
    }
    requestAnimationFrame(() => {
      const d = document.querySelector('.c4d.fresh'); if (!d) return;
      const dr = +d.dataset.r, h = d.offsetHeight / 0.94, dist = (dr + 1.15) * h, K = (o, y, e) => ({ offset: o, transform: `translateY(${-y}px)`, easing: e });
      d.animate([K(0, dist, 'cubic-bezier(.5,0,1,.7)'), K(.5, 0, 'cubic-bezier(0,.5,.5,1)'), K(.66, h * .42, 'cubic-bezier(.5,0,1,.5)'), K(.8, 0, 'cubic-bezier(0,.5,.5,1)'), K(.88, h * .14, 'cubic-bezier(.5,0,1,.5)'), K(.95, 0, 'ease-out'), K(.975, h * .035, 'ease-in'), K(1, 0)], { duration: (430 + dr * 70) * A.speed });
    });
  }

  Object.assign(window.RENDER, { reversi, shogi, c4 });
})();
