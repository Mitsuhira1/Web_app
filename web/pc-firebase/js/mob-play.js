/* スマホの対局画面の共通の部品(2026-12-22 ユーザーが決めた形)
 *  - 縦: 相手の札を盤のすぐ上、自分の札を盤のすぐ下、大きいボタンを一番下(案A)
 *  - ルールと駒・役の一覧: 下から上がる引き出し。盤はその上に小さくなって見えたまま(案D)
 *  - 横: 盤を真ん中いっぱいに。札や牌のゲームは画面全体を卓にする(案E)
 * 見出し・プレイヤーの札・下のボタン・「•••」の一覧・引き出しは、ここで 1 回だけ作り、どのゲームでも同じ物を使う(ゲームごとに作らない)。
 * ゲームの側は、A.mob がある時に A.mob.layout({opps, me, board, hand}) の形で盤を描くだけ。PC の画面はこのファイルを使わない。 */
'use strict';
(() => {
  // この形で描くゲームと、置き方。
  //  board / table = ゲームの側が A.mob.layout で盤と札を組む(将棋・5五将棋・ハーツ・麻雀)。横向きは、board = 盤を真ん中に / table = 画面全体が卓
  //  col / felt    = ゲームの描き方はそのまま(PC と同じ A.board・A.strip・A.acts)で、まわりだけをこの形にする。
  //                  縦 = 相手の札・盤・自分の札 / 横 = 左に相手、真ん中に盤、右に自分とボタン。felt は横向きの時、table と同じで画面全体が卓
  const GAMES = { shogi: 'board', gogo: 'board' };
  for (const id of 'hearts mahjong war takoyaki butanoshippo oldmaid ginrummy vulture goita rummikub'.split(' ')) GAMES[id] = 'table';
  for (const id of 'chess connect4 reversi gomoku hex mancala morris checkers dots hitblow hare chinese ludo backgammon go yacht life quarto geister pegsolitaire blokus quoridor battleship incangold take6 skull liarsdice coyote chinchiro'.split(' ')) GAMES[id] = 'col';
  for (const id of 'hanafuda sevens memory poker holdem blackjack daifugo uno speed solitaire roulette'.split(' ')) GAMES[id] = 'felt';
  const auto = () => /^(col|felt)$/.test(GAMES[cur.id]);
  const DOTS = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/></svg>';
  const COLORS = ['#4f78a8', '#7a62a3', '#a5566a', '#5a8a5e', '#a8793a', '#4d8a90'];
  const q = (s) => document.querySelector(s);
  const inPlay = () => S.screen === 'play' && !!cur && !!GAMES[cur.id];
  const on = () => inPlay() && isMob();
  // 自分のページを持つゲーム(スライドパズル・マインスイーパー・落ち物・坊主めくり・胸毛・人狼)。外枠は下の page() で同じ形にする
  const PAGES = /^(slidePlay|minePlay|bunyoPlay|pakurisPlay|wolfPlay|extraPlay)$/;
  const onPage = () => PAGES.test(S.screen) && isMob();
  const sheetOn = () => on() || onPage();
  const land = () => innerWidth > innerHeight * 1.1;
  /* 小さい画面(iPhone SE など)は、対局の画面全体を少し縮めて、札どうしが重ならない広さを取る。基準は 横向き=高さ 372・縦=360×640 */
  const fit = () => { if (!sheetOn()) return 1; const f = land() ? innerHeight / 372 : Math.min(innerWidth / 360, innerHeight / 640); return f >= 1 ? 1 : Math.max(.84, Math.round(f * 50) / 50); };
  // 縦持ち。横長の盤(ヘックス・バックギャモン)は、この時だけ縦長に組み直す
  const upright = () => sheetOn() && !land();
  // 描き直しが要るか(縦・横・PC の幅が変わったか)を見る印
  const key = () => (sheetOn() ? (land() ? 'h' : 'v') + fit() : '');
  const drawerOpen = () => S.modal === 'rules' || S.modal === 'list';
  const listName = () => (/shogi|gogo|chess/.test(cur.id) ? '駒' : '役');
  const inRoom = () => (onPage() ? typeof roomActive === 'function' && roomActive() : online);
  const unread = () => (inRoom() && typeof isChatEnabled === 'function' && isChatEnabled() ? S.chatUnread || 0 : 0);
  const badge = (n) => (n > 0 ? `<em class="mp-badge">${n > 99 ? '99+' : n}</em>` : '');
  const resignOk = () => !!view && ((view.canResign && view.human) || solQuitMove() != null) && !view.outcome && !busy && !(online && isMySeatAutoCpu());

  // ---------------------------------------------------------------- 対局画面の全体
  function html({ canUndo, chatPop }) {
    const btn = (attr, icon, label, dis) => `<button type="button" class="btn" ${attr} aria-label="${label}" ${dis ? 'disabled' : ''}>${ic(icon)}<span>${label}</span></button>`;
    return `<div class="screen play-screen mp ${land() ? 'mp-h' : 'mp-v'} mpt-${GAMES[cur.id]}${GAMES[cur.id] === 'felt' && land() ? ' mpt-table' : ''} mpg-${cur.id}${online ? ' is-online' : ''}${drawerOpen() ? ' mp-drawn' : ''}"><div class="stage">
      <div class="mp-top"><button type="button" class="btn mp-ib" ${online ? 'data-go="room"' : 'data-go="menu"'} aria-label="戻る">${ic('back')}</button><h2>${esc(matchTitle(cur, view?.board))}<b id="hround"></b></h2><button type="button" class="btn mp-ib" data-mpmenu aria-label="メニュー">${DOTS}<span id="mpBadge">${badge(unread())}</span></button></div>
      ${auto() ? '<div class="mp-lay mp-auto"><div class="mp-opps" id="mpOpps"></div><div class="mp-info" id="sidenote"></div><div class="boardwrap" id="boardwrap"></div><div class="mp-me" id="mpMe"></div></div>' : '<div class="boardwrap" id="boardwrap"></div>'}
      <div class="mp-dock" id="mpDock" data-acts="0">${btn('data-undo', 'undo', '待った', !canUndo)}${btn(`data-rule="${cur.id}"`, 'book', 'ルール')}${hasList(cur.id) ? btn('data-list', 'list', listName()) : ''}<div class="acts" id="acts"></div></div>
      <div class="cutlayer" id="cutlayer"></div>
      <div class="resultlayer" id="result" hidden></div>
    </div>${chatPop}</div>`;
  }

  // ---------------------------------------------------------------- 自分のページを持つゲームの外枠
  // o: { id, title, exit(戻るボタンの属性), board(盤の HTML), acts(下の大きいボタン), list(ルールの横の小さいボタン), tops(見出しの右の小さいボタン), raw(盤と札の並びを自分で組む時), dock(false = 下のボタンを出さない), result, extra, cls, stage・attr(.stage に足すクラス・属性), fixed(引き出しを開いても盤を小さくしない) }
  function page(o) {
    const n = (o.acts || '').split('<button').length - 1;
    return `<div class="screen play-screen mp mpx ${land() ? 'mp-h' : 'mp-v'} mpt-col mpg-${o.id} ${o.cls || ''}${drawerOpen() && !o.fixed ? ' mp-drawn' : ''}"><div class="stage ${o.stage || ''}" ${o.attr || ''}>
      <div class="mp-top"><button type="button" class="btn mp-ib" ${o.exit} aria-label="戻る">${ic('back')}</button><h2>${esc(o.title)}</h2>${o.tops || ''}<button type="button" class="btn mp-ib" data-mpmenu aria-label="メニュー">${DOTS}<span id="mpBadge">${badge(S.chatOpen ? 0 : unread())}</span></button></div>
      ${o.raw || `<div class="mp-lay mp-auto"><div class="mp-opps" id="mpOpps"></div>${o.board}<div class="mp-me" id="mpMe"></div></div>`}
      ${o.dock === false ? '' : `<div class="mp-dock" id="mpDock" data-acts="${n === 0 ? '0' : n <= 2 ? 'few' : 'three'}" data-n="${n}"><button type="button" class="btn" data-rule="${o.rule || o.id}" aria-label="ルール">${ic('book')}<span>ルール</span></button>${o.list || ''}<div class="acts" id="acts">${o.acts || ''}</div></div>`}
      <div class="cutlayer" id="cutlayer"></div>${o.result || '<div class="resultlayer" id="result" hidden></div>'}${o.extra || ''}
    </div>${inRoom() && S.chatOpen ? playChatPopHtml() : ''}</div>`;
  }
  // list: { name, av(HTML) か color, sub, num, on(手番), attr }。me = 自分の番号(-1 = 観戦)。自分の次の人から順に、相手の札へ並べる
  const pageAv = (p) => (p.av ? `<span class="mp-av">${p.av}</span>` : `<span class="mp-av mp-dot"><i class="dot" style="background:${p.color}"></i></span>`);
  const pagePlate = (p, cls) => `<div class="mp-pl ${cls}${p.on ? ' on' : ''}${p.cls ? ' ' + p.cls : ''}" ${p.attr || ''}>${pageAv(p)}<span class="mp-nm"><b>${esc(p.name)}</b>${p.sub ? `<small>${p.sub}</small>` : ''}</span>${p.body || ''}${p.num != null ? `<span class="mp-num">${p.num}</span>` : ''}</div>`;
  function seats(list, me) {
    const o = q('#mpOpps'), m = q('#mpMe'); if (!o || !m) return;
    const n = list.length, order = me < 0 ? list : Array.from({ length: n - 1 }, (_, k) => list[(me + k + 1) % n]);
    const h = order.map((p) => pagePlate(p, 'opp')).join(''), h2 = me < 0 ? '' : pagePlate(list[me], 'self');
    o.className = 'mp-opps n' + order.length;
    if (o._h !== h) { o._h = h; o.innerHTML = h; } if (m._h !== h2) { m._h = h2; m.innerHTML = h2; }
  }

  // ---------------------------------------------------------------- プレイヤーの札
  const mine = (seat) => seat === mySeat && mode !== 'pass' && (!online || (view && view.mine === seat));
  function avatar(seat) {
    if (mine(seat)) return `<span class="mp-av">${meAv()}</span>`;
    const n = seatName(seat), m = /^CPU ?(\d*)$/.exec(n), k = view.seats.length > 2 ? seat : seat + 1;
    return `<span class="mp-av" style="background:${COLORS[k % COLORS.length]}">${esc(m ? m[1] || 'C' : [...n][0] || '?')}</span>`;
  }
  // p: { seat, sub(HTML), num(大きい数), tag(王手・リーチなどの短い印), body(持ち駒など) }
  const plate = (p, cls = '') => {
    const turn = view.toMove === p.seat && !view.outcome;
    return `<div class="mp-pl ${cls}${turn ? ' on' : ''}" data-mpseat="${p.seat}" data-public-seat="${p.seat}">${avatar(p.seat)}<span class="mp-nm"><b>${esc(seatName(p.seat))}</b><small>${p.sub || ''}</small></span>${p.body || ''}${p.tag ? `<em class="mp-tag">${p.tag}</em>` : ''}${p.num != null ? `<span class="mp-num">${p.num}</span>` : ''}<span class="mp-clk"></span><i class="mp-tb"></i></div>`;
  };
  // 横向きで、卓のまわりのどこに相手の札を置くか(人数ごと。画面の左から順)
  const POS = { 1: ['t'], 2: ['l', 'r'], 3: ['l', 't', 'r'], 4: ['l', 'tl', 'tr', 'r'], 5: ['l', 'tl', 't', 'tr', 'r'] };
  // opps は画面の左から順(3 人なら 左・向かい・右、1 人なら向かい)
  const layout = ({ opps, me, board, hand = '', cls = '', attr = '' }) => {
    const pos = POS[opps.length] || [];
    return `<div class="mp-lay ${cls}" ${attr}><div class="mp-opps n${opps.length}">${opps.map((p, i) => plate(p, 'opp ' + (pos[i] || ''))).join('')}</div><div class="mp-table">${board}</div><div class="mp-me">${plate(me, 'self')}</div>${hand}</div>`;
  };

  // ---------------------------------------------------------------- まわりだけをこの形にするゲーム(col・felt)
  // ゲームが側板用に作った名札(.pl)を、席の順に相手と自分に分けて、この形の札にする
  let stripHtml = '', noteText = '';
  function strip(html) { stripHtml = html; place(); }
  function place() {
    const o = q('#mpOpps'), m = q('#mpMe'); if (!o || !view) return;
    const t = document.createElement('template'); t.innerHTML = stripHtml;
    const pls = [...t.content.querySelectorAll('.pl')], n = pls.length;
    const at = new Map(pls.map((e, i) => [e.dataset.seat != null ? +e.dataset.seat : i, e]));
    const mySeat0 = at.has(mySeat) ? mySeat : 0;
    const conv = (seat, cls) => {
      const e = at.get(seat); if (!e) return null;
      e.classList.add('mp-pl', ...cls.split(' ').filter(Boolean)); if (e.classList.contains('turn') && !view.outcome) e.classList.add('on');
      e.dataset.mpseat = seat;
      const av = e.querySelector(':scope>.dot,:scope>.avatar');
      if (av) {
        const w = document.createElement('template');
        if (av.classList.contains('avatar') || av.classList.contains('face')) { w.innerHTML = avatar(seat); if (!mine(seat) && av.style.background) w.content.firstChild.style.background = av.style.background; av.replaceWith(w.content); }
        else { const s = document.createElement('span'); s.className = 'mp-av mp-dot'; av.replaceWith(s); s.append(av); }
      }
      e.insertAdjacentHTML('beforeend', '<span class="mp-clk"></span><i class="mp-tb"></i>');
      return e;
    };
    const opps = Array.from({ length: Math.max(0, n - 1) }, (_, k) => (mySeat0 + k + 1) % n), pos = POS[opps.length] || [];
    // 手札のある卓(縦)では、自分の札を卓と手札の間に置く
    const tw = !land() && q('#boardwrap>.tw:has(>.hand2)');
    const meEl = conv(mySeat0, 'self'), oppEls = opps.map((s, i) => conv(s, 'opp ' + (pos[i] || ''))).filter(Boolean);
    o.className = 'mp-opps n' + oppEls.length; o.replaceChildren(...oppEls);
    document.querySelectorAll('#boardwrap .mp-me').forEach((e) => e.remove());
    let host = m;
    if (tw) { host = document.createElement('div'); host.className = 'mp-me'; tw.querySelector(':scope>.hand2').before(host); }
    m.replaceChildren(); if (meEl) host.replaceChildren(meEl);
    // 縦の手札は、8 枚から 2 段に並べる(重ねると札の印が読みにくく、押しにくい)
    const h2 = tw && tw.querySelector(':scope>.hand2'), cs = h2 ? [...h2.children] : [];
    if (cs.length > 7 && !h2.classList.contains('hanah')) {
      const k = Math.ceil(cs.length / 2);
      h2.classList.add('rows'); h2.style.setProperty('--n', k);
      h2.replaceChildren(...[cs.slice(0, k), cs.slice(k)].map((g) => { const e = document.createElement('div'); e.className = 'mp-row'; e.append(...g); return e; }));
    }
    note(noteText);
  }
  // 見ただけでは分からない案内だけを、自分の札の中に短く出す(「あなたの番です」などは、札の色で分かるので出さない)
  function note(t) {
    noteText = t || '';
    const show = /考えています|の番です|選んで(ください)?$|選んでください|置いてください$|振ってください$|つなぎます$|引いてください$|受ける駒を選ぶか|入れ替えられます$|組を作ってください$|ダウトしてください$|^終了$|スピン中/.test(noteText) ? '' : noteText;
    const me = q('.mp-pl.self'); if (!me || !auto()) return;
    let e = me.querySelector('.mp-note'); if (!show) { if (e) e.remove(); return; }
    if (!e) { e = document.createElement('em'); e.className = 'mp-note'; me.querySelector('.mp-clk').before(e); }
    e.textContent = show;
    // チンチロリン: サイコロが止まって役が出るまでは、結果の分かる文を出さない
    const wait = q('#boardwrap .cc-seat-res.delay'); e.style.animation = wait ? `ccFadeIn .35s ease ${wait.style.animationDelay} backwards` : '';
  }

  // 横に出す数(js の A.side)のうち、見出し・札・盤にもう出ている物は出さない
  function side(e) { if (auto()) e.querySelectorAll('.kv').forEach((k) => { if (/^(ラウンド|手番|失点|宣言|めくった数|場の札|親)/.test(k.textContent.trim())) k.remove(); }); }

  // 手札から場へ札が飛ぶ間だけ、卓を手札・自分の札の上に重ねる(飛ぶ札が下をくぐらないように)
  let liftT = 0;
  const lift = (ms) => { const l = q('#boardwrap .mp-lay'); if (!l) return; l.classList.add('lift'); clearTimeout(liftT); liftT = setTimeout(() => document.querySelectorAll('.mp-lay.lift').forEach((e) => e.classList.remove('lift')), ms); };

  // 残り時間は、手番の人の札の中に出す
  function clockTo(c) {
    const seat = c && view && !view.outcome ? view.toMove : -1;
    document.querySelectorAll('.mp-pl').forEach((p) => {
      const act = +p.dataset.mpseat === seat, k = p.querySelector('.mp-clk'), t = p.querySelector('.mp-tb');
      p.classList.toggle('timed', act); p.classList.toggle('hot', act && c.left <= 5);
      k.textContent = act ? `${Math.floor(c.left / 60)}:${String(c.left % 60).padStart(2, '0')}` : '';
      t.style.width = act ? (c.left / c.total) * 100 + '%' : '0';
    });
  }
  // 大事な操作(リーチ・3枚を渡す など)がある時は、待った・ルール・一覧を絵だけの小さいボタンにして、横に大きく出す
  const PHASED = /^(poker|holdem|blackjack)$/; let lastActs = [];
  function dock() {
    const d = q('#mpDock'); if (!d) return;
    if (onPage()) { if (land()) d.closest('.stage').style.setProperty('--dkh', d.offsetHeight + 'px'); return; }
    const rel = d.querySelector('#mpAuto');
    const on = online && view && !view.outcome && typeof myAutoCpuOn === 'function' && myAutoCpuOn();
    if (on && !rel) d.insertAdjacentHTML('beforeend', '<button type="button" class="btn gold" id="mpAuto" data-autocpu>CPU操作を解除</button>');
    else if (!on && rel) rel.remove();
    const bs = [...d.querySelectorAll('#acts button')];
    // 場面ごとに使うボタンが分かれるゲーム(賭ける・引く・次へ)は、今の場面のボタンだけを大きく出す。ほかの人の番の間は、前に出していた物を薄いまま残す
    if (PHASED.test(cur.id)) {
      if (lastActs.id !== cur.id) lastActs = Object.assign([], { id: cur.id });
      const use = bs.filter((b) => !b.disabled && !b.classList.contains('waiting')); if (use.length) lastActs = Object.assign(use.map((b) => bs.indexOf(b)), { id: cur.id });
      bs.forEach((b, i) => { b.hidden = use.length ? !use.includes(b) : lastActs.length > 0 && !lastActs.includes(i); });
    }
    const undo = d.querySelector('[data-undo]'); if (undo) undo.hidden = !!view && view.undoAllowed === false; // 待ったが無いゲームには置かない
    const n = bs.filter((b) => !b.hidden).length + (on ? 1 : 0);
    d.dataset.acts = n === 0 ? '0' : n <= 2 ? 'few' : n === 3 && cur.id !== 'mahjong' ? 'three' : 'many'; d.dataset.n = n;
    const st = d.closest('.stage'); if (st && land()) st.style.setProperty('--dkh', d.offsetHeight + 'px'); // 横向き: 自分の札を、下のボタンのすぐ上に置く
  }
  const syncBadge = () => { const e = q('#mpBadge'); if (e) e.innerHTML = badge(S.chatOpen ? 0 : unread()); };

  // ---------------------------------------------------------------- 「•••」の一覧(縦 = 右上から下りる / 横 = 右から出る)
  function menu() {
    const h = land(), it = (attr, icon, label, extra = '', dis = false, cls = '') => `<button type="button" class="${cls}" ${attr} ${dis ? 'disabled' : ''}>${ic(icon)}<span>${label}</span>${extra}</button>`;
    const pg = onPage(), room = inRoom(), v = pg ? null : view, solo = !pg && online && isSoloIdleMatch();
    const l = [];
    // 操作のボタンが多くて下のボタンを隠している時は、ルール・一覧・待ったをここに出す
    const hid = (s) => { const b = q('.mp-dock>' + s); return !!b && !b.hidden && !b.offsetWidth; };
    if (hid('[data-undo]')) l.push(it('data-undo', 'undo', '待った', '', q('.mp-dock>[data-undo]').disabled));
    if (hid('[data-rule]')) l.push(it(`data-rule="${q('.mp-dock>[data-rule]').dataset.rule}"`, 'book', 'ルール'));
    if (hid('[data-list]')) l.push(it('data-list', 'list', listName() + 'の一覧'));
    if (room) {
      l.push(it('data-chatfab', 'chat', 'チャット', badge(unread())));
      l.push(it('data-oomembers', 'room', `メンバー (${ost?.members?.length || 0})`));
      if (!solo && v && v.mine >= 0) l.push(it('data-autocpu', 'play', myAutoCpuOn() ? 'CPU操作を解除' : 'CPUに操作を任せる', '', !!v.outcome));
    }
    l.push(it('data-playsettings', 'set', '設定'));
    // 降参が無いゲーム(3 人以上など)では出さない。自分の番でない間は薄く出す
    if (v && (v.canResign || solQuitMove() != null) && !v.outcome) l.push(it('data-resign', 'flag', '降参', '', !resignOk(), 'red'));
    if (l.length === 1) return openPlaySettings(); // 設定しか無い時は、一覧をはさまずに開く
    openSheet(`<div class="mp-ml">${l.join('')}</div>`);
    const w = q('#sheetwrap'); w.classList.add('mp-menu', h ? 'h' : 'v'); q('#sheet').setAttribute('aria-label', 'メニュー');
    // 画面の中の物(チャット・引き出し)を開く時は、先に一覧を閉じる
    q('#sheet').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled && ['chatfab', 'autocpu', 'rule', 'list', 'undo'].some((k) => b.dataset[k] != null)) closeSheet(); });
  }

  // ---------------------------------------------------------------- 引き出し(ルール・駒の一覧・役の一覧)
  const drawer = (title, id) => `<div class="modal mp-sheet ${land() ? 'h' : 'v'}"><button class="mback" data-mback aria-label="閉じる"></button><div class="mbox" role="dialog" aria-label="${esc(title)}"><div class="mhd"><i class="mp-grip"></i><h3>${esc(title)}</h3><button type="button" class="btn mp-ib" data-mclose aria-label="閉じる">✕</button></div><div class="mbody rules" id="${id}">読み込んでいます…</div></div></div>`;
  // つまみを下へ引くと閉じ、上へ引くと画面いっぱいまで広がる
  document.addEventListener('pointerdown', (e) => {
    const hd = e.target.closest && e.target.closest('.mp-sheet.v .mhd'); if (!hd || e.target.closest('button')) return;
    const box = hd.parentElement, h0 = box.offsetHeight, y0 = e.clientY, t0 = performance.now(), z = box.getBoundingClientRect().height / h0 || 1;
    let dy = 0; box.style.transition = 'none';
    try { hd.setPointerCapture(e.pointerId); } catch (x) { /* 指を離した事が動画などに取られないように、つまみで受け続ける */ }
    const mv = (ev) => { if (ev.pointerId !== e.pointerId) return; dy = (ev.clientY - y0) / z; if (dy > 0) box.style.transform = `translateY(${dy}px)`; else { box.style.transform = ''; box.style.height = h0 - dy + 'px'; } };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      const fast = Math.abs(dy) > 24 && performance.now() - t0 < 260;
      if (dy > 90 || (fast && dy > 0)) { if (!box.classList.contains('full')) { closeFrom = dy; goBack(); return; } box.classList.remove('full'); }
      else if (dy < -50 || (fast && dy < 0)) box.classList.add('full');
      box.style.transition = ''; box.style.transform = ''; box.style.height = '';
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });

  // 引き出しを開く・閉じる時、盤がいきなり小さく・大きくならないように、前の大きさから滑らかに動かす
  const boardEl = () => ['.s3board', '.mjtable', '.mp-trick', '.mp-table'].map((c) => q('#boardwrap ' + c)).find(Boolean) || q('.mp-auto>#boardwrap>*');
  let closeFrom = 0, drawn = false;
  function snap() {
    if (!q('.mp')) return null;
    const b = boardEl(), d = q('.mp-sheet');
    return { rect: b && b.getBoundingClientRect(), drawer: d, key: q('.mp').classList.contains('mp-h') ? 'h' : 'v' };
  }
  function settle(s) {
    const was = drawn; drawn = sheetOn() && drawerOpen();
    const from = closeFrom; closeFrom = 0;
    if (!s || !sheetOn() || s.key !== key() || S.set.reduce || was === drawn) return;
    const b = boardEl();
    if (b && s.rect && s.rect.width) {
      const r = b.getBoundingClientRect(), z = r.width / (parseFloat(getComputedStyle(b).width) || r.width) || 1;
      if (r.width && (Math.abs(r.width - s.rect.width) > 2 || Math.abs(r.top - s.rect.top) > 2)) {
        const a = b.animate([{ transform: `translate(${(s.rect.left + s.rect.width / 2 - r.left - r.width / 2) / z}px,${(s.rect.top + s.rect.height / 2 - r.top - r.height / 2) / z}px) scale(${s.rect.width / r.width})` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
        a.id = 'mp-flip'; // 引き出しを開いている間は対局が止まるが、この動きは止めない(js/modal-pause.js)
      }
    }
    if (was && !drawn && s.drawer) { // 閉じる時は、引き出しの絵だけを下(横向きは右)へ滑らせて消す
      const g = s.drawer; g.querySelectorAll('video').forEach((v) => { try { v.pause(); } catch (e) {} });
      g.classList.remove('pop'); g.classList.add('bye'); g.setAttribute('inert', ''); g.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); document.body.appendChild(g);
      const end = land() ? 'translateX(100%)' : 'translateY(100%)';
      const a = g.querySelector('.mbox').animate([{ transform: land() ? 'none' : `translateY(${from}px)` }, { transform: end }], { duration: 200, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
      a.id = 'mp-flip'; a.onfinish = a.oncancel = () => g.remove(); setTimeout(() => g.remove(), 500);
    }
  }

  // ---------------------------------------------------------------- 駒の一覧(絵と短い説明の 2 列。引き出しの高さに収まる)
  const PIECES = [[8, 'まわりの 8 マスに 1'], [7, 'たてよこ どこまでも'], [6, 'ななめ どこまでも'], [5, 'ななめ後ろ以外に 1'], [4, '前と ななめに 1'], [3, '2 つ前の左右へ跳ぶ'], [2, '前に どこまでも'], [1, '前に 1'],
    [14, '飛車 + ななめに 1'], [13, '角行 + たてよこに 1'], [12, '金将と同じ'], [11, '金将と同じ'], [10, '金将と同じ'], [9, '金将と同じ']];
  const list = (id) => (id === 'mahjong' && window.MAHJONG_YAKU ? MAHJONG_YAKU() : id === 'shogi' && window.KOMA_SVG ? `<div class="mp-kl">${PIECES.map(([k, t]) => `<div><span class="km">${KOMA_SVG(k, 0)}</span><span>${t}</span></div>`).join('')}</div>` : '');

  // ルールの文のうち、PC の画面のボタンや場所を指している所を、スマホの形に言い換える
  const SAY = { mahjong: [['「打牌」を押すと', 'もう一度押すと'], ['固定の「打牌」で確定します', 'もう一度押すと切れます']], shogi: [['右の「駒の一覧」', '「駒の一覧」']] };
  const say = (id, s) => (isMob() && SAY[id] ? SAY[id].reduce((t, [a, b]) => t.replace(a, b), s) : s);

  window.MOBUI = { upright, fit, onPage, sheetOn, page, seats,
    games: GAMES, on, land, key, html, drawer, drawerOpen: () => on() && drawerOpen(), menu, dock, clock: clockTo, syncBadge, snap, settle, list, say, strip, place, note, side,
    // ゲームの描き方(js/boards/*.js)に渡す物
    api: () => (on() ? { land: land(), auto: auto(), plate, layout, lift } : null),
  };
})();
