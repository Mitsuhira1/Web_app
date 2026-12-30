/* 6号機 VVER-1200 (加圧水型炉 AES-2006) の配管操作の盤 (系統盤の区画)。
 * 3 区画: 1次系・ГЦН・RHR / SG・主蒸気・給水 / 復水・循環水。
 * RHR 過圧阻止 (>3.0 MPa / >180℃)・ГЦН/ПЭН 保護・БЗОК 主蒸気暖管差圧阻止・СПОТ 受動熱除去を操作できる。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C;

  // ---------- 盤 1: 1次系・ГЦН・RHR (31-21) ----------
  function pPri(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("原子炉・ホウ酸・ГЕ 蓄圧注入", 12, 6, "sec");
    tag("主循環ポンプ ГЦН 1〜4・隔離弁 ГЗЗ", 408, 6, "sec");
    tag("加圧器・余熱除去系 RHR", 874, 6, "sec");

    // 左上: 原子炉容器
    m.raw('<rect x="20" y="48" width="174" height="162" rx="18" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.box(30, 78, 154, 102, null, 2); tag("VVER-1200 炉心", 109, 54, "eq ca");
    note("出力", 38, 84); dig("pw", "%", 38, 98, 62, 4, 1);
    note("熱出力", 108, 84); dig("mwt", "MW", 108, 98, 68, 4);
    note("出口", 38, 134); dig("to", "℃", 38, 148, 62, 3);
    note("ホウ酸", 108, 134); dig("bor", "g/kg", 108, 148, 68, 3, 1);
    p([[194, 96], [380, 96]], C.hot, 7, false, [[0, 0.55]]); tag("高温配管", 244, 70); m.arrow(388, 96, "r", C.hot); tag("ПГ へ", 388, 70, "ra");
    p([[380, 166], [194, 166]], C.cool, 7, false, [[0, 0.7]]); m.arrow(388, 166, "l", C.cool); tag("ГЦН から", 388, 140, "ra"); tag("低温配管", 198, 178);
    dig("ti", "℃", 244, 120, 66, 3);

    // 左下: ホウ酸・希釈・HPI + 蓄圧注入 ГЕ 1..4
    p([[26, 248], [180, 248], [180, 210]], C.eccs, 4); m.arrow(18, 248, "r", C.eccs); tag("タンクから", 14, 256);
    m.valve("borV", 66, 248, "h", false, 7); tag("ホウ酸弁", 66, 222, "ca");
    m.valve("dilV", 134, 248, "h", false, 7); tag("希釈弁", 134, 222, "ca");
    p([[378, 248], [264, 248], [264, 166]], C.eccs, 5); m.arrow(384, 248, "l", C.eccs); tag("HPI", 389, 226, "ra");
    m.valve("hpiV", 306, 248, "h", false, 7); tag("HPI 隔離", 306, 222, "ca");

    p([[66, 294], [356, 294], [356, 166]], C.eccs, 4, true); m.hop(356, 248, "v", 4);
    [66, 154, 242, 330].forEach(function (x, k) {
      var n = k + 1;
      p([[x, 294], [x, 346]], C.eccs, 4);
      m.valve("ge" + n, x, 324, "v", false, 7);
      m.drum(x - 13, 338, 26, 24); tag("ГЕ-" + n, x, 274, "ca");
    });
    note("ГЕ 残量", 26, 374); dig("gem", "%", 90, 369, 64, 3);
    note("1次流量", 200, 374); dig("fl1", "%", 264, 369, 68, 3);

    // 中: ГЦН 1..4 + ГЗЗ 1..4
    p([[426, 82], [426, 334]], C.cool, 7);
    p([[410, 208], [426, 208]], C.cool, 7); m.arrow(410, 208, "r", C.cool); tag("ПГ から", 432, 220);
    p([[800, 82], [800, 334]], C.cool, 7);
    [82, 166, 250, 334].forEach(function (y, k) {
      var n = k + 1;
      p([[426, y], [800, y]], C.cool, 6, false, [[0, 0.12]]);
      m.pump(508, y, 12, "r"); m.lamp("p" + k, 496, y + 18); tag("ГЦН-" + n, 528, y + 16);
      m.check(586, y, "r");
      m.valve("gzz" + n, 694, y, "h", false, 8); if (k === 0) tag("主ループ隔離 ГЗЗ", 694, y - 28, "ca");
    });
    p([[800, 208], [844, 208]], C.cool, 7); m.arrow(852, 208, "r", C.cool); tag("炉心へ", 812, 222);

    // 右上: 加圧器 + ИПУ КД 元弁 + スプレイ元弁
    m.drum(894, 52, 72, 118); tag("加圧器", 930, 62, "ca");
    dig("p1", "MPa", 898, 88, 64, 4, 2); dig("pzl", "%", 898, 122, 64, 3);
    p([[966, 90], [1234, 90]], C.hot, 4, false, [[0, 0.25]]);
    m.valve("porvB", 1100, 90, "h", false, 8); tag("ИПУ КД 元弁", 1100, 60, "ca"); m.arrow(1242, 90, "r", C.hot); tag("逃しタンクへ", 1244, 100, "ra");
    p([[1234, 152], [966, 152]], C.cool, 4, false, [[0, 0.25]]); m.arrow(1244, 152, "l", C.cool); tag("低温配管から", 1244, 162, "ra");
    m.valve("pzrSpB", 1100, 152, "h", false, 8); tag("スプレイ元弁", 1100, 122, "ca");

    // 右下: 余熱除去系 RHR (rhrIn / RHR ポンプ / 冷却器 / rhrOut)
    m.raw('<rect x="884" y="198" width="356" height="176" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("余熱除去系 RHR (≤3.0MPa・180℃)", 896, 206);
    p([[904, 264], [1220, 264], [1220, 338], [904, 338]], C.cw, 5, false, [[0, 0.14], [2, 0.5]]);
    m.arrow(896, 264, "r", C.cw); m.arrow(896, 338, "l", C.cw); tag("高温配管", 892, 276); tag("低温配管", 892, 350);
    m.valve("rhrIn", 958, 264, "h", false, 8); tag("RHR 入口", 958, 236, "ca");
    m.pump(1038, 264, 12, "r"); m.lamp("rhr", 1026, 282);
    m.box(1094, 242, 86, 44, "#c8c5b5", 2); note("RHR 冷却器", 1137, 258, "ca");
    m.valve("rhrOut", 1042, 338, "h", false, 8); tag("RHR 出口", 1042, 310, "ca");
    note("サブクール", 1118, 292); dig("sub", "℃", 1118, 306, 82, 3);
  }

  // ---------- 盤 2: SG・主蒸気・給水 (37-21) ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("給水ポンプ ПЭН 1〜3・ミニマムフロー", 12, 6, "sec");
    tag("蒸気発生器 ПГ 1〜4・БЗОК / 給水隔離", 432, 6, "sec");
    tag("主蒸気暖管・タービン・БРУ-К・СПОТ", 870, 6, "sec");

    // 左: ПЭН 1..3 + mfv
    p([[40, 86], [40, 356]], C.feed, 8); m.arrow(20, 186, "r", C.feed); tag("脱気器", 54, 202);
    [86, 186, 286].forEach(function (y, k) {
      var n = k + 1;
      p([[40, y], [374, y]], C.feed, 7, false, [[0, 0.08]]);
      m.valve("fwpS" + n, 102, y, "h", false, 8); if (k === 0) tag("吸込弁", 102, y - 28, "ca");
      m.pump(174, y, 13, "r"); m.lamp("fp" + k, 162, y + 20); tag("ПЭН-" + n, 194, y + 18);
      m.check(236, y, "r");
      m.valve("fwpD" + n, 302, y, "h", false, 8); if (k === 0) tag("吐出弁", 302, y - 28, "ca");
    });
    p([[374, 86], [374, 356]], C.feed, 8);
    p([[374, 356], [40, 356]], C.feed, 4, false, [[0, 0.72]]);
    m.valve("mfv", 206, 356, "h", false, 7); tag("ミニマムフロー", 206, 370, "ca");

    // 高所のベント弁 (水張りの空気抜き) と、管内の水位
    p([[374, 86], [374, 42]], C.feed, 3); m.arrow(374, 34, "u", C.feed); tag("大気へ", 374, 12, "ca"); m.valve("fwVent", 374, 62, "v", false, 7); tag("ベント弁", 360, 40, "ra");
    note("管内水位", 200, 24); dig("fill", "%", 200, 37, 76, 3);
    // 中: ПГ 1..4 (fiv1..4 / ПГ / bzok1..4)
    p([[374, 186], [452, 186]], C.feed, 7);
    p([[452, 82], [452, 334]], C.feed, 7);
    p([[824, 82], [824, 334]], C.steam, 8);
    [82, 166, 250, 334].forEach(function (y, k) {
      var n = k + 1;
      p([[452, y], [574, y]], C.feed, 6);
      m.valve("fiv" + n, 514, y, "h", false, 8); if (k === 0) tag("給水隔離弁", 514, y - 28, "ca");
      m.box(574, y - 26, 94, 52, null, 2.2); tag("ПГ-" + n, 621, y - 20, "ca");
      dig("sl" + k, "m", 582, y - 2, 78, 3, 2);
      p([[668, y], [824, y]], C.steam, 6);
      m.valve("bzok" + n, 746, y, "h", false, 8); if (k === 0) tag("БЗОК", 746, y - 28, "ca");
    });

    // 右: 主蒸気暖管バイパス・ドレン弁 → タービン & БРУ-К & СПОТ
    p([[824, 148], [1132, 148]], C.steam, 8, false, [[0, 0.14], [0, 0.86]]);
    p([[886, 148], [886, 86], [992, 86], [992, 148]], C.steam, 3);
    m.valve("msByp", 940, 86, "h", false, 7); tag("暖管バイパス", 940, 58, "ca");
    p([[1032, 148], [1032, 82]], C.steam, 3); m.valve("msDrn", 1032, 112, "v", false, 7); tag("ドレン弁", 1048, 106); m.arrow(1032, 74, "u", C.steam); tag("復水器へ", 1044, 52, "ra");
    m.valve("gv", 1088, 148, "h", true, 8); tag("加減弁", 1088, 166, "ca");
    m.raw('<path d="M1132 118 L1236 96 V200 L1132 178 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    tag("タービン", 1184, 140, "eq ca");
    PPValves.warmDraw(m, [[1056, 250], [1140, 250], [1054, 54]]);   // 主蒸気管の暖管の監視
    // БРУ-К + СПОТ
    p([[1036, 148], [1036, 214], [1174, 214]], C.steam, 5, false, [[1, 0.7]]);
    m.valve("bruk", 1106, 214, "h", true, 7); tag("БРУ-К", 1106, 230, "ca"); m.arrow(1182, 214, "r", C.steam); tag("復水器へ", 1188, 224, "ra");
    p([[886, 148], [886, 256], [1038, 256]], C.steam, 4, false, [[1, 0.7]]);
    m.valve("spotV", 956, 256, "h", false, 7); tag("СПОТ 弁", 956, 228, "ca"); m.arrow(1046, 256, "r", C.steam); tag("熱交換器へ", 1050, 266, "ra");
    // 右下監視
    note("主蒸気圧", 880, 294); dig("msp", "MPa", 880, 308, 84, 4, 2);
    note("主蒸気流量", 974, 294); dig("msf", "t/h", 974, 308, 86, 4);
    note("給水流量", 1068, 294); dig("fwt", "t/h", 1068, 308, 86, 4);
    note("電気出力", 1162, 294); dig("mw", "MW", 1162, 308, 80, 4);
    m.strip("msp", 880, 346, 174, "0", "8", "MPa", 0.88);
    m.strip("msf", 1068, 346, 174, "0", "7000", "t/h");
  }

  // ---------- 盤 3: 復水・循環水 (53-21) ----------
  function pCond(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("復水器・真空破壊弁・タービン", 12, 6, "sec");
    tag("復水ポンプ CP 1〜3", 444, 6, "sec");
    tag("循環水ポンプ CW 1〜4", 874, 6, "sec");

    // 左上: 復水器 + vb
    m.box(26, 56, 204, 102, null, 2.5);
    tag("復水器", 36, 64, "eq"); note("真空度", 136, 68); dig("vac", "kPa", 136, 82, 84, 3, 1);
    m.box(68, 158, 120, 24, "#c8c5b5", 2); note("ホットウェル", 128, 164, "ca");
    p([[230, 92], [386, 92]], C.air, 4); m.valve("vb", 308, 92, "h", false, 8); tag("真空破壊弁", 308, 62, "ca"); m.arrow(384, 92, "l", C.air); tag("大気", 392, 102, "ra");
    p([[128, 182], [128, 206], [462, 206]], C.cond, 7, false, [[1, 0.55]]);

    // 左下: タービン・СПОТ・復水監視
    m.raw('<rect x="26" y="230" width="388" height="144" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("タービン発電機・СПОТ 監視", 38, 238);
    note("回転数", 44, 268); dig("rpm", "rpm", 44, 282, 108, 4);
    note("電気出力", 168, 268); dig("mw", "MW", 168, 282, 108, 4);
    note("СПОТ 流量", 292, 268); dig("spf", "t/h", 292, 282, 108, 4);
    m.strip("vac", 44, 330, 170, "0", "100", "kPa", 0.7);
    m.strip("mw", 230, 330, 170, "0", "1300", "MW");

    // 中: CP 1..3
    p([[462, 98], [462, 302]], C.cond, 7);
    [98, 200, 302].forEach(function (y, k) {
      var n = k + 1;
      p([[462, y], [744, y]], C.cond, 6, false, [[0, 0.12]]);
      m.pump(524, y, 13, "r"); m.lamp("cp" + k, 512, y + 20); tag("CP-" + n, 544, y + 18);
      m.check(586, y, "r");
      m.valve("cpD" + n, 658, y, "h", false, 8); if (k === 0) tag("吐出弁", 658, y - 28, "ca");
    });
    p([[744, 98], [744, 302]], C.cond, 7);
    p([[744, 200], [842, 200]], C.cond, 7); m.arrow(850, 200, "r", C.cond); tag("脱気器へ", 780, 174);

    // 右: CW 1..4
    p([[1224, 78], [1224, 306]], C.cw, 8); tag("取水", 1246, 50, "ra");
    [78, 154, 230, 306].forEach(function (y, k) {
      var n = k + 1;
      p([[1224, y], [932, y]], C.cw, 7, false, [[0, 0.12]]);
      m.pump(1152, y, 12, "l"); m.lamp("cw" + k, 1140, y + 18); tag("CW-" + n, 1172, y + 16);
      m.check(1088, y, "l");
      m.valve("cwD" + n, 1012, y, "h", false, 8); if (k === 0) tag("吐出弁", 1012, y - 28, "ca");
    });
    p([[932, 78], [932, 306]], C.cw, 8);
    p([[932, 192], [888, 192]], C.cw, 8); m.arrow(880, 192, "l", C.cw); tag("復水器へ", 922, 166, "ra");
    m.arrow(886, 366, "r", C.cw); tag("復水器から", 884, 338);
    p([[892, 366], [1232, 366]], C.cw, 7, false, [[0, 0.55]]); m.arrow(1242, 366, "r", C.cw); tag("放水", 1246, 374, "ra");
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v || 0)); }
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "dwin num",
    getSim: function () { return window.vverSim && window.vverSim(); },
    legend: [["hot", "1次高温"], ["cool", "1次低温"], ["steam", "主蒸気"], ["feed", "給水"], ["cond", "復水"], ["cw", "循環水"], ["eccs", "注入・ホウ酸"]],
    pages: [
      { name: "1次系・ГЦН・RHR", short: "1次系・RHR", plate: "31-21", grp: "R", dialTitle: "1次系 計器", build: pPri, ma: [], seams: [396, 862],
        dials: [
          ["p1", "1次圧力", { max: 20, major: 5, minor: 5, div: 1, unit: "MPa" }, "MPa", 4, 2],
          ["to", "炉心出口", { max: 350, major: 50, minor: 5, div: 1, unit: "℃" }, "℃", 3],
          ["fl1", "1次流量", { max: 120, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3],
          ["pzl", "加圧器水位", { max: 100, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3]
        ],
        rec: { title: "1次系 記録計", plate: "31-29", series: [
          ["p1", "1次圧力", 0, 20, "#b8321f", "MPa"], ["to", "炉心出口", 0, 350, "#27407e", "℃"],
          ["fl1", "1次流量", 0, 120, "#2f7a3e", "%"], ["pzl", "加圧器水位", 0, 100, "#8a5a14", "%"]
        ] },
        valves: [["rhrIn", "RHR 入口弁"], ["rhrOut", "RHR 出口弁"], ["pzrSpB", "スプレイ元弁"], ["porvB", "ИПУ 元弁"], ["borV", "ホウ酸注入弁"], ["dilV", "純水希釈弁"], ["hpiV", "HPI 隔離弁"], ["gzz1", "ГЗЗ-1"], ["gzz2", "ГЗЗ-2"], ["gzz3", "ГЗЗ-3"], ["gzz4", "ГЗЗ-4"]],
        lamps: [["gcnRun", "ГЦН 運転", "rd"], ["rhrOp", "RHR 開通", "am"], ["rhrBlk", "RHR 過圧", "rd"], ["hpiOn", "HPI 注入", "rd"], ["azTrip", "АЗ 作動", "rd"]],
        rightTitle: "1次系 弁操作", rightPlate: "31-25",
        secValves: ["gzz1", "gzz2", "gzz3", "gzz4", "pzrSpB", "porvB", "rhrIn", "rhrOut", "borV", "dilV", "hpiV", "ge1", "ge2", "ge3", "ge4"] },
      { name: "SG・主蒸気・給水", short: "SG・蒸気・給水", plate: "37-21", grp: "T", dialTitle: "SG・主蒸気 計器", build: pSteam, ma: ["v9bk", "v9bp", "v9ld"], seams: [420, 858],
        dials: [
          ["msp", "主蒸気圧", { max: 8, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 4, 2],
          ["msf", "主蒸気流量", { max: 8000, major: 2000, minor: 4, div: 1000, unit: "t/h" }, "t/h", 4],
          ["fwt", "給水流量", { max: 8000, major: 2000, minor: 4, div: 1000, unit: "t/h" }, "t/h", 4],
          ["mw", "電気出力", { max: 1500, major: 300, minor: 3, div: 1, unit: "MW" }, "MW", 4]
        ],
        rec: { title: "蒸気・給水 記録計", plate: "37-29", series: [
          ["msp", "主蒸気圧", 0, 8, "#b8321f", "MPa"], ["msf", "主蒸気流量", 0, 7000, "#27407e", "t/h"],
          ["fwt", "給水流量", 0, 7000, "#2f7a3e", "t/h"], ["mw", "電気出力", 0, 1300, "#8a5a14", "MW"]
        ] },
        valves: [["bzok1", "БЗОК-1"], ["bzok2", "БЗОК-2"], ["bzok3", "БЗОК-3"], ["bzok4", "БЗОК-4"], ["msByp", "暖管バイパス"], ["msDrn", "ドレン弁"], ["spotV", "СПОТ 弁"], ["fwVent", "ベント弁"], ["mfv", "ミニマムフロー"], ["fiv1", "ПГ-1 給水"], ["fiv2", "ПГ-2 給水"], ["fiv3", "ПГ-3 給水"], ["fiv4", "ПГ-4 給水"], ["fwpD1", "ПЭН-1 吐出"], ["fwpD2", "ПЭН-2 吐出"], ["fwpD3", "ПЭН-3 吐出"]],
        lamps: [["msAll", "БЗОК 全開", "rd"], ["fivAll", "給水隔離 全開", "rd"], ["fpRun", "ПЭН 運転", "rd"], ["spotOn", "СПОТ 作動", "am"], ["whAlm", "水撃警報", "rd"], ["thAlm", "熱応力 警報", "rd"]],
        rightTitle: "蒸気・給水 弁操作", rightPlate: "37-25",
        secValves: ["bzok1", "bzok2", "bzok3", "bzok4", "msByp", "msDrn", "spotV", "fiv1", "fiv2", "fiv3", "fiv4", "fwpS1", "fwpD1", "fwpS2", "fwpD2", "fwpS3", "fwpD3", "mfv", "fwVent"] },
      { name: "復水・循環水", short: "復水・循環水", plate: "53-21", grp: "T", dialTitle: "復水・循環水 計器", build: pCond, ma: ["v9hws", "v9das", "v9dps"], maTitle: "設定器・条件", seams: [432, 862],
        dials: [
          ["vac", "復水器真空", { max: 100, major: 20, minor: 4, div: 1, unit: "kPa" }, "kPa", 3, 1],
          ["rpm", "タービン回転", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "rpm" }, "rpm", 4],
          ["mw", "電気出力", { max: 1500, major: 300, minor: 3, div: 1, unit: "MW" }, "MW", 4],
          ["spf", "СПОТ 流量", { max: 200, major: 50, minor: 5, div: 1, unit: "t/h" }, "t/h", 4]
        ],
        rec: { title: "復水器・タービン 記録計", plate: "53-29", series: [
          ["vac", "復水器真空", 0, 100, "#b8321f", "kPa"], ["mw", "電気出力", 0, 1300, "#27407e", "MW"],
          ["rpm", "タービン回転", 0, 3500, "#2f7a3e", "rpm"], ["spf", "СПОТ 流量", 0, 200, "#8a5a14", "t/h"]
        ] },
        valves: [["vb", "真空破壊弁"], ["cwD1", "CW-1 吐出"], ["cwD2", "CW-2 吐出"], ["cwD3", "CW-3 吐出"], ["cwD4", "CW-4 吐出"], ["cpD1", "CP-1 吐出"], ["cpD2", "CP-2 吐出"], ["cpD3", "CP-3 吐出"]],
        lamps: [["vbShut", "破壊弁 閉", "gn"], ["cwOn", "CW 通水", "rd"], ["cpOn", "CP 運転", "rd"], ["vacOk", "真空 正常", "gn"], ["tgRun", "TG 運転", "rd"]],
        rightTitle: "復水・循環水 弁操作", rightPlate: "53-25",
        secValves: ["vb", "cwD1", "cwD2", "cwD3", "cwD4", "cpD1", "cpD2", "cpD3"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, dial = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, k;
      var bop = window.__v9bop, fc = bop && bop.fc && (bop.fc.state || bop.fc);
      dial.p1 = cl((st.p1 || 0) + n("p1", 0.02, 3), 0, 20); D.p1 = dial.p1.toFixed(2);
      dial.to = cl((st.tOut || 0) + n("to", 0.2, 3), 0, 350); D.to = f0(dial.to);
      D.ti = f0(st.tIn || 0);
      dial.fl1 = cl((st.flowFrac || 0) * 100 + n("fl1", 0.2, 2), 0, 120); D.fl1 = f0(dial.fl1);
      dial.pzl = cl((st.pzrLevel || 0) * 100, 0, 100); D.pzl = f0(dial.pzl);
      D.pw = cl((st.powerFrac || 0) * 100, 0, 150).toFixed(1); D.mwt = f0(st.thermalMW);
      D.bor = (st.boron || 0).toFixed(1); D.sub = f0(st.subcool || 0);
      var geAvg = st.ge ? (st.ge[0] + st.ge[1] + st.ge[2] + st.ge[3]) * 25 : 100;
      D.gem = f0(cl(geAvg, 0, 100));
      V.pzrSpB = v("pzrSpB"); V.porvB = v("porvB"); V.borV = v("borV"); V.dilV = v("dilV");
      V.rhrIn = v("rhrIn"); V.rhrOut = v("rhrOut"); V.hpiV = v("hpiV");
      S.rhr = { on: !!st.rhrOn && sim.pvPos("rhrIn") > 0.1 && sim.pvPos("rhrOut") > 0.1 };
      for (k = 0; k < 4; k++) {
        S["p" + k] = { on: !!st.pumpOn[k] };
        V["gzz" + (k + 1)] = v("gzz" + (k + 1)); V["ge" + (k + 1)] = v("ge" + (k + 1));
        V["bzok" + (k + 1)] = v("bzok" + (k + 1)); V["fiv" + (k + 1)] = v("fiv" + (k + 1));
        V["cwD" + (k + 1)] = v("cwD" + (k + 1));
        D["sl" + k] = (st.sgLevel[k] || 0).toFixed(2);
        S["cw" + k] = { on: fc && fc.cond && fc.cond.cw[k] ? !!fc.cond.cw[k].run : (!!st.cwOn && sim.pvPos("cwD" + (k + 1)) > 0.05) };
      }

      dial.msp = cl((st.steamP || 0) + n("msp", 0.01, 3), 0, 9); D.msp = dial.msp.toFixed(2); Mm.msp = cl(dial.msp / 8, 0, 1);
      dial.msf = cl((st.steamFlow || 0) * 3.6 + n("msf", 2, 2), 0, 7500); D.msf = f0(dial.msf); Mm.msf = cl(dial.msf / 7000, 0, 1);
      dial.fwt = cl((st.feedFlow || 0) * 3.6 + n("fwt", 2, 2), 0, 7500); D.fwt = f0(dial.fwt);
      dial.mw = cl((st.elecMW || 0) + n("mw", 0.5, 2), 0, 1300); D.mw = f0(dial.mw); Mm.mw = cl(dial.mw / 1300, 0, 1);
      dial.rpm = cl((st.rpm || 0) + n("rpm", 1, 2), 0, 3500); D.rpm = f0(dial.rpm);
      dial.vac = cl((st.vacuum || 0) + n("vac", 0.1, 3), 0, 100); D.vac = dial.vac.toFixed(1); Mm.vac = cl(dial.vac / 100, 0, 1);
      dial.spf = cl((st.spotFlow || 0) * 3.6, 0, 250); D.spf = f0(dial.spf);
      V.msByp = v("msByp"); V.msDrn = v("msDrn"); V.spotV = v("spotV"); V.mfv = v("mfv"); V.vb = v("vb");
      V.gv = { pos: cl(st.gv || 0, 0, 1) }; V.bruk = { pos: cl(st.bruK || 0, 0, 1) };
      for (k = 0; k < 3; k++) {
        V["fwpS" + (k + 1)] = v("fwpS" + (k + 1)); V["fwpD" + (k + 1)] = v("fwpD" + (k + 1));
        V["cpD" + (k + 1)] = v("cpD" + (k + 1));
        S["fp" + k] = { on: !!(st.fwOn && st.fwOn[k]) };
        S["cp" + k] = { on: fc && fc.cp && fc.cp[k] ? !!fc.cp[k].run : ((st.feedPumps || 0) > 0 && sim.pvPos("cpD" + (k + 1)) > 0.05) };
      }

      ind.gcnRun = st.pumpOn.some(Boolean);
      ind.rhrOp = sim.pvPos("rhrIn") > 0.95 && sim.pvPos("rhrOut") > 0.95;
      ind.rhrBlk = (st.p1 || 0) > 3.0 || (st.tOut || 0) > 180 || !!(st.alarms && st.alarms.RHR_OVERPRESS);
      ind.hpiOn = !!st.hpi;
      ind.azTrip = !!st.scram;
      ind.msAll = sim.pvPos("bzok1") > 0.95 && sim.pvPos("bzok2") > 0.95 && sim.pvPos("bzok3") > 0.95 && sim.pvPos("bzok4") > 0.95;
      ind.fivAll = sim.pvPos("fiv1") > 0.95 && sim.pvPos("fiv2") > 0.95 && sim.pvPos("fiv3") > 0.95 && sim.pvPos("fiv4") > 0.95;
      ind.fpRun = (st.feedPumps || 0) > 0;
      ind.spotOn = !!st.spot;
      ind.whAlm = !!(st.alarms && st.alarms.WATER_HAMMER);
      ind.vbShut = sim.pvPos("vb") < 0.05;
      ind.cwOn = !!(S.cw0.on || S.cw1.on || S.cw2.on || S.cw3.on);
      ind.cpOn = !!(S.cp0.on || S.cp1.on || S.cp2.on);
      ind.vacOk = (st.vacuum || 0) >= 85;
      ind.tgRun = !st.tgTripped && (st.rpm || 0) > 1500;
      ind.thAlm = !!(sim._pw && sim._pw.ms && sim._pw.ms.therm);
      PPValves.warmVals(D, sim._pw && sim._pw.ms, n);
      V.fwVent = v("fwVent"); D.fill = String(Math.round(100 * (1 - (sim._fill ? sim._fill.a : 0))));
      return { d: D, m: Mm, s: S, v: V, dial: dial, ind: ind };
    }
  };
})();
