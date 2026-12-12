/* 記録計(canvas)を画面に出ている大きさの細かさで描く(全号機共通。2026-12-12 ユーザーの指示「記録計は解像度が低すぎ」)。
 * 盤は画面の大きさに合わせて拡大される(viewport.js)ので、canvas の width/height を CSS の大きさのままにすると引き伸ばされてぼやける。
 * PPRec.ctx(cv, W, H): 描く側は今までどおり W×H の座標で描けばよい(中の画素は 画面の大きさ×devicePixelRatio にして、拡大を setTransform で掛ける)。 */
(function () {
  "use strict";
  function k(cv) {   // CSS の 1px が画面の何画素か(盤の拡大 × devicePixelRatio)
    var r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    return cv.clientWidth > 0 && r.width > 0 ? Math.max(1, Math.min(4, r.width / cv.clientWidth * dpr)) : 0;
  }
  function ctx(cv, W, H) {
    var g = cv.getContext("2d"), s = k(cv);
    if (s) {   // 見えていない間(ほかのタブ)は今の大きさのまま
      var bw = Math.round(cv.clientWidth * s), bh = Math.round(cv.clientHeight * s);
      if (bw > 0 && cv.width !== bw) cv.width = bw;
      if (bh > 0 && cv.height !== bh) cv.height = bh;
    }
    g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    return g;
  }
  window.PPRec = { ctx: ctx, k: k };
})();
