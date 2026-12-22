/* スマホの対局画面の共通の部品(2026-12-22 ユーザーが決めた形)
 *  - 縦: 相手の札を盤のすぐ上、自分の札を盤のすぐ下、大きいボタンを一番下(案A)
 *  - ルールと駒・役の一覧: 下から上がる引き出し。盤はその上に小さくなって見えたまま(案D)
 *  - 横: 盤を真ん中いっぱいに。札や牌のゲームは画面全体を卓にする(案E)
 * 見出し・プレイヤーの札・下のボタン・「•••」の一覧・引き出しは、ここで 1 回だけ作り、どのゲームでも同じ物を使う(ゲームごとに作らない)。
 * ゲームの側は、A.mob がある時に A.mob.layout({opps, me, board, hand}) の形で盤を描くだけ。PC の画面はこのファイルを使わない。 */
'use strict';
(() => {
  // この形で描くゲームと、横向きの時の置き方。board = 盤を真ん中に、札を左右に / table = 画面全体が卓。
  // ここに無いゲームは、今までのスマホの画面のまま(形の確認が済んだら足していく)
  const GAMES = { shogi: 'board', hearts: 'table', mahjong: 'table' };
  const DOTS = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/></svg>';
  const COLORS = ['#4f78a8', '#7a62a3', '#a5566a', '#5a8a5e', '#a8793a', '#4d8a90'];
  const q = (s) => document.querySelector(s);
  const inPlay = () => S.screen === 'play' && !!cur && !!GAMES[cur.id];
  const on = () => inPlay() && isMob();
  const land = () => innerWidth > innerHeight * 1.1;
  // 描き直しが要るか(縦・横・PC の幅が変わったか)を見る印
  const key = () => (on() ? (land() ? 'h' : 'v') : '');
  const drawerOpen = () => S.modal === 'rules' || S.modal === 'list';
  const listName = () => (/shogi|gogo|chess/.test(cur.id) ? '駒' : '役');
  const unread = () => (online && typeof isChatEnabled === 'function' && isChatEnabled() ? S.chatUnread || 0 : 0);
  const badge = (n) => (n > 0 ? `<em class="mp-badge">${n > 99 ? '99+' : n}</em>` : '');
  const resignOk = () => !!view && ((view.canResign && view.human) || solQuitMove() != null) && !view.outcome && !busy && !(online && isMySeatAutoCpu());

  // ---------------------------------------------------------------- 対局画面の全体
  function html({ canUndo, chatPop }) {
    const btn = (attr, icon, label, dis) => `<button type="button" class="btn" ${attr} aria-label="${label}" ${dis ? 'disabled' : ''}>${ic(icon)}<span>${label}</span></button>`;
    return `<div class="screen play-screen mp ${land() ? 'mp-h' : 'mp-v'} mpt-${GAMES[cur.id]} mpg-${cur.id}${online ? ' is-online' : ''}${drawerOpen() ? ' mp-drawn' : ''}"><div class="stage">
      <div class="mp-top"><button type="button" class="btn mp-ib" ${online ? 'data-go="room"' : 'data-go="menu"'} aria-label="戻る">${ic('back')}</button><h2>${esc(matchTitle(cur, view?.board))}<b id="hround"></b></h2><button type="button" class="btn mp-ib" data-mpmenu aria-label="メニュー">${DOTS}<span id="mpBadge">${badge(unread())}</span></button></div>
      <div class="boardwrap" id="boardwrap"></div>
      <div class="mp-dock" id="mpDock" data-acts="0">${btn('data-undo', 'undo', '待った', !canUndo)}${btn(`data-rule="${cur.id}"`, 'book', 'ルール')}${hasList(cur.id) ? btn('data-list', 'list', listName()) : ''}<div class="acts" id="acts"></div></div>
      <div class="cutlayer" id="cutlayer"></div>
      <div class="resultlayer" id="result" hidden></div>
    </div>${chatPop}</div>`;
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
  // opps は画面の左から順(3 人なら 左・向かい・右、1 人なら向かい)
  const layout = ({ opps, me, board, hand = '', cls = '', attr = '' }) => {
    const pos = opps.length === 1 ? ['t'] : opps.length === 2 ? ['l', 'r'] : ['l', 't', 'r'];
    return `<div class="mp-lay ${cls}" ${attr}><div class="mp-opps n${opps.length}">${opps.map((p, i) => plate(p, 'opp ' + (pos[i] || ''))).join('')}</div><div class="mp-table">${board}</div><div class="mp-me">${plate(me, 'self')}</div>${hand}</div>`;
  };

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
  function dock() {
    const d = q('#mpDock'); if (!d) return;
    let auto = d.querySelector('#mpAuto');
    const on = online && view && !view.outcome && typeof myAutoCpuOn === 'function' && myAutoCpuOn();
    if (on && !auto) d.insertAdjacentHTML('beforeend', '<button type="button" class="btn gold" id="mpAuto" data-autocpu>CPU操作を解除</button>');
    else if (!on && auto) auto.remove();
    const n = d.querySelectorAll('#acts button').length + (on ? 1 : 0);
    d.dataset.acts = n === 0 ? '0' : n <= 2 ? 'few' : 'many';
  }
  const syncBadge = () => { const e = q('#mpBadge'); if (e) e.innerHTML = badge(S.chatOpen ? 0 : unread()); };

  // ---------------------------------------------------------------- 「•••」の一覧(縦 = 右上から下りる / 横 = 右から出る)
  function menu() {
    const h = land(), it = (attr, icon, label, extra = '', dis = false, cls = '') => `<button type="button" class="${cls}" ${attr} ${dis ? 'disabled' : ''}>${ic(icon)}<span>${label}</span>${extra}</button>`;
    const solo = online && isSoloIdleMatch();
    const l = [];
    if (h) { l.push(it(`data-rule="${cur.id}"`, 'book', 'ルール')); }
    if (online) {
      l.push(it('data-chatfab', 'chat', 'チャット', badge(unread())));
      l.push(it('data-oomembers', 'room', `メンバー (${ost?.members?.length || 0})`));
      if (!solo && view && view.mine >= 0) l.push(it('data-autocpu', 'play', myAutoCpuOn() ? 'CPU操作を解除' : 'CPUに操作を任せる', '', !!view.outcome));
    }
    l.push(it('data-playsettings', 'set', '設定'));
    // 降参が無いゲーム(3 人以上など)では出さない。自分の番でない間は薄く出す
    if (view && (view.canResign || solQuitMove() != null) && !view.outcome) l.push(it('data-resign', 'flag', '降参', '', !resignOk(), 'red'));
    if (l.length === 1) return openPlaySettings(); // 設定しか無い時は、一覧をはさまずに開く
    openSheet(`<div class="mp-ml">${l.join('')}</div>`);
    const w = q('#sheetwrap'); w.classList.add('mp-menu', h ? 'h' : 'v'); q('#sheet').setAttribute('aria-label', 'メニュー');
    // 画面の中の物(チャット・引き出し)を開く時は、先に一覧を閉じる
    q('#sheet').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled && ['chatfab', 'autocpu', 'rule', 'list'].some((k) => b.dataset[k] != null)) closeSheet(); });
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
  const boardEl = () => ['.s3board', '.mjtable', '.mp-trick', '.mp-table'].map((c) => q('#boardwrap ' + c)).find(Boolean);
  let closeFrom = 0, drawn = false;
  function snap() {
    if (!q('.mp')) return null;
    const b = boardEl(), d = q('.mp-sheet');
    return { rect: b && b.getBoundingClientRect(), drawer: d, key: q('.mp').classList.contains('mp-h') ? 'h' : 'v' };
  }
  function settle(s) {
    const was = drawn; drawn = on() && drawerOpen();
    const from = closeFrom; closeFrom = 0;
    if (!s || !on() || s.key !== key() || S.set.reduce || was === drawn) return;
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

  window.MOBUI = {
    games: GAMES, on, land, key, html, drawer, drawerOpen: () => on() && drawerOpen(), menu, dock, clock: clockTo, syncBadge, snap, settle, list, say,
    // ゲームの描き方(js/boards/*.js)に渡す物
    api: () => (on() ? { land: land(), plate, layout, lift } : null),
  };
})();
