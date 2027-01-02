/* 平らな盤(立体が使えない時)で、手で物を動かす時の動き(2027-01-02)。将棋・5五将棋・チェス・チェッカー・リバーシ・碁・五目ならべ・モリスだけが使う。
 * 立体の盤の js/boards/t3-hand.mjs と同じ手順・同じ長さ: つまんで持ち上げる → 運ぶ → 下ろして置く。横と上下は別の時計で進み、1 本の放物線で跳ねない。大きさは、持ち上げた分だけ近く見えるほかは変えない。
 * 使い方: 物の要素に data-h2="置き場の名前" を付けて、
 *   const s = HAND2D.begin(A);  A.board(html, tap);  s.end(want, {...});
 * 前の盤との違い(物が無くなった置き場・増えた置き場)を組にし、今ある場所から運ぶ。描き直し(選び直しなど)で要素が作り直されても、飛んでいる物は途中から続ける。
 * 途中の場所を打ちながら進むのは o.hops、一緒に運ぶもう 1 つ(チェッカーのキングの上の 1 枚)は o.and = { P0, P1, at, ms, html … }。
 * 長さ・時刻は「速さ」の設定を掛ける前のミリ秒。場所は画面の px。 */
window.HAND2D = (() => {
  const mj = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (10 + x * (6 * x - 15)));
  const push = (x) => (x <= 0 || x >= 1 ? 0 : x * (60 + x * (120 * x - 180)) / 5.7735); // mj で運ぶ時の加速(いちばん大きい所で 1)
  const fall = (x, v) => { if (x >= 1) return 1; const a = x * x; return v * a + (1 - v) * a * (3 - 2 * x); };
  const n2 = (v) => +v.toFixed(3), now = () => performance.now(), stage = () => document.querySelector('.stage') || document.body;
  let last = null, until = 0; // last = 前の盤 { h, want }、until = いま動いている物が着く時刻(最後の手の印などは、それまで出さない)
  const live = new Map(); // 置き場 → いま、そこへ向かっている物
  const at = (e) => { const r = (e.querySelector('img') || e).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
  const zoom = () => { const s = stage(); return s.getBoundingClientRect().width / s.offsetWidth || 1; };
  /** 要素の中の 1px が画面の何 px か(逆さに置いた盤では負) */
  const unit = (e) => (e.ownerSVGElement ? e.parentNode.getScreenCTM().a || 1 : e.closest('.rot180') ? -zoom() : zoom());

  /** 運ぶ道すじを、コマごとの姿にする。P0・P1 = 始めと終わりの場所、z = unit
   *  o: ms / h 持ち上げる高さ(px)・h0・h1 始めと終わりの高さ / tip 着く時に先に触れる端('top'・'bottom'。残りの側がその後に寝る)/ turn 始めの向き(度)/ roll 途中で裏返す / bow [x, y] 途中で横へふくらむ量(px。間にある物の横を回る)/ lean 動き出し・止まりで傾く角度(度。上をつまむ背の高い物)/ lift・lag・brake・fall・hit は t3-hand.mjs の path と同じ / shade 影(HTML の要素だけ)/ wait = false で、動き出すまで見せない */
  function frames(P0, P1, z, o) {
    const ms = o.ms, put = o.tip ? Math.min(50, ms * .2) : 0, E = ms - put, L = Math.min(o.lift ?? 140, E * .55), a0 = L * (o.lag ?? .34), b0 = Math.max(a0 + 1, E - ms * (o.brake ?? .05)), c0 = Math.max(L * .8, b0 - (b0 - a0) * (o.fall ?? .42));
    const h = o.h ?? 10, h0 = o.h0 ?? 0, h1 = o.h1 ?? 0, s0 = P0.w / P1.w, dx = P0.x - P1.x, dy = P0.y - P1.y, N = Math.max(8, Math.min(48, Math.round(ms / 17))), fr = []; let half = .5, got = false;
    for (let i = 0; i <= N; i++) {
      const x = ms * i / N, t = Math.min(x, E), p = mj((t - a0) / (b0 - a0)), d = t <= c0 ? 0 : fall((t - c0) / (E - c0), o.hit ?? .6), y = h0 + (h - h0) * mj(t / L) - (h - h1) * d, g = 1 + (o.grow ?? .05) * (h ? y / h : 0);
      const tip = put ? 1 - .08 * (x < E ? mj((p - .6) / .4) : 1 - ((x - E) / put) ** 2) : 1, k = mj((p - (o.roll ? .05 : .02)) / (o.roll ? .8 : .9)), sx = o.roll ? Math.max(.05, Math.abs(Math.cos(Math.PI * k))) : 1, s = (s0 + (1 - s0) * p) * g, ty = put ? (o.tip === 'top' ? -1 : 1) * (1 - tip) * P1.h * .32 : 0, w = o.bow ? 1 - (2 * p - 1) ** 4 : 0, [wx, wy] = o.bow || [0, 0], an = (o.turn ? o.turn * (1 - k) : 0) + (o.lean ? o.lean * push((t - a0) / (b0 - a0)) : 0);
      if (!got && k >= .5) { got = true; half = i / N; }
      const f = { offset: i / N, transform: i === N && !h1 ? 'none' : `translate(${n2((dx * (1 - p) + wx * w) / z)}px,${n2((dy * (1 - p) + wy * w - y + ty) / z)}px)${o.turn || o.lean ? ` rotate(${n2(an)}deg)` : ''} scale(${n2(s * sx)},${n2(s * tip)})` };
      if (o.shade) f.filter = `drop-shadow(0 ${n2(Math.max(0, y) * .55)}px ${n2(Math.max(0, y) * .32)}px rgba(40,22,8,${n2(.42 * Math.min(1, Math.max(0, y) / 6))}))`; fr.push(f);
    }
    fr.half = half; return fr;
  }
  /** 途中の場所を 1 つずつ打ちながら進む(チェッカーの連続で跳ぶ手)。o.hops = [{ P0, P1, ms, h, … }]。o.ms はその合計 */
  function steps(P1, z, o) {
    const fr = []; let t = 0;
    for (const q of o.hops) { const s = q.P1.w / P1.w, dx = n2((q.P1.x - P1.x) / z), dy = n2((q.P1.y - P1.y) / z); frames(q.P0, q.P1, z, { ...o, ...q }).forEach((f, i) => { if (t && !i) return; fr.push({ ...f, offset: Math.min(1, (t + f.offset * q.ms) / o.ms), transform: `translate(${dx}px,${dy}px) ${f.transform === 'none' ? '' : f.transform} scale(${n2(s)})` }); }); t += q.ms; }
    fr.half = .5; return fr;
  }
  const path = (P0, P1, z, o) => (o.hops ? steps(P1, z, o) : frames(P0, P1, z, o));
  const play = (A, e, fr, ms, delay, more) => e.animate(fr, { duration: Math.max(1, ms * A.speed), delay: delay * A.speed, fill: 'backwards', ...more });
  /** 動いている間(ms)だけ、ほかの物より手前に出す(SVG の中では、並びの最後へ移し、着いたら元の順へ戻す) */
  const sortBack = (e) => { if (e.isConnected) e.parentNode.insertBefore(e, [...e.parentNode.children].find((q) => q !== e && !q.h2up && q.h2n > e.h2n) || null); };
  function front(A, e, ms) { if (e.ownerSVGElement) { if (!(ms > 0) || e.h2n == null) return; if (e.parentNode.lastElementChild !== e) e.parentNode.append(e); const t = e.h2up = {}; A.later(ms, () => { if (e.h2up === t) { e.h2up = null; sortBack(e); } }); } else if (ms > 0) e.animate([{ zIndex: 8 }, { zIndex: 8 }], { duration: ms * A.speed }); }
  const hide = (A, e, ms) => { if (e && ms > 0) e.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: ms * A.speed }); };
  /** 入れ物をまたぐ物・着いた所に残らない物は、写しを画面に重ねて運ぶ */
  function ghost(A, P0, P1, o) {
    const st = stage(), r = st.getBoundingClientRect(), z = zoom(), g = document.createElement('div'), fr = path(P0, P1, z, o); g.className = 'h2fly ' + (o.cls || ''); g.innerHTML = o.html;
    Object.assign(g.style, { left: (P1.x - P1.w / 2 - r.left) / z + 'px', top: (P1.y - P1.h / 2 - r.top) / z + 'px', width: P1.w / z + 'px', height: P1.h / z + 'px' }); st.append(g);
    const a = play(A, g, fr, o.ms, o.at, { fill: 'both', endDelay: (o.stay || 0) * A.speed }), [c0, c1] = g.children;
    if (c1) { const f = fr.half, w = o.roll ? .012 : .07, e = Math.min(.99, f + w); play(A, c0, [{ opacity: 1 }, { opacity: 1, offset: e }, { opacity: 0, offset: e }, { opacity: 0 }], o.ms, o.at, { fill: 'both' }); play(A, c1, [{ opacity: 0 }, { opacity: 0, offset: Math.max(0, f - w) }, { opacity: 1, offset: e }, { opacity: 1 }], o.ms, o.at, { fill: 'both' }); } // 下の絵は、上の絵が出切るまで残す(透けない)
    if (o.wait === false) hide(A, g, o.at); const off = () => g.remove(); a.finished.then(off, off); return g;
  }
  /** m.to(着いた所の要素 e)へ、P0 から P1 へ運ぶ */
  function go(A, m, e, P0, P1, o) {
    const t0 = now(), f = { key: m.b, t0, end: t0 + (o.at + o.ms + (m.to && o.html ? o.stay || 0 : 0)) * A.speed, g: null, and: null, again: null };
    if (o.run) f.again = (q) => o.run(q, o.at - (now() - t0) / A.speed); // その場で動く物(裏返る石)は、自分で描く。2 つ目 = 始まるまでの時間(負なら、もう始まっている)
    else if (o.html) { f.g = ghost(A, P0, P1, o); f.again = (q) => { const ms = (f.end - now()) / A.speed; if (o.hold) o.hold(q, ms); else hide(A, q, ms); }; }
    else if (e) { const z = unit(e), fr = path(P0, P1, z, { shade: !e.ownerSVGElement, ...o }); f.again = (q) => { if (q.ownerSVGElement) { q.style.transformBox = 'fill-box'; q.style.transformOrigin = 'center'; } const at1 = o.at - (now() - t0) / A.speed; play(A, q, fr, o.ms, at1); front(A, q, at1 + o.ms); if (o.wait === false) hide(A, q, at1); }; }
    if (o.and) f.and = ghost(A, o.and.P0, o.and.P1, o.and); if (m.to) live.set(m.to, f); if (e && f.again) f.again(e); until = Math.max(until, f.end); const say = (q, t) => { if (q && q.sound) A.sfx(q.sound[0], t, { volume: q.sound[1], rate: q.sound[2] ?? 1 }); }; say(o, o.at + o.ms); if (o.and) say(o.and, o.and.at + o.and.ms); let t = o.at; for (const q of o.hops || []) say(q, t += q.ms);
  }
  const clear = () => { document.querySelectorAll('.h2fly').forEach((g) => g.remove()); live.clear(); until = 0; };

  /** 前 a と今 b(どちらも Map(置き場 → 種類))の違いを、物の動きの組にする。cost(置き場, 種類, 行き先, 種類) の小さい組から決める(1e6 以上は組まない)
   *  返り値は動かす順: { from, a, to, b, after }。from が無い = 新しく出す、to が無い = 盤から出て行く、after = その行き先を先に空ける物 */
  function diff(a, b, cost) {
    const left = [], miss = [], L = [], out = [], P = new Set(), R = new Set(), by = new Map(), done = new Set(), list = [];
    for (const [s, k] of a) if (b.get(s) !== k) left.push([s, k]); for (const [s, k] of b) if (a.get(s) !== k) miss.push([s, k]);
    if (cost) for (const p of left) for (const q of miss) { const c = cost(p[0], p[1], q[0], q[1]); if (c < 1e6) L.push([c, p, q]); } L.sort((x, y) => x[0] - y[0]);
    for (const [, p, q] of L) if (!P.has(p) && !R.has(q)) { P.add(p); R.add(q); out.push({ from: p[0], a: p[1], to: q[0], b: q[1] }); }
    for (const p of left) if (!P.has(p)) out.push({ from: p[0], a: p[1], to: null, b: null }); for (const q of miss) if (!R.has(q)) out.push({ from: null, a: null, to: q[0], b: q[1] });
    for (const m of out) if (m.from) by.set(m.from, m); const put = (m) => { if (done.has(m)) return; done.add(m); const o = by.get(m.to); if (o && o !== m) { put(o); m.after = o; } list.push(m); };
    for (const m of out) if (!m.to) put(m); for (const m of out) put(m); return list;
  }

  /** 決着の後の盤の姿を覚えておく(「もう一度」では画面ごと作り直されるので、その前に測る) */
  function remember(A, ms) {
    const me = last, size = () => { const r = stage().getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }; me.snap = null;
    setTimeout(() => {
      if (last !== me || !document.querySelector('.stage [data-h2]')) return; const r = stage().getBoundingClientRect(), z = zoom(), L = [];
      for (const e of document.querySelectorAll('.stage [data-h2]')) { const url = /url\("?([^")]+)/.exec(getComputedStyle(e).backgroundImage); if (url) { const q = e.getBoundingClientRect(); L.push({ src: url[1], x: (q.left - r.left) / z, y: (q.top - r.top) / z, w: q.width / z, h: q.height / z, fit: 'fill', up: !!e.closest('.rot180') }); continue; } for (const g of e.querySelectorAll('img, image')) { const q = g.getBoundingClientRect(), m = g.ownerSVGElement ? null : getComputedStyle(g); if (q.width < 2) continue; L.push({ src: g.ownerSVGElement ? g.getAttribute('href') || g.getAttributeNS('http://www.w3.org/1999/xlink', 'href') : g.currentSrc || g.src, x: (q.left - r.left) / z, y: (q.top - r.top) / z, w: q.width / z, h: q.height / z, fit: m ? m.objectFit : 'fill', up: !g.ownerSVGElement && !!e.closest('.rot180') !== /matrix\(-1/.test(m.transform) }); } }
      me.snap = { size: size(), at: size, L };
    }, (ms + 80) * A.speed);
  }
  /** もう一度: 前の対局の駒を、上半分は奥へ・下半分は手前へ、近い段から順に持ち上げて引き上げる。段ごとにまとめて動かす(軽い)。返り値 = 次の駒を並べ始めてよい時刻(ミリ秒) */
  function sweep(A, old) {
    const q = old && old.snap; if (!q || A.reduce || A.view.moves || q.size !== q.at() || !q.L.length) return 0; const st = stage(), H = st.offsetHeight, cy = q.L.reduce((a, p) => a + p.y + p.h / 2, 0) / q.L.length, top = Math.min(...q.L.map((p) => p.y)), bot = Math.max(...q.L.map((p) => p.y + p.h)), mid = (top + bot) / 2, rows = new Map(), u = q.L[0].h; if (!(cy > 0)) return 0;
    for (const p of q.L) { const c = p.y + p.h / 2, s = c >= mid ? 1 : -1, k = s + ':' + Math.round((s > 0 ? bot - c : c - top) / (u * .9)); (rows.get(k) || rows.set(k, { s, n: +k.split(':')[1], L: [] }).get(k)).L.push(p); }
    const most = Math.max(1, ...[...rows.values()].map((r) => r.n)); for (const { s, n, L } of rows.values()) {
      const g = document.createElement('div'); g.className = 'h2fly'; Object.assign(g.style, { left: 0, top: 0, width: '100%', height: '100%', zIndex: 20 - n }); g.innerHTML = L.map((p) => `<img src="${p.src}" alt="" draggable="false" style="position:absolute;left:${n2(p.x)}px;top:${n2(p.y)}px;width:${n2(p.w)}px;height:${n2(p.h)}px;object-fit:${p.fit};max-width:none${p.up ? ';transform:rotate(180deg)' : ''}">`).join(''); st.append(g);
      const D = s > 0 ? H - Math.min(...L.map((p) => p.y)) + u * .3 : Math.max(...L.map((p) => p.y + p.h)) + u * .3, all = (s > 0 ? H - mid : mid) + u, fr = []; for (let i = 0; i <= 16; i++) { const x = i / 16, v = x < .16 ? 0 : ((x - .16) / .84) ** 1.9; fr.push({ transform: `translate(0,${n2(-u * .16 * mj(x / .4) + s * Math.min(D + u * .16, all * v))}px)` }); }
      const a = g.animate(fr, { duration: 300 * A.speed, delay: (20 + 90 * n / most) * A.speed, fill: 'both' }), off = () => g.remove(); a.finished.then(off, off);
    }
    return 330;
  }

  /** A.board の前に呼ぶ(物の今の場所を覚える)。返り値の end を、A.board の後に呼ぶ */
  function begin(A) {
    const was = new Map(), W = document.querySelector('#boardwrap'), box = W && W.getBoundingClientRect(), same = last && last.h === A.handle; if (!same) clear();
    else document.querySelectorAll('.stage [data-h2]').forEach((e) => { const s = e.dataset.h2, f = live.get(s); was.set(s, at(f && f.g && f.g.isConnected ? f.g : e)); });
    return { was, fresh: !!same && !A.reduce, end: (want, o = {}) => end(A, was, box, want, o) };
  }
  /** want = Map(置き場 → 種類)。cost は diff と同じ。style(m, 距離 px) = その動き(frames の o と、at・html・cls・hold・stay・sound。now = 始める時刻を、行き先が空くのを待たずに決める)。from(m)・to(m) = 盤の外の場所。start(置き場, 種類, 場所) = 対局の始めに並べる動き(style と同じ物 + from) */
  function end(A, was, box, want, o) {
    const old = last && last.h === A.handle ? last : null, W = document.querySelector('#boardwrap'), b1 = W.getBoundingClientRect(), els = new Map(), base = (s) => s.split('/')[0]; document.querySelectorAll('.stage [data-h2]').forEach((e, n) => { e.h2n = n; els.set(e.dataset.h2, e); }); const wait = last && last.h !== A.handle ? sweep(A, last) : 0; last = { h: A.handle, want }; if (A.view.outcome && !A.reduce) setTimeout(() => last && last.h === A.handle && remember(A, Math.max(0, until - now()) / A.speed), 0);
    const same = old && (was.size || !old.want.size) && !A.reduce && box && Math.abs(box.width - b1.width) < 1 && Math.abs(box.height - b1.height) < 1, el = (s) => (s ? els.get(base(s)) : null);
    for (const [s, f] of [...live]) { const e = el(s); if (now() > f.end - 4 || !same || want.get(s) !== f.key || !e) { live.delete(s); if (!same || want.get(s) !== f.key) for (const g of [f.g, f.and]) if (g) g.remove(); } else f.again(e); }
    const out = { list: [], ms: 0, els, el, late: (q) => { const ms = (until - now()) / A.speed; if (ms > 8 && !A.reduce) document.querySelectorAll('.stage ' + q).forEach((e) => hide(A, e, ms)); } };
    if (!same) { until = 0; if (!old && o.start && !A.reduce) for (const [s, k] of want) { const e = el(s); if (!e) continue; const P = at(e), q = o.start(s, k, P); if (q) { go(A, { to: s, b: k }, e, q.from, P, { ...q, at: (q.at || 0) + wait }); out.ms = Math.max(out.ms, (q.at || 0) + wait + q.ms); } else if (wait) hide(A, e, wait); } else if (wait) for (const e of els.values()) hide(A, e, wait); return out; }
    const list = out.list = diff(old.want, want, o.cost);
    for (const m of list) {
      const e = el(m.to), P0 = (m.from && was.get(base(m.from))) || (o.from && o.from(m)), P1 = e ? at(e) : o.to && o.to(m); m.t = m.after ? (m.after.t || 0) + (o.wait ?? 110) : 0; if (!P0 || !P1 || !P1.w) continue;
      const q = o.style(m, Math.hypot(P0.x - P1.x, P0.y - P1.y), P1); if (!q) continue; q.at = m.t = q.now ?? Math.max(q.at || 0, m.t); m.end = q.at + q.ms; go(A, m, e, P0, P1, q); out.ms = Math.max(out.ms, m.end);
    }
    return out;
  }
  /** 並びの中の物(置き場の名前が re に合う物)が場所をゆずる・詰める */
  function settle(A, was, els, re, skip, delay = 0) {
    for (const [s, e] of els) { const o = was.get(s); if (!o || !re.test(s) || skip.has(s)) continue; const p = at(e), z = unit(e), dx = (o.x - p.x) / z, dy = (o.y - p.y) / z; if (Math.hypot(dx, dy) > 1.5) play(A, e, [{ translate: `${n2(dx)}px ${n2(dy)}px`, easing: 'cubic-bezier(.3,0,.25,1)' }, { translate: '0 0' }], 200, delay); }
  }
  /** 選んで持ち上げる・やめて下ろす。up = 持ち上げた姿(css の .sel と同じ物) */
  const pick = (A, e, on, up) => { if (e && !A.reduce) e.animate(on ? [{ transform: 'none' }, { transform: up }] : [{ transform: up }, { transform: 'none' }], { duration: (on ? 130 : 150) * A.speed, easing: on ? 'cubic-bezier(.2,.7,.3,1)' : 'cubic-bezier(.5,0,.8,.6)' }); };
  /** 持ったまま横へ運ぶ(up = 着いた時の姿)。h = 途中で上げる高さ(px)。返り値は長さ */
  const slide = (A, e, P0, ms, up = '', h = 0) => { const P1 = at(e), z = unit(e), fr = []; for (let i = 0; i <= 14; i++) { const p = mj(i / 14), y = h * Math.sin(Math.PI * i / 14); fr.push({ transform: `translate(${n2((P0.x - P1.x) * (1 - p) / z)}px,${n2(((P0.y - P1.y) * (1 - p) - y) / z)}px) ${up}` }); } play(A, e, fr, ms, 0); front(A, e, ms); return ms; };
  /** 画面の外(手前 side = 1、奥 = -1)の場所。x = 画面の横の px */
  const outside = (side, x, P) => { const r = stage().getBoundingClientRect(); return { x, y: side > 0 ? r.bottom + P.h * .7 : r.top - P.h * .7, w: P.w, h: P.h }; };
  /** 組に入らない動きを 1 つ足す(昇格する歩を、置いた後に下げる時など)。o.at = 始める時刻、o.html = 絵 */
  const fly = (A, P0, P1, o) => { until = Math.max(until, now() + (o.at + o.ms) * A.speed); return ghost(A, P0, P1, o); };
  /** 手番の変わらない間に、盤の上の物を運ぶ(途中のマスまで進める・やめて戻す)。slot = 今の置き場 */
  const move = (A, slot, key, e, P0, o) => { e.getAnimations().forEach((a) => a.cancel()); go(A, { to: slot, b: key }, e, P0, at(e), { at: 0, ...o }); return o.ms; };
  return { begin, diff, settle, pick, slide, move, fly, outside, at, hide, clear, zoom, mj, busy: () => until - now() };
})();
