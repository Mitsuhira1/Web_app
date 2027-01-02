/* ================================================================
 * 札の共通の動き(2027-01-02)。どのファイルからも使える。紙の札の重さとしなり、持ち上げて運んで置く手つきで動かす。
 * el = 描き直した後の、着いた所に置いてある札。from = 前にあった所(要素・画面の四角・DESK.pose の形のどれでもよい)
 *
 *   FLY.play(el, from, A, o)     場へ出す   手で持ち上げて運び、先の縁から触れて、ぺたんと置く。o.back(裏の HTML か 'pc')を渡すと、運びながら表に返す。o.held = 指で引いて放した札
 *   FLY.lay(els, froms, A, o)    まとめて出す 何枚かを手の中で小さな扇にそろえ、1 つの束のまま運んで一度に置き、指で横へ開く。o.slam = たたきつけるように置く。ほかは play と同じ
 *   FLY.pass(list, A, o)         人へ渡す   裏のまま机の上を押して滑らせる。list = [{ el か to, from, html, was }]・o.stay = 順が来るまで、前の所に見せておく(手札から出す時)
 *   FLY.clear(list, to, A, o)    場を流す   場の札をそろえ、束ごと裏返して、捨て札の山(to)の上へ置く。list = [{ r, html }](下から)
 *   FLY.toss(el, from, A, o)     配る       低く飛ばして机を滑らせ、こすれて止める。o.back を渡すと、止まってから表に返す
 *   FLY.draw(el, deck, A, o)     山から引く 山の上の札を手前の縁から起こし、o.back を見せてから表へ返しながら手札へ入れる。相手が引く時は o.back を渡さない(裏のまま運ぶ)
 *   FLY.flip(el, before, A, o)   めくる     その場で返す。before = 返す前の見た目(HTML か 'pc')。o.dir = 1(右の縁から)・-1(左から)、o.axis = 'x'(手前の縁から)
 *   FLY.collect(list, to, A, o)  集める     遠い札から順にすくって to へ持って行く。list = [要素 か { r: 前の場所, html }]。o.pick = 離れた札を list の順に拾う・o.fade = 着く時に消す・o.leave = 消さずに、画面の外か名札の下へ出て行く(o.clip = 見えてよい所。DESK.gate(名札))・o.small = 着く時の大きさ・o.back = 運びながら裏に返す。
 *                                           集めた要素は隠れたまま(次の描き直しで無くなる物)
 *   FLY.tidy(jobs, A, o)         手札を詰める・並べ替える。jobs = [[要素, 前の置かれ方], …]。空いた所の隣から順に寄る。1 枚だけなら FLY.slip(el, from, A, { ms, delay })
 *   FLY.shuffle(at, A, o)        切る       at = 山の置かれ方 { x, y, w, h }。o.back・o.times(回数)・o.sound(名前, 音量)
 * 始まりの「切って、配って、手札を開く」全体は DESK.deal が、手札を詰めるのは DESK.settle が、出す札は DESK.put(els, 席, A, o) が、この部品で自動でする(js/boards/desk.js)。
 *   配り方の違いは DESK.HOW[ゲームの id] に、配り終わりに続ける動きは DESK.after[id] に書く(値の意味は desk.js の「切って配る」の所)。
 *   描き直した後に DESK.moving(A, ms) を呼ぶと、押せる所の印や暗さを、札が着いてから出す。
 *
 * 返り値は、札が机(手)に触れる時刻(ms)。A.land(返り値) とすると、音が触れた瞬間に鳴る。待ち(A.anim)は中で入れる。
 * 着くまで el は隠れ、写しが盤の上の層(.fly-air)を飛ぶ。途中で盤を描き直しても飛び続け、新しい盤の同じ札(data-cc・data-cid・data-pos・data-fan で探す)へ着く。「動きを減らす」の時は何もせず 0 を返す。
 * o に共通: delay(始めるまでの ms)・ms(長さ)・lift(持ち上げる高さ。札の高さの何倍か)・paper(札の種類か、変える値)・done(着いた後に呼ぶ)
 * ゲームごとの違い: FLY.paper('ゲームの id', { base: 'big', pace: 1.1, lift: .3, … })。変える値だけ書く。値の意味は下の KIND
 * 特別な動きは FLY.act(el, 着く所, A, { q, T, front, back, … }) に、時刻ごとの位置・高さ・傾き・紙の曲がりを渡して作る(説明は act の所)
 * ----------------------------------------------------------------
 * 駒の動き(arc・svg)と、前からの札の動き(gather・route・open・copy)は、そのまま使える。
 *   持ち上がる → 弧を描いて飛ぶ → 着いて 1 回小さく弾む。着いた所の大きさ・場所にぴったり合う(戻る・飛ぶが無い) */
