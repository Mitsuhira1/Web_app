/* 1号機(RBMK-1000)のタービン・復水器のタブ、振動・伸び差の欄のタービンの絵。
 * 2026-12-08 ユーザーの指示「系統図みたいな色合いにして、実際の発電所のようにリアルにして」で、系統図と同じ配管の盤(js/mimic.js)で描く。
 * もとにした並び: K-500-65/3000(高圧 1 車室・低圧 4 車室、どれも複流。高圧の排気は湿分分離加熱器で乾かして温め、中間阻止弁を通って低圧へ)。
 * 主止め弁・加減弁・中間阻止弁のランプは本物の状態(赤=開・緑=閉)。値の窓は置かない(数字は下の指示計 52-22〜52-25 にある)。
 * 黄色の札は下の指示計の番号で、測っている所を指す。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 480, H = 224;
  var C = PPMimic.C;
  var EN = { "主止め弁": "MSV", "中間阻止弁": "IV", "湿分分離加熱器": "MOISTURE SEP REHEATER", "主蒸気": "MAIN STEAM", "高圧": "HP",
    "低圧1": "LP1", "低圧2": "LP2", "低圧3": "LP3", "低圧4": "LP4", "加減弁": "CV", "発電機": "GENERATOR", "復水器": "CONDENSER",
    "循環水": "CIRC WATER", "復水ポンプへ": "TO COND PUMPS" };
  if (typeof I18N !== "undefined") { Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; }); }

  var SY = 120;                         // 軸の高さ
  var LP = [160, 232, 304, 376];        // 低圧車室のまん中
  var BR = [36, 114, 196, 268, 340, 413, 471];   // 軸受 1〜7
  var M = null, host = null, inner = null;

  // 複流の車室(まん中から蒸気が入り、両側へ広がる)
  function casing(m, cx, hw, h0, h1) {
    m.raw('<path d="M' + (cx - hw) + " " + (SY - h1) + " L" + cx + " " + (SY - h0) + " L" + (cx + hw) + " " + (SY - h1) + " V" + (SY + h1) + " L" + cx + " " + (SY + h0) + " L" + (cx - hw) + " " + (SY + h1)
      + ' Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2" stroke-linejoin="miter"/>');
  }
  // 小さい静的な弁(中間阻止弁)は盤のランプと同じ作りで小さく
  function build() {
    var m = PPMimic(W, H), p = m.pipe, tag = function (t, x, y, c) { m.tag(t, x, y, c); };
    // 軸(車室の下を通る)
    m.raw('<path d="M28 ' + SY + " H476" + '" stroke="' + m.INK + '" stroke-width="3"/>');
    // ---- 主蒸気 → 主止め弁 → 加減弁 → 高圧車室のまん中
    p([[0, 22], [72, 22], [72, 107]], C.steam, 6, false, [[0, 0.3], [1, 0.93]]);
    tag("主蒸気", 16, 4);
    // 湿分分離加熱器の加熱蒸気(主蒸気から)
    p([[72, 22], [150, 22], [150, 34]], C.steam, 3, false, [[0, 0.6]]);
    m.valve("sv", 72, 44, "v", false, 7); tag("主止め弁", 60, 38, "ra");
    m.valve("cv", 72, 72, "v", true, 7); tag("加減弁", 54, 66, "ra");
    // ---- 高圧の排気(湿った蒸気)→ 湿分分離加熱器
    p([[52, 100], [52, 88], [120, 88], [120, 54]], C.mix, 5, false, [[2, 0.5]]);
    p([[92, 100], [92, 88]], C.mix, 5);
    m.hop(72, 88, "v", 6);
    m.drum(110, 34, 160, 20); tag("湿分分離加熱器", 262, 38, "ra");
    // ---- 湿分分離加熱器 → 中間阻止弁 → 低圧車室のまん中
    p([[250, 54], [250, 72]], C.steam, 5);
    p([[LP[0], 104], [LP[0], 72], [LP[3], 72], [LP[3], 104]], C.steam, 5, false, [[1, 0.2], [1, 0.8]]);
    LP.slice(1, 3).forEach(function (x) { p([[x, 72], [x, 104]], C.steam, 5); });
    LP.forEach(function (x, i) { m.valve("iv" + i, x, 88, "v", false, 5); });
    tag("中間阻止弁", 330, 55);
    // ---- 低圧の排気 → 復水器
    LP.forEach(function (x) { p([[x, 136], [x, 168]], C.steam, 10); });
    m.box(126, 168, 284, 28, "#c8c5b5", 2); tag("復水器", 182, 175);
    p([[126, 188], [10, 188]], C.cond, 5, false, [[0, 0.55]]); m.arrow(4, 188, "l", C.cond); tag("復水ポンプへ", 14, 194);
    p([[480, 178], [410, 178]], C.cw, 5, false, [[0, 0.45]]);
    p([[410, 190], [480, 190]], C.cw, 5, false, [[0, 0.6]]); tag("循環水", 472, 198, "ra");
    // ---- 車室(高圧 1・低圧 4)と発電機
    casing(m, 72, 26, 13, 24); tag("高圧", 60, SY - 6);
    LP.forEach(function (x, i) { casing(m, x, 30, 16, 32); tag("低圧" + (i + 1), x - 14, SY - 6); });
    m.box(420, 98, 44, 44, "#c8c5b5", 2); tag("GEN-1", 424, SY - 6); tag("発電機", 472, 82, "ra");
    // 軸受(番号は上)
    BR.forEach(function (x, i) {
      m.raw('<rect x="' + (x - 3.5) + '" y="' + (SY - 8) + '" width="7" height="16" fill="#5d625a" stroke="' + m.INK + '" stroke-width="1.2"/>');
      m.note(String(i + 1), x - 2.6, 98);
    });
    // ---- 下の指示計の番号(測っている所へ引き出し線)
    var lead = "";
    function no(t, x, y, tx, ty) { tag(t, x, y, "no"); lead += '<path d="M' + (x + 15) + " " + y + " L" + tx + " " + ty + '" stroke="' + m.INK + '" stroke-width="1"/><circle cx="' + tx + '" cy="' + ty + '" r="1.8" fill="' + m.INK + '"/>'; }
    no("52-23", 6, 146, 36, SY + 9);      // 伸び差: 高圧側の軸受(推力軸受)
    no("52-25", 52, 150, 72, SY + 13);    // 車室温度: 高圧車室
    no("52-22", 92, 150, 114, SY + 9);    // 振動: 軸受
    no("52-24", 424, 150, 413, SY + 9);   // 軸受温度: 軸受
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
  function update(s) {
    if (!M || !s) return;
    var on = !s.turbineTripped, V = { sv: on, cv: { pos: on ? Math.max(0, Math.min(1, s.turbineValve || 0)) : 0 } };
    for (var i = 0; i < 4; i++) V["iv" + i] = on;
    M.set({ v: V });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.RbmkTurbMimic = { update: update, fit: fit, W: W, H: H };
})();
