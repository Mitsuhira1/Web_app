/* カードゲームの卓(見本の大富豪の卓の形: 木の枠の卓・まわりの席・中央の場・下に手札)。
 * 卓と手札の大きさは、札の枚数や操作で変わらない。規則は持たない(手の番号は core が決めたもの)。 */
(() => {
  const SU = ['♠', '♥', '♦', '♣'];
  const RK = (c) => { const r = c % 13 + 2; return r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : r === 14 ? 'A' : String(r); };
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const OCC = ['#E0453A', '#F2B629', '#2E9E5B', '#2F6FD0'], OCN = ['赤', '黄', '緑', '青'];
  // トランプ 1 枚(id: 0〜51、52 = ジョーカー、-1 = 裏)
  function pc(id, cls = '', attr = '') {
    if (id == null || id < 0) return `<span class="pc back ${cls}" ${attr}></span>`;
    if (id === 52) return `<span class="pc joker f ${cls}" data-cc="52" ${attr}><i class="ix">JO<br>KER</i><b>★</b></span>`;
    const s = Math.floor(id / 13), red = s === 1 || s === 2;
    return `<span class="pc f ck${id % 13} cs${s} ${red ? 'r' : ''} ${cls}" data-cc="${id}" ${attr}><i class="ix">${RK(id)}<br>${SU[s]}</i><b>${SU[s]}</b></span>`;
  }
  const face = (game, c, cls = '', attr = '', extra = '') => {
    if (c.back) return game === 'uno' ? `<span class="pc svgc ${cls}" ${attr}>${ohCard('back')}${extra}</span>` : game === 'hanafuda' ? `<span class="pc hback ${cls}" ${attr}>${extra}</span>` : pc(-1, cls, attr);
    if (game === 'uno') return `<span class="pc svgc ${cls}" data-cc="u${Math.floor(c.id / 10)}" ${attr}>${window.CARDFACE(game, c).html}${extra}</span>`;
    if (game === 'hanafuda') return `<span class="pc svgc hana ${cls}" ${attr} title="${esc(c.t)}">${window.HANA(c.id)}${extra}</span>`;
    return pc(c.id, cls, attr);
  };
  // 席の場所(自分は下。ほかの人は番の順に左 → 上 → 右)
  const POS = { 1: [[50, 14]], 2: [[17, 28], [83, 28]], 3: [[12, 50], [50, 14], [88, 50]], 4: [[9, 56], [28, 12], [72, 12], [91, 56]], 5: [[8, 60], [19, 19], [50, 9], [81, 19], [92, 60]] };
  const POS_TOP = { 1: [[50, 9]], 2: [[30, 9], [70, 9]], 3: [[20, 9], [50, 9], [80, 9]], 4: [[14, 9], [38, 9], [62, 9], [86, 9]], 5: [[10, 9], [30, 9], [50, 9], [70, 9], [90, 9]] };
  // スマホの新しい形(js/mob-play.js): 名前・枚数は卓の外の札に出すので、卓の中には名札を置かない(css/mob-play.css)。mb = その形で描いている
  const mb = (A) => !!(A.mob && A.mob.auto);
  const PNAME = { 1: ['t'], 2: ['l', 'r'], 3: ['l', 't', 'r'], 4: ['l', 'tl', 'tr', 'r'], 5: ['l', 'tl', 't', 'tr', 'r'] };
  // 札を飛ばす元・先になる、その人の席(スマホの新しい形では卓の外の札)
  const seatEl = (root, seat) => document.querySelector(`.mp-pl[data-mpseat="${seat}"]`) || root.querySelector(`.tseat[data-seat="${seat}"]`);
  const cnt = (A, n) => mb(A) ? `<span class="num mp-cnt"><i></i>${n}</span>` : `<span class="num">${n}</span>`;
  const dlr = (A) => `<i class="dlr" title="ディーラー">${mb(A) ? 'D' : 'ディーラー'}</i>`;
  function seatsOf(A, total, me, top) {
    const others = []; for (let k = 1; k < total; k++) others.push((me + k) % total);
    const pos = (top ? POS_TOP : POS)[others.length] || [];
    return others.map((seat, i) => ({ seat, x: pos[i][0], y: pos[i][1], p: (PNAME[others.length] || [])[i] || '' }));
  }
  // 相手の手札: 裏の札を扇に持っている(枚数が多い時は 13 枚分まで。枚数は名札に出ている)。d = 卓のどちら側の人か
  const fan = (A, s, n, back = pc(-1)) => { if (mb(A) || !n) return ''; const m = Math.min(13, n), d = s.x < 24 ? 'l' : s.x > 76 ? 'r' : 't'; return `<span class="fan ${d}" data-fan="${s.seat}">${Array.from({ length: m }, (_, i) => back.replace('class="pc', `style="--a:${((i - (m - 1) / 2) * Math.min(7, 58 / m)).toFixed(1)}deg" class="pc`)).join('')}</span>`; };
  const seatHtml = (A, s, o = {}) => `<div class="tseat ${mb(A) ? 'ms-' + (s.p || 'me') : s.x < 24 ? 'sd-l' : s.x > 76 ? 'sd-r' : 'sd-t'} ${(o.turn ?? (A.view.toMove === s.seat && !A.view.outcome)) ? 'turn' : ''} ${o.dim ? 'dim' : ''}" data-seat="${s.seat}" ${o.count != null ? `data-n="${o.deal ?? o.count}"` : ''} style="left:${s.x}%;top:${s.y}%">${o.fan || ''}
    <div class="tplate"><span class="face">${esc(A.name(s.seat)[0])}</span><span class="tn">${esc(A.name(s.seat))}</span>${o.count != null ? `<span class="left"><i></i><b class="num">${o.count}</b></span>` : ''}</div>
    ${o.note ? `<small class="tnote ${o.noteCls || ''}">${esc(o.note)}</small>` : ''}${o.extra || ''}</div>`;
  const chip = (n, cls = '') => `<span class="chips ${cls}"><i></i><b class="num">${n}</b></span>`;
  const prev = {};   // 前に描いた時の札(新しく出た札だけ動かす)
  const fresh = (A, key, ids) => { const k = A.handle + ':' + key, old = prev[k]; prev[k] = ids.slice(); return old ? ids.filter((x) => !old.includes(x)) : []; };
  const strip = (b, A) => A.strip(b.scores.map((s, i) => `<div class="pl${s.turn ? ' turn' : ''}">${i === A.mySeat && A.face ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${esc(s.v)}</span></span></div>`).join(''));
  const zoneOf = (b, re) => b.zones.find((z) => re.test(z.label)) || { cards: [] };
  const handRow = (cards, html, cls = '') => `<div class="hand2 ${cls}" style="--n:${Math.max(1, cards.length)}">${html}</div>`;
  // 名札が卓の木のふちに乗らないように、席を卓の布の中へ寄せる(名札・手札・掛け金の行の数で高さが変わるので、描いた後に測る)
  function fitSeats() {
    const felt = document.querySelector('#boardwrap .tw .feltin'), F = felt && felt.getBoundingClientRect(); if (!F || F.width < 60) return;
    const R = Math.min(parseFloat(getComputedStyle(felt).borderTopLeftRadius) || 0, F.width / 2, F.height / 2) * (F.width / felt.offsetWidth || 1), pad = Math.max(4, F.height * .014);
    const seats = [...felt.querySelectorAll('.tseat')].map((e) => ({ e, x: parseFloat(e.style.left), y: parseFloat(e.style.top), rs: [...e.children].filter((c) => !c.matches('.fan')).map((c) => c.getBoundingClientRect()).filter((r) => r.width) }));
    // 角の丸い所では、その高さで布がどこまであるか
    const inset = (d) => d >= R ? 0 : R - Math.sqrt(Math.max(0, R * R - (R - d) * (R - d)));
    for (const s of seats) {
      if (!s.rs.length) continue; const top = Math.min(...s.rs.map((r) => r.top)) - F.top, bot = F.bottom - Math.max(...s.rs.map((r) => r.bottom)); let dy = top < pad ? pad - top : bot < pad ? bot - pad : 0, l = 0, r = 0;
      if (s.x > 24 && s.x < 76) for (let k = 0; k < 40 && s.rs.some((q) => { const d = Math.min(q.top + dy - F.top, F.bottom - q.bottom - dy), i = inset(Math.max(0, d)) + pad; return q.left - F.left < i || F.right - q.right < i; }); k++) dy += s.y < 50 ? 2 : -2;
      for (const q of s.rs) { const d = Math.min(q.top + dy - F.top, F.bottom - q.bottom - dy), i = inset(Math.max(0, d)) + pad; l = Math.max(l, i - (q.left - F.left)); r = Math.max(r, i - (F.right - q.right)); }
      const dx = l > 0 ? l : r > 0 ? -r : 0; if (dx) s.e.style.left = (s.x + dx / F.width * 100).toFixed(2) + '%'; if (dy) s.e.style.top = (s.y + dy / F.height * 100).toFixed(2) + '%';
    }
  }
  const wrap = (cls, table, hand) => (queueMicrotask(() => { fitSeats(); if (window.DESK && lastA) DESK.settle(document.getElementById('boardwrap'), lastA); }), `<div class="tw ${cls} ${hand == null ? 'nohand' : ''}"><div class="table"><div class="feltin">${table}</div></div>${hand == null ? '' : hand}</div>`);
  // 今の盤にある札の場所と絵(描き直す前に呼ぶ)
  const nowAt = (A, sel) => document.querySelector('#boardwrap .tw') && prev.at === A.handle ? [...document.querySelectorAll('#boardwrap ' + sel)].map((e) => ({ id: e.dataset.fc ?? e.dataset.cid, r: e.getBoundingClientRect(), html: e.outerHTML.replace(/ (new|tap|can|on|no)(?=[ "])/g, '').replace(/ data-[a-z]+="[^"]*"/g, '') })) : (prev.at = A.handle, []);
  // 場から無くなる札: under = 次の札が上に重なるまで残す。そうでなければ、まとめて場の外へ流す
  function sweep(A, gone, under) {
    const wr = document.getElementById('boardwrap'), tb = wr && wr.querySelector('.tw .table'); if (!gone.length || !tb || A.reduce) return;
    // 上に新しい札が乗る時は、場の札の下(前)に置く。上に置くと、飛んで来た札が前の札の下をくぐって見えた
    const pile = under && wr.querySelector('.pile2'), host = pile ? pile.parentElement : wr;
    const hs = host.getBoundingClientRect(), hBox = { s: hs, z: hs.width / (host.offsetWidth || hs.width) || 1 }, T = tb.getBoundingClientRect();
    const els = gone.map((g) => { const d = FLY.copy(host, g.html, g.r, hBox); d.firstElementChild.style.cssText = 'width:100%;margin:0'; d.style.zIndex = pile ? 'auto' : 1; if (pile) pile.before(d); return d; });
    let end = 420;
    if (!under) { end = FLY.gather(els, { left: T.left + T.width * .78, top: T.top + T.height * .1, width: 0, height: 0 }, A, { delay: 120, meet: 170, ms: 300, small: .55 }); A.sfx('CARD', 160, { volume: .5 }); }
    setTimeout(() => els.forEach((e) => e.remove()), (end + 30) * A.speed);
  }
  // 札が着くまで前のままにしておく所(番の印・名札の下の紙・押せる所の印など)は hold で書く。run(ms) は今の盤の物を探して、ms の間だけ前の形にする。
  // 通信対戦では 1 手で 2 回描くことがある。同じ手の描き直しなら、残りの時間だけもう一度かける(前は、2 回目の描き直しで先に替わった)
  let held = { h: -1, mv: -1, list: [] };
  let gen = 0; const soon = (A, ms, fn) => { const g = gen; A.later(ms, () => { if (g === gen) fn(); }); };   // 次に描き直したら取りやめる
  const hold = (A, ms, run) => { if (A.reduce || !(ms > 0)) return; held.list.push([performance.now() + ms * A.speed, run]); run(ms); };
  // 新しく場に出た札を、出した人の席(自分なら手札の方、ドラッグなら放した所)から運んで置く。音は、札が机に触れた時に鳴らす
  function fly(A, sel, fromSeat, ms = 0, back) {
    const root = document.querySelector('#boardwrap .tw'); if (!root || A.reduce) return 0; const els = [...root.querySelectorAll(sel)];
    // 席 99 = 親の方から配られる札(ポーカーの場札・替えた札)
    if (fromSeat === 99) {
      const T = root.querySelector('.table').getBoundingClientRect(), ctx = DESK.poseCtx(root), snaps = els.map((e) => DESK.measure(e, ctx));
      ms = ms || 340; A.anim(ms + 120 + Math.max(0, els.length - 1) * 60);
      els.forEach((e, i) => { const snap = snaps[i]; e.style.visibility = 'hidden'; setTimeout(() => { e.style.visibility = ''; }, i * 90 * A.speed); A.flipCard(e, ms * .7, 'pc', i * 90 + ms * .3); DESK.glide(e, { x: T.left + T.width / 2, y: T.top + T.height * .06, w: snap.to.w * .8, rot: 24, z: 1 }, A, { ms, delay: i * 90, lift: .7, snap }); A.sfx('CARD', i * 90, { volume: .45 }); });
      return;
    }
    const t = DESK.put(els, fromSeat < 0 ? A.mySeat : fromSeat, A, { ms, back, drop: A.takeDrop() }); if (t) { A.land(t); hold(A, t, (m) => DESK.moving(A, m)); } return t;
  }
  // 番の印(名札の色)は、札が着いてから次の人へ移す
  let turnNow = { h: -1, mv: -1, s: -1, was: -1 };
  function turnAt(A, ms) {
    if (mb(A)) return; const from = turnNow.was;
    hold(A, ms, (m) => {
      const w = document.querySelector('#boardwrap .tw'), e = w && w.querySelector('.tseat.turn'), o = w && from >= 0 ? w.querySelector(`.tseat[data-seat="${from}"]`) : null; if (e === o) return;
      if (e) e.classList.remove('turn'); if (o) o.classList.add('turn'); soon(A, m, () => { if (o) o.classList.remove('turn'); if (e) e.classList.add('turn'); });
    });
  }
  // 名札の下の小さい紙(順位など)は、書いてあることが変わる時に裏返す。find = 今の盤のその紙を探す・was = 前の中身
  const turnTag = (A, find, was, ms) => was != null && hold(A, ms, (m) => {
    const el = find(); if (!el || was === el.innerHTML) return; const o = el.cloneNode(false); o.innerHTML = was; o._tmp = 1; el.replaceWith(o); A.anim(m + 190);
    A.later(m, () => { if (!o.isConnected) return; const go = () => { if (!o.isConnected) return; o.replaceWith(el); el.animate([{ transform: 'rotateX(-90deg)' }, { transform: 'none' }], { duration: 110 * A.speed, easing: 'ease-out' }); }; o.animate([{ transform: 'none' }, { transform: 'rotateX(90deg)' }], { duration: 80 * A.speed, easing: 'ease-in', fill: 'forwards' }).finished.then(go, go); });
  });
  // 盤の中の物(枚数・得点など)を、ms の間だけ前の中身にしておく
  const keepOld = (A, find, was, ms) => was != null && hold(A, ms, (m) => { const el = find(); if (!el || el.innerHTML === was) return; const o = el.cloneNode(false); o.innerHTML = was; A.swap(el, o.outerHTML, m); });
  const noteOf = (seat) => document.querySelector(`#boardwrap .tseat[data-seat="${seat}"] .tnote`);
  // 名札の下の小さい紙(パス・順位)を、ms の後に、名札の縁からぱたんと出す・引っこめる・裏返す。was = 描き直す前の noteAs(席)
  const noteAs = (seat) => { const e = noteOf(seat); return e ? `<small class="${e.className}">${e.innerHTML}</small>` : ''; };
  function tagAt(A, seat, was, ms) {
    const now = noteOf(seat); if (mb(A) || was == null || was === noteAs(seat)) return; const tip = (e, a, b, d) => { e.style.transformOrigin = '50% 0'; return e.animate([{ transform: a }, { transform: b }], { duration: d * A.speed, easing: 'ease-out', fill: 'backwards' }); }, up = 'perspective(200px) rotateX(-90deg)';
    if (was && now) { const d = document.createElement('div'); d.innerHTML = was; return turnTag(A, () => noteOf(seat), d.firstElementChild.innerHTML, ms); }
    hold(A, ms, (m) => {
      const s = document.querySelector(`#boardwrap .tseat[data-seat="${seat}"]`); if (!s) return;
      if (now) { const e = noteOf(seat); if (!e) return; e.style.visibility = 'hidden'; A.later(m, () => { e.style.visibility = ''; tip(e, up, 'none', 150); }); return; }
      const d = document.createElement('div'); d.innerHTML = was; const e = d.firstElementChild; e._tmp = 1; s.append(e); A.later(m, () => { const go = () => e.remove(); tip(e, 'none', up, 110).finished.then(go, go); });
    });
  }
  // 山札から引いた札を飛ばす。自分の手札の新しい札は山札から手札の位置へ、ほかの人の分は裏の札を山札から席へ
  function flyFromStock(A, mineSel, others, ms = 400) {
    const root = document.querySelector('#boardwrap .tw'); if (!root || A.reduce) return;
    const stock = root.querySelector('.ustock .pc:last-of-type'); if (!stock) return;
    const wr = document.getElementById('boardwrap'), ctx = DESK.poseCtx(root), q = DESK.pose(stock, ctx), stockR = stock.getBoundingClientRect(), wrR = wr.getBoundingClientRect(), wrBox = { s: wrR, z: wrR.width / (wr.offsetWidth || wrR.width) || 1 }, back = stock.outerHTML.replace(/ data-[a-z]+="[^"]*"/g, '');
    const mineJobs = mineSel ? [...root.querySelectorAll(mineSel)].map((e, i) => [e, i, DESK.measure(e, ctx)]) : [];
    const oppJobs = [];
    for (const [seat, n] of others) {
      const f = root.querySelector(`[data-fan="${seat}"]`), had = DESK.was && DESK.was.fans.get(String(seat));
      let dstR = null;
      for (let i = 0; i < Math.min(n, 6); i++) {
        const e = f && f.children[Math.min(f.children.length - 1, (had ? had.length : f.children.length - n) + i)];
        if (e) { oppJobs.push({ e, i, snap: DESK.measure(e, ctx) }); continue; }
        if (!dstR) { const dst = seatEl(root, seat); if (!dst) continue; dstR = dst.getBoundingClientRect(); }
        oppJobs.push({ d: dstR, i });
      }
    }
    let end = 0;
    for (const [e, i, snap] of mineJobs) { A.flipCard(e, ms * .72, back, i * 90 + ms * .16); end = Math.max(end, DESK.glide(e, q, A, { ms, delay: i * 90, lift: .8, snap })); A.sfx('CARD', i * 90, { volume: .4 }); }
    for (const j of oppJobs) {
      A.sfx('CARD', j.i * 90, { volume: .3 });
      if (j.e) { end = Math.max(end, DESK.glide(j.e, q, A, { ms, delay: j.i * 90, lift: .6, z: 5, snap: j.snap })); continue; }
      const d = j.d, g = FLY.copy(wr, back, stockR, wrBox); g.firstElementChild.style.cssText = 'width:100%;margin:0';
      g.animate([{ transform: 'translate3d(0,0,0)', opacity: 1 }, { opacity: 1, offset: .8 }, { transform: `translate3d(${((d.left + d.width / 2 - q.x) / wrBox.z).toFixed(2)}px,${((d.top + d.height / 2 - q.y) / wrBox.z).toFixed(2)}px,0) scale(.5)`, opacity: 0 }], { duration: ms * A.speed, delay: j.i * 90 * A.speed, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' }).finished.then(() => g.remove(), () => g.remove());
      end = Math.max(end, ms + j.i * 90);
    }
    A.anim(end + 80);
  }
  const sheetBtns = (A, title, list) => A.sheet(`<h2>${esc(title)}</h2><div class="btns">${list.map(([l, m, st]) => `<button class="btn" data-m="${m}" ${st ? `style="${st}"` : ''}>${esc(l)}</button>`).join('')}</div>`, (box) => box.querySelectorAll('button[data-m]').forEach((x) => (x.onclick = () => { A.closeSheet(); A.sel = null; (A.playSoon || A.play)(+x.dataset.m); })));

  // 次の回・次の手の札を配る(切る所は省く)
  // gather = 前の回に出ていた札(onTable で、描き直す前に取っておく)。集めてから切る。返り値は配り終わる時刻
  const redeal = (A, gather = null) => { const w = document.getElementById('boardwrap'); return !A.reduce && w && w.querySelector('.tw') ? DESK.deal(w, A, '', undefined, true, { gather }) || 0 : 0; };
  const onTable = (sel) => { const w = document.getElementById('boardwrap'), ctx = DESK.poseCtx(w); return [...w.querySelectorAll(sel)].filter((e) => e.offsetWidth && e.style.visibility !== 'hidden').map((e) => ({ r: DESK.pose(e, ctx), html: e.outerHTML })); };

  // ------------------------------------------------------------ 大富豪
  // 手の番号 → 場に出した札(core の Daifugo と同じ並び): 1 = ジョーカー・2000〜 = 階段・100〜 = 同じ数。ほかは空
  const dfCards = (m) => { const c = (s, v) => s * 13 + (v + 1) % 13, x = m - 100, r = (m - 2000) % 200; return m === 1 ? [52] : m >= 2000 && m < 10000 ? Array.from({ length: r % 14 }, (_, k) => c(Math.floor((m - 2000) / 200), Math.floor(r / 14) + k)) : m >= 100 && m < 2000 ? [0, 1, 2, 3].filter((s) => x >> s & 1).map((s) => c(s, x >> 6)).concat(x & 16 ? [52] : []) : []; };
  // w = 前に描いた時の様子・sets = 場に重なっている組・outs = 流した札の山。
  // s = 規則の側より遅れて見せている場面: 'end' 回の終わり(最後の札が着いた盤)・'cut' 出してすぐ流れる札(8 切りなど)が着いた所・'pre' 次の回を配る間(札を交換する前の手札)
  let dfSt = { h: -1 };
  function daifugo(b, A) {
    const B = b.tbl, me = A.mySeat, mv = A.view.moves, total = B.n.length; if (dfSt.h !== A.handle) dfSt = { h: A.handle, w: null, sets: [], outs: [], s: null };
    const st = dfSt, w0 = st.w && st.w.me === me && st.w.mv <= mv ? st.w : null, one = !!w0 && !w0.s && mv === w0.mv + 1, by = one ? w0.to : -1, mine0 = b.zones[1].cards, cards = one ? dfCards(A.lastMove) : [], over = one && B.round > w0.t.round, pr = A.handle + ':dfr', r0 = prev[pr]; prev[pr] = B.round;
    if (st.s && (st.s.mv !== mv || st.s.me !== me)) { if (st.s.kind !== 'pre') { st.sets = []; if (st.s.kind === 'end') st.outs = []; } st.s = null; }
    if (over) {
      const n = w0.t.n.slice(), hand = w0.hand.filter((c) => !cards.includes(c.id)); if (by >= 0) n[by] = Math.max(0, n[by] - Math.max(1, cards.length));
      st.s = { kind: 'end', mv, me, hand, field: cards.length ? cards.map((id) => ({ id })) : w0.field, t: { ...w0.t, n, pts: B.pts, place: B.prev, prev: w0.t.prev, passed: n.map(() => false), phase: 1, rev: w0.t.rev, fieldOwner: by, ex: [] } };
    } else if (one && cards.length && !b.zones[0].cards.length) st.s = { kind: 'cut', mv, me, hand: mine0, field: cards.map((id) => ({ id })), t: { ...B, passed: w0.t.passed, fieldOwner: by } };
    const S = st.s, pre = S && S.kind === 'pre', ex0 = Array.isArray(B.ex) ? B.ex : [], human = A.view.human && !S;
    const t = S && S.t ? S.t : pre ? { ...B, ex: [], phase: 1, n: B.n.map((v, i) => v + ex0.filter((e) => e[0] === i).length - ex0.filter((e) => e[1] === i).length) } : B;
    // 終了直後は状態が次の回戦に進んでいるため、終わった回までの数を出す(結果ダイアログ表示中の「N+1回戦」対策)
    const roundNo = A.view.outcome && t.round >= (parseInt(A.cfg && A.cfg.opts && A.cfg.opts.rounds) || 3) ? t.round : t.round + 1;
    A.round(`${roundNo}回戦`);
    const RANKN = ['大富豪', '富豪', '平民', '貧民', '大貧民'];
    // 人数ごとの身分(結果の窓と右の側板で同じ物を使う。QA 2026-12-04: 3 人で 2 位が側板だけ「富豪」になっていた)
    const titlesFor = (n) => n === 2 ? [RANKN[0], RANKN[4]] : n === 3 ? [RANKN[0], RANKN[2], RANKN[4]] : n === 4 ? [RANKN[0], RANKN[1], RANKN[3], RANKN[4]] : n === 5 ? RANKN : [RANKN[0], RANKN[1], ...Array(n - 4).fill(RANKN[2]), RANKN[3], RANKN[4]];
    // 回の終わり: 最後の札が場に着いてから、その回の順位を出して区切る。
    // ひとりで遊ぶ時は「次の回へ」を押すまで待つ(シートを開いている間は CPU が手を出さない)。みんなで遊ぶ時は数秒見せる
    const next = r0 != null && B.round > r0 && !A.view.outcome && Array.isArray(B.prev) && B.prev.some((x) => x >= 0) ? () => dfNext(mv) : null;
    if (next) {
      const names = titlesFor(total);
      const order = B.prev.map((pl, i) => [pl, i]).filter(([pl]) => pl >= 0).sort((x, y) => x[0] - y[0]);
      const list = `<ol class="rrank">${order.map(([pl, i]) => `<li class="${i === me ? 'mine' : ''}"><b>${esc(names[pl] || `${pl + 1}位`)}</b><span>${esc(A.name(i))}</span></li>`).join('')}</ol>`;
      if (A.isOnline) A.cut({ text: `${r0 + 1}回戦 終了`, tone: 'dark', ms: 1800, afterAnim: true, late: true, onEnd: () => lastA.after(next) });
      else A.result(`<h2>${r0 + 1}回戦の結果</h2>${list}<div class="btns"><button class="btn gold" id="dfNext">次の回へ</button></div>`, (box) => {
        const bt = box.querySelector('#dfNext'); if (bt) bt.onclick = () => { A.closeSheet(); next(); };
        const shut = () => { if (!st.s || st.s.kind !== 'end' || st.s.mv !== mv) return; if (A.sheetOpen()) A.later(200, shut); else next(); }; shut();   // 窓の外を押して閉じた時も、次の回へ進む
      });
    }
    // 札の交換(2 回戦から): だれがだれに何を渡したか。前は画面に何も出ず「交換されていない」ように見えた(2026-12-04 QA)。
    // 自分が渡した・もらった札だけ名前を出す(ほかの人どうしは枚数だけ)
    const ex = Array.isArray(t.ex) ? t.ex : [];
    const cn = (id) => id === 52 ? 'ジョーカー' : SU[Math.floor(id / 13)] + RK(id);
    const exLine = (from, to) => { const cs = ex.filter((e) => e[0] === from && e[1] === to).map((e) => e[2]); return cs.length ? (from === me || to === me ? cs.map(cn).join('・') : `${cs.length}枚`) : ''; };
    const exPairs = [...new Set(ex.map((e) => e[0] + ',' + e[1]))].map((k) => k.split(',').map(Number));
    const gotNow = ex.filter((e) => e[1] === me);
    const exKey = A.handle + ':dfx:' + t.round;
    if (!S && t.phase !== 0 && ex.length && !prev[exKey] && t.round > 0) {
      prev[exKey] = 1;
      const rows = exPairs.map(([f, to]) => `<li class="${f === me || to === me ? 'mine' : ''}"><span>${esc(A.name(f))} → ${esc(A.name(to))}</span><em>${esc(exLine(f, to))}</em></li>`).join('');
      if (A.isOnline) { const mine = exPairs.filter(([f, to]) => f === me || to === me).map(([f, to]) => `${A.name(f)}→${A.name(to)} ${exLine(f, to)}`).join(' / '); if (mine) A.cut({ text: '札の交換', sub: mine, tone: 'dark', ms: 2200, afterAnim: true, late: true }); }
      else A.result(`<h2>札の交換</h2><ul class="dfex">${rows}</ul><div class="btns"><button class="btn gold" id="dfExOk">OK</button></div>`, (box) => { const bt = box.querySelector('#dfExOk'); if (bt) bt.onclick = () => { A.closeSheet(); A.redraw(); }; });
    }
    const rankOf = (p) => t.place[p] >= 0 ? `${t.place[p] + 1}位で上がり` : t.prev[p] >= 0 ? titlesFor(total)[t.prev[p]] || '' : '', turnOf = (i) => (!S ? A.view.toMove === i && !A.view.outcome : S.kind === 'cut' && i === by);
    A.strip(b.scores.map((s, i) => `<div class="pl${S ? (turnOf(i) ? ' turn' : '') : s.turn ? ' turn' : ''}">${i === me ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${esc(rankOf(i) || (mb(A) && t.passed[i] ? 'パス' : t.pts[i] + '点'))}</span></span>${cnt(A, t.n[i])}</div>`).join(''));
    // 手札は弱い順(3 … A・2・ジョーカー)、同じ強さはマーク順に並べる(選ぶ札は id で持つので、並べ替えても手は変わらない)
    const dfPow = (id) => (id === 52 ? 13 : ((id % 13) + 2 - 3 + 13) % 13) * 4 + (id === 52 ? 0 : Math.floor(id / 13));
    const field = S && S.field ? S.field : pre ? [] : b.zones[0].cards, held0 = S && S.hand ? S.hand : pre ? [...mine0.filter((c) => !ex0.some((e) => e[1] === me && e[2] === c.id)), ...ex0.filter((e) => e[0] === me).map((e) => ({ id: e[2] }))] : mine0, hand = held0.slice().sort((x, y) => dfPow(x.id) - dfPow(y.id));
    const picked = new Set(A.sel && A.sel.ids ? A.sel.ids.filter((x) => hand.some((c) => c.id === x)) : []);
    const moves = human ? t.moves.filter(([m, cs]) => cs.length) : [];
    const usable = new Set(); moves.forEach(([, cs]) => cs.forEach((c) => usable.add(c)));
    const same = (cs) => cs.length === picked.size && cs.every((c) => picked.has(c));
    const hit = moves.find(([, cs]) => same(cs));
    // いま選んでいる札と一緒に出せる札だけ明るくする
    const can = new Set(); moves.forEach(([, cs]) => { if ([...picked].every((p) => cs.includes(p))) cs.forEach((c) => can.add(c)); });
    // 場に出た札は、流れるまで前の札の上に重なっていく(置いた時の傾きのまま)。流れた札は、卓のすみに伏せて重ねておく
    const ids = field.map((c) => c.id), last = st.sets[st.sets.length - 1], all = B.n.reduce((x, y) => x + y, 0); let flow = null, nf = [];
    if (!w0) { st.sets = ids.length ? [ids] : []; st.outs = S || B.round < 0 ? [] : [3, 8, 15].slice(0, Math.ceil(Math.max(0, 53 - all - ids.length) / 18)); }
    else if (ids.length && (!last || last.join() !== ids.join())) { nf = ids; st.sets = [...st.sets.filter((q) => !q.some((c) => ids.includes(c))), ids].slice(-6); }
    else if (!ids.length && last) { flow = st.sets.flat(); st.sets = []; }
    if (pre || (w0 && t.round > w0.t.round)) { st.outs = []; flow = null; }
    // 10 捨て・12 ボンバー: 手札から捨てた札も、流した札の山へ
    const M = one ? A.lastMove : -1, dump = !S && M >= 31000 ? t.n.flatMap((v, i) => Array.from({ length: Math.max(0, w0.t.n[i] - v) }, () => i)) : [];
    if (flow || dump.length) st.outs = [...st.outs, mv].slice(-4);
    const rank = (i) => (t.place[i] >= 0 ? `${t.place[i] + 1}位` : t.passed[i] ? 'パス' : ''), gray = (i) => t.place[i] >= 0 && !t.n[i];
    const seats = seatsOf(A, total, me).map((s) => seatHtml(A, s, { count: t.n[s.seat], fan: fan(A, s, t.n[s.seat]), note: rank(s.seat), dim: gray(s.seat), turn: turnOf(s.seat) })).join('');
    // 11バックの間も、強さが逆になっていることを出す(QA PC-DF-02)。革命と重なると元の強さに戻る
    const tags = (t.rev ? '<span class="tag2 red">革命中</span>' : '') + (t.jback ? '<span class="tag2 red">11バック</span>' : '') + (t.lock ? '<span class="tag2">しばり</span>' : '');
    const jit = (q, n) => (window.DESK ? DESK.jit(q, n) : 0), pile = st.sets.map((q) => `<div class="pset" style="--n:${q.length};--r:${(jit(q[0], 1) * 5).toFixed(1)}deg;--x:${(jit(q[0], 2) * 8).toFixed(1)}%;--y:${(jit(q[0], 4) * 5).toFixed(1)}%">${q.map((c) => pc(c, nf.includes(c) ? 'new' : '', `data-fc="${c}"`)).join('')}</div>`).join('');
    const outs = st.outs.length ? `<div class="pile2 dfout">${st.outs.map((k) => pc(-1, '', `data-pos="o${k}" style="--r:${(jit(k, 1) * 16).toFixed(1)}deg;--x:${(jit(k, 2) * 12).toFixed(1)}%;--y:${(jit(k, 4) * 7).toFixed(1)}%"`)).join('')}</div>` : '';
    const center = `<div class="pile2">${pile}</div>${outs}<div class="pinfo"><span>${field.length && t.fieldOwner >= 0 ? `${esc(A.name(t.fieldOwner))} が出した札` : t.phase === 0 ? (gotNow.length ? `${esc(A.name(gotNow[0][0]))} から ${esc(gotNow.map((e) => cn(e[2])).join('・'))} をもらいました${human ? '。渡す札を選んでください' : ''}` : '札を交換します') : ''}</span>${tags ? `<span class="tags">${tags}</span>` : ''}</div><div class="tround">${roundNo}回戦</div>`;
    const handHtml = handRow(hand, hand.map((c) => pc(c.id, `${picked.has(c.id) ? 'on' : ''} ${human && !can.has(c.id) ? 'no' : ''} ${human && can.has(c.id) ? 'tap' : ''}`, `data-card="${c.id}"`)).join(''));
    // 自分の札の前(卓の下の真ん中)にも、ほかの人と同じ名札と残りの枚数
    const mine = mb(A) ? '' : seatHtml(A, { seat: me, x: 50, y: 93 }, { count: t.n[me], note: rank(me), dim: gray(me), turn: turnOf(me) }).replace('class="tseat', 'class="tseat myseat');
    const tags0 = Array.from({ length: total }, (_, i) => noteAs(i)), inf0 = document.querySelector('#boardwrap .pinfo'), info0 = inf0 && inf0.innerHTML;
    A.board(wrap('oval m2 daif', seats + mine + center, handHtml), (d) => {
      if (d.card == null || !human) return; const id = +d.card;
      if (picked.has(id)) picked.delete(id); else if (can.has(id)) picked.add(id); else if (usable.has(id)) { picked.clear(); picked.add(id); } else return;
      A.sel = { ids: [...picked] }; A.sfx('TAP'); A.redraw();
    });
    // ---- 動き
    const $$ = (q) => document.querySelector('#boardwrap ' + q), info = () => $$('.pinfo'), had = window.DESK && DESK.was, was = (c) => had && (had.hand.get(String(c)) || had.field.get(String(c))); let end = 0, at = 0;
    if (w0 && !A.reduce && (one || flow || nf.length || ex.length > w0.ex)) {
      const wr = document.getElementById('boardwrap'), from = (seat, c, i) => (seat === me ? was(c) : DESK.seatPose(wr, seat, i)), back = pc(-1);
      if (one && M === 0 && !over) { A.land(-1); end = DESK.say(by, 'パス', A, { hold: 260, wait: 170 }) + 30; A.sfx('DEAL', end * .2, { volume: .6 }); at = 220; }
      if (nf.length) {
        // 出す: 何枚でも 1 つの束にそろえて置く。革命の 4 枚は、高く上げて、たたきつける
        const slam = nf.length > 3 && (t.rev !== w0.t.rev || over); end = DESK.put(document.querySelectorAll('#boardwrap .pile2 .pc.new'), t.fieldOwner, A, { together: true, slam, drop: A.takeDrop() }); A.land(end); if (slam) A.sfx('CARD', end, { volume: 1 });
        const E = end; hold(A, E, (m) => DESK.moving(A, m)); if (S) A.anim(E + (S.kind === 'end' ? 620 : 420));
        if (S && S.kind === 'cut') A.later(E + 300, () => { if (st.s === S) { st.s = null; lastA.redraw(); } });
      }
      // 手札から山へ捨てる札・流れた場の札
      const top = st.outs.length && (flow || dump.length) ? $$('.dfout .pc:last-child') : null;
      if (top) {
        const D = DESK.pose(top); let T = 0;
        if (dump.length) { const gone = w0.hand.filter((c) => !mine0.some((x) => x.id === c.id)).map((c) => c.id); T = FLY.pass(dump.map((i, k) => { const c = i === me ? gone.pop() : null; return { to: D, from: from(i, c, k), html: back, was: c != null ? pc(c) : null }; }).filter((q) => q.from), A); A.land(-1); }
        if (flow) { T = FLY.clear(flow.map((c) => { const p = was(c); return p && { r: p, html: p.html }; }), D, A, { delay: at, back }); A.sfx('DEAL', at + 60, { volume: .45 }); keepOld(A, info, info0, at + 60); }
        A.sfx('CARD', T, { volume: .7 }); end = Math.max(end, T); hold(A, T, (m) => { const e = $$('.dfout .pc:last-child'); if (!e) return; e.style.visibility = 'hidden'; A.later(m, () => { e.style.visibility = ''; }); });
      }
      // 人から人へ渡す札(札の交換・7 渡し)。自分の札は伏せて渡し、もらった札は引き寄せて表にし、手札へ差し込む
      const give = !S && ex.length > w0.ex ? ex.slice(w0.ex) : !S && M >= 30000 && M < 31000 ? t.n.flatMap((v, i) => (v > w0.t.n[i] ? [[by, i, M - 30000]] : [])) : [];
      if (give.length) {
        A.land(-1); [...new Set(give.map((e) => e[0] + ',' + e[1]))].forEach((key, k) => {
          const [f, to] = key.split(',').map(Number), l = give.filter((e) => e[0] === f && e[1] === to), d = k * 130; let T = 0;
          if (to === me) l.forEach((e, i) => { const el = $$(`.hand2 [data-cc="${e[2]}"]`), q = from(f, e[2], i); if (!el || !q) return; const go = d + i * 110; el.animate([{ transform: 'translateY(-16%)' }, { transform: 'translateY(-16%)', offset: .82, easing: 'cubic-bezier(.4,0,.3,1)' }, { transform: 'none' }], { duration: (go + 1150) * A.speed }); T = FLY.draw(el, q, A, { back, delay: go }); A.anim(go + 1150); });
          else T = FLY.pass(l.map((e, i) => ({ to: DESK.seatPose(wr, to, i), from: from(f, e[2], i), html: back, was: f === me ? pc(e[2]) : null })).filter((q) => q.to && q.from), A, { delay: d });
          A.sfx('DEAL', d + 70, { volume: .55 }); A.sfx('CARD', T, { volume: .5 }); keepOld(A, () => $$(`.tseat[data-seat="${to}"] .left .num`), String(w0.t.n[to]), T); end = Math.max(end, T);
        });
      }
      // 番の印・名札の下の紙・真ん中の字は、札が着いてから替える
      if (end) { if (one && !S) turnAt(A, end); for (let i = 0; i < total; i++) tagAt(A, i, tags0[i], flow && !rank(i) ? at + 60 : end); if (!flow) keepOld(A, info, info0, end); }
    }
    st.w = { mv, me, t, s: S && S.kind, to: A.view.toMove, field, hand, ex: ex.length };
    A.drag({
      src: '.hand2 [data-card]',
      dst: '.feltin',
      getStack: (sEl) => {
        const id = +sEl.dataset.card;
        if (picked.has(id) && picked.size > 1) {
          const all = [...document.querySelectorAll('#boardwrap .hand2 [data-card]')].filter((el) => picked.has(+el.dataset.card));
          return [sEl, ...all.filter((el) => el !== sEl)];
        }
        return [sEl];
      },
      drop: (sEl) => {
        const id = +sEl.dataset.card, ids = picked.has(id) && picked.size > 1 ? [...picked] : [id];
        const mv = moves.find(([, cs]) => cs.length === ids.length && cs.every((c) => ids.includes(c)));
        if (mv) { A.sel = null; A.play(mv[0]); }
      },
    });
    const lab = (m) => t.phase === 0 || (m >= 10000 && m < 30000) ? '渡す' : m >= 30000 && m < 31000 ? '渡す(7渡し)' : m >= 31000 && m < 32000 ? '捨てる(10捨て)' : '出す';
    const acts = [{ label: 'パス', move: 0, enabled: human && A.view.legal.includes(0), cls: '' }, ...(S ? [] : b.buttons.filter((x) => x.m >= 32000).map((x) => ({ label: x.label, move: x.m, enabled: human, cls: '' })))];
    acts.push({ label: '選び直す', enabled: human && picked.size > 0, cls: '', fn: () => { A.sel = null; A.redraw(); } });
    acts.push({ label: hit ? lab(hit[0]) : moves.length ? lab(moves[0][0]) : '出す', enabled: !!hit && human, cls: 'gold', fn: () => { const m = hit[0]; A.sel = null; A.play(m); } });
    A.acts(acts);
  }
  // 次の回へ: 場・流した山・残った手札を集めて切り、配り終わってから、札を交換する
  function dfNext(mv) {
    const A = lastA, st = dfSt, was = st.s && st.s.kind === 'end' ? onTable('.dfout .pc,.pset .pc,[data-fan]>.pc,.hand2 .pc') : null; if (!A || st.h !== A.handle || A.view.moves !== mv || (st.s && st.s.kind !== 'end')) return;
    const ex = (A.view.board.tbl.ex || []).length; st.s = ex && !A.reduce ? { kind: 'pre', mv, me: A.mySeat } : null; const S = st.s; A.redraw(); const end = redeal(lastA, was); if (!S) return;
    lastA.anim(end + 900); lastA.later(end + 60, () => { if (st.s === S) { st.s = null; lastA.redraw(); } });
  }
  // 2 回戦からは、大貧民(前の回の最下位)が切って配る
  if (window.DESK) DESK.HOW.daifugo = { dealer: () => { const t = lastA && lastA.view.board.tbl, p = t && Array.isArray(t.prev) ? t.prev.indexOf(t.n.length - 1) : -1; return p >= 0 ? p : null; } };

  // ------------------------------------------------------------ 7ならべ
  // 配り終わった時、7 はだれの手札にあったか。最初の番の人がダイヤの 7。ほかは、配った枚数より減っている人に順に
  const SEV7 = [5, 18, 44, 31];
  function sevenOwners(n, first) {
    const own = n.map(() => []), lack = n.map((v, i) => Math.floor(52 / n.length) + (i < 52 % n.length ? 1 : 0) - v);
    if (first >= 0 && lack[first] > 0) { own[first].push(31); lack[first]--; } const rest = SEV7.filter((c) => !own.some((o) => o.includes(c)));
    lack.forEach((k, i) => { while (k-- > 0 && rest.length) own[i].push(rest.shift()); }); return own;
  }
  let sev7 = null;
  function sevens(b, A) {
    const t = b.tbl, me = A.mySeat, human = A.view.human, total = t.n.length;
    if (mb(A)) A.strip(b.scores.map((s, i) => `<div class="pl${s.turn ? ' turn' : ''}"><span class="dot face"></span><span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${t.place[i] >= 0 ? `${t.place[i] + 1}位` : t.out[i] ? '失格' : `パス ${t.pass[i]}/${t.max}`}</span></span>${cnt(A, t.n[i])}</div>`).join(''));
    else strip(b, A);
    const hand = b.zones[4].cards, playable = new Set(hand.filter((c) => c.m != null).map((c) => c.id));
    const onTable = []; b.zones.slice(0, 4).forEach((z) => z.cards.forEach((c) => { if (!c.empty) onTable.push(c.id); }));
    const pk = A.handle + ':svn', w0 = prev[pk], mv = A.view.moves, nf = fresh(A, 'sv', onTable), late = w0 && w0.mv === mv && performance.now() < w0.end ? w0.news : nf; sev7 = mv ? null : sevenOwners(t.n, A.view.toMove);
    // A は 2 のとなりにつながるので、列の左はしに置く(A 2 3 … K。QA PC-SEV-02: 右はしの K の隣に出ていた)
    const aFirst = (row) => { row.unshift(row.pop()); return row; };
    // 置き場の枠は布に織り込んだ物。札が着くまでは見えているように、新しく出た札の下にも描いておく
    const slot = (id, at, go) => `<span class="pc slot ${go ? 'can' : ''}" style="${at}" ${go ? `data-card="${id}"` : ''}><i class="ix">${RK(id)}<br>${SU[Math.floor(id / 13)]}</i></span>`;
    const grid = b.zones.slice(0, 4).map((z, s) => aFirst(z.cards.map((c, k) => { const id = s * 13 + k, at = `grid-area:${s + 1}/${(k + 1) % 13 + 1}`; return c.empty ? slot(id, at, playable.has(id) && human) : (late.includes(id) || sev7 ? slot(id, at) : '') + pc(id, nf.includes(id) ? 'new' : '', `style="${at}"`); })).join('')).join('');
    const seats = seatsOf(A, total, me, true).map((s) => seatHtml(A, s, { count: t.n[s.seat], deal: t.n[s.seat] + (sev7 ? sev7[s.seat].length : 0), note: t.place[s.seat] >= 0 ? `${t.place[s.seat] + 1}位` : t.out[s.seat] ? '失格' : `パス ${t.pass[s.seat]}/${t.max}`, dim: t.place[s.seat] >= 0 || t.out[s.seat] })).join('');
    const handHtml = handRow(hand, hand.map((c) => pc(c.id, `${human && c.m == null ? 'no' : ''} ${human && c.m != null ? 'tap' : ''}`, c.m != null ? `data-card="${c.id}"` : '')).join(''));
    A.board(wrap('rect sev m2', seats + `<div class="sgrid7">${grid}</div>`, handHtml), (d) => { if (d.card != null && human && playable.has(+d.card)) A.play(+d.card); });
    A.drag({ src: '.hand2 [data-card]', dst: '.feltin', drop: (sEl) => { const id = +sEl.dataset.card; if (playable.has(id)) A.play(id); } });
    // 前に描いた時との違いから、だれが何をしたかを決める: パスの数が増えた人・札が減った人(出した人)
    const one = !!w0 && mv === w0.mv + 1, ps = one ? t.pass.findIndex((v, i) => v > w0.pass[i]) : -1, by = w0 ? w0.n.findIndex((v, i) => v > t.n[i]) : -1, seats0 = seatsOf(A, total, me, true).map((s) => s.seat), news = [...document.querySelectorAll('#boardwrap .sgrid7 .pc.new')];
    const says = new Map(seats0.map((i) => { const e = noteOf(i); return [i, e ? e.innerHTML : null]; })); let end = 0;
    if (ps >= 0) {
      // パス: 「パス」の紙を前へ出す。4 回目は失格なので、続けて残りの札を全部、列へ並べる
      A.land(-1); const at = DESK.say(ps, 'パス', A); end = at + 60; A.sfx('DEAL', at * .2, { volume: .6 });
      if (news.length) { const gap = Math.max(62, Math.min(120, 900 / news.length)), t0 = DESK.put(news, ps, A, { delay: at + 110, gap }); if (t0) { news.forEach((e, i) => A.sfx('CARD', t0 + i * gap, { volume: .55 })); end = t0 + (news.length - 1) * gap; const E = end, go = (i) => at + 110 + i * gap, n0 = w0.n[ps]; // 名札の枚数は、手を離れるごとに 1 枚ずつ減る
        hold(A, E, (m) => { const e = document.querySelector(`#boardwrap .tseat[data-seat="${ps}"] .left .num`), now = E - m; if (!e) return; e.textContent = n0 - news.filter((_, i) => go(i) <= now).length; news.forEach((_, i) => { if (go(i) > now) soon(A, go(i) - now, () => { e.textContent = n0 - i - 1; }); }); }); } }
      hold(A, end, (m) => DESK.moving(A, m));
    } else if (news.length && (one || news.length < 4)) end = fly(A, '.sgrid7 .pc.new', by < 0 ? me : by);
    // 番の印と、名札の下の紙(パスの数・順位)は、着いてから替える。パスの数は「パス」の紙の下で替わる
    if (end) { turnAt(A, end); for (const i of seats0) { const o = w0 && w0.says.get(i); if (i === ps && !t.out[i]) keepOld(A, () => noteOf(i), o, end - 60); else turnTag(A, () => noteOf(i), o, end); } }
    if (!w0 || mv !== w0.mv) prev[pk] = { mv, n: t.n.slice(), pass: t.pass.slice(), says, news: nf, end: performance.now() + (end + 260) * A.speed };
    A.acts(b.buttons.map((x) => ({ label: x.label, move: x.m, enabled: human && x.en !== false, cls: '' })));
  }
  // 配る時: 7 も入った手札を配り、開いてから、7 を持っていた人が自分の前から場へ出す
  if (window.DESK) {
    DESK.HOW.sevens = { skip: '.sgrid7 .pc', ready: (w, A) => {
      const row = w.querySelectorAll('.hand2 .pc[data-cc]'); if (!sev7 || !row.length) return;
      for (const id of sev7[A.mySeat] || []) {
        const d = document.createElement('div'); d.innerHTML = pc(id, 'had7'); const e = d.firstElementChild, next = [...row].find((x) => +x.dataset.cc > id), last = row[row.length - 1], box = (next || last).parentElement;
        box.insertBefore(e, next || null); for (let n = box; n && n.id !== 'boardwrap'; n = n.parentElement) { const v = +n.style.getPropertyValue('--n'); if (v) { n.style.setProperty('--n', v + 1); e._row = n; break; } }
      }
    } };
    DESK.after.sevens = (w, A, t, { later }) => {
      if (!sev7) return t; const own = sev7, first = A.view.toMove, order = own.map((c, i) => i).sort((a, b) => (b === first) - (a === first) || (a - first + 9) % 9 - (b - first + 9) % 9), jobs = order.flatMap((s) => own[s].map((c, k) => [s, c, k]));
      later(t, () => {
        const had = [...w.querySelectorAll('.had7')], from = new Map(had.map((e) => [+e.dataset.cc, DESK.pose(e)])), mine = [...w.querySelectorAll('.hand2 .pc[data-cc]:not(.had7)')], was = mine.map((e) => DESK.pose(e));
        had.forEach((e) => { if (e._row) e._row.style.setProperty('--n', +e._row.style.getPropertyValue('--n') - 1); e.remove(); });
        jobs.forEach(([s, c, k], i) => { const e = w.querySelector(`.sgrid7 .pc[data-cc="${c}"]`), q = from.get(c) || DESK.seatPose(w, s, k); if (!e) return; if (q) { const at = FLY.play(e, q, A, { delay: i * 95, back: from.has(c) ? null : 'pc' }); A.sfx('CARD', at); } else e.style.visibility = ''; });
        if (had.length) FLY.tidy(mine.map((e, i) => [e, was[i]]), A, { delay: 90, gap: [...from.values()].map((p) => p.x) });
      });
      return t + jobs.length * 95 + 440;
    };
  }

  // ------------------------------------------------------------ 神経衰弱
  // 神経衰弱: 規則の側は、取った札も外れた2枚も表のまま送ってくる。画面では
  //  ・そろった2枚は少し見せてから、取った人が重ねて手元へ持って行く(空いた所は空けたまま)
  //  ・外れた2枚は約1秒見せてから、両手で 1 枚ずつ裏に戻す(次の人がめくるまで表のまま残さない。戻した札はまためくれる)
  // 前に見えていた面(shown)を覚えておき、面が変わった札だけを返す。速くめくっても、待ったをしても、札が 1 コマで裏表に替わらない
  let memSt = { h: -1 };
  function memory(b, A) {
    const t = b.tbl, human = A.view.human, z = b.zones[0], total = b.scores.length;
    A.strip(b.scores.map((s, i) => `<div class="pl${s.turn ? ' turn' : ''}">${i === A.mySeat ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">取った組</span></span><span class="num">${esc(s.v)}</span></div>`).join(''));
    if (memSt.h !== A.handle) memSt = { h: A.handle, hidden: new Set(), pend: -1, moves: -1, missShowAt: -1, missDone: -1, pairHold: null, shown: null };
    const st = memSt, up = z.cards.map((c, i) => (c.back ? -1 : i)).filter((i) => i >= 0);
    const moves = A.view.moves, fresh1 = st.moves !== moves, legal = new Set(A.view.legal || []), open = t ? t.open1 : -1; let take = null, miss = null;
    // open = この手番でめくった 1 枚目(規則の側の印)。2 枚目がめくられると -1 に戻る。
    // 新しく表になった札だけで見分けると、前の人が外した札(規則の側ではまだ表)をめくり直した時に 1 枚目を見失い、そこから先の組を取り違える
    const mine = (i) => !z.cards[i].hi && !legal.has(i) && !st.hidden.has(i) && i !== st.pend;
    if (fresh1 && st.moves === -1 && moves > 0) {
      // 続きから・読み込み直しで最初に描く時: この手番の1枚目は表のまま残し(QA B2-MEM-01: 空欄になった)、
      // 前の外れの2枚はもう見せ終えたものとして裏に戻す(QA B2-MEM-02: 表のまま押せなかった)
      st.pend = open; if (up.some((i) => z.cards[i].hi)) st.missDone = moves;
    } else if (fresh1) {
      const hi = up.filter((i) => z.cards[i].hi), l = up.filter(mine);
      if (open >= 0) st.pend = open;
      else {
        if (hi.length) { st.missShowAt = moves; miss = hi; }
        else if (st.pend >= 0 ? l.length === 1 : l.length === 2) take = st.pairHold = st.pend >= 0 ? [st.pend, l[0]] : l;
        st.pend = -1;
      }
    }
    st.moves = moves;
    // 表のままで、そろえて取った札(前の手から残っている物)は消す
    up.forEach((i) => { if (mine(i) && !(st.pairHold || []).includes(i)) st.hidden.add(i); });
    // 外れの印が付いた札・まためくれる札は取った札ではない。消した印が残っていたら戻す
    up.forEach((i) => { if (z.cards[i].hi || legal.has(i)) st.hidden.delete(i); }); z.cards.forEach((c, i) => { if (c.back) st.hidden.delete(i); });
    // パソコンの横長の卓では、列を増やして札を大きくする(8 列 7 段だと札が小さく、左右が大きく空いていた)。並びは対局の間は変えない
    if (st.cols == null) { const n = z.cards.length, bw = document.getElementById('boardwrap'), W = bw ? bw.clientWidth : 0, H = bw ? bw.clientHeight : 0, mh = mb(A) && A.mob.land, wide = innerWidth > innerHeight * 1.2 && (innerHeight > 540 || mh) && H > 0, room = mh ? 100 * (W - 350) / H : Math.min(150, 100 * W / H) * .86, size = (c) => Math.min(86 / Math.ceil(n / c) * 5 / 7, room / c); st.cols = z.cols; if (wide) for (let c = z.cols + 1; c <= 13; c++) if (size(c) > size(st.cols) + .2) st.cols = c; }
    const cols = st.cols, rows = Math.ceil(z.cards.length / cols);
    // 今見えている面: 札の番号(表)・-1(裏)・-2(取られて空いた所)
    const side = (i) => { const c = z.cards[i]; return c.back || (c.hi && st.missDone === moves) ? -1 : st.hidden.has(i) ? -2 : c.id; };
    const cell = (i) => {
      const c = z.cards[i], f = side(i); if (f === -2) return `<span class="pc mem-empty" data-pos="${i}"></span>`; if (f >= 0) return pc(c.id, c.hi && !miss ? 'miss' : '', `data-pos="${i}"`);
      if (!c.back) { const can = human && legal.has(i); return pc(-1, can ? 'tap' : '', `data-pos="${i}" ${can ? `data-k="${i}" data-mm="${i}"` : ''}`); }
      return pc(-1, c.m != null && human ? 'tap' : '', `data-pos="${i}" ${c.m != null ? `data-k="${i}"` : ''}`);
    };
    A.board(wrap('rect mem', `<div class="mgrid" style="--cols:${cols};--rows:${rows}">${z.cards.map((c, i) => cell(i)).join('')}</div>`, null), (d) => {
      if (d.k == null || !human) return;
      const c = z.cards[+d.k];
      if (c && c.m != null) return A.play(c.m);
      if (d.mm != null && legal.has(+d.mm)) A.play(+d.mm);
    });
    const at = (i) => document.querySelector(`#boardwrap .mgrid [data-pos="${i}"]`), dirOf = (i) => (i % cols) * 2 < cols - 1 ? 1 : -1;   // 左の方の札は右の縁から、右の方の札は左の縁から返す
    // 取った人の手元: スマホの縦は名札の下、ほかは画面の外(机の端の、その人の側)
    const edge = (seat) => {
      const c = at(0).getBoundingClientRect(), P = { w: c.width, h: c.height, rot: 0, z: 1 }, pl = mb(A) && !A.mob.land && document.querySelector(seat === A.mySeat ? '.mp-pl.self' : `.mp-pl[data-mpseat="${seat}"]`);
      if (pl) { const r = pl.getBoundingClientRect(), up = seat === A.mySeat; return { ...P, x: r.left + r.width / 2, y: up ? r.top + P.h * .62 : r.bottom - P.h * .62, clip: DESK.gate(pl) }; }
      const q = document.querySelector('.stage.desk').getBoundingClientRect(), T = document.querySelector('#boardwrap .table').getBoundingClientRect(), s = seat === A.mySeat ? { x: 50, y: 110 } : seatsOf(A, total, A.mySeat).find((k) => k.seat === seat) || { x: 50, y: 0 }, L = s.x < 24, R = s.x > 76, clip = [q.left, q.top, q.right, q.bottom];
      return { ...P, clip, x: L ? q.left - P.h * .6 : R ? q.right + P.h * .6 : T.left + T.width * s.x / 100, y: L || R ? T.top + T.height * s.y / 100 : s.y > 50 ? q.bottom + P.h * .6 : q.top - P.h * .6, rot: L ? 90 : R ? -90 : 0 };
    };
    // 前に見えていた面と比べて、変わった札だけ動かす
    const was = st.shown, now = z.cards.map((c, i) => side(i)); let land = 0, k = 0;
    if (was && was.length === now.length) now.forEach((f, i) => {
      const o = was[i]; if (o === f || f === -2 || o === -2) return;
      const q = FLY.flip(at(i), o < 0 ? 'pc' : pc(o), A, { dir: dirOf(i), delay: f < 0 ? k++ * 70 : 0 }); if (f >= 0) land = q;
    });
    st.shown = now; if (land) A.land(land);
    const ok = () => memSt === st && st.moves === moves;
    // そろった 2 枚: 見せてから、取った人がすくって重ね、手元へ持って行く
    if (take) {
      // 手は 2 枚目の所にあるので、2 枚目を持って 1 枚目に重ね、そろえて持って行く
      const pair = take, seat = b.scores.findIndex((s) => s.turn), T0 = land + 400; A.anim(T0 + 620);
      const gone = () => { pair.forEach((i) => { st.hidden.add(i); st.shown[i] = -2; }); st.pairHold = null; };
      A.later(T0, () => { if (memSt !== st || st.pairHold !== pair) return; const l = pair.map(at), to = edge(seat), T = A.reduce || l.some((e) => !e) ? 0 : FLY.collect(l.reverse(), to, A, { pick: true, leave: true, clip: to.clip, sfx: .5 }); gone(); A.later(T, () => { if (ok()) pair.forEach((i) => { const e = at(i); if (e) e.outerHTML = cell(i); }); }); });
    }
    // 外れた 2 枚: 見せてから、裏に戻す
    if (miss) {
      const T0 = land + 720; A.anim(T0 + 440); A.later(land, () => { if (ok()) miss.forEach((i) => at(i)?.classList.add('miss')); });
      A.later(T0, () => { if (!ok() || st.missShowAt !== moves) return; st.missDone = moves; miss.forEach((i, j) => { const e = at(i), o = st.shown[i]; if (!e) return; e.outerHTML = cell(i); st.shown[i] = -1; const q = FLY.flip(at(i), pc(o), A, { dir: dirOf(i), delay: j * 80 }); A.sfx('CARD_FLIP', q, { volume: .5 }); }); });
    }
    A.acts([]);
  }

  // ------------------------------------------------------------ Oh, No!
  // w = 前に描いた時の様子・list = 捨て札の山(下から。置いた時の傾きのまま重なっていく)
  let unSt = { h: -1 };
  const OHRATE = 1.3;   // 特殊カードの中の絵が動く速さ
  function uno(b, A) {
    const t = b.tbl, me = A.mySeat, human = A.view.human, total = t.n.length, mv = A.view.moves; if (unSt.h !== A.handle) unSt = { h: A.handle, w: null, list: [] };
    const st = unSt, w0 = st.w && st.w.me === me && st.w.mv <= mv ? st.w : null, one = !!w0 && mv === w0.mv + 1, by = one ? w0.to : -1, M = one ? A.lastMove : -1;
    const next = A.view.toMove >= 0 ? (A.view.toMove + t.dir + total) % total : -1;
    if (mb(A)) A.strip(b.scores.map((s, i) => `<div class="pl${s.turn ? ' turn' : ''}"><span class="dot face"></span><span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${t.decl === i ? '<span class="bdg ohno">Oh, No!</span>' : i === next && !s.turn ? '<span class="bdg next">NEXT</span>' : ''}</span></span>${cnt(A, t.n[i])}</div>`).join(''));
    else A.strip(`<div class="seatlist ${t.dir > 0 ? 'down' : 'up'}" aria-label="${t.dir > 0 ? '下へ回る' : '上へ回る'}">${b.scores.map((s, i) => `<div class="pl${s.turn ? ' turn' : ''}">${i === me ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}</span></span><span class="bslot">${t.decl === i ? '<span class="bdg ohno">Oh, No!</span>' : i === next && !s.turn ? '<span class="bdg next">NEXT</span>' : ''}</span><span class="cnt"><i></i>${t.n[i]}</span></div>`).join('')}</div>`);
    const top = b.zones[0].cards[0], hand = b.zones[1].cards;
    const sel = A.sel && A.sel.k != null && A.sel.k < hand.length ? A.sel.k : -1;
    const ok = (c) => c && (c.m != null || (c.opts && c.opts.length > 0));
    const rawCard = (c) => Math.floor(c.id / 10);
    const colOf = (c) => { const x = rawCard(c); return x < 100 ? Math.floor(x / 25) : 4; };
    const rankOf = (c) => { const x = rawCard(c); if (x >= 100) return x < 104 ? 13 : 14; const k = x % 25; return k === 0 ? 0 : (k + 1) >> 1; };
    const legalSet = new Set(A.view.legal);
    const bundleOn = !!(t.bundle && !t.drawnOnly && !t.swapping);
    const byRank = new Map();
    hand.forEach((c, idx) => {
      const r = rankOf(c);
      if (!byRank.has(r)) byRank.set(r, []);
      if (byRank.get(r).length < 8) byRank.get(r).push(idx);
    });
    const bundleRanks = new Set();
    if (bundleOn) {
      for (const m of A.view.legal) {
        if (m >= 1000000) bundleRanks.add(((m - 1000000) >>> 13) & 0x1f);
      }
    }
    const inBundleGroup = (k) => {
      if (!bundleOn || k < 0 || k >= hand.length) return false;
      const r = rankOf(hand[k]);
      return bundleRanks.has(r) && (byRank.get(r) || []).includes(k);
    };
    const rawBundleSel = bundleOn && A.sel && Array.isArray(A.sel.bundle)
      ? A.sel.bundle.filter((i) => Number.isInteger(i) && i >= 0 && i < hand.length && inBundleGroup(i))
      : [];
    const bundleSel = rawBundleSel.length
      ? rawBundleSel.filter((i, idx, arr) => arr.indexOf(i) === idx && rankOf(hand[i]) === rankOf(hand[rawBundleSel[0]]))
      : [];
    const buildBundleMove = (selIdxs) => {
      if (!bundleOn || selIdxs.length < 2) return null;
      const rk = rankOf(hand[selIdxs[0]]), idxs = byRank.get(rk) || [];
      if (!bundleRanks.has(rk)) return null;
      let mask = 0;
      for (const idx of selIdxs) {
        const sub = idxs.indexOf(idx);
        if (sub < 0) return null;
        mask |= (1 << sub);
      }
      const lastIdx = selIdxs[selIdxs.length - 1], lastSub = idxs.indexOf(lastIdx);
      if (lastSub < 0) return null;
      if (rk >= 13) {
        const opts = [0, 1, 2, 3]
          .map((wcol) => [`${OCN[wcol]}にする`, 1000000 + ((rk << 13) | (wcol << 11) | (lastSub << 8) | mask)])
          .filter(([, m]) => legalSet.has(m));
        return opts.length ? { wild: true, opts } : null;
      }
      const c = colOf(hand[lastIdx]);
      const m = 1000000 + ((rk << 13) | (c << 11) | (lastSub << 8) | mask);
      return legalSet.has(m) ? { wild: false, move: m } : null;
    };
    const bundleMv = buildBundleMove(bundleSel);
    const canTap = (c, k) => ok(c) || inBundleGroup(k);
    const hid = (c) => Math.floor(c.id / 10), ids = hand.map(hid), old = st.list, was = old[old.length - 1], played = !!top && !!was && hid(was) !== hid(top), cnt1 = played ? +((/^(\d+)枚出し/.exec(t.last || '') || [])[1] || 1) : 0, back = `<span class="pc svgc">${ohCard('back')}</span>`;
    // 山から引いた枚数(出した枚数は足して考える)。recycle = 山が無くなり、捨て札を切り直して山にした
    const inc = one ? t.n.map((v, i) => Math.max(0, v - w0.n[i] + (i === by ? cnt1 : 0))) : t.n.map(() => 0), sum = inc.reduce((x, y) => x + y, 0), recycle = one && t.stock > w0.stock - sum;
    if (!top) st.list = []; else if (!was) st.list = [top]; else if (played) { const mate = by === me && cnt1 > 1 ? w0.hand.filter((c) => !ids.includes(hid(c)) && hid(c) !== hid(top)) : []; st.list = [...old, ...mate, top].slice(-7); }
    if (recycle) st.list = st.list.slice(-1);
    const seats = seatsOf(A, total, me).map((s) => seatHtml(A, s, { count: t.n[s.seat], fan: fan(A, s, t.n[s.seat], back), note: t.decl === s.seat ? 'Oh, No!' : s.seat === next ? 'NEXT' : '', noteCls: t.decl === s.seat ? 'ohno' : 'next' })).join('');
    // 引いた札が出せる時だけ案内する(QA PC-OH-02: 引いた札も出せずパスしかない時にも「引いた札だけ出せます」と出た)
    const drawnOnly = human && t.pass && hand.some((c) => c.hi && ok(c));
    const col = OCC[t.color] || '#888';
    const pile = st.list.map((c) => face('uno', c, '', `style="--r:${(DESK.jit(hid(c), 1) * 6).toFixed(1)}deg;--x:${(DESK.jit(hid(c), 2) * 4).toFixed(1)}%;--y:${(DESK.jit(hid(c), 4) * 3).toFixed(1)}%"`)).join('');
    const deep = t.stock > 12 ? 3 : t.stock > 4 ? 2 : t.stock > 0 ? 1 : 0, stack = deep ? [3, 2].filter((k) => k <= deep).map((k) => back.replace('svgc', 'svgc s' + k)).join('') + back : '<span class="pc slot"></span>', ctag = `<i style="background:${col}"></i>いまの色: ${OCN[t.color] || ''}`;
    const center = `<div class="unoc">
      <button class="ustock ${t.draw && human ? 'can' : ''}" data-draw="1" aria-label="山札から引く" ${t.draw && human ? '' : 'disabled'}>${stack}<small class="ulabel">山札${t.draw && human ? `<span class="uhint"><br>${t.pending > 0 ? `${mb(A) ? 'タップ' : 'クリック'}して${t.pending}枚引く` : mb(A) ? 'タップして引く' : 'クリックして引く'}</span>` : ''}</small></button>
      <div class="udisc" style="--uc:${col}">${pile}<small>${ctag}</small></div>
      ${t.pass && !t.draw && human && !hand.some((c, k) => canTap(c, k)) ? '<button class="upass" data-pass="1">PASS</button>' : ''}
     </div><div class="pinfo">${t.lastMover >= 0 && t.last ? `<span class="pill"><b>${esc(A.name(t.lastMover))}</b>${esc(t.last)}</span>` : ''}${t.pending > 0 ? `<span class="pill warn">次の人は${t.pending}枚引きます</span>` : ''}${drawnOnly ? '<span class="pill">引いた札だけ出せます</span>' : ''}</div>`;
    const handHtml = handRow(hand, hand.map((c, k) => {
      const bIdx = bundleSel.indexOf(k);
      const isSel = bIdx >= 0 || k === sel;
      const badge = bIdx >= 0 ? `<b class="ubord">${bIdx + 1}</b>` : '';
      return face('uno', c, `${isSel ? 'on' : ''} ${human && !canTap(c, k) ? 'no' : ''} ${human && canTap(c, k) ? 'tap' : ''} ${c.hi ? 'hi' : ''}`, `data-k="${k}"`, badge);
    }).join(''));
    const playCard = (k) => { const c = hand[k]; if (!c || !ok(c)) return; if (c.opts.length) return pickColor(A, c.opts); A.sel = null; A.play(c.m); };
    const playBundle = () => {
      if (!bundleMv) return;
      if (bundleMv.wild) return pickColor(A, bundleMv.opts);
      A.sel = null;
      A.play(bundleMv.move);
    };
    const tags0 = Array.from({ length: total }, (_, i) => noteAs(i)), inf0 = document.querySelector('#boardwrap .pinfo'), info0 = inf0 && inf0.innerHTML;
    A.board(wrap('oval uno', seats + center, handHtml), (d) => {
      if (!human) return;
      if (d.draw != null) return t.draw && A.play(t.mDraw);
      if (d.pass != null) { const b2 = document.querySelector('.upass'); if (b2) b2.classList.add('press'); return setTimeout(() => A.play(t.mPass), 170); }
      if (d.k == null) return;
      const k = +d.k, c = hand[k];
      if (!c || !canTap(c, k)) return;
      if (bundleOn && inBundleGroup(k)) {
        if (bundleSel.includes(k)) {
          if (bundleSel.length === 1 && !A.pre && ok(c)) return playCard(k);
          const nextSel = bundleSel.filter((x) => x !== k);
          A.sel = nextSel.length ? { bundle: nextSel, k: nextSel[nextSel.length - 1] } : null;
          A.sfx('TAP');
          return A.redraw();
        }
        if (bundleSel.length > 0 && rankOf(hand[bundleSel[0]]) === rankOf(c)) {
          const nextSel = [...bundleSel, k];
          A.sel = { bundle: nextSel, k };
          A.sfx('TAP');
          return A.redraw();
        }
        A.sel = { bundle: [k], k };
        A.sfx('TAP');
        return A.redraw();
      }
      if (!ok(c)) return;
      if (!A.pre || sel === k) return playCard(k);
      A.sel = { k }; A.sfx('TAP'); A.redraw();
    });
    A.drag({
      src: '.hand2 [data-k]',
      dst: '.feltin',
      getStack: (sEl) => {
        const k = +sEl.dataset.k;
        if (bundleSel.includes(k) && bundleSel.length > 1) {
          const byK = new Map([...document.querySelectorAll('#boardwrap .hand2 [data-k]')].map((el) => [+el.dataset.k, el]));
          const ordered = bundleSel.map((idx) => byK.get(idx)).filter(Boolean);
          return [sEl, ...ordered.filter((el) => el !== sEl)];
        }
        return [sEl];
      },
      drop: (sEl) => {
        const k = +sEl.dataset.k, c = hand[k];
        if (bundleSel.includes(k) && bundleSel.length >= 2 && bundleMv) return playBundle();
        if (c && ok(c)) playCard(k);
      },
    });
    // ---- 動き: 出した札が着く → 札の中の絵が動く → 引かされる人が山から 1 枚ずつ引く → 次の人の番
    if (one && !A.reduce) {
      const $$ = (q) => document.querySelector('#boardwrap ' + q), had = DESK.was, q = DESK.pose($$('.ustock .pc:last-of-type')); let E = 0, X = 0, end = 0, tc = 0, at = 40; A.land(-1);
      if (played) {
        const pcs = [...document.querySelectorAll('#boardwrap .udisc>.pc')], el = pcs[pcs.length - 1], info = window.OHINFO(top.id), sp = Math.max(.3, A.speed || 1), pen = info.kind === '+2' || info.kind === '+4', live = typeof info.kind === 'string';
        // 手を離れる時は、まだ元の絵(ワイルドは黒い札)のまま
        if (live) el.querySelector('svg').innerHTML = ohFace(info.kind, info.color, info.chosen, 0);
        E = DESK.put(by === me && cnt1 > 1 ? pcs.slice(-cnt1) : [el], by, A, { back, together: cnt1 > 1, lift: pen ? .68 : undefined, drop: A.takeDrop() }); A.land(E); A.cue('land', E + 30); end = X = tc = E;
        // 特殊カードは、場に着いてから札の中の絵が動く(ワイルド・+4 は選んだ色が真ん中から燃え広がる)。カットインが札にかぶっている間は止め、動き終わるまで次の手を待たせる
        const ms = live ? ohAnimate(el.querySelector('svg'), info.kind, info.color, info.chosen, E * sp, OHRATE / sp, () => typeof cutOn === 'function' && cutOn(), (w) => A.anim(w / sp)) / sp : 0;
        if (ms) { end = X = ms; A.anim(ms + 60); if (info.chosen >= 0) tc = E + 1100 / OHRATE; }
        // 飛ばされた人は、印がその人を飛び越える時に、手札を一度引っこめる(ほかの人は卓の外側へ、自分は手前へ)
        if (info.kind === 'skip' || (info.kind === 'rev' && total === 2)) for (let i = (by + t.dir + total) % total, k = 0; i !== by && i !== A.view.toMove && k < total; i = (i + t.dir + total) % total, k++) {
          const e = i === me ? $$('.hand2') : $$(`[data-fan="${i}"]`) || document.querySelector(`.mp-pl[data-mpseat="${i}"]`), at1 = E + (info.kind === 'skip' ? 560 : 260) / OHRATE; if (!e) continue;
          const r = e.getBoundingClientRect(), w = $$('.table').getBoundingClientRect(), dx = (r.left + r.width / 2 - w.left) / w.width - .5, dy = (r.top + r.height / 2 - w.top) / w.height - .5, v = i === me || Math.abs(dy) >= Math.abs(dx), g = i === me ? 14 : 11, off = v ? `0 ${i === me || dy > 0 ? g : -g}px` : `${dx > 0 ? g : -g}px 0`;
          e.animate([{ translate: '0 0', easing: 'cubic-bezier(.3,0,.3,1)' }, { translate: off, offset: .32 }, { translate: off, offset: .6, easing: 'cubic-bezier(.4,0,.3,1)' }, { translate: '0 0' }], { duration: 560 * A.speed, delay: at1 * A.speed, composite: 'add' }); A.anim(at1 + 560);
        }
        const uc0 = w0.uc; hold(A, tc, (m) => { const d = $$('.udisc'), s = d && d.querySelector('small'); if (!d) return; const now = d.style.getPropertyValue('--uc'), txt = s.innerHTML; d.style.setProperty('--uc', uc0); s.innerHTML = w0.tag; soon(A, m, () => { d.style.setProperty('--uc', now); s.innerHTML = txt; }); });
        at = X + (pen ? 20 : 140);
      }
      // 山が無くなった時: いちばん上の札を持ち上げ、下の捨て札をまとめて裏返して山の所へ置き、切る
      if (recycle) {
        const T = FLY.clear(old.slice(0, played ? undefined : -1).map((c) => { const p = had && had.field.get('u' + hid(c)); return p && { r: p, html: p.html }; }), q, A, { delay: at, back }), e = $$('.udisc>.pc:last-of-type'), p = DESK.pose(e);
        if (T) { const U = T - at + 90; A.sfx('DEAL', at + 60, { volume: .5 }); A.sfx('CARD', T, { volume: .6 }); FLY.act(e, p, A, { front: FLY.look(e), T: U, delay: at, nat: { w: e.offsetWidth, h: e.offsetHeight }, q: (x) => ({ x: p.w * .1 * Math.sin(Math.PI * x), y: 0, z: p.h * .34 * Math.sin(Math.PI * Math.min(1, x * 1.02)), r: p.rot }) });
          const S1 = FLY.shuffle({ ...q, rot: 0 }, A, { back, delay: T + 10, count: t.stock + sum, times: 3, wait: true, sound: (n, v) => A.sfx(n, 0, { volume: v }) }); hold(A, S1, (m) => { const l = [...document.querySelectorAll('#boardwrap .ustock .pc')]; l.forEach((x) => { x.style.visibility = 'hidden'; }); A.later(m, () => l.forEach((x) => { x.style.visibility = ''; })); }); at = S1 + 60; }
      }
      // 山から 1 枚ずつ引く。自分は手前へ起こして顔を見ながら手札へ差し込み、ほかの人は伏せたまま手元へ引き寄せる
      if (sum) A.cue('pay', at - 20);
      const late = {}; [...inc.keys()].sort((x, y) => (y === by) - (x === by)).forEach((seat) => {
        const k = inc[seat], n0 = t.n[seat] - k, T = []; if (!k) return; late[seat === me ? 'hand' : seat] = at - 30;
        const fan1 = $$(`[data-fan="${seat}"]`), cs = fan1 ? [...fan1.children] : [], more = Math.max(0, cs.length - Math.min(13, n0)), els = seat === me ? [...document.querySelectorAll('#boardwrap .hand2 [data-cc]')].filter((e) => !w0.hand.some((c) => 'u' + hid(c) === e.dataset.cc)) : [];
        for (let i = 0; i < k; i++) {
          const go = at + i * (k > 2 ? 140 : 165), e = els[i]; let x = 0;
          if (e) { const a = e.animate([{ transform: 'translateY(-16%)' }, { transform: 'translateY(-16%)' }], { duration: 60000 }); x = FLY.draw(e, q, A, { back, delay: go }); A.anim(x + 260); A.later(x + 90, () => { if (a.playState === 'idle') return; a.cancel(); e.animate([{ transform: 'translateY(-16%)' }, { transform: 'none' }], { duration: 150 * A.speed, easing: 'cubic-bezier(.4,0,.3,1)' }); }); }
          else { const c = i >= k - more ? cs[cs.length - k + i] : null; x = FLY.pass([c ? { el: c, from: q, html: back } : { to: DESK.seatPose(document.getElementById('boardwrap'), seat, i), from: q, html: back }], A, { delay: go }); }
          T.push(x); A.sfx('DEAL', go + 30, { volume: .5 }); A.sfx('CARD', x, { volume: .32 });
        }
        const E1 = T[k - 1]; hold(A, E1, (m) => { const e = $$(`.tseat[data-seat="${seat}"] .left .num`), now = E1 - m; if (!e) return; e.textContent = n0 + T.filter((x) => x <= now).length; T.forEach((x, i) => { if (x > now) soon(A, x - now, () => { e.textContent = n0 + i + 1; }); }); });
        end = Math.max(end, E1); at = E1 + 60;
      }); DESK.settleAt(late);
      if (M === 1 && !played) { end = DESK.say(by, 'パス', A, { hold: 260, wait: 170 }) + 30; A.sfx('DEAL', end * .2, { volume: .6 }); }
      if (M === 2 && !played && typeof S !== 'undefined' && S.set && !S.set.cutin) end = DESK.say(by, 'Oh, No!', A) + 30;   // カットインを出す時は、そちらで言う
      const E2 = Math.max(end, 30); turnAt(A, E2); for (let i = 0; i < total; i++) tagAt(A, i, tags0[i], E2); keepOld(A, () => $$('.pinfo'), info0, E || Math.max(30, at - 200)); hold(A, E2, (m) => DESK.moving(A, m));
    }
    st.w = { mv, me, n: t.n.slice(), stock: t.stock, to: A.view.toMove, hand, uc: col, tag: ctag };
    if (t.swapping && human && t.swap.length && !A.sheetOpen()) sheetBtns(A, '手札を取りかえる相手を選ぶ', t.swap.map((p) => [`${A.name(p)}(${t.n[p]}枚)`, t.mSwap + p]));
    const acts = [];
    if (bundleOn && bundleSel.length >= 2) {
      acts.push({ label: `まとめ出し(${bundleSel.length}枚)`, enabled: human && !!bundleMv, cls: 'bundle gold', fn: () => playBundle() });
      acts.push({ label: '選び直す', enabled: human, cls: '', fn: () => { A.sel = null; A.redraw(); } });
    } else if (bundleOn && bundleSel.length === 1) {
      acts.push({ label: '1枚で出す', enabled: human && ok(hand[bundleSel[0]]), cls: 'gold', fn: () => playCard(bundleSel[0]) });
    } else if (A.pre) {
      acts.push({ label: '出す', enabled: human && sel >= 0 && ok(hand[sel]), cls: '', fn: () => playCard(sel) });
    }
    acts.push({ label: 'パス', move: t.mPass, enabled: human && t.pass, cls: '' });
    acts.push({ label: 'Oh, No!', move: t.mDeclare, enabled: human && t.declare, cls: 'ohno' });
    A.acts(acts);
  }

  // ワイルドの色を選ぶ(大きな 4 色のボタン)
  if (window.DESK) {
    DESK.HOW.uno = { skip: '.udisc>.pc' };
    // 残りの束を山に置いてから、いちばん上の 1 枚をめくって場に置く
    DESK.after.uno = (w, A, t, { poses, sound, back, later, put }) => {
      const e = w.querySelector('.udisc>.pc'), st = w.querySelector('.ustock .pc:last-of-type'); if (!e || !st) return t;
      const d = e.parentElement, T = FLY.draw(e, poses.get(st), A, { back, delay: put + 90, lift: .34, wait: true }); later(put + 120, () => sound('DEAL', .4)); d.classList.add('blank'); st.parentElement.classList.add('blank'); A.later(put, () => st.parentElement.classList.remove('blank')); A.later(T, () => { d.classList.remove('blank'); sound('CARD', .55); }); return Math.max(t, T + 40);
    };
  }
  function pickColor(A, opts) {
    const colorOfMove = (m) => (m >= 1000000 ? (((m - 1000000) >>> 11) & 3) : (m % 4));
    A.sheet(`<h2>ワイルド: 色を選ぶ</h2><div class="cpick">${opts.map(([, m]) => { const ci = colorOfMove(m); return `<button class="cbtn" data-m="${m}" style="--c:${OCC[ci]}">${OCN[ci]}</button>`; }).join('')}</div><div class="btns"><button class="btn" data-sheetback>キャンセル</button></div>`,
      (box) => box.querySelectorAll('button[data-m]').forEach((x) => (x.onclick = () => { A.closeSheet(); A.sel = null; (A.playSoon || A.play)(+x.dataset.m); })));
  }

  // ------------------------------------------------------------ 花札(こいこい)
  const LIGHTS = new Set([0, 8, 28, 40, 44]), ANIMALS = new Set([4, 12, 16, 20, 24, 32, 36, 41, 29]), RIBBONS = new Set([1, 5, 9, 13, 17, 21, 25, 33, 37, 42]);
  const kindOf = (c) => LIGHTS.has(c) ? 0 : ANIMALS.has(c) ? 1 : RIBBONS.has(c) ? 2 : 3;
  let hanaSlots = { h: -1, a: [] };
  const HORDER = [0, 6, 1, 7, 2, 8, 3, 9, 4, 10, 5, 11];
  // 場札の置き場所: 取られた所は空けたままにして、残りの札を動かさない。新しい札は空いた所に入る
  function hanaPlace(A, ids) {
    if (hanaSlots.h !== A.handle) hanaSlots = { h: A.handle, a: [] };
    const a = hanaSlots.a.map((id) => (ids.includes(id) ? id : null));
    for (const id of ids) if (!a.includes(id)) { let k = HORDER.find((i) => a[i] == null); if (k == null) { k = 12; while (a[k] != null) k++; } a[k] = id; }
    while (a.length < 12) a.push(null); while (a.length > 12 && a[a.length - 1] == null) a.pop();
    return (hanaSlots.a = Array.from(a, (x) => x ?? null));
  }
  function hana(b, A) {
    const t = b.tbl, me = A.mySeat, opp = 1 - me, human = A.view.human;
    // 終わった後は、最後に遊んだ局の番号のまま(QA 2026-12-04: 3 局の設定で終わると「4局目」と出ていた)
    A.round(`${A.view.outcome ? t.round : t.round + 1}局目`);
    A.strip(b.scores.map((s, i) => `<div class="pl${s.turn ? ' turn' : ''}">${i === me ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${t.dealer === i ? '親' : '子'}${t.called.includes(i) ? '・こいこい' : ''}</span></span><span class="num">${t.pts[i]}<small>文</small></span></div>`).join(''));
    const field = zoneOf(b, /^場札/).cards, hand = zoneOf(b, /^あなたの手札/).cards;
    const sel = A.sel && A.sel.k != null && A.sel.k < hand.length ? A.sel.k : -1;
    const movesOf = (c) => (c.m != null ? [c.m] : c.opts.map((o) => o[1]));
    // 選んだ手札と合う場札(同じ月)。山から引いた札が 2 枚と合う時は、取る札を選ぶ
    const tgt = new Map();
    if (human && t.phase === 0 && sel >= 0) for (const m of movesOf(hand[sel])) { const f = (m - t.mPlay) % 64 - 1; if (f >= 0) tgt.set(f, m); }
    // 同じ月の場札が 3 枚ある時は、出すと 3 枚とも取る(手の番号は「場に出す」と同じなので、場札から見分ける)
    if (human && t.phase === 0 && sel >= 0 && !tgt.size && hand[sel].id != null) {
      const same = field.filter((c) => c.id >> 2 === hand[sel].id >> 2), ms = movesOf(hand[sel]);
      if (same.length === 3 && ms.length === 1) same.forEach((c) => tgt.set(c.id, ms[0]));
    }
    if (human && t.phase === 1) for (const m of A.view.legal) { const f = m - t.mTake - 1; if (f >= 0) tgt.set(f, m); }
    const caps = (p, cls) => { const g = [[], [], [], []]; t.cap[p].forEach((c) => g[kindOf(c)].push(c)); return `<div class="hcap ${cls}">${['光', 'タネ', '短冊', 'カス'].map((n, k) => `<div class="hgrp"><small>${n} ${g[k].length}</small><div style="--n:${g[k].length || 1}">${g[k].map((c) => `<span class="pc svgc hana mini" data-cap="${c}">${window.HANA(c)}</span>`).join('')}</div></div>`).join('')}</div>`; };
    const hinfo = String(b.info || '').replace(/^\d+局目[・\s]*/, ''); // 何局目かは左上の札に出ている
    const nfF = fresh(A, 'hf', field.map((c) => c.id)), nfC = fresh(A, 'hc' + me, t.cap[me]), nfO = fresh(A, 'ho', t.cap[opp]);
    const table = `<div class="hopp"><span class="face">${esc(A.name(opp)[0])}</span><b>${esc(A.name(opp))}</b><span class="hbacks">${Array.from({ length: t.opp }, () => '<span class="pc hback mini"></span>').join('')}</span></div>
      ${caps(opp, 'top')}
      <div class="hmid"><div class="hstock"><span class="pc hback"></span><small>山札 ${t.stock}</small>${t.drawn >= 0 ? `<span class="pc svgc hana drawn" data-cid="${t.drawn}">${window.HANA(t.drawn)}</span>` : ''}</div>
       <div class="hfield">${hanaPlace(A, field.map((c) => c.id)).map((id) => { const c = id == null ? null : field.find((x) => x.id === id); return c ? face('hanafuda', c, `${tgt.has(c.id) ? 'can tap' : ''} ${nfF.includes(c.id) ? 'new' : ''}`, `data-tgt="${c.id}" data-cid="${c.id}"`) : '<i class="hgap"></i>'; }).join('')}</div></div>
      ${caps(me, 'bottom')}${hinfo ? `<div class="pinfo hinfo">${esc(hinfo)}</div>` : ''}`;
    const handHtml = handRow(hand, hand.map((c, k) => face('hanafuda', c, `${k === sel ? 'on' : ''} ${human && t.phase === 0 && movesOf(c).length ? 'tap' : ''}`, `data-k="${k}" data-cid="${c.id}"`)).join(''), 'hanah');
    const was = new Map(nowAt(A, '.tw.hanat [data-cid]').map((g) => [+g.id, g])), oppHand = document.querySelector('#boardwrap .hbacks .pc:last-child'), oppR = oppHand && oppHand.getBoundingClientRect();
    A.board(wrap('rect hanat', table, handHtml), (d) => {
      if (!human) return;
      if (d.tgt != null && tgt.has(+d.tgt)) { const m = tgt.get(+d.tgt); A.sel = null; return A.play(m); }
      if (d.k == null || t.phase !== 0) return; const k = +d.k, ms = movesOf(hand[k]); if (!ms.length) return;
      if (ms.length === 1 && (!A.pre || sel === k)) { A.sel = null; return A.play(ms[0]); }
      A.sel = sel === k ? null : { k }; A.sfx('TAP'); A.redraw();
    });
    A.drag({ src: '.hand2 [data-k]', dst: '[data-tgt], .feltin', drop: (sEl, dEl) => { if (t.phase !== 0) return; const k = +sEl.dataset.k, ms = movesOf(hand[k]);
      const tid = dEl.dataset.tgt != null ? +dEl.dataset.tgt : -1; const hit = ms.find((m) => (m - t.mPlay) % 64 - 1 === tid); const plain = ms.find((m) => (m - t.mPlay) % 64 === 0);
      const m = hit != null ? hit : ms.length === 1 ? ms[0] : plain; if (m != null) { A.sel = null; A.play(m); } } });
    const dKey = A.handle + ':hd', newDraw = t.drawn >= 0 && prev[dKey] !== t.drawn; prev[dKey] = t.drawn;
    if (!A.reduce && was.size) {
      // 手札(または山からめくった札)を場に出す → 合う札に重ねる → 取り札へ運ぶ → 次の札を山からめくる
      const wr = document.getElementById('boardwrap'), one = (sel) => wr.querySelector(sel), box = (e) => e && e.getBoundingClientRect();
      const wrR = wr.getBoundingClientRect(), wrBox = { s: wrR, z: wrR.width / (wr.offsetWidth || wrR.width) || 1 };
      const FULL = (id) => `<span class="pc svgc hana" style="width:100%;height:100%;margin:0">${window.HANA(id)}</span>`, size = (r, w) => ({ left: r.left + (r.width - w.width) / 2, top: r.top + (r.height - w.height) / 2, width: w.width, height: w.height });
      const got = nfC.length ? nfC : nfO, card0 = box(one('.hfield .pc') || one('.hstock .pc')), start = (id) => (was.get(id) || {}).r || oppR; let next = 0;
      // 先に行き先の要素・位置を全部測ってから写しを置く(ループ内の強制レイアウトを防ぐ)
      const capEl = new Map(), capBox = new Map();
      if (got.length && got.length < 6 && card0) for (const id of got) { const el = one(`[data-cap="${id}"]`); if (el) { capEl.set(id, el); capBox.set(id, box(el)); } }
      const fldEl = new Map(), fldBox = new Map();
      for (const id of nfF.slice(0, 2)) { const el = one(`.hfield [data-cid="${id}"]`); if (el) { fldEl.set(id, el); fldBox.set(id, box(el)); } }
      const drEl = newDraw ? one('.hstock .drawn') : null, drSt = drEl ? box(one('.hstock .pc.hback')) : null, drTo = drEl ? box(drEl) : null;
      const carry = (id, stops, el) => { if (!el || !stops[0].r) return; const d = FLY.copy(wr, FULL(id), size(stops[0].r, card0), wrBox); d.style.zIndex = 20; el.style.visibility = 'hidden'; FLY.route(d, stops, A); setTimeout(() => { el.style.visibility = ''; d.remove(); }, stops[stops.length - 1].t * A.speed); return d; };
      if (got.length && got.length < 6 && card0) {
        const c0 = got[0], ms = got.slice(1), m0 = ms.length && was.get(ms[0]) ? was.get(ms[0]).r : card0, put = { left: m0.left + card0.width * .2, top: m0.top + card0.height * .16, width: card0.width, height: card0.height };
        const from = start(c0), at = 260, go = 480, ar = 820; A.sfx('PLACE', at - 20, { volume: .8 }); A.sfx('CARD', go + 40, { volume: .5 });
        ms.forEach((id) => { const g = was.get(id), to = capBox.get(id); if (g && to) carry(id, [{ r: g.r, t: 0 }, { r: g.r, t: go }, { r: to, t: ar }], capEl.get(id)); });
        const to = capBox.get(c0), d = from && to && carry(c0, [{ r: from, t: 0 }, { r: put, t: at }, { r: put, t: go }, { r: to, t: ar }], capEl.get(c0));
        if (d && !was.has(c0)) FLY.open(d, '<span class="pc hback" style="width:100%;height:100%"></span>', A, { ms: at });
        next = ar;
      }
      nfF.slice(0, 2).forEach((id) => { const to = fldBox.get(id), from = start(id); if (!to || !from) return; const d = carry(id, [{ r: from, t: 0 }, { r: to, t: 260 }], fldEl.get(id)); if (d && !was.has(id)) FLY.open(d, '<span class="pc hback" style="width:100%;height:100%"></span>', A, { ms: 240 }); A.sfx('PLACE', 240, { volume: .8 }); next = Math.max(next, 300); });
      if (drEl && drSt) { const d = FLY.copy(wr, FULL(t.drawn), size(drSt, card0 || drTo), wrBox); d.style.zIndex = 19; drEl.style.visibility = d.style.visibility = 'hidden'; setTimeout(() => { d.style.visibility = ''; }, next * A.speed); FLY.route(d, [{ r: drSt, t: 0 }, { r: drTo, t: 300 }], A, { delay: next }); FLY.open(d, '<span class="pc hback" style="width:100%;height:100%"></span>', A, { delay: next, ms: 300 }); A.sfx('CARD', next, { volume: .6 }); setTimeout(() => { drEl.style.visibility = ''; d.remove(); }, (next + 300) * A.speed); }
    }
    const acts = b.buttons.filter((x) => t.phase !== 1 || x.m === 10000).map((x) => ({ label: x.label, move: x.m, enabled: human, cls: x.label === 'こいこい' ? 'ohno' : t.phase === 1 && x.m === 10000 ? 'gold' : undefined }));
    if (t.phase === 1 && human && tgt.size && !MOBUI.on()) acts.push({ label: '光っている場札から、取る札を選んでください', enabled: false, cls: '' });
    if (t.phase === 0 && human && sel >= 0 && hand[sel]) { const ms = movesOf(hand[sel]); const plain = ms.find((m) => (m - t.mPlay) % 64 === 0); if (ms.length === 1) acts.push({ label: tgt.size ? '合わせて取る' : '場に出す', enabled: true, cls: 'gold', fn: () => { A.sel = null; A.play(ms[0]); } }); else if (plain != null) acts.push({ label: '場に出す', enabled: true, cls: '', fn: () => { A.sel = null; A.play(plain); } }); }
    A.acts(acts);
    // 局の終わり(役・点): 押すまで次の局へ進まない(QA 2026-12-04: CPU が「次へ」を押して数秒で次の局になり、内訳が見られなかった)
    if (t.phase === 3 && t.result) {
      const key = A.handle + ':' + t.round;
      if (!hanaSeen.has(key)) {
        hanaSeen.add(key);
        const txt = String(t.result).replace(/(\d+)番/g, (m, k) => (A.view.seats[+k - 1] ? A.name(+k - 1) : m));
        const canNext = human && A.view.legal.includes(2);
        setTimeout(() => A.result(`<h2>${t.round + 1}局目の結果</h2><p>${esc(txt)}</p><div class="rscore num">${[me, opp].map((i) => `<span>${esc(A.name(i))} <b>${t.pts[i]}文</b></span>`).join('')}</div><div class="btns"><button class="btn gold" id="hanaNext">次の局へ</button></div>`, (box) => {
          const ok = box.querySelector('#hanaNext'); if (!ok) return; setTimeout(() => ok.focus(), 0);
          ok.onclick = () => { A.closeSheet(); const v = typeof view !== 'undefined' ? view : null; if (v && v.human && v.board && v.board.tbl && v.board.tbl.phase === 3 && v.board.tbl.round === t.round && v.legal.includes(2)) A.play(2); };
        }), 0);
      }
    }
  }
  const hanaSeen = new Set();

  // ------------------------------------------------------------ ポーカー・テキサスポーカーのチップ
  // 1 枚ずつが実物の大きさの丸い札で、重ねた枚数(k)だけ側面が見える。chK = 賭けた額の枚数・chN = 場の山の枚数。山は、増えるごとに決まった順で積む(前の山はそのまま)
  const ck = (k, at = '') => `<em class="ck k${k}${lastA && lastA.game === 'poker' ? ' cb' : ''}" ${at}></em>`, chK = (n) => (n > 0 ? Math.min(8, 1 + Math.round(Math.max(0, Math.log2(n / 10)))) : 0), chN = (n) => (n <= 0 ? 0 : n <= 60 ? Math.ceil(n / 10) : Math.min(24, Math.round(6 + 4 * Math.log2(n / 60))));
  const HXY = [[-.98, -.34], [.03, -.4], [1, -.3], [-1.47, .3], [-.5, .24], [.5, .31], [1.46, .22]], HSEQ = [4, 5, 1, 3, 6, 0, 2, 4, 1, 5, 2, 0, 3, 6, 1, 4, 5, 0, 2, 6, 4, 1, 3, 5], CT = .14;   // 置き場所(チップの幅が 1)・積む順・チップの厚み
  const heapOf = (n) => { const k = HXY.map(() => 0), at = []; for (let c = 0; c < n; c++) { const s = HSEQ[c]; at.push({ x: HXY[s][0], y: HXY[s][1], s, j: k[s]++ }); } return { k, at }; };
  const heapHtml = (n) => `<span class="heap">${heapOf(n).k.map((k, s) => (k ? ck(k, `data-slot="h${s}" style="--x:${HXY[s][0]};--y:${HXY[s][1]}"`) : '')).join('')}</span>`;
  const betHtml = (n, seat) => `<span class="chips pkb ${n ? '' : 'nil'}" data-bet="${seat}">${ck(chK(n) || 1)}<b class="num">${n || ''}</b></span>`;
  const potHtml = (pot, heap, cls) => `<div class="pot ${cls} ${pot ? '' : 'nil'}"><span class="chips big">${heapHtml(chN(heap))}<b class="num">${pot}</b></span><small>ポット</small></div>`;
  const midOf = (e) => { const r = e && e.getBoundingClientRect(); return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, r } : null; };
  // 賭けた所(重なりのいちばん下のチップの真ん中)・場の山の真ん中と、チップの幅(画面の px)
  const heapAt = () => { const q = midOf(document.querySelector('#boardwrap .heap')); return q && { x: q.x, y: q.y, D: q.r.width / 4 }; };
  const betAt = (seat, D) => { const e = document.querySelector(`#boardwrap [data-bet="${seat}"] .ck`), q = midOf(e); return q && { x: q.x, y: q.y + (+/k(\d)/.exec(e.className)[1] - 1) * CT * D }; };
  // 席 i の人の持ち点のある所: 名札の下(自分は、手札の後ろ)。q = 行き先。clip = 見えてよい所
  function bank(A, i, q, D) {
    const e = document.querySelector(`.mp-pl[data-mpseat="${i}"]`) || document.querySelector(`#boardwrap .tseat[data-seat="${i}"] .tplate`), g = e && DESK.gate(e), I = Infinity, lim = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
    if (!g) { const T = document.querySelector('#boardwrap .tw .table').getBoundingClientRect(), h = [...document.querySelectorAll('#boardwrap .hand2 .pc')].map((c) => c.getBoundingClientRect().top), y = Math.max(T.bottom - 4, h.length ? Math.min(...h) + 4 : 0); return { x: T.left + T.width / 2, y: y + D * .8, clip: [-I, -I, I, y] }; }
    const r = e.getBoundingClientRect(), v = g[1] > -I || g[3] < I;
    return { x: v ? lim(q.x, r.left + D * .7, r.right - D * .7) : g[0] > -I ? g[0] - D * .8 : g[2] + D * .8, y: !v ? lim(q.y, r.top + D * .4, r.bottom - D * .6) : g[1] > -I ? g[1] - D * .8 : g[3] + D * .8, clip: g };
  }
  // チップを動かす。jobs = [{ a: 前の所, b: 着く所, j0・j1: 何枚目の高さか, k: 重ねた枚数, at: 始める時刻, ms, push: 手で押して寄せる(無ければ、指で前へはじく) }]。返り値は全部が着く時刻
  function chipFly(A, jobs, D, clip, until = 0) {
    const s = jobs.length && !A.reduce && FLY.sky(); if (!s) return 0; const box = document.createElement('div'), R = s.el.getBoundingClientRect(), d = D / s.z, N = 12, lerp = (a, b, t) => a + (b - a) * t; let end = 0;
    box.className = 'chip-air'; box.style.setProperty('--cd', d.toFixed(2) + 'px'); if (clip) box.style.clipPath = `inset(${[clip[1] - R.top, R.right - clip[2], R.bottom - clip[3], clip[0] - R.left].map((v) => (Number.isFinite(v) ? v / s.z : -999).toFixed(1) + 'px').join(' ')})`;
    const go = jobs.map((o) => {
      const e = document.createElement('div'), fr = [], pre = o.push ? 24 : 0, L = o.ms + pre; // 置いてあるチップを動かす時は、その上に少し前から重ねておく(替わる時に 1 コマ消えないように)
      e.innerHTML = ck(o.k || 1); box.append(e); end = Math.max(end, o.at + o.ms);
      for (let i = 0; i <= N; i++) {
        const t = i / N, u = o.push ? FLY.hand(t) : 1 - Math.pow(1 - t, 2.1), lv = lerp(o.j0 || 0, o.j1 || 0, o.push ? Math.max(0, (u - .55) / .45) : Math.min(1, t / .62)) * CT * D, up = o.push ? 0 : D * .5 * Math.sin(Math.PI * Math.min(1, t / .74));
        fr.push({ transform: `translate3d(${((lerp(o.a.x, o.b.x, u) - s.x) / s.z - d / 2).toFixed(1)}px,${((lerp(o.a.y, o.b.y, u) - lv - up - s.y) / s.z - d / 2).toFixed(1)}px,0)`, opacity: 1, offset: (pre + t * o.ms) / L });
      }
      return () => e.animate([{ ...fr[0], opacity: 0, offset: 0 }, { ...fr[0], offset: .0001 }, ...fr.slice(pre ? 0 : 1)], { duration: L * A.speed, delay: (o.at - pre) * A.speed, fill: 'both' });
    });
    s.el.append(box); go.forEach((f) => f()); A.anim(end); A.later(Math.max(end, until), () => box.remove()); return end;
  }
  // 盤の中の物を、時刻ごとに決めた見た目にしておく。list = [[html, この時刻まで], …](最後の後は、今の物)
  const steps = (A, find, list) => list.length && hold(A, list[list.length - 1][1], (m) => {
    const el = find(), T = list[list.length - 1][1], now = T - m; if (!el) return; let o = el;
    const show = (html) => { if (!o.isConnected) return; let e = el; if (html != null) { const d = document.createElement('div'); d.innerHTML = html; e = d.firstElementChild; e._tmp = 1; } if (e !== o) { o.replaceWith(e); o = e; } };
    list.forEach(([h, t], i) => { const s = i ? list[i - 1][1] : 0; if (t <= now) return; if (s <= now) show(h); else soon(A, s - now, () => show(h)); }); soon(A, m, () => show(null));
  });
  const clack = (A, at, n, v = .5) => { for (let i = 0; i < Math.min(n, 4); i++) A.sfx('CHIP', at + i * 46, { volume: v * (1 - i * .12), rate: 1 + .05 * ((i * 7) % 3 - 1) }); };
  // 賭ける: 名札の下から、賭けた所(横持ちのスマホは、そのまま場の山。heap = 山の [前, 後] の額)へ 1 枚ずつ前へ出し、前に賭けた分の上に重ねる
  function chipBet(A, seat, was, now, at = 0, { heap = null, until = 0 } = {}) {
    const H = heapAt(), Q = H && betAt(seat, H.D), B = Q || H; if (!B) return at; const k0 = Q ? chK(was) : 0, n = Math.max(1, (Q ? chK(now) : chK(now - was)) - k0), F = bank(A, seat, B, H.D), ms = 215 + Math.sqrt(Math.hypot(F.x - B.x, F.y - B.y) / H.D) * 36, to = !Q && heap ? heapOf(Math.max(1, chN(heap[1]))).at : null, h0 = to ? chN(heap[0]) : 0;
    const spot = (i) => { const q = to && to[Math.min(to.length - 1, h0 + i)]; return q ? { b: { x: H.x + q.x * H.D, y: H.y + q.y * H.D }, j1: q.j } : { b: B, j1: k0 + i }; };
    const end = chipFly(A, Array.from({ length: n }, (_, i) => ({ a: { x: F.x + DESK.jit(seat * 9 + i, 3) * H.D * .3, y: F.y }, ...spot(i), at: at + i * 46, ms })), H.D, F.clip, until); clack(A, at + ms * .78, n); return end;
  }
  // チェック・替えない: 卓を指で 2 回たたく
  const knock = (A) => { A.sfx('WOOD', 20, { volume: .34, rate: .72 }); A.sfx('WOOD', 150, { volume: .28, rate: .7 }); return 170; };
  // 降りる: 手札をそろえ、伏せたまま捨て札の山(to)へ押し出す。返り値は着く時刻
  function foldCards(A, by, cards, to) {
    const one = (q) => document.querySelector('#boardwrap ' + q), D = DESK.pose(one(to)), back = pc(-1), fan0 = (DESK.was && DESK.was.fans.get(String(by))) || []; A.sfx('DEAL', 60, { volume: .6 });
    const end = by === A.mySeat ? FLY.clear(cards.map((c) => ({ r: DESK.was && DESK.was.hand.get(String(c)), html: pc(c) })).filter((q) => q.r), D, A, { back }) : FLY.collect(fan0.map((r) => ({ r, html: back })), D, A, { spread: .02, lift: .05 });
    putOut(A, to, end); hold(A, end, (m) => { const e = one(`.tseat[data-seat="${by}"]`); if (e) { e.classList.remove('dim'); soon(A, m, () => e.classList.add('dim')); } }); return end;
  }
  // 捨て札の山に着くまで、着いた後の札を出さない
  const putOut = (A, q, T) => { A.sfx('CARD', T, { volume: .5 }); hold(A, T, (m) => { const e = document.querySelector('#boardwrap ' + q); if (!e) return; e.style.visibility = 'hidden'; A.later(m, () => { e.style.visibility = ''; }); }); };
  // 親の札は、次の親の前へ机の上をすべらせて渡す(d0 = 前の所)
  function dlrSlide(d0) { const A = lastA, e = document.querySelector('#boardwrap .pkd .dlr'); if (!d0 || !e) return; const r = e.getBoundingClientRect(), z = r.width / (e.offsetWidth || r.width) || 1; e.animate([{ transform: `translate(${(d0.left - r.left) / z}px,${(d0.top - r.top) / z}px)` }, { transform: 'none' }], { duration: 420 * A.speed, easing: 'cubic-bezier(.3,.1,.25,1)' }); }
  // 寄せる: 賭けた分 [[席, 額], …] を、いっしょに場の山へ押して寄せる
  function chipSweep(A, bets, heap0, heap1, at) {
    const H = heapAt(), n0 = chN(heap0), n1 = chN(heap1), to = heapOf(Math.max(1, n1)).at, l = []; if (!H) return at; for (let j = 0; j < 8; j++) bets.forEach(([i, v]) => { const p = j < chK(v) && betAt(i, H.D); if (p) l.push({ p, j }); }); if (!l.length) return at;
    const jobs = l.map(({ p, j }, c) => { const q = to[Math.min(to.length - 1, n1 > n0 ? n0 + Math.floor(c * (n1 - n0) / l.length) : n1 - 1)]; return { a: p, b: { x: H.x + q.x * H.D, y: H.y + q.y * H.D }, j0: j, j1: q.j, at: at + j * 9, ms: 360, push: 1, s: q }; }).sort((a, b) => a.s.y - b.s.y || a.s.j - b.s.j);
    const end = chipFly(A, jobs, H.D); clack(A, end - 70, Math.ceil(l.length / 2), .55); return end;
  }
  // 勝った人へ: 場の山を、両手で押して渡す。分ける時は、山を分けて渡す
  function chipWin(A, heap, win, at, pay = null) {
    const H = heapAt(), g = heapOf(chN(heap)); if (!H || !win.length) return at; let end = at; const st = g.k.map((k, s) => ({ k, s })).filter((q) => q.k).sort((a, b) => HXY[a.s][1] - HXY[b.s][1]);
    const sum = pay ? win.reduce((p, w) => p + pay[w], 0) : 0, got = win.map(() => 0), own = st.map(({ k }) => { let b = 0; win.forEach((w, i) => { const want = (j) => (pay ? pay[win[j]] / sum * chN(heap) : chN(heap) / win.length) - got[j]; if (want(i) > want(b)) b = i; }); got[b] += k; return b; });
    win.forEach((w, i) => { const F = bank(A, w, H, H.D), ms = 400 + Math.sqrt(Math.hypot(F.x - H.x, F.y - H.y) / H.D) * 34; end = Math.max(end, chipFly(A, st.filter((_, c) => own[c] === i).map(({ k, s }) => ({ k, a: { x: H.x + HXY[s][0] * H.D, y: H.y + HXY[s][1] * H.D }, b: { x: F.x + HXY[s][0] * H.D * .8, y: F.y + HXY[s][1] * H.D * .5 }, at, ms, push: 1 })), H.D, F.clip)); });
    clack(A, at + 50, 2, .4); clack(A, end - 130, 4, .6); return end;
  }
  // 参加料: 切っている間に、全員が 1 枚ずつ場へ出す
  function chipAnte(A, seats, { later }, at) {
    const H = heapAt(), pot = document.querySelector('#boardwrap .pot'); if (!H || !pot || !seats.length) return; const to = heapOf(seats.length).at, end = at + (seats.length - 1) * 85 + 400;
    seats.forEach((i, c) => { const q = { x: H.x + to[c].x * H.D, y: H.y + to[c].y * H.D }, F = bank(A, i, q, H.D), t = at + c * 85; chipFly(A, [{ a: F, b: q, j1: to[c].j, at: t, ms: 400 }], H.D, F.clip, end); clack(A, t + 300, 1, .45); });
    later(end, () => pot.classList.remove('blank'));
  }

  // ------------------------------------------------------------ ポーカー(5 枚を 1 回替える)
  // w = 前に描いた時の様子・outs = 捨て札の山・s = 勝負が終わった場面(規則の側は、もう次のゲームを配り終えている。「次のゲームへ」を押すまで、手札を開いた卓を見せる)
  let pkSt = { h: -1 }; const pkSeen = new Set();
  function drawPoker(b, A) {
    const B = b.tbl, me = A.mySeat, mv = A.view.moves, total = B.chips.length; if (pkSt.h !== A.handle) pkSt = { h: A.handle, w: null, outs: [], s: null };
    const st = pkSt, w0 = st.w && st.w.me === me && st.w.mv <= mv && !st.w.s ? st.w : null, one = !!w0 && mv === w0.mv + 1, by = one ? w0.to : -1, M = one ? A.lastMove : -1, t0 = w0 && w0.t, over = one && B.hand > t0.hand, key = A.handle + ':' + B.hand;
    if (st.s && (st.s.mv !== mv || st.s.me !== me)) { st.s = null; st.outs = []; }
    // 払った額(最後のコールは、次のゲームの分と混ざるので、賭けの決まりから出す)
    const paid = !one || t0.phase === 1 || (M !== 1 && M !== 2) ? 0 : over ? Math.min(Math.max(...t0.bets) - t0.bets[by], t0.chips[by]) : t0.chips[by] - B.chips[by];
    if (!st.s && (over || (B.prev && !pkSeen.has(key)))) {
      const low = B.chips.findIndex((v, i) => !v && !B.fold[i]), ante = (i) => (!B.prev || B.fold[i] ? 0 : i === low ? B.pot - 10 * (B.fold.filter((f) => !f).length - 1) : 10), chips = B.chips.map((v, i) => v + ante(i)), win = B.prevWin || chips.map((v, i) => i).filter((i) => w0 && chips[i] > t0.chips[i]);
      st.s = { mv, me, win, next: !!B.prev, t: { ...B, cards: B.prev || B.cards, fold: B.prevFold || B.fold, bets: B.bets.map(() => 0), act: B.bets.map(() => ''), pot: 0, chips, dealer: w0 ? t0.dealer : B.dealer, phase: 2, hand: B.hand - 1 } };
    }
    const S = st.s, t = S ? S.t : B, human = A.view.human && !S, fold = (p) => t.fold[p], direct = mb(A) && !!document.querySelector('.play-screen.mp-h');
    A.round(`${t.hand + 1}ゲーム目${S ? '' : `・${['1回目の賭け', '札の交換', '2回目の賭け'][t.phase] || ''}`}`);
    A.strip(b.scores.map((s, i) => `<div class="pl${!S && s.turn ? ' turn' : ''} ${fold(i) ? 'dimmed' : ''}">${i === me ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}${t.dealer === i ? ' ' + dlr(A) : ''}</span><span class="nt">${fold(i) ? '降りた' : t.bets[i] ? `賭け ${t.bets[i]}` : esc(t.act[i] || '')}</span></span><span class="num">${t.chips[i]}</span></div>`).join(''));
    const mask = typeof A.sel === 'number' && !S ? A.sel : 0, mine = fold(me) ? [] : S ? t.cards[me].map((id) => ({ id, tog: -1 })) : zoneOf(b, /^あなたの手札/).cards;
    // 降りた人の札は、捨て札の山へ行く。名札が動かないように、札のあった所は空けておく
    if (one && ((M === 0 && t0.phase !== 1) || (t0.phase === 1 && M > 100))) st.outs = [...st.outs, mv].slice(-5);
    const note = (i) => (fold(i) ? '降りた' : t.act[i] || ''), deal = (i) => (!mb(A) && t.dealer === i ? dlr(A) : '');
    const seats = seatsOf(A, total, me).map(({ seat: i, ...s }) => seatHtml(A, { seat: i, ...s }, { dim: fold(i), note: note(i), turn: !S && A.view.toMove === i && !A.view.outcome,
      extra: `<span class="scards" data-fan="${i}">${t.cards[i].map((c) => (fold(i) ? '<span class="pc slot gone mini"></span>' : pc(c, 'mini'))).join('')}</span>${direct ? '' : betHtml(t.bets[i], i)}${deal(i)}` })).join('');
    const spent = (x) => x.pot - (direct ? 0 : x.bets.reduce((p, q) => p + q, 0)), back = pc(-1), outs = st.outs.map((k) => pc(-1, '', `data-pos="o${k}" style="--r:${(DESK.jit(k, 1) * 24).toFixed(1)}deg;--x:${(DESK.jit(k, 2) * 16).toFixed(1)}%;--y:${(DESK.jit(k, 4) * 10).toFixed(1)}%"`)).join('');
    const center = `<div class="pkdeck">${pc(-1, 's3')}${pc(-1, 's2')}${back}</div><div class="pkmuck">${outs}</div>${potHtml(t.pot, spent(t), 'mid')}<div class="pinfo">${S && S.t.result && S.t.fold.filter((f) => !f).length > 1 ? `<span class="pill">${esc(S.t.result)}</span>` : ''}</div><div class="tround">${t.hand + 1}ゲーム目</div>`;
    const mybet = `<div class="mybet">${direct ? '' : betHtml(t.bets[me], me)}${deal(me)}</div>`;
    const handHtml = handRow(mine, mine.map((c, k) => pc(c.id, `${c.tog >= 0 && (mask >> c.tog) & 1 ? 'on swap' : ''} ${c.tog >= 0 && human ? 'tap' : ''}`, `data-k="${k}"`)).join(''), 'few');
    const tags0 = Array.from({ length: total }, (_, i) => noteAs(i)), $$ = (q) => document.querySelector('#boardwrap ' + q);
    A.board(wrap('oval pk pkd m2', seats + center + mybet, handHtml), (d) => { if (d.k == null || !human) return; const c = mine[+d.k]; if (c && c.tog >= 0) { A.sel = mask ^ (1 << c.tog); A.sfx('TAP'); A.redraw(); } });
    // ---- 動き
    if (one && !A.reduce) {
      fitSeats(); A.land(-1); const was = (c) => DESK.was && DESK.was.hand.get(String(c)), fan0 = (DESK.was && DESK.was.fans.get(String(by))) || [], muck = () => $$('.pkmuck .pc:last-child'), pot1 = t0.pot + paid, bets1 = t0.bets.map((v, i) => v + (i === by ? paid : 0)), swept = (S || B.bets.every((v) => !v)) && bets1.some((v) => v > 0);
      const late = (T) => putOut(A, '.pkmuck .pc:last-child', T); let end = 0;
      if (t0.phase === 1 && M > 100) {
        // 替える: いらない札を伏せて捨て札の山へ押し出し、親が山から 1 枚ずつ配る。自分の札は、止まってから表に返す
        const D = DESK.pose(muck()), ks = [0, 1, 2, 3, 4].filter((k) => (M - 100) >> k & 1), T = FLY.pass(ks.map((k) => (by === me ? { to: D, from: was(t0.cards[me][k]), html: back, was: pc(t0.cards[me][k]) } : { to: D, from: fan0[k], html: back })).filter((q) => q.from), A, { stay: true }), dk = DESK.pose($$('.pkdeck .pc:last-of-type')); A.sfx('DEAL', 40, { volume: .55 }); late(T);
        ks.forEach((k, i) => { const e = by === me ? $$(`.hand2 [data-k="${k}"]`) : $$(`[data-fan="${by}"]`).children[k], at = T - 90 + i * 105; if (!e) return; FLY.toss(e, dk, A, { delay: at, wait: true, back: by === me ? 'pc' : null }); A.sfx('DEAL', at + 30, { volume: .5 }); end = Math.max(end, at + 330 + (by === me ? 240 : 0)); });
      } else if (M === 0) {
        end = foldCards(A, by, t0.cards[by], '.pkmuck .pc:last-child');
      } else if (paid) end = chipBet(A, by, t0.bets[by], bets1[by], 0, { heap: [spent(t0), pot1] });
      else end = knock(A);
      hold(A, end, (m) => DESK.moving(A, m)); for (let i = 0; i < total; i++) tagAt(A, i, tags0[i], end);
      // 賭けの回の終わり: 全員の賭けたチップを場へ寄せる
      const e1 = end, e2 = swept && !direct ? chipSweep(A, bets1.map((v, i) => [i, v]).filter((q) => q[1]), spent(t0), pot1, end + 150) : end, e3 = S ? show() : e2;
      if (!direct) bets1.forEach((v, i) => { const l = []; if (v !== t0.bets[i]) l.push([betHtml(t0.bets[i], i), e1]); if (swept && v) l.push([betHtml(v, i), e1 + 150]); steps(A, () => $$(`[data-bet="${i}"]`), l); });
      const l = [], h0 = spent(t0); if (paid) l.push([potHtml(t0.pot, h0, 'mid'), e1]); if (swept && !direct) l.push([potHtml(pot1, h0, 'mid'), e2]); if (S) l.push([potHtml(pot1, pot1, 'mid'), e3]); if (l.length) steps(A, () => $$('.pot'), l);
      if (!S) turnAt(A, e2);
      // 勝負: 残った人が順に手札を開き、勝った人へ場のチップを渡す
      function show() {
        const open = t.cards.map((_, i) => (t.dealer + 1 + i) % total).filter((i) => !fold(i)), T = e2 + 170; let at = T;
        if (open.length > 1) { const cp = open.filter((i) => i !== me), gap = Math.max(250, Math.min(420, 1300 / cp.length)); cp.forEach((i) => { const a = at; [...$$(`[data-fan="${i}"]`).children].forEach((e, k) => FLY.flip(e, 'pc', A, { delay: a + k * 42, cut: 1 })); A.sfx('CARD_FLIP', a + 120, { volume: .7 }); A.sfx('CARD', a + 340, { volume: .45 }); at += gap; }); at += 850 - gap; }
        else if (open[0] !== me) { [...$$(`[data-fan="${open[0]}"]`).children].forEach((e, k) => FLY.flip(e, 'pc', A, { delay: at + 420 + k * 42, cut: 1 })); A.sfx('CARD_FLIP', at + 540, { volume: .6 }); } // みんな降りた: 勝った人は、チップを受け取ってから札を見せる
        const W = chipWin(A, pot1, S.win, at); keepOld(A, () => $$('.pinfo'), '', open.length > 1 ? at - 420 : at); A.anim(W + 380); return at;
      }
    }
    st.w = { mv, me, t: { ...B, cards: B.cards.map((c) => c.slice()) }, s: !!S, to: A.view.toMove };
    if (S && S.next && !pkSeen.has(key)) {
      pkSeen.add(key); const win = new Set(S.win), rows = t.cards.map((cs, p) => `<li class="${win.has(p) ? 'win' : ''} ${fold(p) ? 'fold' : ''}"><b>${esc(A.name(p))}</b><span class="pkr">${cs.map((c) => pc(fold(p) && p !== me ? -1 : c, 'mini')).join('')}</span>${win.has(p) ? '<i>勝ち</i>' : fold(p) ? '<i class="f">降り</i>' : ''}</li>`).join('');
      A.result(`<h2>${t.hand + 1}ゲーム目の結果${t.result ? '・' + esc(t.result) : ''}</h2><ul class="pkres five">${rows}</ul><div class="btns"><button class="btn gold" id="pkResOk">次のゲームへ</button></div>`, (box) => {
        const ok = box.querySelector('#pkResOk'), shut = () => { if (st.s !== S) return; if (A.sheetOpen()) A.later(200, shut); else pkNext(S); }; if (ok) { ok.onclick = () => { A.closeSheet(); pkNext(S); }; setTimeout(() => ok.focus(), 0); } shut();
      });
    }
    A.acts(b.buttons.map((x) => ({ label: x.base && x.en ? (mask ? `${[0, 1, 2, 3, 4].filter((k) => (mask >> k) & 1).length}枚 替える` : '替えない') : x.label, move: x.base ? x.m + mask : x.m, enabled: human && x.en !== false, cls: /コール|チェック|替え/.test(x.label) || (x.base && x.en) ? 'gold' : '' })));
  }
  // 次のゲームへ: 卓の札を全部集めて切り、次の親が配る。切っている間に、全員が参加料を出す
  function pkNext(S) {
    const A = lastA, st = pkSt; if (!A || st.s !== S || st.h !== A.handle || A.view.moves !== S.mv) return;
    const was = onTable('.pkdeck .pc,.pkmuck .pc,[data-fan]>.pc:not(.slot),.hand2 .pc'); tag = () => document.querySelector('#boardwrap .pkd .dlr'), d0 = tag() && tag().getBoundingClientRect(); st.s = null; st.outs = []; A.sel = null; A.redraw(); if (A.reduce) return; fitSeats(); const p = document.querySelector('#boardwrap .pot'); if (p) p.classList.add('blank');
    dlrSlide(d0);
    redeal(lastA, was);
  }
  const pkIn = (A) => A.view.board.tbl.fold.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0);
  if (window.DESK) { DESK.HOW.poker = { cuts: 1, dealer: () => (lastA ? lastA.view.board.tbl.dealer : null), ready: (w) => { const p = w.querySelector('.pot'); if (p) p.classList.add('blank'); } }; DESK.after.poker = (w, A, end, c) => { chipAnte(A, pkIn(A), c, c.quick ? 420 : 240); return 0; }; }

  // ------------------------------------------------------------ テキサスポーカー(手札 2 枚・場の 5 枚)
  // 役を作る 5 枚: [役の番号, 札 5 枚]。同じ役なら、数字の強い方(規則の比べ方と同じ)
  const HR = ['ハイカード', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート', 'フラッシュ', 'フルハウス', 'フォーカード', 'ストレートフラッシュ'];
  function top5(cards) {
    let v = -1, out = [0, []]; const n = cards.length;
    for (let i = 0; i < 1 << n; i++) {
      const cs = cards.filter((_, k) => i >> k & 1); if (cs.length !== 5) continue;
      const r = cs.map((c) => c % 13 + 2), g = {}; r.forEach((x) => { g[x] = (g[x] || 0) + 1; }); let u = Object.keys(g).map(Number).sort((x, y) => g[y] - g[x] || y - x);
      const fl = cs.every((c) => Math.floor(c / 13) === Math.floor(cs[0] / 13)), low = u.length === 5 && u[0] === 14 && u[1] === 5, st = u.length === 5 && (u[0] - u[4] === 4 || low), a = g[u[0]], b = g[u[1]] || 0; if (low) u = [5, 4, 3, 2, 1];
      const cat = st && fl ? 8 : a === 4 ? 7 : a === 3 && b === 2 ? 6 : fl ? 5 : st ? 4 : a === 3 ? 3 : a === 2 && b === 2 ? 2 : a === 2 ? 1 : 0, s = u.concat([0, 0, 0, 0]).slice(0, 5).reduce((p, x) => p * 15 + x, cat); if (s > v) { v = s; out = [cat, cs]; }
    }
    return out;
  }
  // w = 前に描いた時の様子・outs = 卓に出ている捨て札(f = 降りた人の札、b = 場の札を開く前によけた 1 枚)
  let hdSt = { h: -1 }; const hdSeen = new Set();
  function drawHoldem(b, A) {
    const B = b.tbl, me = A.mySeat, mv = A.view.moves, total = B.chips.length; if (hdSt.h !== A.handle) hdSt = { h: A.handle, w: null, outs: [] };
    // 最後の手の後は、規則の側には札が無い。最後の手の卓を、そのまま見せておく
    const st = hdSt, done = !!A.view.outcome && !B.cards.some((c) => c.length), t = done && st.w ? { ...st.w.t, chips: B.chips } : B, w0 = !done && st.w && st.w.me === me && st.w.mv <= mv ? st.w : null, one = !!w0 && mv === w0.mv + 1, by = one ? w0.to : -1, M = one ? A.lastMove : -1, t0 = w0 && w0.t, next = one && t.round !== t0.round;
    if (!st.w || next) st.outs = []; if (!st.w) for (let k = 3; k <= t.board.length; k++) st.outs.push('b' + k);
    const S = t.street >= 4, fold = (p) => t.fold.includes(p), open = S ? t.cards.map((_, i) => (t.dealer + 1 + i) % total).filter((i) => !fold(i)) : [], show = open.length > 1, paid = one && !next ? t.pot - t0.pot : 0, n0 = one && !next ? t0.board.length : 0, burn = one && !next ? [3, 4, 5].filter((k) => k > n0 && k <= t.board.length) : [];
    if (one && !next && M === 0) st.outs.push('f' + by); st.outs.push(...burn.map((k) => 'b' + k));
    const human = A.view.human && !done, direct = mb(A) && !!document.querySelector('.play-screen.mp-h'), bets = S ? t.bets.map(() => 0) : t.bets, spent = (x) => x.pot - (direct || x.street >= 4 ? 0 : x.bets.reduce((p, q) => p + q, 0)), wins = S ? t.payouts.map((v, i) => i).filter((i) => t.payouts[i] > 0) : [], best = show && t.board.length === 5 ? open.map((i) => [i, top5(t.cards[i].concat(t.board))]) : [], top = (best.find((q) => q[0] === wins.reduce((p, i) => (p < 0 || t.payouts[i] > t.payouts[p] ? i : p), -1)) || [])[1], plays = (c) => !!top && top[1].includes(c);
    A.round(`${t.round + 1}手目`);
    A.strip(b.scores.map((s, i) => `<div class="pl${!S && s.turn ? ' turn' : ''} ${fold(i) ? 'dimmed' : ''}">${i === me ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}${t.dealer === i ? ' ' + dlr(A) : ''}</span><span class="nt">${fold(i) ? '降りた' : bets[i] ? `賭け ${bets[i]}` : !S && mb(A) && t.lastMover === i ? esc(t.last || '') : ''}</span></span><span class="num">${t.chips[i]}</span></div>`).join(''));
    const mine = fold(me) ? [] : t.cards[me], back = pc(-1), deal = (i) => (!mb(A) && t.dealer === i ? dlr(A) : ''), up = (c) => (plays(c) ? ' up' : '');
    const seats = seatsOf(A, total, me).map(({ seat: i, ...s }) => seatHtml(A, { seat: i, ...s }, { dim: fold(i), note: fold(i) ? '降りた' : !S && t.lastMover === i ? t.last : '', turn: !S && A.view.toMove === i && !A.view.outcome,
      extra: `<span class="scards" data-fan="${i}">${fold(i) ? '<span class="pc slot gone mini"></span>'.repeat(2) : t.cards[i].map((c) => pc(c, 'mini' + (wins.includes(i) && c >= 0 ? up(c) : ''))).join('')}</span>${direct ? '' : betHtml(bets[i], i)}${deal(i)}` })).join('');
    const pile = (k0) => st.outs.filter((k) => k[0] === k0).map((k, j) => pc(-1, '', `data-pos="o${k}" style="--r:${(DESK.jit(j + (k0 === 'b' ? 3 : 20), 1) * (k0 === 'b' ? 7 : 24)).toFixed(1)}deg;--x:${(DESK.jit(j, 2) * 12).toFixed(1)}%;--y:${(DESK.jit(j, 4) * 9).toFixed(1)}%"`)).join('');
    const name = show && top ? `<span class="pill">${HR[top[0]]}</span>` : '';
    const center = `<div class="comm">${Array.from({ length: 5 }, (_, i) => `<span class="hdc"><span class="pc slot"></span>${t.board[i] != null ? pc(t.board[i], up(t.board[i])) : ''}</span>`).join('')}</div><div class="pkdeck">${pc(-1, 's3')}${pc(-1, 's2')}${back}</div><div class="pkburn">${pile('b')}</div><div class="pkmuck">${pile('f')}</div>${potHtml(S ? 0 : t.pot, S ? 0 : spent(t), '')}<div class="pinfo">${name}</div><div class="tround">${t.round + 1}手目</div>`;
    const handHtml = handRow(mine, mine.map((c, k) => pc(c, wins.includes(me) ? up(c) : '', `data-k="${k}"`)).join(''), 'few'), $$ = (q) => document.querySelector('#boardwrap ' + q);
    const tags0 = Array.from({ length: total }, (_, i) => noteAs(i)), d0 = $$('.pkd .dlr') && $$('.pkd .dlr').getBoundingClientRect(), left = next && !A.reduce ? onTable('.pkdeck .pc,.pkburn .pc,.pkmuck .pc,.comm .pc:not(.slot),[data-fan]>.pc:not(.slot),.hand2 .pc') : [];
    A.board(wrap('oval pk pkd hd', seats + center + `<div class="mybet">${direct ? '' : betHtml(bets[me], me)}${deal(me)}</div>`, handHtml), () => {});
    // ---- 動き
    if (next && !A.reduce) { fitSeats(); A.land(-1); hdBlank(); dlrSlide(d0); redeal(A, left); }
    else if (one && !A.reduce) {
      fitSeats(); A.land(-1); const raised = [...document.querySelectorAll('#boardwrap .pkd .pc.up')]; raised.forEach((e) => e.classList.remove('up'));
      const pot1 = t.pot, bets1 = t0.bets.map((v, i) => v + (i === by ? paid : 0)), swept = t.street !== t0.street && bets1.some((v) => v > 0); let end = 0;
      if (M === 0) end = foldCards(A, by, t0.cards[by], `[data-pos="of${by}"]`);
      else if (paid) end = chipBet(A, by, t0.bets[by], bets1[by], 0, { heap: [spent(t0), pot1] });
      else end = knock(A);
      for (let i = 0; i < total; i++) tagAt(A, i, tags0[i], end);
      const e1 = end, e2 = swept && !direct ? chipSweep(A, bets1.map((v, i) => [i, v]).filter((q) => q[1]), spent(t0), pot1, end + 150) : end, ahead = show && burn.length; let T = e2;
      // 手札を開く(親の次の人から順に)
      const reveal = (at) => { const cp = open.filter((i) => i !== me), gap = Math.max(230, Math.min(380, 1100 / cp.length)); cp.forEach((i, j) => { const a = at + j * gap; [...$$(`[data-fan="${i}"]`).children].forEach((e, k) => FLY.flip(e, 'pc', A, { delay: a + k * 60, cut: 1 })); A.sfx('CARD_FLIP', a + 120, { volume: .7 }); A.sfx('CARD', a + 340, { volume: .45 }); }); return at + cp.length * gap + 120; };
      if (ahead) T = reveal(T + 170) + 260;   // 全部賭けた人がいる時は、先に手札を開いてから、残りの場の札を開く
      // 場の札: 山の上の 1 枚を伏せたままよけてから、3 枚(次からは 1 枚)を開く
      const cells = [...document.querySelectorAll('#boardwrap .comm .hdc')].map((e) => e.querySelector('.pc:not(.slot)')), dk = burn.length && DESK.pose($$('.pkdeck .pc:last-of-type'));
      burn.forEach((k, j) => { const at = T + (j ? (ahead ? 430 : 260) : 140), l = k === 3 ? cells.slice(0, 3) : [cells[k - 1]]; FLY.toss($$(`[data-pos="ob${k}"]`), dk, A, { delay: at, wait: true, spin: 0 }); A.sfx('DEAL', at + 20, { volume: .4 }); T = FLY.lay(l, l.map(() => dk), A, { delay: at + 210, wait: true, back: 'pc' }); A.sfx('CARD_FLIP', at + 330, { volume: .5 }); A.sfx('CARD', T, { volume: .6 }); T += 60; });
      hold(A, S ? T : end, (m) => DESK.moving(A, m));
      // 勝負: 役を作った 5 枚を少し前へ押し出し、場のチップを勝った人へ渡す
      let e3 = T;
      if (S) { if (show) { if (!ahead) e3 = reveal(T + 170); e3 += 430; const at = e3, els = raised; els.forEach((e) => hdRaise(A, e, at)); A.sfx('CARD', at + 90, { volume: .4 }); e3 += 420; } else e3 += 170; const W = chipWin(A, pot1, wins, e3, t.payouts); A.anim(W + 380); }
      if (show) keepOld(A, () => $$('.pinfo'), '', e3 - 420);
      if (!direct) bets1.forEach((v, i) => { const l = []; if (v !== t0.bets[i]) l.push([betHtml(t0.bets[i], i), e1]); if ((swept || S) && v) l.push([betHtml(v, i), e1 + (swept ? 150 : 0)]); steps(A, () => $$(`[data-bet="${i}"]`), l); });
      const l = [], h0 = spent(t0); if (paid) l.push([potHtml(t0.pot, h0, ''), e1]); if (swept && !direct) l.push([potHtml(pot1, h0, ''), e2]); if (S) l.push([potHtml(pot1, pot1, ''), e3]); if (l.length) steps(A, () => $$('.pot'), l);
      if (!S) turnAt(A, T);
    }
    if (!done) st.w = { mv, me, t: { ...B, cards: B.cards.map((c) => c.slice()) }, to: A.view.toMove };
    if (S && !done) hdResult(t, A, (i) => { const q = best.find((x) => x[0] === i); return q ? HR[q[1][0]] : ''; });
    A.acts(b.buttons.map((x) => ({ label: x.label, move: x.m, enabled: human && x.en !== false, cls: /コール|チェック|次の手/.test(x.label) ? 'gold' : '' })));
  }
  const hdRaise = (A, e, at) => hold(A, at, (m) => { const c = e.isConnected ? e : document.querySelector(`#boardwrap .pkd [data-cc="${e.dataset.cc}"]`); if (!c) return; c.classList.remove('up'); soon(A, m, () => { c.classList.add('up'); c.animate([{ translate: '0 0' }, { translate: getComputedStyle(c).translate }], { duration: 240 * A.speed, easing: 'cubic-bezier(.3,.1,.25,1)' }); }); });
  const hdBlank = () => document.querySelectorAll('#boardwrap .pot,#boardwrap .pkb:not(.nil)').forEach((e) => e.classList.add('blank'));
  // 切っている間に、2 人が決まった額(10 と 20)を前へ出す
  function chipBlinds(A, { later }, at) {
    const t = A.view.board.tbl, l = t.bets.map((v, i) => [i, v]).filter((q) => q[1]).sort((p, q) => p[1] - q[1]), pot = document.querySelector('#boardwrap .pot'); let end = at, sum = 0;
    const last = at + l.length * 240 + 420; l.forEach(([i, v], k) => { const e = document.querySelector(`#boardwrap [data-bet="${i}"]`), T = chipBet(A, i, 0, v, at + k * 240, { heap: [sum, sum + v], until: e ? 0 : last }); sum += v; end = Math.max(end, T); if (e) later(T, () => e.classList.remove('blank')); });
    later(l.length && !document.querySelector('#boardwrap [data-bet]') ? last : end, () => pot && pot.classList.remove('blank'));
  }
  if (window.DESK) { DESK.HOW.holdem = { cuts: 1, dealer: () => (lastA ? lastA.view.board.tbl.dealer : null), ready: hdBlank }; DESK.after.holdem = (w, A, end, c) => { chipBlinds(A, c, c.quick ? 420 : 240); return 0; }; }
  // 結果(全員の手札・役名・配当)は、押すまで出しておく(QA 2026-12-04: CPU が次へ進め、役名も出ないまま次の手になっていた)
  function hdResult(t, A, nameOf) {
    const key = A.handle + ':' + t.round; if (!t.payouts.length || hdSeen.has(key)) return; hdSeen.add(key); const me = A.mySeat;
    const rows = t.cards.map((cs, p) => { const f = t.fold.includes(p), win = t.payouts[p] > 0; return `<li class="${win ? 'win' : ''} ${f ? 'fold' : ''}"><b>${esc(A.name(p))}</b><span class="pkr">${cs.map((c) => pc(f && p !== me ? -1 : c, 'mini')).join('')}</span><span>${f ? '降り' : esc(nameOf(p))}</span><i>${win ? '+' + t.payouts[p] : ''}</i></li>`; }).join('');
    setTimeout(() => A.result(`<h2>${t.round + 1}手目の結果</h2><div class="pkr hdboard">${t.board.map((c) => pc(c, 'mini')).join('')}</div><ul class="pkres hd">${rows}</ul><div class="btns"><button class="btn gold" id="hdNext">次の手へ</button></div>`, (box) => {
      const ok = box.querySelector('#hdNext'); if (!ok) return; setTimeout(() => ok.focus(), 0);
      ok.onclick = () => { A.closeSheet(); const v = typeof view !== 'undefined' ? view : null; if (v && v.human && v.board && v.board.tbl && v.board.tbl.street >= 4 && v.board.tbl.round === t.round && v.legal.includes(3)) A.play(3); };
    }), 0);
  }

  // ------------------------------------------------------------ ブラックジャック
  let prevBj = null; const bjCleared = {};
  function bj(b, A) {
    const t0 = b.tbl, me = A.mySeat, human = A.view.human, total = t0.chips.length;
    // 続きから・読み込み直しで最初に描いた時に、もう精算の済んだ回が残っていたら、勝ち負けを出し直さずに引き上げた卓から始める(QA B2-BJ-01)
    if (t0.delta && (!prevBj || prevBj.h !== A.handle)) bjCleared[A.handle + ':' + t0.round] = true;
    // 引き上げた後は、札のない卓で賭ける
    const t = t0.delta && bjCleared[A.handle + ':' + t0.round] ? Object.assign({}, t0, { delta: null, dealer: [], dealerTotal: -1, hands: t0.hands.map(() => []) }) : t0;
    if (t !== t0) prevBj = { h: A.handle, r: t.round };
    // 終了直後は状態が次の回に進んでいるため、終わった回までの数を出す(結果ダイアログ表示中の「N+1回目」対策)
    A.round(`${A.view.outcome && t.round >= 10 ? t.round : t.round + 1}回目`);
    A.strip(b.scores.map((s, i) => `<div class="pl${s.turn ? ' turn' : ''}">${i === me ? A.face(24) : `<span class="dot face">${esc(A.name(i)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${t.delta ? (t.delta[i] > 0 ? '+' : '') + t.delta[i] : '持ち点'}</span></span><span class="num">${t.chips[i]}</span></div>`).join(''));
    const all = []; t.dealer.forEach((c, i) => all.push(8000 + i * 60 + c)); t.hands.forEach((hs, p) => hs.forEach((h, k) => h.c.forEach((c, i) => all.push(p * 1000 + k * 300 + i * 53 + c))));
    const nf = fresh(A, 'bj', all);
    const val = (c) => { const r = c % 13 + 2; return r === 14 ? 11 : r > 10 ? 10 : r; };
    const dShown = t.dealer.filter((c) => c >= 0);
    const dTot = t.dealerTotal >= 0 ? t.dealerTotal : dShown.reduce((a, c) => a + val(c), 0);
    // 総取り(ディーラーなし)は、手どうしではなく、その席の精算(delta)で勝ち負けを出す(QA 2026-12-04: −100 の席が緑の「勝ち」だった)
    const pot = (typeof pcfg !== 'undefined' && pcfg && pcfg.opts && pcfg.opts.bjStyle === 'pot') || (t0.dealer.length === 0 && t0.hands.some((hs) => hs.length));
    const outcome = (h, p) => { if (!t.delta) return ''; if (pot) { const d = t.delta[p]; return d > 0 ? '<b class="res win">勝ち</b>' : d < 0 ? '<b class="res lose">負け</b>' : '<b class="res push">引き分け</b>'; } const dt = t.dealerTotal; if (h.bust) return '<b class="res lose">負け</b>'; if (h.nat && !(dt === 21 && t.dealer.length === 2)) return '<b class="res win">ブラックジャック</b>'; if (dt > 21 || h.t > dt) return '<b class="res win">勝ち</b>'; if (h.t < dt) return '<b class="res lose">負け</b>'; return '<b class="res push">引き分け</b>'; };
    const handsHtml = (p, cls) => t.hands[p].map((h, k) => `<div class="bjh ${cls} ${A.view.toMove === p && t.hi === k && t.hands[p].length > 1 ? 'act' : ''}"><div class="bjc">${h.c.map((c, i) => pc(c, nf.includes(p * 1000 + k * 300 + i * 53 + c) ? 'new' : '')).join('')}</div><span class="bjt ${h.bust ? 'bust' : h.t === 21 ? 'bjack' : ''}">${h.bust ? 'バースト' : h.t}</span>${outcome(h, p) || chip(h.bet)}</div>`).join('');
    const OP = { 1: [[84, 52]], 2: [[16, 52], [84, 52]], 3: [[13, 46], [87, 46], [80, 84]] };
    const others = []; for (let k = 1; k < total; k++) others.push((me + k) % total);
    const seats = others.map((seat, i) => seatHtml(A, { seat, x: OP[others.length][i][0], y: OP[others.length][i][1] }, { extra: `<div class="bjo">${handsHtml(seat, 'small')}</div>` })).join('');
    const table = pot ? '' : `<div class="bjd"><small>ディーラー</small><div class="bjc">${t.dealer.length ? t.dealer.map((c, i) => pc(c, nf.includes(8000 + i * 60 + c) ? (c >= 0 ? 'new' : 'new') : '')).join('') : '<span class="pc slot"></span><span class="pc slot"></span>'}</div>${t.dealer.length ? `<span class="bjt ${dTot > 21 ? 'bust' : ''}">${dTot > 21 ? 'バースト' : dTot}</span>` : ''}</div>`;
    const tableAll = `${table}${pot || mb(A) ? '' : `<span class="shoe">${pc(-1)}</span>`}
      ${seats}<div class="bjme ${A.view.toMove === me && !A.view.outcome ? 'turn' : ''}"><span class="bjwho">${A.face ? A.face(24) : ''}${esc(A.name(me))}</span>${t.hands[me].length ? `<div class="bjrow">${handsHtml(me, '')}</div>` : ''}</div>`;
    A.board(wrap('oval bjt2', tableAll, null), () => {});
    // 札はプレイヤー → ディーラーの順に着く。合計・勝ち負けの札と所持金は、その札が着いてから替える(前は、札が飛んでいる間に「勝ち」と出た 2026-12-22)
    let landed = 0;
    if (nf.length && nf.length < 12 && !A.reduce) {
      const news = [...document.querySelectorAll('#boardwrap .pc.new')], order = news.filter((e) => !e.closest('.bjd')).concat(news.filter((e) => e.closest('.bjd')));
      const at = (e) => order.indexOf(e) * 110 + 340; landed = 340 + (order.length - 1) * 110;
      const sum = (cs) => { let v = cs.reduce((a, c) => a + val(c), 0), ace = cs.filter((c) => val(c) === 11).length; while (v > 21 && ace-- > 0) v -= 10; return v; };
      const was = (box, cs, isNew) => { // その組の合計の札を、着くまで前の合計にしておく
        const pcs = [...box.querySelectorAll('.bjc .pc')], late = pcs.filter((e) => order.includes(e)), tag = box.querySelector('.bjt'); if (!late.length || !tag) return;
        const old = cs.filter((c, i) => c >= 0 && !isNew(c, i)), v = sum(old);
        A.swap(tag, old.length ? `<span class="bjt ${v === 21 ? 'bjack' : ''}">${v}</span>` : `<span class="bjt" style="visibility:hidden">${tag.textContent}</span>`, Math.max(...late.map(at)));
      };
      const boxes = (p, el) => el && [...el.querySelectorAll('.bjh')].forEach((box, k) => { const h = t.hands[p][k]; if (!h) return;
        was(box, h.c, (c, i) => nf.includes(p * 1000 + k * 300 + i * 53 + c));
        if (t.delta) A.swap(box.querySelector('.res'), chip(h.bet), landed + 120); });
      const seatsEl = [...document.querySelectorAll('#boardwrap .bjo')]; others.forEach((p, i) => boxes(p, seatsEl[i])); boxes(me, document.querySelector('#boardwrap .bjme'));
      const dEl = document.querySelector('#boardwrap .bjd'); if (dEl) was(dEl, t.dealer, (c, i) => nf.includes(8000 + i * 60 + c));
      const wr = document.getElementById('boardwrap'), ctx = DESK.poseCtx(wr), T = wr.querySelector('.tw .table').getBoundingClientRect(), shoe = wr.querySelector('.shoe'), snaps = order.map((e) => DESK.measure(e, ctx)), from = shoe ? DESK.pose(shoe, ctx) : { x: T.right - T.width * .1, y: T.top + T.height * .12, w: snaps[0].to.w * .8, rot: -24, z: 1 };
      order.forEach((e, i) => { if (!e.matches('.back')) A.flipCard(e, 260, 'pc', i * 110 + 60); e.style.opacity = 0; setTimeout(() => { e.style.opacity = ''; }, i * 110 * A.speed); DESK.glide(e, from, A, { ms: 360, delay: i * 110, lift: .6, z: 0, snap: snaps[i] }); if (i) A.sfx('CARD', i * 110, { volume: .5 }); }); A.anim(340 + nf.length * 110);
    }
    // 回の結果: 数が決まったらすぐに自分の勝ち負けをカットインで表示。終わったら札を引き上げて、次に賭ける
    const newRes = t.delta && (!prevBj || prevBj.h !== A.handle || prevBj.r !== t.round);
    if (newRes) {
      if (t.dealer.length === 2 && t.dealerTotal === 21) A.later(landed + 100, () => A.cut({ who: { name: 'ディーラー' }, text: 'ブラックジャック', tone: 'dark', font: 'yo', ms: 1300 }));
      const dm = t.delta[me]; A.later(landed + 220, () => A.cut({ text: dm > 0 ? '勝ち' : dm < 0 ? '負け' : '引き分け', sub: dm ? `${dm > 0 ? '+' : ''}${dm}` : '', tone: dm > 0 ? 'gold' : 'dark', font: 'yo', ms: 1200 }));
      const r0 = t.round; A.later(landed + 2100, () => { bjCleared[A.handle + ':' + r0] = true; const T = document.querySelector('#boardwrap .tw .table'); if (T && !A.reduce) { const r = T.getBoundingClientRect(), to = { left: r.left + r.width * .1, top: r.top + r.height * .1, width: 0, height: 0 }; document.querySelectorAll('#boardwrap .bjc').forEach((g) => FLY.gather([...g.querySelectorAll('.pc:not(.slot)')], to, A, { meet: 150, ms: 280, small: .6 })); A.sfx('CARD', 120, { volume: .5 }); } setTimeout(() => A.redraw(), 440 * A.speed); });
      A.anim(landed + 2500); A.info(landed + 120);
    }
    prevBj = { h: A.handle, r: t.round };
    A.acts(b.buttons.map((x) => ({ label: x.label, move: x.m, enabled: human && x.en !== false, cls: /ヒット|50賭/.test(x.label) ? 'gold' : '' })));
  }

  let lastA = null;
  const BY = { daifugo, sevens, memory, uno, hana, poker: drawPoker, holdem: drawHoldem, bj };
  const old = window.RENDER.cards;
  window.RENDER.cards = (b, A) => {
    const r = b.tbl && BY[b.tbl.g], v = A.view; lastA = A; gen++;
    if (turnNow.h !== A.handle || turnNow.mv !== v.moves) turnNow = { h: A.handle, mv: v.moves, s: v.outcome ? -1 : v.toMove, was: turnNow.h === A.handle ? turnNow.s : -1 };
    const same = held.h === A.handle && held.mv === v.moves, again = same ? held.list.filter(([t]) => t - performance.now() > 30) : []; held = { h: A.handle, mv: v.moves, list: again.slice() };
    if (!r) return old(b, A); r(b, A); again.forEach(([t, run]) => run((t - performance.now()) / A.speed));
  };
})();
