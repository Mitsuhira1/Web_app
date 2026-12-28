/* 8号機(N600-16.7/538/538。亜臨界ドラムボイラ・再熱タービン)の配管操作の盤(系統盤の区画)。
 * 案B(上=ワイド高密度ミミック 1264×400 / 下=丸計器4連・紙記録計・弁状態/条件灯・調節計) + 案C統合(主蒸気と循環水を 1 区画に統合し全 2 区画)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C;
  var EN = {
    "主蒸気": "MAIN STEAM", "主蒸気・タービン・循環水": "STEAM / TURB / CW", "主蒸気・循環水": "STEAM / CW",
    "給水": "FEEDWATER", "給水・ボイラ": "FEED / BOILER", "循環水": "CIRC WATER",
    "ドラム": "DRUM", "過熱器": "SUPERHEATER", "主蒸気元弁": "BOILER STOP V",
    "逃がし弁": "RELIEF V", "大気へ": "TO ATM", "加減弁": "CONTROL V", "高圧タービン": "HP TURBINE", "HP バイパス弁": "HP BYPASS V", "再熱器へ": "TO REHEATER",
    "ドラム圧力": "DRUM PRESS", "主蒸気温度": "MS TEMP", "脱気器": "DEAERATOR", "吸込弁": "SUCTION V", "吐出弁": "DISCH V", "タービン駆動": "TURBINE-DRIVEN",
    "電動 (予備)": "MOTOR (STBY)", "高圧給水加熱器": "HP FW HEATER", "給水調節弁": "FEED REG V", "給水元弁": "FEED STOP V", "節炭器": "ECONOMIZER",
    "ドラム水位": "DRUM LEVEL", "取水": "INTAKE", "放水": "OUTFALL", "復水器": "CONDENSER", "復水器圧力": "COND PRESS", "循環水温度": "CW TEMP", "計器": "INSTRUMENTS",
    "高圧": "HP", "中圧": "IP", "低圧": "LP", "発電機": "GENERATOR", "ホットウェル": "HOTWELL", "給水温度": "FW TEMP", "脱気器温度": "DA TEMP",
    "ボイラドラム・過熱器": "DRUM / SUPERHEATER", "タービン・発電機・復水器": "TURB / GEN / COND", "循環水系 CW": "CIRC WATER CW",
    "脱気器・給水ポンプ BFP A〜C": "DA / BFP A-C", "高圧給水加熱器・給水調節弁": "HP HTR / FCV", "節炭器・蒸気ドラム": "ECO / STEAM DRUM",
    "主蒸気・復水器 計器": "MS / COND INST", "主蒸気・復水器 記録計": "MS / COND REC", "弁 状態・運転条件": "VALVES / COND",
    "給水・ボイラ 計器": "FW / DRUM INST", "給水・ドラム 記録計": "FW / DRUM REC", "調節弁・給水状態": "VALVE / FW COND",
    "元弁 A": "STOP V A", "元弁 B": "STOP V B", "CW-1 吐出": "CW-1 DISCH", "CW-2 吐出": "CW-2 DISCH",
    "BFP-A 吐出": "BFP-A DISCH", "BFP-B 吐出": "BFP-B DISCH", "BFP-C 吐出": "BFP-C DISCH",
    "元弁 全開": "STOP OPEN", "ERV 閉": "ERV SHUT", "CW 通水": "CW FLOW", "真空 正常": "VAC OK", "TG 運転": "TG RUN", "バイパス 開": "BYP OPEN",
    "BFP 運転": "BFP RUN", "給水 自動": "FW AUTO", "水位 正常": "LVL OK",
    "回転数": "SPEED", "圧力": "PRESS", "主蒸気圧力": "MS PRESS", "再熱蒸気温度": "RH TEMP", "ボイラ・再熱監視": "BOILER / RH MON",
    "暖管バイパス": "WARMUP BYP", "ドレン弁": "DRAIN V", "ミニマムフロー": "MIN FLOW"
  };
  if (window.PPPipeLang) PPPipeLang();
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  // ---------- 盤 1: 主蒸気・タービン・循環水 (41-21 案C統合) ----------
  function pSteamCw(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("ボイラドラム・過熱器", 12, 6, "sec"); tag("タービン・発電機・復水器", 448, 6, "sec"); tag("循環水系 CW", 926, 6, "sec");

    // 左: 蒸気ドラム + ERV 1/2 + 過熱器 SH + 主蒸気元弁 A/B + 加減弁 + HP バイパス
    m.drum(24, 128, 166, 46); tag("ドラム", 107, 142, "eq ca");
    note("ドラム圧力", 24, 180); dig("dp", "MPa", 24, 194, 82, 3, 1);
    note("ドラム水位", 112, 180); dig("dl", "mm", 112, 194, 78, 4);
    m.strip("dl", 24, 222, 166, "-300", "+300", "mm", 0.85, 0.15);
    [72, 142].forEach(function (x, k) {
      p([[x, 128], [x, 66]], C.steam, 5); m.arrow(x, 58, "u", C.steam);
      m.valve("erv" + (k + 1), x, 96, "v", false, 8); tag("ERV-" + (k + 1), x + 14, 86);
    });
    tag("大気へ", 107, 36, "ca");
    // 左下のボイラ・再熱監視枠(空きスペース活用・実測値表示)
    m.raw('<rect x="22" y="262" width="322" height="122" fill="none" stroke="#767a70" stroke-width="1.4" stroke-dasharray="6 4"/>');
    tag("ボイラ・再熱監視", 34, 268);
    note("主蒸気圧力", 34, 292); dig("msp", "MPa", 34, 305, 86, 3, 1);
    note("再熱蒸気温度", 130, 292); dig("rht", "℃", 130, 305, 86, 3);
    note("脱気器温度", 238, 292); dig("datC", "℃", 238, 305, 82, 3);

    PPValves.warmDraw(m, [[34, 338], [130, 338], [238, 338]]);   // 主蒸気管の暖管の監視
    p([[190, 152], [238, 152]], C.steam, 7);
    m.box(238, 122, 76, 60, null, 2.2);
    m.raw('<path d="M248 134 H304 L248 152 H304 L248 170 H304" fill="none" stroke="#c0392b" stroke-width="1.4" opacity=".55"/>');
    tag("過熱器", 276, 188, "ca");
    p([[314, 152], [344, 152], [344, 102], [344, 214]], C.steam, 7);
    [102, 214].forEach(function (y, k) {
      p([[344, y], [546, y]], C.steam, 6, false, [[0, 0.45]]);
      m.valve("bsv" + (k + 1), 388, y, "h", false, 8); tag("主蒸気元弁", 388, y - 26, "ca"); tag(k ? "B" : "A", 362, y + 12);
      m.valve("cv" + k, 496, y, "h", true, 8); tag("加減弁", 496, y - 40, "ca");
    });
    // 主蒸気 暖管バイパス弁 & ドレン弁
    p([[344, 214], [344, 246], [428, 246], [428, 214]], C.steam, 3);
    m.valve("bsvByp", 388, 246, "h", false, 7); tag("暖管バイパス", 388, 258, "ca");
    p([[428, 102], [428, 48], [380, 48]], C.steam, 3); m.arrow(372, 48, "l", C.steam);
    m.valve("bsvDrn", 404, 48, "h", false, 7); tag("ドレン弁", 404, 20, "ca"); tag("復水器へ", 362, 42, "ra");
    p([[546, 102], [546, 214]], C.steam, 7); p([[546, 146], [588, 146]], C.steam, 7);
    // HP バイパス(継ぎ目線 x=436 の右側へ 4px 余白を確保)
    p([[460, 214], [460, 330], [526, 330]], C.steam, 5, false, [[1, 0.5]]);
    m.arrow(534, 330, "r", C.steam); tag("再熱器へ", 540, 322);
    m.valve("hpb", 460, 282, "v", true, 8); tag("HP バイパス弁", 478, 266);
    dig("bpf", "t/h", 478, 286, 80, 4);

    // 中: 高圧・中圧・低圧タービン + 発電機 + 復水器
    m.raw('<path d="M578 146 H888" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M588 128 L644 114 V178 L588 164 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("高圧", 616, 139, "ca");
    m.raw('<path d="M658 124 L718 108 V184 L658 168 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("中圧", 688, 139, "ca");
    m.raw('<path d="M732 118 L814 94 V198 L732 174 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("低圧", 772, 139, "ca");
    m.box(828, 114, 72, 64, null, 2.2); tag("発電機", 864, 122, "ca"); dig("mw", "MW", 832, 148, 64, 3);
    note("主蒸気", 590, 42); dig("mf", "t/h", 590, 56, 86, 4);
    note("主蒸気温度", 686, 42); dig("mt", "℃", 686, 56, 78, 3);
    note("回転数", 774, 42); dig("rpm", "rpm", 774, 56, 84, 4);
    p([[772, 188], [772, 250]], C.steam, 14);
    m.box(620, 250, 256, 86, null, 2.5);
    tag("復水器", 632, 256, "eq"); note("圧力", 740, 266); dig("cp", "kPa", 740, 280, 84, 3, 1);
    m.box(686, 336, 124, 24, "#c8c5b5", 2); note("ホットウェル", 748, 342, "ca");

    // 右: 循環水系(取水縦管を左寄りの x=1170 に移し露語「ВОДОЗАБ.」のかぶりを解消)
    p([[1240, 224], [1170, 224]], C.cw, 8, false, [[0, 0.4]]); m.arrow(1248, 224, "l", C.cw); tag("取水", 1252, 198, "ra");
    p([[1170, 166], [1170, 284]], C.cw, 8);
    [166, 284].forEach(function (y, k) {
      p([[1170, y], [932, y]], C.cw, 7, false, [[0, 0.14]]);
      m.pump(1106, y, 14, "l"); tag("CWP-" + (k + 1), 1088, y + 20); m.lamp("cwp" + k, 1134, y + 22);
      m.check(1052, y, "l");
      m.valve("cwD" + (k + 1), 994, y, "h", false, 9); tag("吐出弁", 994, y - 28, "ca");
    });
    p([[932, 166], [932, 284]], C.cw, 9); p([[932, 272], [876, 272]], C.cw, 9, false, [[0, 0.5]]);
    p([[876, 314], [932, 314], [932, 366], [1234, 366]], C.cw, 8, false, [[2, 0.55]]);
    m.arrow(1244, 366, "r", C.cw); tag("放水", 1244, 376, "ra");
    note("循環水", 940, 324); dig("cwf", "t/h", 1004, 320, 90, 5);
    note("循環水温度", 1102, 324); dig("cwt", "℃", 1168, 320, 66, 3);
  }

  // ---------- 盤 2: 給水・ボイラ (42-21) ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig, PY = [108, 206, 304];
    tag("脱気器・給水ポンプ BFP A〜C", 12, 6, "sec"); tag("高圧給水加熱器・給水調節弁", 528, 6, "sec"); tag("節炭器・蒸気ドラム", 834, 6, "sec");

    m.drum(20, 38, 188, 36); tag("脱気器", 34, 46, "eq"); dig("datC", "℃", 124, 44, 66, 3);
    p([[100, 74], [100, 304]], C.feed, 7);
    // BFP ミニマムフロー再循環ライン(脱気器へ戻り)
    p([[326, 304], [326, 366], [42, 366], [42, 74]], C.feed, 3);
    m.valve("mfv", 236, 366, "h", false, 7); tag("ミニマムフロー", 236, 378, "ca");
    PY.forEach(function (y, k) {
      p([[100, y], [534, y]], C.feed, 6, false, [[0, 0.14], [0, 0.9]]);
      m.valve("bfpS" + (k + 1), 162, y, "h", false, 8); tag("吸込弁", 162, y - 26, "ca");
      m.pump(236, y, 13, "r"); tag("BFP-" + "ABC"[k], 220, y + 18); m.lamp("bfp" + k, 266, y + 20);
      tag(k < 2 ? "タービン駆動" : "電動 (予備)", 236, y - 34, "ca");
      m.check(296, y, "r");
      m.valve("bfpD" + (k + 1), 354, y, "h", false, 8); tag("吐出弁", 354, y - 26, "ca");
      dig("bp" + k, "t/h", 400, y - 33, 84, 4); m.strip("bp" + k, 400, y + 8, 84, "0", "1600", "t/h");
    });
    p([[534, PY[0]], [534, PY[2]]], C.feed, 8);
    p([[534, 206], [954, 206]], C.feed, 8, false, [[0, 0.45]]);
    // 高所のベント弁 (水張りの空気抜き) と、管内の水位
    p([[534, 108], [534, 50]], C.feed, 3); m.arrow(534, 42, "u", C.feed); tag("大気へ", 546, 36); m.valve("fwVent", 534, 76, "v", false, 7); tag("ベント弁", 520, 58, "ra");
    note("管内水位", 366, 24); dig("fill", "%", 366, 37, 76, 3);
    // 高圧給水加熱器の上下に給水温度・給水流量をバランス配置
    note("給水温度", 574, 74); dig("ftC", "℃", 574, 88, 92, 3);
    m.box(568, 174, 114, 64, null, 2.2);
    m.raw('<path d="M582 188 H668 L582 206 H668 L582 224 H668" fill="none" stroke="#c0392b" stroke-width="1.4" opacity=".5"/>');
    tag("高圧給水加熱器", 625, 244, "ca");
    m.valve("fcv", 748, 206, "h", true, 9); tag("給水調節弁", 748, 162, "ca");
    m.valve("fwStop", 876, 206, "h", false, 9); tag("給水元弁", 876, 176, "ca");
    note("給水", 574, 286); dig("fwt", "t/h", 574, 300, 92, 4); m.strip("fwt", 676, 302, 128, "0", "2400", "t/h");

    // 節炭器 → 蒸気ドラム(ドラム水位・ドラム圧力のバー計をそれぞれ独立配置)
    m.box(954, 176, 126, 60, null, 2.2);
    m.raw('<path d="M968 190 H1066 L968 206 H1066 L968 222 H1066" fill="none" stroke="#7f9f1f" stroke-width="1.5" opacity=".6"/>');
    tag("節炭器", 1017, 242, "ca");
    p([[1080, 206], [1148, 206], [1148, 134]], C.feed, 8, false, [[1, 0.5]]);
    m.drum(1042, 80, 200, 54); tag("ドラム", 1142, 94, "eq ca");
    note("ドラム水位", 1044, 268); dig("dl", "mm", 1044, 282, 92, 4);
    m.strip("dl", 1044, 312, 92, "-300", "+300", "mm", 0.85, 0.15);
    note("ドラム圧力", 1152, 268); dig("dp", "MPa", 1152, 282, 88, 3, 1);
    m.strip("dp", 1152, 312, 88, "0", "25", "MPa", 0.82);
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  var DT = function (max, major) { return { max: max, major: major, minor: 5, div: max >= 4000 ? 1000 : 1, unit: "t/h" }; };
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "dwin num",
    legend: [["steam", "蒸気"], ["feed", "給水"], ["cw", "循環水"]],
    pages: [
      { name: "主蒸気・タービン・循環水", short: "主蒸気・循環水", plate: "41-21", grp: "T", dialTitle: "主蒸気・復水器 計器", build: pSteamCw, ma: ["load", "hpbsp"], seams: [436, 914],
        dials: [
          ["mf", "主蒸気", DT(2400, 400), "t/h", 4],
          ["dp", "ドラム圧力", { max: 25, major: 5, minor: 5, div: 1, unit: "MPa" }, "MPa", 3, 1],
          ["mt", "主蒸気温度", { max: 600, major: 100, minor: 5, div: 1, unit: "℃" }, "℃", 3],
          ["cp", "復水器圧力", { max: 20, major: 5, minor: 5, div: 1, unit: "kPa" }, "kPa", 3, 1]
        ],
        rec: { title: "主蒸気・復水器 記録計", plate: "41-29", series: [
          ["mf", "主蒸気", 0, 2400, "#b8321f", "t/h"], ["dp", "ドラム圧力", 0, 25, "#27407e", "MPa"],
          ["mt", "主蒸気温度", 0, 600, "#2f7a3e", "℃"], ["cp", "復水器圧力", 0, 20, "#8a5a14", "kPa"]
        ] },
        valves: [["bsv1", "元弁 A"], ["bsv2", "元弁 B"], ["bsvByp", "暖管バイパス"], ["bsvDrn", "ドレン弁"], ["cwD1", "CW-1 吐出"], ["cwD2", "CW-2 吐出"]],
        lamps: [["bsvAll", "元弁 全開", "rd"], ["ervShut", "ERV 閉", "gn"], ["cwOn", "CW 通水", "rd"], ["vacOk", "真空 正常", "gn"], ["tgRun", "TG 運転", "rd"], ["bypOp", "バイパス 開", "rd"], ["thAlm", "熱応力 警報", "rd"]],
        rightTitle: "弁 状態・運転条件", rightPlate: "43-21",
        secValves: ["bsv1", "bsv2", "bsvByp", "bsvDrn", "erv1", "erv2", "cwD1", "cwD2"] },
      { name: "給水・ボイラ", short: "給水・ボイラ", plate: "42-21", grp: "T", dialTitle: "給水・ボイラ 計器", build: pFeed, ma: ["fw"], seams: [516, 822],
        dials: [
          ["fwt", "給水", DT(2400, 400), "t/h", 4], ["bp0", "BFP-A", DT(1600, 400), "t/h", 4],
          ["bp1", "BFP-B", DT(1600, 400), "t/h", 4], ["dl", "ドラム水位", { min: -300, max: 300, major: 100, minor: 5, div: 1, unit: "mm" }, "mm", 4]
        ],
        rec: { title: "給水・ドラム 記録計", plate: "42-29", series: [
          ["fwt", "給水", 0, 2400, "#b8321f", "t/h"], ["dl", "ドラム水位", -300, 300, "#27407e", "mm"],
          ["bp0", "BFP-A", 0, 1600, "#2f7a3e", "t/h"], ["bp1", "BFP-B", 0, 1600, "#8a5a14", "t/h"]
        ] },
        valves: [["fwStop", "給水元弁"], ["mfv", "ミニマムフロー"], ["bfpD1", "BFP-A 吐出"], ["bfpD2", "BFP-B 吐出"], ["bfpD3", "BFP-C 吐出"], ["fwVent", "ベント弁"]],
        lamps: [["fwStopOp", "元弁 全開", "rd"], ["bfpRun", "BFP 運転", "rd"], ["fwAuto", "給水 自動", "gn"], ["lvOk", "水位 正常", "gn"]],
        rightTitle: "調節弁・給水状態", rightPlate: "42-25",
        secValves: ["bfpS1", "bfpD1", "bfpS2", "bfpD2", "bfpS3", "bfpD3", "mfv", "fwVent", "fwStop"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, dial = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k;
      var fl = function (x, rel, key) { return x > 0.5 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      var mf = Math.max(0, st.steamFlowKgS * 3.6), bp = Math.max(0, (st.bypassKgS || 0) * 3.6), ev = Math.max(0, (st.ervKgS || 0) * 3.6);
      dial.mf = fl(mf, 0.005, "mf"); dial.ev = fl(ev, 0.01, "ev"); dial.dp = Math.max(0, st.drumPressureMPa + n("dp", 0.01, 3)); dial.mt = st.mainSteamTempC + n("mt", 0.3, 4);
      D.mf = f0(cl(dial.mf, 0, 9999)); D.bpf = f0(cl(fl(bp, 0.01, "bp"), 0, 9999)); D.dp = dial.dp.toFixed(1); Mm.dp = cl(dial.dp / 25, 0, 1); D.mt = f0(cl(dial.mt, 0, 999));
      D.msp = Math.max(0, st.mainSteamPressureMPa != null ? st.mainSteamPressureMPa : Math.max(0, dial.dp - 1.4)).toFixed(1);
      D.rht = f0(cl(st.reheatSteamTempC != null ? st.reheatSteamTempC : dial.mt, 0, 999));
      D.mw = f0(cl(st.grossMW || 0, 0, 999)); D.rpm = f0(cl(st.speedRpm || 0, 0, 9999));
      V.bsv1 = v("bsv1"); V.bsv2 = v("bsv2"); V.bsvByp = v("bsvByp"); V.bsvDrn = v("bsvDrn"); V.mfv = v("mfv");
      V.erv1 = st.drumPressureMPa > 19.6 ? { pos: 1 } : v("erv1"); V.erv2 = st.drumPressureMPa > 19.6 ? { pos: 1 } : v("erv2");
      V.cv0 = V.cv1 = { pos: st.turbineTripped ? 0 : cl(st.govValve || 0, 0, 1) }; V.hpb = { pos: cl(bp / 576, 0, 1) };
      dial.dl = cl((st.drumLevelIndicatedMm || 0) + n("dl", 3, 4), -300, 300); D.dl = f0(dial.dl); Mm.dl = cl((dial.dl + 300) / 600, 0, 1);

      var fwt = Math.max(0, st.feedFlowKgS * 3.6), run = st.bfpRun || [true, true], e = [], es = 0;
      for (k = 0; k < 3; k++) {
        var on = k < 2 ? !!run[k] : !!st.mdbfpRunning;
        e[k] = (window.PPDrive ? (k < 2 ? PPDrive.f(sim.bfpCmd, k) * (sim.bfpCo ? sim.bfpCo[k] : 1) : PPDrive.f(sim, "mdbfpRunning")) : +on) * F("bfpS" + (k + 1)) * F("bfpD" + (k + 1)) * (k < 2 ? 330 : 160); es += e[k];
        V["bfpS" + (k + 1)] = v("bfpS" + (k + 1)); V["bfpD" + (k + 1)] = v("bfpD" + (k + 1));
      }
      for (k = 0; k < 3; k++) {
        var share = es > 0 ? fwt * e[k] / es : 0;
        dial["bp" + k] = fl(share, 0.008, "bp" + k); D["bp" + k] = f0(cl(dial["bp" + k], 0, 9999)); Mm["bp" + k] = cl(dial["bp" + k] / 1600, 0, 1);
        S["bfp" + k] = { on: share > 0.5 };
      }
      dial.fwt = fl(fwt, 0.006, "fwt"); D.fwt = f0(cl(dial.fwt, 0, 9999)); Mm.fwt = cl(dial.fwt / 2400, 0, 1);
      D.ftC = f0(cl(st.feedTempC || 0, 0, 400)); D.datC = f0(cl(st.deaeratorTempC || 0, 0, 300));
      V.fcv = { pos: cl(st.feedValve || 0, 0, 1) }; V.fwStop = v("fwStop");

      var cwf = 72000 * (st.cwEffFrac == null ? 1 : st.cwEffFrac);
      dial.cwf = fl(cwf, 0.004, "cwf"); D.cwf = f0(cl(dial.cwf, 0, 99999)); dial.cp = Math.max(0, st.condPressureKPa + n("cp", 0.05, 4)); D.cp = dial.cp.toFixed(1);
      dial.cwt = st.cwTempC + n("cwt", 0.05, 6); D.cwt = f0(cl(dial.cwt, 0, 99));
      for (k = 0; k < 2; k++) { V["cwD" + (k + 1)] = v("cwD" + (k + 1)); S["cwp" + k] = { on: (st.cwFlowFrac || 0) > 0.05 && F("cwD" + (k + 1)) > 0.02 }; }

      ind.bsvAll = sim.pvPos("bsv1") > 0.98 && sim.pvPos("bsv2") > 0.98;
      ind.ervShut = V.erv1.pos < 0.05 && V.erv2.pos < 0.05;
      ind.cwOn = !!(S.cwp0.on || S.cwp1.on);
      ind.vacOk = st.condPressureKPa < 15;
      ind.tgRun = !st.turbineTripped && (st.speedRpm || 0) > 1500;
      ind.bypOp = bp > 10;
      ind.fwStopOp = sim.pvPos("fwStop") > 0.98;
      ind.bfpRun = fwt > 5;
      ind.fwAuto = st.feedAuto !== false;
      ind.lvOk = Math.abs(st.drumLevelIndicatedMm || 0) < 120;
      ind.thAlm = !!(sim._pw && sim._pw.ms && sim._pw.ms.therm);
      PPValves.warmVals(D, sim._pw && sim._pw.ms, n);
      V.fwVent = v("fwVent"); D.fill = String(Math.round(100 * (1 - (sim._fill ? sim._fill.a : 0))));
      return { d: D, m: Mm, s: S, v: V, dial: dial, ind: ind };
    }
  };
})();
