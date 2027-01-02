/* カードゲームの机(2026-12-28)。布や革の机の上に、そのゲームの敷物(ポーカーは革のふちの卓・花札は畳の上の毛氈)を敷く。
 * 札は本物の絵柄の画像(assets/cards/。作り方は tools/cards/)。見た目は css/desk.css。
 * 画像が読めるまで(読めない時も)は、これまでの字の札をそのまま出す(html.pcimg が付いたら絵柄に替わる)。 */
window.DESK = (() => {
  const CLOTH = { daifugo: 'wine', hearts: 'indigo', war: 'moss', sevens: 'teal', memory: 'slate', uno: 'slate', oldmaid: 'plum', butanoshippo: 'earth', ginrummy: 'forest', vulture: 'earth', takoyaki: 'wine', rummikub: 'teal',
    speed: 'indigo', solitaire: 'forest', poker: 'rail-red', holdem: 'rail-blue', blackjack: 'rail-green', hanafuda: 'mousen', take6: 'own', incangold: 'own', battleship: 'own', goita: 'own', skull: 'own', coyote: 'own', roulette: 'own' }; // own = 敷物はゲームの側にある(机だけ)
  // 机の背景: [素材, 色]。木の板は使わない(2027-01-02 ユーザー「背景が全部木の板なのをやめて」)。無いもの(花札・ごいた)は畳
  const GROUND = { daifugo: ['linen', '#eadfca'], hearts: ['linen', '#e2dccf'], war: ['linen', '#e8dcc0'], sevens: ['linen', '#ead9b8'], memory: ['linen', '#ece3d0'], uno: ['linen', '#ecd9a8'], oldmaid: ['linen', '#d9d3dc'], butanoshippo: ['linen', '#b9cbd0'], ginrummy: ['linen', '#e6dcc6'], vulture: ['linen', '#c3cfc9'], takoyaki: ['linen', '#e9dcc0'], rummikub: ['linen', '#eadfca'], speed: ['linen', '#d5dadb'], solitaire: ['linen', '#dfd6c4'], poker: ['damask', '#2f3f5c'], holdem: ['damask', '#6a2231'], blackjack: ['damask', '#63202e'], roulette: ['damask', '#2c3a55'], take6: ['linen', '#eee2c8'], incangold: ['linen', '#9fbdb9'], battleship: ['hide', '#33475c'], skull: ['hide', '#3d4349'], coyote: ['linen', '#eadcc2'] };
  const under = (id) => GROUND[id] ? `assets/ground/${GROUND[id][0]}.webp` : 'assets/table3d/tatami.webp';
  const R = document.documentElement, IMG = ['faces', 'faces-j', 'back', 'joker'].map((n) => `assets/cards/${n}.webp`);
  let ready = null;
  const load = () => ready || (ready = Promise.all(IMG.map((s) => { const i = new Image(); i.src = s; return i.decode(); })).then(() => R.classList.add('pcimg'), () => { ready = null; }));
  // 遊ぶ前(設定の画面)に、卓と敷物の絵も読んでおく(始めた時に、絵の無い卓が見えないように)
  const warm = (id) => { const c = CLOTH[id]; if (!c) return; if (c === 'own') { new Image().src = under(id); return; } load(); for (const u of [under(id), `assets/desk/${/^(rail|mousen)/.test(c) ? c : 'cloth-' + c}.webp`]) new Image().src = u; };
  // 小さく出る札は、角の字が大きい札(実物の「大きい字のトランプ」)にする。幅は画面の上の大きさで決める
  const SEL = '.pc.f,.pcard.f';
  let sized = true;
  function sizes(root) {
    sized = true; const el = [...root.querySelectorAll(SEL)]; if (!el.length) return; const mob = R.classList.contains('mobui') || !!document.querySelector('.play-screen.mp'), lim = mob ? 200 : 57;
    const sc = root.querySelector('.twelve-scene,.mp-scene'), z = sc && sc.offsetWidth ? sc.getBoundingClientRect().width / sc.offsetWidth : 1, w = el.map((e) => (e.offsetWidth || 99) * z);
    // 同じ盤の札は、手札も場の札も同じ刷り方にする(手札から場へ出した時に、札の絵が変わらないように)
    const one = !!root.querySelector('.tw') && el.some((e, i) => w[i] < lim && w[i] > 0 && !e.matches('.mini') && !e.closest('.fan'));
    el.forEach((e, i) => e.classList.toggle('cj', (one || w[i] < lim) && w[i] > 0));
  }
  // 札の写しを作る前に、描いたばかりの盤の刷り方を決めておく
  const print = (e) => { if (!sized) { const w = document.getElementById('boardwrap'); if (w && w.contains(e)) sizes(w); } };
  // 札 1 枚ごとに決まっている小さいずれ(同じ札はいつも同じ。手で置いたように見せる)
  const jit = (id, k = 1) => { const x = Math.sin((+id + 1) * 12.9898 + k * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  function mount(wrap, id) {
    const st = wrap.closest('.stage'), c = CLOTH[id]; if (!st) return;
    if (!c) { if (st.classList.contains('desk')) { st.classList.remove('desk'); delete st.dataset.desk; delete st.dataset.ground; delete st.dataset.tone; } return; }
    if (c !== 'own') load(); st.classList.add('desk'); const g = GROUND[id] || ['tatami', '#a9a268'], n = parseInt(g[1].slice(1), 16); st.dataset.ground = g[0]; st.dataset.tone = (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 < 125 ? 'dark' : 'light'; st.style.setProperty('--gr', g[1]); st.dataset.desk = c; st.dataset.cloth = c === 'own' ? 'own' : c.startsWith('rail') ? 'rail' : c === 'mousen' ? 'mousen' : 'cloth';
    sized = false; if (window.FLY) FLY.adopt(wrap); queueMicrotask(() => sizes(wrap));
  }
  // 卓の盤(.tw)は、変わった所だけを書き替える(前は 1 手ごとに卓・52 枚・名札を全部作り直し、布も札も塗り直していた)。書き替えたら true
  // 動きの途中で中身だけ前の物に替えてある所(_tmp の印。A.swap など)は、作り直す
  let kept = null;
  const KEYS = ['pos', 'cid', 'cc', 'seat', 'fan', 'slot'], keyIn = (e) => { for (const k of KEYS) if (e.dataset[k] != null) return k + e.dataset[k]; return e.classList.contains('slot') ? 's' + e.style.gridArea : e.classList[0] || ''; };
  const alike = (l, n) => l.nodeType === n.nodeType && !l._tmp && (l.nodeType !== 1 || (l.tagName === n.tagName && keyIn(l) === keyIn(n)));
  function sync(l, n) {
    if (l.nodeType !== 1) { if (l.data !== n.data) l.data = n.data; return; }
    if (l.isEqualNode(n)) return;
    for (const a of [...l.attributes]) if (!n.hasAttribute(a.name)) l.removeAttribute(a.name);
    for (const { name, value } of n.attributes) { let v = value; if (name === 'class' && l.classList.contains('cj')) v += ' cj'; if (l.getAttribute(name) !== v) l.setAttribute(name, v); }
    kids(l, n);
  }
  function kids(l, n) {
    const a = [...l.childNodes], b = [...n.childNodes]; let i = 0, x = a.length, y = b.length;
    while (i < x && i < y && alike(a[i], b[i])) { sync(a[i], b[i]); i++; }
    while (x > i && y > i && alike(a[x - 1], b[y - 1])) { x--; y--; sync(a[x], b[y]); }
    // 間の所: 同じ札が先の方にあれば、そこまでを消してそれを使う。無ければ足す
    let p = i; for (let k = i; k < y; k++) { let j = p; while (j < x && !alike(a[j], b[k])) j++; if (j < x) { while (p < j) a[p++].remove(); sync(a[p++], b[k]); } else l.insertBefore(b[k].cloneNode(true), a[p] || null); }
    while (p < x) a[p++].remove();
  }
  function patch(wrap, html, h) {
    if (!html.startsWith('<div class="tw ')) { kept = null; return false; }
    const t = document.createElement('template'); t.innerHTML = html; const n = t.content.firstElementChild, l = wrap.firstElementChild, tb = l && l.firstElementChild, cls = n.className;
    if (!kept || kept.l !== l || kept.h !== h || kept.cls !== cls || wrap.childElementCount !== 1 || !tb || !tb.matches('.table')) { wrap.replaceChildren(n); kept = { l: n, h, cls }; return true; }
    for (const a of l.getAnimations({ subtree: true })) if (!(a instanceof CSSAnimation || a instanceof CSSTransition) && a.id !== 'slip') a.cancel();
    sync(tb, n.firstElementChild); const hand = l.children[1], nh = n.children[1];
    // 手札: スマホは 2 段に並べ直すので作り直す。PC は変わった札だけ
    if (hand && nh && l.childElementCount === 2 && !document.querySelector('.mp-pl') && alike(hand, nh)) { for (const a of hand.getAnimations({ subtree: true })) a.cancel(); sync(hand, nh); } else { while (tb.nextSibling) tb.nextSibling.remove(); while (n.childNodes[1]) l.append(n.childNodes[1]); }
    return true;
  }
  addEventListener('resize', () => { const w = document.querySelector('.stage.desk #boardwrap'); if (w) requestAnimationFrame(() => sizes(w)); });

  // ---------------------------------------------------------------- 動き
  const MAT = (n, cs) => { const t = cs ? (cs.has(n) ? cs.get(n) : (cs.set(n, getComputedStyle(n).transform), cs.get(n))) : getComputedStyle(n).transform; return !t || t === 'none' ? [1, 0, 0, 1, 0, 0] : t.slice(t.indexOf('(') + 1).split(',').map(parseFloat); };
  const ROT = (n, cs) => { const m = MAT(n, cs), r = n.classList.contains('uold') || n.classList.contains('shoe') ? parseFloat(getComputedStyle(n).rotate) || 0 : 0; return Math.atan2(m[1], m[0]) * 180 / Math.PI + r; };
  function poseCtx(root) {
    const cs = new Map(), zs = new Map(), sc = root && root.querySelector('.twelve-scene,.mp-scene');
    if (sc) zs.set(sc, sc.offsetWidth ? sc.getBoundingClientRect().width / sc.offsetWidth : 1);
    return { cs, zs };
  }
  // 札の置かれ方: 真ん中(画面の px)・見た目の幅・傾き(まわりの部品の傾きも足す)
  function pose(e, ctx) {
    const r = e.getBoundingClientRect(), sc = e.closest('.twelve-scene,.mp-scene');
    let z = 1;
    if (sc) {
      if (ctx && ctx.zs.has(sc)) z = ctx.zs.get(sc);
      else { z = sc.offsetWidth ? sc.getBoundingClientRect().width / sc.offsetWidth : 1; if (ctx) ctx.zs.set(sc, z); }
    }
    let rot = 0; const cs = ctx && ctx.cs;
    for (let n = e; n && n.id !== 'boardwrap'; n = n.parentElement) rot += ROT(n, cs);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: e.offsetWidth * z, h: e.offsetHeight * z, rot, z };
  }
  const measure = (e, ctx) => { const c = ctx || poseCtx(), to = pose(e, c); return { to, own: ROT(e, c.cs), M: MAT(e, c.cs) }; };
  // 測った札を、画面の (x, y)・傾き rot・幅 w に見せる transform を作る(まわりの部品の傾きと拡大を引いて考える)
  const placer = ({ to, own, M }) => { const a = (own - to.rot) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = to.z || 1; return (x, y, rot, w) => { const gx = (x - to.x) / k, gy = (y - to.y) / k; return `translate3d(${(M[4] + gx * c - gy * s).toFixed(2)}px,${(M[5] + gx * s + gy * c).toFixed(2)}px,0) rotate(${(own + rot - to.rot).toFixed(2)}deg) scale(${(w / to.w).toFixed(4)})`; }; };
  const poseOf = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, rot: 0, z: 1 });
  const holdWC = (el, a) => {
    if (!el._wc) { el._wc0 = el.style.willChange; el.style.willChange = 'transform'; }
    el._wc = (el._wc || 0) + 1;
    const off = () => { if (--el._wc <= 0) { el._wc = 0; el.style.willChange = el._wc0 || ''; } };
    a.finished.then(off, off);
  };
  const N = 20, out = (t) => 1 - Math.pow(1 - t, 2.7), near = (a) => ((a + 540) % 360 + 360) % 360 - 180;
  // 札 el を、置かれ方 from から今の場所へすべらせる。lift = 途中で机から浮く量。着く前に速さが落ち、行き過ぎない
  function glide(el, from, A, { ms = 380, delay = 0, lift = .5, fade = false, z = 9, snap = null } = {}) {
    if (!el || !from || A.reduce) return 0;
    const { to, own, M } = snap || measure(el), par = (to.rot - own) * Math.PI / 180, k = to.z || 1, gx = (from.x - to.x) / k, gy = (from.y - to.y) / k;
    const dx = gx * Math.cos(-par) - gy * Math.sin(-par), dy = gx * Math.sin(-par) + gy * Math.cos(-par), s0 = from.w && to.w ? from.w / to.w : 1, dr = near(from.rot - to.rot), sh = !el.matches('.svgc,.turning-card'), fr = [];
    if (Math.hypot(gx, gy) < 1.5 && Math.abs(s0 - 1) < .02 && Math.abs(dr) < 1) return 0;
    for (let i = 0; i <= N; i++) { const t = i / N, p = out(t), u = Math.sin(Math.PI * Math.min(1, t * 1.15)) * lift, f = { transform: `translate3d(${(M[4] + dx * (1 - p)).toFixed(2)}px,${(M[5] + dy * (1 - p)).toFixed(2)}px,0) rotate(${(own + dr * (1 - p)).toFixed(2)}deg) scale(${((s0 + (1 - s0) * p) * (1 + .1 * Math.max(0, u))).toFixed(4)})`, offset: t }; if (fade) f.opacity = Math.min(1, t * 5); fr.push(f); }
    const T = { duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' };
    // 浮いている間の影: 影の形は動かさず、濃さだけ変える(形を動かすと、毎コマ札を塗り直して重い)
    if (sh && lift) { const s = document.createElement('s'); s.className = 'lift'; el.append(s); const b = s.animate([0, .25, .5, .75, 1].map((t) => ({ opacity: Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.15))) * Math.min(1, lift * 1.2) })), T), off = () => s.remove(); b.finished.then(off, off); }
    const a = el.animate(fr, T), zi = el.style.zIndex; holdWC(el, a); if (z) { el.style.zIndex = z; const back = () => { el.style.zIndex = zi; }; a.finished.then(back, back); }
    A.anim(delay + ms); return delay + ms;
  }

  // 描き直す前の札の場所。手札(hand)・場(field)は札の番号で、相手の手札(fans)は席の番号で引く
  let old = null, was = null;
  function before(wrap, h, on) {
    was = null; if (!on) { old = null; return; }
    if (old === h && wrap.firstElementChild) {
      const ctx = poseCtx(wrap);
      was = { hand: new Map(), field: new Map(), fans: new Map() };
      wrap.querySelectorAll('[data-cc]').forEach((e) => { (e.closest('.hand2,.srow,.piece-row,.mp-hand') ? was.hand : was.field).set(e.dataset.cc, Object.assign(pose(e, ctx), { html: e.outerHTML })); });
      wrap.querySelectorAll('[data-fan]').forEach((f) => was.fans.set(f.dataset.fan, [...f.children].map((e) => pose(e, ctx))));
    }
    old = h;
  }
  // この後の描き直しで、手札・扇を寄せ始めるのを遅らせる(札が来るのがまだ先の時)。o = { hand: ms, [席の番号]: ms }
  let late = null; const settleAt = (o) => { late = o; };
  // 残った手札・相手の扇は、詰まった後の場所へ寄せる(先に全枚を測ってから動かす)。手札は、札の抜けた所(入った所)の隣から順に
  function settle(wrap, A) {
    const L = late || {}; late = null; if (!was || A.reduce) return;
    const ctx = poseCtx(wrap), mine = [], have = new Set(), gap = []; let fans = [];
    wrap.querySelectorAll('.hand2 [data-cc]').forEach((e) => { const p = was.hand.get(e.dataset.cc); have.add(e.dataset.cc); if (p) mine.push([e, p, measure(e, ctx)]); else gap.push(pose(e, ctx).x); });
    was.hand.forEach((p, c) => { if (!have.has(c)) gap.push(p.x); });
    wrap.querySelectorAll('[data-fan]').forEach((f) => { const a = was.fans.get(f.dataset.fan), c = [...f.children]; if (!a || a.length === c.length || !c.length || !a.length) return; c.forEach((e, i) => { for (const x of e.getAnimations()) if (x.id === 'slip') x.cancel(); if (!e.getAnimations().length && e.style.visibility !== 'hidden' /* 山札から来る途中の札 */) fans.push([e, c.length > a.length ? a[Math.min(i, a.length - 1)] : a[Math.round(i * (a.length - 1) / Math.max(1, c.length - 1))], measure(e, ctx), L[f.dataset.fan] || 0]); }); });
    // 出す札が指で抜かれてから寄せる
    if (mine.length) FLY.tidy(mine, A, { ms: 210, delay: (gap.length ? 60 : 0) + (L.hand || 0), gap: gap.length ? gap : null });
    for (const [e, p, snap, d] of fans) FLY.slip(e, p, A, { ms: 240, delay: 60 + d, snap });
  }
  // 名札 el の下から出る・下へ入る札の、見えてよい所 [左, 上, 右, 下](画面。名札の、卓の真ん中を向いた縁から先)
  function gate(el) {
    const tb = document.querySelector('#boardwrap :is(.table,.felt-table,.mp-table)'), r = el && el.getBoundingClientRect(), T = tb && tb.getBoundingClientRect(); if (!T || !r || !r.width) return null;
    const x = r.left + r.width / 2, y = r.top + r.height / 2, ux = (T.left + T.width / 2 - x) / T.width, uy = (T.top + T.height / 2 - y) / T.height, I = Infinity;
    return Math.abs(uy) >= Math.abs(ux) ? (uy > 0 ? [-I, r.bottom, I, I] : [-I, -I, I, r.top]) : ux > 0 ? [r.right, -I, I, I] : [-I, -I, r.left, I];
  }
  // 席 seat の手札の i 枚目(出した札が元あった所)。扇が無い時は名札の所
  function seatPose(wrap, seat, i = 0, ctx = null) {
    const a = was && was.fans.get(String(seat)); if (a && a.length) return a[Math.min(a.length - 1, Math.floor(a.length / 2) + i)];
    const f = wrap.querySelector(`[data-fan="${seat}"]`), e = document.querySelector(`.mp-pl[data-mpseat="${seat}"]`) || (f && f.lastElementChild) || wrap.querySelector(`.tseat[data-seat="${seat}"] .tplate,[data-public-seat="${seat}"]`); if (!e) return null;
    if (f && e === f.lastElementChild) return pose(e, ctx);
    const r = e.getBoundingClientRect(), p = poseOf(r), g = gate(e); p.w = 0;
    // スマホの横向きは、名札が札より小さい。名札の向こう(画面の外)に座っている人の手から出す
    if (g && document.querySelector('.play-screen.mp-h')) { const s = wrap.closest('.stage').getBoundingClientRect(), d = s.height * .24; p.far = 1; if (g[0] > -Infinity) p.x = s.left - d; else if (g[2] < Infinity) p.x = s.right + d; else if (g[1] > -Infinity) p.y = s.top - d; else p.y = s.bottom + d; } else p.clip = g;
    return p;
  }
  // 場に新しく出た札 els を、出した人の手札のあった所から運んで置く。相手の札は、運びながら表に返る。drop = 放した所(A.takeDrop())
  // together = 何枚かを 1 つの束にそろえて一度に出す(大富豪など)・slam = たたきつけるように置く。返り値は最初の札が机に触れる時刻
  function put(els, seat, A, { ms = 0, gap = 46, back = 'pc', drop = null, delay = 0, together = false, slam = false, lift } = {}) {
    const wrap = document.getElementById('boardwrap'), list = [...els]; if (A.reduce || !list.length) return 0;
    const ctx = poseCtx(wrap), jobs = []; let first = 0;
    list.forEach((e, i) => {
      const mine = was && was.hand.get(e.dataset.cc), d = mine && drop && (drop.items.find((x) => x.el && x.el.dataset && x.el.dataset.cc === e.dataset.cc) || null), from = d ? { ...poseOf(d.rect), rot: drop.rot || 0 } : mine || seatPose(wrap, seat, i, ctx); if (!from) return;
      jobs.push([e, i, mine, from, d]);
    });
    if (together && jobs.length) { const [, , mine, , d] = jobs[0]; return FLY.lay(jobs.map((j) => j[0]), jobs.map((j) => j[3]), A, { ms, delay, slam, back: mine ? null : back, held: !!d }); }
    for (const [e, i, mine, from, d] of jobs) { const t = FLY.play(e, from, A, { ms, delay: delay + i * gap, lift, back: mine ? null : back, held: !!d }); if (!i || !first) first = t; }
    return first;
  }

  // ひとことの紙: 「パス」などと書いた紙を、その人の名札の下から卓の上へ指で押し出し、少し見せて引っこめる(自分は手札の後ろから)。wait = 次の人を待たせる時間。返り値は紙が止まる時刻
  function say(seat, text, A, { hold = 330, delay = 0, wait = 210 + hold * .7 } = {}) {
    const wrap = document.getElementById('boardwrap'), tb = wrap && wrap.querySelector('.table,.felt-table,.mp-table'), k = tb && !A.reduce && FLY.sky(); if (!k) return 0;
    const T = tb.getBoundingClientRect(), box = (e) => { const q = e && e.getBoundingClientRect(); return q && q.width ? q : null; }, any = box(wrap.querySelector('.tplate')); let r = box(document.querySelector(`.mp-pl[data-mpseat="${seat}"]`) || wrap.querySelector(`.tseat[data-seat="${seat}"] .tplate`));
    const h = Math.max(24, Math.min(42, (r || any || { height: T.height * .09 }).height * .96)), w = h * (.5 * [...text].length + .95);
    if (!r) { const c = [...wrap.querySelectorAll('.hand2 .pc')].map((e) => e.getBoundingClientRect()), y = Math.max(T.bottom - 4, c.length ? Math.min(...c.map((q) => q.top)) + 4 : 0); r = { left: T.left, right: T.right, width: T.width, top: y, bottom: y, height: 0 }; }
    // 名札から卓の真ん中へ向かって出す。e = 名札の縁・n = 止まった紙の手前の縁(卓の上)・f = ここまで見せる
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, ux = (T.left + T.width / 2 - cx) / T.width, uy = (T.top + T.height / 2 - cy) / T.height, v = Math.abs(uy) >= Math.abs(ux), s = (v ? uy : ux) < 0 ? -1 : 1, L = v ? h : w, X = v ? w : h;
    const e = v ? (s > 0 ? r.bottom : r.top) : s > 0 ? r.right : r.left, n = s > 0 ? Math.max(e + 4, (v ? T.top : T.left) + 6) : Math.min(e - 4, (v ? T.bottom : T.right) - 6), f = n + s * (L + 12), D = Math.abs(f - e), lo = v ? T.left : T.top, hi = v ? T.right : T.bottom, c = Math.max(lo + X / 2 + 8, Math.min(hi - X / 2 - 8, v ? cx : cy));
    const d = document.createElement('div'), p = (q, o) => (q - o) / k.z, a0 = Math.min(e, f), b0 = Math.min(n, n + s * L) - a0, M = 14; d.className = 'say-clip'; d.style.cssText = v ? `left:${p(c - X / 2 - M, k.x)}px;top:${p(a0, k.y)}px;width:${(X + M * 2) / k.z}px;height:${D / k.z}px` : `left:${p(a0, k.x)}px;top:${p(c - X / 2 - M, k.y)}px;width:${D / k.z}px;height:${(X + M * 2) / k.z}px`;
    d.innerHTML = `<div class="say-tag" style="left:${(v ? M : b0) / k.z}px;top:${(v ? b0 : M) / k.z}px;width:${w / k.z}px;height:${h / k.z}px;font-size:${h * .5 / k.z}px"></div>`; d.firstElementChild.textContent = text; k.el.append(d);
    const t1 = 210, t2 = t1 + hold, t3 = t2 + 180, tl = jit(seat * 7 + (A.view ? A.view.moves : 0), 2) * 2.4, tf = (q, g) => `${v ? 'translateY' : 'translateX'}(${(-s * D * q / k.z).toFixed(1)}px) rotate(${(tl * g).toFixed(2)}deg)`;
    const a = d.firstElementChild.animate([{ transform: tf(1, .2), offset: 0, easing: 'cubic-bezier(.22,.5,.36,1)' }, { transform: tf(0, 1), offset: t1 / t3 }, { transform: tf(0, 1), offset: t2 / t3, easing: 'cubic-bezier(.5,0,.8,.5)' }, { transform: tf(1, .6), offset: 1 }], { duration: t3 * A.speed, delay: delay * A.speed, fill: 'both' }), off = () => d.remove(); a.finished.then(off, off);
    A.anim(delay + wait); return delay + t1 * .8;
  }

  // ---------------------------------------------------------------- 切って配る
  // 配る人が自分の前で切り、束を手に持って、人の順に 1 枚ずつ滑らせて渡す。受け取った人は、そろえて手に取り、開いて持つ。余った札は山に置く
  // ゲームごとの違いは DESK.HOW[id] に書く(無い物は決まった形):
  //   dealer(wrap, A)  配る人。席の番号・'top'(店の親。卓の向こう側)・省くと自分
  //   by               一度に渡す枚数(花札 4)      step  1 枚ごとの間(ms)      cuts  切る回数
  //   lay: true        渡さず、列に沿って 1 枚ずつ並べる(神経衰弱)
  //   order(ctx)       渡す順を自分で決める。[[受け取る人 or 場の札, …], …] の代わりに { who, field } を受け取り、札の並び [{ x, i } | { e }] を返す
  //   ready(wrap, A)   測る前の支度                 skip  山から配らない札(after で出す)の選び方
  // deal(…, { gather: [{ r: 前の置かれ方, html }, …] }) = 前の回の札(場・捨て札・残った手札)を、配る人の前へ集めてから切る
  // DESK.after[id] = (wrap, A, t, ctx) => 終わる時刻: 配り終わった時刻 t に続ける動き(7ならべの 7 を出す・最初の 1 枚をめくる、など)。ctx.put = 残りの束を山に置いた時刻
  const HOW = { memory: { lay: true }, hanafuda: { by: 4 } }, after = {};
  const STOCK = '.ustock .pc:last-of-type,.pkdeck .pc:last-of-type,.card-stack>.pc,.hstock .pc.hback,.soltop .slot:first-child .pcard.back,.srow .stack';
  const mix = (a, b, t) => a + (b - a) * t;
  let hush = null;
  // 動きの間だけの見せ方(css/desk.css の .moving: 押せる所の印・出せない札の暗さを、着いてから出す)
  function moving(A, ms) { const w = document.getElementById('boardwrap'), at = performance.now() + ms * A.speed; if (!w || A.reduce) return; if (hush && hush.w === w && w.classList.contains('moving') && hush.at >= at) return; hush = { w, at }; const me = hush; w.classList.add('moving'); A.later(ms, () => { if (hush === me) { hush = null; w.classList.remove('moving'); } }); }
  function deal(wrap, A, id, sound = (n, v) => A.sfx(n, 0, { volume: v }), quick = false, { gather = null } = {}) {
    id = id || A.game; const P = FLY.paper(id), how = HOW[id] || {}, sp = A.speed; if (!quick && how.ready) how.ready(wrap, A);
    const all = [...wrap.querySelectorAll('.pc,.pcard')].filter((e) => !e.closest('.pinfo,.card-turn') && !e.matches('.slot,.empty') && e.offsetWidth), stock = all.filter((e) => e.matches(STOCK) || e.closest('.ustock,.pkdeck,.card-stack')); if (!all.length) return 0;
    const rest = all.filter((e) => !stock.includes(e)), hand = rest.filter((e) => e.closest('.hand2,.mp-hand') || (e.closest('.piece-row') && e.closest('.handtable~*'))), fans = [...wrap.querySelectorAll('[data-fan]')].map((f) => [...f.children].filter((e) => rest.includes(e))).filter((f) => f.length);
    const ctx = poseCtx(wrap), snaps = new Map(all.map((e) => [e, measure(e, ctx)])), poses = new Map(all.map((e) => [e, snaps.get(e).to])), used = new Set([...hand, ...fans.flat()]), skipped = how.skip ? rest.filter((e) => e.matches(how.skip)) : [], field = rest.filter((e) => !used.has(e) && !skipped.includes(e));
    // 山が 2 つ以上ある時: 場の札が無ければ全部を 1 枚ずつ配り切る(戦争)。あれば、切った後に束を分けて、先に渡す(スピード)
    const piles = []; for (const e of stock) { const p = poses.get(e), q = piles.find((x) => Math.hypot(x.p.x - p.x, x.p.y - p.y) < p.w * .5); if (q) { q.l.push(e); q.p = p; } else piles.push({ p, l: [e] }); }
    const share = piles.length > 1 && !rest.length, half = piles.length > 1 && !share ? piles.slice(0, -1) : [], st = share ? null : stock[stock.length - 1], backEl = all.find((e) => e.matches('.back,.hback')) || st, back = backEl ? FLY.look(backEl) : '<span class="pc back"></span>', isBack = (e) => e.matches('.back,.hback') || (e.matches('.svgc') && !!backEl && e.innerHTML === backEl.innerHTML), T = (wrap.querySelector('.table,.felt-table,.mp-table') || wrap).getBoundingClientRect(), Wr = wrap.getBoundingClientRect();
    // 受け取る人: 自分の手札・相手の扇・枚数だけの名札(札は名札の所に積んで、最後に手に取る)
    const mid = (l) => { const p = l.map((e) => poses.get(e)), n = p.length, m = p[n >> 1]; return { x: p.reduce((s, q) => s + q.x, 0) / n, y: p.reduce((s, q) => s + q.y, 0) / n, w: m.w, h: m.h, rot: m.rot, z: 1 }; };
    const onT = poses.get(st || field[0] || skipped[0] || stock[0]) || null, mineP = hand.length ? mid(hand) : null, base = mineP || onT || poses.get(rest[0] || stock[0]), ar = base.h / base.w, cx0 = T.left + T.width / 2, cy0 = T.top + T.height / 2;
    const size = (w) => ({ w, h: w * ar, rot: 0, z: 1 }), deckW = Math.min((onT ? Math.max(onT.w, onT.h / ar) : mineP ? mineP.w * .8 : base.w) * 1.06, T.height * .22), who = [];
    const place = (seat) => { const e = document.querySelector(`.mp-pl[data-mpseat="${seat}"]`) || wrap.querySelector(`.tseat[data-seat="${seat}"] .tplate,[data-public-seat="${seat}"]`), r = e && e.getBoundingClientRect(); return r && r.width ? r : null; };
    // 名札だけの人の札は、その人の前(名札の、卓の真ん中の側)に積む。名札が卓の外にある時は、卓のふちの内側
    const front = (r) => {
      const x = r.left + r.width / 2, y = r.top + r.height / 2, dx = Math.min(x - T.left, T.right - x), dy = Math.min(y - T.top, T.bottom - y), z = size(dx > 0 && dy > 0 || !mineP ? deckW * .94 : Math.min(deckW * .94, mineP.w * 1.15)); let q = { x, y };
      if (dx > 0 && dy > 0) q = dy <= dx ? { x, y: y + (y < cy0 ? 1 : -1) * (r.height / 2 + z.h * .72) } : { x: x + (x < cx0 ? 1 : -1) * (r.width / 2 + z.w * .72), y };
      return { ...z, x: Math.max(T.left + z.w * .76, Math.min(T.right - z.w * .76, q.x)), y: Math.max(T.top + z.h * .66, Math.min(T.bottom - z.h * .66, q.y)) };
    };
    if (hand.length) who.push({ me: 1, seat: A.mySeat, els: hand, n: hand.length, at: mineP });
    fans.forEach((els) => who.push({ els, seat: +els[0].closest('[data-fan]').dataset.fan, n: els.length, at: mid(els) }));
    wrap.querySelectorAll('.tseat[data-n]').forEach((s) => { const n = +s.dataset.n, seat = +s.dataset.seat; if (!n || seat === A.mySeat || who.some((x) => x.seat === seat)) return; const r = place(seat); if (!r) return; who.push({ n, seat, at: front(r), plate: r }); });
    // スマホで、ほかの人の札が盤のどこにも出ていない時は、上の名札の人へ、自分と同じ枚数を配る
    if (hand.length && !who.some((x) => !x.me) && !field.some(isBack)) document.querySelectorAll('.mp-pl[data-mpseat]').forEach((s) => { const seat = +s.dataset.mpseat, r = seat !== A.mySeat && place(seat); if (r) who.push({ n: hand.length, seat, at: front(r), plate: r }); });
    if (share) piles.forEach((q, k) => who.push({ pile: q.l, n: 26, seat: (A.mySeat + k) % 99, at: { ...q.p, z: 1 } }));
    who.sort((x, y) => (x.seat - A.mySeat + 99) % 99 - (y.seat - A.mySeat + 99) % 99);
    // 配る人の所: 切る所(cutAt)と、配る間に束を持っている所(home)。自分なら手前、ほかの人なら、その人の席から少し卓の内側
    const dl = how.dealer ? how.dealer(wrap, A) : null, cx = T.left + T.width / 2, cy = T.top + T.height / 2; let cutAt, home;
    if (dl === 'top') { cutAt = { x: cx, y: T.top + T.height * .2, ...size(deckW) }; home = { ...cutAt }; }
    else if (dl != null && dl !== A.mySeat) { const w = who.find((x) => x.seat === dl), r = place(dl), x = w ? w.at.x : r ? r.left + r.width / 2 : cx, y = w ? w.at.y : r ? r.top + r.height / 2 : T.top, d = Math.hypot(cx - x, cy - y) || 1, in1 = deckW * ar * 1.05; cutAt = { x: x + (cx - x) / d * in1, y: y + (cy - y) / d * in1, ...size(deckW) }; home = { ...cutAt }; }
    else if (mineP) { const w = Math.min(mineP.w * .92, deckW * 1.5); cutAt = { x: cx, y: Math.min(mineP.y, Wr.bottom - w * ar * .6), ...size(w) }; home = { x: cx, y: Math.min(T.bottom - deckW * ar * .3, mineP.y - mineP.h * .95), ...size(deckW) }; }
    else { const w = deckW * 1.12; cutAt = { x: cx, y: T.bottom - w * ar * .72, ...size(w) }; home = { ...cutAt, ...size(deckW) }; }
    const dealer = dl == null ? A.mySeat : dl;
    // 渡す順: 配る人の次の人から、1 枚ずつ(花札は 4 枚ずつ)。場の札はその後
    const by = how.by || 1, n0 = who.length, k0 = Math.max(0, who.findIndex((x) => x.seat === (dl == null || dl === 'top' ? A.mySeat : dl))), ring = who.map((_, k) => who[(k0 + 1 + k) % n0]), left = new Map(who.map((x) => [x, x.n])); let list = [];
    if (how.order) list = how.order({ who, ring, field, A }); else { for (let more = 1; more;) { more = 0; for (const x of ring) for (let j = 0; j < by && left.get(x) > 0; j++) { list.push({ x, i: x.n - left.get(x), j }); left.set(x, left.get(x) - 1); more = 1; } } if (!how.lay || hand.length) field.forEach((e) => list.push({ e })); }
    const N = list.length || field.length, step = how.step || Math.max(14, Math.min(70, (quick ? 900 : 1120) / Math.max(1, N))), tossT = (p) => (175 + Math.sqrt(Math.hypot(p.x - home.x, p.y - home.y) / home.h) * 58) * P.pace;
    // 時刻: 切り始め S0 → 切り終わり S1 → 束を持って配り始め t0 → 最後の札が止まる T1 → そろえて手に取り、返す T2 → 開いて持つ T3
    const cuts = how.cuts ?? (quick ? (P.cut === 'riffle' ? 1 : 2) : P.cut === 'riffle' ? 2 : 5), G = gather && gather.length ? 560 * P.pace : 0, S0 = G ? G - 12 : quick ? 40 : 190, S1 = S0 + (cuts ? (P.cut === 'riffle' ? cuts * 720 + 40 : cuts * (P.bend ? 190 : 165) + 150) : 0), t0 = S1 + 150 + (half.length ? 200 : 0), lay = how.lay && field.length && !hand.length; let T1 = t0;
    const plan = list.map((q, k) => { const j = q.j || 0, at = t0 + (by > 1 && q.x ? (k - j) * step + j * 12 : k * step) + jit(k, 9) * step * .18, p = q.x ? q.x.at : poses.get(q.e), ms = tossT(p); T1 = Math.max(T1, at + ms + (q.e && !isBack(q.e) ? 330 * P.pace : 0)); return { ...q, at, ms }; });
    const tP = t0 + N * step + 60, sq = hand.length > 1 ? 90 : 0, turnT = hand.length && !isBack(hand[0]) ? 270 * P.pace : 0, T2 = T1 + 40 + sq, T3 = T2 + turnT, openT = who.length && !share ? 260 : 0;
    const laid = lay ? layPlan(field, poses, t0) : null, end = Math.max(lay ? laid.end : T3 + openT, T1, st ? tP + 200 : 0) + 20;
    const layers = []; const mkLayer = (host, low) => { const d = document.createElement('div'); d.className = 'deal-layer' + (low ? ' low' : ''); host.append(d); layers.push(d); return d; };
    const felt = wrap.querySelector('.tw .feltin'), low = felt ? mkLayer(felt, true) : null, top = mkLayer(wrap, false), hide = (e, v) => { ((stock.includes(e) && e.closest('.card-stack,.sres')) || e).style.visibility = v ? 'hidden' : ''; }; [...rest, ...stock].forEach((e) => hide(e, 1)); if (hand.length) wrap.classList.add('opening');
    // 終わり: 途中の入れ物を片付け、隠した物を全部出す(まだ飛んでいる札は、着いた時に出る)
    const finish = () => { [...rest, ...stock].forEach((e) => { if (!FLY.flying(e)) hide(e, 0); }); wrap.classList.remove('opening'); layers.forEach((l) => l.remove()); };
    const on = () => top.isConnected, later = (ms, fn) => A.later(ms, () => { if (on()) fn(); });
    // 札の絵が読めてから始める(読めない時も 1.2 秒で始める)
    A.anim(end + 120); moving(A, end); let went = 0; const go = () => { if (went || !on()) return; went = 1; run(); }; load().then(go); setTimeout(go, 1200); return end;

    function run() {
      const extra = after[id] ? after[id](wrap, A, end - 20, { home, back, poses, snaps, later, sound, hide, quick, put: tP + 180 }) || 0 : 0, fin = Math.max(end, extra + 20); A.anim(fin); moving(A, fin - 60);
      const box = (l) => { const r = l.getBoundingClientRect(), z = r.width / (l.offsetWidth || r.width) || 1; return { x: r.left, y: r.top, z }; }, B1 = box(top), B0 = low ? box(low) : B1, O = (ms, at = 0) => ({ duration: Math.max(1, ms) * sp, delay: at * sp, fill: 'both' });
      // 裏の札(や束)を、置かれ方 p の所に作る
      const mk = (l, b, p, html, cls = '') => { const d = document.createElement('div'), w = p.w / b.z, h = p.h / b.z; d.className = 'deal-card ' + cls; d.style.cssText = `left:${((p.x - b.x) / b.z - w / 2).toFixed(2)}px;top:${((p.y - b.y) / b.z - h / 2).toFixed(2)}px;width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;--cw:${w.toFixed(2)}px;--w:${w.toFixed(2)}px;--sb:${(w * .13).toFixed(1)}px`; d.innerHTML = html; l.append(d); return d; };
      const snapOf = (p, b) => ({ to: { ...p, rot: 0, z: b.z }, own: 0, M: [1, 0, 0, 1, 0, 0] }), all52 = Math.max(lay ? field.length : N, stock.length ? 30 : 0);
      // 前の回の札を集める
      if (G) { FLY.collect(gather, { ...cutAt, rot: 0, z: 1 }, A, { ms: G, back, spread: .01, lift: .16, paper: id }); later(G * .35, () => sound('DEAL', .5)); later(G * .92, () => sound('CARD', .45)); }
      // 切る
      if (cuts) FLY.shuffle(cutAt, A, { back, delay: S0, count: all52, host: top, paper: id, times: cuts, wait: !!G, sound: P.cut === 'riffle' ? null : sound }); if (cuts && P.cut === 'riffle' && typeof sfxShuffle === 'function') for (let k = 0; k < cuts; k++) later(S0 + k * 720 + 120, sfxShuffle);
      if (lay) return layRun(laid, { mk, top, B1, O, later, sound, poses, snaps, hide, back, P, cutAt, S1, sp, done: finish, fin });
      // 束: 手に持ち上げて、配るにつれて薄くなる。余った札は山の所に置く
      const Hd = FLY.thickOf(P, all52, home.w), cutH = Hd / (half.length + 1), tH = S1 + 150, hold = home.h * .3, to = st ? poses.get(st) : home, pk = mk(top, B1, home, '', 'pack'), sh = mk(top, B1, home, '', 'fly-shadow'); top.prepend(sh); pk.innerHTML = FLY.pack(back, home.w / B1.z, home.h / B1.z, Hd / B1.z);
      const tf = (x, y, s, up = 0) => `translate3d(${((x - home.x) / B1.z).toFixed(1)}px,${((y - home.y - up * FLY.CAM) / B1.z).toFixed(1)}px,0) scale(${s.toFixed(3)})`, D = tP + 180 - S1, E = 'cubic-bezier(.4,0,.3,1)', s0 = cutAt.w / home.w, s1 = to.w / home.w, last = st ? 1 : .0001, qk = (t) => Math.min(1, (t - S1) / D);
      if (!cuts) pk.animate([{ opacity: 0 }, { opacity: 1 }], O(120, S0)); else pk.animate([{ opacity: 0 }, { opacity: 1 }], O(1, S1 - 20));
      pk.animate([{ transform: tf(cutAt.x, cutAt.y, s0), offset: 0, easing: E }, { transform: tf(home.x, home.y, 1.05, hold), offset: qk(tH) }, { transform: tf(home.x, home.y, 1.05, hold), offset: qk(tP), easing: E }, { transform: tf(to.x, to.y, s1), offset: 1 }], O(D, S1));
      sh.animate([{ transform: tf(cutAt.x, cutAt.y, s0), opacity: 0, offset: 0, easing: E }, { transform: tf(home.x + hold * .1, home.y + hold * .26, 1), opacity: .9, offset: qk(tH) }, { transform: tf(home.x + hold * .1, home.y + hold * .26, 1), opacity: .9 * last, offset: qk(tP), easing: E }, { transform: tf(to.x, to.y, s1), opacity: 0, offset: 1 }], O(D, S1));
      { const f = (st ? Math.max(.35, 1 - N / 60) : .02) * cutH / Hd, f0 = cutH / Hd, pt = pk.querySelector('.packtop'), y = -Hd / B1.z, dur = tP - tH, k0 = half.length ? (t0 - tH) / dur : 0, fr = (g) => [{ transform: g(1), offset: 0 }, ...(half.length ? [{ transform: g(1), offset: .0001 }, { transform: g(f0), offset: .0002 }, { transform: g(f0), offset: k0 }] : []), { transform: g(f), offset: 1 }]; pt.animate(fr((q) => `translateY(${(y * q).toFixed(2)}px)`), O(dur, tH)); pk.firstElementChild.animate(fr((q) => `scaleY(${q.toFixed(3)})`), O(dur, tH)); }
      // 分けた束を、ほかの山の所へ押して渡す
      half.forEach((q, i) => {
        const a = { ...home, y: home.y - hold * FLY.CAM - cutH * (half.length - i) }, d = mk(top, B1, a, FLY.pack(back, home.w / B1.z, home.h / B1.z, cutH / B1.z), 'pack'), ms = tossT(q.p) + 130, g = (t) => { const u = FLY.hand(Math.pow(t, .8)); return { transform: `translate3d(${((q.p.x - a.x) * u / B1.z).toFixed(1)}px,${(((q.p.y - a.y) * u - hold * .35 * FLY.CAM * Math.sin(Math.PI * Math.min(1, t * 1.1))) / B1.z).toFixed(1)}px,0) scale(${mix(1.05, q.p.w / home.w, u).toFixed(3)})`, opacity: 1, offset: t }; };
        const at = tH + i * 120; d.animate([{ ...g(0), opacity: 0 }, { ...g(0), offset: .0001 }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => g(k / 10))], O(ms, at)); later(at + ms, () => { q.l.forEach((e) => hide(e, 0)); d.remove(); sound('CARD', .4); });
      });
      later(st ? tP + 180 : t0 + N * step, () => { pk.remove(); sh.remove(); if (st) { piles[piles.length - 1].l.forEach((e) => hide(e, 0)); sound('CARD', .45); } });
      const put0 = (p, i) => ({ x: p.x + jit(i, 3) * p.w * .09 * P.mess, y: p.y + jit(i, 4) * p.h * .06 * P.mess, rot: p.rot + jit(i, 5) * 8 * P.mess });
      // 名札だけの人は、そろえた札を名札の下へ引き入れる(名札の縁から先は見せない)。名札が札より小さい時は、画面の外まで引く
      const away = (x) => {
        if (x.out) return x.out; const p = x.at, r = x.plate, gx = Math.max(r.left - p.x, p.x - r.right), gy = Math.max(r.top - p.y, p.y - r.bottom), v = gy >= gx, s = v ? Math.sign(r.top + r.height / 2 - p.y) : Math.sign(r.left + r.width / 2 - p.x), big = v ? r.width > p.w * 1.05 : r.height > p.h * 1.05;
        if (!big) return (x.out = { x: v ? p.x : s < 0 ? -p.w : innerWidth + p.w, y: !v ? p.y : s < 0 ? -p.h : innerHeight + p.h, l: low || top });
        const e = v ? (s > 0 ? r.top : r.bottom) : s > 0 ? r.left : r.right, l = mkLayer(low ? felt : wrap, !!low), b = l.getBoundingClientRect(), z = b.width / (l.offsetWidth || b.width) || 1, c = [-999, -999, -999, -999]; c[v ? (s > 0 ? 2 : 0) : s > 0 ? 1 : 3] = (v ? (s > 0 ? b.bottom - e : e - b.top) : s > 0 ? b.right - e : e - b.left) / z;
        l.style.clipPath = `inset(${c.map((q) => q.toFixed(1) + 'px').join(' ')})`; return (x.out = { x: v ? p.x : e + s * p.w * .62, y: v ? e + s * p.h * .6 : p.y, l });
      };
      // 1 枚が束から着く所までのコマ(D = そのコマ割りの全体の長さ)。低く飛んで机に触れ、回りながらこすれて止まる
      const fly = (put, a, b, rot, ms, D, sgn) => { const fr = [], turn = sgn && P.same ? P.spin * sgn : 0; for (let k = 0; k <= 12; k++) { const t = k / 12, q = FLY.skid(t), z = (hold + home.h * .04) * Math.max(0, 1 - Math.pow(Math.min(1, t / .42), 2)); fr.push({ transform: put(mix(home.x, a, q), mix(home.y, b, q) - z * FLY.CAM, mix(turn, rot, q) + (P.same ? 0 : P.spin * .5 * sgn * Math.sin(Math.PI * q)), q), opacity: 1, offset: Math.min(1, t * ms / D) }); } return fr; };
      const from0 = (f) => [{ ...f[0], opacity: 0, offset: 0 }, { ...f[0], opacity: 1, offset: .0001 }, ...f.slice(1)], mine = [], jobs = [];
      plan.forEach(({ x, e, i, at, ms }, k) => {
        if (N < 28 || k % 3 === 0) later(at + ms * .42, () => sound('DEAL', N > 24 ? .4 : .5));
        if (e) { // 場の札: 止まってから表に返す
          const q = poses.get(e), sgn = q.x >= home.x ? 1 : -1; if (!isBack(e)) { jobs.push(() => { hide(e, 0); FLY.toss(e, { ...home, y: home.y - hold * FLY.CAM }, A, { back, delay: at, wait: true, cut: field.length > 10 ? 1 : 0, paper: id }); }); return; }
          const pl = placer(snaps.get(e)), fr = fly((X, Y, r, u) => pl(X, Y, r, mix(home.w, q.w, u)), q.x, q.y, q.rot, ms, ms, sgn); jobs.push(() => { hide(e, 0); e.animate(from0(fr), { duration: ms * sp, delay: at * sp, fill: 'backwards' }); }); return;
        }
        const p = x.at, m = put0(p, k), sgn = x.seat === dealer ? 0 : p.x >= home.x ? 1 : -1;
        if (x.els && !x.me) { // 相手の扇: 札そのものを動かす。積んでおいて、手に取る時に開く
          const el = x.els[i], q = poses.get(el), pl = placer(snaps.get(el)), D = T2 + openT - at, fr = fly((X, Y, r, u) => pl(X, Y, r, mix(home.w, q.w, u)), m.x, m.y, m.rot, ms, D, sgn), tl = (T1 + 40 - at) / D;
          if (tl > ms / D + .001) fr.push({ transform: pl(m.x, m.y, m.rot, q.w), opacity: 1, offset: tl }); fr.push({ transform: pl(p.x, p.y, p.rot, q.w), opacity: 1, offset: Math.min(.999, (T2 - at) / D), easing: 'cubic-bezier(.3,.1,.25,1)' }, { transform: pl(q.x, q.y, q.rot, q.w), opacity: 1, offset: 1 });
          jobs.push(() => { hide(el, 0); el.animate(from0(fr), { duration: D * sp, delay: at * sp, fill: 'backwards' }); });
        } else {
          const keep = x.me || x.pile, b = keep ? B1 : B0, pl = placer(snapOf(p, b)), D = (keep ? T2 : T2 + 230) - at, fr = fly((X, Y, r, u) => pl(X, Y, r, mix(home.w, p.w, u)), m.x, m.y, m.rot, ms, D, sgn), tl = (T1 + 40 - at) / D; if (tl > ms / D + .001) fr.push({ transform: pl(m.x, m.y, m.rot, p.w), opacity: 1, offset: tl });
          const up = plan.find((c) => c.x === x && c.i === i + 4), cv = up ? (up.at + up.ms - at) / D : 1; // 上に 4 枚乗って見えなくなった札は描かない
          if (keep) fr.push({ transform: pl(p.x, p.y, p.rot, p.w), opacity: 1, offset: 1 }); else fr.push({ transform: pl(p.x, p.y, p.rot, p.w), opacity: 1, offset: (T2 - at) / D, easing: 'cubic-bezier(.5,0,.8,.5)' }, { transform: pl(away(x).x, away(x).y, p.rot, p.w), opacity: 1, offset: 1 });
          if (cv < tl - .002 && cv > ms / D + .002) { const j = fr.findIndex((f) => f.offset > cv), f = { transform: pl(m.x, m.y, m.rot, p.w) }; fr.splice(j, 0, { ...f, opacity: 1, offset: cv }, { ...f, opacity: 0, offset: cv + .0002 }); for (let g = j + 2; g < fr.length; g++) fr[g].opacity = 0; }
          jobs.push(() => { const d = mk(keep ? top : away(x).l, b, p, back, i % 4 ? '' : 'sd'), an = d.animate(from0(fr), O(D, at)); if (x.me) mine.push([d, an]); if (x.pile) (x.ds = x.ds || []).push(d); });
        }
      });
      jobs.forEach((f) => f()); if (share) later(T2 + 20, () => who.forEach((x) => { x.ds.forEach((d) => d.remove()); x.pile.forEach((e) => hide(e, 0)); }));
      // 自分の手札: そろえて持ち上げ、顔を自分へ向けて返してから、扇に開く
      if (hand.length) {
        const p = mineP, lastEl = hand[hand.length - 1], face = turnT ? FLY.look(lastEl) : '', open = () => { if (!on()) return; hand.forEach((e) => { hide(e, 0); FLY.slip(e, { ...p, w: poses.get(e).w }, A, { ms: openT, snap: snaps.get(e) }); }); sound('CARD', .4); later(openT * .7, () => wrap.classList.remove('opening')); };
        Promise.all(mine.map(([, a]) => a.finished)).then(() => { if (!on()) return; mine.forEach(([d]) => d.remove()); if (!turnT) return open();
          FLY.act(null, p, A, { T: turnT, front: face, back, axis: 'x', cut: 1, thick: Math.max(1.5, FLY.thickOf(P, hand.length, p.w)), nat: { w: lastEl.offsetWidth, h: lastEl.offsetHeight }, N: 16, done: open,
            q: (t) => ({ x: 0, y: 0, z: p.h * .2 * Math.sin(Math.PI * t), r: p.rot, a: () => -180 + 180 * FLY.hand((t - .02) / .94) }) }); }, () => {});
      }
      later(fin, finish);
    }
  }
  // 並べる(神経衰弱): 束を手に持ち、列に沿って行ったり来たりしながら、下から 1 枚ずつ置いていく
  function layPlan(field, poses, t0) {
    const rows = []; for (const e of field) { const p = poses.get(e), r = rows.find((x) => Math.abs(x.y - p.y) < p.h * .4); if (r) r.l.push(e); else rows.push({ y: p.y, l: [e] }); }
    rows.sort((a, b) => a.y - b.y).forEach((r, k) => { r.l.sort((a, b) => (poses.get(a).x - poses.get(b).x) * (k % 2 ? -1 : 1)); r.dir = k % 2 ? -1 : 1; });
    const step = Math.max(15, Math.min(36, 1250 / field.length)), turn = 64; let t = t0 + 130; const list = []; for (const r of rows) { for (const e of r.l) { list.push({ e, at: t, dir: r.dir, row: r }); t += step; } t += turn; }
    return { rows, list, step, t0, end: t - turn + 200 };
  }
  function layRun({ rows, list, step, t0 }, { mk, top, B1, O, later, sound, poses, snaps, hide, back, P, cutAt, S1, sp, done, fin }) {
    const p0 = poses.get(list[0].e), z = B1.z, H = p0.h * .42, n = list.length, l0 = rows[0].l, gap = l0.length > 1 ? Math.abs(poses.get(l0[1]).x - poses.get(l0[0]).x) : p0.w, Hd = FLY.thickOf(P, n, p0.w), home = { ...p0, x: cutAt.x, y: cutAt.y };
    const sh = mk(top, B1, home, '', 'fly-shadow'), hd = mk(top, B1, home, FLY.pack(back, p0.w / z, p0.h / z, Hd / z), 'pack inhand'), D = list[n - 1].at + 90 - S1;
    const at = (x, y, s = 1.06, up = H) => `translate3d(${((x - home.x) / z).toFixed(1)}px,${((y - home.y - up * FLY.CAM) / z).toFixed(1)}px,0) scale(${s})`, E = 'cubic-bezier(.45,0,.35,1)', s0 = cutAt.w / p0.w, fr = [{ transform: at(home.x, home.y, s0, 0), offset: 0, easing: E }], fs = [{ transform: at(home.x, home.y, s0, 0), opacity: 0, offset: 0, easing: E }];
    for (const r of rows) { const a = list.find((q) => q.e === r.l[0]), b = list.find((q) => q.e === r.l[r.l.length - 1]), A0 = poses.get(a.e), A1 = poses.get(b.e), dx = gap * .42 * r.dir; for (const [q, c, last] of [[a, A0], [b, A1, 1]]) { const o = (q.at - S1) / D; fr.push({ transform: at(c.x - dx, c.y), offset: o, easing: last ? E : 'linear' }); fs.push({ transform: at(c.x - dx + H * .1, c.y + H * .26, 1, 0), opacity: .9, offset: o, easing: last ? E : 'linear' }); } }
    const z1 = poses.get(list[n - 1].e), d1 = gap * .1 * rows[rows.length - 1].dir; fr.push({ transform: at(z1.x + d1, z1.y, 1, 0), offset: 1 }); fs.push({ transform: at(z1.x + d1, z1.y, 1, 0), opacity: 0, offset: 1 });
    hd.animate([{ opacity: 0 }, { opacity: 1 }], O(1, S1 - 20)); hd.animate(fr, O(D, S1)); sh.animate(fs, O(D, S1)); const t1 = list[0].at;
    hd.querySelector('.packtop').animate([{ transform: `translateY(${(-Hd / z).toFixed(2)}px)` }, { transform: 'translateY(0)' }], O(list[n - 1].at - t1, t1)); hd.firstElementChild.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.02)' }], O(list[n - 1].at - t1, t1)); later(S1 + D, () => { hd.remove(); sh.remove(); });
    const jobs = list.map(({ e, at: t, dir }, k) => {
      const q = poses.get(e), pl = placer(snaps.get(e)), w = jit(k, 4) * 6, f = []; for (let i = 0; i <= 8; i++) { const u = i / 8, s = 1 - Math.pow(1 - u, 2.2), up = H * Math.max(0, 1 - Math.pow(Math.min(1, u / .62), 2)); f.push({ transform: pl(q.x - gap * .42 * dir * (1 - s), q.y - up * FLY.CAM, q.rot + w * (1 - s), q.w * (1 + .06 * up / H)), opacity: 1, offset: u }); }
      if (k % 3 === 0) later(t + 93, () => sound('DEAL', .34)); return () => { hide(e, 0); e.animate([{ ...f[0], opacity: 0, offset: 0 }, { ...f[0], opacity: 1, offset: .0001 }, ...f.slice(1)], { duration: 150 * sp, delay: t * sp, fill: 'backwards' }); };
    }); jobs.forEach((f) => f()); later(fin, done);
  }
  return { mount, patch, warm, sizes, print, jit, CLOTH, before, settle, settleAt, glide, pose, poseCtx, measure, placer, put, seatPose, gate, moving, say, deal, after, HOW, get was() { return was; } };
})();
