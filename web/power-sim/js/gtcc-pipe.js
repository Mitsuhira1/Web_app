/* 9号機(M701JAC 1 軸型コンバインドサイクル)の配管操作の盤(系統盤の区画)。
 * 案B(上=ワイド高密度ミミック 1264×400 / 下=丸計器4連・紙記録計・弁状態/条件灯) + 案C統合(HRSG 蒸気と循環水を 1 区画に統合し全 2 区画)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C;
  var EN = {
    "燃料ガス": "FUEL GAS", "燃料ガス・ガスタービン": "FUEL GAS / GT", "燃料ガス・GT": "FUEL / GT",
    "HRSG 蒸気": "HRSG STEAM", "HRSG 蒸気・復水器・循環水": "HRSG / COND / CW", "HRSG・循環水": "HRSG / CW",
    "循環水": "CIRC WATER", "ガス供給": "GAS SUPPLY", "LNG 気化ガス供給": "LNG FUEL SUPPLY",
    "燃料ガス元弁": "FUEL GAS ISOL V", "燃料調節弁": "FUEL CONTROL V", "燃焼器": "COMBUSTOR", "圧縮機": "COMPRESSOR", "タービン": "TURBINE", "ガスタービン": "GAS TURBINE",
    "燃料流量": "FUEL FLOW", "上限": "LIMIT", "流量上限": "FLOW LIMIT", "吸気": "INLET AIR", "吸気フィルタ": "INLET FILTER", "吸気温度": "INLET TEMP",
    "排ガス": "EXHAUST", "排熱回収ボイラ": "HRSG", "高圧": "HP", "中圧": "IP", "中・低圧": "IP/LP", "低圧": "LP", "主蒸気止め弁": "STEAM STOP V",
    "バイパス弁": "BYPASS V", "蒸気タービン": "STEAM TURBINE", "復水器へ": "TO CONDENSER", "高圧蒸気": "HP STEAM", "中圧蒸気": "IP STEAM", "低圧蒸気": "LP STEAM",
    "ST 出力": "ST OUTPUT", "取水": "INTAKE", "放水": "OUTFALL", "復水器": "CONDENSER", "ホットウェル": "HOTWELL", "吐出弁": "DISCH V", "復水器圧力": "COND PRESS",
    "循環水温度": "CW TEMP", "計器": "INSTRUMENTS", "排ガス温度": "EXHAUST TEMP", "排ガス流量": "EXH FLOW", "GT 出力": "GT OUTPUT",
    "燃料ガス供給系": "FUEL GAS SUPPLY", "ガスタービン本体 GT-101": "GAS TURBINE GT-101", "排ガス・HRSG 入口": "EXHAUST / HRSG IN",
    "排熱回収ボイラ HRSG": "HRSG BOILER", "三重圧蒸気・蒸気タービン": "3P STEAM / ST", "復水器・循環水系 CW": "CONDENSER / CW",
    "ストレーナ": "STRAINER", "圧縮機吐出": "COMP DISCH", "着火": "IGNITED", "入熱": "HEAT IN", "TIT 入口温度": "TIT INLET",
    "回転数": "SPEED", "主軸 3000 rpm": "SHAFT 3000 rpm", "HRSG へ": "TO HRSG", "圧力比": "PRESS RATIO", "回収熱": "RECOVERED",
    "GT 燃料・運転計器": "GT FUEL / OP INST", "燃料・排ガス 記録計": "FUEL / EXH REC", "弁 状態・着火条件": "VALVES / IGN",
    "HRSG・復水器 計器": "HRSG / COND INST", "HRSG・復水器 記録計": "HRSG / COND REC", "弁 状態・運転条件": "VALVES / COND",
    "IGV 開度": "IGV POS", "燃料圧上限": "FUEL LIMIT",
    "元弁 全開": "ISOL OPEN", "パージ 完了": "PURGE OK", "火炎 検出": "FLAME ON", "点火 許可": "IGN PERM", "GT トリップ": "GT TRIP", "排ガス 過温": "EXH HI T",
    "HP 止め弁": "HP STOP V", "IP 止め弁": "IP STOP V", "LP 止め弁": "LP STOP V", "CW-1 吐出": "CW-1 DISCH", "CW-2 吐出": "CW-2 DISCH",
    "HP弁 開": "HP V OPEN", "IP弁 開": "IP V OPEN", "LP弁 開": "LP V OPEN", "CW 通水": "CW FLOW", "真空 正常": "VAC OK", "ST 運転": "ST RUN",
    "C-101 15段": "C-101 15-STG", "CC-101 22缶": "CC-101 22-CAN", "GT-101 4段": "GT-101 4-STG",
    "GT 性能・監視": "GT PERF / MON", "プラント効率": "PLANT EFF", "合計出力": "TOTAL PWR", "吸気差圧": "INLET DP",
    "燃料遮断弁": "FUEL STOP V", "蒸気バイパス": "STM BYPASS", "HP 蒸気圧": "HP PRESS",
    "HRSG・ST 監視": "HRSG / ST MON", "HP ドラム水位": "HP DRUM LVL", "ST ケーシング": "ST CASING",
    "ベント弁": "VENT V", "燃料ベント弁": "FUEL VENT V", "暖管バイパス": "WARMUP BYP", "ドレン弁": "DRAIN V"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  // ---------- 盤 1: 燃料ガス・ガスタービン (51-21 ワイド高密度) ----------
  function pFuel(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("燃料ガス供給系", 12, 6, "sec"); tag("ガスタービン本体 GT-101", 456, 6, "sec"); tag("排ガス・HRSG 入口", 850, 6, "sec");

    p([[26, 86], [648, 86], [648, 152]], C.fuel, 8, false, [[0, 0.14], [0, 0.56], [0, 0.88]]);
    m.arrow(18, 86, "r", C.fuel); tag("LNG 気化ガス供給", 22, 98);
    m.valve("fgIso", 200, 86, "h", false, 9); tag("燃料ガス元弁", 200, 54, "ca"); tag("FG-ISO", 200, 102, "ca");
    p([[252, 86], [252, 184]], C.fuel, 3);
    m.valve("fgVent", 252, 146, "v", false, 7); tag("ベント弁", 268, 140); m.arrow(252, 192, "d", C.fuel);
    m.box(274, 64, 54, 44, "#c8c5b5", 2); note("ストレーナ", 301, 81, "ca");
    m.valve("fcv", 400, 86, "h", true, 9); tag("燃料調節弁", 400, 44, "ca"); tag("FCV-61", 400, 102, "ca");
    note("流量上限", 464, 40); dig("fcap", "kg/s", 464, 54, 86, 3, 1);
    note("燃料流量", 560, 40); dig("ff", "kg/s", 560, 54, 86, 3, 1); m.strip("ff", 560, 96, 86, "0", "40", "kg/s");

    p([[26, 274], [280, 274]], C.air, 12, false, [[0, 0.5]]);
    m.box(46, 238, 80, 72, null, 2); tag("吸気フィルタ", 86, 244, "ca"); tag("AF-101", 86, 264, "ca");
    note("吸気温度", 46, 322); dig("at", "℃", 46, 336, 76, 3, 1);
    m.valve("igv", 196, 274, "h", true, 9); tag("IGV", 196, 232, "ca"); dig("igvp", "%", 162, 298, 68, 3);
    m.raw('<path d="M280 226 L430 246 V302 L280 322 Z" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    tag("圧縮機", 355, 254, "eq ca"); note("C-101 15段", 355, 276, "ca");
    note("圧縮機吐出", 282, 334); dig("cdp", "MPa", 282, 348, 76, 3, 2); dig("cdt", "℃", 364, 348, 72, 3);

    p([[430, 256], [492, 256], [492, 190], [588, 190]], C.air, 9, false, [[2, 0.5]]);
    m.box(588, 152, 122, 76, null, 2.5); tag("燃焼器", 649, 160, "eq ca"); note("CC-101 22缶", 649, 180, "ca");
    m.pilot("flm", 608, 204, "a"); note("着火", 623, 204);
    note("入熱", 734, 96); dig("qin", "MW", 734, 110, 84, 4);
    note("TIT 入口温度", 734, 138); dig("tit", "℃", 734, 152, 84, 4);

    p([[710, 196], [790, 196], [790, 250], [850, 250]], C.flue, 10, false, [[1, 0.6]]);
    m.raw('<rect x="430" y="278" width="420" height="8" fill="#707578" stroke="' + m.INK + '" stroke-width="1.5"/>');
    note("主軸 3000 rpm", 640, 294, "ca");

    // 右上の GT 性能・監視枠(広い空きスペースを活用・実測値表示)
    m.raw('<rect x="862" y="38" width="378" height="142" fill="none" stroke="#767a70" stroke-width="1.4" stroke-dasharray="6 4"/>');
    tag("GT 性能・監視", 874, 46);
    note("プラント効率", 874, 74); dig("eta", "%", 874, 88, 86, 3, 1);
    note("合計出力", 974, 74); dig("totMW", "MW", 974, 88, 86, 3);
    note("圧力比", 1074, 74); dig("pr", "", 1074, 88, 72, 3, 1);
    note("吸気差圧", 1156, 74); dig("idp", "kPa", 1156, 88, 72, 3, 1);
    m.strip("eta", 874, 134, 176, "0", "70", "%", null);
    m.strip("pr", 1064, 134, 162, "0", "30", "", null);

    m.raw('<path d="M850 236 L1010 210 V330 L850 304 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    tag("ガスタービン", 930, 248, "eq ca"); note("GT-101 4段", 930, 270, "ca");
    dig("gt", "MW", 886, 290, 86, 3);
    note("回転数", 886, 338); dig("rpm", "rpm", 886, 352, 86, 4);
    p([[1010, 270], [1234, 270]], C.flue, 14, false, [[0, 0.55]]);
    m.arrow(1244, 270, "r", C.flue); tag("HRSG へ", 1184, 244);
    note("排ガス温度", 1044, 298); dig("ext", "℃", 1044, 312, 86, 3);
    m.strip("ext", 1044, 340, 110, "0", "800", "℃", 0.86);
    note("排ガス流量", 1146, 298); dig("exf", "kg/s", 1146, 312, 88, 4);
  }

  // ---------- 盤 2: HRSG 蒸気・復水器・循環水 (52-21 案C統合) ----------
  function pSteamCw(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    PPValves.warmDraw(m, [[592, 8], [678, 8], [788, 8]]);   // 主蒸気管の暖管の監視
    tag("排熱回収ボイラ HRSG", 12, 6, "sec"); tag("三重圧蒸気・蒸気タービン", 416, 6, "sec"); tag("復水器・循環水系 CW", 910, 6, "sec");

    // 左: HRSG 本体(HP/IP/LP ドラム＋3 色伝熱管群＋回収熱＋HP 蒸気圧)
    m.drum(24, 48, 52, 22); note("HP", 50, 54, "ca");
    m.drum(82, 48, 52, 22); note("IP", 108, 54, "ca");
    m.drum(140, 48, 52, 22); note("LP", 166, 54, "ca");
    m.box(20, 78, 176, 286, null, 2.5); tag("排熱回収ボイラ", 108, 86, "eq ca");
    [[44, C.steam], [102, C.reheat], [160, C.mix]].forEach(function (b) {
      m.raw('<path d="M' + b[0] + ' 118 V246 M' + (b[0] + 12) + ' 118 V246 M' + (b[0] - 12) + ' 118 V246" stroke="' + b[1] + '" stroke-width="1.6" opacity=".65"/>');
    });
    note("回収熱", 38, 260); dig("hrsgMW", "MW", 38, 274, 96, 3);
    note("HP 蒸気圧", 38, 308); dig("hpp", "MPa", 38, 322, 96, 3, 1);

    // 中: 高圧・中圧・低圧 主蒸気止め弁 + 暖管バイパス/ドレン弁 + バイパス弁 → 蒸気タービン
    // 圧力が違う 3 つの蒸気は混ぜない: 高圧は高圧車室へ、中圧と低圧は中・低圧車室のそれぞれの段へ入る
    var R = [["hp", "高圧", 112, C.steam, [[196, 112], [612, 112], [612, 148], [656, 148]], 0.78], ["ip", "中圧", 214, C.reheat, [[196, 214], [744, 214], [744, 182]], 0.6],
      ["lp", "低圧", 316, C.mix, [[196, 316], [636, 316], [636, 236], [762, 236], [762, 187]], 0.75]];
    R.forEach(function (r) {
      var y = r[2], id = r[0];
      p(r[4], r[3], id === "lp" ? 6 : 7, false, [[0, r[5]]]);
      tag(r[1], 208, y - 24); dig(id + "f", "t/h", 208, y + 10, 82, 4);
      m.valve(id + "SV", 342, y, "h", false, 9); tag("主蒸気止め弁", 342, y - 28, "ca");
      p([[420, y], [420, y + 40], [546, y + 40]], r[3], 4);
      m.valve(id + "BP", 476, y + 40, "h", true, 7); tag("バイパス弁", 476, y + 54, "ca");
      m.arrow(556, y + 40, "r", r[3]);
    });
    // HP 暖管バイパス弁(hpSV 均圧) + 主蒸気管ドレン弁
    p([[294, 112], [294, 54], [394, 54], [394, 112]], C.steam, 3);
    m.valve("hpBypW", 344, 54, "h", false, 7); tag("暖管バイパス", 344, 28, "ca");
    p([[580, 112], [580, 50]], C.steam, 3);
    m.valve("stDrn", 580, 78, "v", false, 7); tag("ドレン弁", 564, 70, "ra"); m.arrow(580, 42, "u", C.steam);
    // ST (HP + IP/LP 台形。ST 出力 7 セグを排気赤配管 x=780 の右側 x=804 へ配置し配管とかぶらせない)
    m.raw('<path d="M646 148 H844" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M656 126 L716 112 V184 L656 170 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("高圧", 686, 142, "ca");
    m.raw('<path d="M730 118 L830 92 V204 L730 178 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("中・低圧", 780, 142, "ca");
    tag("蒸気タービン", 744, 62, "eq ca");
    note("ST 出力", 804, 206); dig("st", "MW", 804, 220, 84, 3);
    p([[780, 192], [780, 260]], C.steam, 14);

    // 右上の HRSG・ST 監視枠(空きスペース活用)
    m.raw('<rect x="916" y="38" width="322" height="82" fill="none" stroke="#767a70" stroke-width="1.4" stroke-dasharray="6 4"/>');
    tag("HRSG・ST 監視", 928, 46);
    note("HP ドラム水位", 928, 72); dig("hplv", "mm", 928, 86, 92, 4);
    note("ST ケーシング", 1036, 72); dig("stmt", "℃", 1036, 86, 84, 3);
    note("回転数", 1136, 72); dig("strpm", "rpm", 1136, 86, 88, 4);

    // 右: 復水器 CD-101 + 循環水 CWP 1/2(取水縦管を x=1170 に移し露語「ВОДОЗАБ.」かぶりを解消)
    m.box(672, 260, 214, 78, null, 2.5);
    m.raw('<path d="M694 278 H864 M694 292 H864 M694 306 H864 M694 320 H864" stroke="#2a8a86" stroke-width="1.3" opacity=".4"/>');
    tag("復水器", 684, 266, "eq"); note("復水器圧力", 790, 272); dig("cp", "kPa", 790, 286, 84, 3, 1);
    m.box(716, 338, 126, 24, "#c8c5b5", 2); note("ホットウェル", 779, 344, "ca");

    p([[1240, 224], [1170, 224]], C.cw, 8, false, [[0, 0.4]]); m.arrow(1248, 224, "l", C.cw); tag("取水", 1252, 198, "ra");
    p([[1170, 166], [1170, 284]], C.cw, 8);
    [166, 284].forEach(function (y, k) {
      p([[1170, y], [940, y]], C.cw, 7, false, [[0, 0.14]]);
      m.pump(1106, y, 14, "l"); tag("CWP-" + (k + 1), 1088, y + 20); m.lamp("cwp" + k, 1134, y + 22);
      m.check(1052, y, "l");
      m.valve("cwD" + (k + 1), 994, y, "h", false, 9); tag("吐出弁", 994, y - 28, "ca");
    });
    p([[940, 166], [940, 284]], C.cw, 9); p([[940, 280], [886, 280]], C.cw, 9, false, [[0, 0.5]]);
    p([[886, 316], [940, 316], [940, 368], [1234, 368]], C.cw, 8, false, [[2, 0.55]]);
    m.arrow(1244, 368, "r", C.cw); tag("放水", 1244, 376, "ra");
    note("循環水", 944, 326); dig("cwf", "t/h", 1008, 322, 86, 5);
    note("循環水温度", 1102, 326); dig("cwt", "℃", 1170, 322, 66, 3);
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "win num",
    legend: [["fuel", "燃料ガス"], ["air", "吸気"], ["flue", "排ガス"], ["steam", "蒸気"], ["cw", "循環水"]],
    pages: [
      { name: "燃料ガス・ガスタービン", short: "燃料ガス・GT", plate: "51-21", grp: "R", dialTitle: "GT 燃料・運転計器", build: pFuel, ma: [], seams: [444, 838], vlistCol1: true,
        dials: [
          ["ff", "燃料流量", { max: 40, major: 10, minor: 5, div: 1, unit: "kg/s" }, "kg/s", 3, 1],
          ["gt", "GT 出力", { max: 600, major: 100, minor: 5, div: 1, unit: "MW" }, "MW", 3],
          ["ext", "排ガス温度", { max: 800, major: 200, minor: 4, div: 1, unit: "℃" }, "℃", 3],
          ["pr", "圧力比", { max: 30, major: 5, minor: 5, div: 1, unit: "" }, "", 3, 1]
        ],
        rec: { title: "燃料・排ガス 記録計", plate: "51-29", series: [
          ["ext", "排ガス温度", 0, 800, "#b8321f"], ["gt", "GT 出力", 0, 600, "#27407e"],
          ["ff", "燃料流量", 0, 40, "#2f7a3e"], ["igvp", "IGV 開度", 0, 100, "#8a5a14"]
        ] },
        valves: [["fgIso", "燃料ガス元弁"], ["fgVent", "燃料ベント弁"], ["fgStop", "燃料遮断弁"], ["fcv", "燃料調節弁"], ["igv", "IGV 開度"]],
        lamps: [["fgOpen", "元弁 全開", "rd"], ["purgeOk", "パージ 完了", "gn"], ["flame", "火炎 検出", "am"], ["ignPerm", "点火 許可", "gn"], ["gtTrip", "GT トリップ", "rd"], ["exhHi", "排ガス 過温", "rd"]],
        rightTitle: "弁 状態・着火条件", rightPlate: "51-25",
        secValves: ["fgIso", "fgVent"] },
      { name: "HRSG 蒸気・復水器・循環水", short: "HRSG・循環水", plate: "52-21", grp: "T", dialTitle: "HRSG・復水器 計器", build: pSteamCw, ma: [], seams: [404, 898],
        dials: [
          ["hpf", "高圧蒸気", { max: 800, major: 200, minor: 4, div: 1, unit: "t/h" }, "t/h", 4],
          ["st", "ST 出力", { max: 400, major: 100, minor: 5, div: 1, unit: "MW" }, "MW", 3],
          ["cwf", "循環水", { max: 40000, major: 10000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 5],
          ["cp", "復水器圧力", { max: 20, major: 5, minor: 5, div: 1, unit: "kPa" }, "kPa", 3, 1]
        ],
        rec: { title: "HRSG・復水器 記録計", plate: "52-29", series: [
          ["hpf", "高圧蒸気", 0, 800, "#b8321f"], ["ipf", "中圧蒸気", 0, 200, "#27407e"],
          ["lpf", "低圧蒸気", 0, 200, "#2f7a3e"], ["cp", "復水器圧力", 0, 20, "#8a5a14"]
        ] },
        valves: [["hpSV", "HP 止め弁"], ["hpBypW", "暖管バイパス"], ["stDrn", "ドレン弁"], ["ipSV", "IP 止め弁"], ["lpSV", "LP 止め弁"], ["cwD1", "CW-1 吐出"], ["cwD2", "CW-2 吐出"]],
        lamps: [["hpOp", "HP弁 開", "rd"], ["ipOp", "IP弁 開", "rd"], ["lpOp", "LP弁 開", "rd"], ["cwOn", "CW 通水", "rd"], ["vacOk", "真空 正常", "gn"], ["stRun", "ST 運転", "rd"], ["thAlm", "熱応力 警報", "rd"]],
        rightTitle: "弁 状態・運転条件", rightPlate: "53-21",
        secValves: ["hpSV", "hpBypW", "stDrn", "ipSV", "lpSV", "cwD1", "cwD2"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, P = {}, dial = {}, rec = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k;
      var fl = function (x, rel, key) { return x > 0.05 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      dial.ff = fl(st.fuelFlowKgS, 0.006, "ff"); D.ff = cl(dial.ff, 0, 99.9).toFixed(1); Mm.ff = cl(dial.ff / 40, 0, 1);
      D.fcap = (st.fuelCapKgS == null ? 40 : st.fuelCapKgS).toFixed(1);
      dial.gt = Math.max(0, st.gtPowerMW + n("gt", 0.6, 2)); D.gt = f0(cl(dial.gt, 0, 999));
      dial.ext = st.exhaustTempC + n("ext", 0.4, 3); D.ext = f0(cl(dial.ext, 0, 999)); Mm.ext = cl(dial.ext / 800, 0, 1);
      dial.pr = Math.max(1, (st.pressureRatio || 1) + n("pr", 0.08, 3)); D.pr = dial.pr.toFixed(1); Mm.pr = cl(dial.pr / 30, 0, 1);
      var etaPct = cl((st.ccEtaNet || 0) * 100, 0, 70); D.eta = etaPct.toFixed(1); Mm.eta = etaPct / 70;
      D.totMW = f0(cl(st.grossMW || 0, 0, 999));
      D.idp = cl(st.inletDpKPa || 0, 0, 99.9).toFixed(1);
      D.at = (st.ambTempC == null ? 15 : st.ambTempC).toFixed(1);
      var igvPct = cl((st.igvFrac || 0) * 100, 0, 100); D.igvp = f0(igvPct); rec.igvp = igvPct;
      D.cdp = ((st.compressorExitKPa || 101.3) / 1000).toFixed(2); D.cdt = f0(cl(st.compressorExitC || 15, 0, 999));
      D.qin = f0(cl(st.fuelInputMW || 0, 0, 9999)); D.tit = f0(cl(st.titC || 15, 0, 2500));
      D.rpm = f0(cl(st.speedRpm || 0, 0, 9999)); D.exf = f0(cl(st.exhaustFlowKgS || 0, 0, 9999));
      P.flm = !!st.ignited;
      V.fgIso = v("fgIso"); V.fgVent = v("fgVent"); V.fgStop = { pos: st.fuelValveOpen ? 1 : 0 }; V.fcv = { pos: cl((sim.fuelCmdKgS || st.fuelFlowKgS || 0) / 40, 0, 1) }; V.igv = { pos: cl(st.igvFrac || 0, 0, 1) };

      [["hp", st.hpSteamFlowKgS], ["ip", st.ipSteamFlowKgS], ["lp", st.lpSteamFlowKgS]].forEach(function (r) {
        var id = r[0], f = Math.max(0, (r[1] || 0) * 3.6);
        dial[id + "f"] = fl(f, 0.006, id + "f"); D[id + "f"] = f0(cl(dial[id + "f"], 0, 9999));
        V[id + "SV"] = v(id + "SV"); V[id + "BP"] = { pos: f > 1 ? cl(st.stTripped ? 1 : 1 - F(id + "SV"), 0, 1) : 0 };
      });
      V.hpBypW = v("hpBypW"); V.stDrn = v("stDrn");
      V.stByp = { pos: cl(st.stBypFrac != null ? st.stBypFrac : V.hpBP.pos, 0, 1) };
      dial.st = Math.max(0, st.stPowerMW + n("st", 0.4, 2)); D.st = f0(cl(dial.st, 0, 999));
      D.hpp = Math.max(0, st.hpSteamPressureMPa || 0).toFixed(1); D.hrsgMW = f0(cl(st.hrsgRecoveredMW || 0, 0, 999));
      D.hplv = f0(cl(st.hpLevelMm || 0, -999, 999)); D.stmt = f0(cl(st.stMetalC || 25, 0, 999)); D.strpm = f0(cl(st.stRpm || 0, 0, 9999));
      var cwf = 22500 * (st.cwEffFrac == null ? 1 : st.cwEffFrac);
      dial.cwf = fl(cwf, 0.004, "cwf"); D.cwf = f0(cl(dial.cwf, 0, 99999));
      dial.cp = Math.max(0, st.condPressureKPa + n("cp", 0.05, 4)); D.cp = dial.cp.toFixed(1);
      dial.cwt = (st.cwTempC == null ? 20 : st.cwTempC) + n("cwt", 0.05, 6); D.cwt = f0(cl(dial.cwt, 0, 99));
      for (k = 0; k < 2; k++) { V["cwD" + (k + 1)] = v("cwD" + (k + 1)); S["cwp" + k] = { on: (st.cwFlowFrac == null ? 1 : st.cwFlowFrac) > 0.05 && (st.cwEffFrac == null || st.cwEffFrac > 0.02) && F("cwD" + (k + 1)) > 0.02 }; }

      ind.fgOpen = sim.pvPos("fgIso") > 0.98 && sim.pvPos("fgVent") < 0.05;
      ind.purgeOk = !!st.purgeDone;
      ind.flame = !!st.ignited;
      ind.ignPerm = ind.fgOpen && !!st.purgeDone && !st.gtTripped;
      ind.gtTrip = !!st.gtTripped;
      ind.exhHi = !!st.exhaustLimitActive || (st.exhaustTempC || 0) > 690;
      ind.hpOp = sim.pvPos("hpSV") > 0.95;
      ind.ipOp = sim.pvPos("ipSV") > 0.95;
      ind.lpOp = sim.pvPos("lpSV") > 0.95;
      ind.cwOn = !!(S.cwp0.on || S.cwp1.on);
      ind.vacOk = (st.condPressureKPa || 101) < 15;
      ind.stRun = !st.stTripped && (st.stPowerMW || 0) > 5;
      ind.thAlm = !!(sim._pw && sim._pw.ms && sim._pw.ms.therm);
      PPValves.warmVals(D, sim._pw && sim._pw.ms, n);
      return { d: D, m: Mm, s: S, v: V, p: P, dial: dial, rec: rec, ind: ind };
    }
  };
})();
