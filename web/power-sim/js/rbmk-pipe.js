/* 1号機(RBMK-1000)の配管操作のタブ。案B(上=ワイド高密度ミミック盤 1264×400 / 下=丸計器4連・紙記録計・調節計/条件灯コンソール) + 状態灯付き区画ボタン列。
 * - 盤の配管の図(js/mimic.js)の弁の四角を押すと「ピッ」と鳴り、弁が動き出す(電動の仕切弁は決まった時間をかけて全開 ⇔ 全閉。rbmk-bop.js)。
 * - 調節弁(駆動部の傘が付いた四角)は下段の調節計(js/mastation.js)で操作。
 * - 操作は app.js の doAct(RbmkAct)を通るので、マルチプレイ・操作の記録にもそのまま入る。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 1264, H = 400, F = 5800, C = PPMimic.C;
  var EN = {
    "主循環": "MAIN CIRC", "主蒸気・タービン": "STEAM / TURB", "復水・給水": "COND / FEED", "ECCS・停止時冷却": "ECCS / SDC",
    "ECCS・冷却": "ECCS / SDC",
    "タービンへ": "TO TURBINE", "給水から": "FROM FEED", "ECCS から": "FROM ECCS", "分離器から": "FROM SEPARATORS", "主蒸気隔離弁": "MSIV",
    "ダンプ弁": "DUMP V", "加減弁": "CV", "蒸気流量": "STEAM FLOW", "高圧": "HP", "低圧": "LP", "発電機へ": "TO GENERATOR", "発電機": "GENERATOR", "復水器": "CONDENSER",
    "真空破壊弁": "VACUUM BREAKER", "ホットウェル": "HOTWELL", "復水ポンプへ": "TO COND PUMPS", "取水": "INTAKE", "放水": "OUTFALL",
    "ホットウェルから": "FROM HOTWELL", "復水流量": "COND FLOW", "導電率": "CONDUCTIVITY", "水位調整弁": "LEVEL V", "加熱蒸気": "HEATING STEAM",
    "脱気器": "DEAERATOR", "分離器へ": "TO SEPARATORS", "給水流量": "FEED FLOW", "タンク A": "TANK A", "タンク B": "TANK B", "補給弁": "MAKEUP V",
    "ホットウェルへ": "TO HOTWELL", "ECCS 水源": "ECCS SUPPLY", "注入弁": "INJ VALVE", "注入流量": "INJ FLOW", "RGK へ": "TO RGK", "RGK から": "FROM RGK",
    "ディーゼル": "DIESEL", "熱交換器": "HX", "流量": "FLOW", "調節弁": "CONTROL VALVES", "調節弁・条件": "VALVES / COND", "自動": "AUTO", "手動": "MAN", "開": "OPEN", "閉": "CLOSE",
    "給水調節弁": "FEED REG V", "加熱蒸気弁": "HEATING STM V", "ループ 1": "LOOP 1", "ループ 2": "LOOP 2", "給水": "FEED", "蒸気": "STEAM",
    "主蒸気": "MAIN STEAM", "ダンプ": "DUMP", "真空": "VACUUM", "循環水": "CIRC WATER", "脱気器 水位": "DA LEVEL", "補給": "MAKEUP",
    "ECCS 注入": "ECCS INJ", "停止時冷却 1": "SDC 1", "停止時冷却 2": "SDC 2", "ECCS 注入弁": "ECCS INJ V", "気水混合": "STEAM-WATER", "冷却材": "COOLANT",
    "復水": "CONDENSATE", "運転": "RUN", "停止": "STOP", "回転数": "SPEED",
    "ダンプ圧力設定": "DUMP P SET", "下げ": "LOWER", "上げ": "RAISE",
    "オーバーフロー弁": "OVERFLOW V", "タンクへ": "TO TANK", "ベント弁": "VENT V", "給水隔離弁": "FEED ISOL V", "大気へ": "TO ATMOS",
    "炉ドレン設定": "DRAIN LVL SET", "復水器 水位設定": "HOTWELL LVL SET", "脱気器 水位設定": "DA LVL SET", "脱気器 圧力設定": "DA PRESS SET",
    "ループ 1 循環系": "LOOP 1 CIRCULATION", "炉心・汽水分離器": "CORE / SEPARATORS", "ループ 2 循環系": "LOOP 2 CIRCULATION",
    "主蒸気・バイパス": "MAIN STEAM / BYPASS", "タービン・発電機": "TURBINE / GEN", "復水器・循環水": "CONDENSER / CW",
    "復水・脱塩・補給": "COND / POL / MAKEUP", "給水ポンプ FWP 1〜5": "FEED PUMPS FWP 1-5",
    "非常用電源・水源": "EMERG POWER / TANK", "ECCS 非常用炉心冷却": "ECCS INJECTION", "停止時冷却系 SDC": "SHUTDOWN COOLING",
    "主循環 記録計": "CIRC RECORDER", "タービン 記録計": "TURB RECORDER", "ECCS・冷却 記録計": "ECCS / SDC REC",
    "分離器水位": "DRUM LVL", "ドラム圧力": "DRUM PRESS", "停止時冷却": "SDC FLOW",
    "吸込弁 全開": "SUCT OPEN", "吐出弁 閉": "DISCH SHUT", "圧力 低": "PRESS LOW", "ECCS 起動": "ECCS RUN", "SDC 運転": "SDC RUN", "DG 待機": "DG READY",
    "復水貯蔵": "CST STORAGE", "非常用母線": "EMERG BUS", "脱塩器": "POLISHERS", "炉心出口": "CORE OUT", "復水器 真空": "COND VAC"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  // ---------- 盤 1: 主循環 (1264×400 ワイド高密度) ----------
  function pMcc(m) {
    var p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;
    tag("ループ 1 循環系", 12, 6, "sec"); tag("炉心・汽水分離器", 436, 6, "sec"); tag("ループ 2 循環系", 862, 6, "sec");
    var DR = [108, 304, 830, 1026]; // 4 基の汽水分離器(左2・右2)
    var MX = [56, 152, 248, 344, 892, 988, 1084, 1180];
    // 主蒸気母管(DS-1〜4 → タービンへ)
    p([[DR[0] + 64, 58], [DR[0] + 64, 24], [1240, 24]], C.steam, 6, false, [[1, 0.45]]);
    m.arrow(1250, 24, "r", C.steam); tag("タービンへ", 1244, 32, "ra");
    DR.slice(1).forEach(function (x) { p([[x + 64, 58], [x + 64, 24]], C.steam, 6); });
    // 給水母管(給水から → DS-1〜4)
    p([[18, 108], [DR[3] + 18, 108]], C.feed, 5, false, [[0, 0.42]]);
    m.arrow(18, 108, "r", C.feed); tag("給水から", 12, 116);
    DR.forEach(function (x) { p([[x + 18, 108], [x + 18, 88]], C.feed, 5); });
    // 上昇管(R-401 炉心 → DS-1〜4)
    p([[590, 224], [590, 128], [DR[0] + 108, 128], [DR[0] + 108, 88]], C.mix, 6, false, [[0, 0.5], [1, 0.45]]);
    p([[DR[1] + 108, 128], [DR[1] + 108, 88]], C.mix, 6);
    p([[674, 224], [674, 128], [DR[3] + 108, 128], [DR[3] + 108, 88]], C.mix, 6, false, [[0, 0.5], [1, 0.25]]);
    p([[DR[2] + 108, 128], [DR[2] + 108, 88]], C.mix, 6);
    DR.forEach(function (x) { hop(x + 108, 108, "v", 6); });
    // 降水管(DS → 吸込母管)
    DR.forEach(function (x) {
      p([[x + 48, 88], [x + 48, 150]], C.cool, 6, true, [[0, 0.85]]);
      hop(x + 48, 108, "v", 6); hop(x + 48, 128, "v", 6);
    });
    p([[MX[0], 150], [DR[1] + 48, 150]], C.cool, 7); p([[DR[2] + 48, 150], [MX[7], 150]], C.cool, 7);
    tag("ループ 1", 200, 134, "ca"); tag("ループ 2", 1036, 134, "ca");
    // 主循環ポンプ 8 台(吸込弁・ポンプ・ランプ・逆止弁・吐出弁・流量 7 セグ＋指示計)
    MX.forEach(function (x, k) {
      p([[x, 150], [x, 306]], C.cool, 5);
      m.valve("sv" + k, x, 170, "v", false, 8);
      m.pump(x, 202, 11, "d"); tag("P-" + (k + 1), x + 14, 184); m.lamp("mcp" + k, x + 14, 200);
      m.check(x, 228, "v");
      m.valve("dv" + k, x, 250, "v", false, 8);
      dig("mf" + k, "", x + 11, 254, 62, 5); m.strip("mf" + k, x + 11, 280, 62, "0", "15", "×10³");
    });
    // 吐出母管 → RGK
    p([[MX[0], 306], [MX[3], 306]], C.cool, 7); p([[MX[4], 306], [MX[7], 306]], C.cool, 7);
    p([[200, 306], [200, 336]], C.cool, 6); m.check(200, 320, "v");
    p([[1036, 306], [1036, 336]], C.cool, 6); m.check(1036, 320, "v");
    m.box(56, 336, 344, 22, null, 2); tag("RGK ×22", 228, 340, "eq ca");
    m.box(864, 336, 344, 22, null, 2); tag("RGK ×22", 1036, 340, "eq ca");
    // RGK → 炉心(下部連絡管)
    p([[400, 347], [540, 347], [540, 316], [562, 316]], C.cool, 6, false, [[0, 0.5]]);
    p([[864, 347], [724, 347], [724, 316], [702, 316]], C.cool, 6, false, [[0, 0.5]]);
    // ECCS → RGK
    p([[20, 380], [1180, 380], [1180, 358]], C.eccs, 5, true, [[0, 0.14], [0, 0.86]]);
    m.arrow(18, 380, "r", C.eccs); tag("ECCS から", 12, 362);
    p([[100, 380], [100, 358]], C.eccs, 5, true); m.check(100, 368, "u"); m.check(1180, 368, "u");
    m.valve("einj", 460, 380, "h", false, 8); tag("注入弁", 460, 356, "ca");
    // 炉心 R-401(中央・燃料チャンネル線＋熱出力＋炉心出口温度)
    m.box(562, 214, 140, 122, null, 2.5);
    var g = '<g stroke="' + m.INK + '" stroke-width=".8" stroke-opacity=".45">';
    for (var cx = 572; cx < 696; cx += 9.5) g += '<path d="M' + cx.toFixed(1) + ' 238 V328"/>';
    m.raw(g + "</g>");
    tag("R-401", 632, 220, "eq ca");
    dig("mwt", "MWt", 578, 250, 108, 4);
    note("炉心出口", 578, 282); dig("tcore", "℃", 578, 296, 108, 3);
    // 4 基の汽水分離器(DS-1〜4)
    DR.forEach(function (x, k) {
      m.drum(x, 58, 128, 30); tag("DS-" + (k + 1), x + 64, 65, "eq ca");
      dig("pi" + k, "MPa", x - 4, 34, 64, 3, 2); dig("li" + k, "mm", x + 68, 34, 64, 3);
    });
  }

  // ---------- 盤 2: 主蒸気・タービン (1264×400 ワイド高密度) ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("主蒸気・バイパス", 12, 6, "sec"); tag("タービン・発電機", 436, 6, "sec"); tag("復水器・循環水", 862, 6, "sec");
    // 主蒸気本管
    p([[24, 72], [546, 72], [546, 134]], C.steam, 8, false, [[0, 0.12], [0, 0.62]]);
    m.arrow(18, 72, "r", C.steam); tag("分離器から", 12, 84);
    note("主蒸気", 76, 30); dig("stm", "t/h", 76, 44, 86, 4);
    m.valve("msiv", 220, 72, "h"); tag("主蒸気隔離弁", 220, 44, "ca");
    // バイパスダンプ
    p([[320, 72], [320, 272], [470, 272]], C.steam, 6, false, [[0, 0.72]]);
    m.valve("dump", 320, 174, "v", true); tag("ダンプ弁", 336, 152);
    dig("dumpf", "t/h", 336, 168, 82, 4); m.strip("dumpf", 336, 194, 82, "0", "4", "×10³");
    // 加減弁・HP/LP タービン・発電機
    m.valve("tcv", 546, 100, "v", true); tag("加減弁", 562, 92);
    note("蒸気流量", 608, 42); dig("tf", "t/h", 608, 56, 86, 4);
    p([[594, 128], [594, 96], [668, 96], [668, 128]], C.reheat, 6);
    m.drum(604, 86, 54, 20); note("MSR", 631, 91, "ca");
    m.raw('<path d="M510 156 H924" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M524 134 L608 118 V194 L524 178 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M648 128 L776 96 V216 L648 184 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 566, 148, "ca"); tag("低圧", 712, 148, "ca");
    m.box(804, 124, 114, 64, null, 2.5); tag("発電機", 861, 132, "eq ca"); dig("mw", "MWe", 814, 156, 94, 4);
    note("回転数", 464, 198); dig("rpm", "rpm", 464, 212, 86, 4);
    // 排気 → 復水器(冷却管束入り)
    p([[712, 202], [712, 250]], C.steam, 16);
    p([[450, 210], [450, 250]], m.INK, 3); m.arrow(450, 202, "d", m.INK);
    m.valve("vb", 450, 228, "v", false, 8); tag("真空破壊弁", 436, 220, "ra");
    m.box(470, 250, 410, 74, null, 2.5);
    m.raw('<path d="M512 268 H838 M512 280 H838 M512 292 H838 M512 304 H838" stroke="#2a8a86" stroke-width="1.3" opacity=".38"/>');
    tag("復水器", 482, 256, "eq");
    note("復水器 真空", 626, 258); dig("vac", "kPa", 626, 272, 84, 3, 1); m.strip("vac", 626, 298, 84, "0", "100", "kPa", null, 0.6);
    // ホットウェル・オーバーフロー・復水出口
    m.box(556, 324, 190, 34, "#c8c5b5", 2); tag("ホットウェル", 472, 334); dig("hw", "mm", 614, 330, 78, 3);
    p([[746, 340], [834, 340], [834, 376]], C.cond, 5, false, [[0, 0.5]]); m.arrow(834, 384, "d", C.cond);
    m.valve("hwovf", 784, 340, "h", true, 8); tag("オーバーフロー弁", 792, 356, "ca"); tag("タンクへ", 846, 374);
    p([[650, 358], [650, 384]], C.cond, 6); m.arrow(650, 392, "d", C.cond); tag("復水ポンプへ", 664, 378);
    // 循環水系(右ブロック)
    p([[1240, 240], [1160, 240]], C.cw, 7, false, [[0, 0.45]]); m.arrow(1248, 240, "l", C.cw); tag("取水", 1244, 218, "ra");
    p([[1160, 196], [1160, 304]], C.cw, 7);
    [196, 304].forEach(function (y, k) {
      p([[1160, y], [940, y]], C.cw, 7, false, [[0, 0.2]]);
      m.pump(1080, y, 13, "l"); tag("CW-" + (k + 1), 1064, y - 32); m.lamp("cw" + k, 1108, y - 30);
      dig("cwf" + k, "m³/h", 960, y - 12, 92, 5);
    });
    p([[940, 196], [940, 304]], C.cw, 8); p([[940, 272], [880, 272]], C.cw, 8, false, [[0, 0.5]]);
    p([[880, 308], [912, 308], [912, 378], [1234, 378]], C.cw, 7, false, [[2, 0.6]]);
    m.arrow(1244, 378, "r", C.cw); tag("放水", 1244, 358, "ra");
  }

  // ---------- 盤 3: 復水・給水 (1264×400 ワイド高密度) ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("復水・脱塩・補給", 12, 6, "sec"); tag("脱気器", 436, 6, "sec"); tag("給水ポンプ FWP 1〜5", 716, 6, "sec");
    // 復水ポンプ 3 台
    p([[22, 60], [220, 60]], C.cond, 6, false, [[0, 0.2]]); m.arrow(16, 60, "r", C.cond); tag("ホットウェルから", 14, 70);
    [80, 150, 220].forEach(function (x, k) {
      p([[x, 60], [x, 146]], C.cond, 5);
      m.pump(x, 102, 11, "d"); tag("КЭН-" + (k + 1), x + 14, 86); m.lamp("cp" + k, x + 14, 102);
    });
    p([[80, 146], [370, 146]], C.cond, 6, false, [[0, 0.68]]);
    note("復水流量", 80, 154); dig("cpf", "t/h", 80, 168, 84, 4);
    // 脱塩器 A/B
    [300, 370].forEach(function (x, k) {
      p([[x, 146], [x, 240]], C.cond, 5);
      m.valve("pol" + k, x, 168, "v", false, 8);
      m.box(x - 16, 188, 32, 38, null, 2); tag(k ? "B" : "A", x, 200, "ca");
    });
    tag("脱塩器", 335, 128, "ca");
    note("導電率", 200, 188); dig("cond", "µS/cm", 200, 202, 86, 3, 2);
    p([[300, 240], [496, 240], [496, 196]], C.cond, 6, false, [[0, 0.35]]);
    m.valve("dalv", 436, 240, "h", true, 8); tag("水位調整弁", 436, 256, "ca");
    // 復水貯蔵タンク A/B → 補給弁
    m.box(22, 294, 84, 74, null, 2);
    m.raw('<rect x="24" y="318" width="80" height="48" fill="#bfd0dc" opacity=".5"/>');
    tag("タンク A", 64, 300, "ca"); dig("cstA", "%", 32, 328, 64, 3);
    m.box(116, 294, 84, 74, null, 2);
    m.raw('<rect x="118" y="322" width="80" height="44" fill="#bfd0dc" opacity=".5"/>');
    tag("タンク B", 158, 300, "ca"); dig("cstB", "%", 126, 328, 64, 3);
    tag("復水貯蔵", 110, 276, "ca");
    p([[64, 368], [64, 386], [386, 386]], C.cond, 5, false, [[1, 0.72]]);
    p([[158, 368], [158, 386]], C.cond, 5);
    m.valve("hw", 272, 386, "h", true, 8); tag("補給弁", 272, 350, "ca");
    m.arrow(394, 386, "r", C.cond); tag("ホットウェルへ", 402, 378); dig("muf", "t/h", 402, 350, 78, 3);

    // 脱気器(中央)
    p([[598, 96], [598, 152]], C.steam, 5); m.arrow(598, 90, "d", C.steam);
    m.valve("dast", 598, 122, "v", true, 8); tag("加熱蒸気", 612, 114);
    p([[536, 152], [536, 96]], C.steam, 4); m.arrow(536, 88, "u", C.steam);
    m.valve("davent", 536, 122, "v", true, 8); tag("ベント弁", 512, 114, "ra");
    p([[480, 174], [430, 174], [430, 206]], C.cond, 4); m.arrow(430, 214, "d", C.cond);
    m.valve("daovf", 456, 174, "h", true, 8); tag("オーバーフロー弁", 452, 136, "ca");
    m.drum(480, 152, 196, 44); tag("脱気器", 494, 166, "eq");
    dig("dal", "m", 574, 163, 76, 3, 2);
    dig("dap", "MPa", 500, 204, 80, 3, 2);
    m.strip("dal", 590, 204, 80, "0", "3.5", "m");

    // 給水ポンプ 5 台(右ブロック)
    var FX = [722, 804, 886, 968, 1050];
    p([[FX[0], 78], [FX[4], 78]], C.feed, 7);
    p([[676, 174], [696, 174], [696, 78], [FX[0], 78]], C.feed, 7, false, [[1, 0.5]]);
    FX.forEach(function (x, k) {
      p([[x, 78], [x, 304]], C.feed, 5);
      m.valve("fi" + k, x, 102, "v", false, 8);
      m.pump(x, 140, 11, "d"); tag("ПЭН-" + (k + 1), x + 13, 120); m.lamp("fw" + k, x + 13, 138);
      m.check(x, 172, "v");
      m.valve("fo" + k, x, 202, "v", false, 8);
      dig("ff" + k, "", x + 9, 224, 64, 4); m.strip("ff" + k, x + 9, 250, 64, "0", "4", "×10³");
    });
    p([[FX[0], 304], [1230, 304], [1230, 66]], C.feed, 7, false, [[0, 0.85], [1, 0.55]]);
    m.arrow(1230, 58, "u", C.feed); tag("分離器へ", 1220, 40, "ra");
    m.valve("fv", 1230, 214, "v", true, 8); tag("給水調節弁", 1202, 206, "ra");
    m.valve("fwiso", 1230, 276, "v", false, 8); tag("給水隔離弁", 1212, 268, "ra");
    note("給水流量", 920, 326); dig("fwt", "t/h", 920, 342, 92, 4);
    m.strip("fwt", 1024, 344, 120, "0", "8", "×10³ t/h");
  }

  // ---------- 盤 4: ECCS・停止時冷却 (1264×400 ワイド高密度) ----------
  function pEccs(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("非常用電源・水源", 12, 6, "sec"); tag("ECCS 非常用炉心冷却", 436, 6, "sec"); tag("停止時冷却系 SDC", 862, 6, "sec");
    m.raw('<rect x="424" y="28" width="420" height="356" fill="none" stroke="#767a70" stroke-width="1.4" stroke-dasharray="7 5"/>');
    m.raw('<rect x="858" y="28" width="390" height="356" fill="none" stroke="#767a70" stroke-width="1.4" stroke-dasharray="7 5"/>');

    // 左: 非常用ディーゼル DG + ECCS 水源タンク
    m.box(28, 50, 260, 108, "#c8c5b5", 2.2);
    tag("DG", 42, 58, "eq"); tag("ディーゼル", 78, 60);
    m.lamp("dg", 252, 64);
    note("回転数", 42, 86); dig("dg", "rpm", 42, 100, 96, 4);
    m.strip("dg", 150, 102, 122, "0", "2000", "rpm");
    m.box(28, 190, 260, 168, null, 2.5);
    m.raw('<rect x="30" y="232" width="256" height="124" fill="#b7d3e2" opacity=".55"/>');
    m.raw('<path d="M30 232 H286" stroke="#2672a0" stroke-width="2" stroke-dasharray="4 3"/>');
    tag("ECCS 水源", 158, 198, "eq ca");
    note("ドラム圧力", 44, 248); dig("pdr", "MPa", 44, 262, 92, 3, 2);
    note("分離器水位", 160, 248); dig("ldr", "mm", 160, 262, 96, 4);

    // 中: ECCS P-1/P-2 + 注入弁 → RGK へ
    p([[288, 304], [610, 304]], C.eccs, 7, false, [[0, 0.35]]);
    [490, 610].forEach(function (x, k) {
      p([[x, 304], [x, 152]], C.eccs, 6);
      m.valve("ei" + k, x, 272, "v", false, 9);
      m.pump(x, 228, 13, "u"); tag("P-" + (k + 1), x + 16, 208); m.lamp("ep" + k, x + 16, 226);
      m.check(x, 194, "u");
      m.valve("eo" + k, x, 170, "v", false, 9);
    });
    p([[490, 152], [790, 152], [790, 58]], C.eccs, 7, false, [[0, 0.72], [1, 0.5]]);
    m.arrow(790, 50, "u", C.eccs); tag("RGK へ", 774, 42, "ra");
    m.valve("einj", 704, 152, "h", false, 9); tag("注入弁", 704, 122, "ca");
    dig("einjp", "%", 674, 170, 64, 3);
    note("注入流量", 688, 220); dig("ef", "t/h", 688, 234, 92, 4);
    m.strip("ef", 688, 262, 112, "0", "1000", "t/h");

    // 右: 停止時冷却 SDC-1/2 + 熱交換器
    p([[900, 58], [900, 102], [1086, 102]], C.cool, 6, false, [[0, 0.5]]);
    m.arrow(900, 50, "d", C.cool); tag("RGK から", 914, 44);
    [956, 1086].forEach(function (x, k) {
      p([[x, 102], [x, 248]], C.cool, 6);
      m.valve("si" + k, x, 126, "v", false, 9);
      m.pump(x, 168, 13, "d"); tag("ループ " + (k + 1), x + 16, 148); m.lamp("sdc" + k, x + 16, 166);
      m.valve("so" + k, x, 218, "v", false, 9);
      dig("sf" + k, "t/h", x + 16, 186, 86, 4);
    });
    p([[956, 248], [1192, 248], [1192, 344], [892, 344]], C.cool, 6, false, [[1, 0.8], [2, 0.5]]);
    m.arrow(884, 344, "l", C.cool); tag("分離器へ", 892, 354);
    m.box(1148, 274, 88, 52, "#c8c5b5", 2);
    m.raw('<path d="M1160 286 H1224 L1160 300 H1224 L1160 314 H1224" fill="none" stroke="#2c7a45" stroke-width="1.5" opacity=".6"/>');
    tag("熱交換器", 1192, 256, "ca");
  }

  var PAGES = [
    { id: "mcc", name: "主循環", short: "主循環", build: pMcc, plate: "31-21",
      dials: [
        ["l1", "ループ 1", { max: 40000, major: 10000, minor: 5, div: 1000, unit: "m³/h" }, "m³/h", 5],
        ["l2", "ループ 2", { max: 40000, major: 10000, minor: 5, div: 1000, unit: "m³/h" }, "m³/h", 5],
        ["fwt", "給水", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
        ["stm", "蒸気", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4]
      ],
      rec: { title: "主循環 記録計", plate: "31-29", series: [
        ["l1", "ループ 1", 0, 40000, "#b8321f"], ["l2", "ループ 2", 0, 40000, "#27407e"],
        ["ldr", "分離器水位", -200, 200, "#2f7a3e"], ["fwt", "給水", 0, 8000, "#8a5a14"]
      ] },
      cv: ["fv", "lvlset", "drset"],
      secValves: ["sv0", "dv0", "sv1", "dv1", "sv2", "dv2", "sv3", "dv3", "sv4", "dv4", "sv5", "dv5", "sv6", "dv6", "sv7", "dv7"] },
    { id: "steam", name: "主蒸気・タービン", short: "主蒸気", build: pSteam, plate: "51-21",
      dials: [
        ["tf", "主蒸気", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
        ["dumpf", "ダンプ", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
        ["vac", "真空", { max: 100, major: 20, minor: 4, unit: "kPa" }, "kPa", 3, 1],
        ["cwt", "循環水", { max: 100000, major: 20000, minor: 4, div: 1000, unit: "m³/h" }, "m³/h", 5]
      ],
      rec: { title: "タービン 記録計", plate: "51-29", series: [
        ["tf", "主蒸気", 0, 8000, "#b8321f"], ["dumpf", "ダンプ", 0, 4000, "#27407e"],
        ["vac", "真空", 0, 100, "#2f7a3e"], ["rpm", "回転数", 0, 3600, "#8a5a14"]
      ] },
      cv: ["dumpset", "dump", "hwset"],
      secValves: ["msiv", "vb", "dump"] },
    { id: "feed", name: "復水・給水", short: "復水・給水", build: pFeed, plate: "41-21",
      dials: [
        ["cpf", "復水流量", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
        ["fwt", "給水流量", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
        ["dal", "脱気器 水位", { max: 3.5, major: 0.5, minor: 5, unit: "m", digits: 1 }, "m", 3, 2],
        ["muf", "補給", { max: 800, major: 200, minor: 4, unit: "t/h" }, "t/h", 3]
      ],
      cv: ["fv", "dalv", "dast", "hw", "davent", "daset", "dapset"],
      secValves: ["fi0", "fo0", "fi1", "fo1", "fi2", "fo2", "fi3", "fo3", "fi4", "fo4", "fwiso", "pol0", "pol1"] },
    { id: "eccs", name: "ECCS・停止時冷却", short: "ECCS・冷却", build: pEccs, plate: "61-21",
      dials: [
        ["ef", "ECCS 注入", { max: 1000, major: 200, minor: 4, unit: "t/h" }, "t/h", 4],
        ["dg", "ディーゼル", { max: 2000, major: 500, minor: 5, unit: "rpm" }, "rpm", 4],
        ["sf0", "停止時冷却 1", { max: 600, major: 200, minor: 4, unit: "t/h" }, "t/h", 3],
        ["sf1", "停止時冷却 2", { max: 600, major: 200, minor: 4, unit: "t/h" }, "t/h", 3]
      ],
      rec: { title: "ECCS・冷却 記録計", plate: "61-29", series: [
        ["ldr", "分離器水位", -200, 200, "#b8321f"], ["pdr", "ドラム圧力", 0, 8, "#27407e"],
        ["ef", "ECCS 注入", 0, 1000, "#2f7a3e"], ["sft", "停止時冷却", 0, 1200, "#8a5a14"]
      ] },
      cv: ["eccs"],
      lamps: [
        ["suctOk", "吸込弁 全開", "rd"], ["dischCl", "吐出弁 閉", "gn"], ["pLow", "圧力 低", "am"],
        ["eccsOn", "ECCS 起動", "rd"], ["sdcOn", "SDC 運転", "rd"], ["dgRdy", "DG 待機", "gn"]
      ],
      secValves: ["ei0", "eo0", "ei1", "eo1", "einj", "si0", "so0", "si1", "so1"] }
  ];

  var CV = {
    fv: ["給水調節弁", "feed-auto", "feed-man", "fvAuto", "fvMan", "fv", "fvPos"],
    dalv: ["水位調整弁", "da-lv-auto", "da-lv-man", "daLvAuto", "daLvMan", "dalv", "daLv"],
    dast: ["加熱蒸気弁", "da-st-auto", "da-st-man", "daStAuto", "daStMan", "dast", "daSt"],
    hw: ["補給弁", "hw-auto", "hw-man", "hwAuto", "hwMan", "hw", "hwValve"],
    dump: ["ダンプ弁", "dump-auto", "dump-man", "dumpAuto", "dumpMan", "dump", "dumpPos"]
  };
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  function cvRow(k) {
    if (k === "eccs") return '<div class="pp-cv"><div class="r1"><span class="pn">ECCS 注入弁</span><button data-act="eccs-v-auto" data-o="eccsVauto" aria-label="ECCS 注入弁 自動">自動</button></div>'
      + '<div class="r2"><button data-act="eccs-v-close" data-o="eccsVclose" aria-label="ECCS 注入弁 閉">閉</button><span class="dig" data-cells="3"><span data-v="eccsV">0</span> <span class="unit">%</span></span><button data-act="eccs-v-open" data-o="eccsVopen" aria-label="ECCS 注入弁 開">開</button></div></div>';
    if (window.PPSMA) return '<div class="ma" data-ma="' + (k === "fv" ? "fw" : k) + '"></div>';
    var c = CV[k];
    return '<div class="pp-cv"><div class="r1"><span class="pn">' + esc(c[0]) + '</span><button data-act="' + c[1] + '" data-o="' + c[3] + '" aria-label="' + esc(c[0]) + ' 自動">自動</button><button data-act="' + c[2] + '" data-o="' + c[4] + '" aria-label="' + esc(c[0]) + ' 手動">手動</button></div>'
      + '<div class="r2"><button data-hold="cv-' + c[5] + '-close" aria-label="' + esc(c[0]) + ' 閉">閉</button><span class="dig" data-cells="3"><span data-v="' + c[6] + '">0</span> <span class="unit">%</span></span><button data-hold="cv-' + c[5] + '-open" aria-label="' + esc(c[0]) + ' 開">開</button></div></div>';
  }

  var view = null, wrap = null, inner = null, cons = null, M = null, page = 0, N = PPMimic.Noise(), last = null, seq = 0, recs = [];
  PAGES.forEach(function (P, i) { recs[i] = P.rec && P.rec.series && PPMimic.Recorder ? PPMimic.Recorder(P.rec.series) : null; });

  function mount() {
    view = document.getElementById("view-pipe"); if (!view) return;
    view.innerHTML = '<div class="pp-top"><div class="pp-pages"></div>'
      + '<div class="pp-leg">' + [["steam", "蒸気"], ["mix", "気水混合"], ["cool", "冷却材"], ["feed", "給水"], ["cond", "復水"], ["cw", "循環水"], ["eccs", "ECCS"]].map(function (a) { return '<span><i style="background:' + C[a[0]] + '"></i>' + esc(a[1]) + "</span>"; }).join("") + "</div></div>"
      + '<div class="pp-body"><div class="pp-mwrap"><div class="mm op" id="ppMimic"></div></div><div class="pp-console"></div></div>';
    wrap = view.querySelector(".pp-mwrap"); inner = view.querySelector("#ppMimic"); cons = view.querySelector(".pp-console");

    // #sysBar に状態灯付き区画ボタン列を追加(#sysSec は互換用として残す)
    var bar = document.getElementById("sysBar");
    if (bar && !bar.querySelector(".sec-tabs")) {
      var tabs = document.createElement("div");
      tabs.className = "sec-tabs";
      tabs.innerHTML = PAGES.map(function (P, i) {
        return '<button type="button" class="sec-btn" data-sec="' + i + '"><i class="sdot" data-sdot="' + i + '"></i><span>' + esc(P.short || P.name) + "</span></button>";
      }).join("");
      bar.appendChild(tabs);
    }

    inner.addEventListener("click", tap);
    inner.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(e); } });
    var sp = 0; try { sp = +sessionStorage.getItem("pps-rbmk-pipe") || 0; } catch (e) {}
    show(sp >= 0 && sp < PAGES.length ? sp : 0);
    addEventListener("resize", fit); new MutationObserver(fit).observe(view, { attributes: true, attributeFilter: ["class"] });
  }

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
    var bar = document.getElementById("sysBar");
    if (bar) [].forEach.call(bar.querySelectorAll("[data-sec]"), function (b) { var on = +b.dataset.sec === i; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    var P = PAGES[i];
    M = PPMimic(W, H, { seams: [422, 844] }); P.build(M); inner.innerHTML = M.html(); M.bind(inner);
    inner.style.width = W + "px"; inner.style.height = H + "px";
    [].forEach.call(inner.querySelectorAll(".vt, [data-vt], [data-key]"), function (el) {
      if (el.tagName === "BUTTON") return;
      el.setAttribute("role", "button"); el.setAttribute("tabindex", "0");
      var nm = vtName(el.getAttribute("data-vt")) || el.getAttribute("data-key") || el.getAttribute("title") || (el.textContent || "").trim() || "弁操作";
      if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", nm);
    });
    var ids = [], maList = P.cv.filter(function (c) { return c !== "eccs"; }), nMa = window.PPSMA ? maList.length : 0;
    cons.className = "pp-console" + (nMa >= 5 ? " has-ma7" : nMa === 3 ? " has-ma3" : nMa > 0 ? " has-ma1" : "");

    var dialPanel = '<div class="panel"><div class="pttl"><span class="mp">流量</span> <span class="tagplate">' + P.plate + '</span></div><div class="pp-dials">'
      + P.dials.map(function (d) {
        var id = "ppD" + (++seq); ids.push([id, d[2]]); d.dom = id;
        return '<div class="pp-dl"><span class="lab">' + esc(d[1]) + '</span><svg id="' + id + '"></svg><span class="dig" data-nolang data-cells="' + d[4] + '"><span data-ppv="' + d[0] + '">' + (0).toFixed(d[5] || 0) + '</span> <span class="unit">' + esc(d[3]) + "</span></span></div>";
      }).join("") + "</div></div>";

    var recPanel = "";
    if (P.rec && P.rec.series && nMa < 5) {
      recPanel = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.rec.title) + '</span> <span class="tagplate">' + P.rec.plate + '</span></div>'
        + '<div class="pp-rleg">' + P.rec.series.map(function (s) { return '<span><i style="background:' + s[4] + '"></i>' + esc(s[1]) + "</span>"; }).join("") + '</div>'
        + '<div class="pp-rbox"><canvas class="pp-rec-cv"></canvas></div></div>';
    }

    var rightInner = "";
    if (nMa > 0) {
      rightInner = '<div class="ma-bank">' + maList.map(cvRow).join("") + "</div>";
    } else {
      var lHtml = (P.lamps || []).length ? '<div class="pp-indrow indp">' + P.lamps.map(function (l) {
        return '<span class="ind sq" data-lens="' + l[2] + '" data-ppi="' + l[0] + '">' + esc(l[1]) + "</span>";
      }).join("") + "</div>" : "";
      rightInner = '<div class="pp-rbody">' + P.cv.map(cvRow).join("") + lHtml + "</div>";
    }
    var rTitle = P.lamps ? "調節弁・条件" : "調節弁";
    var rightPanel = '<div class="panel"><div class="pttl"><span class="mp">' + rTitle + '</span> <span class="tagplate">' + P.plate.replace(/1$/, "5") + "</span></div>" + rightInner + "</div>";

    cons.innerHTML = dialPanel + recPanel + rightPanel;
    ids.forEach(function (a) { PPDial.fill(a[0], a[1]); });
    if (window.PPSMA) PPSMA.scan(cons);
    if (typeof applyLang === "function" && typeof LANG !== "undefined") try { applyLang(LANG); } catch (e) {}
    fit();
    if (last) update(last[0], last[1], last[2]);
    if (window.PPEdgeMeter) PPEdgeMeter.scan(view);
    if (window.PPNeedle && PPNeedle.snap) PPNeedle.snap(view);
    if (window.PPDial && PPDial.snap) PPDial.snap(view);
    if (window.PPSMA && PPSMA.snap) PPSMA.snap(cons);
    if (window.PPBezel) PPBezel.run();
  }

  function fit() {
    if (!view || !view.classList.contains("act")) return;
    var rw = wrap.clientWidth, rh = wrap.clientHeight; if (!rw || !rh) return;
    var k = Math.min(rw / W, rh / H);
    inner.style.width = W + "px"; inner.style.height = H + "px";
    inner.style.left = ((rw - W * k) / 2).toFixed(1) + "px";
    inner.style.top = ((rh - H * k) / 2).toFixed(1) + "px";
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
    var rcv = cons && cons.querySelector(".pp-rec-cv");
    if (rcv && recs[page]) recs[page].draw(rcv);
  }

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
    else if (id === "vb") a = bs.cond.vbOpen ? "vb-close" : "vb-open";
    else if ((m = /^pol(\d)$/.exec(id))) a = "pol-use-" + (m[1] === "0" ? "A" : "B");
    else if (id === "fwiso") { var fq = bs.fwiso || { open: true }; a = fq.open ? "fwiso-close" : "fwiso-open"; }
    else if (id === "einj") { var e2 = bs.eccs; a = (e2.vMode === "open" || (e2.vMode === "auto" && e2.vPos >= 0.5)) ? "eccs-v-close" : "eccs-v-open"; }
    if (a && window.RbmkAct) RbmkAct(a);
  }

  function f0(v) { return String(Math.round(v)); }
  function fd(v, d) { return (Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v).toFixed(d); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var dialVal = {};

  function update(s, bs, ui) {
    last = [s, bs, ui];
    if (!M || !s || !bs) return;
    N.step(s.t || 0);
    var n = N.n, D = {}, Mm = {}, S = {}, V = {}, sp = bs.spd || {}, VF = (window.RbmkBOP && RbmkBOP.VF) || function (x) { return x; };
    function lamp(id, on) { var v = sp[id], tr = v != null && (on ? v < 0.95 : v > 0.05); return { on: !!on, blink: tr }; }
    function fl(v, rel, key) { return v > 0.5 ? Math.max(0, v * (1 + n(key, rel, 1.5))) : 0; }
    function vf(q) { return VF(mv(q, "in").pos) * VF(mv(q, "out").pos); }
    function cvv(id, pos) { var c = bs.cvMove; return { pos: pos, go: c && c.id === id ? (c.dir > 0 ? (pos < 1 ? 1 : null) : (pos > 0 ? 0 : null)) : null }; }

    var l1 = 0, l2 = 0, pumps = ui.pumps || [];
    var LF = bs.loopFlow || [1, 1], lfT = Math.max(LF[0] + LF[1], 1e-3), le = [0, 0];
    function spw(k) { var v = (bs.spd || {})["mcp" + (k + 1)]; return v == null ? 1 : v; }
    bs.mcp.forEach(function (q, k) { if (pumps[k] && q.inl && q.out && !bs.broken["mcp" + (k + 1)]) le[k >> 2] += vf(q) * spw(k); });
    function pumpQ(k, v) { var L = k >> 2; return le[L] > 0 ? s.flowFrac * 48000 * (LF[L] / lfT) * v / le[L] : 0; }
    bs.mcp.forEach(function (q, k) {
      var f = (pumps[k] && q.inl && q.out && !bs.broken["mcp" + (k + 1)]) ? pumpQ(k, vf(q) * spw(k)) : 0, sh = fl(f, 0.006, "mf" + k);
      if (k < 4) l1 += sh; else l2 += sh;
      D["mf" + k] = f0(cl(sh, 0, 19999)); Mm["mf" + k] = sh / 15000; V["sv" + k] = mv(q, "in"); V["dv" + k] = mv(q, "out"); S["mcp" + k] = lamp("mcp" + (k + 1), q.run);
    });
    dialVal.l1 = l1; dialVal.l2 = l2;
    var dr = bs.drums || { lv: [0, 0, 0, 0], dp: [0, 0, 0, 0] };
    for (var k = 0; k < 4; k++) { D["li" + k] = f0(cl((s.drumLevelIndicated + dr.lv[k]) * 100 + n("li" + k, 2, 4), -999, 999)); D["pi" + k] = fd(Math.max(0, s.drumPressureMPa + dr.dp[k] + n("pi" + k, 0.004, 3)), 2); }
    D.mwt = f0(cl(s.thermalMW, 0, 9999));
    D.tcore = f0(cl(s.coolantTempC + 14 * s.thermalFrac, 0, 999));   // 炉心出口(系統図の outT と同じ式)
    D.pdr = fd(Math.max(0, s.drumPressureMPa), 2);
    D.ldr = f0(cl(s.drumLevelIndicated * 100, -999, 999));
    dialVal.pdr = Math.max(0, s.drumPressureMPa);
    dialVal.ldr = cl(s.drumLevelIndicated * 100, -200, 200);
    var e = bs.eccs, eg = e.vMode === "open" ? (e.vPos < 1 ? 1 : null) : e.vMode === "close" ? (e.vPos > 0 ? 0 : null) : null;
    V.einj = { pos: e.vPos, go: eg };

    var gen = Math.max(0, s.thermalFrac * F), dump = Math.max(0, (bs.dumpFrac || 0) * F);
    var toTurb = (ui.msivOpen && !s.turbineTripped) ? Math.max(0, gen - dump) * cl((s.turbineValve || 0) * 1.6, 0, 1) : 0;
    dialVal.stm = fl(gen, 0.004, "stm"); dialVal.tf = fl(toTurb, 0.005, "tf"); dialVal.dumpf = fl(dump, 0.01, "dmp");
    D.stm = f0(cl(dialVal.stm, 0, 9999)); D.tf = f0(cl(dialVal.tf, 0, 9999)); D.dumpf = f0(cl(dialVal.dumpf, 0, 9999)); Mm.dumpf = cl(dialVal.dumpf / 4000, 0, 1);
    V.msiv = !!ui.msivOpen; V.tcv = { pos: ui.msivOpen ? (s.turbineValve || 0) : 0 };
    V.dump = cvv("dump", bs.dump.auto ? cl((bs.dumpFrac || 0) / 0.3, 0, 1) : bs.dump.man);
    D.rpm = f0(cl(bs.tb.rpm, 0, 9999)); dialVal.rpm = bs.tb.rpm;
    D.mw = f0(cl(s.electricMW || 0, 0, 9999));
    dialVal.vac = cl(bs.cond.vac + n("vac", 0.15, 5), 0, 99.9); D.vac = fd(dialVal.vac, 1); Mm.vac = dialVal.vac / 100;
    var vbT = bs.cond.vbOpen ? 1 : 0, vbP = bs.cond.vbP == null ? vbT : bs.cond.vbP; V.vb = { pos: vbP, go: vbP !== vbT ? vbT : null };
    D.hw = f0(cl(bs.hw.level + n("hw", 3, 4), -999, 999));
    var cwt = 0; bs.cw.forEach(function (r, k) { var v = sp["cw" + (k + 1)], f = fl(40000 * (v == null ? (r ? 1 : 0) : v), 0.008, "cw" + k); cwt += f; D["cwf" + k] = f0(f); S["cw" + k] = lamp("cw" + (k + 1), r); });
    dialVal.cwt = cwt;

    bs.cp.forEach(function (r, k) { S["cp" + k] = lamp("cp" + (k + 1), r); });
    dialVal.cpf = fl(bs.cpFlow || 0, 0.008, "cpf"); D.cpf = f0(cl(dialVal.cpf, 0, 9999));
    bs.pol.forEach(function (q, k) { V["pol" + k] = { pos: q.vP, go: q.vP !== (q.use ? 1 : 0) ? (q.use ? 1 : 0) : null }; });
    D.cond = fd(cl(bs.conductivity + n("cnd", 0.004, 8), 0, 9.99), 2);
    V.dalv = cvv("dalv", bs.da.lvValve); V.dast = cvv("dast", bs.da.stValve); V.hw = cvv("hw", bs.hw.valve); V.fv = cvv("fv", cl(s.feedValve || 0, 0, 1));
    V.davent = cvv("davent", bs.da.vent || 0); V.daovf = { pos: bs.da.ovf || 0 }; V.hwovf = { pos: bs.hw.ovf || 0 };
    var fq = bs.fwiso || { open: true, p: 1 }, fT = fq.open ? 1 : 0; V.fwiso = { pos: fq.p, go: fq.p !== fT ? fT : null };
    dialVal.dal = cl(bs.da.level + n("dal", 0.01, 4), 0, 9.99); D.dal = fd(dialVal.dal, 2); Mm.dal = cl(dialVal.dal / 3.5, 0, 1);
    D.dap = fd(cl(bs.da.press + n("dap", 0.003, 3), 0, 9.99), 2);
    var fwRun = 0, ft = s.feedFlowFrac * F, fsum = 0;
    bs.fw.forEach(function (f) { if (f.run && f.inl && f.out) fwRun += vf(f); });
    bs.fw.forEach(function (f, k) {
      var v = f.run && f.inl && f.out && fwRun > 0 ? ft * vf(f) / fwRun : 0, sh = fl(v, 0.008, "fw" + k); fsum += sh;
      D["ff" + k] = f0(cl(sh, 0, 9999)); Mm["ff" + k] = sh / 4000; V["fi" + k] = mv(f, "in"); V["fo" + k] = mv(f, "out"); S["fw" + k] = lamp("fw" + (k + 1), f.run);
    });
    dialVal.fwt = fsum; D.fwt = f0(cl(fsum, 0, 9999)); Mm.fwt = cl(fsum / 8000, 0, 1);
    D.cstA = f0(cl(bs.cst[0] * 100, 0, 100)); D.cstB = f0(cl(bs.cst[1] * 100, 0, 100));
    dialVal.muf = fl(bs.mkFlow || 0, 0.01, "muf"); D.muf = f0(cl(dialVal.muf, 0, 999));

    e.p.forEach(function (r, k) { S["ep" + k] = lamp("eccsP" + (k + 1), r); });
    (bs.eccsV || []).forEach(function (q, k) { V["ei" + k] = mv(q, "in"); V["eo" + k] = mv(q, "out"); });
    var dset = e.d.set || 1500, dtr = e.d.run ? !(e.d.brk || e.d.brk === undefined && e.d.rpm >= 0.95 * dset) : e.d.rpm > 0.05 * dset;
    S.dg = { on: !!e.d.run, blink: dtr }; dialVal.dg = e.d.rpm; D.dg = f0(cl(e.d.rpm, 0, 9999)); Mm.dg = cl(e.d.rpm / 2000, 0, 1);
    dialVal.ef = fl(e.flow * F, 0.01, "ef"); D.ef = f0(cl(dialVal.ef, 0, 9999)); Mm.ef = cl(dialVal.ef / 1000, 0, 1); D.einjp = f0(cl(e.vPos * 100, 0, 100));
    var sft = 0;
    bs.sdc.forEach(function (q, k) { V["si" + k] = mv(q, "in"); V["so" + k] = mv(q, "out"); S["sdc" + k] = lamp("sdc" + (k + 1), q.run); dialVal["sf" + k] = fl(bs.sdcFlow[k] || 0, 0.01, "sf" + k); sft += dialVal["sf" + k]; D["sf" + k] = f0(cl(dialVal["sf" + k], 0, 9999)); });
    dialVal.sft = sft;

    for (var ri = 0; ri < recs.length; ri++) if (recs[ri]) recs[ri].push(s.t || 0, dialVal);
    var bar = document.getElementById("sysBar");
    if (bar) PAGES.forEach(function (P, pi) {
      var dot = bar.querySelector('[data-sdot="' + pi + '"]'); if (!dot) return;
      var mvFlag = false, opFlag = false;
      (P.secValves || []).forEach(function (id) {
        var q = V[id]; if (q == null) return;
        if (typeof q === "object") { if (q.go != null) mvFlag = true; if ((q.pos || 0) > 0.05) opFlag = true; } else if (q) opFlag = true;
      });
      var cls = "sdot" + (mvFlag ? " mv" : opFlag ? " op" : "");
      if (dot.className !== cls) dot.className = cls;
    });

    if (!view || !view.classList.contains("act")) return;
    M.set({ d: D, m: Mm, s: S, v: V });
    PAGES[page].dials.forEach(function (d) {
      var v = dialVal[d[0]] || 0; PPDial.set(d.dom, v);
      var el = cons.querySelector('[data-ppv="' + d[0] + '"]'), t = d[5] ? fd(v, d[5]) : f0(v);
      if (el && el.textContent !== t) el.textContent = t;
    });
    if (PAGES[page].lamps) {
      var ev = bs.eccsV || [];
      var ind = {
        suctOk: ev.some(function (q) { return mv(q, "in").pos > 0.95; }),
        dischCl: ev.some(function (q) { return mv(q, "out").pos < 0.05; }),
        pLow: s.drumPressureMPa < 3.4,
        eccsOn: !!(e.p[0] || e.p[1]),
        sdcOn: !!(bs.sdc[0].run || bs.sdc[1].run),
        dgRdy: !!(e.d.run || !bs.broken.dg)
      };
      PAGES[page].lamps.forEach(function (lr) {
        var el = cons.querySelector('[data-ppi="' + lr[0] + '"]');
        if (el) el.classList.toggle("on", !!ind[lr[0]]);
      });
    }
    var rcv = cons.querySelector(".pp-rec-cv");
    if (rcv && recs[page]) recs[page].draw(rcv);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.RbmkPipe = { update: update, fit: fit, show: show, mimic: function () { return M; }, W: W, H: H };
})();
