/* 10号機(奥多々良木型 揚水発電所)の配管操作の盤(系統盤の区画)。js/plant-pipe.js が描いて動かす。2026-12-09。
 * 弁の構成は揚水発電所の主機まわりの一般的な作りにならう(電気学会・水力発電所の運転資料、関西電力の公表資料の水路の構成)。
 *   上池 → 水圧管 3 条(1 条で 2 台) → 台ごとに 主機入口弁(ロータリー弁)とその前後の圧力を釣り合わせるバイパス弁 → ポンプ水車 → 吸出し管ゲート → 下池。
 *   手順: 入口弁はバイパス弁を全開にしてからでないと開かない。吸出し管ゲートは入口弁を全閉にしてからでないと閉まらない(js/plants/engine-hydro.js)。
 *   入口弁・ゲートを閉めた台には水が通らない(運転中なら出力・揚水量がその分減る)。ガイドベーンは主操作盤の調節計。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, N = 6, ROWS = [110, 195, 290, 375, 470, 555];
  var EN = {
    "水路": "WATERWAY", "上池": "UPPER RES", "下池": "LOWER RES", "水圧管": "PENSTOCK", "バイパス弁": "BYPASS V", "入口弁": "INLET V", "ポンプ水車": "PUMP-TURBINE",
    "吸出し管ゲート": "DRAFT TUBE GATE", "総流量": "TOTAL FLOW", "有効落差": "NET HEAD", "上池水位": "UPPER LEVEL", "出力": "OUTPUT", "計器": "INSTRUMENTS"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  function pWay(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    m.box(14, 60, 92, 540, null, 2.5); tag("上池", 60, 70, "eq ca"); dig("up", "%", 22, 316, 76, 3, 1);
    m.box(852, 60, 78, 540, null, 2.5); tag("下池", 891, 70, "eq ca"); dig("lo", "%", 857, 316, 68, 3, 1);
    tag("入口弁", 420, 34, "ca"); tag("バイパス弁", 478, 60); tag("ポンプ水車", 560, 34, "ca"); tag("吸出し管ゲート", 760, 34, "ca");
    [0, 1, 2].forEach(function (j) {
      var ya = ROWS[2 * j], yb = ROWS[2 * j + 1], ym = (ya + yb) / 2;
      p([[106, ym], [300, ym]], C.cw, 11, false, [[0, 0.5]]); tag("水圧管 " + (j + 1), 150, ym - 28);
      p([[300, ya], [300, yb]], C.cw, 10);
    });
    ROWS.forEach(function (y, i) {
      var k = i + 1;
      p([[300, y], [852, y]], C.cw, 8, false, [[0, 0.9]]);
      p([[370, y], [370, y - 30], [470, y - 30], [470, y]], C.cw, 3);
      m.valve("byp" + k, 420, y - 30, "h"); m.valve("iv" + k, 420, y, "h");
      m.pump(560, y, 16, "r"); tag(k + "号", 320, y + 10); m.lamp("u" + k, 588, y + 14);
      dig("q" + k, "m³/s", 620, y + 12, 96, 3);
      m.valve("dg" + k, 760, y, "h");
    });
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  window.PPPipeDef = {
    W: 940, H: 644, digCls: "win num",
    legend: [["cw", "水"]],
    pages: [
      { name: "水路", plate: "61-21", grp: "R", build: pWay, ma: [], dialTitle: "計器",
        dials: [["qt", "総流量", { max: 700, major: 100, minor: 5, div: 1, unit: "m³/s" }, "m³/s", 3], ["hn", "有効落差", { max: 500, major: 100, minor: 5, div: 1, unit: "m" }, "m", 3],
          ["up", "上池水位", { max: 100, major: 25, minor: 5, div: 1, unit: "%" }, "%", 3, 1], ["mw", "出力", { max: 2000, major: 500, minor: 5, div: 1, unit: "MW" }, "MW", 4]] }
    ],
    values: function (st, sim, n) {
      var D = {}, S = {}, V = {}, dial = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k, u = [], su = 0;
      var q = Math.abs(st.flowM3s || 0), run = st.mode !== "standby";
      for (k = 1; k <= N; k++) { u[k] = k <= st.unitsOnline ? F("iv" + k) * F("dg" + k) : 0; su += u[k]; }
      for (k = 1; k <= N; k++) {
        V["byp" + k] = v("byp" + k); V["iv" + k] = v("iv" + k); V["dg" + k] = v("dg" + k);
        var qk = su > 0 && q > 0.5 ? q * u[k] / su * (1 + n("q" + k, 0.004, 1.5)) : 0;
        D["q" + k] = f0(cl(qk, 0, 999)); S["u" + k] = { on: run && k <= st.unitsOnline };
      }
      dial.qt = q > 0.5 ? q * (1 + n("qt", 0.003, 1.5)) : 0;
      dial.hn = Math.max(0, (st.netHeadM || 0) + (st.surgeHeadM || 0) + n("hn", 0.3, 3));
      dial.up = cl(st.upperLevelFrac * 100, 0, 100); D.up = dial.up.toFixed(1); D.lo = cl(st.lowerLevelFrac * 100, 0, 100).toFixed(1);
      dial.mw = Math.max(0, st.mode === "pump" ? st.pumpInputMW : st.grossMW);
      return { d: D, s: S, v: V, dial: dial };
    }
  };
})();
