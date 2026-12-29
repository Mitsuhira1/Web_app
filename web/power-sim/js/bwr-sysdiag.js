/* 3号機(BWR-5)の系統図。1号機 RBMK-1000 と同じ配管の盤(js/mimic.js)で描く。
 * 左の盤 = 原子炉圧力容器(RPV)・再循環系 2ループ(RCP-A/B)・格納容器(DW/S/P)・CRD・ECCS/SLC、
 * 中 = 主蒸気・MSIV・SRV・タービン・バイパス弁・復水器・給水ポンプ 3台・給水調節弁、
 * 右 = 発電機・系統・循環水・復水ポンプ・復水脱塩器・低圧加熱器・CST。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 1264, H = 686;
  var C = PPMimic.C;

  var EN = {
    "原子炉・再循環・格納容器": "REACTOR / RECIRC / PCV",
    "主蒸気・タービン・給水": "MAIN STEAM / TURBINE / FEED",
    "発電機・循環水・復水系": "GEN / CIRC / CONDENSATE",
    "格納容器 DW": "DRYWELL DW", "サプレッションプール": "SUPPRESSION POOL", "ベント管": "VENT",
    "乾燥器": "DRYER", "分離器": "SEP", "ジェットポンプ": "JET PUMPS",
    "熱出力": "THERMAL", "炉心ボイド": "VOID FRAC", "燃料温度": "FUEL TEMP", "冷却材温度": "COOLANT T",
    "原子炉圧力": "RPV PRESS", "炉心流量": "CORE FLOW", "原子炉水位": "RPV LEVEL",
    "APRM 出力": "APRM PWR", "CRD 制御棒": "CRD RODS",
    "流量弁 A": "FCV-A", "流量弁 B": "FCV-B", "SRV 逃がし弁": "SRV",
    "非常用炉心冷却系 ECCS / SLC": "ECCS / SLC",
    "MSIV 隔離弁": "MSIV", "主蒸気": "MAIN STEAM", "加減弁": "CV", "バイパス弁": "BYPASS V",
    "高圧": "HP", "低圧": "LP", "復水器": "CONDENSER", "ホットウェル": "HOTWELL",
    "給水ポンプ": "FEED PUMPS", "流量 t/h": "FLOW t/h", "高圧加熱": "HP HTR",
    "給水調節弁": "FEED REG V", "給水": "FEEDWATER",
    "発電機": "GENERATOR", "遮断器": "BREAKER", "系統": "GRID", "電気出力": "ELEC OUT", "指令": "DEMAND",
    "循環水": "CIRC WATER", "取水": "INTAKE", "放水": "OUTFALL",
    "復水ポンプ": "COND PUMPS", "脱塩器": "POLISHER", "低圧加熱器": "LP HEATER", "復水貯蔵": "COND STOR",
    "再循環水": "RECIRC", "復水": "CONDENSATE", "非常系": "ECCS"
  };
  if (typeof I18N !== "undefined") {
    Object.keys(EN).forEach(function (k) {
      if (I18N[k] == null) I18N[k] = EN[k];
      if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k;
    });
  }

  var FWX = [748, 822, 896];
  var ECX = [234, 344, 454, 564];
  var ECN = ["RCIC", "HPCS", "LPCS", "SLC"];

  function build() {
    var m = PPMimic(W, H, { seams: [648, 964] }), p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;

    // ---------- 格納容器(Mark-II ドライウェル + 環状サプレッションプール) ----------
    m.raw('<rect x="14" y="22" width="620" height="498" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 DW", 24, 26);
    // ドライウェル床スラブ + ベント管 + サプレッションプール(左・右チャンバ)
    m.raw('<path d="M14 414 H244 M404 414 H634" stroke="#767a70" stroke-width="2"/>');
    m.box(24, 444, 210, 66, "#c8c5b5", 2);
    m.box(414, 444, 210, 66, "#c8c5b5", 2);
    m.raw('<path d="M210 414 V466 M438 414 V466" stroke="#7a7e75" stroke-width="6"/>');
    note("ベント管", 162, 422);
    tag("サプレッションプール", 32, 452); tag("S/P", 450, 452);

    // ---------- 主蒸気配管(RPV 頂部 → MSIV → 加減弁 → タービン) ----------
    p([[324, 48], [324, 34], [800, 34], [800, 168]], C.steam, 7, false, [[1, 0.42], [2, 0.8]]);
    // SRV 逃がし安全弁 → サプレッションプール(給水配管の上をホップ交差)
    p([[592, 34], [592, 444]], C.steam, 5, true, [[0, 0.55]]);
    m.valve("srv", 592, 152, "v");
    tag("SRV 逃がし弁", 576, 145, "ra");

    // ---------- 給水配管(給水ポンプ → 高圧加熱器 → 給水調節弁 → RPV) ----------
    p([[FWX[0], 598], [FWX[2], 598]], C.feed, 5);
    p([[FWX[0], 598], [670, 598], [670, 212], [404, 212]], C.feed, 5, false, [[1, 0.72], [2, 0.45]]);
    hop(592, 212, "v", 5);

    // ---------- 再循環系 2 ループ(RCP-A / RCP-B) ----------
    // ループ A(左)
    p([[244, 360], [116, 360], [116, 248], [244, 248]], C.cool, 6, false, [[1, 0.1], [2, 0.5]]);
    m.valve("rsvA", 184, 360, "h", false, 7);
    m.pump(116, 326, 13, "u");
    m.valve("fcvA", 116, 282, "v", true, 8);
    tag("RCP-A", 96, 310, "ra"); m.lamp("rcp0", 72, 328);
    tag("流量弁 A", 94, 274, "ra");
    dig("rcs0", "%", 136, 294, 60, 3);
    // ループ B(右)
    p([[404, 360], [510, 360], [510, 248], [404, 248]], C.cool, 6, false, [[1, 0.1], [2, 0.5]]);
    m.valve("rsvB", 456, 360, "h", false, 7);
    m.pump(510, 326, 13, "u");
    m.valve("fcvB", 510, 282, "v", true, 8);
    tag("RCP-B", 528, 310); m.lamp("rcp1", 528, 328);
    tag("流量弁 B", 528, 274);
    dig("rcs1", "%", 426, 294, 60, 3);

    // ---------- 原子炉圧力容器 RPV ----------
    m.raw('<rect x="244" y="48" width="160" height="340" rx="42" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    // 乾燥器・気水分離器・ジェットポンプの模式記号
    m.raw('<rect x="278" y="70" width="92" height="12" fill="#c8c5b5" stroke="' + m.INK + '" stroke-width="1.3"/>');
    m.raw('<path d="M276 106 l12 -14 l12 14 l12 -14 l12 14 l12 -14 l12 14 l12 -14 l12 14" fill="none" stroke="#6f7368" stroke-width="1.6"/>');
    // ジェットポンプ(上端ノズル＋スロート＋下方へ広がるディフューザの実機模式記号＋左右指示線)
    m.raw('<path d="M253 256 H265 L262 270 V294 L265 342 H253 L256 294 V270 Z M383 256 H395 L392 270 V294 L395 342 H383 L386 294 V270 Z" fill="#c8c5b5" stroke="' + m.INK + '" stroke-width="1.3"/>'
      + '<path d="M245 248 H259 V265 M403 248 H389 V265" fill="none" stroke="' + m.INK + '" stroke-width="1.8"/>'
      + '<path d="M259 244 V234 H389 V244" fill="none" stroke="#6f7368" stroke-width="1.2"/>'
      + '<path d="M256 241 L259 245 L262 241 M386 241 L389 245 L392 241" fill="none" stroke="#6f7368" stroke-width="1.2"/>');
    note("乾燥器", 324, 56, "ca");
    note("分離器", 324, 108, "ca");
    tag("ジェットポンプ", 324, 228, "ca");
    tag("RPV", 324, 122, "eq ca");
    [
      ["mwt", "MWt", 4, 0, "熱出力", 142],
      ["void", "%", 4, 1, "炉心ボイド", 184],
      ["fuelT", "°C", 4, 0, "燃料温度", 254],
      ["coolT", "°C", 3, 0, "冷却材温度", 296]
    ].forEach(function (r) {
      note(r[4], 278, r[5]);
      dig(r[0], r[1], 272, r[5] + 12, 104, r[2], r[3]);
    });

    // 下部制御棒駆動機構(CRD / HCU ペデスタル)
    m.raw('<path d="M298 336 V422 M324 336 V422 M350 336 V422 M288 422 H360" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("CRD 制御棒", 324, 426, "ca");
    dig("rod", "%", 290, 444, 68, 3);
    m.box(252, 474, 144, 36, "#c8c5b5", 1.8);
    tag("CRD-A", 254, 479); m.lamp("crd0", 292, 480);
    tag("CRD-B", 324, 479); m.lamp("crd1", 361, 480);
    note("HCU", 324, 496, "ca");

    // RPV 周辺計器(左上・右上)
    tag("原子炉圧力", 26, 48); dig("pP", "MPa", 26, 64, 84, 3, 2); m.strip("pP", 26, 90, 84, "0", "9", "MPa", 7.85 / 9);
    tag("炉心流量", 122, 48); dig("cfl", "%", 122, 64, 86, 4, 1); m.strip("cfl", 122, 90, 86, "0", "130", "%", null, 45 / 130);
    tag("原子炉水位", 26, 126); dig("lvl", "mm", 26, 142, 92, 4); m.strip("lvl", 26, 168, 182, "-1200", "+1200", "mm", 2000 / 2400, 400 / 2400);

    tag("APRM 出力", 422, 54); dig("aprm", "%", 422, 70, 86, 4, 1);
    tag("Xe-135", 422, 106); dig("xe", "比", 422, 122, 72, 3, 2);

    // ---------- 左盤下部: 非常用炉心冷却系 ECCS / SLC & 凡例 ----------
    tag("非常用炉心冷却系 ECCS / SLC", 138, 528, "sec");
    p([[ECX[0], 650], [617, 650], [617, 510]], C.eccs, 4, true, [[1, 0.5]]); note("サプレッションプールから", 602, 534, "ra");
    p([[ECX[0], 556], [ECX[3], 556]], C.eccs, 4);
    p([[324, 556], [324, 524]], C.eccs, 4); m.arrow(324, 518, "u", C.eccs);
    ECX.forEach(function (x, k) {
      p([[x, 650], [x, 556]], C.eccs, 4);
      m.pump(x, 616, 11, "u");
      m.valve("ev" + k, x, 580, "v", false, 7);
      tag(ECN[k], x + 15, 598);
      m.lamp("ec" + k, x + 15, 616);
    });

    // 凡例
    [
      ["主蒸気", C.steam], ["再循環水", C.cool], ["給水", C.feed],
      ["復水", C.cond], ["循環水", C.cw], ["非常系", C.eccs]
    ].forEach(function (r, i) {
      var y = 540 + i * 21;
      m.raw('<path d="M22 ' + y + ' H50" stroke="' + r[1] + '" stroke-width="6"/>');
      note(r[0], 58, y - 5);
    });

    tag("原子炉・再循環・格納容器", 8, 1, "sec");

    // ---------- 中央盤: 主蒸気・タービン・復水器・給水ポンプ ----------
    tag("主蒸気・タービン・給水", 656, 1, "sec");
    m.valve("msiv", 698, 34, "h"); tag("MSIV 隔離弁", 698, 50, "ca");
    tag("主蒸気", 856, 20); dig("stm", "t/h", 856, 36, 86, 4);
    m.valve("tcv", 800, 118, "v", true); tag("加減弁", 814, 110);

    // バイパス弁
    p([[762, 34], [762, 286], [788, 286]], C.steam, 5, false, [[0, 0.72]]);
    m.valve("bpv", 762, 168, "v", true);
    tag("バイパス弁", 738, 150, "ra");
    dig("bpvf", "t/h", 668, 168, 66, 4);

    // タービン車室(高圧 + 低圧)
    p([[832, 166], [832, 146], [886, 146], [886, 164]], C.steam, 6);
    p([[907, 230], [907, 266]], C.steam, 12);
    m.raw('<path d="M784 192 H1086" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M786 174 L844 162 V222 L786 210 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M866 164 L952 144 V240 L866 220 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 815, 184, "ca"); tag("低圧", 909, 184, "ca");
    tag("TG-1", 784, 232); m.lamp("tg", 826, 234);

    // 復水器
    m.box(788, 266, 166, 44, null, 2.5); tag("復水器", 796, 274, "eq");
    m.box(828, 310, 88, 22, "#c8c5b5", 2); note("ホットウェル", 872, 316, "ca");

    // 給水ポンプ FWP-A/B/C & 高圧加熱器 & 給水調節弁
    p([[FWX[0], 498], [1008, 498]], C.feed, 5, false, [[0, 0.85]]);
    FWX.forEach(function (x, k) {
      p([[x, 498], [x, 598]], C.feed, 5);
      m.valve("fwi" + k, x, 514, "v", false, 7);
      m.pump(x, 546, 12, "d");
      m.check(x, 576, "v");
      tag("FWP-" + "ABC"[k], x + 15, 530);
      m.lamp("fw" + k, x + 15, 548);
      dig("ff" + k, "t/h", x - 26, 610, 52, 4);
    });
    tag("給水ポンプ", 822, 474, "ca");
    note("流量 t/h", 722, 638);

    m.box(646, 404, 48, 34, "#c8c5b5", 2); tag("高圧加熱", 700, 414);
    m.valve("frv", 670, 336, "v", true);
    tag("給水調節弁", 684, 326); dig("frvp", "%", 684, 344, 58, 3);
    tag("給水", 680, 222); dig("fwt", "t/h", 680, 238, 76, 4); dig("fwT", "°C", 680, 266, 64, 3);

    // ---------- 右盤: 発電機・循環水・復水系 ----------
    tag("発電機・循環水・復水系", 972, 1, "sec");
    m.box(996, 168, 90, 48, null, 2.5);
    tag("GEN-1", 1041, 175, "eq ca"); tag("発電機", 1041, 194, "ca");
    p([[1041, 168], [1041, 80], [1248, 80]], m.INK, 2.5); m.arrow(1256, 80, "r", m.INK);
    m.box(1108, 72, 16, 16, "#151715", 1.5); m.lamp("brk", 1102, 54); tag("遮断器", 1134, 54); tag("系統", 1244, 58, "ra");
    tag("電気出力", 1054, 108); dig("mwe", "MWe", 1054, 124, 88, 4);
    tag("指令", 1154, 108); dig("cmd", "MWe", 1154, 124, 88, 4);

    // 循環水
    p([[1252, 324], [1116, 324]], C.cw, 6, false, [[0, 0.55]]); note("取水", 1254, 330, "ra");
    [1116, 1188].forEach(function (x, k) {
      p([[x, 324], [x, 274]], C.cw, 6);
      m.pump(x, 298, 11, "u");
      tag("CW-" + (k + 1), x + 14, 280); m.lamp("cw" + k, x + 14, 298);
    });
    p([[1188, 274], [954, 274]], C.cw, 6, true, [[0, 0.55]]);
    p([[954, 298], [1034, 298], [1034, 332]], C.cw, 6, false, [[1, 0.6]]);
    m.arrow(1034, 340, "d", C.cw); note("放水", 1042, 324);
    tag("循環水", 1116, 244);

    // 復水系(復水ポンプ → 復水脱塩器 → 低圧加熱器 → 給水ポンプ吸込)
    p([[872, 332], [872, 360], [1166, 360]], C.cond, 5, false, [[1, 0.45]]);
    [1086, 1166].forEach(function (x, k) {
      p([[x, 360], [x, 424]], C.cond, 5);
      m.pump(x, 392, 11, "d");
      tag("CP-" + (k + 1), x + 14, 374); m.lamp("cp" + k, x + 14, 392);
    });
    tag("復水ポンプ", 1080, 340);
    p([[1086, 424], [1226, 424]], C.cond, 5);
    [1176, 1226].forEach(function (x, k) {
      p([[x, 424], [x, 498]], C.cond, 5);
      m.box(x - 14, 444, 28, 36, null, 2); tag(k ? "B" : "A", x, 456, "ca");
    });
    tag("脱塩器", 1154, 456, "ra");
    p([[1226, 498], [1050, 498]], C.cond, 5, false, [[0, 0.5]]);
    m.box(1008, 482, 86, 32, "#c8c5b5", 2); tag("低圧加熱器", 1051, 491, "ca");

    // 復水貯蔵タンク CST
    m.box(1124, 574, 116, 62, null, 2);
    tag("CST-1", 1182, 584, "eq ca"); note("復水貯蔵", 1182, 610, "ca");
    p([[1124, 606], [1052, 606], [1052, 514]], C.cond, 4, false, [[1, 0.5]]);

    return m;
  }

  var M = null, host = null, inner = null, N = PPMimic.Noise();
  function fit() {
    if (!host || !inner) return;
    var cw = host.clientWidth, ch = host.clientHeight;
    if (!cw || !ch) return;
    var k = PPMimic.fitK(cw, ch, W, H);
    inner.style.transform = "translate(" + Math.max(0, (cw - W * k) / 2).toFixed(1) + "px," + Math.max(0, (ch - H * k) / 2).toFixed(1) + "px) scale(" + k.toFixed(4) + ")";
  }
  function mount() {
    host = document.getElementById("diagWrap");
    if (!host) return;
    host.classList.add("mm-wrap");
    host.innerHTML = '<div class="mm" id="bwrMimic"></div>';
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
    var n = N.n, D = {}, Mm = {}, S = {}, V = {};
    var reliefP = (info && info.reliefStartMPa) || 7.4;

    D.mwt = f0(cl(st.thermalMW, 0, 9999));
    D.void = fd(cl(st.voidFrac * 100, 0, 100), 1);
    D.fuelT = f0(cl(st.fuelTempC, 0, 9999));
    D.coolT = f0(cl(st.coolantTempC, 0, 999));
    D.pP = fd(cl(st.pressureMPa, 0, 12), 2);
    Mm.pP = cl(st.pressureMPa / 9, 0, 1);
    D.cfl = fd(cl(st.flowFrac * 100, 0, 130), 1);
    Mm.cfl = cl(st.flowFrac * 100 / 130, 0, 1);
    var lvlMm = Math.round(st.waterLevelM * 1000) || 0;
    D.lvl = (lvlMm > 0 ? "+" : "") + f0(cl(lvlMm, -1200, 1200));
    Mm.lvl = cl((lvlMm + 1200) / 2400, 0, 1);
    D.aprm = fd(cl(st.powerFrac * 100, 0, 150), 1);
    D.xe = fd(cl(st.xenon, 0, 9.99), 2);
    D.rod = f0(cl((1 - st.rodInsertion) * 100, 0, 100));

    S.crd0 = true; S.crd1 = false;
    for (var e = 0; e < 4; e++) { S["ec" + e] = false; V["ev" + e] = false; }

    // 再循環 2 ループ
    var rcStopped = st.pumpTripped || st.recircPumpCmd < 0.01;
    for (var i = 0; i < 2; i++) {
      var lt = !!(st.recircLoopTripped && st.recircLoopTripped[i]);
      var ls = st.recircLoopSpeed ? st.recircLoopSpeed[i] : st.recircPumpSpeed;
      // 低速(起動はいつも低速から)の間は、速度指令によらず一定の低速で回る(2026-12-12)。止めたポンプは止まっている
      var off = st.recircPumpOn ? !st.recircPumpOn[i] : false, fast = st.recircPumpFast ? !!st.recircPumpFast[i] : true;
      var goal = fast ? st.recircPumpCmd : (st.recircLowSpeed || 0.25), stop = off || (fast && rcStopped) || st.pumpTripped;
      var run = !lt && !stop;
      var bl = lt ? ls > 0.01 : (stop ? ls > 0.01 : Math.abs(ls - goal) > 0.03);
      S["rcp" + i] = { on: run, blink: bl };
      V[i ? "rsvB" : "rsvA"] = true;
      V[i ? "fcvB" : "fcvA"] = { pos: cl(ls, 0, 1) };
      D["rcs" + i] = f0(cl(ls * 100 + (ls > 0.05 ? n("rcs" + i, 0.5, 2) : 0), 0, 120));
    }

    // 主蒸気・SRV・タービン
    var msivPos = st.msivOpenFrac == null ? 1 : st.msivOpenFrac;
    V.msiv = { pos: cl(msivPos, 0, 1) };
    V.srv = st.pressureMPa > reliefP;
    V.tcv = { pos: st.turbineTripped ? 0 : cl(st.turbineValve || 0, 0, 1) };
    V.bpv = { pos: cl((st.bypassKgS || 0) / 500, 0, 1) };
    D.stm = f0(cl(st.steamFlowKgS * 3.6, 0, 9999));
    D.bpvf = f0(cl((st.bypassKgS || 0) * 3.6, 0, 9999));
    var tgRun = st.tgRoll != null ? (!st.turbineTripped && (st.tgRoll || st.breakerClosed)) : !st.turbineTripped;
    var tgBlk = st.tgSpeedFrac != null && ((tgRun && st.tgSpeedFrac < 0.995) || (!tgRun && st.tgSpeedFrac > 0.01));
    S.tg = { on: tgRun, blink: tgBlk };
    S.brk = st.breakerClosed != null ? !!st.breakerClosed : !st.turbineTripped;
    D.mwe = f0(cl(st.electricMW, 0, 9999));
    D.cmd = f0(cl(st.gridDemandMW, 0, 9999));

    // 給水・循環水・復水
    var fwTph = Math.max(0, st.feedFlowKgS * 3.6);
    var fwRun = st.feedFlowKgS > 1;
    // 1 台ごとの分け前は回転に合わせる
    var fF = [0, 1, 2].map(function (i) { var x = info && info.fr && info.fr["rfp" + (i + 1)]; return x == null ? +!!(!st.feedPumpOn || st.feedPumpOn[i]) : x; }), fS = Math.max(fF[0] + fF[1] + fF[2], 0.05);
    for (var k = 0; k < 3; k++) {
      S["fw" + k] = !!(st.feedPumpOn ? st.feedPumpOn[k] : fwRun);
      V["fwi" + k] = fwRun && fF[k] > 0.02;
      var share = fwRun ? Math.max(0, fwTph * fF[k] / fS * (1 + n("fw" + k, 0.008, 2))) : 0;
      D["ff" + k] = f0(cl(share, 0, 9999));
    }
    var fv = st.feedValve != null ? st.feedValve : cl(st.feedFlowFrac / 1.06, 0, 1);
    V.frv = { pos: cl(fv, 0, 1) };
    D.frvp = f0(cl(fv * 100, 0, 100));
    D.fwt = f0(cl(fwTph, 0, 9999));
    D.fwT = f0(cl(st.feedTempC || 216, 0, 350));

    S.cw0 = true; S.cw1 = true;
    S.cp0 = fwRun || !st.turbineTripped; S.cp1 = fwRun;

    M.set({ d: D, m: Mm, s: S, v: V });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  window.BwrSysDiag = { update: update, fit: fit, W: W, H: H, mimic: function () { return M; } };
})();
