/* 4号機 汽力火力 N600-16.7/538/538 (3000 rpm タンデムコンパウンド再熱式) のタービン模式板。
 * js/mimic.js (PPMimic) で 高圧 HP + 低温/高温再熱ループ(ボイラRH) + 中圧 IP + 複流低圧2 + 復水器 + 高低圧バイパス + GEN-4 を描く。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 480, H = 224;
  var C = PPMimic.C;
  var SY = 122;
  var LP = [258, 344];
  var BR = [32, 108, 206, 302, 392, 470];
  var M = null, host = null, inner = null;

  function casing(m, cx, hw, h0, h1) {
    m.raw('<path d="M' + (cx - hw) + " " + (SY - h1) + " L" + cx + " " + (SY - h0) + " L" + (cx + hw) + " " + (SY - h1) + " V" + (SY + h1) + " L" + cx + " " + (SY + h0) + " L" + (cx - hw) + " " + (SY + h1)
      + ' Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2" stroke-linejoin="miter"/>');
  }
  function hpCasing(m, cx, hw, hL, hR) {
    m.raw('<path d="M' + (cx - hw) + " " + (SY - hL) + " L" + (cx + hw) + " " + (SY - hR) + " V" + (SY + hR) + " L" + (cx - hw) + " " + (SY + hL)
      + ' Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2" stroke-linejoin="miter"/>');
  }

  function build() {
    var m = PPMimic(W, H), p = m.pipe, tag = function (t, x, y, c) { m.tag(t, x, y, c); };
    // 主軸
    m.raw('<path d="M22 ' + SY + ' H476" stroke="' + m.INK + '" stroke-width="3"/>');

    // ボイラ過熱器 主蒸気 (538℃) → MSV → CV → 高圧車室 HP
    p([[0, 20], [70, 20], [70, 106]], C.steam, 6, false, [[0, 0.35], [1, 0.90]]);
    tag("主蒸気 538℃", 6, 4);
    m.valve("msv", 70, 40, "v", false, 6.5); tag("MSV", 56, 34, "ra");
    m.valve("cv",  70, 68, "v", true,  6.5); tag("CV",  56, 62, "ra");

    // 高圧バイパス HPB (主蒸気 → 低温再熱管)
    p([[70, 20], [116, 20], [116, 86]], C.steam, 3.5, false, [[1, 0.55]]);
    m.valve("hpb", 116, 48, "v", true, 5.5); tag("HPB", 125, 42);

    // 高圧排気 (低温再熱) → ボイラ再熱器 RH
    p([[92, 104], [92, 86], [148, 86], [148, 48]], C.mix, 5, false, [[1, 0.55]]);
    m.box(134, 24, 96, 24, "#c8c5b5", 2); tag("ボイラ再熱器 RH", 142, 30);

    // 高温再熱蒸気 (538℃) → RSV → ICV → 中圧車室 IP
    p([[206, 48], [206, 62], [160, 62], [160, 102]], C.reheat || "#d85028", 5.5, false, [[2, 0.65]]);
    m.valve("rsv", 160, 74, "v", false, 5.5);
    m.valve("icv", 160, 92, "v", true,  5.5);
    tag("RSV/ICV", 172, 74);

    // 低圧バイパス LPB (高温再熱 → 復水器)
    p([[206, 56], [224, 56], [224, 170]], C.reheat || "#d85028", 3.5, false, [[1, 0.50]]);
    m.valve("lpb", 224, 86, "v", true, 5.5); tag("LPB", 232, 78);

    // 中圧排気 → クロスオーバー管 → 複流低圧 LP-1 / LP-2
    p([[182, 104], [182, 68], [LP[1], 68], [LP[1], 102]], C.steam, 5, false, [[1, 0.55]]);
    p([[LP[0], 68], [LP[0], 102]], C.steam, 5);
    m.hop(224, 68, "v", 6);
    tag("クロスオーバー", 252, 52);

    // 低圧排気 → 復水器
    LP.forEach(function (x) { p([[x, 140], [x, 170]], C.steam, 11); });
    m.box(196, 170, 194, 28, "#c8c5b5", 2); tag("復水器", 276, 178);
    p([[196, 188], [10, 188]], C.cond, 5, false, [[0, 0.55]]); m.arrow(4, 188, "l", C.cond); tag("復水ポンプへ", 14, 195);
    p([[480, 179], [390, 179]], C.cw, 5, false, [[0, 0.45]]);
    p([[390, 192], [480, 192]], C.cw, 5, false, [[0, 0.58]]); tag("循環水", 472, 199, "ra");

    // 車室 (HP / IP / LP-1 / LP-2) + 発電機 GEN-4
    hpCasing(m, 70, 26, 16, 25); tag("高圧", 58, SY - 6);
    hpCasing(m, 160, 28, 18, 28); tag("中圧", 148, SY - 6);
    LP.forEach(function (x, i) { casing(m, x, 36, 16, 33); tag("低圧" + (i + 1), x - 14, SY - 6); });
    m.box(406, 100, 52, 44, "#c8c5b5", 2); tag("GEN-4", 412, SY - 6); tag("発電機", 472, 84, "ra");

    // 軸受 1〜6
    BR.forEach(function (x, i) {
      m.raw('<rect x="' + (x - 3.5) + '" y="' + (SY - 8) + '" width="7" height="16" fill="#5d625a" stroke="' + m.INK + '" stroke-width="1.2"/>');
      m.note(String(i + 1), x - 2.6, 99);
    });

    // 計器引出線 52-22..25
    var lead = "";
    function no(t, x, y, tx, ty) {
      tag(t, x, y, "no");
      lead += '<path d="M' + (x + 15) + " " + y + " L" + tx + " " + ty + '" stroke="' + m.INK + '" stroke-width="1"/><circle cx="' + tx + '" cy="' + ty + '" r="1.8" fill="' + m.INK + '"/>';
    }
    no("52-23", 6,   148, 32,  SY + 9);
    no("52-25", 52,  154, 70,  SY + 15);
    no("52-22", 96,  154, 108, SY + 9);
    no("52-24", 408, 152, 392, SY + 9);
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
    var st = bs.core, tb = bs.tb, bp = bs.bypass || {};
    var on = !st.turbineTripped && (tb.rolling || tb.brk || st.synchronized);
    var cvPos = on ? Math.max(0, Math.min(1, st.govValve || (tb.rpm / 3000 * 0.15))) : 0;
    M.set({
      v: {
        msv: !!st.msvOpen && !st.turbineTripped,
        cv:  { pos: cvPos },
        rsv: on,
        icv: { pos: on ? Math.min(1, cvPos * 1.15) : 0 },
        hpb: { pos: Math.max(0, Math.min(1, (bp.hpbPct || 0) / 100)) },
        lpb: { pos: Math.max(0, Math.min(1, (bp.lpbPct || 0) / 100)) }
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.SteamTurbMimic = { update: update, fit: fit, mount: mount, W: W, H: H };
})();
