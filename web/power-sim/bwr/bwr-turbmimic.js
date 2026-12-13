/* 3号機 BWR-5 (直接サイクル・1800 rpm 4極機) のタービン・オフガス タブ 模式板。
 * js/mimic.js (PPMimic) で 高圧1 + 湿分分離加熱器 MSR + 複流低圧3 + 復水器 + SJAE/オフガス + GEN-3 を描く。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 480, H = 224;
  var C = PPMimic.C;
  var SY = 122;
  var LP = [180, 268, 356];
  var BR = [38, 122, 224, 312, 404, 470];
  var M = null, host = null, inner = null;

  function casing(m, cx, hw, h0, h1) {
    m.raw('<path d="M' + (cx - hw) + " " + (SY - h1) + " L" + cx + " " + (SY - h0) + " L" + (cx + hw) + " " + (SY - h1) + " V" + (SY + h1) + " L" + cx + " " + (SY + h0) + " L" + (cx - hw) + " " + (SY + h1)
      + ' Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2" stroke-linejoin="miter"/>');
  }

  function build() {
    var m = PPMimic(W, H), p = m.pipe, tag = function (t, x, y, c) { m.tag(t, x, y, c); };
    m.raw('<path d="M28 ' + SY + ' H476" stroke="' + m.INK + '" stroke-width="3"/>');
    // RPV 直接主蒸気 → MSV → TCV → 高圧車室
    p([[0, 20], [78, 20], [78, 108]], C.steam, 6, false, [[0, 0.3], [1, 0.92]]);
    tag("原子炉蒸気", 8, 4);
    p([[78, 20], [164, 20], [164, 34]], C.steam, 3.5, false, [[0, 0.55]]);
    m.valve("msv", 78, 42, "v", false, 7); tag("主止め弁", 64, 36, "ra");
    m.valve("tcv", 78, 70, "v", true, 7);  tag("加減弁", 62, 64, "ra");
    // 高圧排気 → MSR
    p([[56, 100], [56, 86], [134, 86], [134, 54]], C.mix, 5, false, [[2, 0.5]]);
    p([[100, 100], [100, 86]], C.mix, 5);
    m.hop(78, 86, "v", 6);
    m.drum(122, 34, 174, 22); tag("湿分分離加熱器 MSR", 286, 39, "ra");
    m.valve("msr", 164, 27, "v", false, 5);
    // MSR → 中間弁 → 複流低圧 1〜3
    p([[268, 56], [268, 72]], C.steam, 5);
    p([[LP[0], 104], [LP[0], 72], [LP[2], 72], [LP[2], 104]], C.steam, 5, false, [[1, 0.22], [1, 0.78]]);
    p([[LP[1], 72], [LP[1], 104]], C.steam, 5);
    LP.forEach(function (x, i) { m.valve("iv" + i, x, 88, "v", false, 5.5); });
    tag("中間阻止弁", 344, 56);
    // 低圧排気 → 復水器 (+ SJAE/オフガス抽気ライン)
    LP.forEach(function (x) { p([[x, 138], [x, 170]], C.steam, 11); });
    m.box(134, 170, 266, 28, "#c8c5b5", 2); tag("復水器", 244, 178);
    p([[134, 190], [10, 190]], C.cond, 5, false, [[0, 0.55]]); m.arrow(4, 190, "l", C.cond); tag("復水脱塩へ", 14, 196);
    // SJAE オフガス抽気 (復水器左肩 → オフガス再結合器へ)
    p([[134, 176], [70, 176]], C.air, 3.5, false, [[0, 0.55]]);
    m.valve("sjae", 104, 176, "h", false, 5); tag("SJAE/OG", 16, 171);
    p([[480, 180], [400, 180]], C.cw, 5, false, [[0, 0.45]]);
    p([[400, 192], [480, 192]], C.cw, 5, false, [[0, 0.58]]); tag("循環水", 472, 199, "ra");
    // 車室 + 発電機
    casing(m, 78, 28, 13, 25); tag("高圧", 66, SY - 6);
    LP.forEach(function (x, i) { casing(m, x, 36, 16, 33); tag("低圧" + (i + 1), x - 14, SY - 6); });
    m.box(414, 100, 48, 44, "#c8c5b5", 2); tag("GEN-3", 418, SY - 6); tag("発電機", 472, 84, "ra");
    BR.forEach(function (x, i) {
      m.raw('<rect x="' + (x - 3.5) + '" y="' + (SY - 8) + '" width="7" height="16" fill="#5d625a" stroke="' + m.INK + '" stroke-width="1.2"/>');
      m.note(String(i + 1), x - 2.6, 99);
    });
    var lead = "";
    function no(t, x, y, tx, ty) {
      tag(t, x, y, "no");
      lead += '<path d="M' + (x + 15) + " " + y + " L" + tx + " " + ty + '" stroke="' + m.INK + '" stroke-width="1"/><circle cx="' + tx + '" cy="' + ty + '" r="1.8" fill="' + m.INK + '"/>';
    }
    no("52-23", 6, 148, 38, SY + 9);
    no("52-25", 56, 152, 78, SY + 14);
    no("52-22", 102, 152, 122, SY + 9);
    no("52-24", 416, 152, 404, SY + 9);
    m.raw(lead, true);
    return m;
  }

  function fit() {
    if (!host || !inner) return;
    var k = host.clientWidth / W; if (!k) return;
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
  }

  function mount() {
    host = document.querySelector("#view-turb .tsmimic"); if (!host) return;
    host.innerHTML = '<div class="mm"></div>';
    inner = host.firstChild;
    M = build(); inner.innerHTML = M.html(); M.bind(inner);
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(host); else addEventListener("resize", fit);
  }

  function update(bs) {
    if (!M || !bs) return;
    var st = bs.core, tb = bs.tb;
    var on = !st.turbineTripped && (tb.rolling || tb.brk);
    var sjaeOn = bs.og && bs.og.sjae && bs.og.sjae.some(function (s) { return s.run; }) && !bs.broken.sjae;
    M.set({
      v: {
        msv: (st.msivLinesOpen || 0) > 0 && !st.turbineTripped,
        tcv: { pos: on ? Math.max(0, Math.min(1, st.turbineValve || (tb.rpm / 1800 * 0.15))) : 0 },
        msr: !!(bs.msr && bs.msr.on && !bs.broken.msr),
        sjae: !!sjaeOn,
        iv0: on, iv1: on, iv2: on
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.BwrTurbMimic = { update: update, fit: fit, mount: mount, W: W, H: H };
})();
