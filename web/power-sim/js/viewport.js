/* =====================================================================
 * power-sim ビューポート自動フィット & 共通シェル補助 (viewport.js)
 * - PC (861px以上): 画面縦横比に合わせて盤面ベース幅を 1280〜1600px に適応させ均一拡大/縮小。
 * - 狭幅/スマホ (860px以下): 既定で通常サイズ縦積み（sim-mobile）にし、
 *   #simbar のボタンで「全体盤面」↔「拡大表示」をワンタップ切替可能 (A07)。
 * - 共通アクセシビリティ補助:
 *   - 模擬速度ボタングループの radiogroup / radio / aria-checked 同期 (B03)
 *   - 設定ポップアップ / ドロワーの aria-expanded・aria-controls・Escape閉鎖・フォーカス復帰 (A11)
 *   - URL 状態同期 replaceURL / プラント切替時倍率引継ぎ plantHref (B01/B02/A10)
 *   - 記録計データ表ポップオーバー & 静的テキスト履歴 attachRecData (C04)
 * ===================================================================== */
(function () {
  'use strict';

  var BASE_H = 800;
  var MIN_W = 1280;
  var MAX_W = 1600;
  var MOBILE_BP = 860;
  var mobileOverview = false; // false = 通常サイズ縦積み(sim-mobile), true = 全体盤面縮小表示
  var recUpdaters = [];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }
  function isEn() {
    var l = (document.documentElement.getAttribute('data-plang') || document.documentElement.lang || 'ja').toLowerCase();
    return l.indexOf('ja') !== 0;
  }

  function updateMobBtn() {
    var btn = document.getElementById('mobModeBtn');
    if (!btn) return;
    var en = isEn();
    btn.textContent = mobileOverview
      ? (en ? 'FOCUS VIEW' : '拡大表示')
      : (en ? 'FULL BOARD' : '全体盤面');
    btn.setAttribute('aria-pressed', mobileOverview ? 'true' : 'false');
  }

  function ensureMobBtn() {
    var right = document.querySelector('#simbar .sb-right');
    if (!right || document.getElementById('mobModeBtn')) return;
    var btn = document.createElement('button');
    btn.id = 'mobModeBtn';
    btn.type = 'button';
    btn.setAttribute('data-nolang', '');
    btn.addEventListener('click', function () {
      mobileOverview = !mobileOverview;
      fit();
    });
    right.insertBefore(btn, right.firstChild);
    updateMobBtn();
  }

  function detectPlantId() {
    var p = (location.pathname || '').toLowerCase();
    if (p.indexOf('/pwr/') >= 0) return 'pwr';
    if (p.indexOf('/bwr/') >= 0) return 'bwr';
    if (p.indexOf('/steam/') >= 0) return 'steam';
    if (p.indexOf('/gtcc/') >= 0) return 'gtcc';
    if (p.indexOf('/hydro/') >= 0) return 'hydro';
    return 'rbmk';
  }

  function updateManualBtn() {
    var btn = document.getElementById('manualBtn');
    if (!btn) return;
    var en = isEn(), ru = document.documentElement.getAttribute('data-plang') === 'ru';
    btn.textContent = ru ? 'СПРАВКА' : (en ? 'MANUAL' : 'マニュアル');
    btn.title = en ? 'Operations Manual' : '運転マニュアル';
    btn.setAttribute('aria-label', en ? 'Open operations manual' : '運転マニュアルを開く');
  }

  function ensureManualBtn() {
    if (!window.PPSManuals || typeof window.PPSManuals.openModal !== 'function') return;
    var right = document.querySelector('#simbar .sb-right');
    if (!right || document.getElementById('manualBtn')) return;
    var btn = document.createElement('button');
    btn.id = 'manualBtn';
    btn.type = 'button';
    btn.setAttribute('data-nolang', '');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.addEventListener('click', function () {
      window.PPSManuals.openModal(detectPlantId(), btn);
    });
    var anchor = right.querySelector('.setwrap, #gearBtn, #setBtn');
    if (anchor) right.insertBefore(btn, anchor);
    else right.appendChild(btn);
    updateManualBtn();
  }

  function fit() {
    var stage = document.getElementById('simStage');
    if (!stage) return;
    var board = stage.querySelector('#app, #panel, #board');
    if (!board) return;

    var narrow = window.innerWidth <= MOBILE_BP;
    var useMobile = narrow && !mobileOverview;
    document.body.classList.toggle('sim-mobile', useMobile);
    updateMobBtn();

    if (useMobile) {
      if (window.PPBoard4 && window.PPBoard4.on()) window.PPBoard4.fit();
      if (Z.board) { Z.z = 1; Z.tx = 0; Z.ty = 0; applyFixed(); }
      board.style.clipPath = '';
      board.style.width = '';
      board.style.height = '';
      board.style.transform = '';
      document.documentElement.style.setProperty('--board-scale', '1');
      document.documentElement.style.setProperty('--board-w', window.innerWidth + 'px');
      document.documentElement.classList.add('vp-ready');
      return;
    }

    var availW = stage.clientWidth;
    var availH = stage.clientHeight;
    if (availW < 100 || availH < 100) return;

    var ratio = availW / availH;
    var targetW = clamp(Math.round(BASE_H * ratio), MIN_W, MAX_W), targetH = BASE_H;
    // 部品を升目に詰める盤(js/board4.js): 盤の大きさは、画面の縦横比に一番大きく収まる形から決める
    var B4 = window.PPBoard4 && window.PPBoard4.on() ? window.PPBoard4 : null;
    if (B4) { var sz = B4.size(ratio, 72); targetW = sz.w; targetH = sz.h; }
    var scale = Math.min(availW / targetW, availH / targetH);

    board.style.width = targetW + 'px';
    board.style.height = targetH + 'px';
    if (B4) B4.fit();
    Z.s = scale; Z.w = targetW; Z.h = targetH; Z.sw = availW; Z.sh = availH; Z.board = board;
    watchFixed(board);
    applyZoom();
    document.documentElement.style.setProperty('--board-w', targetW + 'px');
    document.documentElement.classList.add('vp-ready');
  }

  /* ---------- 盤の拡大・縮小・移動(2026-12-12「盤面も拡大縮小スクロールできるように」、2026-12-13 作り直し) ----------
   * 拡大するのは上部の帯(.dcs-top)より下の盤の中身(主操作盤・各タブ・系統図)だけ。2026-12-13 ユーザーの指示
   * 「上部の UI など共通な部分は拡大縮小には含めない」。
   * 作り: 盤(#app/#panel/#board)全体に transform を掛け、共通の部品(上部の帯・ウィンドウ・保存の窓・メニュー・
   *   他の人のカーソルの層)にだけ逆の transform を掛けて、拡大していない時と同じ所・大きさに戻す。DOM は動かさない
   *   (CSS の子の指定・カーソルの部品の番号がそのまま使える)。盤の中身は、拡大前に盤があった四角(上部の帯の下)の
   *   中だけに見える(clip-path)。
   * 倍率 z は「画面に合わせた大きさ」の 1〜4 倍。
   * - Ctrl+ホイール(タッチパッドのピンチも同じ)… カーソルの所を中心に拡大・縮小
   * - ホイール … 拡大中は上下(Shift で左右)に動かす。中で巻ける一覧・窓の上ではその一覧を巻く
   * - 中ボタンでつかむ/何も無い所を左ボタンでつかむ(拡大中)… 動かす。つかんで動かした時はクリックにしない
   * - 2 本指のピンチ(タッチ)… 拡大・縮小と移動
   * - 何も無い所をダブルクリック・Ctrl+0 … 元の大きさ
   * マルチプレイのカーソルは「指している部品とその中の位置(0〜1)」で送り、受け取った側は自分の画面のその部品の
   * 位置に出す(multiplayer.js の anchorOf/resolveAnchor)。倍率・位置が人ごとに違っても同じ計器を指す。 */
  var Z = { z: 1, tx: 0, ty: 0, s: 1, w: 0, h: 0, sw: 0, sh: 0, top: 0, board: null };
  var ZMAX = 4;
  // 拡大しない共通の部品(盤の直下に置かれる物)
  var UI_FIXED = ':scope > .dcs-top, :scope > #w7host, :scope > .modal, :scope > #mpCursors, :scope > .w7menu, :scope > #settings';
  function offsetIn(el, root) {
    var x = 0, y = 0, e = el;
    while (e && e !== root) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    return e === root ? { x: x, y: y } : { x: 0, y: 0 };
  }
  // 上部の帯の下端(盤の中の座標)。帯の無いページは 0
  function contentTop() {
    var b = Z.board, t = b && b.querySelector(':scope > .dcs-top');
    if (!t || !t.offsetHeight) return 0;
    var o = offsetIn(t, b);
    return Math.max(0, Math.min(Z.h, o.y + t.offsetHeight));
  }
  function clampPan() {
    var S = Z.s * Z.z, k = 1 - 1 / Z.z, cx = Z.w / 2, cy = Z.h / 2;
    Z.tx = clamp(Z.tx, -S * (Z.w - cx) * k, S * cx * k);
    Z.ty = clamp(Z.ty, -S * (Z.h - cy) * k, S * Math.max(0, cy - Z.top) * k);
  }
  function applyFixed() {
    var b = Z.board; if (!b) return;
    var els = b.querySelectorAll(UI_FIXED), on = Z.z > 1, S = Z.s * Z.z;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!on) { if (el._vzFix) { el.style.transform = ''; el.style.transformOrigin = ''; el._vzFix = false; } continue; }
      var o = offsetIn(el, b);
      el.style.transformOrigin = (Z.w / 2 - o.x).toFixed(2) + 'px ' + (Z.h / 2 - o.y).toFixed(2) + 'px';
      el.style.transform = 'translate(' + (-Z.tx / S).toFixed(3) + 'px,' + (-Z.ty / S).toFixed(3) + 'px) scale(' + (1 / Z.z).toFixed(6) + ')';
      el._vzFix = true;
    }
    // 盤の中身が見えるのは、拡大前の盤の四角の中だけ(上部の帯の下は帯が覆う)
    if (on) {
      var cx = Z.w / 2, cy = Z.h / 2, ux = Z.tx / S, uy = Z.ty / S;
      var L = cx - cx / Z.z - ux, R = cx + (Z.w - cx) / Z.z - ux, T = cy - cy / Z.z - uy, B = cy + (Z.h - cy) / Z.z - uy;
      b.style.clipPath = 'inset(' + T.toFixed(2) + 'px ' + (Z.w - R).toFixed(2) + 'px ' + (Z.h - B).toFixed(2) + 'px ' + L.toFixed(2) + 'px)';
    } else b.style.clipPath = '';
  }
  function applyZoom() {
    if (!Z.board) return;
    if (Z.z <= 1.0005) { Z.z = 1; Z.tx = 0; Z.ty = 0; }
    Z.top = contentTop();
    clampPan();
    var S = Z.s * Z.z;
    Z.board.style.transform = (Z.z > 1 ? 'translate(' + Z.tx.toFixed(2) + 'px,' + Z.ty.toFixed(2) + 'px) ' : '') + 'scale(' + S.toFixed(5) + ')';
    document.documentElement.style.setProperty('--board-scale', String(S));
    document.documentElement.style.setProperty('--ui-scale', String(Z.s));
    document.documentElement.classList.toggle('vp-zoomed', Z.z > 1);
    applyFixed();
  }
  function stageCenter() {
    var r = document.getElementById('simStage').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  // 拡大していない時の盤の四角(画面の座標)。共通の部品はこの四角に描かれる
  function uiRect() {
    if (mobileNow() || !Z.w) { var br = (Z.board || document.body).getBoundingClientRect(); return { left: br.left, top: br.top, width: br.width, height: br.height, right: br.right, bottom: br.bottom }; }
    var c = stageCenter(), w = Z.w * Z.s, h = Z.h * Z.s;
    return { left: c.x - w / 2, top: c.y - h / 2, width: w, height: h, right: c.x + w / 2, bottom: c.y + h / 2 };
  }
  // 画面の点 (mx,my) の下の盤の点を動かさずに倍率を z2 にする
  function zoomAt(mx, my, z2) {
    z2 = clamp(z2, 1, ZMAX);
    var c = stageCenter(), S0 = Z.s * Z.z, S1 = Z.s * z2;
    var px = (mx - c.x - Z.tx) / S0, py = (my - c.y - Z.ty) / S0;
    Z.z = z2; Z.tx = mx - c.x - S1 * px; Z.ty = my - c.y - S1 * py;
    applyZoom();
  }
  function panBy(dx, dy) { if (Z.z <= 1) return; Z.tx += dx; Z.ty += dy; applyZoom(); }
  function resetZoom() { Z.z = 1; Z.tx = 0; Z.ty = 0; applyZoom(); }
  // 拡大中に盤の直下へウィンドウの置き場・カーソルの層・メニューが足された時も、拡大しない側にする
  function watchFixed(b) {
    if (!b || b._vzWatch || typeof MutationObserver === 'undefined') return;
    b._vzWatch = true;
    new MutationObserver(function () { if (Z.z > 1) applyFixed(); }).observe(b, { childList: true });
  }
  function mobileNow() { return document.body.classList.contains('sim-mobile'); }
  // 上部の帯・ウィンドウなど拡大しない部品の上か
  function onFixedUI(t) {
    return !!(t && t.closest && t.closest('.dcs-top, #w7host > *, .modal, .w7menu, #settings'));
  }
  // つかんで動かしてよい所か(押ボタン・つまみ・入力・窓・クリックできる物の上では動かさない)
  var NOPAN = 'button,input,select,textarea,a,label,[data-act],[data-hold],[data-scale],.pps-hit,.w7,#w7host>*,[role="button"],[role="slider"],[tabindex],canvas,.ma,.knob';
  function canPan(t) {
    if (!t || !t.closest || !t.closest('#simStage')) return false;
    if (t.closest(NOPAN) || onFixedUI(t)) return false;
    try { if (/pointer|grab|move|resize|text/.test(getComputedStyle(t).cursor)) return false; } catch (e) {}
    return true;
  }
  // ホイールで巻ける中の一覧があれば、そちらを巻く
  function scrollableInside(t, dx, dy) {
    for (var el = t; el && el.id !== 'simStage' && el !== document.body; el = el.parentElement) {
      var cs = getComputedStyle(el);
      if (dy && /auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        if ((dy < 0 && el.scrollTop > 0) || (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return true;
      }
      if (dx && /auto|scroll/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        if ((dx < 0 && el.scrollLeft > 0) || (dx > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1)) return true;
      }
    }
    return false;
  }
  function wireZoom() {
    var stage = document.getElementById('simStage');
    if (!stage || stage._ppsZoom) return;
    stage._ppsZoom = true;
    var mobile = function () { return document.body.classList.contains('sim-mobile'); };
    stage.addEventListener('wheel', function (e) {
      if (mobile()) return;
      var k = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 400 : 1);
      // ウィンドウ・保存の窓・メニューの上では盤を動かさない(Ctrl+ホイールはブラウザの拡大にもしない)
      if (e.target && e.target.closest && e.target.closest('#w7host > *, .modal, .w7menu')) { if (e.ctrlKey) e.preventDefault(); return; }
      // ホイールだけで拡大・縮小(動かすのはドラッグ)。2026-12-13 ユーザーの指示
      if (onFixedUI(e.target)) { if (e.ctrlKey) e.preventDefault(); return; }
      if (!e.ctrlKey && scrollableInside(e.target, e.deltaX * k, e.deltaY * k)) return;
      e.preventDefault();
      if (!e.deltaY) return;
      zoomAt(e.clientX, e.clientY, Z.z * Math.exp(-e.deltaY * k * 0.0025));
    }, { passive: false });

    // つかんで動かす(中ボタンはどこでも、左ボタンは拡大中に何も無い所で)
    var drag = null, swallow = false;
    stage.addEventListener('pointerdown', function (e) {
      if (mobile() || e.pointerType === 'touch') return;
      if (e.button === 1 || (e.button === 0 && Z.z > 1 && canPan(e.target))) {
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, on: e.button === 1 };
        if (e.button === 1) e.preventDefault();
      }
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on && Math.abs(dx) + Math.abs(dy) < 5) return;
      if (!drag.on) drag.on = true;   // 遊びの 5px も含めて動かす(つかんだ所がカーソルについてくる)
      document.documentElement.classList.add('vp-panning');
      drag.x = e.clientX; drag.y = e.clientY;
      panBy(dx, dy);
    });
    var endDrag = function (e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      if (drag.on) swallow = true;
      drag = null;
      document.documentElement.classList.remove('vp-panning');
      setTimeout(function () { swallow = false; }, 0);
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('click', function (e) { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
    stage.addEventListener('auxclick', function (e) { if (e.button === 1) e.preventDefault(); });
    stage.addEventListener('dblclick', function (e) { if (Z.z > 1 && canPan(e.target)) resetZoom(); });

    // タッチの 2 本指: ピンチで拡大・縮小、そのまま動かすと移動
    var tp = {};
    var pinch = null;
    function two() { var a = Object.keys(tp); return a.length === 2 ? [tp[a[0]], tp[a[1]]] : null; }
    stage.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' || mobile()) return;
      tp[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = two();
      if (p) pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, z: Z.z, cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2 };
    });
    window.addEventListener('pointermove', function (e) {
      if (!(e.pointerId in tp)) return;
      tp[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = two();
      if (!p || !pinch) return;
      var cx = (p[0].x + p[1].x) / 2, cy = (p[0].y + p[1].y) / 2;
      panBy(cx - pinch.cx, cy - pinch.cy);
      zoomAt(cx, cy, pinch.z * (Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / pinch.d));
      pinch.cx = cx; pinch.cy = cy; pinch.z = Z.z; pinch.d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
    });
    var tEnd = function (e) { if (e.pointerId in tp) { delete tp[e.pointerId]; pinch = null; } };
    window.addEventListener('pointerup', tEnd);
    window.addEventListener('pointercancel', tEnd);
    // Ctrl+0 で元の大きさ(ブラウザの倍率を戻す操作と同じ)
    window.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === '0') && Z.z > 1 && !mobile()) { e.preventDefault(); resetZoom(); }
    });
  }

  /* ---------- B03: #simbar 模擬速度ボタングループの ARIA 同期 ---------- */
  function syncRates() {
    var grp = document.querySelector('#simbar .sb-rates');
    if (!grp) return;
    grp.setAttribute('role', 'radiogroup');
    var lab = document.querySelector('#simbar .sb-lab');
    if (lab) {
      if (!lab.id) lab.id = 'sbRateLab';
      grp.setAttribute('aria-labelledby', lab.id);
    } else {
      grp.setAttribute('aria-label', isEn() ? 'SIM RATE' : '模擬速度');
    }
    var btns = grp.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.setAttribute('role', 'radio');
      var active = b.classList.contains('on') || b.classList.contains('sel');
      b.setAttribute('aria-checked', active ? 'true' : 'false');
    }
  }

  /* ---------- A11: 設定ポップアップ / ドロワーの Escape & aria-expanded ---------- */
  function wireSettingsA11y() {
    if (document.documentElement.classList.contains('pps-setwin')) return;   // setwin.js が管理
    // 5プラント共通 (#setBtn + #setPop)
    var setBtn = document.getElementById('setBtn');
    var setPop = document.getElementById('setPop');
    if (setBtn && setPop) {
      setBtn.setAttribute('aria-controls', 'setPop');
      setBtn.setAttribute('aria-haspopup', 'true');
      var syncPop = function () {
        if (document.documentElement.classList.contains('pps-setwin')) return;
        setBtn.setAttribute('aria-expanded', setPop.hidden ? 'false' : 'true');
      };
      syncPop();
      new MutationObserver(syncPop).observe(setPop, { attributes: true, attributeFilter: ['hidden'] });
      document.addEventListener('keydown', function (ev) {
        if (document.documentElement.classList.contains('pps-setwin')) return;
        if (ev.key === 'Escape' && !setPop.hidden) {
          ev.preventDefault();
          setPop.hidden = true;
          syncPop();
          setBtn.focus();
        }
      });
    }
    // RBMK ドロワー (#gearBtn + #settings)
    var gearBtn = document.getElementById('gearBtn');
    var settings = document.getElementById('settings');
    if (gearBtn && settings) {
      gearBtn.setAttribute('aria-controls', 'settings');
      gearBtn.setAttribute('aria-haspopup', 'dialog');
      var syncDrawer = function () {
        if (document.documentElement.classList.contains('pps-setwin')) return;
        gearBtn.setAttribute('aria-expanded', settings.classList.contains('act') ? 'true' : 'false');
      };
      syncDrawer();
      new MutationObserver(syncDrawer).observe(settings, { attributes: true, attributeFilter: ['class'] });
      document.addEventListener('keydown', function (ev) {
        if (document.documentElement.classList.contains('pps-setwin')) return;
        if (ev.key === 'Escape' && settings.classList.contains('act')) {
          ev.preventDefault();
          settings.classList.remove('act');
          syncDrawer();
          gearBtn.focus();
        }
      });
    }
  }

  /* ---------- B03: タブ切替 ARIA 同期 ---------- */
  function syncTabs(pairs) {
    if (!pairs || !pairs.length) return;
    var parent = pairs[0].btn && pairs[0].btn.parentElement;
    if (parent && !parent.getAttribute('role')) parent.setAttribute('role', 'tablist');
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      if (!p.btn) continue;
      p.btn.setAttribute('role', 'tab');
      p.btn.setAttribute('aria-selected', p.active ? 'true' : 'false');
      if (p.panelId) p.btn.setAttribute('aria-controls', p.panelId);
    }
    if (parent && !parent._ppsTabKeys) {
      parent._ppsTabKeys = true;
      parent.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' && ev.key !== 'Home' && ev.key !== 'End') return;
        var tabs = Array.prototype.slice.call(parent.querySelectorAll('[role="tab"]:not([disabled])')).filter(function (el) { return el.offsetParent !== null; });
        var idx = tabs.indexOf(document.activeElement);
        if (idx < 0 || !tabs.length) return;
        ev.preventDefault();
        var next = ev.key === 'Home' ? 0 : ev.key === 'End' ? tabs.length - 1 : (idx + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
        tabs[next].focus();
        tabs[next].click();
      });
    }
  }

  /* ---------- B02 / A10: URL クエリを replaceState で同期 ---------- */
  function replaceURL(updates) {
    try {
      var u = new URL(location.href);
      Object.keys(updates).forEach(function (k) {
        var v = updates[k];
        if (v === null || v === undefined || v === '') u.searchParams.delete(k);
        else u.searchParams.set(k, String(v));
      });
      if (u.toString() !== location.href) {
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch (e) {}
  }

  /* ---------- B01: プラント切替時に模擬速度（停止含む）を引き継ぐ URL 生成 ---------- */
  function plantHref(dest, scale) {
    if (scale === null || scale === undefined || isNaN(Number(scale))) return dest;
    var sep = dest.indexOf('?') >= 0 ? '&' : '?';
    return dest + sep + 'scale=' + encodeURIComponent(String(scale));
  }

  /* ---------- C04: 記録計アクセス可能データ表ポップオーバー ---------- */
  function fmtClock(sec) {
    var t = Math.max(0, Math.floor(sec || 0));
    var h = String(Math.floor(t / 3600)).padStart(2, '0');
    var m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    var s = String(t % 60).padStart(2, '0');
    return h + ':' + m + ':' + s;
  }

  function attachRecData(cfg) {
    // cfg: { canvasId, headerEl, titleJa, titleEn, titleRu, cols: [{labelJa, labelEn, unit}], getRows: () => [[tSec, v0, v1, ...], ...] }
    var cv = document.getElementById(cfg.canvasId);
    if (!cv || !cfg.headerEl) return { update: function () {} };

    var tblId = cfg.canvasId + 'DataTbl';
    var popId = cfg.canvasId + 'DataPop';
    var ttlId = cfg.canvasId + 'DataTtl';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-describedby', tblId);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rec-data-btn';
    btn.setAttribute('data-nolang', '');
    btn.setAttribute('aria-controls', popId);
    btn.setAttribute('aria-expanded', 'false');
    // 「データ」ボタンは盤面に出さない(2026-12-09 ユーザー指示で廃止)。ボタン自体は内部の表示更新のために生成だけする

    var pop = document.createElement('div');
    pop.id = popId;
    pop.className = 'rec-data-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'false');
    pop.setAttribute('aria-labelledby', ttlId);
    pop.setAttribute('data-nolang', '');
    pop.hidden = true;
    pop.innerHTML =
      '<div class="rec-data-hd">' +
        '<span class="rec-data-ttl" id="' + ttlId + '"></span>' +
        '<span class="rec-data-meta" style="margin-left:auto;font-size:10px;opacity:.85"></span>' +
        '<button type="button" class="rec-data-range" style="font-size:10px;padding:1px 6px;margin:0 4px;cursor:pointer"></button>' +
        '<button type="button" class="rec-data-close" aria-label="閉じる">×</button>' +
      '</div>' +
      '<div class="rec-data-body" tabindex="0"><table class="rec-data-tbl" id="' + tblId + '"><thead></thead><tbody></tbody></table></div>';
    document.body.appendChild(pop);

    // 常時アクセシブルな最新値サマリ (sr-only, aria-live なし — 読み上げ連打防止)
    var srSummary = document.createElement('div');
    srSummary.className = 'seg7sr';
    srSummary.setAttribute('data-nolang', '');
    cv.parentNode.insertBefore(srSummary, cv.nextSibling);

    var closeBtn = pop.querySelector('.rec-data-close');
    var rangeBtn = pop.querySelector('.rec-data-range');
    var metaEl = pop.querySelector('.rec-data-meta');
    var ttlEl = pop.querySelector('.rec-data-ttl');
    var bodyEl = pop.querySelector('.rec-data-body');
    var thead = pop.querySelector('thead');
    var tbody = pop.querySelector('tbody');
    var lastDrawMs = 0;
    var lastSig = '';
    var showAll = false;

    var recLayer = {
      el: pop,
      isOpen: function () { return !pop.hidden && pop.isConnected; },
      close: function () { closePop(true); }
    };

    function raisePop() {
      if (window.PPSWin && PPSWin.raiseLayer) PPSWin.raiseLayer(recLayer);
    }

    function closePop(restoreFocus) {
      if (pop.hidden) return;
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (window.PPSWin && PPSWin.removeLayer) PPSWin.removeLayer(recLayer);
      if (restoreFocus) btn.focus();
    }

    pop.addEventListener('pointerdown', raisePop, true);
    pop.addEventListener('focusin', raisePop);

    rangeBtn.addEventListener('click', function () {
      showAll = !showAll;
      update(true);
    });

    btn.addEventListener('click', function () {
      if (pop.hidden) {
        update(true);
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        raisePop();
        closeBtn.focus();
      } else {
        closePop(true);
      }
    });
    closeBtn.addEventListener('click', function () { closePop(true); });
    // PPSWin がある場合は統一 Escape ハンドラに任せる(前面優先)。無い場合のみ単独処理
    document.addEventListener('keydown', function (ev) {
      if (window.PPSWin && PPSWin.raiseLayer) return;
      if (ev.key === 'Escape' && !pop.hidden) {
        ev.preventDefault();
        closePop(true);
      }
    });

    function update(force) {
      var now = performance.now();
      if (!force && now - lastDrawMs < 2000) return;
      lastDrawMs = now;
      var en = isEn();
      var ru = (document.documentElement.getAttribute('data-plang') || document.documentElement.lang) === 'ru';
      var title = ru ? (cfg.titleRu || cfg.titleEn || 'ИСТОРИЯ РЕГИСТРАТОРА') : (en ? (cfg.titleEn || 'RECORDER HISTORY') : (cfg.titleJa || '記録計 履歴データ'));
      btn.textContent = ru ? 'ТАБЛ.' : (en ? 'DATA' : 'データ');
      ttlEl.textContent = title;
      pop.setAttribute('aria-label', title);
      closeBtn.setAttribute('aria-label', ru ? 'Закрыть' : (en ? 'Close recorder data' : '記録計データを閉じる'));
      cv.setAttribute('aria-label', title);

      var rows = cfg.getRows() || [];
      var total = rows.length;
      var slice = (showAll ? rows.slice() : rows.slice(-20)).reverse();
      rangeBtn.textContent = showAll
        ? (ru ? 'Посл. 20' : (en ? 'Latest 20' : '直近20件'))
        : (ru ? 'Все (' + total + ')' : (en ? 'All (' + total + ')' : '全件 (' + total + ')'));
      metaEl.textContent = showAll
        ? (ru ? 'Все ' + total : (en ? 'All ' + total : '全' + total + '件'))
        : (ru ? slice.length + ' / ' + total : (en ? 'Last ' + slice.length + ' / ' + total : '直近' + slice.length + ' / 全' + total + '件'));

      var sig = (ru ? 'R:' : (en ? 'E:' : 'J:')) + (showAll ? 'A:' : 'S:') + total + '|' + (slice[0] ? slice[0].join(',') : '');
      if (!force && sig === lastSig) return;
      // 過去範囲をスクロール閲覧中は自動更新で位置が飛ばないよう保持する
      var prevScrollTop = bodyEl.scrollTop;
      lastSig = sig;

      var cols = (typeof cfg.getCols === 'function' ? cfg.getCols() : cfg.cols) || [];
      var thHtml = '<tr><th>' + (ru ? 'ВРЕМЯ' : (en ? 'TIME' : '時刻')) + '</th>' +
        cols.map(function (c) {
          var lb = ru ? (c.labelRu || c.labelEn || c.labelJa) : (en ? c.labelEn : c.labelJa);
          return '<th>' + lb + (c.unit ? ' (' + c.unit + ')' : '') + '</th>';
        }).join('') + '</tr>';
      thead.innerHTML = thHtml;

      if (!slice.length) {
        var emptyTxt = ru ? 'Нет записей' : (en ? 'No records' : '記録なし');
        tbody.innerHTML = '<tr><td colspan="' + (cols.length + 1) + '" class="rec-data-empty">' + emptyTxt + '</td></tr>';
        srSummary.textContent = title + ': ' + emptyTxt;
        return;
      }

      tbody.innerHTML = slice.map(function (r) {
        var cells = '<td>' + (r[0] === null || r[0] === undefined ? '' : fmtClock(r[0])) + '</td>';
        for (var i = 0; i < cols.length; i++) {
          var val = r[i + 1];
          cells += '<td>' + (val === null || val === undefined || val === '' ? '' : val) + '</td>';
        }
        return '<tr>' + cells + '</tr>';
      }).join('');
      if (prevScrollTop > 0) bodyEl.scrollTop = prevScrollTop;

      var latest = slice[0];
      var parts = [fmtClock(latest[0])];
      for (var j = 0; j < cols.length; j++) {
        var c = cols[j];
        var lv = latest[j + 1];
        if (lv !== null && lv !== undefined && lv !== '') {
          parts.push((en ? c.labelEn : c.labelJa) + ' ' + lv + (c.unit ? ' ' + c.unit : ''));
        }
      }
      srSummary.textContent = title + ' (' + total + (en ? ' pts, latest: ' : '点・最新: ') + parts.join(', ') + ')';
    }

    update(true);
    recUpdaters.push(update);
    return { update: update };
  }

  function init() {
    wireZoom();
    ensureMobBtn();
    ensureManualBtn();
    fit();
    syncRates();
    wireSettingsA11y();

    var grp = document.querySelector('#simbar .sb-rates');
    if (grp) {
      new MutationObserver(syncRates).observe(grp, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    new MutationObserver(function () {
      updateMobBtn();
      updateManualBtn();
      for (var i = 0; i < recUpdaters.length; i++) recUpdaters[i](true);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'data-plang'] });

    window.addEventListener('resize', fit);
    if (typeof ResizeObserver !== 'undefined') {
      var stage = document.getElementById('simStage');
      if (stage) new ResizeObserver(fit).observe(stage);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(fit);
    }
  }

  /* 盤の枠は、はみ出しを隠しているだけで、動かす物ではない。ところがマニュアルの頁へ送る・窓の部品を選ぶなどの時に、
   * ブラウザが「見える所まで」枠ごと動かし、上の帯とタブが画面の外へ出て戻せなくなる(2026-12-26 3号機で操作不能)。動いたらすぐ戻す */
  document.addEventListener('scroll', function (e) {
    var t = e.target; if (t === document) t = document.scrollingElement;
    if (!t || !t.contains || document.body.classList.contains('sim-mobile')) return;
    var stage = document.getElementById('simStage'); if (!stage || !(t === stage || t === Z.board || t.contains(stage))) return;
    if (t.scrollTop) t.scrollTop = 0; if (t.scrollLeft) t.scrollLeft = 0;
  }, true);

  // 盤の大きさは、盤がもうある時はすぐ合わせる(読み込みが全部終わるのを待つと、最初の一瞬だけ盤が小さく出る)
  if (document.getElementById('simStage')) fit();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PPSViewport = { fit: fit, zoomAt: zoomAt, resetZoom: resetZoom, panBy: panBy, zoom: function () { return { z: Z.z, tx: Z.tx, ty: Z.ty }; },
    // 拡大しない共通の部品(ウィンドウ・メニュー)の置き場の倍率と四角
    uiScale: function () { return mobileNow() ? 1 : (Z.s || 1); }, uiRect: uiRect, refreshFixed: applyFixed,
    // 上部の帯の下端(盤の座標)。拡大中、これより上に来た盤の中身は帯に隠れている
    contentTop: function () { return Z.z > 1 ? Z.top : 0; } };
  window.PPSShell = {
    syncRates: syncRates,
    syncTabs: syncTabs,
    replaceURL: replaceURL,
    plantHref: plantHref,
    attachRecData: attachRecData,
    fmtClock: fmtClock
  };
})();
