/* PC向けゲームパッド(PAD)操作対応
   - 十字キー(共通の「カーソル移動」割り当て): 選択枠(.gp-focus)を要素間で動かす
   - 左スティック: 盤面以外(メニュー・設定・ロビー等)では十字キーと同じ選択枠の方向移動。
     盤面では、セル指定型など「盤上の位置を指す」ゲーム(CURSOR_GAMES)でのみ専用カーソル
     (自分の席色+名前タグ)を動かし、それ以外のゲームでは選択枠の方向移動として働く
   - ボタンの割り当ては js/padconfig.js の PADCFG を参照する(共通/ゲーム別)
   - キーボード割り当ての実効のために PADACT を公開する(padconfig.js から使う) */
'use strict';
(() => {
  const INTERACT_SEL = [
    'button:not([disabled]):not([tabindex="-1"]):not(.mback):not(.cutin):not(.toast)',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    '[role="switch"]:not([disabled])',
    '[data-pc-row]',
    '#boardwrap [data-sq]',
    '#boardwrap [data-i]',
    '#boardwrap [data-hand]',
    '#boardwrap [data-pit]',
    '#boardwrap [data-e]',
    '#boardwrap [data-col]',
    '#boardwrap [data-p]',
    '#boardwrap [data-off]',
    '#boardwrap [data-t]',
    '#boardwrap [data-tok]',
    '#boardwrap [data-pos]',
    '#boardwrap [data-card]',
    '#boardwrap [data-k]',
    '#boardwrap [data-src]',
    '#boardwrap [data-dest]',
    '#boardwrap [data-draw]',
    '#boardwrap [data-roll]',
    '#boardwrap [data-spin]',
    '#boardwrap [data-lm]',
    '#boardwrap [data-d]',
    '#boardwrap [data-die]',
    '#boardwrap [data-cat]',
    '#boardwrap [data-ycell]',
    '#boardwrap [data-tgt]',
    '#boardwrap [data-bet]',
    '#boardwrap [data-pass]',
    '#boardwrap [data-slide-tile]',
    '#boardwrap [data-mine-cell]',
    '#boardwrap [data-extra-mine]',
    '#boardwrap [data-extra-mine-attack]',
    '#boardwrap [data-extra-mine-mode]',
    '#boardwrap [data-extra-poet-pick]',
    '#boardwrap [data-qpawn]',
    '#boardwrap [data-qdhit]',
    '[data-wolf-target]',
    '[data-wolf-stamp]',
  ].join(',');

  const connectedPads = new Map();
  const prevBtn = new Map();
  const repeatState = { dir: '', nextAt: 0 };
  const fallRep = new Map();
  let curFocus = null;
  let rafId = null;

  const dead = (el) => {
    if (!el || !el.isConnected) return true;
    if (el.disabled || el.classList.contains('disabled') || el.classList.contains('waiting')) return true;
    if (el.closest('[hidden],[inert],.is-hidden')) return true;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return true;
    const r = el.getBoundingClientRect();
    // SVG の線(ドット＆ボックスの横線・縦線)は幅か高さが 0 なので、どちらかに大きさがあれば押せる物とする
    if (el instanceof SVGElement) return r.width <= 1 && r.height <= 1;
    return r.width <= 1 || r.height <= 1;
  };

  function getScope() {
    return $('.mn-film') || $('#sheetwrap') || $('.modal') || app || document.body;
  }

  function isActionable(el) {
    if (dead(el)) return false;
    if (el.matches('input, select, button')) return true;
    if (el.matches('.spile[data-dest], .slot[data-dest]')) {
      return el.matches('.can') || el.children.length === 0 || !!el.querySelector(':scope > .empty');
    }
    return true;
  }

  function getCandidates() {
    const scope = getScope();
    if (!scope) return [];
    const raw = [...scope.querySelectorAll(INTERACT_SEL)].filter(isActionable);
    const set = new Set(raw);
    return raw.filter((el) => {
      if (el.matches('.spile[data-dest]')) return true;
      for (const other of set) {
        if (other !== el && el.contains(other) && !other.matches('.pcard')) return false;
      }
      return true;
    });
  }

  function anchorRect(el) {
    if (el.matches('.spile[data-dest]')) {
      const target = el.querySelector(':scope > .pcard:last-child') || el.lastElementChild || el;
      return target.getBoundingClientRect();
    }
    return el.getBoundingClientRect();
  }

  function clearFocus(keepRef = false) {
    document.querySelectorAll('.gp-focus').forEach((e) => e.classList.remove('gp-focus'));
    document.body.classList.remove('gpnav');
    if (!keepRef) curFocus = null;
  }

  // 盤の部品に枠がある時は、その部品の目印(data-i="5" など)を覚えておき、盤を描き直した後も同じ部品に枠を戻す
  let focusKey = '';
  const boardKeyOf = (el) => {
    if (!el || !el.closest || !el.closest('#boardwrap') || !el.attributes) return '';
    for (const a of el.attributes) if (a.name.startsWith('data-') && INTERACT_SEL.includes(`#boardwrap [${a.name}]`)) return `#boardwrap [${a.name}="${CSS.escape(a.value)}"]`;
    return '';
  };
  function refocus() {
    if (!focusKey || !document.body.classList.contains('gpnav') || (curFocus && curFocus.isConnected)) return;
    const el = document.querySelector(focusKey);
    if (el && isActionable(el)) setFocus(el);
  }
  function setFocus(el) {
    if (!el || !el.isConnected) return;
    focusKey = boardKeyOf(el);
    document.querySelectorAll('.gp-focus').forEach((e) => {
      if (e !== el) e.classList.remove('gp-focus');
    });
    document.body.classList.add('gpnav');
    curFocus = el;
    el.classList.add('gp-focus');
    try { el.focus({ preventScroll: true }); } catch (e) {}
    // 盤の SVG の当たり判定(rect・g など)はそのままではフォーカスできない。Tab の順には入れずに(tabindex=-1)フォーカスだけ移す
    // (前は枠だけ盤に移り、フォーカスは前のボタンに残ったので、Enter でそのボタンを押していた)
    if (document.activeElement !== el && el.closest && el.closest('#boardwrap')) {
      try { el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } catch (e) {}
      if (document.activeElement !== el && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    if (el.dataset && el.dataset.tile && S.screen === 'menu' && S.sel !== el.dataset.tile) {
      S.sel = el.dataset.tile;
      document.querySelectorAll('[data-tile]').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.tile === S.sel)));
      const dt = $('.detail');
      if (dt && typeof detail === 'function') dt.outerHTML = detail();
      if (typeof sfxHover === 'function') sfxHover();
    }
  }

  function ensureFocus() {
    if (curFocus && !curFocus.isConnected) refocus();
    if (curFocus && curFocus.isConnected && getScope().contains(curFocus) && isActionable(curFocus)) {
      if (!curFocus.classList.contains('gp-focus')) { curFocus.classList.add('gp-focus'); document.body.classList.add('gpnav'); }
      return curFocus;
    }
    const all = getCandidates();
    if (!all.length) { clearFocus(); return null; }
    const scope = getScope();
    const preferred =
      (S.sel && scope.querySelector(`[data-tile="${S.sel}"]`)) ||
      scope.querySelector('#boardwrap .can, #boardwrap .tokcan, #boardwrap .mcan, #boardwrap .tap, #boardwrap [data-roll]:not([disabled]), #boardwrap [data-spin]:not([disabled])') ||
      scope.querySelector('#acts button:not([disabled]):not(.waiting)') ||
      scope.querySelector('[data-start]:not([disabled]), .btn.primary:not([disabled]), .btn.gold:not([disabled])') ||
      all[0];
    setFocus(all.includes(preferred) ? preferred : all[0]);
    return curFocus;
  }

  function moveFocus(dirKey) {
    const all = getCandidates();
    if (!all.length) return;
    /* キーボード等でフォーカスが別の要素へ移っていたら、それを現在の枠として取り込む */
    const ae = document.activeElement;
    if (ae && ae !== curFocus && all.includes(ae)) {
      document.querySelectorAll('.gp-focus').forEach((e) => { if (e !== ae) e.classList.remove('gp-focus'); });
      curFocus = ae;
      ae.classList.add('gp-focus');
      document.body.classList.add('gpnav');
    }
    if (!curFocus || !all.includes(curFocus)) {
      ensureFocus();
      return;
    }
    if (curFocus.matches('input[type="range"]') && (dirKey === 'ArrowLeft' || dirKey === 'ArrowRight')) {
      const step = (+curFocus.step || 5) * (dirKey === 'ArrowRight' ? 1 : -1);
      const min = curFocus.min !== '' ? +curFocus.min : 0;
      const max = curFocus.max !== '' ? +curFocus.max : 100;
      curFocus.value = String(Math.max(min, Math.min(max, (+curFocus.value || 0) + step)));
      curFocus.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const a = anchorRect(curFocus);
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    const vec = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[dirKey];
    // まず「その方向の帯の中(直交軸で重なる要素)」だけから一番近いものを探し、
    // 無い時だけ方向のコーン(横ずれが縦距離の1.5倍+24px以内)にあるものを探す。
    // (app.js の navMove と同じ方式。グリッドの上移動で横のサイドバーへ飛ばないように)
    const horiz = vec[0] !== 0;
    let band = null, bandMain = Infinity, bandSide = Infinity, cone = null, coneScore = Infinity;
    for (const cand of all) {
      if (cand === curFocus) continue;
      const r = anchorRect(cand);
      const dx = r.left + r.width / 2 - ax;
      const dy = r.top + r.height / 2 - ay;
      const main = dx * vec[0] + dy * vec[1];
      if (main <= 4) continue;
      const side = Math.abs(dx * vec[1] + dy * vec[0]);
      const overlap = horiz ? (Math.max(a.top, r.top) <= Math.min(a.bottom, r.bottom) + 6) : (Math.max(a.left, r.left) <= Math.min(a.right, r.right) + 6);
      if (overlap) {
        if (main < bandMain || (main === bandMain && side < bandSide)) { band = cand; bandMain = main; bandSide = side; }
      } else if (side <= main * 1.5 + 24) {
        const sc = main + side * 2.1;
        if (sc < coneScore) { coneScore = sc; cone = cand; }
      }
    }
    const best = band || cone;
    if (best) setFocus(best);
  }

  function triggerClick(el) {
    if (!el || dead(el)) return;
    if (el.matches('select')) {
      el.focus();
      const n = el.options.length;
      if (n > 0) {
        el.selectedIndex = (el.selectedIndex + 1) % n;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    if (el.matches('input[type="checkbox"]')) {
      el.checked = !el.checked;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (el.matches('input[type="text"], input:not([type]), textarea')) {
      el.focus();
      return;
    }
    if (typeof el.click === 'function') {
      el.click();
    } else {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    }
  }

  function handleBumper(delta) {
    const scope = getScope();
    const cats = [...scope.querySelectorAll('.setcats button:not([disabled])')];
    if (cats.length > 1) {
      const idx = Math.max(0, cats.findIndex((b) => b.getAttribute('aria-current') === 'true'));
      triggerClick(cats[(idx + delta + cats.length) % cats.length]);
      return;
    }
    const tabs = [...scope.querySelectorAll('.rail .tabs button:not([disabled])')];
    if (tabs.length > 1) {
      const idx = Math.max(0, tabs.findIndex((b) => b.getAttribute('aria-current') === 'page'));
      triggerClick(tabs[(idx + delta + tabs.length) % tabs.length]);
      return;
    }
    const areas = [scope.querySelector('#boardwrap [data-src], #boardwrap [data-i], #boardwrap [data-sq], #boardwrap [data-card], #boardwrap [data-k], #boardwrap [data-die], #boardwrap [data-pit], #boardwrap [data-col]'),
      scope.querySelector('#acts button:not([disabled]):not(.waiting)'),
      scope.querySelector('.side .ops button:not([disabled]), .mp-dock>button:not([disabled])')].filter((x) => x && !dead(x));
    if (areas.length) {
      const curArea = curFocus && curFocus.closest('#boardwrap') ? 0 : curFocus && curFocus.closest('#acts') ? 1 : 2;
      setFocus(areas[(curArea + delta + areas.length) % areas.length]);
    }
  }

  function handleCancel() {
    if (typeof ddOpen !== 'undefined' && ddOpen && typeof ddClose === 'function') return ddClose(true);
    if (typeof sel !== 'undefined' && sel != null && S.screen === 'play' && !$('#sheetwrap') && !$('.modal')) {
      sel = null;
      if (typeof drawPlay === 'function') drawPlay(true);
      return;
    }
    if (typeof goBack === 'function') goBack();
  }

  /* ---------- スティックカーソル(自分の席色+「あなた」タグ。スティック操作中だけ表示) ---------- */
  const cur = { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2), shown: false, lastMove: 0, lastNow: 0, el: null, sig: '' };
  function cursorIdentity() {
    let color = '#C8463C', name = 'あなた';
    try {
      if (typeof meName === 'function') name = meName() || 'あなた';
      if (typeof boardMatch !== 'undefined' && boardMatch.state && typeof boardMatch.myId === 'function') {
        const idx = boardMatch.state.seats.findIndex((s) => s.id === boardMatch.myId());
        if (idx >= 0 && typeof SEAT_COLORS !== 'undefined') color = SEAT_COLORS[idx % SEAT_COLORS.length];
      } else if (typeof S !== 'undefined' && S.screen === 'play' && typeof view !== 'undefined' && view && view.mine >= 0 && typeof SEAT_COLORS !== 'undefined') {
        color = SEAT_COLORS[view.mine % SEAT_COLORS.length];
      }
    } catch (e) {}
    return { color, name };
  }
  function ensureCursorEl() {
    if (cur.el && cur.el.isConnected) return cur.el;
    const el = document.createElement('div');
    el.id = 'padcursor';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    cur.el = el;
    return el;
  }
  function showCursor() {
    const el = ensureCursorEl();
    const { color, name } = cursorIdentity();
    const sig = color + '|' + name;
    if (sig !== cur.sig) {
      cur.sig = sig;
      el.className = 'rcur turn';
      el.style.setProperty('--cc', color);
      el.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 3l15 8.500-6.500 1.800L9.500 20z" fill="${color}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg><span class="tag"><i>${esc(name[0] || 'あ')}</i>${esc(name)}</span>`;
    }
    el.style.transform = `translate(${cur.x}px, ${cur.y}px)`;
    el.classList.add('on');
    cur.shown = true;
  }
  function hideCursor() {
    if (cur.el) cur.el.classList.remove('on');
    cur.shown = false;
  }
  function cursorStick(gp, cfgGame) {
    let stick = 'lstick';
    if (cfgGame && typeof PADCFG !== 'undefined' && PADCFG.cfg.pad[cfgGame] && PADCFG.cfg.pad[cfgGame].cursor) stick = PADCFG.cfg.pad[cfgGame].cursor;
    const base = stick === 'rstick' ? 2 : 0;
    const ax = gp.axes && gp.axes.length > base ? gp.axes[base] : 0;
    const ay = gp.axes && gp.axes.length > base + 1 ? gp.axes[base + 1] : 0;
    return [ax || 0, ay || 0];
  }
  /* 専用カーソルを出してよいゲーム(盤面でのみ)。方針(ユーザー指示 2026-11-27):
     - 盤面以外(メニュー/ゲーム設定/ロビー/設定画面)ではスティックでカーソルを一切出さない。
       左スティックは十字キーと完全に同じ「選択枠の方向移動」として働く。
     - 盤面でも、「絶対にマウスカーソルを使うゲーム」=盤上のセル・位置を指定する操作が
       本来の遊び方であるゲームに限ってカーソルを出す。それ以外ではスティックは方向操作
       (選択枠の移動、そのゲームの方向割り当て)として働く。
     カーソルを出すゲーム(セル・位置指定型): 将棋/5五将棋/リバーシ/コネクトフォー/五目/
     ヘックス/マンカラ/モリス/チェッカー/チェス/ドット&ボックス/ウサギと猟犬/
     チャイニーズチェッカー/ルドー/バックギャモン/碁/麻雀(牌を指して切る)/
     人生すごろく(進路のマスを選ぶ)/スライドパズル(タイルを指す)/マインスイーパー(マス指定)/
     バトルシップ/コリドール/ブロクス/ガイスター/クアルト/ペグソリティア/
     ルーレット(ベット位置を指定)。根拠の詳細は gametest2/FINDINGS2.md の一覧表。
     出さないゲーム: 落ちもの(パクリス/ぶにょぶにょ。スティックは方向操作化済み)、
     チンチロリン(「振る」単一アクション)、カードゲーム類(手札は選択枠で選べる)、
     ソリティア/スパイダー(選択枠に専用対応あり)、ラミィキューブ/ヨット/人狼/
     坊主めくり/胸毛絶体絶命/ヒット&ブロー(ボタン・札・対象はすべて選択枠の候補になる)。 */
  const CURSOR_GAMES = new Set(['shogi', 'gogo', 'reversi', 'connect4', 'gomoku', 'hex',
    'mancala', 'morris', 'checkers', 'chess', 'dots', 'hare', 'chinese', 'ludo', 'backgammon',
    'go', 'mahjong', 'life', 'slide', 'mine', 'mineVersus', 'battleship', 'quoridor', 'blokus',
    'geister', 'quarto', 'pegsolitaire', 'roulette']);
  function updateStickCursor(gp, now, cfgGame, blocked) {
    if (blocked) { if (cur.shown) hideCursor(); cur.lastNow = now; return; }
    const [sx, sy] = cursorStick(gp, cfgGame);
    const mag = Math.hypot(sx, sy);
    const dt = Math.min(64, Math.max(1, now - (cur.lastNow || now)));
    cur.lastNow = now;
    if (mag > 0.22) {
      const v = 980 * Math.min(1, mag);
      cur.x = Math.max(0, Math.min(window.innerWidth - 1, cur.x + sx * v * dt / 1000));
      cur.y = Math.max(0, Math.min(window.innerHeight - 1, cur.y + sy * v * dt / 1000));
      cur.lastMove = now;
      showCursor();
    } else if (cur.shown && now - cur.lastMove > 2200) {
      hideCursor();
    }
  }
  // マウスを動かしたら、スティックの専用カーソルはすぐ消す(マウス操作に切り替えたら残さない)
  document.addEventListener('mousemove', (e) => {
    if (!cur.shown || !e.isTrusted || (!e.movementX && !e.movementY)) return;
    hideCursor();
  }, { passive: true });
  function clickAtCursor() {
    if (!cur.shown) return false;
    const el = document.elementFromPoint(cur.x, cur.y);
    if (cur.el) { cur.el.classList.remove('click'); void cur.el.offsetWidth; cur.el.classList.add('click'); }
    if (el && el !== cur.el) {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: cur.x, clientY: cur.y }));
    }
    return true;
  }

  /* ---------- アクションの実効(パッド/キーボード共通) ---------- */
  const PLAY_SCREENS = ['play', 'extraPlay', 'bunyoPlay', 'pakurisPlay', 'minePlay', 'slidePlay', 'wolfPlay'];
  function currentCfgGame() {
    return (typeof PADCFG !== 'undefined') ? PADCFG.mapGame(PADCFG.currentGame()) : null;
  }
  function fallingGame() {
    if (S.screen === 'pakurisPlay' || (S.screen === 'extraPlay' && typeof boardMatch !== 'undefined' && boardMatch.state?.game === 'pakuris')) return 'pakuris';
    if (S.screen === 'bunyoPlay' || (S.screen === 'extraPlay' && typeof boardMatch !== 'undefined' && boardMatch.state?.game === 'bunyo')) return 'bunyo';
    return null;
  }
  function clickActButton(label) {
    const b = [...document.querySelectorAll('#acts button')].find((x) => !x.disabled && !x.classList.contains('waiting') && x.textContent.includes(label));
    if (b) { b.click(); return true; }
    return false;
  }
  function mySeatIdx() {
    try {
      if (typeof boardMatch !== 'undefined' && boardMatch.state && typeof boardMatch.myId === 'function') {
        return boardMatch.state.seats.findIndex((s) => s.id === boardMatch.myId());
      }
    } catch (e) {}
    return -1;
  }
  function mineCellTarget() {
    if (cur.shown) {
      const el = document.elementFromPoint(cur.x, cur.y);
      const c = el && el.closest ? el.closest('[data-mine-cell], [data-extra-mine]') : null;
      if (c) return c;
    }
    const f = curFocus || document.activeElement;
    return f && f.closest ? f.closest('[data-mine-cell], [data-extra-mine]') : null;
  }
  function dispatchOn(el, type) {
    if (el) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
  }

  function commonAction(a) {
    const film = $('.mn-film');
    if (film) {
      const skip = film.querySelector('.mf-skip');
      if (a === 'ok' || a === 'cancel') skip?.click();
      else skip?.focus({preventScroll:true});
      return;
    }
    if (a === 'ok') { if (!clickAtCursor()) triggerClick(ensureFocus()); return; }
    if (a === 'cancel') { handleCancel(); return; }
    if (a === 'up') return moveFocus('ArrowUp');
    if (a === 'down') return moveFocus('ArrowDown');
    if (a === 'left') return moveFocus('ArrowLeft');
    if (a === 'right') return moveFocus('ArrowRight');
    if (a === 'tabPrev') return handleBumper(-1);
    if (a === 'tabNext') return handleBumper(1);
    if (a === 'settings') {
      if ($('#sheetwrap')) { closeSheet(); return; }
      // ルールなどの窓を開いている時は、その窓を閉じるだけ。対局中に全体の設定へ移って対局が消えないように(QA PC-KEY-05)
      if (S.modal) { if (typeof goBack === 'function') goBack(); return; }
      const scope = getScope();
      const playSet = scope.querySelector('[data-playsettings], [data-slide-settings], [data-bunyo-settings], [data-pakuris-settings], [data-mine-settings], [data-mpmenu]');
      if (playSet && !$('.modal')) { triggerClick(playSet); return; }
      if (PLAY_SCREENS.includes(S.screen)) return; // 対局中は対局の設定だけ(歯車が無い画面では何もしない)
      if (S.screen === 'settings') { go('menu'); return; }
      go('settings');
      return;
    }
    if (a === 'chat') {
      const fab = document.querySelector('[data-chatfab]');
      if (fab) { triggerClick(fab); return; }
      const inp = document.querySelector('#chatin');
      if (inp) { inp.focus(); return; }
      if (typeof togglePlayChat === 'function') togglePlayChat();
    }
  }

  function gameAction(g, a) {
    if (a === 'ok') return commonAction('ok');
    if (a === 'cancel') return commonAction('cancel');
    if (a === 'cursor') return;
    if (g === 'pakuris' || g === 'bunyo') {
      const game = g === 'pakuris' ? (typeof pakurisGame !== 'undefined' ? pakurisGame : null) : (typeof bunyoGame !== 'undefined' ? bunyoGame : null);
      if (!game) return;
      const m = { left: 'left', right: 'right', down: 'down', drop: 'drop', rotR: 'rotate', rotL: 'rotateL', hold: 'hold' }[a];
      if (m) game.action(m);
      return;
    }
    if (g === 'battleship') {
      // 置く・撃つ = カーソルの所を押す(艦の上なら持ち上げる・もう一度で置く)。向き = 持っている艦か、カーソルの下の艦を回す
      if (a === 'rotate') { if (window.__bsPad) window.__bsPad('rotate', cur.x, cur.y); }
      else commonAction('ok');
      return;
    }
    if (g === 'quoridor') {
      const idx = mySeatIdx();
      // 通信でない対局(ひとり・同じPC)では席の番号が取れないので、盤の「自分の駒」の印で探す(QA PC-KEY-08)
      const pawn = (idx >= 0 ? document.querySelector(`#boardwrap [data-qpawn="${idx}"]`) : null) || document.querySelector('#boardwrap .qd-pawn.me[data-qpawn]');
      if (a === 'move') { dispatchOn(pawn, 'click'); return; }
      if (a === 'wallmode') {
        const canWall = [...document.querySelectorAll('#acts button')].some((x) => !x.disabled && x.textContent.includes('壁を置く'));
        if (canWall) dispatchOn(pawn, 'click');
        else dispatchOn(document.querySelector('#boardwrap [data-qdhit]'), 'click');
        return;
      }
      if (a === 'placewall') clickActButton('壁を置く');
      else if (a === 'rotatewall') clickActButton('向きを変える');
      return;
    }
    if (g === 'blokus') {
      if (a === 'place') commonAction('ok');
      else if (a === 'rotate') { if (typeof window.__bkPadRotate === 'function') window.__bkPadRotate(); }
      else if (a === 'flip') { if (typeof window.__bkPadFlip === 'function') window.__bkPadFlip(); }
      else if (a === 'pass') { const pb = document.querySelector('#boardwrap button[data-m="999999"]'); if (pb) pb.click(); }
      return;
    }
    if (g === 'mine') {
      const cell = mineCellTarget();
      if (!cell) return;
      // 周りを開くは、旗モードでも開く(クリックにすると旗モードでは旗になった。QA PC-MINE-04)
      if (a === 'chord' && S.screen === 'minePlay' && cell.dataset.mineCell != null) { if (/^[1-8]$/.test(cell.dataset.code || '')) minesGame.chord(+cell.dataset.mineCell); return; }
      if (a === 'open' || a === 'chord') dispatchOn(cell, 'click');
      else if (a === 'flag') dispatchOn(cell, 'contextmenu');
    }
  }

  window.PADACT = { commonAction, gameAction, refocus };

  function dispatchButton(btn) {
    const cfgGame = currentCfgGame();
    if (cfgGame && PLAY_SCREENS.includes(S.screen)) {
      const act = PADCFG.actionFor(cfgGame, btn);
      if (act && act !== 'cursor') { gameAction(cfgGame, act); return; }
    }
    const act = (typeof PADCFG !== 'undefined') ? PADCFG.actionFor('common', btn) : null;
    // 方向(選択枠移動)は focusRepeat が担当するので、エッジ側では二重に動かさない
    if (act && act !== 'up' && act !== 'down' && act !== 'left' && act !== 'right') commonAction(act);
  }

  /* シート(終了確認・設定など)やモーダルを開いている時のボタン。
     ゲーム側の割り当ては一切使わず、共通の割り当てだけでダイアログ内を操作する
     (決定=枠の要素を押す / キャンセル=閉じる / タブ切替)。方向は focusRepeat が枠を動かす */
  function overlayButton(btn) {
    const act = (typeof PADCFG !== 'undefined') ? PADCFG.actionFor('common', btn) : null;
    if (!act) return;
    if (act === 'ok') { if (!clickAtCursor()) triggerClick(ensureFocus()); return; }
    if (act === 'cancel') { handleCancel(); return; }
    if (act === 'tabPrev') return handleBumper(-1);
    if (act === 'tabNext') return handleBumper(1);
    // up/down/left/right は focusRepeat が処理する。settings/chat はダイアログ表示中は無効
  }

  /* パクリス/ぶにょぶにょ: 左スティックも十字キーと同じ方向操作として使う。
     倒した方向に割り当てられた操作(そのゲームの十字キー割り当て)を出す。
     押し続け: 初回は即時 → DAS 160ms の後に ARR 40ms で連続(テトリス/ぷよぷよの標準的な操作感)。
     ハードドロップ等の単発操作は、倒した瞬間に1回だけ出す */
  const stickFallState = { dir: '', nextAt: 0, startedAt: 0 };
  const FALL_ACT_MAP = { left: 'left', right: 'right', down: 'down', drop: 'drop', rotR: 'rotate', rotL: 'rotateL', hold: 'hold' };
  function stickFall(gp, now, cfgGame) {
    const ax = gp.axes && gp.axes.length > 0 ? gp.axes[0] : 0;
    const ay = gp.axes && gp.axes.length > 1 ? gp.axes[1] : 0;
    let dir = '';
    if (Math.abs(ax) > 0.55 || Math.abs(ay) > 0.55) dir = Math.abs(ax) >= Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : (ay > 0 ? 'down' : 'up');
    if (!dir) { stickFallState.dir = ''; return; }
    const btn = { left: 'dleft', right: 'dright', down: 'ddown', up: 'dup' }[dir];
    const act = (typeof PADCFG !== 'undefined') ? PADCFG.actionFor(cfgGame, btn) : null;
    const m = act ? FALL_ACT_MAP[act] : null;
    if (!m) { stickFallState.dir = ''; return; }
    const game = cfgGame === 'pakuris' ? pakurisGame : bunyoGame;
    if (m !== 'left' && m !== 'right' && m !== 'down') {
      if (stickFallState.dir !== dir) { stickFallState.dir = dir; game.action(m); }
      return;
    }
    if (stickFallState.dir !== dir) {
      stickFallState.dir = dir; stickFallState.startedAt = now; stickFallState.nextAt = now + 160;
      game.action(m);
      return;
    }
    if (now >= stickFallState.nextAt) { stickFallState.nextAt = now + 40; game.action(m); }
  }

  /* 方向の連続入力(選択枠移動)。now は rAF の時刻 */
  function focusRepeat(dirKey, now) {
    if (!dirKey) { repeatState.dir = ''; repeatState.nextAt = 0; return; }
    if (repeatState.dir !== dirKey || now >= repeatState.nextAt) {
      const initial = repeatState.dir !== dirKey;
      repeatState.dir = dirKey;
      repeatState.nextAt = now + (initial ? 310 : 110);
      if (S.screen === 'slidePlay' && typeof slideGame !== 'undefined' && slideGame.key(dirKey)) return;
      moveFocus(dirKey);
    }
  }

  /* 落ちもの系(パクリス/ぶにょぶにょ): 割り当てられたボタンを押しっぱなしでも動くようにする
     十字キーはエッジ処理から外してあるので初回分もここで出し、それ以外のボタンは
     エッジ処理が初回分を出すので、ここでは長押しリピート分だけを足す */
  const FALL_REPEAT = { left: 1, right: 1, down: 1 };
  function fallingHeld(gp, pressed, now, cfgGame) {
    const game = cfgGame === 'pakuris' ? pakurisGame : bunyoGame;
    for (let i = 0; i < 16; i++) {
      const btn = PAD_ID_BY_INDEX[i];
      const st = fallRep.get(btn);
      if (!pressed[i]) { if (st) fallRep.delete(btn); continue; }
      const act = PADCFG.actionFor(cfgGame, btn);
      const m = act ? { left: 'left', right: 'right', down: 'down', drop: 'drop', rotR: 'rotate', rotL: 'rotateL', hold: 'hold' }[act] : null;
      if (!m) { fallRep.delete(btn); continue; }
      const isDpad = i >= 12 && i <= 15;
      if (!st) {
        fallRep.set(btn, { nextAt: now + 300 });
        if (isDpad) game.action(m);
      } else if (FALL_REPEAT[act] && now >= st.nextAt) {
        st.nextAt = now + 105;
        game.action(m);
      }
    }
  }

  function syncConnectedPads(pads) {
    const aliveIds = new Set();
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const key = `${gp.index}:${gp.id || 'pad'}`;
      aliveIds.add(key);
      if (!connectedPads.has(key)) {
        connectedPads.set(key, gp.id || 'コントローラー');
        const label = gp.id ? gp.id.replace(/\s*\(.*?\)\s*/g, '').slice(0, 26) : 'コントローラー';
        if (typeof toast === 'function') toast({ w: 'コントローラー接続', t: `${label || 'PAD'} が使えます` });
      }
      if (typeof PADCFG !== 'undefined') PADCFG.notePad(gp);
    }
    for (const key of [...connectedPads.keys()]) {
      if (!aliveIds.has(key)) {
        connectedPads.delete(key);
        prevBtn.delete(key);
        if (!connectedPads.size) {
          clearFocus();
          hideCursor();
          if (typeof toast === 'function') toast({ w: 'コントローラー切断', t: 'コントローラーが切断されました' });
        }
      }
    }
  }

  function pollOne(gp, now) {
    const key = `${gp.index}:${gp.id || 'pad'}`;
    const prev = prevBtn.get(key) || [];
    const btns = gp.buttons || [];
    const pressedArr = btns.map((b) => !!(b && (b.pressed || b.value > 0.5)));
    const pressed = (i) => !!pressedArr[i];
    const justPressed = (i) => pressedArr[i] && !prev[i];

    const padcfgOpen = (typeof PADCFG !== 'undefined') && PADCFG.isOpen();
    /* キーコンフィグ以外のシート(終了確認・設定など)/モーダルが開いているか */
    const overlayOpen = !padcfgOpen && !!(document.querySelector('#sheetwrap') || document.querySelector('.modal'));
    const cfgGame = currentCfgGame();
    const appGame = (typeof PADCFG !== 'undefined') ? PADCFG.currentGame() : null;
    const onBoard = PLAY_SCREENS.includes(S.screen);
    /* カーソルを出してよいのは「盤面」かつ「セル・位置指定型のゲーム」の時だけ。
       盤面以外と、それ以外のゲームではスティックは選択枠の方向移動になる */
    const cursorOK = !padcfgOpen && !overlayOpen && onBoard && !!appGame && CURSOR_GAMES.has(appGame);
    const fg = (!padcfgOpen && !overlayOpen && onBoard) ? fallingGame() : null;

    updateStickCursor(gp, now, cfgGame, !cursorOK);

    // 方向入力
    if (padcfgOpen) {
      /* コンフィグ画面を開いている間、パッド入力は padconfig 側だけが受け取る
         (割り当て待ちの取り込みとパッド図のハイライトのみ)。ここでは何もしない */
      repeatState.dir = ''; repeatState.nextAt = 0;
      stickFallState.dir = '';
    } else if (fg) {
      fallingHeld(gp, pressedArr, now, fg);
      stickFall(gp, now, fg);
    } else {
      stickFallState.dir = '';
      let dir = '';
      if (typeof PADCFG !== 'undefined') {
        for (const [act, dk] of [['up', 'ArrowUp'], ['down', 'ArrowDown'], ['left', 'ArrowLeft'], ['right', 'ArrowRight']]) {
          const b = PADCFG.bind('common', act);
          if (b && pressed(PAD_INDEX[b])) { dir = dk; break; }
        }
      }
      /* カーソルを出さない文脈(盤面以外・カーソル不要の盤面・ダイアログ表示中)では、
         左スティックも十字キーと完全に同じ選択枠の方向移動として働く。
         カーソルを出す盤面ではスティックはカーソル専用なので、ここでは扱わない */
      if (!dir && !cursorOK) {
        const ax = gp.axes && gp.axes.length > 0 ? gp.axes[0] : 0;
        const ay = gp.axes && gp.axes.length > 1 ? gp.axes[1] : 0;
        if (Math.abs(ax) > 0.55 || Math.abs(ay) > 0.55) {
          dir = Math.abs(ax) >= Math.abs(ay) ? (ax > 0 ? 'ArrowRight' : 'ArrowLeft') : (ay > 0 ? 'ArrowDown' : 'ArrowUp');
        }
      }
      focusRepeat(dir, now);
    }

    // 右スティックでスクロール(コンフィグ画面では反映しない)
    const rx = gp.axes && gp.axes.length > 2 ? gp.axes[2] : 0;
    const ry = gp.axes && gp.axes.length > 3 ? gp.axes[3] : 0;
    if (!padcfgOpen && (Math.abs(rx) > 0.25 || Math.abs(ry) > 0.25)) {
      const box = (curFocus && curFocus.closest('.main, .setupbody, .mbody, .lifemap, #boardwrap, .log')) ||
        document.querySelector('.mbody, .setupbody, .main, .lifemap');
      if (box) box.scrollBy(Math.abs(rx) > 0.25 ? rx * 14 : 0, Math.abs(ry) > 0.25 ? ry * 14 : 0);
    }

    // ボタンエッジ
    for (let i = 0; i < 16; i++) {
      if (!justPressed(i)) continue;
      if (padcfgOpen) continue;                    // コンフィグ画面では padconfig 側だけが受け取る
      const btn = PAD_ID_BY_INDEX[i];
      if (overlayOpen) { overlayButton(btn); continue; }
      if (fg && i >= 12 && i <= 15) continue;      // 落ちもの中は十字キーを fallingHeld が処理する
      dispatchButton(btn);
    }

    prevBtn.set(key, pressedArr);
  }

  function step(now) {
    rafId = null;
    const raw = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pads = raw ? [...raw].filter((p) => p && p.connected) : [];
    syncConnectedPads(pads);
    if (!pads.length) return;
    if (typeof ensureGuardOnGesture === 'function') ensureGuardOnGesture();
    for (const gp of pads) pollOne(gp, now);
    rafId = requestAnimationFrame(step);
  }

  function startLoop() {
    if (!rafId) rafId = requestAnimationFrame(step);
  }

  window.addEventListener('gamepadconnected', () => startLoop());
  window.addEventListener('gamepaddisconnected', () => startLoop());
  document.addEventListener('pointerdown', () => { clearFocus(true); hideCursor(); }, { capture: true, passive: true });

  setInterval(() => {
    const raw = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : null;
    if (!raw) return;
    const any = [...raw].some((p) => p && p.connected);
    if (any || connectedPads.size) startLoop();
  }, 250);
})();
