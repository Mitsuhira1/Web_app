/* 1号機(RBMK-1000)の配管操作のタブ。2026-12-07 ユーザーが採用した案C(tools/power_sim_sample の見本)を本番にした物。
 * - 盤の配管の図(js/mimic.js)の弁の四角を押すと「ピッ」と鳴り、弁が動き出す(電動の仕切弁は決まった時間をかけて全開 ⇔ 全閉。rbmk-bop.js)。
 *   動いている間は行き先の色が点滅、全開=赤、全閉=緑、途中で止まっていると赤が点滅(css/mimic.css)。動いている途中でもう一度押すと逆へ動く。
 * - 調節弁(駆動部の傘が付いた四角)は、右の「開」「閉」を押している間だけ動く(全開 ⇔ 全閉 30 秒)。押すと自動制御は手動に替わる。
 * - 流量は右の丸い計器(js/dial.js。針は慣性で動く)と 7 セグで出す。
 * 盤は 4 枚(主循環・主蒸気・タービン・復水・給水・ECCS・停止時冷却)。上のボタンで替える。
 * 操作は app.js の doAct(RbmkAct)を通るので、マルチプレイ・操作の記録にもそのまま入る。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 940, H = 644, F = 5800, C = PPMimic.C;
  var EN = {
    "主循環": "MAIN CIRCULATION", "主蒸気・タービン": "STEAM / TURBINE", "復水・給水": "CONDENSATE / FEED", "ECCS・停止時冷却": "ECCS / SHUTDOWN COOLING",
    "タービンへ": "TO TURBINE", "給水から": "FROM FEED", "ECCS から": "FROM ECCS", "分離器から": "FROM SEPARATORS", "主蒸気隔離弁": "MSIV",
    "ダンプ弁": "DUMP V", "加減弁": "CV", "蒸気流量": "STEAM FLOW", "高圧": "HP", "低圧": "LP", "発電機へ": "TO GENERATOR", "復水器": "CONDENSER",
    "真空破壊弁": "VACUUM BREAKER", "ホットウェル": "HOTWELL", "復水ポンプへ": "TO COND PUMPS", "取水": "INTAKE", "放水": "OUTFALL",
    "ホットウェルから": "FROM HOTWELL", "復水流量": "COND FLOW", "導電率": "CONDUCTIVITY", "水位調整弁": "LEVEL V", "加熱蒸気": "HEATING STEAM",
    "脱気器": "DEAERATOR", "分離器へ": "TO SEPARATORS", "給水流量": "FEED FLOW", "タンク A": "TANK A", "タンク B": "TANK B", "補給弁": "MAKEUP V",
    "ホットウェルへ": "TO HOTWELL", "ECCS 水源": "ECCS SUPPLY", "注入弁": "INJ VALVE", "注入流量": "INJ FLOW", "RGK へ": "TO RGK", "RGK から": "FROM RGK",
    "ディーゼル": "DIESEL", "熱交換器": "HX", "流量": "FLOW", "調節弁": "CONTROL VALVES", "自動": "AUTO", "手動": "MAN", "開": "OPEN", "閉": "CLOSE",
    "給水調節弁": "FEED REG V", "加熱蒸気弁": "HEATING STM V", "ループ 1": "LOOP 1", "ループ 2": "LOOP 2", "給水": "FEED", "蒸気": "STEAM",
    "主蒸気": "MAIN STEAM", "ダンプ": "DUMP", "真空": "VACUUM", "循環水": "CIRC WATER", "脱気器 水位": "DA LEVEL", "補給": "MAKEUP",
    "ECCS 注入": "ECCS INJ", "停止時冷却 1": "SDC 1", "停止時冷却 2": "SDC 2", "ECCS 注入弁": "ECCS INJ V", "気水混合": "STEAM-WATER", "冷却材": "COOLANT",
    "復水": "CONDENSATE", "運転": "RUN", "停止": "STOP", "回転数": "SPEED",
    "ダンプ圧力設定": "DUMP P SET", "下げ": "LOWER", "上げ": "RAISE",
    "オーバーフロー弁": "OVERFLOW V", "タンクへ": "TO TANK", "ベント弁": "VENT V", "給水隔離弁": "FEED ISOL V", "大気へ": "TO ATMOS",
    "炉ドレン設定": "DRAIN LVL SET", "復水器 水位設定": "HOTWELL LVL SET", "脱気器 水位設定": "DA LVL SET", "脱気器 圧力設定": "DA PRESS SET"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  // ---------- 盤 1: 主循環 ----------
  function pMcc(m) {
    var p = m.pipe, hop = m.hop, tag = m.tag, dig = m.dig;
    var DR = [40, 250, 520, 730], MX = [60, 130, 200, 270, 600, 670, 740, 810];
    p([[DR[0] + 65, 103], [DR[0] + 65, 22], [920, 22]], C.steam, 7, false, [[1, 0.45]]); m.arrow(930, 22, "r", C.steam); tag("タービンへ", 846, 30);
    DR.slice(1).forEach(function (x) { p([[x + 65, 103], [x + 65, 22]], C.steam, 7); });
    p([[14, 140], [DR[3] + 14, 140]], C.feed, 5, false, [[0, 0.3]]); m.arrow(14, 140, "r", C.feed); tag("給水から", 6, 148);
    DR.forEach(function (x) { p([[x + 14, 140], [x + 14, 103]], C.feed, 5); });
    // 上昇管(炉心 → 分離器)
    p([[420, 520], [420, 176], [DR[0] + 110, 176], [DR[0] + 110, 103]], C.mix, 6, false, [[0, 0.5], [1, 0.5]]);
    p([[DR[1] + 110, 176], [DR[1] + 110, 103]], C.mix, 6);
    p([[520, 520], [520, 176], [DR[3] + 110, 176], [DR[3] + 110, 103]], C.mix, 6, false, [[0, 0.5], [1, 0.5]]);
    p([[DR[2] + 110, 176], [DR[2] + 110, 103]], C.mix, 6);
    DR.forEach(function (x) { hop(x + 110, 140, "v", 6); });
    // 降水管 → 吸込み母管
    DR.forEach(function (x) { p([[x + 50, 103], [x + 50, 210]], C.cool, 6, true, [[0, 0.86]]); hop(x + 50, 140, "v", 6); hop(x + 50, 176, "v", 6); });
    p([[MX[0], 210], [DR[1] + 50, 210]], C.cool, 8); p([[DR[2] + 50, 210], [MX[7], 210]], C.cool, 8);
    tag("ループ 1", 158, 188); tag("ループ 2", 682, 188);
    MX.forEach(function (x, k) {
      p([[x, 210], [x, 410]], C.cool, 6);
      m.valve("sv" + k, x, 232, "v"); m.pump(x, 268, 12, "d"); tag("MCP-" + (k + 1), x + 15, 249); m.lamp("mcp" + k, x + 15, 266);
      m.check(x, 300, "v"); m.valve("dv" + k, x, 326, "v");
      dig("mf" + k, "", x + 4, 340, 58, 5); m.strip("mf" + k, x + 4, 368, 58, "0", "15", "×10³");
    });
    p([[MX[0], 410], [MX[3], 410]], C.cool, 8); p([[MX[4], 410], [MX[7], 410]], C.cool, 8);
    p([[165, 410], [165, 452]], C.cool, 6, false, [[0, 0.75]]); m.check(165, 430, "v");
    p([[705, 410], [705, 452]], C.cool, 6, false, [[0, 0.75]]); m.check(705, 430, "v");
    // RGK → 炉心(下部水連絡管)
    p([[340, 463], [380, 463], [380, 590], [400, 590]], C.cool, 6, false, [[1, 0.6]]);
    p([[600, 463], [560, 463], [560, 590], [540, 590]], C.cool, 6, false, [[1, 0.6]]);
    m.box(50, 452, 290, 22, null, 2); tag("RGK ×22", 168, 456, "eq");
    m.box(600, 452, 290, 22, null, 2); tag("RGK ×22", 718, 456, "eq");
    // ECCS → RGK
    p([[14, 500], [880, 500], [880, 474]], C.eccs, 5, true, [[0, 0.1]]); m.arrow(14, 500, "r", C.eccs); tag("ECCS から", 6, 512);
    p([[60, 500], [60, 474]], C.eccs, 5, true); m.check(60, 486, "u"); m.check(880, 488, "u");
    m.valve("einj", 36, 500, "h");
    [380, 420, 520, 560].forEach(function (x) { hop(x, 500, "h", 5); });
    // 炉心
    m.box(400, 520, 140, 110, null, 2.5); var g = '<g stroke="' + m.INK + '" stroke-width=".8" stroke-opacity=".5">';
    for (var x = 410; x < 535; x += 9.5) g += '<path d="M' + x.toFixed(1) + ' 556 V622"/>';
    m.raw(g + "</g>"); tag("R-401", 448, 526, "eq"); dig("mwt", "MWt", 418, 552, 104, 4);
    // 分離器
    DR.forEach(function (x, k) { m.drum(x, 86, 130, 34); tag("DS-" + (k + 1), x + 46, 96, "eq"); dig("pi" + k, "MPa", x - 6, 50, 66, 3, 2); dig("li" + k, "mm", x + 72, 50, 62, 3); });
  }
  // ---------- 盤 2: 主蒸気・タービン ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    p([[14, 60], [640, 60], [640, 200]], C.steam, 8, false, [[0, 0.06], [0, 0.62]]); m.arrow(14, 60, "r", C.steam); tag("分離器から", 6, 70);
    tag("主蒸気", 104, 6); dig("stm", "t/h", 104, 22, 84, 4);
    m.valve("msiv", 230, 60, "h"); tag("主蒸気隔離弁", 196, 76);
    p([[320, 60], [320, 330]], C.steam, 6, false, [[0, 0.75]]); m.valve("dump", 320, 180, "v", true); tag("ダンプ弁", 332, 160); dig("dumpf", "t/h", 332, 176, 78, 4);
    m.valve("tcv", 640, 110, "v", true); tag("加減弁", 652, 112); tag("蒸気流量", 700, 86); dig("tf", "t/h", 700, 102, 84, 4);
    p([[690, 200], [690, 140], [760, 140], [760, 200]], C.steam, 7);
    p([[810, 270], [810, 340]], C.steam, 16);
    m.raw('<path d="M600 220 H930" stroke="' + m.INK + '" stroke-width="2.5"/>'); m.arrow(938, 220, "r", m.INK); tag("発電機へ", 932, 228, "ra");
    m.raw('<path d="M620 190 L700 170 V270 L620 250 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M740 180 L880 140 V300 L740 260 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 644, 212); tag("低圧", 790, 212); dig("rpm", "rpm", 604, 284, 84, 4);
    // 復水器
    p([[500, 290], [500, 330]], m.INK, 3); m.arrow(500, 284, "d", m.INK); m.valve("vb", 500, 306, "v"); tag("真空破壊弁", 512, 288);
    m.box(300, 330, 600, 80, null, 2.5); tag("復水器", 310, 336, "eq"); dig("vac", "kPa", 420, 362, 80, 3, 1);
    m.box(520, 410, 200, 36, "#c8c5b5", 2); dig("hw", "mm", 560, 417, 70, 3); tag("ホットウェル", 420, 420);
    p([[720, 428], [790, 428], [790, 470]], C.cond, 5, false, [[0, 0.5]]); m.arrow(790, 478, "d", C.cond); m.valve("hwovf", 756, 428, "h", true); tag("オーバーフロー弁", 802, 436); tag("タンクへ", 802, 466);
    p([[700, 446], [700, 600]], C.cond, 6, false, [[0, 0.5]]); m.arrow(700, 608, "d", C.cond); tag("復水ポンプへ", 712, 594);
    // 循環水
    p([[14, 570], [260, 570]], C.cw, 7, false, [[0, 0.3]]); m.arrow(14, 570, "r", C.cw); tag("取水", 6, 580);
    [120, 260].forEach(function (x, k) { p([[x, 570], [x, 372]], C.cw, 7); m.pump(x, 500, 12, "u"); tag("CW-" + (k + 1), x + 15, 482); m.lamp("cw" + k, x + 15, 500); dig("cwf" + k, "m³/h", x + 15, 520, 84, 5); });
    p([[120, 372], [300, 372]], C.cw, 7, false, [[0, 0.7]]);
    p([[900, 390], [924, 390], [924, 600]], C.cw, 7, false, [[1, 0.5]]); m.arrow(924, 608, "d", C.cw); tag("放水", 914, 600, "ra");
  }
  // ---------- 盤 3: 復水・給水 ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig, FX = [120, 260, 400, 540, 680];
    p([[14, 50], [280, 50]], C.cond, 6, false, [[0, 0.3]]); m.arrow(14, 50, "r", C.cond); tag("ホットウェルから", 6, 60);
    [120, 200, 280].forEach(function (x, k) { p([[x, 50], [x, 150]], C.cond, 6); m.pump(x, 100, 12, "d"); tag("CP-" + (k + 1), x + 15, 82); m.lamp("cp" + k, x + 15, 100); });
    p([[120, 150], [560, 150]], C.cond, 6, false, [[0, 0.75]]); tag("復水流量", 306, 158); dig("cpf", "t/h", 306, 174, 84, 4);
    [480, 560].forEach(function (x, k) { p([[x, 150], [x, 272]], C.cond, 6); m.valve("pol" + k, x, 172, "v"); m.box(x - 18, 196, 36, 54, null, 2); tag(k ? "B" : "A", x - 5, 216); });
    p([[480, 272], [720, 272], [720, 300]], C.cond, 6, false, [[0, 0.35]]);
    m.valve("dalv", 640, 272, "h", true); tag("水位調整弁", 604, 238);
    tag("導電率", 600, 180); dig("cond", "µS/cm", 600, 196, 90, 3, 2);
    p([[860, 236], [860, 300]], C.steam, 5); m.arrow(860, 230, "d", C.steam); m.valve("dast", 860, 260, "v", true); tag("加熱蒸気", 852, 224, "ra");
    p([[780, 300], [780, 236]], C.steam, 4); m.arrow(780, 228, "u", C.steam); m.valve("davent", 780, 262, "v", true); tag("ベント弁", 768, 254, "ra");
    p([[700, 320], [620, 320], [620, 372]], C.cond, 5, false, [[0, 0.5]]); m.arrow(620, 380, "d", C.cond); m.valve("daovf", 658, 320, "h", true); tag("オーバーフロー弁", 548, 302); tag("タンクへ", 632, 374);
    m.drum(700, 300, 200, 40); tag("脱気器", 712, 312, "eq"); dig("dal", "m", 804, 309, 64, 3, 2); dig("dap", "MPa", 700, 348, 78, 3, 2);
    // 給水ポンプ
    p([[880, 340], [880, 400]], C.feed, 6, false, [[0, 0.5]]);
    p([[FX[0], 400], [880, 400]], C.feed, 7);
    FX.forEach(function (x, k) {
      p([[x, 400], [x, 548]], C.feed, 6);
      m.valve("fi" + k, x, 422, "v"); m.pump(x, 458, 12, "d"); tag("FWP-" + (k + 1), x + 15, 440); m.lamp("fw" + k, x + 15, 458);
      m.check(x, 488, "v"); m.valve("fo" + k, x, 514, "v");
      dig("ff" + k, "t/h", x + 15, 478, 84, 4); m.strip("ff" + k, x + 15, 506, 84, "0", "4", "×10³ t/h");
    });
    p([[FX[0], 548], [920, 548], [920, 176]], C.feed, 7, false, [[0, 0.9], [1, 0.7]]); m.arrow(920, 168, "u", C.feed); tag("分離器へ", 910, 160, "ra");
    m.valve("fv", 920, 470, "v", true); m.valve("fwiso", 920, 520, "v"); tag("給水隔離弁", 908, 526, "ra"); tag("給水流量", 700, 562); dig("fwt", "t/h", 780, 558, 84, 4);
    // 復水貯蔵タンク → ホットウェル(補給)
    p([[55, 616], [360, 616]], C.cond, 5, false, [[0, 0.75]]); m.arrow(368, 616, "r", C.cond); tag("ホットウェルへ", 376, 609);
    m.box(20, 570, 70, 64, null, 2); tag("タンク A", 24, 574); dig("cstA", "%", 24, 594, 60, 3);
    m.box(100, 570, 70, 64, null, 2); tag("タンク B", 104, 574); dig("cstB", "%", 104, 594, 60, 3);
    m.valve("hw", 260, 616, "h", true); tag("補給弁", 247, 622, "ra"); dig("muf", "t/h", 476, 605, 76, 3);
  }
  // ---------- 盤 4: ECCS・停止時冷却 ----------
  function pEccs(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    p([[14, 520], [260, 520]], C.eccs, 6, false, [[0, 0.25]]); m.arrow(14, 520, "r", C.eccs); tag("ECCS 水源", 6, 530);
    [140, 260].forEach(function (x, k) { p([[x, 520], [x, 360]], C.eccs, 6); m.valve("ei" + k, x, 486, "v"); m.pump(x, 440, 12, "u"); tag("P-" + (k + 1), x + 15, 422); m.lamp("ep" + k, x + 15, 440); m.check(x, 408, "u"); m.valve("eo" + k, x, 382, "v"); });
    p([[140, 360], [400, 360], [400, 100]], C.eccs, 6, false, [[0, 0.9], [1, 0.5]]); m.arrow(400, 92, "u", C.eccs); tag("RGK へ", 412, 90);
    m.valve("einj", 330, 360, "h"); tag("注入弁", 314, 334); dig("einjp", "%", 314, 376, 60, 3);
    tag("注入流量", 290, 286); dig("ef", "t/h", 290, 302, 84, 4);
    m.box(60, 150, 150, 80, "#c8c5b5", 2); tag("DG", 72, 156, "eq"); tag("ディーゼル", 104, 158); dig("dg", "rpm", 72, 186, 90, 4); m.lamp("dg", 170, 192);
    // 停止時冷却
    p([[520, 88], [520, 140], [760, 140]], C.cool, 6, false, [[0, 0.5]]); m.arrow(520, 82, "d", C.cool); tag("RGK から", 532, 76);
    [600, 760].forEach(function (x, k) {
      p([[x, 140], [x, 290]], C.cool, 6); m.valve("si" + k, x, 166, "v"); m.pump(x, 210, 12, "d"); tag("SDC-" + (k + 1), x + 15, 182); m.lamp("sdc" + k, x + 15, 200);
      m.valve("so" + k, x, 264, "v"); dig("sf" + k, "t/h", x + 15, 224, 84, 4);
    });
    p([[600, 290], [860, 290], [860, 440], [520, 440]], C.cool, 6, false, [[1, 0.8], [2, 0.5]]); m.arrow(512, 440, "l", C.cool); tag("分離器へ", 520, 450);
    m.box(820, 330, 80, 56, "#c8c5b5", 2); tag("熱交換器", 836, 350);
  }
  var PAGES = [
    { id: "mcc", name: "主循環", build: pMcc, plate: "31-21",
      dials: [["l1", "ループ 1", { max: 40000, major: 10000, minor: 5, div: 1000, unit: "m³/h" }, "m³/h", 5], ["l2", "ループ 2", { max: 40000, major: 10000, minor: 5, div: 1000, unit: "m³/h" }, "m³/h", 5],
        ["fwt", "給水", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4], ["stm", "蒸気", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4]],
      cv: ["fv", "lvlset", "drset"] },   // 調節弁と、その弁を動かす設定器(分離器の水位設定)
    { id: "steam", name: "主蒸気・タービン", build: pSteam, plate: "51-21",
      dials: [["tf", "主蒸気", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4], ["dumpf", "ダンプ", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
        ["vac", "真空", { max: 100, major: 20, minor: 4, unit: "kPa" }, "kPa", 3, 1], ["cwt", "循環水", { max: 100000, major: 20000, minor: 4, div: 1000, unit: "m³/h" }, "m³/h", 5]],
      cv: ["dumpset", "dump", "hwset"] },
    { id: "feed", name: "復水・給水", build: pFeed, plate: "41-21",
      dials: [["cpf", "復水流量", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4], ["fwt", "給水流量", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
        ["dal", "脱気器 水位", { max: 3.5, major: 0.5, minor: 5, unit: "m", digits: 1 }, "m", 3, 2], ["muf", "補給", { max: 800, major: 200, minor: 4, unit: "t/h" }, "t/h", 3]],
      cv: ["fv", "dalv", "dast", "hw", "davent", "daset", "dapset"] },
    { id: "eccs", name: "ECCS・停止時冷却", build: pEccs, plate: "61-21",
      dials: [["ef", "ECCS 注入", { max: 1000, major: 200, minor: 4, unit: "t/h" }, "t/h", 4], ["dg", "ディーゼル", { max: 2000, major: 500, minor: 5, unit: "rpm" }, "rpm", 4],
        ["sf0", "停止時冷却 1", { max: 600, major: 200, minor: 4, unit: "t/h" }, "t/h", 3], ["sf1", "停止時冷却 2", { max: 600, major: 200, minor: 4, unit: "t/h" }, "t/h", 3]],
      cv: ["eccs"] }
  ];
  // 調節弁の行: [名前, 自動の操作, 手動の操作, 自動の灯, 手動の灯, 押している間の操作, 開度の値]
  var CV = {
    fv: ["給水調節弁", "feed-auto", "feed-man", "fvAuto", "fvMan", "fv", "fvPos"],
    dalv: ["水位調整弁", "da-lv-auto", "da-lv-man", "daLvAuto", "daLvMan", "dalv", "daLv"],
    dast: ["加熱蒸気弁", "da-st-auto", "da-st-man", "daStAuto", "daStMan", "dast", "daSt"],
    hw: ["補給弁", "hw-auto", "hw-man", "hwAuto", "hwMan", "hw", "hwValve"],
    dump: ["ダンプ弁", "dump-auto", "dump-man", "dumpAuto", "dumpMan", "dump", "dumpPos"]
  };
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  // 調節計は横に並べる(ECCS 注入弁は開・閉で端まで動く弁なので、今までの行のまま)
  function cvBank(list) {
    var ma = list.filter(function (k) { return k !== "eccs" || !window.PPSMA; });
    var rest = list.filter(function (k) { return ma.indexOf(k) < 0; });
    return (ma.length && window.PPSMA ? '<div class="ma-bank" style="flex:1 1 auto;min-height:0;justify-content:space-evenly;margin-top:6px' + '">' + ma.map(cvRow).join("") + "</div>" : ma.map(cvRow).join("")) + rest.map(cvRow).join("");
  }
  function hasMa(list) { return !!window.PPSMA && list.some(function (k) { return k !== "eccs"; }); }
  function cvRow(k) {
    if (k === "eccs") return '<div class="pp-cv"><div class="r1"><span class="pn">ECCS 注入弁</span><button data-act="eccs-v-auto" data-o="eccsVauto" aria-label="ECCS 注入弁 自動">自動</button></div>'
      + '<div class="r2"><button data-act="eccs-v-close" data-o="eccsVclose" aria-label="ECCS 注入弁 閉">閉</button><span class="dig" data-cells="3"><span data-v="eccsV">0</span> <span class="unit">%</span></span><button data-act="eccs-v-open" data-o="eccsVopen" aria-label="ECCS 注入弁 開">開</button></div></div>';
    if (window.PPSMA) return '<div class="ma" data-ma="' + (k === "fv" ? "fw" : k) + '"></div>';   // 調節計(js/mastation.js。2026-12-08〜)
    var c = CV[k];
    return '<div class="pp-cv"><div class="r1"><span class="pn">' + esc(c[0]) + '</span><button data-act="' + c[1] + '" data-o="' + c[3] + '" aria-label="' + esc(c[0]) + ' 自動">自動</button><button data-act="' + c[2] + '" data-o="' + c[4] + '" aria-label="' + esc(c[0]) + ' 手動">手動</button></div>'
      + '<div class="r2"><button data-hold="cv-' + c[5] + '-close" aria-label="' + esc(c[0]) + ' 閉">閉</button><span class="dig" data-cells="3"><span data-v="' + c[6] + '">0</span> <span class="unit">%</span></span><button data-hold="cv-' + c[5] + '-open" aria-label="' + esc(c[0]) + ' 開">開</button></div></div>';
  }

  var view = null, wrap = null, inner = null, side = null, M = null, page = 0, N = PPMimic.Noise(), last = null, seq = 0;
  function mount() {
    view = document.getElementById("view-pipe"); if (!view) return;
    view.innerHTML = '<div class="pp-top"><div class="pp-pages">' + PAGES.map(function (P, i) { return '<button data-pp="' + i + '">' + esc(P.name) + "</button>"; }).join("") + "</div>"
      + '<div class="pp-leg">' + [["steam", "蒸気"], ["mix", "気水混合"], ["cool", "冷却材"], ["feed", "給水"], ["cond", "復水"], ["cw", "循環水"], ["eccs", "ECCS"]].map(function (a) { return '<span><i style="background:' + C[a[0]] + '"></i>' + esc(a[1]) + "</span>"; }).join("") + "</div></div>"
      + '<div class="pp-body"><div class="pp-mwrap"><div class="mm op" id="ppMimic"></div></div><div class="pp-side"></div></div>';
    wrap = view.querySelector(".pp-mwrap"); inner = view.querySelector("#ppMimic"); side = view.querySelector(".pp-side");
    view.querySelector(".pp-pages").addEventListener("click", function (e) { var b = e.target.closest("[data-pp]"); if (b) show(+b.dataset.pp); });
    inner.addEventListener("click", tap);
    inner.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(e); } });
    var sp = 0; try { sp = +sessionStorage.getItem("pps-rbmk-pipe") || 0; } catch (e) {}
    show(sp >= 0 && sp < PAGES.length ? sp : 0);
    addEventListener("resize", fit); new MutationObserver(fit).observe(view, { attributes: true, attributeFilter: ["class"] });
  }
  // 弁の読み上げ名(内部の名前 sv0 などでなく、盤の名前で)
  var VTN = { msiv: "主蒸気隔離弁", vb: "真空破壊弁", dump: "主蒸気ダンプ弁", tcv: "タービン加減弁", einj: "ECCS 注入弁", fv: "給水弁", hw: "ホットウェル 補給弁", dalv: "脱気器 水位調整弁", dast: "脱気器 加熱蒸気弁", davent: "脱気器 ベント弁", daovf: "脱気器 オーバーフロー弁", hwovf: "ホットウェル オーバーフロー弁", fwiso: "給水隔離弁" };
  function vtName(id) {
    if (!id) return "";
    var m = /^(sv|dv|fi|fo|si|so|ei|eo|pol)(\d)$/.exec(id);
    if (!m) return VTN[id] || "";
    var n = +m[2] + 1, io = /^(sv|fi|si)$/.test(m[1]) ? " 入口弁" : " 出口弁";
    if (m[1] === "pol") return "脱塩器 " + (n === 1 ? "A" : "B") + " 使用";
    if (m[1] === "sv" || m[1] === "dv") return "主循環ポンプ P-" + n + io;
    if (m[1] === "fi" || m[1] === "fo") return "給水ポンプ " + n + io;
    if (m[1] === "ei" || m[1] === "eo") return "ECCS ポンプ P-" + n + (m[1] === "ei" ? " 吸込弁" : " 吐出弁");
    return "停止時冷却 ループ " + n + io;
  }
  function show(i) {
    page = i; try { sessionStorage.setItem("pps-rbmk-pipe", String(i)); } catch (e) {}
    [].forEach.call(view.querySelectorAll("[data-pp]"), function (b) { b.classList.toggle("on", +b.dataset.pp === i); b.setAttribute("aria-pressed", +b.dataset.pp === i ? "true" : "false"); });
    var P = PAGES[i];
    M = PPMimic(W, H, { seams: [W / 2] }); P.build(M); inner.innerHTML = M.html(); M.bind(inner);
    // U1-01: 操作対象の弁要素に role="button"・tabindex="0"・aria-label を付与しキーボード操作可能にする
    [].forEach.call(inner.querySelectorAll(".vt, [data-vt], [data-key]"), function (el) {
      if (el.tagName === "BUTTON") return;
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      var nm = vtName(el.getAttribute("data-vt")) || el.getAttribute("data-key") || el.getAttribute("title") || (el.textContent || "").trim() || "弁操作";
      if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", nm);
    });
    var ids = [];
    side.innerHTML = '<div class="panel"><div class="pttl"><span class="mp">流量</span> <span class="tagplate">' + P.plate + '</span></div><div class="pp-dials">'
      + P.dials.map(function (d) { var id = "ppD" + (++seq); ids.push([id, d[2]]); d.dom = id;
        return '<div class="pp-dl"><span class="lab">' + esc(d[1]) + '</span><svg id="' + id + '"></svg><span class="dig" data-nolang data-cells="' + d[4] + '"><span data-ppv="' + d[0] + '">' + (0).toFixed(d[5] || 0) + '</span> <span class="unit">' + esc(d[3]) + "</span></span></div>"; }).join("")
      + "</div></div>"
      + '<div class="panel"' + (hasMa(P.cv) ? ' style="flex:1 1 auto;display:flex;flex-direction:column;min-height:0"' : "") + '><div class="pttl"><span class="mp">調節弁</span> <span class="tagplate">' + P.plate.replace(/1$/, "5") + "</span></div>" + cvBank(P.cv) + "</div>";
    ids.forEach(function (a) { PPDial.fill(a[0], a[1]); });
    side.classList.toggle("pp-wide", !!window.PPSMA && P.cv.filter(function (c) { return c !== "eccs"; }).length > 4);
    if (window.PPSMA) PPSMA.scan(side);
    fit();
    if (last) update(last[0], last[1], last[2]);
    if (window.PPEdgeMeter) PPEdgeMeter.scan(view);
    if (window.PPNeedle && PPNeedle.snap) PPNeedle.snap(view);
    if (window.PPDial && PPDial.snap) PPDial.snap(view);
    if (window.PPSMA && PPSMA.snap) PPSMA.snap(side);
  }
  function fit() {
    if (!view || !view.classList.contains("act")) return;
    var body = view.querySelector(".pp-body"), bw = body.clientWidth, bh = body.clientHeight; if (!bw || !bh) return;
    // 横の欄の幅: 調節計(96px)が 3 台以上ある頁は、1 列に並ぶだけ取る(2 段にすると下にはみ出す)
    var nMa = window.PPSMA ? PAGES[page].cv.filter(function (c) { return c !== "eccs"; }).length : 0;
    var sideW = nMa >= 3 ? Math.min(nMa, 4) * 102 + 14 : 300;   // 5 台以上は 2 段に並べる
    var k = Math.min(bh / H, (bw - 8 - sideW) / W);
    wrap.style.width = (W * k).toFixed(1) + "px"; wrap.style.height = (H * k).toFixed(1) + "px";
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
  }
  // ---------- 弁の四角を押す ----------
  function mv(q, side) { var P = q[side + "P"], T = q[side + "T"]; if (P == null) P = (side === "in" ? q.inl : q.out) ? 1 : 0; return { pos: P, go: T == null ? null : T }; }
  function toggleAct(group, k, side, q) { var v = mv(q, side), cur = v.go != null ? v.go : v.pos; return group + "-" + side + "-" + (cur >= 0.5 ? "close" : "open") + "-" + (k + 1); }
  function tap(e) {
    var t = e.target.closest(".vt"); if (!t || !last) return;
    if (window.RbmkSound && RbmkSound.beep) RbmkSound.beep();
    var id = t.dataset.vt, bs = last[1], ui = last[2], m, a = null;
    if ((m = /^(sv|dv)(\d)$/.exec(id))) a = toggleAct("mcp", +m[2], m[1] === "sv" ? "in" : "out", bs.mcp[+m[2]]);
    else if ((m = /^(fi|fo)(\d)$/.exec(id))) a = toggleAct("fw", +m[2], m[1] === "fi" ? "in" : "out", bs.fw[+m[2]]);
    else if ((m = /^(si|so)(\d)$/.exec(id))) a = toggleAct("sdc", +m[2], m[1] === "si" ? "in" : "out", bs.sdc[+m[2]]);
    else if ((m = /^(ei|eo)(\d)$/.exec(id)) && bs.eccsV) a = toggleAct("eccs", +m[2], m[1] === "ei" ? "in" : "out", bs.eccsV[+m[2]]);
    else if (id === "msiv") a = ui.msivOpen ? "msiv-close" : "msiv-open";
    else if (id === "vb") a = bs.cond.vbOpen ? "vb-close" : "vb-open"; // 動いている途中でも、押すと行き先が逆になる
    else if ((m = /^pol(\d)$/.exec(id))) a = "pol-use-" + (m[1] === "0" ? "A" : "B");
    else if (id === "fwiso") { var fq = bs.fwiso || { open: true }; a = fq.open ? "fwiso-close" : "fwiso-open"; }
    else if (id === "einj") { var e2 = bs.eccs; a = (e2.vMode === "open" || (e2.vMode === "auto" && e2.vPos >= 0.5)) ? "eccs-v-close" : "eccs-v-open"; }
    // 調節弁(fv・dalv・dast・hw・dump・tcv)は四角では動かない。右の「開」「閉」を押している間だけ動く
    if (a && window.RbmkAct) RbmkAct(a);
  }
  // ---------- 値 ----------
  function f0(v) { return String(Math.round(v)); }
  function fd(v, d) { return (Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v).toFixed(d); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var dialVal = {};
  function update(s, bs, ui) {
    last = [s, bs, ui];
    if (!M || !s || !bs || !view || !view.classList.contains("act")) return;
    N.step(s.t || 0);
    var n = N.n, D = {}, Mm = {}, S = {}, V = {}, sp = bs.spd || {}, VF = (window.RbmkBOP && RbmkBOP.VF) || function (x) { return x; };
    function lamp(id, on) { var v = sp[id], tr = v != null && (on ? v < 0.95 : v > 0.05); return { on: !!on, blink: tr }; }
    function fl(v, rel, key) { return v > 0.5 ? Math.max(0, v * (1 + n(key, rel, 1.5))) : 0; }
    function vf(q) { return VF(mv(q, "in").pos) * VF(mv(q, "out").pos); }
    function cvv(id, pos) { var c = bs.cvMove; return { pos: pos, go: c && c.id === id ? (c.dir > 0 ? (pos < 1 ? 1 : null) : (pos > 0 ? 0 : null)) : null }; }
    // 主循環
    var eff = Math.max(bs.mcpEff || 0, 1e-3), l1 = 0, l2 = 0, pumps = ui.pumps || [];
    // 1 台の流量 = 全体の流量 × そのループの割合(ポンプの特性で決まる: rbmk-bop.js の loopFlow)÷ ループの台数
    var LF = bs.loopFlow || [1, 1], lfT = Math.max(LF[0] + LF[1], 1e-3), le = [0, 0];
    function spw(k) { var v = (bs.spd || {})["mcp" + (k + 1)]; return v == null ? 1 : v; }   // 回転割合 (始動・停止の過渡では流量も回転に比例)
    bs.mcp.forEach(function (q, k) { if (pumps[k] && q.inl && q.out && !bs.broken["mcp" + (k + 1)]) le[k >> 2] += vf(q) * spw(k); });
    function pumpQ(k, v) { var L = k >> 2; return le[L] > 0 ? s.flowFrac * 48000 * (LF[L] / lfT) * v / le[L] : 0; }
    bs.mcp.forEach(function (q, k) {
      var f = (pumps[k] && q.inl && q.out && !bs.broken["mcp" + (k + 1)]) ? pumpQ(k, vf(q) * spw(k)) : 0, sh = fl(f, 0.006, "mf" + k);
      if (k < 4) l1 += sh; else l2 += sh;
      D["mf" + k] = f0(cl(sh, 0, 19999)); Mm["mf" + k] = sh / 15000; V["sv" + k] = mv(q, "in"); V["dv" + k] = mv(q, "out"); S["mcp" + k] = lamp("mcp" + (k + 1), q.run);
    });
    dialVal.l1 = l1; dialVal.l2 = l2;
    var dr = bs.drums || { lv: [0, 0, 0, 0], dp: [0, 0, 0, 0] };   // 4 基を別々に計算した、平均からのずれ(rbmk-bop.js の _drums)
    for (var k = 0; k < 4; k++) { D["li" + k] = f0(cl((s.drumLevelIndicated + dr.lv[k]) * 100 + n("li" + k, 2, 4), -999, 999)); D["pi" + k] = fd(Math.max(0, s.drumPressureMPa + dr.dp[k] + n("pi" + k, 0.004, 3)), 2); }
    D.mwt = f0(cl(s.thermalMW, 0, 9999));
    var e = bs.eccs, eg = e.vMode === "open" ? (e.vPos < 1 ? 1 : null) : e.vMode === "close" ? (e.vPos > 0 ? 0 : null) : null;
    V.einj = { pos: e.vPos, go: eg };
    // 主蒸気・タービン
    var gen = Math.max(0, s.thermalFrac * F), dump = Math.max(0, (bs.dumpFrac || 0) * F);
    var toTurb = (ui.msivOpen && !s.turbineTripped) ? Math.max(0, gen - dump) * cl((s.turbineValve || 0) * 1.6, 0, 1) : 0;
    dialVal.stm = fl(gen, 0.004, "stm"); dialVal.tf = fl(toTurb, 0.005, "tf"); dialVal.dumpf = fl(dump, 0.01, "dmp");
    D.stm = f0(cl(dialVal.stm, 0, 9999)); D.tf = f0(cl(dialVal.tf, 0, 9999)); D.dumpf = f0(cl(dialVal.dumpf, 0, 9999));
    V.msiv = !!ui.msivOpen; V.tcv = { pos: ui.msivOpen ? (s.turbineValve || 0) : 0 };
    V.dump = cvv("dump", bs.dump.auto ? cl((bs.dumpFrac || 0) / 0.3, 0, 1) : bs.dump.man);
    D.rpm = f0(cl(bs.tb.rpm, 0, 9999)); dialVal.vac = cl(bs.cond.vac + n("vac", 0.15, 5), 0, 99.9); D.vac = fd(dialVal.vac, 1); var vbT = bs.cond.vbOpen ? 1 : 0, vbP = bs.cond.vbP == null ? vbT : bs.cond.vbP; V.vb = { pos: vbP, go: vbP !== vbT ? vbT : null };
    D.hw = f0(cl(bs.hw.level + n("hw", 3, 4), -999, 999));
    var cwt = 0; bs.cw.forEach(function (r, k) { var v = sp["cw" + (k + 1)], f = fl(40000 * (v == null ? (r ? 1 : 0) : v), 0.008, "cw" + k); cwt += f; D["cwf" + k] = f0(f); S["cw" + k] = lamp("cw" + (k + 1), r); });
    dialVal.cwt = cwt;
    // 復水・給水
    bs.cp.forEach(function (r, k) { S["cp" + k] = lamp("cp" + (k + 1), r); });
    dialVal.cpf = fl(bs.cpFlow || 0, 0.008, "cpf"); D.cpf = f0(cl(dialVal.cpf, 0, 9999));
    bs.pol.forEach(function (q, k) { V["pol" + k] = { pos: q.vP, go: q.vP !== (q.use ? 1 : 0) ? (q.use ? 1 : 0) : null }; });
    D.cond = fd(cl(bs.conductivity + n("cnd", 0.004, 8), 0, 9.99), 2);
    V.dalv = cvv("dalv", bs.da.lvValve); V.dast = cvv("dast", bs.da.stValve); V.hw = cvv("hw", bs.hw.valve); V.fv = cvv("fv", cl(s.feedValve || 0, 0, 1));
    V.davent = cvv("davent", bs.da.vent || 0); V.daovf = { pos: bs.da.ovf || 0 }; V.hwovf = { pos: bs.hw.ovf || 0 };
    var fq = bs.fwiso || { open: true, p: 1 }, fT = fq.open ? 1 : 0; V.fwiso = { pos: fq.p, go: fq.p !== fT ? fT : null };
    dialVal.dal = cl(bs.da.level + n("dal", 0.01, 4), 0, 9.99); D.dal = fd(dialVal.dal, 2); D.dap = fd(cl(bs.da.press + n("dap", 0.003, 3), 0, 9.99), 2);
    var fwRun = 0, ft = s.feedFlowFrac * F, fsum = 0;
    bs.fw.forEach(function (f) { if (f.run && f.inl && f.out) fwRun += vf(f); });
    bs.fw.forEach(function (f, k) {
      var v = f.run && f.inl && f.out && fwRun > 0 ? ft * vf(f) / fwRun : 0, sh = fl(v, 0.008, "fw" + k); fsum += sh;
      D["ff" + k] = f0(cl(sh, 0, 9999)); Mm["ff" + k] = sh / 4000; V["fi" + k] = mv(f, "in"); V["fo" + k] = mv(f, "out"); S["fw" + k] = lamp("fw" + (k + 1), f.run);
    });
    dialVal.fwt = fsum; D.fwt = f0(cl(fsum, 0, 9999));
    D.cstA = f0(cl(bs.cst[0] * 100, 0, 100)); D.cstB = f0(cl(bs.cst[1] * 100, 0, 100));
    dialVal.muf = fl(bs.mkFlow || 0, 0.01, "muf"); D.muf = f0(cl(dialVal.muf, 0, 999));
    // ECCS・停止時冷却
    e.p.forEach(function (r, k) { S["ep" + k] = lamp("eccsP" + (k + 1), r); });
    (bs.eccsV || []).forEach(function (q, k) { V["ei" + k] = mv(q, "in"); V["eo" + k] = mv(q, "out"); });
    var dset = e.d.set || 1500, dtr = e.d.run ? !(e.d.brk || e.d.brk === undefined && e.d.rpm >= 0.95 * dset) : e.d.rpm > 0.05 * dset;
    S.dg = { on: !!e.d.run, blink: dtr }; dialVal.dg = e.d.rpm; D.dg = f0(cl(e.d.rpm, 0, 9999));
    dialVal.ef = fl(e.flow * F, 0.01, "ef"); D.ef = f0(cl(dialVal.ef, 0, 9999)); D.einjp = f0(cl(e.vPos * 100, 0, 100));
    bs.sdc.forEach(function (q, k) { V["si" + k] = mv(q, "in"); V["so" + k] = mv(q, "out"); S["sdc" + k] = lamp("sdc" + (k + 1), q.run); dialVal["sf" + k] = fl(bs.sdcFlow[k] || 0, 0.01, "sf" + k); D["sf" + k] = f0(cl(dialVal["sf" + k], 0, 9999)); });
    M.set({ d: D, m: Mm, s: S, v: V });
    // 右の丸い計器と 7 セグ
    PAGES[page].dials.forEach(function (d) {
      var v = dialVal[d[0]] || 0; PPDial.set(d.dom, v);
      var el = side.querySelector('[data-ppv="' + d[0] + '"]'), t = d[5] ? fd(v, d[5]) : f0(v); if (el && el.textContent !== t) el.textContent = t;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.RbmkPipe = { update: update, fit: fit, show: show, mimic: function () { return M; }, W: W, H: H };
})();
