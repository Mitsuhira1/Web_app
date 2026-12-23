/* 起動の保持点(4〜7号機)。出力を上げていく時、決めた出力で負荷と出力目標の上昇を止める。
 * 出力と冷却材の温度が落ち着いた時間が 30 分になると条件成立、「解除」で次の保持点まで上げられる。
 * 保持する出力・落ち着きの幅(5 分の平均の出力 ±2 %、温度 ±5 ℃)・30 分は推定。定格から出力を下げて戻す時は止めない(起動だけ)。
 * 計算の中身は sim.hold に持つ(保存・マルチプレイで送るため、初めから数だけの入れ物にする) */
(function (global) {
  'use strict';
  var NEED = 1800, BAND_N = 0.02, BAND_T = 5;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  var H = {
    NEED: NEED,
    init: function (sim, points, done) { sim.holdAt = points; sim.hold = { i: done ? points.length : 0, on: false, t: 0, n: 0, T: 0, f: 0 }; },
    limit: function (sim) { var h = sim.hold; return h && h.i < sim.holdAt.length ? sim.holdAt[h.i] : Infinity; },   // 今の上限(割合)。もう無ければ無限大
    ok: function (sim) { return sim.hold.on && sim.hold.t >= NEED; },
    // 負荷の動く量。保持中は、原子炉の出力が保持の値に落ち着くように、負荷の方をゆっくり合わせる(運転員がもっと低い負荷にした時はそちらへ)。full = 定格の負荷、g = 速さ(推定)
    up: function (sim, x, dt, full, g) { if (!sim.hold.on || x <= 0) return x; var e = H.limit(sim) - sim.n; return Math.abs(e) < 0.004 ? 0 : Math.min(x, clamp(e, -0.05, 0.05) * full * g * dt); },
    step: function (sim, dt, T, ref) {
      var h = sim.hold, L = H.limit(sim);
      h.f = h.on ? h.f + (sim.n - h.f) * Math.min(1, dt / 300) : sim.n;          // 自動制御の揺れ(6号機の T で ±3 % ほど)は 5 分ならして見る
      if (sim.n < 0.02) { h.i = 0; h.on = false; h.t = 0; return; }           // 止めたら、次の起動は初めの保持点から
      if (!h.on) {
        while (L < 9 && sim.n > L + 0.05) { h.i++; L = H.limit(sim); }            // もう越えている(前の版の保存を読んだ時など)
        if (sim.n < L - 0.01) return;
        h.on = true; h.t = 0; h.n = h.f; h.T = T; if (ref) sim[ref] = Math.min(sim[ref], sim.elec);
        sim._event('HOLD', '保持点 ' + Math.round(L * 100) + '%: 出力上昇 保持');
      }
      if (Math.abs(h.f - h.n) > BAND_N || Math.abs(T - h.T) > BAND_T || h.f < L - 0.06) { h.n = h.f; h.T = T; if (h.t < NEED) h.t = 0; return; }
      var b = h.t; h.t = Math.min(NEED, h.t + dt); if (b < NEED && h.t >= NEED) sim._event('HOLD_OK', '保持点 ' + Math.round(L * 100) + '%: 条件成立');
    },
    release: function (sim) {
      var h = sim.hold; if (!h.on) return;
      if (h.t < NEED) { sim._event('HOLD_BLOCK', '保持 解除できない: 安定時間 不足'); return; }
      sim._event('HOLD_REL', '保持点 ' + Math.round(H.limit(sim) * 100) + '%: 解除'); h.i++; h.on = false; h.t = 0;
    },
    // 盤(核計装のタブ 13-91)
    panel: function (style) {
      return '<div class="panel fix holdpan"' + (style ? ' style="' + style + '"' : '') + '><div class="pttl"><span class="mp">起動 保持点</span> <span class="tagplate">13-91</span></div><div style="display:flex;gap:8px 18px;align-items:center;flex-wrap:wrap"><div class="pps-cells">' +
        '<div><span class="lab">保持点</span><span class="grow"><span class="ind sq" data-lens="am" data-bo="hdOn">保持 中</span><span class="ind sq" data-lens="gn" data-bo="hdOk">条件 成立</span></span></div>' +
        '<div><span class="lab">保持</span><span class="brow b2"><button data-bact="hold-rel">解除</button></span></div></div>' +
        '<div style="display:grid;grid-template-columns:auto auto;gap:4px 10px;align-items:center"><span class="lab">保持 出力</span><span class="dig"><span data-bv="hdN">0</span><span class="unit">%</span></span>' +
        '<span class="lab">安定 時間</span><span class="dig"><span data-bv="hdT">0</span><span class="unit">min</span></span></div></div></div>';
    },
    nums: function (sim, V) { var L = H.limit(sim); V.hdN = L < 9 ? (L * 100).toFixed(1) : '----'; V.hdT = String(Math.floor(sim.hold.t / 60)); },
    lamps: function (sim, O) { O.hdOn = sim.hold.on; O.hdOk = H.ok(sim); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = H; else global.PPSHold = H;
})(typeof window !== 'undefined' ? window : this);
