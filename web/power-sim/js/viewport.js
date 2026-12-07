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
    return (document.documentElement.lang || '').toLowerCase() === 'en';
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
    var targetW = clamp(Math.round(BASE_H * ratio), MIN_W, MAX_W);
    var scale = Math.min(availW / targetW, availH / BASE_H);

    board.style.width = targetW + 'px';
    board.style.height = BASE_H + 'px';
    board.style.transform = 'scale(' + scale.toFixed(5) + ')';
    document.documentElement.style.setProperty('--board-scale', String(scale));
    document.documentElement.style.setProperty('--board-w', targetW + 'px');
    document.documentElement.classList.add('vp-ready');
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
    // 5プラント共通 (#setBtn + #setPop)
    var setBtn = document.getElementById('setBtn');
    var setPop = document.getElementById('setPop');
    if (setBtn && setPop) {
      setBtn.setAttribute('aria-controls', 'setPop');
      setBtn.setAttribute('aria-haspopup', 'true');
      var syncPop = function () {
        setBtn.setAttribute('aria-expanded', setPop.hidden ? 'false' : 'true');
      };
      syncPop();
      new MutationObserver(syncPop).observe(setPop, { attributes: true, attributeFilter: ['hidden'] });
      document.addEventListener('keydown', function (ev) {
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
        gearBtn.setAttribute('aria-expanded', settings.classList.contains('act') ? 'true' : 'false');
      };
      syncDrawer();
      new MutationObserver(syncDrawer).observe(settings, { attributes: true, attributeFilter: ['class'] });
      document.addEventListener('keydown', function (ev) {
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
    // cfg: { canvasId, headerEl, titleJa, titleEn, cols: [{labelJa, labelEn, unit}], getRows: () => [[tSec, v0, v1, ...], ...] }
    var cv = document.getElementById(cfg.canvasId);
    if (!cv || !cfg.headerEl) return { update: function () {} };

    var tblId = cfg.canvasId + 'DataTbl';
    var popId = cfg.canvasId + 'DataPop';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-describedby', tblId);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rec-data-btn';
    btn.setAttribute('data-nolang', '');
    btn.setAttribute('aria-controls', popId);
    btn.setAttribute('aria-expanded', 'false');
    cfg.headerEl.appendChild(btn);

    var pop = document.createElement('div');
    pop.id = popId;
    pop.className = 'rec-data-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'false');
    pop.setAttribute('data-nolang', '');
    pop.hidden = true;
    pop.innerHTML =
      '<div class="rec-data-hd"><span class="rec-data-ttl"></span><button type="button" class="rec-data-close" aria-label="閉じる">×</button></div>' +
      '<div class="rec-data-body"><table class="rec-data-tbl" id="' + tblId + '"><thead></thead><tbody></tbody></table></div>';
    document.body.appendChild(pop);

    // 常時アクセシブルな最新値サマリ (sr-only, aria-live なし — 読み上げ連打防止)
    var srSummary = document.createElement('div');
    srSummary.className = 'seg7sr';
    srSummary.setAttribute('data-nolang', '');
    cv.parentNode.insertBefore(srSummary, cv.nextSibling);

    var closeBtn = pop.querySelector('.rec-data-close');
    var ttlEl = pop.querySelector('.rec-data-ttl');
    var thead = pop.querySelector('thead');
    var tbody = pop.querySelector('tbody');
    var lastDrawMs = 0;
    var lastSig = '';

    function closePop(restoreFocus) {
      if (pop.hidden) return;
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (restoreFocus) btn.focus();
    }

    btn.addEventListener('click', function () {
      if (pop.hidden) {
        update(true);
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        closeBtn.focus();
      } else {
        closePop(true);
      }
    });
    closeBtn.addEventListener('click', function () { closePop(true); });
    document.addEventListener('keydown', function (ev) {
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
      var title = en ? (cfg.titleEn || 'RECORDER HISTORY') : (cfg.titleJa || '記録計 履歴データ');
      btn.textContent = document.documentElement.getAttribute('data-plang') === 'ru' ? 'ТАБЛ.' : (en ? 'DATA' : 'データ');
      ttlEl.textContent = title;
      closeBtn.setAttribute('aria-label', en ? 'Close recorder data' : '記録計データを閉じる');
      cv.setAttribute('aria-label', title);

      var rows = cfg.getRows() || [];
      var slice = rows.slice(-20).reverse();
      var sig = (en ? 'E:' : 'J:') + slice.length + '|' + (slice[0] ? slice[0].join(',') : '');
      if (!force && sig === lastSig) return;
      lastSig = sig;

      var thHtml = '<tr><th>' + (en ? 'TIME' : '時刻') + '</th>' +
        cfg.cols.map(function (c) {
          var lb = en ? c.labelEn : c.labelJa;
          return '<th>' + lb + (c.unit ? ' (' + c.unit + ')' : '') + '</th>';
        }).join('') + '</tr>';
      thead.innerHTML = thHtml;

      if (!slice.length) {
        var emptyTxt = en ? 'No records' : '記録なし';
        tbody.innerHTML = '<tr><td colspan="' + (cfg.cols.length + 1) + '" class="rec-data-empty">' + emptyTxt + '</td></tr>';
        srSummary.textContent = title + ': ' + emptyTxt;
        return;
      }

      tbody.innerHTML = slice.map(function (r) {
        var cells = '<td>' + fmtClock(r[0]) + '</td>';
        for (var i = 0; i < cfg.cols.length; i++) {
          var val = r[i + 1];
          cells += '<td>' + (val === null || val === undefined ? '---' : val) + '</td>';
        }
        return '<tr>' + cells + '</tr>';
      }).join('');

      var latest = slice[0];
      var parts = [fmtClock(latest[0])];
      for (var j = 0; j < cfg.cols.length; j++) {
        var c = cfg.cols[j];
        parts.push((en ? c.labelEn : c.labelJa) + ' ' + latest[j + 1] + (c.unit ? ' ' + c.unit : ''));
      }
      srSummary.textContent = title + ' (' + slice.length + (en ? ' pts, latest: ' : '点・最新: ') + parts.join(', ') + ')';
    }

    update(true);
    recUpdaters.push(update);
    return { update: update };
  }

  function init() {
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

  // 盤の大きさは、盤がもうある時はすぐ合わせる(読み込みが全部終わるのを待つと、最初の一瞬だけ盤が小さく出る)
  if (document.getElementById('simStage')) fit();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PPSViewport = { fit: fit };
  window.PPSShell = {
    syncRates: syncRates,
    syncTabs: syncTabs,
    replaceURL: replaceURL,
    plantHref: plantHref,
    attachRecData: attachRecData,
    fmtClock: fmtClock
  };
})();
