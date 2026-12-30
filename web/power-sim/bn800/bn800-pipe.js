/* 4号機 BN-800 (高速増殖炉) の配管操作の盤 (系統盤の区画)。
 * 3 区画: Na 循環・AHX / SG・主蒸気・給水 / 復水・循環水。
 * plant-pipe.js の 2 段階弁操作コンソール (#ppVctl) と連動し、Na 凍結域ロック・主蒸気暖管差圧阻止・給水ポンプ保護を操作できる。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, NA2 = "#8a5a9e", NA2C = "#a98cb8", AR = "#6e8e9c";

  // ---------- 盤 1: Na 循環・カバーガス・AHX (31-21) ----------
  function pNa(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig, i;
    tag("1次 Na プール・Ar カバーガス", 12, 6, "sec");
    tag("2次系 Na 3 ループ・ドレン系", 402, 6, "sec");
    tag("崩壊熱除去 AHX (自然通風)", 872, 6, "sec");

    // 左: 原子炉プール容器 + Ar 補給/放出弁
    m.raw('<rect x="18" y="42" width="190" height="332" rx="22" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M19 88 H207" stroke="' + m.INK + '" stroke-width="1.5"/>');
    // 容器の中の窓は 1 列(左端 116、幅 76)、名札は左端 32 にそろえる(2026-12-29 ユーザーの指示)
    tag("カバーガス Ar", 32, 56); dig("cg", "kPa", 116, 52, 76, 3, 1);
    note("Na 液位", 32, 112); dig("lv", "mm", 116, 106, 76, 4);
    note("炉出口", 32, 142); dig("to", "℃", 116, 136, 76, 3);
    m.box(32, 186, 164, 92, null, 2.2); tag("炉心", 74, 224, "ca");
    dig("pw", "%", 112, 204, 76, 4, 1); dig("mwt", "MW", 112, 234, 76, 4);
    note("炉入口", 32, 330); dig("ti", "℃", 116, 324, 76, 3);

    // Ar 補給・放出ライン
    p([[208, 66], [342, 66]], AR, 4);
    p([[260, 66], [260, 128]], AR, 4); m.valve("arSupV", 260, 98, "v", false, 7); tag("Ar 補給", 274, 92); m.arrow(260, 136, "u", AR);
    p([[342, 66], [342, 128]], AR, 4); m.valve("arVntV", 342, 98, "v", false, 7); tag("Ar 放出", 342, 42, "ca"); m.arrow(342, 136, "d", AR);

    // 1次ポンプ ГЦН-1 運転灯枠
    m.raw('<rect x="224" y="168" width="150" height="196" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("1次ポンプ ГЦН-1", 232, 176);
    for (i = 0; i < 3; i++) {
      var py = 210 + i * 48;
      m.lamp("p1" + i, 240, py - 5); tag("ГЦН-1-" + (i + 1), 272, py - 6);
    }
    note("1次流量", 234, 336); dig("fl1", "%", 296, 334, 68, 3);

    // 中: 2次系 Na 3ループ (IHX → na2Iso → SG / SG → ГЦН-2 → IHX + naDrn)
    [92, 198, 304].forEach(function (y, k) {
      var n = k + 1;
      m.box(404, y - 26, 46, 62, "#c8c5b5", 2); tag("IHX-" + n, 427, y - 5, "ca");
      p([[450, y - 14], [734, y - 14]], NA2, 6, false, [[0, 0.25]]);
      m.valve("na2Iso" + n, 534, y - 14, "h", false, 8);
      if (k === 0) tag("2次 Na 隔離弁", 534, y - 42, "ca");
      dig("sh" + k, "℃", 602, y - 43, 62, 3);
      p([[734, y + 24], [450, y + 24]], NA2C, 6, false, [[0, 0.65]]);
      m.pump(686, y + 24, 11, "l"); m.lamp("p2" + k, 704, y + 38); tag("ГЦН-2-" + n, 696, y + 38, "ra");
      dig("sc" + k, "℃", 602, y - 7, 62, 3);
      // ドレン分岐
      p([[472, y + 24], [472, y + 54], [552, y + 54]], NA2C, 3);
      m.valve("naDrn" + n, 508, y + 54, "h", false, 6); m.arrow(560, y + 54, "r", NA2C); tag("タンクへ", 570, y + 48);
      tag("ドレン " + n, 404, y + 48);
      // SG 箱
      m.box(734, y - 36, 108, 80, null, 2.2); tag("SG-" + n, 788, y - 31, "ca");
      dig("q" + k, "MW", 744, y - 13, 86, 3);
      note("H2", 742, y + 21); dig("h" + k, "ppm", 760, y + 15, 72, 3, 2);
    });

    // 右: AHX-1/2 (受動崩壊熱除去) + 2次 Na 保温・状態枠
    [118, 224].forEach(function (y, k) {
      var n = k + 1;
      p([[886, y - 14], [1052, y - 14]], NA2, 5, false, [[0, 0.22]]);
      p([[1052, y + 14], [886, y + 14]], NA2C, 5, false, [[0, 0.72]]);
      m.arrow(876, y - 14, "r", NA2); m.arrow(876, y + 14, "l", NA2C); tag("2次 Na", 870, y - 42);
      m.valve("ahxV" + n, 962, y - 14, "h", false, 8);
      tag("AHX-" + n + " 隔離弁", 982, y - 42, "ca");
      m.box(1052, y - 30, 104, 62, "#c8c5b5", 2.2); tag("AHX-" + n, 1104, y - 22, "ca");
      m.lamp("ahx" + k, 1064, y + 8); note("ダンパ", 1094, y + 8); dig("dm" + k, "%", 1166, y - 8, 74, 3);
      m.arrow(1104, y - 40, "u", C.air);
    });
    m.raw('<rect x="884" y="294" width="356" height="82" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("Na 凍結・ドレン監視", 896, 302);
    note("最低 Na 温度", 896, 330); dig("naMin", "℃", 896, 344, 84, 3);
    note("凍結限界 150℃", 994, 348);
    note("崩壊熱", 1110, 330); dig("dec", "MW", 1110, 344, 84, 3, 1);
  }

  // ---------- 盤 2: SG・主蒸気・給水 (37-21) ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("主給水ポンプ ПЭН 1〜3・ミニマムフロー", 12, 6, "sec");
    tag("蒸気発生器 SG 1〜3 隔離系", 448, 6, "sec");
    tag("主蒸気元弁・暖管・タービン", 876, 6, "sec");

    // 左: ПЭН 1..3 (吸込弁・ポンプ・逆止弁・吐出弁) + ミニマムフロー再循環
    p([[42, 86], [42, 356]], C.feed, 8); m.arrow(22, 186, "r", C.feed); tag("脱気器", 54, 202);
    [86, 186, 286].forEach(function (y, k) {
      var n = k + 1;
      p([[42, y], [386, y]], C.feed, 7, false, [[0, 0.08]]);
      m.valve("fwpS" + n, 104, y, "h", false, 8); if (k === 0) tag("吸込弁", 104, y - 28, "ca");
      m.pump(178, y, 13, "r"); m.lamp("fp" + k, 166, y + 20); tag("ПЭН-" + n, 198, y + 18);
      m.check(240, y, "r");
      m.valve("fwpD" + n, 308, y, "h", false, 8); if (k === 0) tag("吐出弁", 308, y - 28, "ca");
    });
    p([[386, 86], [386, 356]], C.feed, 8);
    p([[386, 356], [42, 356]], C.feed, 4, false, [[0, 0.72]]);
    m.valve("mfv", 214, 356, "h", false, 7); tag("ミニマムフロー", 214, 370, "ca");

    // 高所のベント弁 (水張りの空気抜き) と、管内の水位
    p([[386, 86], [386, 42]], C.feed, 3); m.arrow(386, 34, "u", C.feed); tag("大気へ", 386, 12, "ca"); m.valve("fwVent", 386, 62, "v", false, 7); tag("ベント弁", 372, 40, "ra");
    note("管内水位", 200, 24); dig("fill", "%", 200, 37, 76, 3);
    // 中: 給水調節弁 → SG 1..3 給水隔離弁 / SG / 蒸気隔離弁
    p([[386, 186], [534, 186]], C.feed, 8, false, [[0, 0.3]]);
    m.valve("fcv", 476, 186, "h", true, 9); tag("給水調節弁", 476, 144, "ca");
    note("給水流量", 448, 228); dig("fwt", "t/h", 448, 242, 80, 4);
    note("給水温度", 448, 286); dig("ftC", "℃", 448, 300, 80, 3);
    p([[534, 92], [534, 296]], C.feed, 7);
    p([[846, 92], [846, 296]], C.steam, 8);
    [92, 194, 296].forEach(function (y, k) {
      var n = k + 1;
      p([[534, y], [648, y]], C.feed, 6);
      m.valve("sgFw" + n, 594, y, "h", false, 8); if (k === 0) tag("給水隔離弁", 594, y - 28, "ca");
      m.box(648, y - 28, 92, 58, null, 2.2); tag("SG-" + n, 694, y - 22, "ca");
      dig("sw" + k, "%", 658, y - 2, 72, 3);
      p([[740, y], [846, y]], C.steam, 6);
      m.valve("sgSt" + n, 794, y, "h", false, 8); if (k === 0) tag("蒸気隔離弁", 794, y - 28, "ca");
    });

    // 右: 主蒸気元弁 + 暖管バイパス + ドレン弁 → タービン & БРУ-К
    p([[846, 152], [1132, 152]], C.steam, 8, false, [[0, 0.14], [0, 0.86]]);
    p([[904, 152], [904, 90], [1002, 90], [1002, 152]], C.steam, 3);
    m.valve("msByp", 954, 90, "h", false, 7); tag("暖管バイパス", 954, 62, "ca");
    m.valve("msv", 954, 152, "h", false, 9); tag("主蒸気元弁", 954, 170, "ca");
    p([[1036, 152], [1036, 86]], C.steam, 3); m.valve("msDrn", 1036, 114, "v", false, 7); tag("ドレン弁", 1052, 108); m.arrow(1036, 78, "u", C.steam); tag("復水器へ", 1048, 56, "ra");
    m.valve("cv", 1088, 152, "h", true, 8); tag("加減弁", 1088, 170, "ca");
    m.raw('<path d="M1132 122 L1236 100 V204 L1132 182 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    tag("タービン", 1184, 144, "eq ca");
    PPValves.warmDraw(m, [[882, 190], [882, 236], [1054, 56]]);   // 主蒸気管の暖管の監視
    // БРУ-К バイパス
    p([[1012, 152], [1012, 246], [1166, 246]], C.steam, 5, false, [[1, 0.72]]);
    m.valve("bp", 1088, 246, "h", true, 8); tag("БРУ-К", 1088, 264, "ca"); m.arrow(1176, 246, "r", C.steam); tag("復水器へ", 1180, 222, "ra");
    // 右下監視
    note("主蒸気圧", 884, 294); dig("msp", "MPa", 884, 308, 84, 4, 2);
    note("主蒸気温度", 978, 294); dig("mst", "℃", 978, 308, 76, 3);
    note("主蒸気流量", 1064, 294); dig("msf", "t/h", 1064, 308, 86, 4);
    note("電気出力", 1160, 294); dig("mw", "MW", 1160, 308, 82, 4);
    m.strip("msp", 884, 346, 168, "0", "16", "MPa", 0.94);
    m.strip("msf", 1064, 346, 178, "0", "3500", "t/h");
  }

  // ---------- 盤 3: 復水・循環水 (53-21) ----------
  function pCondCw(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("復水器・真空破壊弁", 12, 6, "sec");
    tag("復水ポンプ CP 1〜3", 440, 6, "sec");
    tag("循環水ポンプ CW 1〜3", 880, 6, "sec");

    // 左: 復水器 + 真空破壊弁 vb
    m.box(34, 68, 210, 108, null, 2.5);
    tag("復水器", 46, 76, "eq"); note("真空度", 146, 80); dig("vac", "kPa", 146, 94, 86, 3, 1);
    m.box(78, 176, 124, 26, "#c8c5b5", 2); note("ホットウェル", 140, 183, "ca");
    p([[244, 98], [386, 98]], C.air, 4); m.valve("vb", 316, 98, "h", false, 8); tag("真空破壊弁", 316, 68, "ca"); m.arrow(384, 98, "l", C.air); tag("大気", 392, 108, "ra");
    p([[140, 202], [140, 246], [462, 246]], C.cond, 7, false, [[1, 0.55]]);
    // タービン状態監視枠
    m.raw('<rect x="34" y="268" width="368" height="106" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("復水器・タービン監視", 46, 276);
    note("回転数", 46, 306); dig("rpm", "rpm", 46, 320, 86, 4);
    note("電気出力", 144, 306); dig("mw", "MW", 144, 320, 82, 4);
    note("主蒸気流量", 238, 306); dig("msf", "t/h", 238, 320, 86, 4);
    note("БРУ-К", 334, 306); dig("bpp", "%", 334, 320, 56, 3);

    // 中: 復水ポンプ CP-1..3
    p([[462, 98], [462, 302]], C.cond, 7);
    [98, 200, 302].forEach(function (y, k) {
      var n = k + 1;
      p([[462, y], [744, y]], C.cond, 6, false, [[0, 0.12]]);
      m.pump(524, y, 13, "r"); m.lamp("cp" + k, 512, y + 20); tag("CP-" + n, 544, y + 18);
      m.check(586, y, "r");
      m.valve("cpD" + n, 658, y, "h", false, 8); if (k === 0) tag("吐出弁", 658, y - 28, "ca");
    });
    p([[744, 98], [744, 302]], C.cond, 7);
    p([[744, 200], [848, 200]], C.cond, 7); m.arrow(856, 200, "r", C.cond); tag("脱気器へ", 784, 174);

    // 右: 循環水ポンプ CW-1..3
    p([[1224, 98], [1224, 302]], C.cw, 8); tag("取水", 1246, 66, "ra");
    [98, 200, 302].forEach(function (y, k) {
      var n = k + 1;
      p([[1224, y], [932, y]], C.cw, 7, false, [[0, 0.12]]);
      m.pump(1152, y, 13, "l"); m.lamp("cw" + k, 1140, y + 20); tag("CW-" + n, 1172, y + 18);
      m.check(1088, y, "l");
      m.valve("cwD" + n, 1012, y, "h", false, 8); if (k === 0) tag("吐出弁", 1012, y - 28, "ca");
    });
    p([[932, 98], [932, 302]], C.cw, 8);
    p([[932, 200], [888, 200]], C.cw, 8); m.arrow(880, 200, "l", C.cw); tag("復水器へ", 922, 174, "ra");
    m.arrow(886, 362, "r", C.cw); tag("復水器から", 884, 334);
    p([[892, 362], [1232, 362]], C.cw, 7, false, [[0, 0.55]]); m.arrow(1242, 362, "r", C.cw); tag("放水", 1246, 370, "ra");
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v || 0)); }
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "dwin num",
    getSim: function () { return window.bn800Sim && window.bn800Sim(); },
    legend: [["hot", "1次 Na"], ["steam", "主蒸気"], ["feed", "給水"], ["cond", "復水"], ["cw", "循環水"]],
    pages: [
      { name: "Na 循環・AHX", short: "Na・AHX", plate: "31-21", grp: "R", dialTitle: "Na 系統計器", build: pNa, ma: [], seams: [390, 860],
        dials: [
          ["to", "炉出口 Na", { max: 600, major: 100, minor: 5, div: 1, unit: "℃" }, "℃", 3],
          ["ti", "炉入口 Na", { max: 500, major: 100, minor: 5, div: 1, unit: "℃" }, "℃", 3],
          ["fl1", "1次流量", { max: 120, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3],
          ["cg", "カバーガス", { max: 100, major: 20, minor: 4, div: 1, unit: "kPa" }, "kPa", 3, 1]
        ],
        rec: { title: "Na 温度・流量 記録計", plate: "31-29", series: [
          ["to", "炉出口 Na", 100, 600, "#b8321f", "℃"], ["ti", "炉入口 Na", 100, 500, "#27407e", "℃"],
          ["fl1", "1次流量", 0, 120, "#2f7a3e", "%"], ["pw", "熱出力", 0, 120, "#8a5a14", "%"]
        ] },
        valves: [["na2Iso1", "2次Na 1隔離"], ["na2Iso2", "2次Na 2隔離"], ["na2Iso3", "2次Na 3隔離"], ["ahxV1", "AHX-1 隔離"], ["ahxV2", "AHX-2 隔離"], ["naDrn1", "Na 1ドレン"], ["naDrn2", "Na 2ドレン"], ["naDrn3", "Na 3ドレン"], ["arSupV", "Ar 補給弁"], ["arVntV", "Ar 放出弁"]],
        lamps: [["p1Run", "1次循環", "rd"], ["p2Run", "2次循環", "rd"], ["naOk", "Na温正常", "gn"], ["ahxOn", "AHX 稼働", "am"], ["azAct", "АЗ 作動", "rd"]],
        rightTitle: "Na 弁操作・条件", rightPlate: "31-25",
        secValves: ["na2Iso1", "na2Iso2", "na2Iso3", "naDrn1", "naDrn2", "naDrn3", "ahxV1", "ahxV2", "arSupV", "arVntV"] },
      { name: "SG・主蒸気・給水", short: "SG・蒸気・給水", plate: "37-21", grp: "T", dialTitle: "SG・主蒸気 計器", build: pSteam, ma: ["b7fw", "b7tv", "b7bk", "b7bp"], recN: 6, seams: [436, 864],
        dials: [
          ["msp", "主蒸気圧", { max: 16, major: 4, minor: 4, div: 1, unit: "MPa" }, "MPa", 4, 2],
          ["mst", "主蒸気温度", { max: 600, major: 100, minor: 5, div: 1, unit: "℃" }, "℃", 3],
          ["msf", "主蒸気流量", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["fwt", "給水流量", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4]
        ],
        rec: { title: "蒸気・給水 記録計", plate: "37-29", series: [
          ["msp", "主蒸気圧", 0, 16, "#b8321f", "MPa"], ["msf", "主蒸気流量", 0, 3500, "#27407e", "t/h"],
          ["fwt", "給水流量", 0, 3500, "#2f7a3e", "t/h"], ["mw", "電気出力", 0, 1000, "#8a5a14", "MW"]
        ] },
        valves: [["msv", "主蒸気元弁"], ["msByp", "暖管バイパス"], ["msDrn", "ドレン弁"], ["fwVent", "ベント弁"], ["mfv", "ミニマムフロー"], ["sgSt1", "SG-1 蒸気"], ["sgSt2", "SG-2 蒸気"], ["sgSt3", "SG-3 蒸気"], ["sgFw1", "SG-1 給水"], ["sgFw2", "SG-2 給水"], ["sgFw3", "SG-3 給水"], ["fwpD1", "ПЭН-1 吐出"], ["fwpD2", "ПЭН-2 吐出"], ["fwpD3", "ПЭН-3 吐出"]],
        lamps: [["msvOp", "元弁 全開", "rd"], ["sgAll", "SG 3基開", "rd"], ["fpRun", "ПЭН 運転", "rd"], ["tgRun", "TG 運転", "rd"], ["whAlm", "水撃警報", "rd"], ["thAlm", "熱応力 警報", "rd"]],
        rightTitle: "蒸気・給水 弁操作", rightPlate: "37-25",
        secValves: ["msv", "msByp", "msDrn", "sgSt1", "sgSt2", "sgSt3", "sgFw1", "sgFw2", "sgFw3", "fwpS1", "fwpD1", "fwpS2", "fwpD2", "fwpS3", "fwpD3", "mfv", "fwVent"] },
      { name: "復水・循環水", short: "復水・循環水", plate: "53-21", grp: "T", dialTitle: "復水・循環水 計器", build: pCondCw, ma: ["b7hws", "b7das", "b7dps"], maTitle: "設定器・条件", seams: [428, 868],
        dials: [
          ["vac", "復水器真空", { max: 100, major: 20, minor: 4, div: 1, unit: "kPa" }, "kPa", 3, 1],
          ["rpm", "タービン回転", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "rpm" }, "rpm", 4],
          ["mw", "電気出力", { max: 1000, major: 200, minor: 4, div: 1, unit: "MW" }, "MW", 4],
          ["bpp", "БРУ-К", { max: 100, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3]
        ],
        rec: { title: "復水器・タービン 記録計", plate: "53-29", series: [
          ["vac", "復水器真空", 0, 100, "#b8321f", "kPa"], ["mw", "電気出力", 0, 1000, "#27407e", "MW"],
          ["rpm", "タービン回転", 0, 3500, "#2f7a3e", "rpm"], ["bpp", "БРУ-К", 0, 100, "#8a5a14", "%"]
        ] },
        valves: [["vb", "真空破壊弁"], ["cwD1", "CW-1 吐出"], ["cwD2", "CW-2 吐出"], ["cwD3", "CW-3 吐出"], ["cpD1", "CP-1 吐出"], ["cpD2", "CP-2 吐出"], ["cpD3", "CP-3 吐出"]],
        lamps: [["vbShut", "破壊弁 閉", "gn"], ["cwOn", "CW 通水", "rd"], ["cpOn", "CP 運転", "rd"], ["vacOk", "真空 正常", "gn"], ["tgRun", "TG 運転", "rd"]],
        rightTitle: "復水・循環水 弁操作", rightPlate: "53-25",
        secValves: ["vb", "cwD1", "cwD2", "cwD3", "cpD1", "cpD2", "cpD3"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, dial = {}, rec = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, k;
      var bop = window.__b7bop, fc = bop && bop.fc && (bop.fc.state || bop.fc);
      var pw = cl((st.powerFrac || 0) * 100, 0, 150);
      dial.to = cl((st.tOut || 0) + n("to", 0.3, 3), 0, 700); D.to = f0(dial.to);
      dial.ti = cl((st.tIn || 0) + n("ti", 0.3, 3), 0, 600); D.ti = f0(dial.ti);
      dial.fl1 = cl((st.flowFrac || 0) * 100 + n("fl1", 0.2, 2), 0, 120); D.fl1 = f0(dial.fl1);
      dial.cg = cl((st.coverGasMPa || 0) * 1000 + n("cg", 0.1, 3), 0, 150); D.cg = dial.cg.toFixed(1);
      D.pw = pw.toFixed(1); rec.pw = pw; D.mwt = f0(st.thermalMW); D.lv = f0(st.naLevelMm);
      D.dec = ((st.decayFrac || 0) * 2100).toFixed(1);
      var naMin = Math.min(st.tIn || 250, st.secCold[0] || 250, st.secCold[1] || 250, st.secCold[2] || 250);
      D.naMin = f0(naMin);
      V.arSupV = v("arSupV"); V.arVntV = v("arVntV"); V.ahxV1 = v("ahxV1"); V.ahxV2 = v("ahxV2");
      for (k = 0; k < 3; k++) {
        S["p1" + k] = { on: !!st.pumpOn[k] }; S["p2" + k] = { on: !!st.pump2On[k] };
        D["sh" + k] = f0(st.secHot[k]); D["sc" + k] = f0(st.secCold[k]);
        D["q" + k] = f0(st.qSgLoop[k]); D["h" + k] = cl(st.h2Sg[k] || 0, 0, 9.99).toFixed(2);
        V["na2Iso" + (k + 1)] = v("na2Iso" + (k + 1)); V["naDrn" + (k + 1)] = v("naDrn" + (k + 1));
        if (k < 2) { S["ahx" + k] = { on: !!st.ahx[k] }; D["dm" + k] = f0((st.ahxDamper[k] || 0) * 100); }
      }

      dial.msp = cl((st.steamP || 0) + n("msp", 0.02, 3), 0, 20); D.msp = dial.msp.toFixed(2); Mm.msp = cl(dial.msp / 16, 0, 1);
      dial.mst = cl((st.steamT || 0) + n("mst", 0.3, 3), 0, 650); D.mst = f0(dial.mst);
      dial.msf = cl((st.steamFlow || 0) * 3.6 + n("msf", 2, 2), 0, 4000); D.msf = f0(dial.msf); Mm.msf = cl(dial.msf / 3500, 0, 1);
      dial.fwt = cl((st.feedFlow || 0) * 3.6 + n("fwt", 2, 2), 0, 4000); D.fwt = f0(dial.fwt);
      D.ftC = f0(st.feedT == null ? 210 : st.feedT);
      dial.mw = cl((st.elecMW || 0) + n("mw", 0.5, 2), 0, 1000); D.mw = f0(dial.mw);
      dial.rpm = cl((st.rpm || 0) + n("rpm", 1, 2), 0, 3500); D.rpm = f0(dial.rpm);
      dial.vac = cl((st.vacuum || 0) + n("vac", 0.1, 3), 0, 101.3); D.vac = dial.vac.toFixed(1);
      dial.bpp = cl((st.bypass || 0) * 100, 0, 100); D.bpp = f0(dial.bpp);
      V.msv = v("msv"); V.msByp = v("msByp"); V.msDrn = v("msDrn"); V.mfv = v("mfv"); V.vb = v("vb");
      V.fcv = { pos: cl(st.feedValve || 0, 0, 1) }; V.cv = { pos: cl(st.tv || 0, 0, 1) }; V.bp = { pos: cl(st.bypass || 0, 0, 1) };
      for (k = 0; k < 3; k++) {
        V["sgSt" + (k + 1)] = v("sgSt" + (k + 1)); V["sgFw" + (k + 1)] = v("sgFw" + (k + 1));
        V["fwpS" + (k + 1)] = v("fwpS" + (k + 1)); V["fwpD" + (k + 1)] = v("fwpD" + (k + 1));
        V["cwD" + (k + 1)] = v("cwD" + (k + 1)); V["cpD" + (k + 1)] = v("cpD" + (k + 1));
        S["fp" + k] = { on: !!(st.fwOn && st.fwOn[k]) };
        D["sw" + k] = f0(cl((st.sgWater[k] || 0) * 100, 0, 180));
        S["cw" + k] = { on: fc && fc.cond && fc.cond.cw[k] ? !!fc.cond.cw[k].run : (!!sim.cwOn && sim.pvPos("cwD" + (k + 1)) > 0.05) };
        S["cp" + k] = { on: fc && fc.cp && fc.cp[k] ? !!fc.cp[k].run : (st.feedOn > 0 && sim.pvPos("cpD" + (k + 1)) > 0.05) };
      }

      ind.p1Run = st.pumpOn.some(Boolean);
      ind.p2Run = st.pump2On.some(Boolean);
      ind.naOk = naMin >= 150;
      ind.ahxOn = !!(st.ahx[0] || st.ahx[1]);
      ind.azAct = !!st.azActive;
      ind.msvOp = sim.pvPos("msv") > 0.95;
      ind.sgAll = sim.pvPos("sgSt1") > 0.95 && sim.pvPos("sgSt2") > 0.95 && sim.pvPos("sgSt3") > 0.95;
      ind.fpRun = (st.feedOn || 0) > 0;
      ind.tgRun = !st.tgTripped && (st.rpm || 0) > 1500;
      ind.whAlm = !!(st.alarms && st.alarms.WATER_HAMMER);
      ind.vbShut = sim.pvPos("vb") < 0.05;
      ind.cwOn = !!(S.cw0.on || S.cw1.on || S.cw2.on);
      ind.cpOn = !!(S.cp0.on || S.cp1.on || S.cp2.on);
      ind.vacOk = (st.vacuum || 0) >= 80;
      ind.thAlm = !!(sim._pw && sim._pw.ms && sim._pw.ms.therm);
      PPValves.warmVals(D, sim._pw && sim._pw.ms, n);
      V.fwVent = v("fwVent"); D.fill = String(Math.round(100 * (1 - (sim._fill ? sim._fill.a : 0))));
      return { d: D, m: Mm, s: S, v: V, dial: dial, rec: rec, ind: ind };
    }
  };
})();
