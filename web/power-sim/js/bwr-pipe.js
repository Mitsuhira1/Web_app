/* 3号機(BWR-5)の配管操作の盤(系統盤の区画)。案B(上=ワイド高密度ミミック 1264×400 / 下=丸計器4連・紙記録計・弁状態/条件灯・調節計) + 案C統合(再循環・RCIC を 1 区画に統合し全 3 区画)。
 * 弁の構成は GE BWR/5 にならう。弁の計算は js/plants/engine-bwr.js。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, SY = [78, 152, 226, 300];
  var EN = {
    "主蒸気": "MAIN STEAM", "給水": "FEEDWATER", "再循環": "RECIRCULATION", "再循環・RCIC": "RECIRC / RCIC",
    "原子炉圧力容器": "RPV", "格納容器": "CONTAINMENT", "格納容器 PCV": "CONTAINMENT PCV",
    "内側": "INBOARD", "外側": "OUTBOARD", "圧力抑制室": "SUPPRESSION POOL", "逃し安全弁": "SRV", "タービンへ": "TO TURBINE", "バイパス弁": "BYPASS V",
    "復水器": "CONDENSER", "主塞止弁": "MAIN STOP V", "原子炉圧力": "RX PRESS", "バイパス流量": "BYP FLOW", "真空": "VACUUM", "復水から": "FROM CONDENSATE",
    "吸込弁": "SUCTION V", "吐出弁": "DISCH V", "高圧給水加熱器": "HP FW HEATER", "給水弁": "FEED V", "出口弁": "OUTLET V", "原子炉水位": "RX LEVEL",
    "再循環ポンプ": "RECIRC PUMP", "ジェットポンプ": "JET PUMPS", "炉心流量": "CORE FLOW", "ループ A": "LOOP A", "ループ B": "LOOP B", "熱出力": "THERMAL",
    "蒸気入口弁": "STEAM ADMIT V", "注入弁": "INJECTION V", "復水貯蔵タンク": "COND STORAGE", "RCIC 流量": "RCIC FLOW", "タービン": "TURBINE",
    "排気": "EXHAUST", "主蒸気から": "FROM MAIN STEAM", "計器": "INSTRUMENTS", "高圧": "HP", "低圧": "LP", "発電機": "GENERATOR",
    "原子炉・格納容器 PCV": "RPV / CONTAINMENT", "主蒸気隔離弁 MSIV": "MSIV ISOLATION", "タービン・バイパス・復水器": "TURB / BYP / COND",
    "復水・給水ポンプ FWP A〜C": "COND / FWP A-C", "高圧給水加熱器・給水弁": "HP HTR / FEED V", "格納容器貫通・RPV 給水": "PCV PENET / RPV",
    "再循環ループ A・B": "RECIRC LOOP A/B", "原子炉圧力容器 RPV": "REACTOR VESSEL RPV", "RCIC 隔離時冷却系": "RCIC COOLING",
    "再循環・原子炉圧力容器": "RECIRC / RPV", "再循環 B・格納容器貫通": "RECIRC B / PCV PENET",
    "主蒸気 計器": "MS INSTRUMENTS", "主蒸気 記録計": "MS RECORDER", "MSIV・SRV 状態": "MSIV / SRV COND",
    "給水 計器": "FW INSTRUMENTS", "給水 記録計": "FW RECORDER", "調節弁・給水状態": "VALVE / FW COND",
    "再循環・RCIC 計器": "RECIRC / RCIC", "炉心・RCIC 記録計": "CORE / RCIC REC", "弁 状態・運転条件": "VALVES / COND",
    "タービン動": "TURB-DRV", "電動": "MOTOR", "給水温度": "FW TEMP", "水位": "LEVEL", "ボイド率": "VOID",
    "内側 全開": "INB OPEN", "外側 全開": "OUTB OPEN", "SRV 閉": "SRV SHUT", "圧力 正常": "PRESS OK", "TG 運転": "TG RUN", "バイパス 開": "BYP OPEN",
    "出口弁 全開": "OUT OPEN", "FWP 運転": "FWP RUN", "給水 自動": "FW AUTO", "水位 正常": "LVL OK",
    "RCIC 待機": "RCIC RDY", "RCIC 運転": "RCIC RUN", "水位 低 L2": "LVL LO L2", "蒸気圧 可": "STM P OK",
    "A系 吸込弁": "LOOP A SUCT", "A系 吐出弁": "LOOP A DISCH", "B系 吸込弁": "LOOP B SUCT", "B系 吐出弁": "LOOP B DISCH",
    "MSIV-1 内": "MSIV-1 IN", "MSIV-1 外": "MSIV-1 OUT", "MSIV-2 内": "MSIV-2 IN", "MSIV-2 外": "MSIV-2 OUT", "MSIV-3 内": "MSIV-3 IN", "MSIV-3 外": "MSIV-3 OUT", "MSIV-4 内": "MSIV-4 IN", "MSIV-4 外": "MSIV-4 OUT",
    "A 系 出口弁": "LINE A OUT", "B 系 出口弁": "LINE B OUT", "FWP-A 吐出": "FWP-A DISCH", "FWP-B 吐出": "FWP-B DISCH",
    "A 系": "LINE A", "B 系": "LINE B", "暖管バイパス": "WARMUP BYP", "ドレン弁": "DRAIN V", "ミニマムフロー": "MIN FLOW"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  function rpvBox(m, x, y, w, h) {
    m.raw('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="22" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.tag("RPV", x + w / 2, y + 8, "eq ca");
  }

  // ---------- 盤 1: 主蒸気 (61-21) ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    PPValves.warmDraw(m, [[958, 22], [1044, 22], [1154, 22]]);   // 主蒸気管の暖管の監視
    tag("原子炉・格納容器 PCV", 12, 6, "sec"); tag("主蒸気隔離弁 MSIV", 484, 6, "sec"); tag("タービン・バイパス・復水器", 792, 6, "sec");
    m.raw('<rect x="16" y="28" width="444" height="358" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 PCV", 450, 32, "ra");

    rpvBox(m, 28, 46, 108, 280);
    note("原子炉圧力", 38, 128); dig("rp", "MPa", 38, 142, 88, 3, 2);
    note("原子炉水位", 38, 184); dig("lv", "mm", 38, 198, 88, 5);
    m.strip("lv", 38, 226, 88, "-2k", "+2k", "mm", 0.85, 0.25);

    SY.forEach(function (y, k) {
      p([[136, y], [760, y]], C.steam, 6, false, [[0, 0.72]]);
      p([[234, y], [234, y + 36]], C.steam, 4);
      m.valve("srv" + (k + 1), 234, y + 20, "v", false, 7); tag("SRV-" + (k + 1), 248, y + 12);
      m.valve("msivI" + (k + 1), 392, y, "h", false, 8); if (k === 0) tag("内側", 392, y - 26, "ca");
      m.valve("msivO" + (k + 1), 516, y, "h", false, 8); if (k === 0) tag("外側", 516, y - 26, "ca");
      dig("sf" + k, "t/h", 584, y - 11, 82, 4);
    });
    // 暖管・均圧バイパス弁 + 主蒸気ドレン弁
    p([[482, 300], [482, 362], [760, 362], [760, 336]], C.steam, 4);
    m.valve("msByp", 574, 362, "h", false, 7); tag("暖管バイパス", 574, 336, "ca");
    p([[760, 226], [856, 226], [856, 260]], C.steam, 4); m.arrow(856, 266, "d", C.steam);
    m.valve("msDrn", 818, 226, "h", false, 7); tag("ドレン弁", 818, 200, "ca");
    // SRV 排気ヘッダ → 圧力抑制室
    p([[234, 336], [234, 348]], C.steam, 4);
    p([[234, 114], [192, 114], [192, 348]], C.steam, 4, true);
    SY.slice(1).forEach(function (y) { m.hop(192, y, "v", 4); });
    [188, 262].forEach(function (yy) { p([[234, yy], [192, yy]], C.steam, 4); });
    m.box(160, 348, 200, 32, "#bfd0dc", 2); tag("圧力抑制室", 260, 356, "eq ca");

    // 集合母管 → 主塞止弁 → タービン・発電機・バイパス・復水器
    p([[760, SY[0]], [760, SY[3]]], C.steam, 8);
    p([[760, 152], [862, 152]], C.steam, 7, false, [[0, 0.20]]);
    m.valve("tsv", 814, 152, "h", true, 9); tag("主塞止弁", 814, 112, "ca");
    m.raw('<path d="M852 146 H1238" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M862 124 L944 108 V184 L862 168 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 902, 139, "ca");
    m.raw('<path d="M982 118 L1106 88 V204 L982 174 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("低圧", 1044, 139, "ca");
    m.box(1134, 114, 102, 64, null, 2.5); tag("発電機", 1185, 122, "eq ca"); dig("mw", "MWe", 1142, 146, 86, 4);
    note("主蒸気", 864, 184); dig("tf", "t/h", 864, 198, 86, 4);
    p([[1044, 190], [1044, 286]], C.steam, 14);
    p([[760, 300], [760, 336], [920, 336]], C.steam, 6, false, [[1, 0.25]]);
    m.valve("bpv", 844, 336, "h", true, 9); tag("バイパス弁", 844, 294, "ca");
    m.box(920, 286, 316, 76, null, 2.5);
    m.raw('<path d="M944 304 H1212 M944 316 H1212 M944 328 H1212 M944 340 H1212" stroke="#2a8a86" stroke-width="1.3" opacity=".36"/>');
    tag("復水器", 932, 294, "eq");
    note("バイパス流量", 1018, 296); dig("bf", "t/h", 1018, 310, 84, 4);
    note("真空", 1124, 296); dig("vac", "kPa", 1124, 310, 84, 3, 1);
  }

  // ---------- 盤 2: 給水 (62-21) ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig, PY = [92, 198, 304];
    tag("復水・給水ポンプ FWP A〜C", 12, 6, "sec"); tag("高圧給水加熱器・給水弁", 528, 6, "sec"); tag("格納容器貫通・RPV 給水", 864, 6, "sec");
    m.raw('<rect x="862" y="28" width="386" height="356" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 PCV", 872, 366);

    p([[24, 198], [118, 198]], C.cond, 8, false, [[0, 0.4]]); m.arrow(16, 198, "r", C.cond); tag("復水から", 16, 212);
    p([[118, PY[0]], [118, PY[2]]], C.feed, 7);
    // ミニマムフロー再循環 (締切運転過熱防止 → 復水器へ戻り)
    p([[324, 304], [324, 366], [48, 366]], C.feed, 3); m.arrow(40, 366, "l", C.feed);
    m.valve("mfv", 244, 366, "h", false, 7); tag("ミニマムフロー", 150, 358, "ca");
    PY.forEach(function (y, k) {
      p([[118, y], [534, y]], C.feed, 6, false, [[0, 0.14], [0, 0.9]]);
      m.valve("fwpS" + (k + 1), 174, y, "h", false, 8); tag("吸込弁", 174, y - 26, "ca");
      m.pump(244, y, 13, "r"); tag("FWP-" + "ABC"[k], 228, y + 18); m.lamp("fwp" + k, 272, y + 20);
      tag(k < 2 ? "タービン動" : "電動", 244, y - 32, "ca");
      m.check(300, y, "r");
      m.valve("fwpD" + (k + 1), 356, y, "h", false, 8); tag("吐出弁", 356, y - 26, "ca");
      dig("fp" + k, "t/h", 400, y - 28, 84, 4); m.strip("fp" + k, 400, y + 8, 84, "0", "5", "×10³");
    });
    p([[534, PY[0]], [534, PY[2]]], C.feed, 8);
    p([[534, 198], [898, 198]], C.feed, 8, false, [[0, 0.45], [0, 0.88]]);
    // 高所のベント弁 (水張りの空気抜き) と、管内の水位
    p([[534, 92], [534, 46]], C.feed, 3); m.arrow(534, 38, "u", C.feed); m.valve("fwVent", 534, 66, "v", false, 7); tag("ベント弁", 520, 40, "ra");
    note("管内水位", 290, 24); dig("fill", "%", 290, 37, 76, 3);
    // 高圧給水加熱器の上下に給水温度・給水流量をバランス配置
    note("給水温度", 580, 74); dig("ftC", "℃", 580, 88, 92, 3);
    m.box(572, 166, 114, 64, null, 2.2);
    m.raw('<path d="M586 180 H672 L586 198 H672 L586 216 H672" fill="none" stroke="#c0392b" stroke-width="1.4" opacity=".5"/>');
    tag("高圧給水加熱器", 629, 236, "ca");
    m.valve("fcv", 756, 198, "h", true, 9); tag("給水弁", 756, 155, "ca");
    note("給水", 580, 282); dig("fwt", "t/h", 580, 296, 92, 4); m.strip("fwt", 682, 298, 120, "0", "8", "×10³ t/h");

    p([[898, 132], [898, 264]], C.feed, 8);
    [132, 264].forEach(function (y, k) {
      p([[898, y], [1124, y]], C.feed, 7, false, [[0, 0.72]]);
      m.valve("fwL" + (k + 1), 978, y, "h", false, 9); tag("出口弁", 978, y - 28, "ca"); tag(k ? "B 系" : "A 系", 904, y + 14);
      dig("fl" + k, "t/h", 1024, y - 11, 84, 4);
    });
    rpvBox(m, 1124, 56, 110, 286);
    note("水位", 1134, 144); dig("lv", "mm", 1134, 158, 90, 5);
    m.strip("lv", 1134, 186, 90, "-2k", "+2k", "mm", 0.85, 0.25);
    note("原子炉圧力", 1134, 224); dig("rp", "MPa", 1134, 238, 90, 3, 2);
  }

  // ---------- 盤 3: 再循環・RCIC (63-21 案C統合 ワイド高密度) ----------
  function pRecircRcic(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("再循環・原子炉圧力容器", 12, 6, "sec"); tag("再循環 B・格納容器貫通", 408, 6, "sec"); tag("RCIC 隔離時冷却系", 724, 6, "sec");
    m.raw('<rect x="14" y="28" width="690" height="356" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 PCV", 694, 32, "ra");

    // 中央 RPV (x=250..384) — 左右対称に再循環ループ A/B
    rpvBox(m, 250, 44, 134, 322);
    // ジェットポンプ内部表示
    m.raw('<path d="M268 256 V344 M366 256 V344" stroke="#2c7a45" stroke-width="3" opacity=".45"/>');
    tag("ジェットポンプ", 317, 326, "ca");
    note("炉心流量", 262, 86); dig("cf", "t/h", 262, 100, 110, 5);
    m.strip("cf", 262, 128, 110, "0", "60", "×10³ t/h");
    note("原子炉水位", 262, 168); dig("lv", "mm", 262, 182, 110, 5);
    note("原子炉圧力", 262, 222); dig("rp", "MPa", 262, 236, 110, 3, 2);
    note("ボイド率", 262, 274); dig("vd", "%", 262, 288, 86, 3, 1);

    // 再循環ループ A (左 x=86) & ループ B (右 x=548)
    [0, 1].forEach(function (k) {
      var xo = k ? 384 : 250, xp = k ? 548 : 86;
      p([[xo, 324], [xp, 324], [xp, 120], [xo, 120]], C.cool, 7, false, [[0, 0.5], [1, 0.5], [2, 0.5]]);
      m.valve("rcS" + (k + 1), xp, 274, "v", false, 9); tag("吸込弁", xp + (k ? 16 : -16), 266, k ? "" : "ra");
      m.pump(xp, 220, 14, "u"); tag("RRP-" + (k ? "B" : "A"), xp + (k ? 18 : -18), 200, k ? "" : "ra");
      m.lamp("rrp" + k, xp + (k ? 18 : -44), 220);
      m.check(xp, 182, "u");
      m.valve("rcD" + (k + 1), xp, 148, "v", false, 9); tag("吐出弁", xp + (k ? 16 : -16), 140, k ? "" : "ra");
      tag(k ? "ループ B" : "ループ A", xp, 90, "ca");
      dig("lf" + k, "t/h", k ? 404 : 134, 210, 96, 5);
      m.strip("lf" + k, k ? 404 : 134, 238, 96, "0", "15", "×10³");
    });

    // 右半分: RCIC 蒸気供給 → タービン → 排気(S/P) / CST → ポンプ → 注入弁 → RPV
    p([[384, 72], [932, 72], [932, 130]], C.steam, 6, false, [[0, 0.45], [0, 0.82]]);
    tag("主蒸気から", 720, 82);
    m.valve("rcicSt", 830, 72, "h", false, 9); tag("蒸気入口弁", 830, 42, "ca");
    m.raw('<path d="M882 138 L982 122 V190 L882 174 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2.2"/>');
    tag("タービン", 932, 148, "eq ca");
    // 排気 → 圧力抑制室 S/P
    p([[982, 156], [1072, 156], [1072, 336]], C.steam, 5, true, [[1, 0.65]]); m.hop(1072, 206, "v", 5); tag("排気", 1082, 236);
    m.box(982, 336, 250, 44, "#bfd0dc", 2.2); tag("圧力抑制室", 1044, 348, "eq ca"); dig("spt", "℃", 1134, 346, 84, 3, 1);
    // CST 復水貯蔵タンク → RCIC ポンプ → 注入弁 → RPV
    m.box(1126, 118, 114, 112, null, 2.5);
    m.raw('<rect x="1128" y="152" width="110" height="76" fill="#bfd0dc" opacity=".55"/>');
    tag("復水貯蔵タンク", 1183, 126, "ca"); note("CST-1", 1183, 146, "ca");
    p([[1126, 206], [964, 206], [964, 276]], C.cond, 6, false, [[0, 0.5]]);
    p([[964, 276], [646, 276], [646, 360], [384, 360]], C.feed, 6, false, [[0, 0.35], [2, 0.55]]);
    m.raw('<path d="M932 182 V262" stroke="' + m.INK + '" stroke-width="3"/>');
    m.pump(932, 276, 15, "l"); tag("RCIC", 914, 298); m.lamp("rcic", 956, 300);
    m.valve("rcicInj", 814, 276, "h", false, 9); tag("注入弁", 814, 246, "ca");
    dig("rf", "t/h", 740, 302, 86, 4); m.strip("rf", 740, 330, 86, "0", "200", "t/h");
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  var DT = function (max, major) { return { max: max, major: major, minor: 5, div: max >= 4000 ? 1000 : 1, unit: "t/h" }; };
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "win num",
    legend: [["steam", "蒸気"], ["feed", "給水"], ["cond", "復水"], ["cool", "冷却材"]],
    pages: [
      { name: "主蒸気", short: "主蒸気", plate: "61-21", grp: "T", dialTitle: "主蒸気 計器", build: pSteam, ma: [], seams: [472, 780],
        dials: [
          ["tf", "主蒸気", DT(8000, 2000), "t/h", 4], ["bf", "バイパス流量", DT(4000, 1000), "t/h", 4],
          ["rl", "逃し安全弁", DT(4000, 1000), "t/h", 4], ["rp", "原子炉圧力", { max: 10, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 3, 2]
        ],
        rec: { title: "主蒸気 記録計", plate: "61-29", series: [
          ["tf", "主蒸気", 0, 8000, "#b8321f"], ["rp", "原子炉圧力", 0, 10, "#27407e"],
          ["bf", "バイパス流量", 0, 4000, "#2f7a3e"], ["rl", "逃し安全弁", 0, 4000, "#8a5a14"]
        ] },
        valves: [["msivI1", "MSIV-1 内"], ["msivO1", "MSIV-1 外"], ["msivI2", "MSIV-2 内"], ["msivO2", "MSIV-2 外"], ["msByp", "暖管バイパス"], ["msDrn", "ドレン弁"]],
        lamps: [["msivIn", "内側 全開", "rd"], ["msivOut", "外側 全開", "rd"], ["srvShut", "SRV 閉", "gn"], ["pOk", "圧力 正常", "gn"], ["tgRun", "TG 運転", "rd"], ["bypOp", "バイパス 開", "rd"], ["thAlm", "熱応力 警報", "rd"]],
        rightTitle: "MSIV・SRV 状態", rightPlate: "61-25",
        secValves: ["msivI1", "msivO1", "msivI2", "msivO2", "msivI3", "msivO3", "msivI4", "msivO4", "msByp", "msDrn", "srv1", "srv2", "srv3", "srv4"] },
      { name: "給水", short: "給水", plate: "62-21", grp: "T", dialTitle: "給水 計器", build: pFeed, ma: ["fw"], seams: [516, 852],
        dials: [
          ["fwt", "給水", DT(8000, 2000), "t/h", 4], ["fp0", "FWP-A", DT(5000, 1000), "t/h", 4],
          ["fp1", "FWP-B", DT(5000, 1000), "t/h", 4], ["lv", "原子炉水位", { min: -2000, max: 2000, major: 1000, minor: 5, div: 1, unit: "mm" }, "mm", 5]
        ],
        rec: { title: "給水 記録計", plate: "62-29", series: [
          ["fwt", "給水", 0, 8000, "#b8321f"], ["lv", "原子炉水位", -2000, 2000, "#27407e"],
          ["fp0", "FWP-A", 0, 5000, "#2f7a3e"], ["fp1", "FWP-B", 0, 5000, "#8a5a14"]
        ] },
        valves: [["fwL1", "A 系 出口弁"], ["fwL2", "B 系 出口弁"], ["fwpD1", "FWP-A 吐出"], ["fwpD2", "FWP-B 吐出"], ["mfv", "ミニマムフロー"], ["fwVent", "ベント弁"]],
        lamps: [["fwOut", "出口弁 全開", "rd"], ["fwpRun", "FWP 運転", "rd"], ["fwAuto", "給水 自動", "gn"], ["lvOk", "水位 正常", "gn"]],
        rightTitle: "調節弁・給水状態", rightPlate: "62-25",
        secValves: ["fwpS1", "fwpD1", "fwpS2", "fwpD2", "fwpS3", "fwpD3", "mfv", "fwVent", "fwL1", "fwL2"] },
      { name: "再循環・RCIC", short: "再循環・RCIC", plate: "63-21", grp: "R", dialTitle: "再循環・RCIC 計器", build: pRecircRcic, ma: [], seams: [396, 712],
        dials: [
          ["cf", "炉心流量", { max: 60000, major: 10000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 5],
          ["th", "熱出力", { max: 120, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3],
          ["lv", "原子炉水位", { min: -2000, max: 2000, major: 1000, minor: 5, div: 1, unit: "mm" }, "mm", 5],
          ["rf", "RCIC 流量", { max: 200, major: 50, minor: 5, div: 1, unit: "t/h" }, "t/h", 4]
        ],
        rec: { title: "炉心・RCIC 記録計", plate: "63-29", series: [
          ["cf", "炉心流量", 0, 60000, "#b8321f"], ["th", "熱出力", 0, 120, "#27407e"],
          ["lv", "原子炉水位", -2000, 2000, "#2f7a3e"], ["rf", "RCIC 流量", 0, 200, "#8a5a14"]
        ] },
        valves: [["rcS1", "A系 吸込弁"], ["rcD1", "A系 吐出弁"], ["rcS2", "B系 吸込弁"], ["rcD2", "B系 吐出弁"], ["rcicSt", "蒸気入口弁"], ["rcicInj", "注入弁"]],
        lamps: [["lpA", "ループ A", "rd"], ["lpB", "ループ B", "rd"], ["rcicRdy", "RCIC 待機", "gn"], ["rcicRun", "RCIC 運転", "rd"], ["lvlL2", "水位 低 L2", "am"], ["stmOk", "蒸気圧 可", "gn"]],
        rightTitle: "弁 状態・運転条件", rightPlate: "63-25",
        secValves: ["rcS1", "rcD1", "rcS2", "rcD2", "rcicSt", "rcicInj"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, dial = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k;
      var fl = function (x, rel, key) { return x > 0.5 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      var T = function (kgs) { return Math.max(0, kgs * 3.6); };
      var bop = window.__bwrBop && window.__bwrBop.getState ? window.__bwrBop.getState() : null;
      // 主蒸気
      var bf = T(st.bypassKgS || 0), rl = T(st.reliefKgS || 0), tot = T(st.steamFlowKgS || 0), tf = Math.max(0, tot - bf - rl);
      var lsum = 0; for (k = 1; k <= 4; k++) lsum += F("msivI" + k) * F("msivO" + k);
      for (k = 0; k < 4; k++) {
        var lf = lsum > 0 ? (tf + bf) * F("msivI" + (k + 1)) * F("msivO" + (k + 1)) / lsum : 0;
        D["sf" + k] = f0(cl(fl(lf, 0.006, "sf" + k), 0, 9999)); V["msivI" + (k + 1)] = v("msivI" + (k + 1)); V["msivO" + (k + 1)] = v("msivO" + (k + 1));
        var sp = v("srv" + (k + 1)); V["srv" + (k + 1)] = st.pressureMPa > 7.9 ? { pos: 1 } : sp;
      }
      V.msByp = v("msByp"); V.msDrn = v("msDrn"); V.mfv = v("mfv");
      dial.tf = fl(tf, 0.005, "tf"); dial.bf = fl(bf, 0.01, "bf"); dial.rl = fl(rl, 0.01, "rl"); dial.rp = Math.max(0, st.pressureMPa + n("rp", 0.004, 3));
      D.tf = f0(cl(dial.tf, 0, 9999)); D.bf = f0(cl(dial.bf, 0, 9999)); D.rp = dial.rp.toFixed(2);
      D.mw = f0(cl(st.electricMW || 0, 0, 9999));
      D.vac = (bop && bop.cond ? bop.cond.vac : 95.0).toFixed(1);
      D.spt = (bop && bop.sp ? bop.sp.tempC : 26.5).toFixed(1);
      V.tsv = { pos: st.turbineTripped ? 0 : 1 }; V.bpv = { pos: cl((st.bypassKgS || 0) * 3.6 / 2500, 0, 1) };
      // 給水(停止中ポンプと弁閉鎖ポンプは流量 0・ランプ消灯に統一)
      var rf = T(st.rcicKgS || 0), fwt = T(st.feedFlowKgS || 0), mfw = Math.max(0, fwt - rf), e = [], es = 0;
      for (k = 0; k < 3; k++) {
        var on = !st.feedPumpOn || !!st.feedPumpOn[k];
        e[k] = on ? F("fwpS" + (k + 1)) * F("fwpD" + (k + 1)) : 0; es += e[k];
        V["fwpS" + (k + 1)] = v("fwpS" + (k + 1)); V["fwpD" + (k + 1)] = v("fwpD" + (k + 1));
      }
      for (k = 0; k < 3; k++) {
        var qk = es > 0 ? mfw * e[k] / es : 0;
        dial["fp" + k] = fl(qk, 0.008, "fp" + k); D["fp" + k] = f0(cl(dial["fp" + k], 0, 9999)); Mm["fp" + k] = cl(dial["fp" + k] / 5000, 0, 1);
        S["fwp" + k] = { on: qk > 1 };
      }
      var ls = F("fwL1") + F("fwL2");
      for (k = 0; k < 2; k++) { V["fwL" + (k + 1)] = v("fwL" + (k + 1)); D["fl" + k] = f0(cl(fl(ls > 0 ? mfw * F("fwL" + (k + 1)) / ls : 0, 0.008, "fl" + k), 0, 9999)); }
      dial.fwt = fl(fwt, 0.006, "fwt"); D.fwt = f0(cl(dial.fwt, 0, 9999)); Mm.fwt = cl(dial.fwt / 8000, 0, 1);
      D.ftC = f0(cl(st.feedTempC || 216, 0, 400));
      V.fcv = { pos: cl(st.feedFlowFrac / 1.15, 0, 1) };
      dial.lv = cl(st.waterLevelM * 1000 + n("lv", 6, 4), -2000, 2000); D.lv = f0(dial.lv); Mm.lv = cl((dial.lv + 2000) / 4000, 0, 1);
      // 再循環 + RCIC
      var lsp = st.recircLoopSpeed || [1, 1], lvv = st.loopV || [1, 1], w0 = lsp[0] * lvv[0], w1 = lsp[1] * lvv[1], cf = T(st.coreFlowKgS || 0), jet = cf * 0.33;
      dial.cf = fl(cf, 0.004, "cf"); D.cf = f0(cl(dial.cf, 0, 99999)); Mm.cf = cl(dial.cf / 60000, 0, 1);
      dial.th = Math.max(0, st.thermalFrac * 100 + n("th", 0.15, 3));
      D.vd = cl((st.voidFrac || 0) * 100, 0, 100).toFixed(1);
      dial.lf0 = fl(w0 + w1 > 0 ? jet * w0 / (w0 + w1) : 0, 0.006, "lf0"); dial.lf1 = fl(w0 + w1 > 0 ? jet * w1 / (w0 + w1) : 0, 0.006, "lf1");
      D.lf0 = f0(cl(dial.lf0, 0, 99999)); D.lf1 = f0(cl(dial.lf1, 0, 99999)); Mm.lf0 = cl(dial.lf0 / 15000, 0, 1); Mm.lf1 = cl(dial.lf1 / 15000, 0, 1);
      var lt = st.recircLoopTripped || [false, false];
      for (k = 0; k < 2; k++) { V["rcS" + (k + 1)] = v("rcS" + (k + 1)); V["rcD" + (k + 1)] = v("rcD" + (k + 1)); S["rrp" + k] = { on: !lt[k] && !st.pumpTripped && lsp[k] > 0.02 }; }
      V.rcicSt = v("rcicSt"); V.rcicInj = v("rcicInj"); S.rcic = { on: !!st.rcicRun, blink: sim.pvGo("rcicSt") != null };
      dial.rf = fl(rf, 0.01, "rf"); D.rf = f0(cl(dial.rf, 0, 9999)); Mm.rf = cl(dial.rf / 200, 0, 1);
      // 40×40 条件灯
      ind.msivIn = sim.pvPos("msivI1") > 0.98 && sim.pvPos("msivI2") > 0.98 && sim.pvPos("msivI3") > 0.98 && sim.pvPos("msivI4") > 0.98;
      ind.msivOut = sim.pvPos("msivO1") > 0.98 && sim.pvPos("msivO2") > 0.98 && sim.pvPos("msivO3") > 0.98 && sim.pvPos("msivO4") > 0.98;
      ind.srvShut = V.srv1.pos < 0.05 && V.srv2.pos < 0.05 && V.srv3.pos < 0.05 && V.srv4.pos < 0.05;
      ind.pOk = st.pressureMPa >= 0.5 && st.pressureMPa <= 7.8;
      ind.tgRun = !st.turbineTripped && (st.tgSpeedFrac || 0) > 0.5;
      ind.bypOp = bf > 20;
      ind.fwOut = sim.pvPos("fwL1") > 0.98 && sim.pvPos("fwL2") > 0.98;
      ind.fwpRun = mfw > 1;
      ind.fwAuto = st.feedAuto !== false;
      ind.lvOk = Math.abs(st.waterLevelM || 0) < 0.6;
      ind.lpA = !!S.rrp0.on;
      ind.lpB = !!S.rrp1.on;
      ind.rcicRdy = st.pressureMPa >= 1.0 && !st.rcicRun;
      ind.rcicRun = !!st.rcicRun;
      ind.lvlL2 = (st.waterLevelM || 0) < -1.0;
      ind.stmOk = st.pressureMPa >= 1.0;
      ind.thAlm = !!(sim._pw && sim._pw.ms && sim._pw.ms.therm);
      PPValves.warmVals(D, sim._pw && sim._pw.ms, n);
      V.fwVent = v("fwVent"); D.fill = String(Math.round(100 * (1 - (sim._fill ? sim._fill.a : 0))));
      return { d: D, m: Mm, s: S, v: V, dial: dial, ind: ind };
    }
  };
})();
