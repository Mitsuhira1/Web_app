/* 2号機(PWR 412型)の配管操作の盤(系統盤の区画)。案B(上=ワイド高密度ミミック 1264×400 / 下=丸計器4連・紙記録計・弁状態/条件灯・調節計)。
 * 弁の構成は Westinghouse 4 ループ型にならう。弁の計算は js/plants/engine-pwr.js(pipe-valves.js)。
 * 盤番号 21-21〜24-21 は手順書(tools/manual/pwr)と一致させる。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, SY = [84, 164, 244, 324];
  var EN = {
    "主蒸気": "MAIN STEAM", "主給水": "MAIN FEED", "補助給水": "AUX FEED", "加圧器・CVCS": "PZR / CVCS",
    "大気へ": "TO ATM", "タービンへ": "TO TURBINE", "復水器": "CONDENSER", "ダンプ弁": "DUMP V", "ガバナ弁": "GOV V", "高圧タービン": "HP TURBINE",
    "SG 圧力": "SG PRESS", "逃がし弁": "RELIEF V", "ダンプ": "DUMP", "脱気器": "DEAERATOR", "給水調節弁": "FEED REG V", "高圧加熱器": "HP HEATER",
    "給水": "FEED", "主給水隔離弁": "FEED ISOL V", "吸込弁": "SUCTION V", "吐出弁": "DISCH V", "復水タンク": "COND STORAGE", "蒸気入口弁": "STEAM ADMIT V",
    "主蒸気から": "FROM MAIN STEAM", "主蒸気母管から": "FROM MS HEADER", "出口弁": "OUTLET V", "SG 水位": "SG LEVEL", "加圧器": "PRESSURIZER", "逃がしタンク": "RELIEF TANK",
    "元弁": "BLOCK V", "SG へ": "TO SG", "低温側から": "FROM COLD LEG", "低温側へ": "TO COLD LEG", "計器": "INSTRUMENTS", "スプレイ弁": "SPRAY V", "一次冷却材 低温側": "RCS COLD LEG", "一次冷却材 高温側": "RCS HOT LEG", "抽出": "LETDOWN",
    "充てん": "CHARGING", "体積制御タンク": "VCT", "充てんポンプ": "CHARGING PUMP", "補給": "MAKEUP", "一次圧力": "RCS PRESS", "加圧器水位": "PZR LEVEL",
    "ホウ素": "BORON", "平均温度": "T AVG", "再生熱交換器": "REGEN HX", "隔離弁": "ISOL V", "タービン動": "TURBINE-DRIVEN", "電動": "MOTOR",
    "蒸気発生器 SG 1〜4": "STEAM GEN SG 1-4", "格納容器貫通・MSIV": "CV PENET / MSIV", "タービン・復水器": "TURBINE / COND",
    "格納容器 CV-1": "CONTAINMENT CV-1", "高圧": "HP", "低圧": "LP", "発電機": "GENERATOR", "回転数": "SPEED", "真空": "VACUUM",
    "主蒸気 計器": "MS INSTRUMENTS", "主蒸気 記録計": "MS RECORDER", "調節弁・隔離状態": "VALVE / ISOL",
    "脱気器・主給水ポンプ": "DA / MAIN FEED PUMPS", "高圧加熱器・給水調節弁": "HP HTR / FCV", "格納容器貫通・SG 給水": "CV PENET / SG FEED",
    "主給水 計器": "MFW INSTRUMENTS", "主給水 記録計": "MFW RECORDER", "調節弁・給水状態": "VALVE / FEED",
    "給水温度": "FW TEMP", "脱気器圧力": "DA PRESS", "主蒸気圧力": "MS PRESS", "自動起動条件": "AUTO START COND", "SG 平均水位": "SG AVG LVL", "吐出母管流量": "DISCH HDR FLOW",
    "水源・CST": "WATER / CST", "補助給水ポンプ室": "AFW PUMP ROOM", "補助建屋 AFW ポンプ室": "AUX BLDG AFW ROOM",
    "復水貯蔵タンク": "COND STORAGE TANK", "水位": "LEVEL", "吸込母管": "SUCT HDR", "吐出母管": "DISCH HDR",
    "電動 50%": "MOTOR 50%", "タービン動 100%": "TURB 100%", "補助給水 計器": "AFW INSTRUMENTS", "補助給水 記録計": "AFW RECORDER", "弁 状態・起動条件": "VALVES / COND",
    "一次冷却材・加圧器 PZR": "RCS / PRESSURIZER", "加圧器逃がし系 PRT": "PZR RELIEF / PRT", "化学体積制御系 CVCS": "CVCS SYSTEM",
    "ヒータ": "HEATER", "低温側": "COLD LEG", "高温側": "HOT LEG", "加圧器・CVCS 計器": "PZR / CVCS INST", "加圧器・CVCS 記録計": "PZR / CVCS REC", "弁 状態・制御条件": "VALVES / CTRL",
    "MSIV 全開": "MSIV OPEN", "逃がし 自動": "ARV AUTO", "P-14 隔離": "P-14 ISOL", "TG 運転": "TG RUN",
    "FIV 全開": "FIV OPEN", "MFP 運転": "MFP RUN", "給水 自動": "FW AUTO",
    "出口弁 全開": "OUT OPEN", "CST 正常": "CST OK", "SG水位 低": "SG LVL LO", "主給水 喪失": "MFW LOST", "TD弁 開": "TD V OPEN", "AFW 運転": "AFW RUN",
    "元弁 全開": "BLK OPEN", "PORV 閉": "PORV SHUT", "抽出 開": "LTD OPEN", "充てん 開": "CHG OPEN", "ヒータ 入": "HTR ON", "スプレイ 作動": "SPRAY ON",
    "SG-1 出口弁": "SG-1 OUT V", "SG-2 出口弁": "SG-2 OUT V", "SG-3 出口弁": "SG-3 OUT V", "SG-4 出口弁": "SG-4 OUT V",
    "抽出隔離弁": "LETDOWN V", "充てん隔離弁": "CHARGING V", "PORV 元弁 1": "PORV BLK 1", "PORV 元弁 2": "PORV BLK 2",
    "暖管バイパス": "WARMUP BYP", "ドレン弁": "DRAIN V", "ミニマムフロー": "MIN FLOW"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  function sgBox(m, x, y, k) {
    m.raw('<rect x="' + x + '" y="' + (y - 32) + '" width="110" height="64" rx="14" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M' + (x + 14) + " " + (y + 30) + " V" + (y - 10) + " A14 12 0 0 1 " + (x + 42) + " " + (y - 10) + " V" + (y + 30) + '" fill="none" stroke="#9b988b" stroke-width="1.8"/>');
    m.tag("SG-" + k, x + 26, y - 26, "eq ca");
    m.dig("sgl" + (k - 1), "%", x + 52, y - 24, 52, 3);
    m.dig("sgp" + (k - 1), "MPa", x + 42, y + 4, 64, 3, 2);
  }

  // ---------- 盤 1: 主蒸気 (21-21) ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    PPValves.warmDraw(m, [[944, 22], [1030, 22], [1140, 22]]);   // 主蒸気管の暖管の監視
    tag("蒸気発生器 SG 1〜4", 12, 6, "sec"); tag("格納容器貫通・MSIV", 478, 6, "sec"); tag("タービン・復水器", 792, 6, "sec");
    m.raw('<rect x="14" y="24" width="444" height="362" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 CV-1", 448, 370, "ra");
    SY.forEach(function (y, k) {
      sgBox(m, 26, y, k + 1);
      p([[136, y], [760, y]], C.steam, 6, false, [[0, 0.72]]);
      p([[168, y], [168, y - 30], [386, y - 30]], C.steam, 4); m.arrow(394, y - 30, "r", C.steam);
      m.valve("arvB" + (k + 1), 214, y - 30, "h", false, 7); tag("元弁", 214, y - 56, "ca");
      m.valve("arv" + (k + 1), 290, y - 30, "h", true, 7); tag("ARV-" + (k + 1), 342, y - 50, "ca");
      if (k === 0) tag("大気へ", 400, y - 38);
      m.valve("msiv" + (k + 1), 544, y, "h", false, 9); tag("MSIV-" + (k + 1), 544, y - 28, "ca");
      dig("sf" + k, "t/h", 614, y - 11, 82, 4);
    });
    // 暖管・均圧バイパス弁 (SG-4 上流 → 主蒸気母管下流) & 主蒸気ドレン弁
    p([[494, 324], [494, 370], [760, 370], [760, 338]], C.steam, 4);
    m.valve("msByp", 574, 370, "h", false, 7); tag("暖管バイパス", 574, 344, "ca");
    p([[760, 244], [860, 244], [860, 272]], C.steam, 4); m.arrow(860, 278, "d", C.steam);
    m.valve("msDrn", 820, 244, "h", false, 7); tag("ドレン弁", 820, 218, "ca");
    // 集合母管 → ガバナ弁 → HP/LP タービン・発電機
    p([[760, SY[0]], [760, SY[3]]], C.steam, 8);
    p([[760, 164], [872, 164], [872, 128]], C.steam, 7, false, [[0, 0.25]]);
    m.valve("tcv", 818, 164, "h", true, 9); tag("ガバナ弁", 818, 122, "ca");
    m.raw('<path d="M852 146 H1238" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M862 126 L944 108 V184 L862 166 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 902, 139, "ca");
    p([[926, 112], [926, 78], [998, 78], [998, 112]], C.reheat, 5);
    m.drum(934, 68, 56, 20); note("MSR", 962, 73, "ca");
    m.raw('<path d="M984 118 L1106 88 V204 L984 174 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("低圧", 1046, 139, "ca");
    m.box(1134, 114, 102, 64, null, 2.5); tag("発電機", 1185, 122, "eq ca"); dig("mw", "MWe", 1142, 146, 86, 4);
    note("主蒸気", 864, 192); dig("tf", "t/h", 864, 206, 86, 4);
    note("回転数", 1142, 192); dig("rpm", "rpm", 1142, 206, 86, 4);
    // 排気 & ダンプ弁 → 復水器
    p([[1046, 190], [1046, 286]], C.steam, 14);
    p([[760, 324], [760, 338], [920, 338]], C.steam, 6, false, [[1, 0.25]]);
    m.valve("dump", 844, 338, "h", true, 9); tag("ダンプ弁", 844, 296, "ca");
    m.box(920, 286, 316, 76, null, 2.5);
    m.raw('<path d="M944 304 H1212 M944 316 H1212 M944 328 H1212 M944 340 H1212" stroke="#2a8a86" stroke-width="1.3" opacity=".36"/>');
    tag("復水器", 932, 294, "eq");
    note("ダンプ", 1018, 296); dig("df", "t/h", 1018, 310, 84, 4);
    note("真空", 1124, 296); dig("vac", "kPa", 1124, 310, 84, 3, 1);
  }

  // ---------- 盤 2: 主給水 (22-21) ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig, PY = [148, 286];
    tag("脱気器・主給水ポンプ", 12, 6, "sec"); tag("高圧加熱器・給水調節弁", 514, 6, "sec"); tag("格納容器貫通・SG 給水", 868, 6, "sec");
    m.raw('<rect x="864" y="28" width="384" height="358" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 CV-1", 874, 368);

    m.drum(24, 46, 190, 42); tag("脱気器", 40, 58, "eq"); dig("dal", "m", 128, 56, 66, 3, 2);
    p([[102, 88], [102, 286]], C.feed, 7);
    // ミニマムフロー再循環 (MFP-1/2 吐出逆止弁下流 → 脱気器へ戻り)
    p([[324, 148], [324, 68], [214, 68]], C.feed, 3);
    m.valve("mfv1", 272, 68, "h", false, 7); tag("MFV-1", 272, 42, "ca");
    p([[324, 286], [324, 360], [56, 360], [56, 88]], C.feed, 3);
    m.valve("mfv2", 272, 360, "h", false, 7); tag("MFV-2", 272, 334, "ca"); tag("ミニマムフロー", 156, 344, "ca");
    PY.forEach(function (y, k) {
      p([[102, y], [490, y]], C.feed, 6, false, [[0, 0.14], [0, 0.88]]);
      m.valve("fwpS" + (k + 1), 166, y, "h", false, 9); tag("吸込弁", 166, y - 28, "ca");
      m.pump(242, y, 14, "r"); tag("MFP-" + (k + 1), 226, y + 20); m.lamp("fwp" + (k + 1), 270, y + 22);
      m.check(302, y, "r");
      m.valve("fwpD" + (k + 1), 360, y, "h", false, 9); tag("吐出弁", 360, y - 28, "ca");
      dig("fp" + k, "t/h", 398, y - 34, 84, 4); m.strip("fp" + k, 398, y + 10, 84, "0", "5", "×10³");
    });
    p([[490, PY[0]], [490, PY[1]]], C.feed, 8);
    p([[490, 216], [898, 216]], C.feed, 8, false, [[0, 0.45], [0, 0.88]]);
    // 高所のベント弁 (水張りの空気抜き) と、管内の水位
    p([[490, 148], [490, 72]], C.feed, 3); m.arrow(490, 64, "u", C.feed); m.valve("fwVent", 490, 106, "v", false, 7); tag("ベント弁", 476, 84, "ra");
    note("管内水位", 398, 28); dig("fill", "%", 398, 41, 76, 3);
    // 高圧加熱器の上部監視(空きスペース活用: 脱気器圧力・給水温度)
    note("脱気器圧力", 548, 72); dig("dap", "MPa", 548, 86, 86, 3, 2);
    note("給水温度", 662, 72); dig("ftC", "℃", 662, 86, 86, 3);
    m.box(534, 184, 114, 64, null, 2.2);
    m.raw('<path d="M548 198 H634 L548 216 H634 L548 234 H634" fill="none" stroke="#c0392b" stroke-width="1.4" opacity=".5"/>');
    tag("高圧加熱器", 591, 254, "ca");
    m.valve("fcv", 734, 216, "h", true, 9); tag("給水調節弁", 734, 172, "ca"); tag("FCV-37", 734, 232, "ca");
    note("給水", 548, 286); dig("fwt", "t/h", 548, 300, 92, 4); m.strip("fwt", 650, 302, 130, "0", "8", "×10³ t/h");
    p([[898, SY[0]], [898, SY[3]]], C.feed, 8);
    SY.forEach(function (y, k) {
      p([[898, y], [1130, y]], C.feed, 6, false, [[0, 0.7]]);
      m.valve("fiv" + (k + 1), 958, y, "h", false, 9); tag("FIV-" + (k + 1), 958, y - 28, "ca");
      dig("ff" + k, "t/h", 1018, y - 11, 82, 4);
      sgBox(m, 1130, y, k + 1);
    });
  }

  // ---------- 盤 3: 補助給水 (23-21) ----------
  function pAfw(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig, PY = [92, 198, 304];
    tag("水源・CST", 12, 6, "sec"); tag("補助給水ポンプ室", 400, 6, "sec"); tag("格納容器貫通・SG 給水", 866, 6, "sec");
    m.raw('<rect x="396" y="28" width="446" height="354" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("補助建屋 AFW ポンプ室", 832, 32, "ra");
    m.raw('<rect x="862" y="28" width="386" height="354" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 CV-1", 872, 366);

    // 大気圧タンク CST-1(タンク内は CST 水位のみを表示)
    m.box(24, 96, 140, 210, null, 2.5);
    m.raw('<rect x="26" y="138" width="136" height="166" fill="#bfd0dc" opacity=".55"/>');
    m.raw('<path d="M26 138 H162" stroke="#2f5f9e" stroke-width="2" stroke-dasharray="4 3"/>');
    tag("復水貯蔵タンク", 94, 104, "eq ca"); tag("CST-1", 94, 124, "ca");
    note("水位", 38, 178); dig("cstL", "%", 38, 192, 84, 3);
    m.strip("cstL", 38, 222, 112, "0", "100", "%", null, 0.2);

    // 自動起動条件(SG 平均水位を CST の外・上部空きに明示)
    m.raw('<rect x="180" y="42" width="128" height="86" fill="none" stroke="#767a70" stroke-width="1.3" stroke-dasharray="5 3"/>');
    tag("自動起動条件", 190, 48);
    note("SG 平均水位", 190, 76); dig("sgl", "%", 190, 90, 86, 3);

    p([[164, 200], [320, 200]], C.cond, 8, false, [[0, 0.5]]);
    note("吸込母管", 190, 152); dig("afwt", "t/h", 190, 166, 84, 3);
    p([[320, PY[0]], [320, PY[2]]], C.cond, 8);
    PY.forEach(function (y, k) {
      p([[320, y], [744, y]], C.feed, 6, false, [[0, 0.25], [0, 0.85]]);
      m.pump(498, y, 15, "r"); m.check(580, y, "r");
      if (k < 2) {
        tag("AFP-" + (k + 1), 482, y + 20); m.lamp("afp" + (k + 1), 536, y + 22);
      } else {
        // TDAFP 銘板を駆動蒸気縦管(x=498)の右側へ逃がしてかぶりを解消
        tag("TDAFP", 510, y + 20); m.lamp("tdp", 564, y + 22);
      }
      tag(k < 2 ? "電動 50%" : "タービン動 100%", 462, y - 34);
      dig("ap" + k, "t/h", 614, y - 28, 84, 3);
      m.strip("ap" + k, 614, y + 8, 84, "0", "250", "t/h");
    });

    p([[40, 360], [498, 360], [498, 320]], C.steam, 6, false, [[0, 0.16], [0, 0.72]]);
    m.arrow(32, 360, "r", C.steam); tag("主蒸気母管から", 24, 336);
    m.valve("afwTs", 232, 360, "h", false, 9); tag("蒸気入口弁", 232, 328, "ca");
    note("主蒸気圧力", 296, 312); dig("tsP", "MPa", 296, 326, 80, 3, 2);

    p([[744, PY[0]], [744, PY[2]]], C.feed, 8);
    p([[744, 198], [896, 198]], C.feed, 8, false, [[0, 0.55]]);
    note("吐出母管流量", 750, 134); dig("afwt", "t/h", 750, 148, 82, 3);

    p([[896, SY[0]], [896, SY[3]]], C.feed, 8);
    SY.forEach(function (y, k) {
      p([[896, y], [1130, y]], C.feed, 6, false, [[0, 0.68]]);
      m.valve("afwD" + (k + 1), 960, y, "h", false, 9); tag("AFW-D" + (k + 1), 960, y - 28, "ca");
      dig("af" + k, "t/h", 1018, y - 11, 78, 3);
      sgBox(m, 1130, y, k + 1);
    });
  }

  // ---------- 盤 4: 加圧器・CVCS (24-21) ----------
  function pPzr(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig, RY = [104, 174];
    tag("一次冷却材・加圧器 PZR", 12, 6, "sec"); tag("加圧器逃がし系 PRT", 408, 6, "sec"); tag("化学体積制御系 CVCS", 848, 6, "sec");
    m.raw('<rect x="14" y="28" width="820" height="356" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 CV-1", 824, 366, "ra");

    // 低温側 → スプレイ弁 → 加圧器(y=62 にして傘と「スプレイ弁」の余白を確保)
    p([[28, 62], [308, 62], [308, 78]], C.cool, 6, false, [[0, 0.25]]);
    tag("一次冷却材 低温側", 24, 72); dig("tcold", "℃", 28, 92, 84, 4, 1);
    m.valve("spray", 204, 62, "h", true, 8); tag("スプレイ弁", 204, 24, "ca");
    // 加圧器本体(丸み容器＋ヒータ記号＋パイロット灯＋水位/圧力)
    m.raw('<rect x="266" y="78" width="84" height="196" rx="26" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M286 244 L294 236 L302 244 L310 236 L318 244 L326 236 L334 244" fill="none" stroke="' + m.INK + '" stroke-width="1.8"/>');
    tag("PZR", 308, 92, "eq ca"); tag("加圧器", 322, 282);
    m.pilot("htr", 303, 254, "a"); note("ヒータ", 258, 254, "ra");
    note("一次圧力", 156, 114); dig("pzp", "MPa", 156, 128, 86, 3, 2); m.strip("pzp", 156, 154, 86, "0", "20", "MPa", 0.8);
    note("加圧器水位", 156, 186); dig("pzl", "%", 156, 200, 86, 3); m.strip("pzl", 156, 226, 86, "0", "100", "%", 0.85, 0.17);
    // サージ管 → 高温側母管
    p([[308, 274], [308, 326]], C.cool, 8);
    p([[28, 326], [778, 326]], C.hot, 9, false, [[0, 0.14], [0, 0.65]]); m.arrow(792, 326, "r", C.hot); tag("SG へ", 772, 338, "ca");
    tag("一次冷却材 高温側", 24, 338); dig("thot", "℃", 28, 356, 84, 4, 1);
    note("平均温度", 412, 338); dig("tav", "℃", 412, 352, 84, 4, 1);

    // PORV 2 系列 → 逃がしタンク PRT
    RY.forEach(function (y, k) {
      p([[350, y], [648, y]], C.steam, 5, false, [[0, 0.84]]);
      m.valve("porvB" + (k + 1), 446, y, "h", false, 9); tag("元弁", 446, y - 28, "ca");
      m.valve("porv" + (k + 1), 548, y, "h", false, 9); tag("PORV-" + (k + 1), 548, y - 28, "ca");
    });
    m.box(648, 80, 166, 126, null, 2.5);
    m.raw('<rect x="650" y="162" width="162" height="42" fill="#bfd0dc" opacity=".5"/>');
    tag("逃がしタンク", 731, 90, "eq ca"); tag("PRT", 731, 112, "ca");
    dig("prtp", "kPa", 688, 138, 86, 3);

    // 右ブロック: CVCS 抽出(低温側から) → 再生熱交換器 → VCT → 充てんポンプ → 充てん隔離弁(低温側へ)
    // 「抽出」「隔離弁」を弁の左側へ、「低温側から」を管の下側へ配置し EN/RU でも完全分離
    p([[866, 326], [920, 326], [920, 140], [1050, 140]], C.boron, 5, false, [[1, 0.5]]); m.arrow(858, 326, "r", C.boron); tag("低温側から", 848, 336);
    m.valve("ltd", 920, 250, "v", false, 9); tag("抽出", 908, 236, "ra"); tag("隔離弁", 908, 252, "ra");
    m.box(890, 166, 60, 44, null, 2);
    m.raw('<path d="M900 176 H940 L900 188 H940 L900 200 H940" fill="none" stroke="#6c4f8a" stroke-width="1.3" opacity=".6"/>');
    tag("再生熱交換器", 958, 180);
    m.box(1050, 102, 166, 76, null, 2.5);
    m.raw('<rect x="1052" y="138" width="162" height="38" fill="#cfc2dc" opacity=".5"/>');
    tag("体積制御タンク", 1133, 110, "eq ca"); tag("VCT", 1133, 132, "ca");
    p([[1133, 62], [1133, 102]], C.boron, 4); m.arrow(1133, 56, "d", C.boron); tag("補給", 1150, 56);
    p([[1133, 178], [1133, 366], [866, 366]], C.boron, 5, false, [[1, 0.6]]); m.arrow(856, 366, "l", C.boron); tag("低温側へ", 848, 376);
    m.pump(1133, 240, 14, "d"); tag("充てんポンプ", 1154, 224); m.lamp("chp", 1154, 244);
    m.valve("chg", 1020, 366, "h", false, 9); tag("充てん隔離弁", 1020, 334, "ca");
    note("ホウ素", 992, 212); dig("bor", "ppm", 992, 226, 92, 4); m.strip("bor", 992, 254, 92, "0", "2500", "ppm");
  }

  function R(sim) { return (sim.def && sim.def.mdotSteamRatedKgS ? sim.def.mdotSteamRatedKgS : 1885) * 3.6; }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "dwin num",
    legend: [["steam", "蒸気"], ["feed", "給水"], ["cond", "復水"], ["cool", "冷却材"], ["hot", "高温側"], ["boron", "ホウ素"]],
    pages: [
      { name: "主蒸気", short: "主蒸気", plate: "21-21", grp: "T", dialTitle: "主蒸気 計器", build: pSteam, ma: ["arv"], seams: [466, 780],
        dials: [
          ["tf", "主蒸気", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["arv", "逃がし弁", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["df", "ダンプ", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["sgp", "SG 圧力", { max: 10, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 3, 2]
        ],
        rec: { title: "主蒸気 記録計", plate: "21-29", series: [
          ["tf", "主蒸気", 0, 8000, "#b8321f"], ["sgp", "SG 圧力", 0, 10, "#27407e"],
          ["df", "ダンプ", 0, 4000, "#2f7a3e"], ["arv", "逃がし弁", 0, 4000, "#8a5a14"]
        ] },
        valves: [["msiv1", "MSIV-1"], ["msiv2", "MSIV-2"], ["msiv3", "MSIV-3"], ["msiv4", "MSIV-4"], ["msByp", "暖管バイパス"], ["msDrn", "ドレン弁"]],
        lamps: [["msivAll", "MSIV 全開", "rd"], ["arvAuto", "逃がし 自動", "gn"], ["p14", "P-14 隔離", "rd"], ["tgRun", "TG 運転", "rd"], ["thAlm", "熱応力 警報", "rd"]],
        rightTitle: "調節弁・隔離状態", rightPlate: "21-25", secValves: ["msiv1", "msiv2", "msiv3", "msiv4", "msByp", "msDrn", "arvB1", "arvB2", "arvB3", "arvB4"] },
      { name: "主給水", short: "主給水", plate: "22-21", grp: "T", dialTitle: "主給水 計器", build: pFeed, ma: ["fw"], seams: [502, 856],
        dials: [
          ["fwt", "給水", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["fp0", "MFP-1", { max: 5000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["fp1", "MFP-2", { max: 5000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["sgl", "SG 水位", { max: 150, major: 50, minor: 5, div: 1, unit: "%" }, "%", 3]
        ],
        rec: { title: "主給水 記録計", plate: "22-29", series: [
          ["fwt", "給水", 0, 8000, "#b8321f"], ["sgl", "SG 水位", 0, 150, "#27407e"],
          ["fp0", "MFP-1", 0, 5000, "#2f7a3e"], ["fp1", "MFP-2", 0, 5000, "#8a5a14"]
        ] },
        valves: [["fiv1", "FIV-1"], ["fiv2", "FIV-2"], ["fiv3", "FIV-3"], ["fiv4", "FIV-4"], ["mfv1", "MFV-1"], ["mfv2", "MFV-2"], ["fwVent", "ベント弁", "span2"]],
        lamps: [["fivAll", "FIV 全開", "rd"], ["mfpRun", "MFP 運転", "rd"], ["fwAuto", "給水 自動", "gn"], ["p14", "P-14 隔離", "rd"]],
        rightTitle: "調節弁・給水状態", rightPlate: "22-25", secValves: ["fwpS1", "fwpD1", "fwpS2", "fwpD2", "mfv1", "mfv2", "fwVent", "fiv1", "fiv2", "fiv3", "fiv4"] },
      { name: "補助給水", short: "補助給水", plate: "23-21", grp: "T", dialTitle: "補助給水 計器", build: pAfw, ma: [], seams: [388, 854],
        dials: [
          ["afw", "補助給水", { max: 500, major: 100, minor: 5, div: 1, unit: "t/h" }, "t/h", 3],
          ["sgl", "SG 水位", { max: 150, major: 50, minor: 5, div: 1, unit: "%" }, "%", 3],
          ["sgp", "SG 圧力", { max: 10, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 3, 2],
          ["fwt", "給水", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4]
        ],
        rec: { title: "補助給水 記録計", plate: "23-29", series: [
          ["sgl", "SG 水位", 0, 150, "#b8321f"], ["sgp", "SG 圧力", 0, 10, "#27407e"],
          ["afw", "補助給水", 0, 500, "#2f7a3e"], ["fwt", "給水", 0, 8000, "#8a5a14"]
        ] },
        valves: [["afwTs", "蒸気入口弁", "span2"], ["afwD1", "SG-1 出口弁"], ["afwD2", "SG-2 出口弁"], ["afwD3", "SG-3 出口弁"], ["afwD4", "SG-4 出口弁"]],
        lamps: [["afwOut", "出口弁 全開", "rd"], ["cstOk", "CST 正常", "gn"], ["sgLo", "SG水位 低", "am"], ["mfwLost", "主給水 喪失", "rd"], ["tdOpen", "TD弁 開", "rd"], ["afwRun", "AFW 運転", "rd"]],
        rightTitle: "弁 状態・起動条件", rightPlate: "23-25", secValves: ["afwTs", "afwD1", "afwD2", "afwD3", "afwD4"] },
      { name: "加圧器・CVCS", short: "加圧器・CVCS", plate: "24-21", grp: "R", dialTitle: "加圧器・CVCS 計器", build: pPzr, ma: [], seams: [396, 838],
        dials: [
          ["pzp", "一次圧力", { max: 20, major: 5, minor: 5, div: 1, unit: "MPa" }, "MPa", 3, 2],
          ["pzl", "加圧器水位", { max: 100, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3],
          ["bor", "ホウ素", { max: 2500, major: 500, minor: 5, div: 1, unit: "ppm" }, "ppm", 4],
          ["tav", "平均温度", { max: 400, major: 100, minor: 5, div: 1, unit: "℃" }, "℃", 3]
        ],
        rec: { title: "加圧器・CVCS 記録計", plate: "24-29", series: [
          ["pzp", "一次圧力", 0, 20, "#b8321f"], ["pzl", "加圧器水位", 0, 100, "#27407e"],
          ["tav", "平均温度", 0, 400, "#2f7a3e"], ["bor", "ホウ素", 0, 2500, "#8a5a14"]
        ] },
        valves: [["porvB1", "PORV 元弁 1"], ["porv1", "PORV-1"], ["porvB2", "PORV 元弁 2"], ["porv2", "PORV-2"], ["ltd", "抽出隔離弁"], ["chg", "充てん隔離弁"]],
        lamps: [["blkOpen", "元弁 全開", "rd"], ["porvShut", "PORV 閉", "gn"], ["ltdOpen", "抽出 開", "rd"], ["chgOpen", "充てん 開", "rd"], ["htrOn", "ヒータ 入", "am"], ["sprOn", "スプレイ 作動", "am"]],
        rightTitle: "弁 状態・制御条件", rightPlate: "24-25", secValves: ["porvB1", "porv1", "porvB2", "porv2", "ltd", "chg"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, P = {}, dial = {}, ind = {};
      var Rt = R(sim), v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); };
      var fl = function (x, rel, key) { return x > 0.5 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      var bop = window.__pwrBop && window.__pwrBop.getState ? window.__pwrBop.getState() : null;
      var k;
      // 主蒸気
      var tf = Math.max(0, st.steamFlowFrac * Rt), df = Math.max(0, (st.steamDumpFrac || 0) * Rt), arv = Math.max(0, (st.arvFlowFrac || 0) * Rt);
      var msum = 0; for (k = 1; k <= 4; k++) msum += F("msiv" + k);
      for (k = 0; k < 4; k++) {
        var lf = msum > 0 ? (tf + df) * F("msiv" + (k + 1)) / msum : 0;
        D["sf" + k] = f0(cl(fl(lf, 0.006, "sf" + k), 0, 9999));
        V["msiv" + (k + 1)] = v("msiv" + (k + 1));
        V["arv" + (k + 1)] = { pos: st.arvP4 ? st.arvP4[k] : st.arvPos || 0 };
        V["arvB" + (k + 1)] = v("arvB" + (k + 1));
        D["sgl" + k] = f0(cl((st.sgLevelFrac + ((st.sgtrSG || 1) === k + 1 ? st.sgtrBias || 0 : 0)) * 100 + n("sgl" + k, 0.5, 4), 0, 150));
        D["sgp" + k] = Math.max(0, (st.sgP4 ? st.sgP4[k] : st.sgPressureMPa) + n("sgp" + k, 0.004, 3)).toFixed(2);
      }
      V.msByp = v("msByp"); V.msDrn = v("msDrn");
      dial.tf = fl(tf, 0.005, "tf"); dial.df = fl(df, 0.01, "df"); dial.arv = fl(arv, 0.01, "arv");
      dial.sgp = Math.max(0, st.sgPressureMPa + n("sgp", 0.004, 3));
      D.tf = f0(cl(dial.tf, 0, 9999)); D.df = f0(cl(dial.df, 0, 9999)); D.sgp = dial.sgp.toFixed(2); D.tsP = D.sgp;
      D.mw = f0(cl(st.electricMW || 0, 0, 9999)); D.rpm = f0(cl((st.tgSpeedFrac || 0) * 1800, 0, 9999));
      D.vac = (bop && bop.cond ? bop.cond.vac : 95.0).toFixed(1);
      V.tcv = { pos: st.turbineTripped ? 0 : st.turbineValve }; V.dump = { pos: cl((st.steamDumpFrac || 0) / 0.6, 0, 1) };
      // 補助給水
      var dsum = 0, er = st.afwElecRun || [false, false];
      for (k = 1; k <= 4; k++) dsum += F("afwD" + k);
      var afw = Math.max(0, (st.afwFlowFrac || 0) * Rt);
      dial.afw = fl(afw, 0.01, "afw"); D.afwt = f0(cl(dial.afw, 0, 999));
      for (k = 0; k < 4; k++) { V["afwD" + (k + 1)] = v("afwD" + (k + 1)); D["af" + k] = f0(cl(afw * F("afwD" + (k + 1)) / Math.max(dsum, 1e-6), 0, 999)); }
      V.afwTs = v("afwTs");
      var tdOn = !!st.afwOn && !st.afwTsWet && F("afwTs") > 0.3 && st.sgPressureMPa > 0.5;
      S.afp1 = { on: !!er[0] && afw > 0 }; S.afp2 = { on: !!er[1] && afw > 0 }; S.tdp = { on: tdOn, blink: !!st.afwOn && sim.pvGo("afwTs") != null };
      var apW = [S.afp1.on ? 1 : 0, S.afp2.on ? 1 : 0, S.tdp.on ? 2 : 0], apS = apW[0] + apW[1] + apW[2];
      for (k = 0; k < 3; k++) { var qk = apS > 0 ? afw * apW[k] / apS : 0; D["ap" + k] = f0(cl(qk, 0, 999)); Mm["ap" + k] = cl(qk / 250, 0, 1); }
      var cstPct = st.cstFrac != null ? st.cstFrac * 100 : (bop && bop.cst ? bop.cst[0] * 100 : 98);
      D.cstL = f0(cl(cstPct, 0, 100)); Mm.cstL = cl(cstPct / 100, 0, 1);
      // 主給水
      var fwt = Math.max(0, st.feedFlowFrac * Rt), mfw = Math.max(0, fwt - afw), run = st.mfwRun || [true, true], e = [0, 0];
      for (k = 0; k < 2; k++) { e[k] = run[k] ? F("fwpS" + (k + 1)) * F("fwpD" + (k + 1)) : 0; V["fwpS" + (k + 1)] = v("fwpS" + (k + 1)); V["fwpD" + (k + 1)] = v("fwpD" + (k + 1)); V["mfv" + (k + 1)] = v("mfv" + (k + 1)); }
      var es = e[0] + e[1];
      for (k = 0; k < 2; k++) {
        S["fwp" + (k + 1)] = { on: es > 0 && mfw * e[k] / es > 1 };
        dial["fp" + k] = fl(es > 0 ? mfw * e[k] / es : 0, 0.008, "fp" + k);
        D["fp" + k] = f0(cl(dial["fp" + k], 0, 9999)); Mm["fp" + k] = cl(dial["fp" + k] / 5000, 0, 1);
      }
      var fsum = 0; for (k = 1; k <= 4; k++) fsum += F("fiv" + k);
      for (k = 0; k < 4; k++) { V["fiv" + (k + 1)] = v("fiv" + (k + 1)); D["ff" + k] = f0(cl(fl(fsum > 0 ? mfw * F("fiv" + (k + 1)) / fsum : 0, 0.008, "ff" + k), 0, 9999)); }
      dial.fwt = fl(fwt, 0.006, "fwt"); D.fwt = f0(cl(dial.fwt, 0, 9999)); Mm.fwt = cl(dial.fwt / 8000, 0, 1);
      D.dal = (bop && bop.da ? bop.da.level : 2.10).toFixed(2);
      D.dap = (bop && bop.da && bop.da.press != null ? bop.da.press : 0.72).toFixed(2);
      D.ftC = f0(cl(st.feedTempC != null ? st.feedTempC : (st.thermalFrac > 0.05 ? 227 * Math.pow(cl(st.thermalFrac, 0.05, 1.1), 0.15) : 40), 0, 400));
      V.fcv = { pos: cl(st.feedFlowFrac / 1.3, 0, 1) };
      dial.sgl = cl(st.sgLevelFrac * 100 + n("sgl", 0.4, 4), 0, 150); D.sgl = f0(dial.sgl);
      // 加圧器・CVCS
      dial.pzp = Math.max(0, st.primaryPressureMPa + n("pzp", 0.006, 3)); D.pzp = dial.pzp.toFixed(2); Mm.pzp = cl(dial.pzp / 20, 0, 1);
      dial.pzl = cl(st.pressurizerLevelFrac * 100 + n("pzl", 0.3, 4), 0, 100); D.pzl = f0(dial.pzl); Mm.pzl = cl(dial.pzl / 100, 0, 1);
      dial.bor = Math.max(0, st.boronPpm); D.bor = f0(cl(dial.bor, 0, 9999)); Mm.bor = cl(dial.bor / 2500, 0, 1);
      dial.tav = st.tAvgC + n("tav", 0.1, 4); D.tav = dial.tav.toFixed(1);
      D.thot = (st.tHotC || st.tAvgC || 0).toFixed(1); D.tcold = (st.tColdC || st.tAvgC || 0).toFixed(1);
      D.prtp = f0(cl(bop && bop.prt ? bop.prt.pressKPa : 120, 0, 999));   // 逃がしタンクの圧力。実機に逃がし弁の流量計は無い(弁の灯が「閉」でも、ここが上がれば漏れている)
      P.htr = (st.pressurizerHeaterFrac || 0) > 0.05;
      for (k = 1; k <= 2; k++) { V["porvB" + k] = v("porvB" + k); var pv = v("porv" + k); V["porv" + k] = st.porvAutoOpen ? { pos: 1, go: null } : pv; }
      V.ltd = v("ltd"); V.chg = v("chg"); V.spray = { pos: st.pressurizerSprayFrac || 0 };
      S.chp = { on: F("chg") > 0.02 };
      // 40×40 条件灯
      ind.msivAll = sim.pvPos("msiv1") > 0.98 && sim.pvPos("msiv2") > 0.98 && sim.pvPos("msiv3") > 0.98 && sim.pvPos("msiv4") > 0.98;
      ind.arvAuto = st.arvAuto !== false;
      ind.p14 = !!st.p14;
      ind.tgRun = !st.turbineTripped && (st.tgSpeedFrac || 0) > 0.5;
      ind.fivAll = sim.pvPos("fiv1") > 0.98 && sim.pvPos("fiv2") > 0.98 && sim.pvPos("fiv3") > 0.98 && sim.pvPos("fiv4") > 0.98;
      ind.mfpRun = !!(S.fwp1.on || S.fwp2.on);
      ind.fwAuto = st.feedAuto !== false;
      ind.afwOut = sim.pvPos("afwD1") > 0.98 && sim.pvPos("afwD2") > 0.98 && sim.pvPos("afwD3") > 0.98 && sim.pvPos("afwD4") > 0.98;
      ind.cstOk = cstPct >= 20;
      ind.sgLo = st.sgLevelFrac < 0.62;
      ind.mfwLost = mfw < 50 && st.thermalFrac > 0.1;
      ind.tdOpen = sim.pvPos("afwTs") > 0.95;
      ind.afwRun = afw > 1;
      ind.blkOpen = sim.pvPos("porvB1") > 0.98 && sim.pvPos("porvB2") > 0.98;
      ind.porvShut = (V.porv1.pos || 0) < 0.05 && (V.porv2.pos || 0) < 0.05;
      ind.ltdOpen = sim.pvPos("ltd") > 0.95;
      ind.chgOpen = sim.pvPos("chg") > 0.95;
      ind.htrOn = P.htr;
      ind.sprOn = (st.pressurizerSprayFrac || 0) > 0.05;
      ind.thAlm = !!(sim._pw && sim._pw.ms && sim._pw.ms.therm);
      PPValves.warmVals(D, sim._pw && sim._pw.ms, n);
      V.fwVent = v("fwVent"); D.fill = String(Math.round(100 * (1 - (sim._fill ? sim._fill.a : 0))));
      return { d: D, m: Mm, s: S, v: V, p: P, dial: dial, ind: ind };
    }
  };
  if (window.PPSMA) {
    PPSMA.add({ id: "arv", name: "逃がし弁", tag: "PCV-21", grp: "T", auto: true, stroke: 10, ramp: 30,
      get: function (s) { return s.arvPos || 0; }, set: function (s, v) { s.setArv(v); },
      isAuto: function (s) { return s.arvAuto !== false; }, setAuto: function (s, on) { s.setArvAuto(on); } });
  }
})();
