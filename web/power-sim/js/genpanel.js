/* 発電機の欄(54-01)の計器をそろえる(1〜9号機共通。2026-12-28)。
 * 実物の発電機盤にある、固定子電流・無効電力・力率の窓を足す。値は次の式で計算する。
 *   P: 発電機の出力、V: 端子電圧、X = 0.15 pu: 主変圧器の漏れリアクタンス、Vg = 0.97 pu: 主変圧器の二次側から見た系統の電圧(一般的な値で、この号機の公表値ではない)
 *   sinδ = P·X/(V·Vg)、Q = (V² - V·Vg·cosδ)/X、S = √(P²+Q²)、I = S/(√3·V)、力率 = P/S
 * 1 つの画面に同じ遮断器のスイッチを 2 つ置かない。主操作盤に遮断器がある号機では、この欄の方を外す */
(function () {
  'use strict';
  var U = (/\/(pwr|bwr|steam|gtcc|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname) || [])[1] || 'rbmk';
  // [定格の出力 MW, 定格の電圧 kV]
  var R = { rbmk: [500, 20], pwr: [1150, 22], bwr: [1100, 22], steam: [600, 20], gtcc: [840, 22], bn800: [885, 24], candu6: [728, 24], vver1200: [1200, 24], gthtr300: [275, 21] }[U];
  var X = 0.15, VG = 0.97, W = [['固定子電流', 'gpI', 'kA'], ['無効電力', 'gpQ', 'Mvar'], ['力率', 'gpF', 'cosφ']], kv = 0;
  function calc(mw, v) {
    var p = mw / R[0], u = v / R[1]; if (!(p > 0.001) || !(u > 0.1)) return [0, 0, null];
    var s = Math.min(1, p * X / (u * VG)), q = (u * u - u * VG * Math.sqrt(1 - s * s)) / X, a = Math.sqrt(p * p + q * q);
    return [a * R[0] / (Math.sqrt(3) * v), q * R[0], p / a];
  }
  function txt(id, t) { var e = document.getElementById(id); if (e && e.textContent !== t) e.textContent = t; }
  function mount() {
    var tag = [].filter.call(document.querySelectorAll('.tagplate'), function (e) { return e.textContent.trim() === '54-01'; })[0], P = tag && tag.closest('.panel');
    if (!P || P.__gp) return; P.__gp = 1;
    var box = P.querySelector('.gsw .kvc');
    W.forEach(function (w) {
      var d = document.createElement('div'); d.className = 'kv';
      d.innerHTML = '<span class="lab">' + w[0] + '</span><span class="dig w104"><span id="' + w[1] + '">0</span><span class="unit">' + w[2] + '</span></span>'; box.appendChild(d);
    });
    if (U !== 'rbmk') { var b = P.querySelector('[data-bact="brk-open"],[data-act="brk-open"]'), c = b && b.closest('.pps-cells>div'); if (c) c.remove(); }
    var D = window.PPDial, f = D && D.set; if (!f) return;
    D.set = function (id, v) {
      if (/^(dGen|b7d|c8d)Kv$/.test(id)) kv = +v || 0;
      if (/^(dGen|b7d|c8d)MW$/.test(id)) { var r = calc(+v || 0, kv); txt('gpI', r[0].toFixed(1)); txt('gpQ', r[1].toFixed(0)); txt('gpF', r[2] === null ? '---' : r[2].toFixed(2)); }
      return f.apply(this, arguments);
    };
  }
  window.PPGen = { mount: mount, calc: calc };
})();