window.FLY = (() => {
  const N = 20, W = 'cubic-bezier(.33,0,.4,1)';
  const holdWC = (el, a, v = 'transform') => {
    if (!el._wc) { el._wc0 = el.style.willChange; el.style.willChange = v; }
    el._wc = (el._wc || 0) + 1;
    const off = () => { if (--el._wc <= 0) { el._wc = 0; el.style.willChange = el._wc0 || ''; } };
    a.finished.then(off, off);
  };
  // t = 0〜1 の間の (進み 0〜1, 高さ 0〜1)。終わりの 24% は、着いてからの小さい弾み
  const step = (t, bounce) => { const e = bounce ? .76 : 1; if (t < e) { const k = t / e, s = k * k * (3 - 2 * k) * .5 + k * .5; return [s, 4 * k * (1 - k)]; } const k = (t - e) / (1 - e); return [1, bounce * 4 * k * (1 - k)]; };
  // el(着いた所に置いてある HTML の物)を、from(画面の四角)から飛ばす。h = 弧の高さ(画面 px)
  function arc(el, from, A, o = {}) {
    if (!el || !from || A.reduce) return 0;
    const { ms = 420, h = null, delay = 0, spin = 0, bounce = .1, grow = .16, size = true, org = '50% 50%' } = o;
    const to = o.to || el.getBoundingClientRect(), z = o.z || to.width / (el.offsetWidth || el.clientWidth || to.width) || 1;
    const dx = (from.left + from.width / 2 - to.left - to.width / 2) / z, dy = (from.top + from.height / 2 - to.top - to.height / 2) / z, s0 = size && from.width ? from.width / to.width : 1;
    const H = (h == null ? Math.min(120, 26 + Math.hypot(dx, dy) * z * .28) : h) / z, fr = [];
    for (let k = 0; k <= N; k++) { const t = k / N, [p, u] = step(t, bounce); fr.push({ transform: `translate3d(${(dx * (1 - p)).toFixed(2)}px,${(dy * (1 - p) - H * u).toFixed(2)}px,0) rotate(${(spin * (1 - p)).toFixed(1)}deg) scale(${((s0 + (1 - s0) * p) * (1 + grow * u)).toFixed(4)})`, offset: t }); }
    el.style.transformOrigin = org;
    const a = el.animate(fr, { duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' });
    holdWC(el, a);
    const zi = el.style.zIndex; el.style.zIndex = 9; a.finished.then(() => { el.style.zIndex = zi; }, () => {});
    A.anim(delay + ms + 40); return delay + ms * (bounce ? .76 : 1);
  }
  // SVG の駒 el(着いた所に描いてある)を、from [x, y] から to [x, y] へ飛ばす。長さは SVG の単位
  function svg(el, from, to, A, o = {}) {
    if (!el || A.reduce) return 0;
    const { ms = 420, h = 8, delay = 0, bounce = .1, grow = .3 } = o, dx = from[0] - to[0], dy = from[1] - to[1], fr = [];
    for (let k = 0; k <= N; k++) { const t = k / N, [p, u] = step(t, bounce); fr.push({ transform: `translate(${(dx * (1 - p)).toFixed(3)}px,${(dy * (1 - p) - h * u).toFixed(3)}px) scale(${(1 + grow * u).toFixed(3)})`, offset: t }); }
    el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center';
    el.animate(fr, { duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' });
    A.anim(delay + ms + 40); return delay + ms * (bounce ? .76 : 1);
  }
  // 今ある札 els を 1 つにそろえてから、to(画面の四角)へ持って行く。done は全部着いた後
  function gather(els, to, A, o = {}) {
    els = els.filter(Boolean); if (!els.length || !to) return 0;
    const { delay = 0, meet = 200, ms = 300, small = .42, stay = false } = o;
    // 飛んでいる途中の札の場所を測らないように、集まり始める時に測る
    if (delay) { setTimeout(() => gather(els.filter((e) => e.isConnected), to, A, { ...o, delay: 0 }), delay * A.speed); A.anim(delay + meet + ms + 40); return delay + meet + ms; }
    // 先に全要素を測ってからスタイルを書く(ループ内の強制レイアウトを防ぐ)
    const info = els.map((el) => {
      const r = el.getBoundingClientRect(), z = (el._fly && el._fly.z) || r.width / (el.offsetWidth || r.width) || 1;
      const needRel = !el.style.position && getComputedStyle(el).position === 'static';
      return { el, r, z, needRel };
    });
    const cx = info.reduce((s, q) => s + q.r.left + q.r.width / 2, 0) / info.length, cy = info.reduce((s, q) => s + q.r.top + q.r.height / 2, 0) / info.length, T = meet + ms;
    info.forEach(({ el, r, z, needRel }, k) => {
      const mx = (cx - r.left - r.width / 2 + (k - (info.length - 1) / 2) * r.width * .16) / z, my = (cy - r.top - r.height / 2) / z;
      const tx = (to.left + to.width / 2 - r.left - r.width / 2) / z, ty = (to.top + to.height / 2 - r.top - r.height / 2) / z;
      el.style.zIndex = 8 + k; if (needRel) el.style.position = 'relative';
      const a = el.animate([{ transform: 'translate3d(0,0,0)', opacity: 1, easing: W }, { transform: `translate3d(${mx.toFixed(2)}px,${my.toFixed(2)}px,0) rotate(${(k - (info.length - 1) / 2) * 5}deg)`, opacity: 1, offset: meet / T, easing: 'cubic-bezier(.5,0,.75,.6)' }, { opacity: 1, offset: .9 }, { transform: `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${small})`, opacity: stay ? 1 : 0 }], { duration: T * A.speed, fill: 'both' });
      holdWC(el, a, 'transform, opacity');
    });
    A.anim(T + 40); return T;
  }
  // 写し d を、画面の四角 stops[0].r から順に運ぶ。stops = [{ r, t: その場所に着く時刻(ms) }]。同じ場所が続く間は止まっている
  function route(d, stops, A, { delay = 0, fade = false } = {}) {
    const cached = d._fly && !d.getAnimations().length ? d._fly : null;
    const b = cached ? cached.r : d.getBoundingClientRect(), z = cached ? cached.z : (b.width / (d.offsetWidth || b.width) || 1), T = stops[stops.length - 1].t || 1, cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const at = (r) => ({ x: (r.left + r.width / 2 - cx) / z, y: (r.top + r.height / 2 - cy) / z, s: r.width ? r.width / b.width : 1 });
    const tf = (q, up = 0) => `translate3d(${q.x.toFixed(2)}px,${(q.y - up).toFixed(2)}px,0) scale(${q.s.toFixed(4)})`, fr = [];
    stops.forEach((s, k) => {
      const q = at(s.r); fr.push({ transform: tf(q), offset: s.t / T, easing: W });
      const n = stops[k + 1]; if (!n) return; const w = at(n.r), L = Math.hypot(w.x - q.x, w.y - q.y);
      if (L > 2) fr[fr.length - 1].easing = 'cubic-bezier(.35,0,.25,1)';
    });
    if (fade) { fr[fr.length - 1].opacity = 0; fr[fr.length - 2].opacity = 1; }
    const a = d.animate(fr, { duration: T * A.speed, delay: delay * A.speed, fill: 'both' }); holdWC(d, a, fade ? 'transform, opacity' : 'transform'); A.anim(delay + T + 40); return a;
  }
  // 写しの札を、裏(back)から表へ返す(ms の間に)。front は写しの中の表の札
  function open(d, back, A, { delay = 0, ms = 300 } = {}) {
    const f = d.firstElementChild, k = document.createElement('div'); k.innerHTML = back; const e = k.firstElementChild; e.style.position = 'absolute'; e.style.inset = '0'; d.append(e);
    f.animate([{ transform: 'scaleX(0) translateZ(0)' }, { transform: 'scaleX(0) translateZ(0)', offset: .5, easing: 'ease-out' }, { transform: 'scaleX(1) translateZ(0)' }], { duration: ms * A.speed, delay: delay * A.speed, fill: 'both' });
    e.animate([{ transform: 'scaleX(1) translateZ(0)', easing: 'ease-in' }, { transform: 'scaleX(0) translateZ(0)', offset: .5 }, { transform: 'scaleX(0) translateZ(0)' }], { duration: ms * A.speed, delay: delay * A.speed, fill: 'both' });
  }
  // 画面の四角 r の所に、el の写しを置く(もとの物は描き直しで消えるため)。置く先は scene(拡大縮小があってもよい)
  function copy(scene, html, r, scBox = null) {
    const s = scBox ? scBox.s : scene.getBoundingClientRect(), z = scBox ? scBox.z : (s.width / (scene.offsetWidth || s.width) || 1), d = document.createElement('div');
    d.className = 'fly-copy'; d.style.cssText = `--cw:${r.width / z}px;position:absolute;left:${(r.left - s.left) / z}px;top:${(r.top - s.top) / z}px;width:${r.width / z}px;height:${r.height / z}px;z-index:7;pointer-events:none`; d.innerHTML = html; d._fly = { r, z }; scene.append(d); return d;
  }

  // ================================================================ 札の動き
  // 札の種類。bend しなり(0 = 曲がらない厚紙)・pace かかる時間の倍率・lift 持ち上げる高さ(札の高さの何倍か)・drop 置く時の落とし方(大きいほど最後に速い)
  // spin 投げた時に回る角度・mess 配った札の乱れ・thick 1 枚の厚み(札の幅の何倍か)・same 上下を返しても裏が同じ絵か・cut 切り方
  const KIND = {
    trump: { bend: 1, pace: 1, lift: .42, drop: 1.5, spin: 180, mess: 1, thick: .0046, same: true, cut: 'hindu' },
    uno: { bend: .85, pace: 1.02, lift: .42, drop: 1.5, spin: 24, mess: 1, thick: .0052, same: false, cut: 'hindu' },
    hana: { bend: 0, pace: .86, lift: .6, drop: 2.8, spin: 0, mess: .55, thick: .028, same: true, cut: 'hindu' },   // 小さくて厚い。高く持って、ぱちんと置く
    big: { bend: 1.15, pace: 1.16, lift: .36, drop: 1.35, spin: 0, mess: .8, thick: .005, same: false, cut: 'hindu' }, // 大きい札はゆっくり、よくしなる
  };
  const BASE = { uno: 'uno', hanafuda: 'hana', take6: 'big', incangold: 'big', coyote: 'big' }, OWN = { poker: { cut: 'riffle' }, holdem: { cut: 'riffle' }, blackjack: { cut: 'riffle' } };
  function paper(id, over) { if (over) OWN[id] = { ...(OWN[id] || {}), ...over }; const o = OWN[id] || {}; return { ...KIND.trump, ...KIND[o.base || BASE[id] || (KIND[id] ? id : 'trump')], ...o }; }
  const paperOf = (A, o) => typeof o.paper === 'object' && o.paper ? { ...paper(A.game), ...o.paper } : paper(o.paper || A.game);

  // 机を少し手前から見下ろした形で計算する。高さ z の物は、画面では CAM×z だけ上に見えて少し大きくなる。影は机の上に残る
  const CAM = .46, VIEW = 6.5, RAD = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, f2 = (v) => v.toFixed(2);
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const hand = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (10 + t * (6 * t - 15)));                                   // 手で運ぶ時の進み(いちばん滑らかな手の動き)
  const hump = (t, a, m, b) => (t <= a || t >= b ? 0 : t < m ? ease((t - a) / (m - a)) : 1 - ease((t - m) / (b - m)));  // a で 0 → m で 1 → b で 0
  const near = (d, half) => { const q = half ? 180 : 360; return ((d % q) + q * 1.5) % q - q / 2; };                     // いちばん近い回り方(half = 半回転しても同じ絵)
  const rnd = (id, k) => window.DESK ? DESK.jit(id, k) : 0;
  let count = 0;
  const seedOf = (el) => { const d = el && el.dataset ? el.dataset : {}, v = d.cc ?? d.cid ?? d.pos ?? d.card; return v != null ? parseInt(String(v).replace(/\D/g, '')) || 7 : ++count; };
  const poseOf = (p) => p instanceof Element ? DESK.pose(p) : p.w != null ? p : { x: p.left + p.width / 2, y: p.top + p.height / 2, w: p.width, h: p.height, rot: 0, z: 1 };

  // ---------------------------------------------------------------- 飛んでいる札(役者)を置く層。盤を描き直しても残る
  let air = null; const live = new Set(), lost = new Map();
  function sky() {
    const w = document.getElementById('boardwrap'), st = w && w.closest('.stage'); if (!st) return null;
    if (!air || air.parentElement !== st) { air = document.createElement('div'); air.className = 'fly-air'; air.setAttribute('aria-hidden', 'true'); st.append(air); }
    const r = air.getBoundingClientRect(); return { el: air, x: r.left, y: r.top, z: r.width / (air.offsetWidth || r.width) || 1 };
  }
  // 札の見た目だけの写し(押せる印・暗さなど、その時だけの物は外す)
  const STATE = ['tap', 'on', 'no', 'new', 'hi', 'miss', 'can', 'flipin', 'udrawn', 'swap', 'dragsrc', 'dropover', 'muted', 'turning-card'];
  function look(e) {
    if (e == null) return ''; if (typeof e === 'string' && e[0] !== '<') return `<span class="${e} back"></span>`;
    let c; if (typeof e === 'string') { const d = document.createElement('div'); d.innerHTML = e; c = d.firstElementChild; } else { if (window.DESK) DESK.print(e); c = e.cloneNode(true); }
    c.querySelectorAll('.card-turn,.lift,.ubord').forEach((x) => x.remove()); c.classList.remove(...STATE);
    const v = [...c.style].filter((n) => n.startsWith('--')).map((n) => `${n}:${c.style.getPropertyValue(n)}`).join(';');
    for (const a of [...c.attributes]) if (a.name !== 'class') c.removeAttribute(a.name);
    if (v) c.setAttribute('style', v);
    if (document.documentElement.classList.contains('pcimg') && c.matches('.f,.back') && !c.matches('.svgc')) c.textContent = '';
    return c.outerHTML;
  }
  const natOf = (el, p) => { const w = el instanceof Element && el.offsetWidth, h = el instanceof Element && el.offsetHeight; return w && h ? { w, h } : { w: p.w, h: p.h }; };
  // 描き直した後の盤で、同じ札を探すための目印
  const handZone = (e) => !!e.closest('.hand2,.mp-hand,.srow,.piece-row');
  function keyOf(el) {
    if (!el || !el.closest) return null; const d = el.dataset, n = ['cc', 'cid', 'pos', 'cap', 'piece'].find((k) => d[k] != null);
    if (n) return { sel: `[data-${n}="${CSS.escape(d[n])}"]`, hand: handZone(el), cc: d.cc };
    const f = el.closest('[data-fan]'); return f && el.parentElement === f ? { sel: `[data-fan="${CSS.escape(f.dataset.fan)}"]>:nth-child(${[...f.children].indexOf(el) + 1})`, hand: false } : null;
  }
  // 盤を描き直した直後(DESK.mount)に呼ぶ。まだ飛んでいる札は、新しい盤の同じ札へ着く
  function adopt(wrap) {
    lost.clear();
    for (const f of [...live]) {
      if (!f.el) continue; if (f.el.isConnected) { f.el.style.visibility = 'hidden'; continue; }
      const e = f.key && [...wrap.querySelectorAll(f.key.sel)].find((x) => handZone(x) === f.key.hand);
      if (e) { f.el = e; e.style.visibility = 'hidden'; } else { if (f.key && f.key.cc) lost.set(f.key.cc, f.at()); f.end(); }
    }
  }
  const flying = (el) => { for (const f of live) if (f.el === el) return true; return false; };
  const landAll = () => { for (const f of [...live]) f.end(); };   // 画面の大きさが変わった時などに、全部着いた所にする
  addEventListener('resize', landAll);

  // 役者を 1 枚出して動かす。q(t) = { x, y 着く所の真ん中からのずれ(画面の px)・z 高さ・r 傾き・s 大きさ・o 濃さ・a(v) 上(左)から v の所の紙の傾き }
  // axis 'x' = 横の帯に分けて上下にしならせる・'y' = 縦の帯に分けて左右にしならせる。plain = しならせず、札 1 枚のまま動かす(たくさん動く時)
  // wait = 始める時まで見せない(束の中にあって、まだ見えていない札)
  function act(el, to, A, { q, T, delay = 0, front, back = null, axis = 'x', cut = 1, thick = 0, born = false, plain = false, nat = null, N = plain ? 12 : 14, done = null, under = false, gone = false, wait = false, clip = null }) {
    const k = sky(); if (!k) return null;
    const w = to.w / k.z, h = to.h / k.z, nt = nat || { w, h }, vert = axis === 'x', span = vert ? h : w, a = span / cut, R = w * .062, sp = A.speed, flat = cut < 2 || a * Math.max(1, q(0).s || 1) < 24, u = document.createElement('div');
    u.className = 'fly-unit'; u.style.cssText = `left:${f2((to.x - k.x) / k.z - w / 2)}px;top:${f2((to.y - k.y) / k.z - h / 2)}px;width:${f2(w)}px;height:${f2(h)}px;--sb:${f2(w * .13)}px`;
    const card = (html, i, pad = 0) => `<div class="fly-in" style="width:${f2(nt.w)}px;height:${f2(nt.h)}px;--cw:${f2(nt.w)}px;--w:${f2(nt.w)}px;transform:translate(${vert ? 0 : f2(pad - i * a)}px,${vert ? f2(pad - i * a) : 0}px) scale(${(w / nt.w).toFixed(4)})">${html}</div>`;
    // 帯 1 本ごとに、遠近と見下ろす向き(高さ z の所は CAM×z だけ上に見える)まで入れた変形を付ける。preserve-3d は使わない(使うと、帯や暗さの 1 枚ごとに描き直しの面が増えて重い)
    const far = f2(h * VIEW), at3 = (i, p, z, an) => {
      const r = f2(span / 2 - (i + .5) * a), C = Math.cos(an * RAD), S = Math.sin(an * RAD); if (!vert) return `translateX(${r}px) perspective(${far}px) translate3d(${f2(p)}px,${f2(-CAM * z)}px,${f2(z)}px) rotateY(${f2(-an)}deg) skewY(${f2(Math.atan(-CAM * S) / RAD)}deg)`;
      const y = C - CAM * S; let b = Math.atan2(S, y) / RAD; b += Math.round((an - b) / 360) * 360; return `translateY(${r}px) perspective(${far}px) translate3d(0,${f2(p - CAM * z)}px,${f2(z)}px) rotateX(${f2(b)}deg) scaleY(${Math.hypot(S, y).toFixed(3)})`;
    };
    const faces = (an) => (vert ? Math.cos(an * RAD) - CAM * Math.sin(an * RAD) : Math.cos(an * RAD)) >= 0;   // 表がこちらを向いているか
    if (plain) u.innerHTML = `<div class="fly-card plain">${card(front, 0)}</div>`;
    else {
      let s = ''; const G = (d) => `linear-gradient(${d},#170c03,rgba(23,12,3,0))`, org = vert ? `50% ${f2(a / 2)}px` : `${f2(a / 2)}px 50%`, INK = '#170c03';
      if (thick) { // 厚みのある束(そろえた手札): 手前と奥の縁 → 表の面 → 裏の面
        const side = `<div class="fly-strip fly-edge" style="left:${f2(R)}px;right:${f2(R)}px;height:${f2(thick)}px;top:${f2((h - thick) / 2)}px"></div>`, pl = (html, d) => `<div class="fly-strip one" style="inset:0"><div class="fly-face" style="inset:0">${card(html, 0)}</div><div class="fly-shade" style="inset:0;border-radius:${f2(R)}px;background:${INK}"></div></div>`; s = side + side + pl(front) + pl(back || front);
      } else for (let i = 0; i < cut; i++) {
        // 帯の継ぎ目: 絵も暗さも、隣の帯へ 1px ずつ重ねる。暗さは、帯の両端の値が隣と同じになる 2 枚のぼかしで付ける(小さい札の細い帯は、見分けが付かないので 1 枚の平らな暗さ。描く量を減らす)
        const e0 = i ? 1 : 0, e1 = i < cut - 1 ? 1 : 0, r0 = i ? 0 : f2(R), r1 = e1 ? 0 : f2(R), rad = `border-radius:${vert ? `${r0}px ${r0}px ${r1}px ${r1}px` : `${r0}px ${r1}px ${r1}px ${r0}px`}`;
        const slab = (p, q) => vert ? `left:0;width:100%;top:${-p}px;height:${f2(a + p + q)}px` : `top:0;height:100%;left:${-p}px;width:${f2(a + p + q)}px`, turn = vert ? `50% ${f2(a / 2 + e1)}px` : `${f2(a / 2 + e1)}px 50%`, sh = (d) => `<div class="fly-shade" style="${slab(e0, e1)};${rad};background:${d}"></div>`;
        s += `<div class="fly-strip" style="${vert ? `left:0;top:${f2(i * a)}px;width:100%;height:${f2(a)}px` : `top:0;left:${f2(i * a)}px;height:100%;width:${f2(a)}px`};transform-origin:${org}"><div class="fly-face" style="${slab(e0, e1)}">${card(front, i, e0)}</div>${back ? `<div class="fly-face b" style="${slab(e1, e0)};transform:scale${vert ? 'Y' : 'X'}(-1);transform-origin:${turn}">${card(back, cut - 1 - i, e1)}</div>` : ''}${flat ? sh(INK) : sh(G(vert ? '180deg' : '90deg')) + sh(G(vert ? '0deg' : '270deg'))}</div>`;
      }
      u.innerHTML = `<s class="fly-shadow"></s><s class="fly-touch"></s><div class="fly-card">${s}</div>`;
    }
    const mv = [], sh = [], tc = [], st = Array.from({ length: cut }, () => []), sd = st.map(() => [[], []]), ang = st.map(() => []);
    for (let n = 0; n <= N; n++) {
      const g = q(n / N), x = g.x / k.z, y = g.y / k.z, z = (g.z || 0) / k.z, s = g.s ?? 1, ky = g.k ?? 1, r = g.r || 0, sz = s * (1 + z / (h * VIEW)), m = { transform: `translate3d(${f2(x)}px,${f2(y - CAM * z)}px,0) rotate(${f2(r)}deg) scale(${sz.toFixed(4)},${(sz * ky).toFixed(4)})` };
      if (born) g.o = Math.min(g.o ?? 1, n / N / .1); if (g.o != null) m.opacity = g.o; mv.push(m); if (plain) continue;
      // 帯をつないだ形(紙の長さは変わらない)。いちばん低い所が机(または持っている高さ)に来る
      let e = 0, b = 0, lo = 0, e0 = 0, e1 = 0, mid = 0, zs = 0; const cs = [];
      for (let i = 0; i < cut; i++) { const an = g.a ? g.a((i + .5) / cut) : 0, c1 = Math.cos(an * RAD) * a, s1 = Math.sin(an * RAD) * a; cs.push([e + c1 / 2, b + s1 / 2, an]); mid += e + c1 / 2; zs += b + s1 / 2; e += c1; b += s1; lo = Math.min(lo, b); e0 = Math.min(e0, e); e1 = Math.max(e1, e); }
      mid /= cut; const Z = z + zs / cut - lo, ex = Math.max(.1, (e1 - e0) / span);
      // 明かりは画面の上から。明かりに背を向けた所ほど暗い
      const dark = cs.map(([, , an]) => { const S = Math.sin(an * RAD), C = Math.cos(an * RAD), face = (vert ? -S * CAM : 0) + C >= 0 ? 1 : -1; return clamp((1 - face * (S * (vert ? .42 : .3) + C * .91) / .91) * .6, 0, .46); }), edge = (i) => cut < 2 ? dark[0] : i <= 0 ? dark[0] * 1.5 - dark[1] * .5 : i >= cut ? dark[cut - 1] * 1.5 - dark[cut - 2] * .5 : (dark[i - 1] + dark[i]) / 2;
      cs.forEach(([p, zz, an], i) => {
        st[i].push(thick ? `perspective(${far}px) matrix3d(1,0,0,0,0,1,0,0,0,${-CAM},1,0,0,0,0,1) translate3d(0,${f2(p - mid)}px,${f2(zz - lo)}px) rotateX(${f2(an)}deg)` : at3(i, p - mid, zz - lo, an)); ang[i].push(an);
        sd[i][0].push({ opacity: clamp(flat ? dark[i] : edge(i), 0, .5).toFixed(3) }); if (!flat || thick) sd[i][1].push({ opacity: clamp(edge(cut > 1 ? i + 1 : 0), 0, .5).toFixed(3) });
      });
      const op = g.o ?? 1; sh.push({ transform: `translate3d(${f2(x + .1 * Z)}px,${f2(y + .26 * Z)}px,0) rotate(${f2(r)}deg) scale(${(s * (vert ? 1 : ex)).toFixed(3)},${(s * ky * (vert ? ex : 1)).toFixed(3)})`, opacity: (clamp(Z / (h * .16), 0, 1) * (1 - .5 * clamp(Z / h, 0, 1)) * op).toFixed(3) });
      tc.push({ transform: `translate3d(${f2(x)}px,${f2(y)}px,0) rotate(${f2(r)}deg) scale(${s.toFixed(3)},${(s * ky).toFixed(3)})`, opacity: ((1 - clamp(Z / (h * .07), 0, 1)) * op).toFixed(3) });
    }
    // clip = 見えてよい所(画面の [左, 上, 右, 下])。名札の下から出る・名札の下へ入る札は、そこから先だけを見せる
    let top = u; if (clip) { const r = k.el.getBoundingClientRect(), c = [clip[1] - r.top, r.right - clip[2], r.bottom - clip[3], clip[0] - r.left].map((v) => (Number.isFinite(v) ? f2(v / k.z) + 'px' : '-999px')); top = document.createElement('div'); top.className = 'fly-gate'; top.style.clipPath = `inset(${c.join(' ')})`; top.append(u); }
    if (under) k.el.prepend(top); else k.el.append(top);
    const O = { duration: T * sp, delay: delay * sp, fill: 'both' }, body = u.querySelector('.fly-card'), main = body.animate(mv, O);
    if (!plain) {
      u.children[0].animate(sh, O); u.children[1].animate(tc, O); const S = [...body.children], run = (e, l, tail = '') => e.animate(l.map((t) => ({ transform: t + tail })), O);
      if (thick) { const H2 = f2(h / 2), T2 = f2(thick / 2); [` translateY(-${H2}px) rotateX(90deg)`, ` translateY(${H2}px) rotateX(90deg)`, ` translateZ(${T2}px)`, ` translateZ(-${T2}px) rotateX(180deg)`].forEach((t, j) => run(S[j], st[0], t)); S.slice(2).forEach((e, j) => e.lastElementChild.animate(sd[0][j], O)); }
      else S.forEach((e, i) => {
        run(e, st[i]); e.querySelectorAll('.fly-shade').forEach((x, j) => x.animate(sd[i][j], O)); if (!back) return;
        // 表と裏の絵は、こちらを向いている方だけを出す(向きが変わるのは、帯が真横になって見えない瞬間)
        const fr = [], A0 = ang[i], two = [e.children[0], e.children[1]]; let was = faces(A0[0]); fr.push({ opacity: was ? 0 : 1, offset: 0 });
        for (let n = 1; n <= N; n++) { const now = faces(A0[n]); if (now === was) continue; let lo = 0, hi = 1; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (faces(mix(A0[n - 1], A0[n], m)) === was) lo = m; else hi = m; } const o = Math.min(.9998, (n - 1 + hi) / N); fr.push({ opacity: was ? 0 : 1, offset: o }, { opacity: now ? 0 : 1, offset: o + .0001 }); was = now; }
        fr.push({ opacity: was ? 0 : 1, offset: 1 }); [fr.map((f) => ({ ...f, opacity: 1 - f.opacity })), fr].forEach((l, j) => { if (l.length > 2) two[j].animate(l, O); else if (!l[0].opacity) two[j].remove(); });
      });
    }
    if (wait && delay) u.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: delay * sp, fill: 'backwards' });
    const f = { el, u, top, key: keyOf(el), at: () => { const r = body.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: to.w, h: to.h, rot: 0, z: 1 }; },
      end: () => { if (!live.delete(f)) return; top.remove(); if (f.el && !gone) f.el.style.visibility = ''; if (done) done(f.el); } };
    if (el) el.style.visibility = 'hidden'; live.add(f); main.finished.then(f.end, f.end); A.anim(delay + T); return f;
  }
  const strips = (P, px) => P.bend > .2 ? clamp(Math.round(px / 18), 3, 6) : 1;
  // 手の通り道は、少しふくらむ(右利きの人の弧。向かいの人は反対)
  const way = (f, to) => { const dx = f.x - to.x, dy = f.y - to.y, L = Math.hypot(dx, dy); return { dx, dy, L, px: L ? dy / L : 0, py: L ? -dx / L : 0 }; };
  const start = (el, from, to) => { const c = el.dataset && el.dataset.cc, l = c && lost.get(c), f = l || poseOf(from); return { ...f, s: f.w ? f.w / to.w : .9, k: f.w && f.h ? f.h * to.w / (f.w * to.h) : 1, rot: f.rot || 0, born: !l && !f.w && !f.clip && !f.far, clip: l ? null : f.clip }; };   // k = 縦横の比の違い(手札と場で札の形が違う時)

  // 出す札の紙の曲がり: 持ち上げる時は縁が立ち、運ぶ間はしなり、置く時は先の縁から触れて寝る。roll = 途中で表に返す向き
  function laidA(t, v, lead, roll, B) {
    const u = lead > 0 ? v : 1 - v;   // u = 0 持っている縁 → 1 先の縁
    let an = 15 * hump(t, 0, .24, .56) - 14 * hump(t, .46, .8, 1) + B * ((2 * u - 1) * (13 * hump(t, .3, .56, .82) - 15 * hump(t, 0, .13, .4)) + (1 - 2 * u) * 13 * hump(t, .72, .88, 1));
    an *= lead; if (roll) an += roll * 180 * (1 - ease((t - .12 - .12 * B * u) / .5)); return an;
  }
  // ---------------------------------------------------------------- 場へ出す: 持ち上げる → 運ぶ → 先の縁から触れる → 手を離して、ぺたんと寝る
  function play(el, from, A, o = {}) {
    if (!el || !from || A.reduce) return 0;
    const P = paperOf(A, o), to = DESK.pose(el), f = start(el, from, to), { dx, dy, L, px, py } = way(f, to), h = to.h, id = seedOf(el), held = !!o.held;
    const axis = o.axis || (Math.abs(dy) >= Math.abs(dx) * .7 ? 'x' : 'y'), lead = axis === 'x' ? (dy < 0 ? 1 : -1) : (dx < 0 ? 1 : -1), roll = o.back ? (o.roll || lead) : 0;
    const T = Math.max(o.ms || (held ? 170 : 215) + Math.sqrt(L / h) * (held ? 60 : 84), 120) * (o.ms ? 1 : P.pace), H = (o.lift ?? P.lift) * h, B = P.bend, arc = L * .05 * (held ? 0 : 1) * (1 + .5 * rnd(id, 5)), wr = 3.6 * rnd(id, 6), r0 = near(f.rot - to.rot, P.same && !!o.back);
    const q = (t) => {
      const p = hand(Math.pow(clamp(t / .9, 0, 1), held ? .7 : .88)), b = Math.sin(Math.PI * p) * arc, up = held ? 1 : ease(t / .28), dn = 1 - Math.pow(clamp((t - (held ? .1 : .4)) / (held ? .72 : .45), 0, 1), P.drop);
      return { x: dx * (1 - p) + px * b, y: dy * (1 - p) + py * b, z: H * up * dn, s: mix(f.s, 1, p), k: mix(f.k, 1, p), r: to.rot + r0 * (1 - ease(t / .72)) + wr * hump(t, 0, .4, .86),
        a: (v) => laidA(t, v, lead, roll, B) };
    };
    act(el, to, A, { q, T, born: f.born, clip: o.clip || f.clip, delay: o.delay || 0, front: look(el), back: o.back ? look(o.back) : null, axis, cut: o.cut || strips(P, axis === 'x' ? h : to.w), nat: natOf(el, to), done: o.done });
    return (o.delay || 0) + T * .86;
  }
  // ---------------------------------------------------------------- まとめて出す: 何枚かを手の中で小さな扇にそろえ、1 つの束のまま運んで一度に置き、指で横へ開く
  // els = 着いた所の札(左から)・from = それぞれの前の置かれ方。o.slam = 高く上げて、たたきつけるように置く
  function lay(els, from, A, o = {}) {
    const n = els.length; if (!n || A.reduce) return 0; if (n === 1) return play(els[0], from[0], A, o);
    const P = paperOf(A, o), to = els.map((e) => DESK.pose(e)), f = els.map((e, i) => start(e, from[i], to[i])), held = !!o.held, mid = (l) => ({ x: l.reduce((a, q) => a + q.x, 0) / n, y: l.reduce((a, q) => a + q.y, 0) / n });
    const M = mid(to), F = mid(f), R = to[0].rot, { w, h } = to[0], dx = F.x - M.x, dy = F.y - M.y, L = Math.hypot(dx, dy), px = L ? dy / L : 0, py = L ? -dx / L : 0, half = P.same && !!o.back, id = seedOf(els[0]);
    const turn = (x, y, r) => { const c = Math.cos(r * RAD), s = Math.sin(r * RAD); return [x * c - y * s, x * s + y * c]; }, off = to.map((p) => turn(p.x - M.x, p.y - M.y, -R)), rs = f.map((p) => near(p.rot - R, half)), r0 = rs.reduce((a, b) => a + b, 0) / n;
    const axis = o.axis || (Math.abs(dy) >= Math.abs(dx) * .7 ? 'x' : 'y'), lead = axis === 'x' ? (dy < 0 ? 1 : -1) : (dx < 0 ? 1 : -1), roll = o.back ? (o.roll || lead) : 0, fan = axis === 'x' && dy < 0 ? -1 : 1, gap = Math.min(Math.abs(off[1][0] - off[0][0]), w * .3);
    const T = (o.ms || (held ? 190 : 250) + Math.sqrt(L / h) * (held ? 62 : 88) + (o.slam ? 90 : 0)) * (o.ms ? 1 : P.pace), H = (o.lift ?? P.lift * (o.slam ? 1.9 : 1.12)) * h, B = P.bend, arc = L * .05 * (held ? 0 : 1) * (1 + .5 * rnd(id, 5)), wr = 3 * rnd(id, 6), drop = o.slam ? 2.6 : P.drop, cut = o.cut || Math.min(n > 2 ? 3 : 4, strips(P, axis === 'x' ? h : w));
    const us = els.map((el, i) => {
      const k = i - (n - 1) / 2, q = (t) => {
        const p = hand(Math.pow(clamp(t / .86, 0, 1), held ? .7 : .88)), b = Math.sin(Math.PI * p) * arc, g = ease(t / (held ? .16 : .3)), sp = ease((t - .74) / .22), up = held ? 1 : ease(t / .26), dn = 1 - Math.pow(clamp((t - (held ? .1 : .38)) / (held ? .68 : .42), 0, 1), drop), c = axis === 'y' && roll ? Math.cos(Math.PI * (1 - ease((t - .12 - .06 * B) / .5))) : 1;
        const r = r0 * (1 - ease(t / .72)) + wr * hump(t, 0, .4, .84), [X, Y] = turn(mix(k * gap, off[i][0], sp) * c, mix(k * k * w * .014 * fan, off[i][1], sp), R + r);
        return { x: M.x + dx * (1 - p) + px * b + mix(f[i].x - F.x, X, g) - to[i].x, y: M.y + dy * (1 - p) + py * b + mix(f[i].y - F.y, Y, g) - to[i].y, z: H * up * dn + (1 - Math.abs(c)) * Math.abs(k) * gap * .5, s: mix(f[i].s, 1, p), k: mix(f[i].k, 1, p), r: R + mix(rs[i], r + k * 4.2 * fan * (1 - sp) * c, g), a: (v) => laidA(t, v, lead, roll, B) };
      };
      return act(el, to[i], A, { q, T, born: f[i].born, clip: o.clip || f[i].clip, delay: o.delay || 0, front: look(el), back: o.back ? look(o.back) : null, axis, cut, nat: natOf(el, to[i]), N: 16, done: o.done && !i ? o.done : null });
    });
    // 裏を見せている間は、重なりの順が逆になる(束ごと返るため)。真横を向いた時に入れ替える
    if (roll) { us.forEach((u, i) => u && (u.top.style.zIndex = n - i)); A.later((o.delay || 0) + T * (.12 + .06 * B + .25), () => us.forEach((u, i) => u && (u.top.style.zIndex = i + 1))); }
    return (o.delay || 0) + T * .8;
  }
  // ---------------------------------------------------------------- 人から人へ渡す: 何枚かをそろえ、裏のまま机の上を押して滑らせ、着いたら手札へ入れる
  // list = [{ el: 着いた所の札(無ければ null), to: 着く置かれ方(el があれば省く), from: 前の置かれ方, html: 着いた時の見た目, was: 渡す前の見た目(自分の札は表。渡す前に伏せる) }]
  function pass(list, A, o = {}) {
    if (A.reduce) return 0; let end = 0; const P = paperOf(A, o), n = list.length;
    list.forEach((it, i) => {
      const to = it.el ? DESK.pose(it.el) : poseOf(it.to), f = poseOf(it.from); if (!to.w) to.w = f.w || 40, to.h = f.h && f.w ? f.h * to.w / f.w : to.w * 1.4; if (!f.w) f.w = to.w, f.h = to.h;
      const dx = f.x - to.x, dy = f.y - to.y, L = Math.hypot(dx, dy), h = to.h, k = i - (n - 1) / 2, T = (o.ms || 330 + Math.sqrt(L / h) * 78) * P.pace, at = (o.delay || 0) + i * 55, r0 = near((f.rot || 0) - (to.rot || 0), P.same), front = look(it.html || it.el), was = it.was ? look(it.was) : null, down = was && was !== front ? 1 : 0, W = Math.max(f.w, to.w), nx = L ? -dy / L : 1, ny = L ? dx / L : 0, c1 = it.from.clip, c2 = it.to && it.to.clip;
      const clip = c1 && c2 ? [Math.max(c1[0], c2[0]), Math.max(c1[1], c2[1]), Math.min(c1[2], c2[2]), Math.min(c1[3], c2[3])] : c1 || c2 || null, up = (down ? .3 : .12) * h;
      const q = (t) => { const p = hand(Math.pow(clamp((t - (down ? .16 : 0)) / (down ? .84 : 1), 0, 1), .86)), m = Math.sin(Math.PI * p) * k * W * .2; return { x: dx * (1 - p) + nx * m, y: dy * (1 - p) + ny * m, z: up * hump(t, 0, .2, .62) + .1 * h * hump(t, .72, .88, 1), s: mix(f.w / to.w, 1, p), r: (to.rot || 0) + r0 * (1 - ease(t / .8)) + k * 3 * Math.sin(Math.PI * p), a: down ? () => 180 * (1 - ease((t - .03) / .34)) : null }; };
      act(it.el || null, to, A, { q, T, delay: at, front, back: down ? was : null, axis: 'x', cut: 1, nat: it.el ? natOf(it.el, to) : { w: to.w, h: to.h }, clip, wait: !was && !o.stay && (!!o.delay || i > 0), done: o.done && !i ? o.done : null }); end = Math.max(end, at + T * .93);
    });
    return end;
  }
  // ---------------------------------------------------------------- 場を流す: 場の札を両側から寄せてそろえ、束ごと裏返して、捨て札の山の上へ置く
  // list = [{ r: 前の置かれ方, html }](下の札から)・to = 山のいちばん上の置かれ方
  function clear(list, to, A, o = {}) {
    const it = list.filter((e) => e && e.r); if (!it.length || !to || A.reduce) return 0;
    const P = paperOf(A, o), D = poseOf(to), n = it.length, top = it[n - 1].r, l3 = it.slice(-4), C = { x: l3.reduce((a, e) => a + e.r.x, 0) / l3.length, y: l3.reduce((a, e) => a + e.r.y, 0) / l3.length }, d = o.delay || 0, T1 = 190 * P.pace, L = Math.hypot(C.x - D.x, C.y - D.y), T2 = (250 + Math.sqrt(L / D.h) * 92) * P.pace, dy = C.y - D.y, dx = C.x - D.x, H = D.h * .5, th = Math.max(1.4, thickOf(P, n, D.w) * 1.6), rc = near(-D.rot, P.same);
    // 1) 寄せてそろえる
    it.forEach((e, k) => { const r1 = rnd(k, 3) * 3; act(null, e.r, A, { plain: true, T: T1, delay: d, front: e.html, N: 8, q: (t) => { const p = hand(Math.pow(t, .8)); return { x: (C.x - e.r.x) * p, y: (C.y - e.r.y) * p, z: 0, r: mix(e.r.rot, r1, p) }; } }); });
    // 2) 束を起こして裏返しながら運ぶ
    act(null, D, A, { T: T2, delay: d + T1 - 8, wait: true, thick: th, front: it[n - 1].html, back: look(o.back || 'pc'), axis: 'x', cut: 1, nat: { w: D.w, h: D.h }, N: 18, done: o.done,
      q: (t) => { const p = hand(Math.pow(clamp((t - .06) / .9, 0, 1), .95)), a = ease((t - .04) / .6); return { x: dx * (1 - p), y: dy * (1 - p), z: H * ease(t / .36) * (1 - Math.pow(clamp((t - .5) / .46, 0, 1), 1.7)), s: mix(top.w / D.w, 1, p), r: D.rot + rc * (1 - ease((t - .1) / .7)), a: () => 180 * a }; } });
    return d + T1 + T2 * .94;
  }
  // ---------------------------------------------------------------- 配る: 山から指ではじき、低く飛んで机に触れ、こすれて止まる。着く前に回りも止まる
  function toss(el, from, A, o = {}) {
    if (!el || !from || A.reduce) return 0;
    const P = paperOf(A, o), to = DESK.pose(el), f = start(el, from, to), { dx, dy, L } = way(f, to), h = to.h, T0 = (o.ms || (185 + Math.sqrt(L / h) * 64) * P.pace), T2 = o.back ? 330 * P.pace : 0, T = T0 + T2, k = T0 / T, B = P.bend, dir = o.dir || 1;
    const spin = (o.spin ?? P.spin) * (dx > 0 ? 1 : -1), r0 = near(f.rot - to.rot, P.same) + (P.same || Math.abs(spin) < 90 ? spin : 0);
    const q = (t) => { const a = Math.min(1, t / k), p = skid(a), w = o.back ? clamp((t - k) / (1 - k), 0, 1) : 1; return { x: dx * (1 - p), y: dy * (1 - p), z: h * .1 * (1 - Math.pow(Math.min(1, a / .42), 2)), s: mix(f.s, 1, p), k: mix(f.k, 1, p), r: to.rot + r0 * (1 - p), a: (v) => o.back ? turnA(w, v, dir, B) : 0 }; };
    act(el, to, A, { q, T, delay: o.delay || 0, front: look(el), back: o.back ? look(o.back) : null, axis: 'y', cut: o.back ? o.cut || strips(P, to.w) : 1, nat: natOf(el, to), N: o.back ? 16 : 12, wait: o.wait, done: o.done });
    return (o.delay || 0) + T0 * .42;
  }
  // 滑って止まる進み: 42% までは同じ速さ、机に触れてからは、こすれて一定の割合で遅くなる
  const skid = (t) => { const a = .42, v = 2 / (1 + a); return t <= 0 ? 0 : t >= 1 ? 1 : t < a ? v * t : v * (a + (t - a) - (t - a) * (t - a) / (2 * (1 - a))); };
  // ---------------------------------------------------------------- めくる: 縁を指で起こす → 反対の縁を机に付けたまま返す → 置いた縁を押さえると、ふくらみが抜ける
  function turnA(t, v, dir, B) { const u = dir > 0 ? v : 1 - v, an = -180 + 180 * ease((t - .02 - .15 * B * u) / .7) + 12 * B * hump(t, .68, .86, 1) * (1 - 2 * u); return dir > 0 ? an : -an; }
  function flip(el, before, A, o = {}) {
    if (!el || A.reduce) return 0;
    const P = paperOf(A, o), to = DESK.pose(el), T = o.ms || 390 * P.pace, H = (o.lift ?? .07) * to.h, dir = o.dir || 1, ax = o.axis || 'y';
    act(el, to, A, { q: (t) => ({ x: 0, y: 0, z: H * hump(t, .08, .42, .8), r: to.rot, a: (v) => turnA(t, v, dir, P.bend) }), T, delay: o.delay || 0, front: look(el), back: look(before), axis: ax, cut: o.cut || strips(P, ax === 'x' ? to.h : to.w), nat: natOf(el, to), N: 14, done: o.done });
    return (o.delay || 0) + T * .84;
  }
  // ---------------------------------------------------------------- 山から引く: 手前の縁を起こし、顔を自分へ向けながら引き寄せて、手札の間へ上から差し込む
  function draw(el, deck, A, o = {}) {
    if (!el || !deck || A.reduce) return 0;
    if (!o.back) return play(el, deck, A, { lift: .3, ...o });
    const P = paperOf(A, o), to = DESK.pose(el), f = start(el, deck, to), { dx, dy, L, px, py } = way(f, to), h = to.h, B = P.bend, T = o.ms || (240 + Math.sqrt(L / h) * 90) * P.pace, H = (o.lift ?? P.lift * 1.15) * h, arc = L * .05, r0 = near(f.rot - to.rot, P.same);
    const q = (t) => { const p = .05 * ease(t / .2) + .95 * hand(Math.pow(clamp((t - .06) / .92, 0, 1), .92)), b = Math.sin(Math.PI * p) * arc; return { x: dx * (1 - p) + px * b, y: dy * (1 - p) + py * b, z: H * ease((t - .06) / .34) * (1 - ease((t - .52) / .46)), s: mix(f.s, 1, p), k: mix(f.k, 1, p), r: to.rot + r0 * (1 - ease(t / .7)), a: (v) => -180 + 180 * ease((t - .04 - .14 * B * v) / .58) + 10 * B * hump(t, .5, .72, 1) * (1 - 2 * v) }; };
    act(el, to, A, { q, T, born: f.born, clip: o.clip || f.clip, delay: o.delay || 0, front: look(el), back: look(o.back), axis: 'x', cut: o.cut || strips(P, h), nat: natOf(el, to), N: 14, wait: o.wait, done: o.done });
    return (o.delay || 0) + T * .92;
  }
  // ---------------------------------------------------------------- 集める: 持ち主の手が、遠い札から順にすくいながら寄って来て、束のまま持って行く
  function collect(list, to, A, o = {}) {
    const P = paperOf(A, o), D = poseOf(to), it = list.filter(Boolean).map((e) => { const el = e instanceof Element ? e : null, p = el ? DESK.pose(el) : poseOf(e.r); return { el, p, html: look(el || e.html), nat: natOf(el, p), d: Math.hypot(p.x - D.x, p.y - D.y) }; }); if (!it.length || A.reduce) return 0;
    const n = it.length, far = it.reduce((a, b) => (b.d > a.d ? b : a)), L = far.d || 1, T = o.ms || (230 + 20 * Math.min(8, n) + Math.sqrt(L / far.p.h) * 62) * P.pace, ux = (D.x - far.p.x) / L, uy = (D.y - far.p.y) / L, at = (t) => hand(Math.pow(t, o.slow ? 1.35 : 1.15));
    // pick: 離れて置いてある札を、list の順に 1 枚ずつ拾って行く。手の札を次の札の上に重ね、そろえて一緒に持ち上げる
    if (o.pick) {
      const pt = [...it.map((e) => e.p), D], t = [60 * P.pace]; for (let i = 0; i < n; i++) t.push(t[i] + ((i < n - 1 ? 120 : 150) + Math.sqrt(Math.hypot(pt[i + 1].x - pt[i].x, pt[i + 1].y - pt[i].y) / it[0].p.h) * 66) * P.pace);
      const T = t[n], H = (o.lift ?? .2) * it[0].p.h, VP = .5, off = o.fade || o.leave, VE = off ? .9 : 0, r1 = (k) => (D.rot || 0) + rnd(k, 3) * 4 * P.mess;
      const where = (ms) => { let i = 0; while (i < n - 1 && ms >= t[i + 1]) i++; const u = clamp((ms - t[i]) / (t[i + 1] - t[i]), 0, 1), v0 = i ? VP : 0, v1 = i < n - 1 ? VP : VE, p = (v0 + v1 - 2) * u * u * u + (3 - 2 * v0 - v1) * u * u + v0 * u; return { i, u, x: mix(pt[i].x, pt[i + 1].x, p), y: mix(pt[i].y, pt[i + 1].y, p), z: ms < t[0] ? 0 : H * ease(u / .34) * (i === n - 1 && off ? 1 : 1 - ease((u - .62) / .36)) }; };
      it.map((e, k) => [e, k]).reverse().forEach(([e, k]) => { const s1 = D.w ? D.w / e.p.w : o.small ?? 1, ox = (k - (n - 1) / 2) * e.p.w * (o.spread ?? .04), oy = -(n - 1 - k) * e.p.h * .012;
        act(e.el, e.p, A, { plain: o.plain, clip: o.clip, gone: true, N: 20, T, delay: o.delay || 0, front: e.html, nat: e.nat, done: o.done && !k ? o.done : null,
          q: (q) => { const ms = q * T, c = where(ms); if (ms < t[k]) return { x: 0, y: 0, z: 0, r: e.p.rot, o: 1 }; const g = ease((ms - t[k]) / (90 * P.pace)), l = c.i === n - 1 ? c.u : 0; return { x: c.x - e.p.x + ox * g, y: c.y - e.p.y + oy * g, z: c.z, s: mix(1, s1, ease(l)), r: e.p.rot + near(r1(k) - e.p.rot, P.same) * g, o: !o.fade ? 1 : k ? (l < .66 ? 1 : 0) : 1 - ease((l - .7) / .3) }; } }); });
      if (o.sfx) t.slice(1, n).forEach((x) => A.sfx('CARD', (o.delay || 0) + x, { volume: o.sfx })); return (o.delay || 0) + T * (o.fade ? .94 : o.leave ? 1 : .98);
    }
    const order = [...it].sort((a, b) => a.d - b.d); // 上に重なるのは、先にすくった遠い札
    order.forEach((e, k) => {
      const go = clamp(((e.p.x - far.p.x) * ux + (e.p.y - far.p.y) * uy) / L, 0, .92); let t0 = 0; while (at(t0) < go && t0 < .8) t0 += .02;
      const s1 = D.w ? D.w / e.p.w : o.small ?? 1, ox = (k - (n - 1) / 2) * e.p.w * (o.spread ?? .05), jr = rnd(k, 3) * 4 * P.mess, H = (o.lift ?? .12) * e.p.h, r1 = (D.rot || 0) + jr;
      const bk = o.back && look(o.back) !== e.html ? look(o.back) : null;
      act(e.el, e.p, A, { plain: !bk, back: bk, clip: o.clip, gone: true, N: 16, T, delay: o.delay || 0, front: e.html, nat: e.nat, done: o.done && k === n - 1 ? o.done : null,
        q: (t) => { const m = ease((t - t0) / .3), c = at(t), X = far.p.x + (D.x - far.p.x) * c + ox, Y = far.p.y + (D.y - far.p.y) * c; return { x: (X - e.p.x) * m, y: (Y - e.p.y) * m, z: H * ease((t - t0) / .3) * (1 - ease((t - .74) / .24)), s: mix(1, s1, ease((c - .3) / .7)), r: e.p.rot + near(r1 - e.p.rot, P.same) * m, o: o.fade ? 1 - ease((t - .8) / .2) : undefined, a: bk ? () => -180 * ease((t - t0 - .04) / .5) : null }; } });
    });
    return (o.delay || 0) + T * .94;
  }
  // ---------------------------------------------------------------- 手札を詰める・並べ替える: 空いた所の隣から順に、指で寄せる。順番が変わる札は、抜いて上を通す
  function tidy(jobs, A, o = {}) {
    if (A.reduce || !jobs.length) return 0;
    const ms = o.ms || 210, l = jobs.map(([el, from, snap]) => ({ el, from, snap: snap || DESK.measure(el) })).filter((j) => j.from), by = [...l].sort((a, b) => a.snap.to.x - b.snap.to.x), was = [...l].sort((a, b) => a.from.x - b.from.x); let end = 0;
    const gaps = o.gap != null ? [].concat(o.gap) : null, W = by.length ? by[0].snap.to.w : 1;
    by.forEach((j, k) => {
      const mv = Math.hypot(j.from.x - j.snap.to.x, j.from.y - j.snap.to.y), cross = Math.abs(was.indexOf(j) - k), jump = mv > W * 1.3 && cross > 1 && cross >= by.length * .25 - 1;
      const g = gaps ? Math.min(...gaps.map((x) => Math.abs(j.snap.to.x - x))) / W : 0, d = Math.min(90, g * 13);
      end = Math.max(end, slip(j.el, j.from, A, { ms: jump ? ms * 1.35 : ms, delay: (o.delay || 0) + d, hop: jump ? .28 : 0, z: jump ? 8 : 0, snap: j.snap }));
    });
    return end;
  }
  // 札 el を、前の置かれ方 from から今の所へずらす(その要素のまま動かす)
  function slip(el, from, A, { ms = 210, delay = 0, hop = 0, z = 0, snap = null } = {}) {
    if (!el || !from || A.reduce) return 0;
    const sn = snap || DESK.measure(el), { to } = sn, dr = near((from.rot || 0) - to.rot), put = DESK.placer(sn), fr = [], n = hop ? 14 : 10; if (Math.hypot(from.x - to.x, from.y - to.y) < 1 && Math.abs(dr) < .6 && Math.abs((from.w || to.w) - to.w) < 1) return 0;
    for (let i = 0; i <= n; i++) { const t = i / n, p = hand(Math.pow(t, .66)); fr.push({ transform: put(mix(from.x, to.x, p), mix(from.y, to.y, p) - hop * to.h * Math.sin(Math.PI * p), to.rot + dr * (1 - p), mix(from.w || to.w, to.w, p)) }); }
    const a = el.animate(fr, { id: 'slip', duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' }); if (z) { const zi = el.style.zIndex, back = () => { el.style.zIndex = zi; }; el.style.zIndex = z; a.finished.then(back, back); }
    A.anim(delay + ms); return delay + ms;
  }
  // ---------------------------------------------------------------- 束と、切る動き
  // 札の束の絵: いちばん上の札と、紙が重なった側面(H = 厚み px)
  const pack = (html, w, h, H) => `<div class="fly-side" style="height:${f2(H + w * .07)}px"></div><div class="fly-card plain packtop" style="transform:translateY(${f2(-H)}px)"><div class="fly-in" style="width:${f2(w)}px;height:${f2(h)}px;--cw:${f2(w)}px;--w:${f2(w)}px">${html}</div></div>`;
  const thickOf = (P, n, w) => Math.min(w * .26, n * P.thick * w * .9 + 1);
  // at = 山の置かれ方 { x, y, w, h }・host = 置く先(省くと盤の上の層)・times = 切る回数・sound(名前, 音量) を渡すと、札が当たる時に鳴らす。終わる時刻を返す
  // hindu = 家で切る時の切り方(下の束を手前へ抜き、上の数枚ずつを手のひらに残していく)・riffle = 店の親の切り方(2 つに分け、縁を起こして交互に落とす)
  function shuffle(at, A, { back = 'pc', delay = 0, count: many = 52, host = null, paper: pp = null, times = 0, sound = null, done = null, wait = false } = {}) {
    if (A.reduce) return 0;
    const P = paperOf(A, { paper: pp }), hr = host && host.getBoundingClientRect(), k = host ? { el: host, x: hr.left, y: hr.top, z: hr.width / (host.offsetWidth || 1) || 1 } : sky(); if (!k) return 0;
    const w = at.w / k.z, h = at.h / k.z, box = document.createElement('div'), html = look(back), sp = A.speed, H = thickOf(P, many, w); let T = 0;
    box.className = 'fly-unit fly-shuffle'; box.style.cssText = `left:${f2((at.x - k.x) / k.z - w / 2)}px;top:${f2((at.y - k.y) / k.z - h / 2)}px;width:${f2(w)}px;height:${f2(h)}px`;
    const run = (e, fr) => e.animate(fr, { duration: T * sp, delay: delay * sp, fill: 'both' }), hit = (t, n, v) => sound && A.later(delay + t, () => { if (box.isConnected) sound(n, v); });
    if (P.cut === 'riffle') {
      const M = 16, n = times || 1, c = 720, t1 = 130, t2 = 520, d = H / M; T = c * n + 40; box.innerHTML = Array.from({ length: M }, (_, i) => `<div class="fly-card" style="transform-origin:${i % 2 ? 100 : 0}% 50%">${pack(html, w, h, d)}</div>`).join(''); k.el.append(box);
      [...box.children].forEach((e, i) => {
        const L = i % 2 ? 1 : -1, y = -d * i, fr = [], tf = (x, a) => `translate(${f2(x)}px,${f2(y)}px) skewY(${f2(Math.atan(CAM * 1.25 * Math.tan(a * RAD)) / RAD * L)}deg) scaleX(${Math.cos(a * RAD).toFixed(4)})`;
        for (let r = 0; r < n; r++) {
          const s = r * c, q = Math.pow(i / (M - 1), .95), fall = t1 + 20 + (t2 - t1 - 80) * q, x = L * w * .43, at = (t) => (s + t) / T, a0 = 24;
          fr.push({ transform: tf(0, 0), offset: at(0), easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: tf(x, a0), offset: at(t1) }, { transform: tf(x, a0 - 13 * q), offset: at(fall), easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: tf(x * .97, 0), offset: at(fall + 55) }, { transform: tf(x * .97, 0), offset: at(t2), easing: 'cubic-bezier(.45,0,.3,1)' }, { transform: tf(0, 0), offset: at(t2 + 140) });
        }
        fr.push({ transform: tf(0, 0), offset: 1 }); run(e, fr);
      });
    } else {
      // 手のひらの束(0〜j-1)の上に、j 番目が残り、その下から残り(j+1〜)を抜いて、また上へ重ねる。重なりの順は translateZ で付ける
      const M = (times || 5) + 1, c = P.bend ? 190 : 165, d = H / M; T = c * (M - 1) + 150; box.innerHTML = Array.from({ length: M }, () => `<div class="fly-card">${pack(html, w, h, d)}</div>`).join(''); k.el.append(box);
      [...box.children].forEach((e, i) => {
        const jx = w * .035 * rnd(i, 2), jr = 2.2 * rnd(i, 3), tf = (x, y, lv, r = 0) => `translate3d(${f2(x)}px,${f2(y - lv * d)}px,${f2(lv)}px) rotate(${f2(r)}deg)`, fr = [];
        for (let j = 0; j < Math.min(i, M - 1); j++) { const s = j * c, lv = j + M - 1 - i; fr.push({ transform: tf(0, 0, lv), offset: s / T, easing: 'cubic-bezier(.5,0,.6,1)' }, { transform: tf(w * .06, h * .9, lv), offset: (s + c * .47) / T }, { transform: tf(w * .06, h * .9, lv + 1.5), offset: (s + c * .5) / T, easing: 'cubic-bezier(.4,0,.45,1)' }); }
        const s = Math.min(i, M - 2) * c, last = i === M - 1; if (!last) fr.push({ transform: tf(0, 0, M - 1), offset: s / T }, { transform: tf(0, 0, M - 1), offset: (s + c * .2) / T, easing: 'ease-in' }, { transform: tf(jx, 0, i, jr), offset: (s + c * .5) / T }); else fr.push({ transform: tf(0, 0, i), offset: (M - 1) * c / T });
        fr.push({ transform: last ? tf(0, 0, i) : tf(jx, 0, i, jr), offset: ((M - 1) * c + 30) / T, easing: 'cubic-bezier(.4,0,.4,1)' }, { transform: tf(0, 0, i), offset: ((M - 1) * c + 95) / T }, { transform: tf(0, 0, i), offset: 1 }); run(e, fr);
      });
      for (let j = 0; j < M - 1; j++) hit((j + .96) * c, 'CARD', .26 + .03 * j); hit((M - 1) * c + 95, 'CARD', .42);
    }
    if (wait && delay) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: delay * sp, fill: 'backwards' });   // 集めた札が着くまで、束を見せない
    A.anim(delay + T); const end = () => { box.remove(); if (done) done(); }; box.lastElementChild.getAnimations()[0].finished.then(end, end); return delay + T;
  }
  return { arc, svg, gather, route, open, copy, play, lay, pass, clear, toss, draw, flip, collect, tidy, slip, shuffle, pack, thickOf, paper, look, act, adopt, flying, landAll, sky, skid, hand, CAM };
})();
