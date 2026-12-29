/* カードゲームの机(2026-12-28)。木の卓の上に、そのゲームの敷物(ポーカーは革のふちの卓・花札は畳の上の毛氈)を敷く。
 * 札は本物の絵柄の画像(assets/cards/。作り方は tools/cards/)。見た目は css/desk.css。
 * 画像が読めるまで(読めない時も)は、これまでの字の札をそのまま出す(html.pcimg が付いたら絵柄に替わる)。 */
window.DESK = (() => {
  const CLOTH = { daifugo: 'wine', hearts: 'indigo', war: 'moss', sevens: 'teal', memory: 'slate', uno: 'slate', oldmaid: 'plum', butanoshippo: 'earth', ginrummy: 'forest', vulture: 'earth', takoyaki: 'wine', rummikub: 'teal',
    speed: 'indigo', solitaire: 'forest', poker: 'rail-red', holdem: 'rail-blue', blackjack: 'rail-green', hanafuda: 'mousen' };
  const R = document.documentElement, IMG = ['faces', 'faces-j', 'back', 'joker'].map((n) => `assets/cards/${n}.webp`);
  let ready = null;
  const load = () => ready || (ready = Promise.all(IMG.map((s) => { const i = new Image(); i.src = s; return i.decode(); })).then(() => R.classList.add('pcimg'), () => { ready = null; }));
  // 遊ぶ前(設定の画面)に、卓と敷物の絵も読んでおく(始めた時に、絵の無い卓が見えないように)
  const warm = (id) => { const c = CLOTH[id]; if (!c) return; load(); for (const u of [c === 'mousen' ? 'assets/table3d/tatami.webp' : 'assets/desk/wood.webp', `assets/desk/${/^(rail|mousen)/.test(c) ? c : 'cloth-' + c}.webp`]) new Image().src = u; };
  // 小さく出る札は、角の字が大きい札(実物の「大きい字のトランプ」)にする。幅は画面の上の大きさで決める
  const SEL = '.pc.f,.pcard.f';
  function sizes(root) {
    const el = [...root.querySelectorAll(SEL)]; if (!el.length) return; const mob = R.classList.contains('mobui') || !!document.querySelector('.play-screen.mp'), lim = mob ? 200 : 57;
    const sc = root.querySelector('.twelve-scene,.mp-scene'), z = sc && sc.offsetWidth ? sc.getBoundingClientRect().width / sc.offsetWidth : 1, w = el.map((e) => (e.offsetWidth || 99) * z); el.forEach((e, i) => e.classList.toggle('cj', w[i] < lim && w[i] > 0));
  }
  // 札 1 枚ごとに決まっている小さいずれ(同じ札はいつも同じ。手で置いたように見せる)
  const jit = (id, k = 1) => { const x = Math.sin((+id + 1) * 12.9898 + k * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  function mount(wrap, id) {
    const st = wrap.closest('.stage'), c = CLOTH[id]; if (!st) return;
    if (!c) { if (st.classList.contains('desk')) { st.classList.remove('desk'); delete st.dataset.desk; } return; }
    load(); st.classList.add('desk'); st.dataset.desk = c; st.dataset.cloth = c.startsWith('rail') ? 'rail' : c === 'mousen' ? 'mousen' : 'cloth';
    queueMicrotask(() => sizes(wrap));
  }
  addEventListener('resize', () => { const w = document.querySelector('.stage.desk #boardwrap'); if (w) requestAnimationFrame(() => sizes(w)); });

  // ---------------------------------------------------------------- 動き
  const MAT = (n) => { const t = getComputedStyle(n).transform; return !t || t === 'none' ? [1, 0, 0, 1, 0, 0] : t.slice(t.indexOf('(') + 1).split(',').map(parseFloat); };
  const ROT = (n) => { const m = MAT(n); return Math.atan2(m[1], m[0]) * 180 / Math.PI; };
  // 札の置かれ方: 真ん中(画面の px)・見た目の幅・傾き(まわりの部品の傾きも足す)
  function pose(e) {
    const r = e.getBoundingClientRect(), sc = e.closest('.twelve-scene,.mp-scene'), z = sc && sc.offsetWidth ? sc.getBoundingClientRect().width / sc.offsetWidth : 1; let rot = 0;
    for (let n = e; n && n.id !== 'boardwrap'; n = n.parentElement) rot += ROT(n);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: e.offsetWidth * z, h: e.offsetHeight * z, rot, z };
  }
  const poseOf = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, rot: 0, z: 1 });
  const N = 14, out = (t) => 1 - Math.pow(1 - t, 2.7), near = (a) => ((a + 540) % 360 + 360) % 360 - 180;
  // 札 el を、置かれ方 from から今の場所へすべらせる。lift = 途中で机から浮く量。着く前に速さが落ち、行き過ぎない
  function glide(el, from, A, { ms = 380, delay = 0, lift = .5, fade = false, z = 9 } = {}) {
    if (!el || !from || A.reduce) return 0;
    const to = pose(el), own = ROT(el), M = MAT(el), par = (to.rot - own) * Math.PI / 180, k = to.z || 1, gx = (from.x - to.x) / k, gy = (from.y - to.y) / k;
    const dx = gx * Math.cos(-par) - gy * Math.sin(-par), dy = gx * Math.sin(-par) + gy * Math.cos(-par), s0 = from.w && to.w ? from.w / to.w : 1, dr = near(from.rot - to.rot), sh = !el.matches('.svgc,.turning-card'), fr = [];
    if (Math.hypot(gx, gy) < 1.5 && Math.abs(s0 - 1) < .02 && Math.abs(dr) < 1) return 0;
    for (let i = 0; i <= N; i++) { const t = i / N, p = out(t), u = Math.sin(Math.PI * Math.min(1, t * 1.15)) * lift, f = { transform: `translate(${(M[4] + dx * (1 - p)).toFixed(2)}px,${(M[5] + dy * (1 - p)).toFixed(2)}px) rotate(${(own + dr * (1 - p)).toFixed(2)}deg) scale(${((s0 + (1 - s0) * p) * (1 + .1 * Math.max(0, u))).toFixed(4)})`, offset: t }; if (fade) f.opacity = Math.min(1, t * 5); fr.push(f); }
    const T = { duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' };
    // 浮いている間の影: 影の形は動かさず、濃さだけ変える(形を動かすと、毎コマ札を塗り直して重い)
    if (sh && lift) { const s = document.createElement('s'); s.className = 'lift'; el.append(s); const b = s.animate([0, .25, .5, .75, 1].map((t) => ({ opacity: Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.15))) * Math.min(1, lift * 1.2) })), T), off = () => s.remove(); b.finished.then(off, off); }
    const a = el.animate(fr, T), zi = el.style.zIndex; if (z) { el.style.zIndex = z; const back = () => { el.style.zIndex = zi; }; a.finished.then(back, back); }
    A.anim(delay + ms); return delay + ms;
  }

  // 描き直す前の札の場所。手札(hand)・場(field)は札の番号で、相手の手札(fans)は席の番号で引く
  let old = null, was = null;
  function before(wrap, h, on) {
    was = null; if (!on) { old = null; return; }
    if (old === h && wrap.firstElementChild) {
      was = { hand: new Map(), field: new Map(), fans: new Map() };
      wrap.querySelectorAll('[data-cc]').forEach((e) => { (e.closest('.hand2,.srow,.piece-row,.mp-hand') ? was.hand : was.field).set(e.dataset.cc, Object.assign(pose(e), { html: e.outerHTML })); });
      wrap.querySelectorAll('[data-fan]').forEach((f) => was.fans.set(f.dataset.fan, [...f.children].map(pose)));
    }
    old = h;
  }
  // 残った手札・相手の扇は、詰まった後の場所へ滑らせる
  function settle(wrap, A) {
    if (!was || A.reduce) return;
    wrap.querySelectorAll('.hand2 [data-cc]').forEach((e) => { const p = was.hand.get(e.dataset.cc); if (p) glide(e, p, A, { ms: 230, lift: 0, z: 0 }); });
    wrap.querySelectorAll('[data-fan]').forEach((f) => { const a = was.fans.get(f.dataset.fan), c = [...f.children]; if (!a || a.length === c.length || !c.length || !a.length) return; c.forEach((e, i) => e.getAnimations().length /* 山札から飛んで来る途中の札 */ ? 0 : glide(e, a[Math.round(i * (a.length - 1) / Math.max(1, c.length - 1))], A, { ms: 260, lift: 0, z: 0 })); });
  }
  // 席 seat の手札の i 枚目(出した札が元あった所)。扇が無い時は名札の所
  function seatPose(wrap, seat, i = 0) {
    const a = was && was.fans.get(String(seat)); if (a && a.length) return a[Math.min(a.length - 1, Math.floor(a.length / 2) + i)];
    const f = wrap.querySelector(`[data-fan="${seat}"]`), e = document.querySelector(`.mp-pl[data-mpseat="${seat}"]`) || (f && f.lastElementChild) || wrap.querySelector(`.tseat[data-seat="${seat}"] .tplate,[data-public-seat="${seat}"]`); if (!e) return null;
    const p = f && e === f.lastElementChild ? pose(e) : poseOf(e.getBoundingClientRect()); if (!(f && e === f.lastElementChild)) { p.w = 0; } return p;
  }
  // 場に新しく出た札 els を、出した人の手札のあった所から滑らせる。相手の札は、飛びながら表に返る
  function put(els, seat, A, { ms = 400, gap = 60, back = 'pc' } = {}) {
    const wrap = document.getElementById('boardwrap'); let end = 0; if (A.reduce) return 0;
    [...els].forEach((e, i) => {
      const mine = was && was.hand.get(e.dataset.cc), from = mine || seatPose(wrap, seat, i); if (!from) return;
      if (!from.w) from.w = pose(e).w * .55;
      if (!mine) A.flipCard(e, ms * .72, back, i * gap);
      end = Math.max(end, glide(e, from, A, { ms, delay: i * gap, lift: .8, fade: !mine && from.w < 40 }));
    });
    A.anim(end + 120); return end;
  }

  // ---------------------------------------------------------------- 切って配る
  const STOCK = '.ustock .pc:last-of-type,.card-stack>.pc,.hstock .pc.hback,.soltop .slot:first-child .pcard.back,.srow .stack';
  function deal(wrap, A, id, sound = (n, v) => A.sfx(n, 0, { volume: v }), quick = false) {
    const all = [...wrap.querySelectorAll('.pc,.pcard')].filter((e) => !e.closest('.pinfo,.card-turn') && !e.matches('.slot,.empty') && e.offsetWidth), stock = all.filter((e) => e.matches(STOCK) || e.closest('.ustock,.card-stack')); if (!all.length) return 0;
    const rest = all.filter((e) => !stock.includes(e)), hand = rest.filter((e) => e.closest('.hand2,.mp-hand') || (e.closest('.piece-row') && e.closest('.handtable~*'))), fans = [...wrap.querySelectorAll('[data-fan]')].map((f) => [...f.children]), used = new Set([...hand, ...fans.flat()]), order = [];
    // 自分から順に 1 枚ずつ配る。場の札はその後
    for (let r = 0, n = Math.max(hand.length, ...fans.map((f) => f.length), 0); r < n; r++) for (const p of [hand, ...fans]) if (p[r]) order.push(p[r]);
    order.push(...rest.filter((e) => !used.has(e)));
    const W = wrap.getBoundingClientRect(), T = (wrap.querySelector('.table,.felt-table') || wrap).getBoundingClientRect(), st = stock[stock.length - 1], poses = new Map(all.map((e) => [e, pose(e)]));
    const later = (ms, fn) => setTimeout(() => { if (layer.isConnected) fn(); }, ms * A.speed);
    const base = st ? poses.get(st) : poses.get(hand[0] || order[0]), home = st ? base : { x: T.left + T.width / 2, y: T.top + T.height * .5, w: Math.min(base.w, T.height * .2), rot: 0 }; home.h = home.w * (base.h / base.w || 1.4);
    const backEl = all.find((e) => e.matches('.back,.hback')) || st, backHtml = backEl ? backEl.outerHTML.replace(/ (style|data-[a-z-]+|tabindex|role)="[^"]*"/g, '').replace(/class="([^"]*)"/, (m, c) => `class="${c.replace(/\b(tap|stack|sm|mini|pil|new|s2|s3|on|selectable)\b/g, '')}"`) : '<span class="pc back"></span>';
    const layer = document.createElement('div'); layer.className = 'deal-layer'; wrap.append(layer);
    const mk = (p, z) => { const d = document.createElement('div'); d.className = 'deal-card'; d.style.cssText = `left:${p.x - W.left - p.w / 2}px;top:${p.y - W.top - p.h / 2}px;width:${p.w}px;height:${p.h}px;--cw:${p.w}px;--w:${p.w}px;z-index:${z}`; d.innerHTML = backHtml; layer.append(d); return d; };
    const sp = A.speed, hide = (e, v) => { e.style.visibility = v ? 'hidden' : ''; }; order.forEach((e) => hide(e, 1)); stock.forEach((e) => hide(e, 1));
    // 札の絵が読めてから始める(読めない時も 1.2 秒で始める)
    const est = (quick ? 60 : 1080) + 60 + order.length * Math.max(17, Math.min(66, 1650 / Math.max(1, order.length))) + 330 + 90 + hand.length * 26 + 320; A.anim(est + 200); let went = 0; const go = () => { if (went || !layer.isConnected) return; went = 1; run(); }; load().then(go); setTimeout(go, 1200); return est;
    function run() {
    // 切る: 2 つに分けて、左右から 1 枚ずつかみ合わせる(2 回)
    const K = 14, pack = Array.from({ length: K }, (_, i) => mk({ ...home, y: home.y - i * .55 }, i)), tf = (x, y, r) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg)`, SH = quick ? 60 : 1080;
    if (!quick) pack.forEach((d, i) => { const L = i % 2 ? 1 : -1, half = i < K / 2 ? -1 : 1, x = home.w * .56, f = [{ transform: tf(0, 0, 0), offset: 0, easing: 'cubic-bezier(.3,0,.3,1)' }]; for (const s of [0, .47]) { const side = s ? L : half, j = i / K; f.push({ transform: tf(side * x, -2, side * 5), offset: s + .13, easing: 'linear' }, { transform: tf(side * x, -2, side * 5), offset: s + .16 + j * .17, easing: 'cubic-bezier(.4,0,.6,1)' }, { transform: tf(side * 2, 0, side * .6), offset: s + .25 + j * .17, easing: 'ease-out' }, { transform: tf(0, 0, 0), offset: s + .47 }); } d.animate(f, { duration: SH * sp, fill: 'both' }); });
    const step = id === 'memory' ? 20 : Math.max(17, Math.min(66, 1650 / Math.max(1, order.length))), fly = 330, t0 = SH + 60, T1 = t0 + order.length * step + fly;
    const wave = [];
    order.forEach((e, i) => {
      const p = poses.get(e), at = t0 + i * step, d = mk(home, 40 + i), dx = p.x - home.x, dy = p.y - home.y, s1 = p.w / home.w, spin = jit(i, 3) * 26, f = [];
      for (let k = 0; k <= 10; k++) { const t = k / 10, q = 1 - Math.pow(1 - t, 2.2), u = Math.sin(Math.PI * t); f.push({ transform: `translate(${(dx * q).toFixed(1)}px,${(dy * q).toFixed(1)}px) rotate(${(near(p.rot) * q + spin * (1 - q) * u * 2).toFixed(1)}deg) scale(${((1 + (s1 - 1) * q) * (1 + .05 * u)).toFixed(4)})`, opacity: 1, offset: t }); }
      d.style.opacity = 0; d.animate(f, { duration: fly * sp, delay: at * sp, fill: 'forwards' });
      const face = !e.matches('.back,.hback') && !(e.matches('.svgc') && e.innerHTML === (backEl || {}).innerHTML), mine = hand.includes(e), done = () => { d.remove(); hide(e, 0); };
      if (!face) later(at + fly, done); else if (mine) wave.push([e, done]); else later(at + fly + 40, () => { done(); A.flipCard(e, 300, backHtml); });
      if (i % (order.length > 30 ? 3 : 2) === 0) later(at, () => sound('DEAL', id === 'memory' ? .4 : .5));
    });
    // 手札は、全部そろってから左から順に表へ返す
    wave.forEach(([e, done], i) => later(T1 + 90 + i * 26, () => { done(); A.flipCard(e, 300, backHtml); })); if (wave.length) later(T1 + 90, () => sound('CARD', .5));
    pack.forEach((d, i) => { if (!st) d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 60 * sp, delay: (t0 + (order.length * step) * (K - 1 - i) / K) * sp, fill: 'forwards' }); });
    const end = T1 + 90 + (wave.length ? wave.length * 26 + 320 : 60); later(T1, () => stock.forEach((e) => hide(e, 0))); later(end + 40, () => layer.remove()); A.anim(end);
    }
  }
  return { mount, warm, sizes, jit, CLOTH, before, settle, glide, pose, put, seatPose, deal, get was() { return was; } };
})();
