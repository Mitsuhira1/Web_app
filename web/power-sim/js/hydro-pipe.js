/* 10号機(奥多々良木型 揚水発電所)の配管操作の盤(系統盤の区画)。案B(上=ワイド高密度ミミック 1264×400 / 下=丸計器4連・紙記録計・入口弁開度一覧/条件灯)。
 * 上池 → 水圧管 3 条(1 条で 2 台) → 台ごとに バイパス弁・主機入口弁 → ポンプ水車 → 吸出し管ゲート → 下池。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, N = 6, ROWS = [84, 138, 192, 246, 300, 354];
  var EN = {
    "水路": "WATERWAY", "上池": "UPPER RES", "下池": "LOWER RES", "水圧管": "PENSTOCK", "バイパス弁": "BYPASS V", "入口弁": "INLET V", "ポンプ水車": "PUMP-TURBINE",
    "吸出し管ゲート": "DRAFT GATE", "総流量": "TOTAL FLOW", "有効落差": "NET HEAD", "上池水位": "UPPER LEVEL", "水位": "LVL", "出力": "OUTPUT", "計器": "INSTRUMENTS",
    "上池・水圧管 1〜3": "UPPER RES / PENSTOCKS", "主機入口弁・ポンプ水車": "INLET V / UNITS 1-6", "吸出し管ゲート・下池": "DRAFT GATES / LOWER",
    "水撃圧": "SURGE HEAD", "貯水量": "STORAGE", "水": "WATER", "水路 計器": "WATERWAY INST", "水路・水位 記録計": "WATERWAY REC", "入口弁・水路条件": "INLET V / COND",
    "1号 入口弁": "UNIT 1 IV", "2号 入口弁": "UNIT 2 IV", "3号 入口弁": "UNIT 3 IV", "4号 入口弁": "UNIT 4 IV", "5号 入口弁": "UNIT 5 IV", "6号 入口弁": "UNIT 6 IV",
    "発電 運転": "GEN MODE", "揚水 運転": "PUMP MODE", "バイパス 開": "BYP OPEN", "入口弁 全開": "IV OPEN", "ゲート 全開": "GATE OPEN", "水撃 監視": "SURGE WARN",
    "水圧管 1": "PENSTOCK 1", "水圧管 2": "PENSTOCK 2", "水圧管 3": "PENSTOCK 3",
    "1号": "U-1", "2号": "U-2", "3号": "U-3", "4号": "U-4", "5号": "U-5", "6号": "U-6"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  function pWay(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("上池・水圧管 1〜3", 12, 6, "sec"); tag("主機入口弁・ポンプ水車", 404, 6, "sec"); tag("吸出し管ゲート・下池", 928, 6, "sec");

    // 上池(水位塗り＋貯水量＋水位ストリップ)
    m.box(16, 40, 128, 344, null, 2.5);
    m.raw('<rect x="18" y="132" width="124" height="250" fill="#a7cfd6" opacity=".55"/>');
    m.raw('<path d="M18 132 H142" stroke="#2a8a86" stroke-width="2" stroke-dasharray="4 3"/>');
    tag("上池", 80, 48, "eq ca");
    note("水位", 34, 138); dig("up", "%", 34, 152, 92, 3, 1); m.strip("up", 28, 180, 104, "0", "100", "%", null, 0.15);
    note("貯水量", 34, 218); dig("uvol", "Mm³", 30, 232, 100, 4, 2);
    note("有効落差", 34, 272); dig("hn", "m", 34, 286, 92, 3);
    note("水撃圧", 34, 324); dig("sh", "m", 34, 338, 92, 3);

    // 下池(水位塗り＋貯水量＋水位ストリップ)
    m.box(1124, 40, 124, 344, null, 2.5);
    m.raw('<rect x="1126" y="250" width="120" height="132" fill="#a7cfd6" opacity=".55"/>');
    m.raw('<path d="M1126 250 H1246" stroke="#2a8a86" stroke-width="2" stroke-dasharray="4 3"/>');
    tag("下池", 1186, 48, "eq ca");
    note("水位", 1140, 138); dig("lo", "%", 1140, 152, 92, 3, 1); m.strip("lo", 1134, 180, 104, "0", "100", "%", 0.9);
    note("貯水量", 1140, 218); dig("lvol", "Mm³", 1136, 232, 100, 4, 2);

    // 列見出し
    tag("バイパス弁", 502, 32, "ca"); tag("入口弁", 574, 32, "ca"); tag("ポンプ水車", 726, 32, "ca"); tag("吸出し管ゲート", 988, 32, "ca");

    // 3 本の水圧管(各2台へ分岐)
    [0, 1, 2].forEach(function (j) {
      var ya = ROWS[2 * j], yb = ROWS[2 * j + 1], ym = (ya + yb) / 2;
      p([[144, ym], [374, ym]], C.cw, 11, false, [[0, 0.45]]);
      tag("水圧管 " + (j + 1), 216, ym - 28);
      m.dirLamp("dirG" + j, 314, ym, "r", "a");
      m.dirLamp("dirP" + j, 344, ym, "l", "b");
      p([[374, ya], [374, yb]], C.cw, 10);
    });

    // 6 台の主機列(バイパス弁・入口弁・ポンプ水車・流量・吸出し管ゲート。号機名札を配管上側へ配置)
    ROWS.forEach(function (y, i) {
      var k = i + 1;
      p([[374, y], [1124, y]], C.cw, 7);
      p([[470, y], [470, y - 20], [608, y - 20], [608, y]], C.cw, 3);
      m.valve("byp" + k, 502, y - 20, "h", false, 7);
      m.valve("iv" + k, 574, y, "h", false, 8);
      tag(k + "号", 408, y - 20);
      m.pump(726, y, 13, "r"); m.lamp("u" + k, 750, y + 8);
      dig("q" + k, "m³/s", 790, y - 11, 96, 3);
      m.valve("dg" + k, 988, y, "h", false, 8);
    });
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "win num",
    legend: [["cw", "水"]],
    pages: [
      { name: "水路", short: "水路", plate: "61-21", grp: "R", dialTitle: "水路 計器", build: pWay, ma: [], seams: [392, 916],
        dials: [
          ["qt", "総流量", { max: 700, major: 100, minor: 5, div: 1, unit: "m³/s" }, "m³/s", 3],
          ["hn", "有効落差", { max: 500, major: 100, minor: 5, div: 1, unit: "m" }, "m", 3],
          ["up", "上池水位", { max: 100, major: 25, minor: 5, div: 1, unit: "%" }, "%", 3, 1],
          ["mw", "出力", { max: 2000, major: 500, minor: 5, div: 1, unit: "MW" }, "MW", 4]
        ],
        rec: { title: "水路・水位 記録計", plate: "61-29", series: [
          ["qt", "総流量", 0, 700, "#b8321f"], ["hn", "有効落差", 0, 500, "#27407e"],
          ["up", "上池水位", 0, 100, "#2f7a3e"], ["mw", "出力", 0, 2000, "#8a5a14"]
        ] },
        valves: [["iv1", "1号 入口弁"], ["iv2", "2号 入口弁"], ["iv3", "3号 入口弁"], ["iv4", "4号 入口弁"], ["iv5", "5号 入口弁"], ["iv6", "6号 入口弁"]],
        lamps: [["genOn", "発電 運転", "rd"], ["pumpOn", "揚水 運転", "rd"], ["bypOp", "バイパス 開", "rd"], ["ivAll", "入口弁 全開", "rd"], ["dgAll", "ゲート 全開", "rd"], ["surgeHi", "水撃 監視", "rd"]],
        rightTitle: "入口弁・水路条件", rightPlate: "61-25",
        secValves: ["byp1", "iv1", "dg1", "byp2", "iv2", "dg2", "byp3", "iv3", "dg3", "byp4", "iv4", "dg4", "byp5", "iv5", "dg5", "byp6", "iv6", "dg6"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, P = {}, dial = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k, u = [], su = 0;
      var q = Math.abs(st.flowM3s || 0), run = st.mode !== "standby";
      for (k = 1; k <= N; k++) { u[k] = st.unitShare ? st.unitShare[k - 1] : (k <= st.unitsOnline ? F("iv" + k) * F("dg" + k) : 0); su += u[k]; }
      var ivAll = true, dgAll = true, bypAny = false;
      for (k = 1; k <= N; k++) {
        V["byp" + k] = v("byp" + k); V["iv" + k] = v("iv" + k); V["dg" + k] = v("dg" + k);
        if (sim.pvPos("iv" + k) < 0.98) ivAll = false;
        if (sim.pvPos("dg" + k) < 0.98) dgAll = false;
        if (sim.pvPos("byp" + k) > 0.1) bypAny = true;
        var qk = su > 0 && q > 0.5 ? q * u[k] / su * (1 + n("q" + k, 0.004, 1.5)) : 0;
        D["q" + k] = f0(cl(qk, 0, 999)); S["u" + k] = { on: run && st.unitRun[k - 1] };
      }
      for (var j = 0; j < 3; j++) {
        P["dirG" + j] = st.mode === "generate" && q > 1;
        P["dirP" + j] = st.mode === "pump" && q > 1;
      }
      dial.qt = q > 0.5 ? q * (1 + n("qt", 0.003, 1.5)) : 0;
      dial.hn = Math.max(0, (st.netHeadM || 0) + (st.surgeHeadM || 0) + n("hn", 0.3, 3)); D.hn = f0(dial.hn);
      D.sh = f0(cl(Math.abs(st.surgeHeadM || 0), 0, 999));
      dial.up = cl(st.upperLevelFrac * 100, 0, 100); D.up = dial.up.toFixed(1); Mm.up = dial.up / 100;
      var lo = cl(st.lowerLevelFrac * 100, 0, 100); D.lo = lo.toFixed(1); Mm.lo = lo / 100;
      D.uvol = ((st.upperVolumeM3 || 0) / 1e6).toFixed(2); D.lvol = ((st.lowerVolumeM3 || 0) / 1e6).toFixed(2);
      dial.mw = Math.max(0, st.mode === "pump" ? st.pumpInputMW : st.grossMW);
      ind.genOn = st.mode === "generate";
      ind.pumpOn = st.mode === "pump";
      ind.bypOp = bypAny;
      ind.ivAll = ivAll;
      ind.dgAll = dgAll;
      ind.surgeHi = Math.abs(st.surgeHeadM || 0) > 40;
      return { d: D, m: Mm, s: S, v: V, p: P, dial: dial, ind: ind };
    }
  };
})();
