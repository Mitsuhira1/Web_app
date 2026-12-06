/* =====================================================================
 * power-sim ビューポート自動フィット (viewport.js)
 * - 画面サイズ (1920x1080 / 1920x950 / 1440x900 / 1280x800 等) に合わせ、
 *   操作盤ベース幅を 1280〜1600px の間で画面比率に追従させつつ均一拡大/縮小する。
 * - 余白を最小化し、スクロールバーや要素欠けを起こさず、7セグ・SVGを鮮明に保つ。
 * ===================================================================== */
(function () {
  'use strict';

  var BASE_H = 800;
  var MIN_W = 1280;
  var MAX_W = 1600;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function fit() {
    var stage = document.getElementById('simStage');
    if (!stage) return;
    var board = stage.querySelector('#app, #panel, #board');
    if (!board) return;
    var availW = stage.clientWidth;
    var availH = stage.clientHeight;
    if (availW < 100 || availH < 100) return;

    // 画面縦横比に合わせて盤面ベース幅を 1280..1600px に適応させ、左右の死角余白を消す
    var ratio = availW / availH;
    var targetW = clamp(Math.round(BASE_H * ratio), MIN_W, MAX_W);
    var scale = Math.min(availW / targetW, availH / BASE_H);

    board.style.width = targetW + 'px';
    board.style.height = BASE_H + 'px';
    board.style.transform = 'scale(' + scale.toFixed(5) + ')';
    document.documentElement.style.setProperty('--board-scale', String(scale));
    document.documentElement.style.setProperty('--board-w', targetW + 'px');
  }

  function init() {
    fit();
    window.addEventListener('resize', fit);
    if (typeof ResizeObserver !== 'undefined') {
      var stage = document.getElementById('simStage');
      if (stage) new ResizeObserver(fit).observe(stage);
    }
    // フォントロード後に微調整
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(fit);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  window.PPSViewport = { fit: fit };
})();
