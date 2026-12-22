/* 2号機(PWR 412型 4ループ)の系統図。1号機 RBMK-1000 と同じ配管の盤(js/mimic.js)で描く。
 * 左の盤 = 一次冷却材系・格納容器(RV-1・PZR-1・SG 4基・RCP 4台・CVCS・安全注入/余熱除去)、
 * 中 = 主蒸気・タービン・復水器・脱気器・主給水ポンプ・高圧加熱器、
 * 右 = 発電機・系統・循環水・復水ポンプ・低圧加熱器・補助給水(AFW・CST)。
 * 同じ量を測る 4 基の SG の水位・圧力は計器ごとの揺らぎで少しずつ違う値を出す(PPMimic.Noise)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 1264, H = 686;
  var C = PPMimic.C;

  var EN = {
    "一次冷却材系・格納容器": "PRIMARY COOLANT / CV-1",
    "主蒸気・タービン": "MAIN STEAM / TURBINE",
    "発電機・復水・補助給水": "GEN / CONDENSATE / AFW",
    "格納容器 CV-1": "CONTAINMENT CV-1",
    "一次圧力": "RCS PRESS", "加圧器水位": "PZR LEVEL", "ヒータ": "HEATER", "スプレイ弁": "SPRAY V",
    "熱出力": "THERMAL", "燃料温度": "FUEL TEMP", "ホウ素": "BORON",
    "高温側": "HOT LEG", "低温側": "COLD LEG", "一次流量": "RCS FLOW",
    "CVCS 化学体積制御": "CVCS", "ホウ酸": "BORIC", "抽出弁": "LETDOWN", "充填": "CHG",
    "安全注入・余熱除去": "SI / RHR", "余熱除去": "RHR",
    "主蒸気": "MAIN STEAM", "SG圧力": "SG PRESS", "隔離弁": "MSIV", "ガバナ弁": "GOV V",
    "バイパス弁": "BYPASS V", "高圧": "HP", "低圧": "LP", "復水器": "CONDENSER",
    "ホットウェル": "HOTWELL", "抽気": "EXTRACTION", "脱気器 DA-1": "DEAERATOR DA-1",
    "主給水ポンプ": "FEED PUMPS", "高圧加熱器": "HP HEATER", "給水調節弁": "FEED REG V", "給水": "FEEDWATER",
    "発電機": "GENERATOR", "遮断器": "BREAKER", "系統": "GRID", "電気出力": "ELEC OUT", "指令": "DEMAND",
    "循環水": "CIRC WATER", "取水": "INTAKE", "放水": "OUTFALL",
    "復水ポンプ": "COND PUMPS", "低圧加熱": "LP HTR",
    "補助給水 AFW": "AUX FEEDWATER", "復水貯蔵": "COND STOR",
    "一次高温": "HOT LEG", "一次低温": "COLD LEG", "復水": "CONDENSATE", "安全系": "SAFETY"
  };
  if (typeof I18N !== "undefined") {
    Object.keys(EN).forEach(function (k) {
      if (I18N[k] == null) I18N[k] = EN[k];
      if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k;
    });
  }

  var SGX = [264, 360, 456, 552];
  var MFX = [816, 906];

  function build() {
    var m = PPMimic(W, H, { seams: [664, 976] }), p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;

    // ---------- 格納容器の枠(薄い破線) ----------
    m.raw('<rect x="14" y="22" width="638" height="494" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 CV-1", 644, 26, "ra");

    // ---------- 主蒸気ヘッダ(SG 4基 → 隔離弁 → ガバナ弁 → タービン) ----------
    p([[SGX[0] + 38, 120], [800, 120], [800, 190]], C.steam, 7, false, [[0, 0.72], [1, 0.8]]);
    SGX.forEach(function (x) { p([[x + 38, 154], [x + 38, 120]], C.steam, 7, true); });

    // ---------- 給水ヘッダ(給水調節弁 → SG 4基) ----------
    p([[676, 626], [676, 138], [SGX[0] + 14, 138], [SGX[0] + 14, 154]], C.feed, 5, false, [[0, 0.45], [1, 0.25]]);
    SGX.slice(1).forEach(function (x) { p([[x + 14, 138], [x + 14, 154]], C.feed, 5); });
    SGX.forEach(function (x) { hop(x + 38, 138, "v", 7); });

    // ---------- 一次高温側(RV-1 → SG 4基) & 加圧器サージ管 ----------
    p([[140, 286], [SGX[3] + 20, 286]], C.hot, 6, false, [[0, 0.28], [0, 0.65]]);
    SGX.forEach(function (x) { p([[x + 20, 286], [x + 20, 264]], C.hot, 6); });
    p([[172, 152], [172, 286]], C.hot, 5);

    // ---------- 一次低温側(SG 4基 → RCP 4台 → RV-1) & スプレイ管 ----------
    p([[SGX[0] + 56, 456], [SGX[3] + 56, 456]], C.cool, 6);
    p([[SGX[0] + 56, 456], [242, 456], [242, 376], [140, 376]], C.cool, 6, false, [[0, 0.5], [2, 0.55]]);
    // スプレイ配管(低温側 → 加圧器)
    p([[242, 376], [242, 114], [196, 114]], C.cool, 4, true, [[0, 0.52]]);
    hop(242, 286, "v", 4);
    m.valve("spr", 242, 114, "v", true, 7);
    tag("スプレイ弁", 256, 98);

    // SG 4基 + RCP 4台
    SGX.forEach(function (x, k) {
      var cx = x + 56;
      p([[cx, 264], [cx, 456]], C.cool, 6, true);
      hop(cx, 286, "v", 6);
      // 蒸気発生器(SG)
      m.raw('<rect x="' + x + '" y="154" width="76" height="110" rx="22" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2"/>');
      m.raw('<path d="M' + (x + 20) + ' 262 V190 A18 16 0 0 1 ' + (x + 56) + ' 190 V262" fill="none" stroke="#9b988b" stroke-width="2"/>');
      tag("SG-" + (k + 1), x + 38, 161, "eq ca");
      dig("sgl" + k, "%", x + 8, 198, 60, 3);
      dig("sgp" + k, "MPa", x + 3, 228, 70, 3, 2);
      // RCP ポンプ列
      m.pump(cx, 356, 13, "d");
      m.check(cx, 394, "v");
      tag("RCP-" + (k + 1), cx - 44, 326);
      m.lamp("rcp" + k, cx + 17, 351);
      dig("rf" + k, "%", cx - 64, 416, 56, 3);
    });

    // ---------- 原子炉容器 RV-1 & CRDM ----------
    m.raw('<path d="M64 176 V214 M82 176 V214 M100 176 V214 M54 176 H110" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("CRDM", 26, 156);
    dig("rod", "step", 26, 184, 86, 3);
    m.raw('<rect x="24" y="214" width="116" height="208" rx="18" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    tag("RV-1", 82, 222, "eq ca");
    [
      ["mwt", "MWt", 4, 0, "熱出力"],
      ["fuelT", "°C", 4, 0, "燃料温度"],
      ["boron", "ppm", 4, 0, "ホウ素"],
      ["xe", "", 3, 2, "Xe-135"]
    ].forEach(function (r, i) {
      note(r[4], 34, 242 + i * 42);
      dig(r[0], r[1], 30, 254 + i * 42, 104, r[2], r[3]);
    });

    // 高温側・低温側・一次流量計
    tag("高温側", 148, 294);
    dig("thot", "°C", 148, 310, 82, 4, 1);
    tag("低温側", 148, 342);
    dig("tcold", "°C", 148, 384, 82, 4, 1);
    tag("一次流量", 206, 466);
    dig("rcsf", "%", 206, 482, 66, 3);
    m.strip("rcsf", 278, 482, 74, "0", "130", "%", null, 50 / 130);

    // ---------- 加圧器 PZR-1 ----------
    m.raw('<rect x="148" y="40" width="48" height="112" rx="22" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("PZR-1", 172, 48, "eq ca");
    m.raw('<path d="M160 124 L166 118 L172 124 L178 118 L184 124" fill="none" stroke="' + m.INK + '" stroke-width="1.6"/>');
    m.pilot("htr", 167, 134, "a");
    note("ヒータ", 142, 130, "ra");
    note("一次圧力", 206, 36);
    dig("pP", "MPa", 206, 48, 88, 4, 2);
    m.strip("pP", 206, 74, 88, "0", "20", "MPa", 16.9 / 20);
    note("加圧器水位", 304, 36);
    dig("pzrL", "%", 304, 48, 72, 3);
    m.strip("pzrL", 304, 74, 72, "0", "100", "%", 0.85, 0.15);

    // 蓄圧タンク ACC-1/2
    p([[462, 492], [462, 456]], C.eccs, 4);
    p([[496, 492], [496, 456]], C.eccs, 4);
    m.raw('<circle cx="462" cy="494" r="13" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="1.8"/><circle cx="496" cy="494" r="13" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="1.8"/>');
    tag("ACC-1/2", 516, 486);

    // ---------- 左盤下部: CVCS & 安全注入・余熱除去 ----------
    tag("CVCS 化学体積制御", 164, 526, "sec");
    m.box(164, 554, 62, 32, "#c8c5b5", 2); tag("VCT", 195, 563, "ca");
    m.box(164, 608, 62, 32, "#c8c5b5", 2); tag("ホウ酸", 195, 617, "ca");
    p([[226, 570], [364, 570], [364, 456]], C.boron, 4, false, [[1, 0.5]]);
    p([[226, 624], [268, 624], [268, 570]], C.boron, 4);
    m.valve("dil", 248, 570, "h", false, 7);
    m.valve("bor", 248, 624, "h", false, 7);
    m.pump(312, 570, 11, "r");
    tag("CHP", 312, 545, "ca");
    m.lamp("chp", 300, 586);
    p([[386, 456], [386, 628], [306, 628]], C.boron, 4, false, [[0, 0.55]]);
    m.valve("ltd", 386, 602, "v", false, 7);
    note("抽出弁", 374, 597, "ra");

    tag("安全注入・余熱除去", 424, 526, "sec");
    m.box(424, 554, 64, 32, "#c8c5b5", 2); tag("RWST", 456, 563, "ca");
    m.box(424, 610, 64, 32, "#c8c5b5", 2); tag("RHX", 456, 619, "ca");
    p([[488, 570], [594, 570], [594, 456]], C.eccs, 4, false, [[1, 0.5]]);
    m.pump(534, 570, 11, "r"); m.check(572, 570, "r");
    tag("SIP", 534, 545, "ca"); m.lamp("sip", 522, 586);
    p([[488, 626], [624, 626], [624, 456]], C.eccs, 4, false, [[1, 0.45]]);
    m.pump(552, 626, 11, "r");
    tag("RHP", 552, 601, "ca"); m.lamp("rhp", 540, 642);

    // 凡例
    [
      ["一次高温", C.hot], ["一次低温", C.cool], ["主蒸気", C.steam],
      ["給水", C.feed], ["復水", C.cond], ["CVCS", C.boron], ["安全系", C.eccs]
    ].forEach(function (r, i) {
      var y = 536 + i * 20;
      m.raw('<path d="M22 ' + y + ' H50" stroke="' + r[1] + '" stroke-width="6"/>');
      note(r[0], 58, y - 5);
    });

    tag("一次冷却材系・格納容器", 8, 1, "sec");

    // ---------- 中央盤: 主蒸気・タービン・復水器・脱気器・給水 ----------
    tag("主蒸気・タービン", 672, 1, "sec");
    tag("主蒸気", 676, 36); dig("stm", "t/h", 676, 52, 84, 4);
    tag("SG圧力", 772, 36); dig("sgpH", "MPa", 772, 52, 76, 3, 2);

    m.valve("msiv", 718, 120, "h"); tag("隔離弁", 718, 94, "ca");
    m.valve("tcv", 800, 152, "v", true); tag("ガバナ弁", 814, 144);

    // バイパス弁
    p([[766, 120], [766, 304], [796, 304]], C.steam, 5, false, [[0, 0.72]]);
    m.valve("bpv", 766, 212, "v", true);
    tag("バイパス弁", 760, 180, "ra");
    dig("bpvf", "t/h", 684, 204, 58, 4);

    // タービン軸・車室(高圧 + 低圧)
    p([[836, 186], [836, 166], [896, 166], [896, 184]], C.steam, 6);
    p([[918, 250], [918, 286]], C.steam, 12);
    m.raw('<path d="M786 212 H1092" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M788 194 L848 182 V242 L788 230 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M874 184 L962 164 V260 L874 240 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 818, 204, "ca");
    tag("低圧", 918, 204, "ca");
    tag("TG-1", 772, 258); dig("rpm", "rpm", 808, 254, 78, 4);

    // 復水器・ホットウェル
    m.box(796, 286, 168, 46, null, 2.5);
    tag("復水器", 804, 294, "eq");
    m.box(836, 332, 88, 22, "#c8c5b5", 2);
    note("ホットウェル", 880, 338, "ca");

    // 脱気器 DA-1
    p([[850, 374], [850, 396]], C.steam, 4); m.arrow(850, 368, "d", C.steam); note("抽気", 858, 372);
    m.drum(792, 396, 146, 30);
    tag("脱気器 DA-1", 865, 403, "eq ca");

    // 主給水ポンプ MFP-A/B & 高圧加熱器 & 給水調節弁
    p([[865, 426], [865, 456]], C.feed, 5, false, [[0, 0.55]]);
    p([[MFX[0], 456], [MFX[1], 456]], C.feed, 5);
    MFX.forEach(function (x, k) {
      p([[x, 456], [x, 548]], C.feed, 5);
      m.valve("mfi" + k, x, 472, "v", false, 7);
      m.pump(x, 504, 12, "d");
      m.check(x, 532, "v");
      tag(k ? "MFP-B" : "MFP-A", x + 15, 488);
      m.lamp("mfp" + k, x + 15, 506);
    });
    tag("主給水ポンプ", 872, 434);
    p([[MFX[0], 548], [MFX[1], 548]], C.feed, 5);
    p([[860, 548], [860, 626], [676, 626]], C.feed, 5, false, [[1, 0.5]]);
    m.box(796, 566, 128, 30, "#c8c5b5", 2);
    tag("高圧加熱器", 860, 574, "ca");

    m.valve("frv", 734, 626, "h", true);
    tag("給水", 694, 412); dig("fwt", "t/h", 694, 428, 84, 4);
    tag("給水調節弁", 734, 588, "ca"); dig("frvp", "%", 705, 642, 58, 3);

    // ---------- 右盤: 発電機・系統・循環水・復水・補助給水 ----------
    tag("発電機・復水・補助給水", 984, 1, "sec");
    m.box(1002, 188, 90, 48, null, 2.5);
    tag("GEN-1", 1047, 195, "eq ca");
    tag("発電機", 1047, 214, "ca");
    p([[1047, 188], [1047, 94], [1248, 94]], m.INK, 2.5);
    m.arrow(1256, 94, "r", m.INK);
    m.box(1112, 86, 16, 16, "#151715", 1.5);
    m.lamp("brk", 1106, 68);
    tag("遮断器", 1136, 68);
    tag("系統", 1244, 72, "ra");
    tag("電気出力", 1060, 122); dig("mwe", "MWe", 1060, 138, 88, 4);
    tag("指令", 1160, 122); dig("cmd", "MWe", 1160, 138, 88, 4);

    // 循環水
    p([[1252, 344], [1116, 344]], C.cw, 6, false, [[0, 0.55]]); note("取水", 1254, 350, "ra");
    [1116, 1188].forEach(function (x, k) {
      p([[x, 344], [x, 294]], C.cw, 6);
      m.pump(x, 318, 11, "u");
      tag("CW-" + (k + 1), x + 14, 300);
      m.lamp("cw" + k, x + 14, 318);
    });
    p([[1188, 294], [964, 294]], C.cw, 6, true, [[0, 0.55]]);
    p([[964, 318], [1034, 318], [1034, 350]], C.cw, 6, false, [[1, 0.6]]);
    m.arrow(1034, 358, "d", C.cw); note("放水", 1042, 342);
    tag("循環水", 1116, 266);

    // 復水系
    p([[880, 354], [880, 370], [1180, 370]], C.cond, 5, false, [[1, 0.45]]);
    [1106, 1180].forEach(function (x, k) {
      p([[x, 370], [x, 442]], C.cond, 5);
      m.pump(x, 404, 11, "d");
      tag("CEP-" + (k + 1), x + 14, 386);
      m.lamp("cep" + k, x + 14, 404);
    });
    tag("復水ポンプ", 1098, 353);
    p([[1180, 442], [954, 442], [954, 411], [938, 411]], C.cond, 5, false, [[0, 0.42]]);
    m.box(994, 426, 72, 30, "#c8c5b5", 2);
    tag("低圧加熱", 1030, 434, "ca");

    // 補助給水 AFW
    tag("補助給水 AFW", 984, 488, "sec");
    m.box(1178, 514, 74, 58, null, 2);
    tag("CST-1", 1215, 524, "eq ca");
    note("復水貯蔵", 1215, 548, "ca");
    p([[1215, 572], [1215, 636], [1054, 636]], C.eccs, 5, false, [[1, 0.3]]);
    [1054, 1124].forEach(function (x, k) {
      p([[x, 636], [x, 548]], C.eccs, 5);
      m.pump(x, 592, 11, "u");
      tag(k ? "AFW-B" : "AFW-A", x + 14, 572);
      m.lamp("afw" + k, x + 14, 590);
    });
    p([[1124, 548], [992, 548], [992, 626], [860, 626]], C.eccs, 5, false, [[1, 0.5]]);
    m.valve("afwv", 1016, 548, "h", false, 8);

    return m;
  }

  var M = null, host = null, inner = null, N = PPMimic.Noise();
  function fit() {
    if (!host || !inner) return;
    var cw = host.clientWidth, ch = host.clientHeight;
    if (!cw || !ch) return;
    var k = Math.min(cw / W, ch / H);
    inner.style.transform = "translate(" + Math.max(0, (cw - W * k) / 2).toFixed(1) + "px," + Math.max(0, (ch - H * k) / 2).toFixed(1) + "px) scale(" + k.toFixed(4) + ")";
  }
  function mount() {
    host = document.getElementById("diaWrap");
    if (!host) return;
    host.classList.add("mm-wrap");
    host.innerHTML = '<div class="mm" id="pwrMimic"></div>';
    inner = host.firstChild;
    M = build();
    inner.innerHTML = M.html();
    M.bind(inner);
    if (typeof _walk === "function" && typeof LANG !== "undefined" && LANG !== "ja") _walk(inner);
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(host);
    else addEventListener("resize", fit);
  }
  function f0(v) { return String(Math.round(v)); }
  function fd(v, d) { return (Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v).toFixed(d); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function update(st, info) {
    if (!M || !st) return;
    N.step(st.t || 0);
    var n = N.n, D = {}, Mm = {}, S = {}, V = {}, P = {};
    var ratedSteam = (info && info.steamRatedTph) || 6812;
    var rcpOn = (info && info.rcpOn) || [true, true, true, true];
    var steps = Math.round((1 - st.rodInsertion) * 228);

    D.rod = f0(cl(steps, 0, 228));
    D.mwt = f0(cl(st.thermalMW, 0, 9999));
    D.fuelT = f0(cl(st.fuelTempC, 0, 9999));
    D.boron = f0(cl(st.boronPpm, 0, 9999));
    D.xe = fd(cl(st.xenon, 0, 9.99), 2);
    D.thot = fd(cl(st.tHotC, 0, 999.9), 1);
    D.tcold = fd(cl(st.tColdC, 0, 999.9), 1);
    D.pP = fd(cl(st.primaryPressureMPa, 0, 25), 2);
    Mm.pP = cl(st.primaryPressureMPa / 20, 0, 1);
    D.pzrL = f0(cl(st.pressurizerLevelFrac * 100, 0, 100));
    Mm.pzrL = cl(st.pressurizerLevelFrac, 0, 1);
    P.htr = st.pressurizerHeaterFrac > 0.01;
    V.spr = { pos: cl(st.pressurizerSprayFrac || 0, 0, 1) };

    var tr = st.rcpTripped || [];
    for (var k = 0; k < 4; k++) {
      var sgLv = cl(st.sgLevelFrac * 100 + n("sgl" + k, 0.7, 5), 0, 150);
      var sgPr = cl(st.sgPressureMPa + n("sgp" + k, 0.008, 4), 0, 12);
      D["sgl" + k] = f0(sgLv);
      D["sgp" + k] = fd(sgPr, 2);
      var cmdOn = !!(rcpOn[k] && !tr[k]);
      var spL = window.PPSpin ? PPSpin.lamp("rcp" + k, cmdOn, st.t, 4, 8) : { lit: cmdOn, blink: false };
      var spd = window.PPSpin ? PPSpin.v("rcp" + k, cmdOn, st.t, 4, 8) : (cmdOn ? 1 : 0);
      S["rcp" + k] = { on: cmdOn, blink: !!spL.blink };
      D["rf" + k] = f0(cl(spd * 100 + (spd > 0.05 ? n("rf" + k, 0.6, 2) : 0), 0, 110));
    }
    D.rcsf = f0(cl(st.flowFrac * 100, 0, 130));
    Mm.rcsf = cl(st.flowFrac * 100 / 130, 0, 1);

    // CVCS & 安全系
    S.chp = true;
    V.bor = st.boronMode === "borate";
    V.dil = st.boronMode === "dilute";
    V.ltd = true;
    S.sip = false;
    S.rhp = st.icId === "cold_shutdown";

    // 二次系
    var stmTph = Math.max(0, st.steamFlowFrac * ratedSteam);
    var fwTph = Math.max(0, st.feedFlowFrac * ratedSteam);
    var bpvTph = Math.max(0, (st.steamDumpFrac || 0) * ratedSteam);
    D.stm = f0(cl(stmTph, 0, 9999));
    D.sgpH = fd(cl(st.sgPressureMPa, 0, 12), 2);
    V.msiv = true;
    V.tcv = { pos: st.turbineTripped ? 0 : cl(st.turbineValve || 0, 0, 1) };
    V.bpv = { pos: cl((st.steamDumpFrac || 0) / 0.5, 0, 1) };
    D.bpvf = f0(cl(bpvTph, 0, 9999));

    var rpm = st.tgSpeedFrac != null ? Math.round(1800 * st.tgSpeedFrac)
      : (window.PPSpin ? Math.round(1800 * PPSpin.v("tg", !st.turbineTripped, st.t, 120, 600)) : (st.turbineTripped ? 0 : 1800));
    D.rpm = f0(cl(rpm, 0, 9999));
    D.mwe = f0(cl(st.electricMW, 0, 9999));
    D.cmd = f0(cl(st.gridDemandMW, 0, 9999));
    S.brk = st.breakerClosed != null ? !!st.breakerClosed : !st.turbineTripped;

    var fwRun = st.feedFlowFrac > 0.02;
    S.mfp0 = fwRun; S.mfp1 = fwRun;
    V.mfi0 = fwRun; V.mfi1 = fwRun;
    V.frv = { pos: cl((st.feedFlowFrac || 0) / 1.3, 0, 1) };
    D.fwt = f0(cl(fwTph, 0, 9999));
    D.frvp = f0(cl((st.feedFlowFrac || 0) / 1.3 * 100, 0, 100));

    S.cw0 = true; S.cw1 = true;
    S.cep0 = fwRun || !st.turbineTripped; S.cep1 = fwRun;
    var afw = !!st.afwOn;
    S.afw0 = !!(st.afwElecRun && st.afwElecRun[0]); S.afw1 = !!(st.afwElecRun && st.afwElecRun[1]); V.afwv = afw;

    M.set({ d: D, m: Mm, s: S, v: V, p: P });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  window.PwrSysDiag = { update: update, fit: fit, W: W, H: H, mimic: function () { return M; } };
})();
