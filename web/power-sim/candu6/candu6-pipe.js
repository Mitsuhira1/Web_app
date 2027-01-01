/* 5号機 CANDU 6 (加圧重水炉) の配管操作の盤 (系統盤の区画)。
 * 3 区画: 1次重水 PHT・SDC / SG・主蒸気・給水 / 復水・循環水・SDS2。
 * SDC 低圧系過圧阻止 (>2.5 MPa / >177℃)・HTP/FWP キャビ/締切保護・主蒸気暖管差圧阻止・SDS2 隔離保護を操作できる。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, D2O = "#3e78a8", HE = "#6e8e9c";

  // ---------- 盤 1: 1次重水 PHT・加圧器・SDC (31-21) ----------
  function pPht(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("カランドリア・減速材浄化", 12, 6, "sec");
    tag("1次重水ポンプ HTP 1〜4", 408, 6, "sec");
    tag("加圧器・停止時冷却 SDC", 874, 6, "sec");

    // 左: カランドリア + 減速材浄化隔離弁 modPur
    m.raw('<rect x="24" y="54" width="212" height="176" rx="22" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.box(52, 86, 156, 112, null, 2); tag("カランドリア", 130, 62, "eq ca");
    note("出力", 60, 94); dig("pw", "%", 60, 108, 66, 4, 1);
    note("熱出力", 132, 94); dig("mwt", "MW", 132, 108, 68, 4);
    note("出口温度", 60, 146); dig("to", "℃", 60, 160, 66, 3);
    note("減速材", 132, 146); dig("tm", "℃", 132, 160, 68, 3);
    p([[236, 106], [382, 106]], C.hot, 7, false, [[0, 0.5]]); tag("出口ヘッダ", 252, 80); m.arrow(388, 106, "r", C.hot); tag("SG へ", 388, 80, "ra");
    p([[382, 186], [236, 186]], C.cool, 7, false, [[0, 0.5]]); tag("入口ヘッダ", 252, 198); m.arrow(386, 186, "l", C.cool); tag("HTP から", 388, 198, "ra");
    dig("ti", "℃", 268, 134, 68, 3);

    // 減速材浄化ループ
    p([[60, 230], [60, 316], [200, 316], [200, 230]], D2O, 5, false, [[1, 0.2]]);
    m.valve("modPur", 116, 316, "h", false, 8); tag("減速材浄化弁", 116, 288, "ca");
    m.box(168, 252, 64, 36, null, 2); note("イオン交換", 200, 265, "ca");
    note("毒物濃度", 24, 344); dig("mp", "%", 86, 340, 68, 3);
    note("1次流量", 184, 344); dig("fl1", "%", 246, 340, 68, 3);

    // 中: HTP 1..4 (吸込弁・ポンプ・逆止弁・吐出弁)
    p([[426, 82], [426, 334]], C.cool, 7);
    p([[410, 208], [426, 208]], C.cool, 7); m.arrow(410, 208, "r", C.cool); tag("SG から", 432, 220);
    p([[788, 82], [788, 334]], C.cool, 7);
    [82, 166, 250, 334].forEach(function (y, k) {
      var n = k + 1;
      p([[426, y], [788, y]], C.cool, 6, false, [[0, 0.1]]);
      m.valve("htpS" + n, 492, y, "h", false, 8); if (k === 0) tag("吸込弁", 492, y - 28, "ca");
      m.pump(566, y, 12, "r"); m.lamp("p" + k, 554, y + 18); tag("HTP-" + n, 586, y + 16);
      m.check(632, y, "r");
      m.valve("htpD" + n, 706, y, "h", false, 8); if (k === 0) tag("吐出弁", 706, y - 28, "ca");
    });
    p([[788, 208], [844, 208]], C.cool, 7); m.arrow(852, 208, "r", C.cool); tag("炉心へ", 800, 222);

    // 右上: 加圧器 + pzIso + bldIso
    m.drum(894, 54, 72, 114); tag("加圧器", 930, 66, "ca");
    dig("htp", "MPa", 898, 92, 64, 4, 2); dig("pzl", "%", 898, 124, 64, 3);
    p([[966, 112], [1234, 112]], D2O, 5, false, [[0, 0.25]]);
    m.valve("pzIso", 1044, 112, "h", false, 8); tag("加圧器隔離", 1044, 82, "ca");
    m.valve("bldIso", 1154, 112, "h", false, 8); tag("抽出隔離", 1154, 82, "ca");
    m.arrow(1242, 112, "r", D2O); tag("精製系へ", 1244, 122, "ra");

    // 右下: 停止時冷却 SDC (sdcIn / SDC ポンプ / 冷却器 / sdcOut)
    m.raw('<rect x="884" y="196" width="356" height="178" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("停止時冷却系 SDC (≤2.5MPa・177℃)", 896, 204);
    p([[904, 260], [1220, 260], [1220, 336], [904, 336]], C.cw, 5, false, [[0, 0.14], [2, 0.5]]);
    m.arrow(896, 260, "r", C.cw); m.arrow(896, 336, "l", C.cw); tag("出口ヘッダ", 892, 291); tag("入口ヘッダ", 892, 348);
    m.valve("sdcIn", 958, 260, "h", false, 8); tag("SDC 入口", 958, 232, "ca");
    m.pump(1038, 260, 12, "r"); m.lamp("sdc", 1026, 278);
    m.box(1094, 238, 86, 44, "#c8c5b5", 2); note("SDC 冷却器", 1137, 254, "ca");
    m.valve("sdcOut", 1042, 336, "h", false, 8); tag("SDC 出口", 1042, 308, "ca");
    note("除熱", 1118, 289); dig("qsdc", "MW", 1118, 303, 82, 3, 1);
  }

  // ---------- 盤 2: SG・主蒸気・給水 (37-21) ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("給水ポンプ FWP 1〜3・ミニマムフロー", 12, 6, "sec");
    tag("蒸気発生器 SG 1〜4・MSIV / FIV", 432, 6, "sec");
    tag("主蒸気暖管・タービン・CSDV", 870, 6, "sec");

    // 左: FWP 1..3 + mfv
    p([[40, 86], [40, 356]], C.feed, 8); m.arrow(20, 186, "r", C.feed); tag("脱気器", 54, 202);
    [86, 186, 286].forEach(function (y, k) {
      var n = k + 1;
      p([[40, y], [374, y]], C.feed, 7, false, [[0, 0.08]]);
      m.valve("fwpS" + n, 102, y, "h", false, 8); if (k === 0) tag("吸込弁", 102, y - 28, "ca");
      m.pump(174, y, 13, "r"); m.lamp("fp" + k, 162, y + 20); tag("FWP-" + n, 194, y + 18);
      m.check(236, y, "r");
      m.valve("fwpD" + n, 302, y, "h", false, 8); if (k === 0) tag("吐出弁", 302, y - 28, "ca");
    });
    p([[374, 86], [374, 356]], C.feed, 8);
    p([[374, 356], [40, 356]], C.feed, 4, false, [[0, 0.72]]);
    m.valve("mfv", 206, 356, "h", false, 7); tag("ミニマムフロー", 206, 370, "ca");

    // 高所のベント弁 (水張りの空気抜き) と、管内の水位
    p([[374, 86], [374, 42]], C.feed, 3); m.arrow(374, 34, "u", C.feed); tag("大気へ", 374, 12, "ca"); m.valve("fwVent", 374, 62, "v", false, 7); tag("ベント弁", 360, 40, "ra");
    note("管内水位", 200, 24); dig("fill", "%", 200, 37, 76, 3);
    // 中: SG 1..4 (fiv1..4 / SG / msiv1..4)
    p([[374, 186], [452, 186]], C.feed, 7);
    p([[452, 82], [452, 334]], C.feed, 7);
    p([[824, 82], [824, 334]], C.steam, 8);
    [82, 166, 250, 334].forEach(function (y, k) {
      var n = k + 1;
      p([[452, y], [574, y]], C.feed, 6);
      m.valve("fiv" + n, 514, y, "h", false, 8); if (k === 0) tag("給水隔離弁", 514, y - 28, "ca");
      m.box(574, y - 26, 94, 52, null, 2.2); tag("SG-" + n, 621, y - 20, "ca");
      dig("sl" + k, "m", 582, y - 2, 78, 3, 2);
      p([[668, y], [824, y]], C.steam, 6);
      m.valve("msiv" + n, 746, y, "h", false, 8); if (k === 0) tag("MSIV", 746, y - 28, "ca");
    });

    // 右: 主蒸気暖管バイパス・ドレン弁 → タービン & CSDV
    p([[824, 148], [1132, 148]], C.steam, 8, false, [[0, 0.14], [0, 0.86]]);
    p([[886, 148], [886, 86], [992, 86], [992, 148]], C.steam, 3);
    m.valve("msByp", 940, 86, "h", false, 7); tag("暖管バイパス", 940, 58, "ca");
    p([[1032, 148], [1032, 82]], C.steam, 3); m.valve("msDrn", 1032, 112, "v", false, 7); tag("ドレン弁", 1048, 106); m.arrow(1032, 74, "u", C.steam); tag("復水器へ", 1044, 52, "ra");
    m.valve("gv", 1088, 148, "h", true, 8); tag("加減弁", 1088, 166, "ca");
    m.raw('<path d="M1132 118 L1236 96 V200 L1132 178 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    tag("タービン", 1184, 140, "eq ca");
    PPValves.warmDraw(m, [[882, 180], [882, 228], [1054, 54]]);   // 主蒸気管の暖管の監視
    p([[1006, 148], [1006, 242], [1166, 242]], C.steam, 5, false, [[1, 0.72]]);
    m.valve("csdv", 1086, 242, "h", true, 8); tag("CSDV", 1086, 260, "ca"); m.arrow(1176, 242, "r", C.steam); tag("復水器へ", 1180, 218, "ra");
    // 右下監視
    note("主蒸気圧", 880, 294); dig("msp", "MPa", 880, 308, 84, 4, 2);
    note("主蒸気流量", 974, 294); dig("msf", "t/h", 974, 308, 86, 4);
    note("給水流量", 1068, 294); dig("fwt", "t/h", 1068, 308, 86, 4);
    note("電気出力", 1162, 294); dig("mw", "MW", 1162, 308, 80, 4);
    m.strip("msp", 880, 346, 174, "0", "6", "MPa", 0.88);
    m.strip("msf", 1068, 346, 174, "0", "4500", "t/h");
  }

  // ---------- 盤 3: 復水・循環水・SDS2 (53-21) ----------
  function pCondSds(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("復水器・真空破壊弁・SDS2 毒物系", 12, 6, "sec");
    tag("復水ポンプ CP 1〜3", 444, 6, "sec");
    tag("循環水ポンプ CW 1〜3", 874, 6, "sec");

    // 左上: 復水器 + vb
    m.box(26, 56, 204, 102, null, 2.5);
    tag("復水器", 36, 64, "eq"); note("真空度", 136, 68); dig("vac", "kPa", 136, 82, 84, 3, 1);
    m.box(68, 158, 120, 24, "#c8c5b5", 2); note("ホットウェル", 128, 164, "ca");
    p([[230, 92], [386, 92]], C.air, 4); m.valve("vb", 308, 92, "h", false, 8); tag("真空破壊弁", 308, 62, "ca"); m.arrow(384, 92, "l", C.air); tag("大気", 392, 102, "ra");
    p([[128, 182], [128, 206], [462, 206]], C.cond, 7, false, [[1, 0.55]]);

    // 左下: SDS2 ガドリニウム毒物注入系 (He 加圧弁 sds2He + 注入隔離弁 sds2Iso)
    m.raw('<rect x="26" y="230" width="388" height="144" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("第2停止系 SDS2 (Gd 毒物注入)", 38, 238);
    m.drum(42, 276, 54, 62); note("He", 69, 300, "ca");
    p([[96, 306], [198, 306]], HE, 5); m.valve("sds2He", 148, 306, "h", false, 7); tag("He 加圧弁", 148, 278, "ca");
    m.drum(198, 276, 66, 62); note("Gd 毒物", 231, 303, "ca"); dig("s2p", "%", 204, 346, 54, 3);
    p([[264, 306], [386, 306]], C.eccs, 5); m.valve("sds2Iso", 322, 306, "h", false, 8); tag("注入隔離弁", 322, 278, "ca");
    m.arrow(394, 306, "r", C.eccs); tag("減速材へ", 398, 316, "ra");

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

    // 右: CW 1..3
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
    getSim: function () { return window.candu6Sim && window.candu6Sim(); },
    legend: [["hot", "1次重水"], ["steam", "主蒸気"], ["feed", "給水"], ["cond", "復水"], ["cw", "循環水"], ["eccs", "SDS2"]],
    pages: [
      { name: "1次重水 PHT・SDC", short: "1次系・SDC", plate: "31-21", grp: "R", dialTitle: "1次重水 計器", build: pPht, ma: [], seams: [396, 862],
        dials: [
          ["htp", "1次圧力", { max: 12, major: 3, minor: 3, div: 1, unit: "MPa" }, "MPa", 4, 2],
          ["to", "出口ヘッダ", { max: 350, major: 50, minor: 5, div: 1, unit: "℃" }, "℃", 3],
          ["fl1", "1次流量", { max: 120, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3],
          ["pzl", "加圧器水位", { max: 100, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3]
        ],
        rec: { title: "1次重水 記録計", plate: "31-29", series: [
          ["htp", "1次圧力", 0, 12, "#b8321f", "MPa"], ["to", "出口ヘッダ", 0, 350, "#27407e", "℃"],
          ["fl1", "1次流量", 0, 120, "#2f7a3e", "%"], ["pzl", "加圧器水位", 0, 100, "#8a5a14", "%"]
        ] },
        valves: [["sdcIn", "SDC 入口弁"], ["sdcOut", "SDC 出口弁"], ["pzIso", "加圧器隔離"], ["bldIso", "抽出隔離"], ["modPur", "減速材浄化"], ["htpD1", "HTP-1 吐出"], ["htpD2", "HTP-2 吐出"], ["htpD3", "HTP-3 吐出"], ["htpD4", "HTP-4 吐出"]],
        lamps: [["htpRun", "HTP 運転", "rd"], ["sdcOp", "SDC 開通", "am"], ["sdcBlk", "SDC 過圧", "rd"], ["gssOn", "保証停止", "gn"], ["sds1T", "SDS1 作動", "rd"]],
        rightTitle: "1次重水 弁操作", rightPlate: "31-25",
        secValves: ["htpS1", "htpD1", "htpS2", "htpD2", "htpS3", "htpD3", "htpS4", "htpD4", "pzIso", "bldIso", "sdcIn", "sdcOut", "modPur"] },
      { name: "SG・主蒸気・給水", short: "SG・蒸気・給水", plate: "37-21", grp: "T", dialTitle: "SG・主蒸気 計器", build: pSteam, ma: ["c8cd", "c8bp", "c8ld"], seams: [420, 858],
        dials: [
          ["msp", "主蒸気圧", { max: 6, major: 1, minor: 5, div: 1, unit: "MPa" }, "MPa", 4, 2],
          ["msf", "主蒸気流量", { max: 5000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["fwt", "給水流量", { max: 5000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["mw", "電気出力", { max: 800, major: 200, minor: 4, div: 1, unit: "MW" }, "MW", 4]
        ],
        rec: { title: "蒸気・給水 記録計", plate: "37-29", series: [
          ["msp", "主蒸気圧", 0, 6, "#b8321f", "MPa"], ["msf", "主蒸気流量", 0, 4500, "#27407e", "t/h"],
          ["fwt", "給水流量", 0, 4500, "#2f7a3e", "t/h"], ["mw", "電気出力", 0, 800, "#8a5a14", "MW"]
        ] },
        valves: [["msiv1", "MSIV-1"], ["msiv2", "MSIV-2"], ["msiv3", "MSIV-3"], ["msiv4", "MSIV-4"], ["msByp", "暖管バイパス"], ["msDrn", "ドレン弁"], ["fwVent", "ベント弁"], ["mfv", "ミニマムフロー"], ["fiv1", "SG-1 給水"], ["fiv2", "SG-2 給水"], ["fiv3", "SG-3 給水"], ["fiv4", "SG-4 給水"], ["fwpD1", "FWP-1 吐出"], ["fwpD2", "FWP-2 吐出"], ["fwpD3", "FWP-3 吐出"]],
        lamps: [["msAll", "MSIV 全開", "rd"], ["fivAll", "FIV 全開", "rd"], ["fpRun", "FWP 運転", "rd"], ["tgRun", "TG 運転", "rd"], ["whAlm", "水撃警報", "rd"], ["thAlm", "熱応力 警報", "rd"]],
        rightTitle: "蒸気・給水 弁操作", rightPlate: "37-25",
        secValves: ["msiv1", "msiv2", "msiv3", "msiv4", "msByp", "msDrn", "fiv1", "fiv2", "fiv3", "fiv4", "fwpS1", "fwpD1", "fwpS2", "fwpD2", "fwpS3", "fwpD3", "mfv", "fwVent"] },
      { name: "復水・循環水・SDS2", short: "復水・CW・SDS2", plate: "53-21", grp: "T", dialTitle: "復水・循環水 計器", build: pCondSds, ma: ["c8hws", "c8das", "c8dps"], maTitle: "設定器・条件", seams: [432, 862],
        dials: [
          ["vac", "復水器真空", { max: 100, major: 20, minor: 4, div: 1, unit: "kPa" }, "kPa", 3, 1],
          ["rpm", "タービン回転", { max: 2000, major: 500, minor: 5, div: 1, unit: "rpm" }, "rpm", 4],
          ["mw", "電気出力", { max: 800, major: 200, minor: 4, div: 1, unit: "MW" }, "MW", 4],
          ["tm", "減速材温度", { max: 100, major: 20, minor: 4, div: 1, unit: "℃" }, "℃", 3]
        ],
        rec: { title: "復水器・タービン 記録計", plate: "53-29", series: [
          ["vac", "復水器真空", 0, 100, "#b8321f", "kPa"], ["mw", "電気出力", 0, 800, "#27407e", "MW"],
          ["rpm", "タービン回転", 0, 2000, "#2f7a3e", "rpm"], ["tm", "減速材温度", 0, 100, "#8a5a14", "℃"]
        ] },
        valves: [["vb", "真空破壊弁"], ["sds2Iso", "SDS2 隔離弁"], ["sds2He", "SDS2 He弁"], ["cwD1", "CW-1 吐出"], ["cwD2", "CW-2 吐出"], ["cwD3", "CW-3 吐出"], ["cpD1", "CP-1 吐出"], ["cpD2", "CP-2 吐出"], ["cpD3", "CP-3 吐出"]],
        lamps: [["vbShut", "破壊弁 閉", "gn"], ["cwOn", "CW 通水", "rd"], ["cpOn", "CP 運転", "rd"], ["vacOk", "真空 正常", "gn"], ["sds2Ok", "SDS2 待機", "gn"]],
        rightTitle: "復水・SDS2 弁操作", rightPlate: "53-25",
        secValves: ["vb", "sds2He", "sds2Iso", "cwD1", "cwD2", "cwD3", "cpD1", "cpD2", "cpD3"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, dial = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, k;
      var bop = window.__c8bop, fc = bop && bop.fc && (bop.fc.state || bop.fc);
      dial.htp = cl((st.htP || 0) + n("htp", 0.02, 3), 0, 13); D.htp = dial.htp.toFixed(2);
      dial.to = cl((st.tOut || 0) + n("to", 0.2, 3), 0, 350); D.to = f0(dial.to);
      D.ti = f0(st.tIn || 0);
      dial.fl1 = cl((st.flowFrac || 0) * 100 + n("fl1", 0.2, 2), 0, 120); D.fl1 = f0(dial.fl1);
      dial.pzl = cl((st.pzrLevel || 0) * 100, 0, 100); D.pzl = f0(dial.pzl);
      dial.tm = cl((st.tMod || 0) + n("tm", 0.2, 4), 0, 120); D.tm = f0(dial.tm);
      D.pw = cl((st.powerFrac || 0) * 100, 0, 150).toFixed(1); D.mwt = f0(st.thermalMW);
      D.mp = f0(cl((st.modPoison || 0) * 100, 0, 100)); D.qsdc = (st.qSdc || 0).toFixed(1);
      D.s2p = f0(cl((st.sds2 || 0) * 100, 0, 100));
      V.pzIso = v("pzIso"); V.bldIso = v("bldIso"); V.sdcIn = v("sdcIn"); V.sdcOut = v("sdcOut"); V.modPur = v("modPur");
      S.sdc = { on: !!st.sdcOn && sim.pvPos("sdcIn") > 0.1 && sim.pvPos("sdcOut") > 0.1 };
      for (k = 0; k < 4; k++) {
        S["p" + k] = { on: !!st.pumpOn[k] };
        V["htpS" + (k + 1)] = v("htpS" + (k + 1)); V["htpD" + (k + 1)] = v("htpD" + (k + 1));
        V["msiv" + (k + 1)] = v("msiv" + (k + 1)); V["fiv" + (k + 1)] = v("fiv" + (k + 1));
        D["sl" + k] = (st.sgLevel[k] || 0).toFixed(2);
      }

      dial.msp = cl((st.steamP || 0) + n("msp", 0.01, 3), 0, 7); D.msp = dial.msp.toFixed(2); Mm.msp = cl(dial.msp / 6, 0, 1);
      dial.msf = cl((st.steamFlow || 0) * 3.6 + n("msf", 2, 2), 0, 4800); D.msf = f0(dial.msf); Mm.msf = cl(dial.msf / 4500, 0, 1);
      dial.fwt = cl((st.feedFlow || 0) * 3.6 + n("fwt", 2, 2), 0, 4800); D.fwt = f0(dial.fwt);
      dial.mw = cl((st.elecMW || 0) + n("mw", 0.5, 2), 0, 800); D.mw = f0(dial.mw);
      dial.rpm = cl((st.rpm || 0) + n("rpm", 1, 2), 0, 2200);
      dial.vac = cl((st.vacuum || 0) + n("vac", 0.1, 3), 0, 101.3); D.vac = dial.vac.toFixed(1);
      V.msByp = v("msByp"); V.msDrn = v("msDrn"); V.mfv = v("mfv"); V.vb = v("vb");
      V.sds2He = v("sds2He"); V.sds2Iso = v("sds2Iso");
      V.gv = { pos: cl(st.gv || 0, 0, 1) }; V.csdv = { pos: cl(st.csdv || 0, 0, 1) };
      for (k = 0; k < 3; k++) {
        V["fwpS" + (k + 1)] = v("fwpS" + (k + 1)); V["fwpD" + (k + 1)] = v("fwpD" + (k + 1));
        V["cwD" + (k + 1)] = v("cwD" + (k + 1)); V["cpD" + (k + 1)] = v("cpD" + (k + 1));
        S["fp" + k] = { on: !!(st.fwOn && st.fwOn[k]) };
        S["cw" + k] = { on: fc && fc.cond && fc.cond.cw[k] ? !!fc.cond.cw[k].run : (!!sim.cwOn && sim.pvPos("cwD" + (k + 1)) > 0.05) };
        S["cp" + k] = { on: fc && fc.cp && fc.cp[k] ? !!fc.cp[k].run : ((st.feedPumps || 0) > 0 && sim.pvPos("cpD" + (k + 1)) > 0.05) };
      }

      ind.htpRun = st.pumpOn.some(Boolean);
      ind.sdcOp = sim.pvPos("sdcIn") > 0.95 && sim.pvPos("sdcOut") > 0.95;
      ind.sdcBlk = (st.htP || 0) > 2.5 || (st.tCool || 0) > 177 || !!(st.alarms && st.alarms.SDC_OVERPRESS);
      ind.gssOn = !!st.gss;
      ind.sds1T = !!st.sds1Tripped;
      ind.msAll = sim.pvPos("msiv1") > 0.95 && sim.pvPos("msiv2") > 0.95 && sim.pvPos("msiv3") > 0.95 && sim.pvPos("msiv4") > 0.95;
      ind.fivAll = sim.pvPos("fiv1") > 0.95 && sim.pvPos("fiv2") > 0.95 && sim.pvPos("fiv3") > 0.95 && sim.pvPos("fiv4") > 0.95;
      ind.fpRun = (st.feedPumps || 0) > 0;
      ind.tgRun = !st.tgTripped && (st.rpm || 0) > 900;
      ind.whAlm = !!(st.alarms && st.alarms.WATER_HAMMER);
      ind.vbShut = sim.pvPos("vb") < 0.05;
      ind.cwOn = !!(S.cw0.on || S.cw1.on || S.cw2.on);
      ind.cpOn = !!(S.cp0.on || S.cp1.on || S.cp2.on);
      ind.vacOk = (st.vacuum || 0) >= 80;
      ind.sds2Ok = sim.pvPos("sds2Iso") > 0.95 && !st.sds2Tripped;
      ind.thAlm = !!(sim._pw && sim._pw.ms && sim._pw.ms.therm);
      PPValves.warmVals(D, sim._pw && sim._pw.ms, n);
      V.fwVent = v("fwVent"); D.fill = String(Math.round(100 * (1 - (sim._fill ? sim._fill.a : 0))));
      return { d: D, m: Mm, s: S, v: V, dial: dial, ind: ind };
    }
  };
})();
