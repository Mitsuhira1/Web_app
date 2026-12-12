/* メニュー画面の構造図(DCS のグラフィック画面の作り。2026-12-12 ユーザーの指示「構造図はやり直して作り込んで」)。
 * 号機ごとに、設備そのものの断面(原子炉建屋・原子炉・ボイラ・タービン・ダムと地下発電所)を描き、
 * 主な部分に引き出し線で名前を付け、定格の設計値を黒地に水色の数値で添える。
 * 寸法・機器の並びは公開されている設計資料の値に合わせた概略。
 * 使い方: PPSMenuGraphic(id, lang) → <svg> の文字列 */
(function () {
  "use strict";
  var W = 1000, H = 330;
  var INK = "#000", STEEL = "#c8ced4", STEEL2 = "#9aa4ae", WATER = "#8fb8e6", GRAPH = "#6e7378", FUELC = "#e0b060",
      CONC = "#d6d2c4", ROCK = "#b8ae98", STEAM = "#e00000", FEED = "#0050c8", AIR = "#0090c0", FLUE = "#6a6a6a", HOTG = "#d06000";

  function G(pre, en) {
    var o = [], top = [], g = {};
    g.t = function (ja, e) { return en && e != null ? e : ja; };
    g.defs = '<defs>' +
      '<pattern id="' + pre + 'c" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="' + CONC + '"/><path d="M0 8 L8 0" stroke="#9a9484" stroke-width=".8"/><circle cx="2" cy="2" r=".7" fill="#8a8474"/></pattern>' +
      '<pattern id="' + pre + 'r" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="' + ROCK + '"/><path d="M0 10 L10 0 M-2 2 L2 -2 M8 12 L12 8" stroke="#8e8470" stroke-width=".8"/></pattern>' +
      '<pattern id="' + pre + 'g" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="' + GRAPH + '"/><path d="M0 0 H6 M0 0 V6" stroke="#585c60" stroke-width=".7"/></pattern>' +
      '<linearGradient id="' + pre + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe3e7"/><stop offset=".5" stop-color="#b4bcc4"/><stop offset="1" stop-color="#8e98a2"/></linearGradient>' +
      '</defs>';
    g.C = "url(#" + pre + "c)"; g.R = "url(#" + pre + "r)"; g.GR = "url(#" + pre + "g)"; g.S = "url(#" + pre + "s)";
    g.raw = function (s) { o.push(s); };
    g.rect = function (x, y, w, h, f, sw, rx) { o.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"' + (rx ? ' rx="' + rx + '"' : "") + ' fill="' + (f || STEEL) + '" stroke="#000" stroke-width="' + (sw == null ? 1.2 : sw) + '"/>'); };
    g.path = function (d, f, sw, st) { o.push('<path d="' + d + '" fill="' + (f || "none") + '" stroke="' + (st || "#000") + '" stroke-width="' + (sw == null ? 1.2 : sw) + '"/>'); };
    g.line = function (d, c, w) { o.push('<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '"/>'); };
    g.circ = function (x, y, r, f, sw) { o.push('<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (f || STEEL) + '" stroke="#000" stroke-width="' + (sw == null ? 1.2 : sw) + '"/>'); };
    g.txt = function (x, y, s, a, sz, wgt, col) {
      top.push('<text x="' + x + '" y="' + y + '" font-size="' + (sz || 9.5) + '"' + (a ? ' text-anchor="' + a + '"' : "") + (wgt ? ' font-weight="' + wgt + '"' : "") + ' fill="' + (col || INK) + '">' + s + "</text>");
    };
    // 引き出し線: 点(x,y)から(tx,ty)へ折れ線、端に名前(白地の札)
    g.call = function (x, y, tx, ty, s, a) {
      a = a || (tx >= x ? "start" : "end");
      top.push('<path d="M' + x + " " + y + " L" + tx + " " + ty + " H" + (tx + (a === "start" ? 6 : -6)) + '" fill="none" stroke="#1a2a6a" stroke-width=".9"/><circle cx="' + x + '" cy="' + y + '" r="1.8" fill="#1a2a6a"/>');
      g.txt(tx + (a === "start" ? 8 : -8), ty + 3.5, s, a, 9, null, "#1a2a6a");
    };
    // 寸法線(縦 v / 横 h)
    g.dim = function (x1, y1, x2, y2, s) {
      var v = x1 === x2;
      top.push('<path d="M' + x1 + " " + y1 + " L" + x2 + " " + y2 + '" stroke="#333" stroke-width=".8"/>' +
        (v ? '<path d="M' + (x1 - 4) + " " + y1 + " H" + (x1 + 4) + " M" + (x2 - 4) + " " + y2 + " H" + (x2 + 4) + '" stroke="#333" stroke-width=".8"/>'
           : '<path d="M' + x1 + " " + (y1 - 4) + " V" + (y1 + 4) + " M" + x2 + " " + (y2 - 4) + " V" + (y2 + 4) + '" stroke="#333" stroke-width=".8"/>'));
      if (v) top.push('<text x="' + (x1 > 900 ? x1 - 4 : x1 + 4) + '" y="' + ((y1 + y2) / 2 + 3) + '" font-size="8.5"' + (x1 > 900 ? ' text-anchor="end"' : '') + ' fill="#333">' + s + "</text>");
      else top.push('<text x="' + ((x1 + x2) / 2) + '" y="' + (y1 - 3) + '" font-size="8.5" text-anchor="middle" fill="#333">' + s + "</text>");
    };
    // データ表示(黒地に水色)
    g.dv = function (x, y, v, u, lbl, w) {
      w = w || 50;
      if (lbl) top.push('<text x="' + x + '" y="' + (y - 2) + '" font-size="8.5" fill="#000">' + lbl + "</text>");
      top.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="13" fill="#000" stroke="#6a747e" stroke-width="1"/>' +
        '<text x="' + (x + w - 3) + '" y="' + (y + 10.5) + '" font-size="10.5" text-anchor="end" fill="#00ffff" font-family="MS Gothic,Osaka-Mono,Consolas,monospace">' + v + "</text>" +
        (u ? '<text x="' + (x + w + 2) + '" y="' + (y + 10.5) + '" font-size="8.5" fill="#000">' + u + "</text>" : ""));
    };
    g.title = function (s) { g.txt(10, 16, s, null, 10.5, 700, "#1a2a6a"); };
    g.ground = function (y, x1, x2) { o.push('<path d="M' + (x1 || 0) + " " + y + " H" + (x2 || W) + '" stroke="#000" stroke-width="1.6"/>'); };
    g.html = function () {
      return '<svg viewBox="0 0 ' + W + " " + H + '" class="sch-svg" aria-hidden="true" font-family="Meiryo UI,MS UI Gothic,Hiragino Kaku Gothic ProN,Noto Sans CJK JP,sans-serif">' + g.defs + o.join("") + top.join("") + "</svg>";
    };
    return g;
  }
  // タービン・発電機の側面(車室の外形)。x = 左端、y = 軸心
  function tgSet(g, x, y, parts, genW) {
    var cx = x;
    parts.forEach(function (p) { // [幅, 高さ, 名前]
      g.path("M" + cx + " " + (y + 10) + " V" + (y - p[1] * 0.45) + " Q" + (cx + p[0] / 2) + " " + (y - p[1]) + " " + (cx + p[0]) + " " + (y - p[1] * 0.45) + " V" + (y + 10) + " Z", g.S, 1.2);
      g.txt(cx + p[0] / 2, y - 2, p[2], "middle", 8.5, 700);
      cx += p[0] + 4;
    });
    g.rect(cx, y - 22, genW, 32, g.S, 1.2, 4); g.txt(cx + genW / 2, y - 2, "G", "middle", 11, 700);
    g.rect(x - 4, y + 10, cx + genW - x + 8, 8, g.C, 1); // 架台
    return cx + genW;
  }

  /* ---------- 1号機 RBMK-1000: 原子炉建屋の縦断面 ---------- */
  function rbmk(en) {
    var g = G("r1", en), t = g.t;
    g.title(t("原子炉建屋 断面(RBMK-1000)", "REACTOR BUILDING SECTION (RBMK-1000)"));
    // 建屋の外形
    g.path("M40 312 V40 H730 V312 Z", g.C, 1.5);
    g.rect(60, 52, 650, 70, "#dfe3e7", 1); g.txt(560, 66, t("中央ホール", "CENTRAL HALL"), null, 9);
    // 天井クレーンと燃料交換機
    g.rect(60, 54, 650, 6, "#e0b020", 1); g.rect(320, 60, 90, 10, "#e0b020", 1);
    g.rect(340, 70, 50, 36, STEEL, 1.2); g.path("M365 106 V122", null, 3); g.call(390, 80, 450, 80, t("燃料交換機", "REFUELING MACHINE"));
    // 炉室: 上部構造(E)・黒鉛炉心・下部構造(OR)・側面水タンク
    g.rect(270, 122, 190, 10, STEEL2); g.call(450, 127, 500, 140, t("上部生体遮へい 『E』", "UPPER SHIELD 'E'"));
    for (var i = 0; i < 19; i++) g.line("M" + (276 + i * 10) + " 108 V122", "#000", 1.2);
    g.rect(280, 132, 170, 96, g.GR, 1.5);
    for (i = 0; i < 17; i++) g.line("M" + (285 + i * 10) + " 134 V226", i % 4 === 2 ? "#e00000" : FUELC, i % 4 === 2 ? 1.6 : 2);
    g.rect(264, 132, 16, 96, WATER, 1); g.rect(450, 132, 16, 96, WATER, 1);
    g.call(272, 170, 220, 170, t("側面水タンク", "SIDE WATER TANK"));
    g.call(330, 190, 220, 200, t("黒鉛ブロック", "GRAPHITE STACK"));
    g.call(365, 150, 520, 172, t("燃料チャネル 1661", "FUEL CHANNELS 1661"));
    g.call(395, 200, 520, 204, t("制御棒 CPS 211", "CPS RODS 211"));
    g.rect(270, 228, 190, 10, STEEL2); g.call(440, 233, 520, 240, t("下部構造 『OR』", "LOWER PLATE 'OR'"));
    g.dim(475, 132, 475, 228, "7 m"); g.dim(280, 250, 450, 250, "φ11.8 m");
    // 下部水連絡管・分配群集合管
    for (i = 0; i < 9; i++) g.line("M" + (290 + i * 19) + " 238 V262", FEED, 1.6);
    g.rect(280, 262, 170, 10, STEEL, 1); g.call(300, 267, 220, 280, t("分配群集合管 RGK", "GROUP DIST. HEADER"));
    // 気水上昇管・汽水分離器(左右)
    for (i = 0; i < 6; i++) { g.line("M" + (290 + i * 12) + " 108 Q" + (250 - i * 6) + " 96 180 96", "#e07000", 1.4); g.line("M" + (380 + i * 12) + " 108 Q" + (470 + i * 6) + " 96 550 96", "#e07000", 1.4); }
    g.rect(110, 84, 90, 26, STEEL, 1.4, 13); g.rect(530, 84, 90, 26, STEEL, 1.4, 13);
    g.raw('<rect x="111" y="98" width="88" height="11" fill="' + WATER + '"/><rect x="531" y="98" width="88" height="11" fill="' + WATER + '"/>');
    g.call(120, 104, 70, 140, t("汽水分離器 ×4(2基/ループ)", "DRUM SEPARATORS ×4"), "start");
    // 降水管 → 主循環ポンプ → 圧力集合管
    g.line("M130 110 V286 H150", FEED, 2.4); g.line("M600 110 V286 H580", FEED, 2.4);
    g.circ(166, 286, 13, STEEL); g.circ(564, 286, 13, STEEL);
    g.line("M179 286 H280 M551 286 H450 M280 286 V272 M450 286 V272", FEED, 2.4);
    g.call(166, 299, 200, 306, t("主循環ポンプ MCP(4台/ループ)", "MCP ×4 PER LOOP"), "start");
    // 主蒸気管 → タービン建屋
    g.line("M200 90 H250 V44 H700 V96 M620 90 H700", STEAM, 3);
    g.line("M700 96 H760 V200 H790", STEAM, 3); g.txt(706, 92, t("主蒸気", "MAIN STEAM"), null, 9, null, STEAM);
    // タービン建屋
    g.path("M760 312 V150 H990 V312 Z", g.C, 1.5); g.txt(770, 164, t("タービン建屋", "TURBINE HALL"), null, 9);
    tgSet(g, 790, 220, [[26, 34, "HP"], [30, 50, "LP"], [30, 50, "LP"]], 36);
    g.rect(800, 248, 104, 30, STEEL, 1.2); g.raw('<rect x="801" y="266" width="102" height="11" fill="' + WATER + '"/>'); g.txt(852, 262, t("復水器", "COND"), "middle", 9);
    g.txt(880, 300, "TG-1 / TG-2  K-500-65/3000", "middle", 8.5, 700);
    g.ground(312);
    g.dv(640, 160, "3200", "MWt", t("熱出力", "THERMAL"), 46); g.dv(640, 192, "7.00", "MPa", t("分離器圧力", "DS PRESS"), 46);
    g.dv(860, 176, "500×2", "MWe", t("発電機出力", "GEN"), 46);
    return g.html();
  }

  /* ---------- 2号機 PWR: 格納容器とタービン建屋の断面 ---------- */
  function pwr(en) {
    var g = G("p2", en), t = g.t;
    g.title(t("原子炉格納容器・タービン建屋 断面(PWR 4ループ)", "CONTAINMENT / TURBINE BLDG SECTION (PWR 4-LOOP)"));
    // 格納容器(PCCV: 円筒 + ドーム)
    g.path("M40 312 V120 A230 100 0 0 1 500 120 V312 Z", g.C, 1.6);
    g.path("M56 312 V122 A214 88 0 0 1 484 122 V312 Z", "#e6e9ec", 1);
    g.call(470, 70, 520, 50, t("プレストレストコンクリート製格納容器", "PCCV CONTAINMENT"));
    g.rect(60, 122, 420, 6, "#e0b020", 1); g.call(140, 125, 120, 52, t("ポーラクレーン", "POLAR CRANE"), "end");
    // 運転床・燃料取替キャビティ
    g.rect(56, 160, 428, 8, g.C, 1);
    g.path("M210 168 V250 H310 V168", WATER, 1); g.call(300, 190, 340, 140, t("燃料取替キャビティ", "REFUELING CAVITY"));
    // 原子炉容器
    g.path("M232 200 V280 Q260 304 288 280 V200 Z", g.S, 1.6); g.rect(226, 196, 68, 10, STEEL2, 1.2);
    g.rect(244, 232, 32, 44, FUELC, 1); g.call(260, 250, 170, 300, t("炉心 燃料集合体 193体", "CORE 193 FA"), "end");
    for (var i = 0; i < 5; i++) g.line("M" + (240 + i * 10) + " 176 V196", "#000", 2);
    g.call(250, 180, 170, 176, "CRDM", "end"); g.call(286, 260, 340, 296, t("原子炉容器 RV-1", "RV-1"));
    // 一次系: SG と RCP(右側に 1 ループ、左側に 1 ループ)
    [[380, 1], [120, -1]].forEach(function (L) {
      var sx = L[0];
      g.path("M" + (sx - 22) + " 290 V150 Q" + (sx - 22) + " 132 " + (sx - 10) + " 128 V108 Q" + sx + " 96 " + (sx + 10) + " 108 V128 Q" + (sx + 22) + " 132 " + (sx + 22) + " 150 V290 Z", g.S, 1.4);
      g.raw('<rect x="' + (sx - 21) + '" y="200" width="42" height="89" fill="' + WATER + '" opacity=".7"/>');
      g.line("M" + (sx - 14 * L[1]) + " 290 V306 H" + (260 + 40 * L[1]), "#c03000", 4);
      g.circ(sx + 34 * L[1], 286, 10, STEEL);
    });
    g.call(380, 170, 420, 150, t("蒸気発生器 ×4", "SG ×4"));
    g.call(414, 286, 440, 304, t("一次冷却材ポンプ ×4", "RCP ×4"));
    // 加圧器
    g.path("M160 200 V140 Q170 128 180 140 V200 Z", g.S, 1.3); g.call(170, 150, 90, 140, t("加圧器", "PRESSURIZER"), "end");
    // 主蒸気 → タービン
    g.line("M380 108 V90 H540 V200 H620", STEAM, 3); g.txt(390, 86, t("主蒸気", "MAIN STEAM"), null, 9, null, STEAM);
    g.path("M530 312 V150 H990 V312 Z", g.C, 1.5); g.txt(540, 164, t("タービン建屋", "TURBINE HALL"), null, 9);
    tgSet(g, 620, 220, [[30, 36, "HP"], [36, 54, "LP"], [36, 54, "LP"], [36, 54, "LP"]], 48);
    g.rect(640, 248, 150, 32, STEEL, 1.2); g.raw('<rect x="641" y="266" width="148" height="13" fill="' + WATER + '"/>'); g.txt(715, 262, t("復水器", "CONDENSER"), "middle", 9);
    g.call(784, 200, 840, 184, t("湿分分離加熱器 MSR", "MSR"));
    g.ground(312);
    g.dv(560, 290, "3411", "MWt", t("熱出力", "THERMAL"), 46); g.dv(860, 260, "1150", "MWe", t("電気出力", "OUTPUT"), 46);
    g.dv(560, 116, "15.51", "MPa", t("一次圧力", "RCS PRESS"), 46);
    return g.html();
  }

  /* ---------- 3号機 BWR-5: 原子炉建屋の断面(Mark II) ---------- */
  function bwr(en) {
    var g = G("b3", en), t = g.t;
    g.title(t("原子炉建屋 断面(BWR-5 Mark II 型格納容器)", "REACTOR BLDG SECTION (BWR-5, MARK II)"));
    g.path("M30 312 V44 H540 V312 Z", g.C, 1.5);
    g.rect(46, 56, 478, 60, "#dfe3e7", 1); g.rect(46, 58, 478, 6, "#e0b020", 1); g.txt(60, 76, t("原子炉建屋 運転階", "OPERATING FLOOR"), null, 9);
    g.path("M400 116 V176 H500 V116", WATER, 1.2); g.call(470, 140, 560, 120, t("使用済燃料プール", "SPENT FUEL POOL"));
    g.rect(180, 72, 60, 30, STEEL, 1.2); g.line("M210 102 V116", "#000", 3); g.call(240, 84, 290, 84, t("燃料取替機", "REFUELING MACHINE"));
    // 格納容器(円すい台のドライウェル + 円筒のウェットウェル)
    g.path("M120 120 H300 L360 230 V306 H60 V230 Z", "#e6e9ec", 2.2);
    g.call(330, 180, 380, 186, t("ドライウェル D/W", "DRYWELL"));
    g.raw('<rect x="62" y="252" width="296" height="52" fill="' + WATER + '"/>'); g.line("M60 230 H360", "#000", 2);
    g.call(330, 280, 380, 290, t("サプレッションプール S/P", "SUPPRESSION POOL"));
    for (var i = 0; i < 8; i++) g.line("M" + (90 + i * 36) + " 230 V286", "#000", 1.6);
    g.call(342, 266, 380, 266, t("ベント管", "VENT PIPES"), "start");
    // RPV(内部: 気水分離器・乾燥器・炉心・ジェットポンプ・CRD)
    g.path("M180 126 Q180 112 210 112 Q240 112 240 126 V214 Q240 228 210 228 Q180 228 180 214 Z", g.S, 1.8);
    g.raw('<rect x="182" y="150" width="56" height="76" fill="' + WATER + '"/>');
    g.rect(190, 118, 40, 10, STEEL2, 1); g.call(230, 122, 270, 100, t("蒸気乾燥器", "STEAM DRYER"));
    for (i = 0; i < 5; i++) g.line("M" + (192 + i * 9) + " 132 V150", "#000", 1.4);
    g.call(210, 140, 150, 104, t("気水分離器", "SEPARATORS"), "end");
    g.rect(194, 168, 32, 44, FUELC, 1); g.call(196, 190, 110, 160, t("炉心 燃料 764体", "CORE 764 FA"), "end");
    g.line("M186 168 V214 M234 168 V214", "#008a2e", 2.4); g.call(234, 200, 270, 214, t("ジェットポンプ 20台", "JET PUMPS 20"));
    for (i = 0; i < 5; i++) g.line("M" + (196 + i * 7) + " 228 V246", "#000", 1.6); g.call(210, 244, 120, 250, t("制御棒駆動機構 CRD", "CRD"), "end");
    g.line("M180 200 H150 V230 M240 200 H270 V230", "#008a2e", 2); g.call(270, 222, 300, 240, t("再循環ポンプ", "RECIRC PUMP"));
    g.call(238, 132, 300, 150, "RPV", "start");
    // 主蒸気 → MSIV → タービン建屋
    g.line("M240 136 H380 V100 H620 V200 H640", STEAM, 3); g.txt(390, 96, t("主蒸気 4本・MSIV", "MAIN STEAM ×4 / MSIV"), null, 9, null, STEAM);
    g.path("M560 312 V150 H990 V312 Z", g.C, 1.5); g.txt(570, 164, t("タービン建屋", "TURBINE HALL"), null, 9);
    tgSet(g, 640, 220, [[30, 36, "HP"], [36, 54, "LP"], [36, 54, "LP"], [36, 54, "LP"]], 48);
    g.rect(660, 248, 150, 32, STEEL, 1.2); g.raw('<rect x="661" y="266" width="148" height="13" fill="' + WATER + '"/>'); g.txt(735, 262, t("復水器", "CONDENSER"), "middle", 9);
    g.ground(312);
    g.dv(440, 206, "7.07", "MPa", t("原子炉圧力", "RPV PRESS"), 46); g.dv(440, 238, "3293", "MWt", t("熱出力", "THERMAL"), 46);
    g.dv(880, 260, "1098", "MWe", t("電気出力", "OUTPUT"), 46);
    return g.html();
  }

  /* ---------- 4号機 汽力: ボイラ建屋・タービン建屋の断面 ---------- */
  function steam(en) {
    var g = G("s4", en), t = g.t;
    g.title(t("ボイラ・タービン建屋 断面(600MW ドラム型再熱)", "BOILER / TURBINE HALL SECTION (600MW DRUM REHEAT)"));
    // タービン建屋
    g.path("M30 312 V150 H300 V312 Z", g.C, 1.5); g.txt(40, 164, t("タービン建屋", "TURBINE HALL"), null, 9);
    var gx = tgSet(g, 50, 220, [[24, 30, "HP"], [28, 38, "IP"], [36, 54, "LP"], [36, 54, "LP"]], 40);
    g.rect(110, 248, 120, 30, STEEL, 1.2); g.raw('<rect x="111" y="266" width="118" height="11" fill="' + WATER + '"/>'); g.txt(170, 262, t("復水器", "COND"), "middle", 9);
    g.rect(240, 168, 50, 18, STEEL, 1.2, 9); g.call(265, 176, 290, 140, t("脱気器", "DEAERATOR"));
    // ボイラ(吊り下げ型): 火炉・ドラム・後部伝熱面
    g.path("M330 312 V30 H660 V312", "none", 1.2); g.rect(330, 28, 330, 8, STEEL2, 1); // 鉄骨・ボイラ天井
    g.rect(360, 50, 110, 250, "#efe8dc", 1.6);
    for (var i = 0; i < 10; i++) g.line("M" + (366 + i * 10.5) + " 54 V296", "#e07000", .9);
    g.path("M380 300 L415 270 L450 300", "#000", 1); // ホッパ
    for (i = 0; i < 5; i++) { g.raw('<path d="M346 ' + (190 + i * 18) + ' L366 ' + (190 + i * 18) + '" stroke="#9a5a00" stroke-width="3"/>'); g.raw('<path d="M366 ' + (184 + i * 18) + ' Q378 ' + (190 + i * 18) + ' 366 ' + (196 + i * 18) + '" fill="#ffb020" stroke="none"/>'); }
    g.call(350, 226, 300, 120, t("バーナ A〜E(5段)", "BURNERS A-E"), "end");
    g.txt(415, 150, t("火炉", "FURNACE"), "middle", 10, 700); g.call(468, 240, 520, 252, t("水壁管", "WATERWALL"));
    g.rect(380, 38, 80, 14, STEEL, 1.4, 7); g.call(420, 44, 340, 10 + 12, t("蒸気ドラム", "STEAM DRUM"), "end");
    // 火炉上部の過熱器・後部煙道の再熱器・節炭器
    for (i = 0; i < 6; i++) g.line("M" + (380 + i * 14) + " 56 V110", "#e00000", 2);
    g.call(430, 90, 500, 64, t("二次過熱器 SH", "SUPERHEATER"));
    g.path("M470 50 H600 V300 H560 V250", "#efe8dc", 1.6);
    for (i = 0; i < 6; i++) g.line("M" + (478 + i * 18) + " 62 V120", "#c03000", 2); g.call(560, 100, 640, 90, t("再熱器 RH", "REHEATER"));
    for (i = 0; i < 6; i++) g.line("M" + (530 + i * 10) + " 160 V210", FEED, 2); g.call(570, 190, 640, 200, t("節炭器 ECO", "ECONOMIZER"));
    // 空気予熱器 → 電気集じん器 → IDF → 煙突
    g.line("M600 270 H680", FLUE, 8); g.rect(680, 236, 40, 60, STEEL, 1.2); g.txt(700, 270, "AH", "middle", 9, 700);
    g.line("M720 266 H760", FLUE, 8); g.rect(760, 220, 80, 80, STEEL, 1.2); g.txt(800, 262, t("電気集じん器", "ESP"), "middle", 9);
    g.line("M840 266 H880", FLUE, 8); g.circ(888, 266, 10, STEEL); g.call(888, 276, 900, 304, "IDF");
    g.line("M898 266 H920", FLUE, 8);
    g.path("M920 312 V60 L930 20 H960 L970 60 V312 Z", g.C, 1.4); g.txt(945, 14, t("煙突", "STACK"), "middle", 9);
    g.circ(700, 312 - 10, 9, STEEL); g.call(700, 302, 660, 322 - 4, "FDF", "end");
    // 主蒸気
    g.line("M420 38 V24 H312 V200 H50 V190", STEAM, 2.6); g.txt(318, 196, t("主蒸気・再熱蒸気", "MAIN / REHEAT STM"), null, 8.5, null, STEAM);
    g.ground(312);
    g.dv(680, 120, "17.2", "MPa", t("主蒸気圧", "MS PRESS"), 40); g.dv(680, 152, "538", "℃", t("主蒸気温", "MS TEMP"), 40);
    g.dv(180, 176, "600", "MW", t("発電機出力", "GEN"), 40);
    return g.html();
  }

  /* ---------- 5号機 GTCC: 一軸ガスタービン・HRSG の断面 ---------- */
  function gtcc(en) {
    var g = G("g5", en), t = g.t;
    g.title(t("一軸コンバインドサイクル 断面(M701JAC + 三重圧再熱 HRSG)", "SINGLE-SHAFT CC SECTION (M701JAC + 3P RH HRSG)"));
    // 吸気フィルタ室
    g.rect(20, 70, 70, 120, STEEL, 1.3); for (var i = 0; i < 6; i++) g.line("M" + (28 + i * 10) + " 78 V182", "#7a848e", 1.4);
    g.call(55, 76, 60, 50, t("吸気フィルタ室", "AIR INTAKE FILTER"), "start");
    g.path("M90 120 H120 V200 H150", "none", 0); g.line("M90 130 H140 V180", AIR, 6);
    // ガスタービン本体(断面: 圧縮機段・燃焼器・タービン段)
    var y = 210;
    g.path("M140 " + (y - 26) + " L300 " + (y - 16) + " L300 " + (y + 16) + " L140 " + (y + 26) + " Z", g.S, 1.5);
    for (i = 0; i < 14; i++) g.line("M" + (146 + i * 11) + " " + (y - 22 + i * .7) + " V" + (y + 22 - i * .7), "#4a525a", 1.6);
    g.call(200, y - 20, 190, 120, t("圧縮機 15段 圧力比 25", "COMPRESSOR 15 ST / PR 25"), "start");
    g.rect(300, y - 32, 44, 64, "#efe0c8", 1.5); g.raw('<path d="M306 ' + y + ' Q322 ' + (y - 14) + ' 338 ' + y + ' Q322 ' + (y + 14) + ' 306 ' + y + '" fill="#ffb020"/>');
    g.call(322, y - 32, 340, 140, t("燃焼器 16缶", "COMBUSTORS 16"), "start");
    g.path("M344 " + (y - 18) + " L420 " + (y - 34) + " L420 " + (y + 34) + " L344 " + (y + 18) + " Z", g.S, 1.5);
    for (i = 0; i < 4; i++) g.line("M" + (354 + i * 18) + " " + (y - 18 - i * 3.5) + " V" + (y + 18 + i * 3.5), "#c03000", 2.4);
    g.call(392, y + 26, 400, 322, t("タービン 4段 TIT 1650℃", "TURBINE 4 ST / TIT 1650℃"), "start");
    g.line("M60 " + y + " H140", "#000", 5);
    g.rect(16, y - 24, 44, 48, g.S, 1.4, 4); g.txt(38, y + 4, "G", "middle", 12, 700); g.call(38, y + 24, 70, 300, t("発電機(一軸)", "GENERATOR (1 SHAFT)"), "start");
    // 排気ダクト → HRSG(横型)
    g.path("M420 " + (y - 34) + " L470 110 H520 V300 H470 L420 " + (y + 34) + " Z", "#e6e2da", 1.4);
    g.rect(520, 110, 300, 190, "#e6e2da", 1.6);
    var tb = [["HP SH", 540], ["RH", 572], ["HP EVA", 604], ["HP ECO", 650], ["IP EVA", 690], ["LP EVA", 730], ["COND PH", 770]];
    tb.forEach(function (b, k) { for (var j = 0; j < 3; j++) g.line("M" + (b[1] + j * 6) + " 120 V290", k < 2 ? "#e00000" : k < 4 ? "#e07000" : FEED, 1.8); g.txt(b[1] + 6, 306, b[0], "middle", 7.5); });
    g.line("M440 210 H820", FLUE, 0);
    // ドラム(上)
    [[610, "HP"], [690, "IP"], [730, "LP"]].forEach(function (d) { g.rect(d[0] - 14, 84, 34, 18, STEEL, 1.3, 9); g.txt(d[0] + 3, 78, d[1], "middle", 8.5, 700); g.line("M" + (d[0] + 3) + " 102 V110", "#000", 1.2); });
    g.call(640, 93, 660, 56, t("ドラム(HP/IP/LP)", "DRUMS HP/IP/LP"), "start");
    g.call(560, 160, 470, 70, t("排熱回収ボイラ HRSG", "HRSG"), "end");
    // 煙突
    g.line("M820 200 H860", FLUE, 10); g.path("M860 312 V40 L868 18 H892 L900 40 V312 Z", g.C, 1.4); g.txt(880, 12, t("煙突", "STACK"), "middle", 9);
    // 蒸気タービン(下段・軸のもう一方)
    g.line("M540 300 V320", "#000", 0);
    g.ground(312);
    g.dv(920, 120, "840", "MW", t("合計出力", "TOTAL"), 40); g.dv(920, 152, "64.0", "%", t("総合効率", "CC EFF"), 40);
    g.dv(920, 184, "16.1", "MPa", t("HP 蒸気", "HP STM"), 40); g.dv(920, 216, "640", "℃", t("GT 排ガス", "GT EXH"), 40);
    return g.html();
  }

  /* ---------- 6号機 揚水式: 縦断面(上池 → 水圧鉄管 → 地下発電所 → 下池) ---------- */
  function hydro(en) {
    var g = G("h6", en), t = g.t;
    g.title(t("揚水発電所 縦断面(奥多々良木型)", "PUMPED STORAGE PROFILE (OKUTATARAGI TYPE)"));
    // 地形(山)
    g.path("M0 330 V96 L60 70 L170 66 L260 100 L420 180 L620 250 L760 262 L860 262 L1000 268 V330 Z", g.R, 1.4);
    // 上池とダム(ロックフィル)
    g.path("M30 70 L150 70 L166 96 L40 96 Z", "#8fb8e6", 0); g.path("M150 54 L180 54 L214 104 L150 104 Z", g.R, 1.4);
    g.call(150, 76, 190, 36, t("上池 81-11(ロックフィルダム)", "UPPER RES 81-11"), "start");
    g.txt(40, 66, "EL 487.0 m", null, 8.5);
    // 導水路・サージタンク
    g.line("M170 98 L330 150", "#000", 0);
    g.path("M168 98 L330 150", null, 7, "#4a6a9a");
    g.rect(322, 92, 14, 58, "#8fb8e6", 1.2); g.call(336, 100, 380, 80, t("サージタンク", "SURGE TANK"));
    // 水圧鉄管(斜坑)
    g.path("M330 150 L560 280", null, 8, "#2a4a8a"); g.call(440, 212, 470, 186, t("水圧鉄管 3条 650m", "PENSTOCK 3 × 650m"));
    // 地下発電所(空洞)
    g.path("M540 262 Q600 220 680 262 V312 H540 Z", "#efe8dc", 1.8);
    for (var i = 0; i < 3; i++) {
      var x = 568 + i * 40;
      g.rect(x - 10, 252, 20, 22, STEEL, 1.2); g.txt(x, 266, "GM", "middle", 7, 700);
      g.path("M" + (x - 14) + " 290 Q" + x + " 278 " + (x + 14) + " 290 Q" + x + " 302 " + (x - 14) + " 290 Z", STEEL2, 1.2);
      g.line("M" + x + " 274 V284", "#000", 2.4);
    }
    g.rect(546, 244, 128, 4, "#e0b020", .8);
    g.call(600, 254, 640, 214, t("発電電動機 6台(図は 3台)", "GEN-MOTOR ×6"));
    g.call(608, 292, 700, 324, t("フランシス形ポンプ水車", "FRANCIS PUMP-TURBINE"));
    g.txt(610, 238, t("地下発電所", "UNDERGROUND PS"), "middle", 9, 700);
    // 放水路 → 下池
    g.path("M680 300 L860 300", null, 7, "#4a6a9a"); g.call(760, 300, 760, 316, t("放水路 81-32", "TAILRACE 81-32"), "start");
    g.path("M860 262 H990 V300 H860 Z", "#8fb8e6", 0); g.path("M920 240 L940 240 L960 300 L900 300 Z", g.R, 1.2);
    g.call(880, 280, 860, 212, t("下池 81-12", "LOWER RES 81-12"), "end");
    // 送電(地上の開閉所)
    g.rect(740, 236, 40, 24, STEEL, 1); g.txt(760, 230, t("開閉所 500kV", "500kV YARD"), "middle", 8.5);
    g.line("M610 244 V200 H740 V236", "#000", 1.4);
    g.dim(980, 70, 980, 300, "387.5 m");
    g.dv(30, 120, "1932", "MW", t("合計出力", "TOTAL"), 40); g.dv(30, 152, "594", "m³/s", t("定格流量", "FLOW"), 40);
    g.dv(30, 184, "360", "rpm", t("回転数", "SPEED"), 40);
    return g.html();
  }

  var B = { rbmk: rbmk, pwr: pwr, bwr: bwr, steam: steam, gtcc: gtcc, hydro: hydro };
  window.PPSMenuGraphic = function (id, lang) { return (B[id] || hydro)(lang === "en"); };
})();
