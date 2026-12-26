/* 1号機(RBMK-1000)の系統図。2026-12-07 ユーザーの指示「系統図を全面的に作り直す(平べったくて分かりにくい)・系統ごとに流量計」。
 * 見た目は配管の盤の案C(js/mimic.js)。左の盤 = 多重強制循環系(汽水分離器 4・主循環ポンプ 8・炉心・ECCS・停止時冷却)、
 * 中 = 主蒸気・タービン・復水器・脱気器・給水ポンプ、右 = 発電機・循環水・復水ポンプ・復水浄化・純水タンク・復水貯蔵タンク。
 * 値は app.js の render() から update(s, bs, ui) で入る(系統図のタブを開いている時だけ)。
 * 同じ量を測る別々の計器(4 つの分離器の水位など)は、計器ごとの揺らぎで少しずつ違う値を出す(PPMimic.Noise。模擬時間で進む)。
 * 弁・ポンプのランプは 赤=開・運転 / 緑=閉・停止(回り上がり・惰性の間は行き先の色が点滅)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 1264, H = 686, F = 5800;
  var C = PPMimic.C;
  // 英語の表記(i18n.js の辞書に足す)
  var EN = {
    "多重強制循環系": "FORCED CIRCULATION", "タービン": "TURBINE", "発電機・復水": "GENERATOR / CONDENSATE", "隔離弁": "MSIV", "MCP": "MCP", "燃料 最高": "FUEL MAX",
    "発電機・循環水": "GENERATOR / CIRC WATER", "復水浄化・補給": "POLISHING / MAKEUP",
    "吸込弁": "SUCTION V", "逆止弁": "CHECK V", "吐出弁": "DISCH V", "主循環ポンプ": "MCP", "流量 m³/h": "FLOW m³/h",
    "ループ 1": "LOOP 1", "ループ 2": "LOOP 2", "炉心": "CORE", "R-401 炉心": "R-401 CORE", "熱出力": "THERMAL", "燃料": "FUEL", "出口": "OUTLET",
    "RGK 分配群集合管": "RGK HEADERS", "主蒸気": "MAIN STEAM", "給水": "FEEDWATER", "給水調節弁": "FEED REG V",
    "主蒸気隔離弁": "MSIV", "加減弁": "CV", "高圧": "HP", "低圧": "LP", "発電機": "GENERATOR", "回転数": "SPEED",
    "ダンプ弁": "DUMP V", "復水器": "CONDENSER", "真空": "VACUUM", "ホットウェル": "HOTWELL", "遮断器": "BREAKER", "系統": "GRID",
    "循環水": "CIRC WATER", "取水": "INTAKE", "放水": "OUTFALL", "復水ポンプ": "CONDENSATE PUMPS", "復水流量": "COND FLOW",
    "脱塩器": "POLISHERS", "導電率": "CONDUCTIVITY", "水位調整弁": "LEVEL V", "脱気器": "DEAERATOR", "加熱蒸気": "HEATING STEAM",
    "給水ポンプ": "FEED PUMPS", "流量 t/h": "FLOW t/h", "復水貯蔵タンク": "CONDENSATE STORAGE", "補給ポンプ": "MAKEUP PUMPS",
    "補給": "MAKEUP", "補給弁": "MAKEUP V", "循環水 流量": "CW FLOW", "純水タンク": "DM WATER TANK", "純水製造": "DEMINERALIZED WATER", "注入弁": "INJ VALVE", "ECCS 水源": "ECCS SUPPLY", "ディーゼル": "DIESEL",
    "停止時冷却": "SHUTDOWN COOLING", "熱交換器": "SDC HX", "蒸気": "STEAM", "気水混合": "STEAM-WATER", "冷却材": "COOLANT", "復水": "CONDENSATE",
    "注入": "INJECTION", "開度": "POSITION", "タンク A": "TANK A", "タンク B": "TANK B"
  };
  if (typeof I18N !== "undefined") { Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; }); }

  var DR = [64, 190, 322, 448], DS = ["DS-1", "DS-2", "DS-3", "DS-4"];   // 汽水分離器の左端
  var MX = [160, 214, 268, 322, 392, 446, 500, 554];                    // 主循環ポンプの列
  var FX = [690, 746, 802, 858, 914];                                   // 給水ポンプの列
  var CPX = [1010, 1070, 1130], CWX = [1130, 1200], SDX = [470, 550], EPX = [230, 300];

  function build() {
    var m = PPMimic(W, H, { seams: [640, 960] }), p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;
    // ---------- 主蒸気(分離器 → 主蒸気隔離弁 → 加減弁 → 高圧タービン) ----------
    p([[DR[0] + 58, 74], [DR[0] + 58, 22], [800, 22], [800, 104]], C.steam, 7, false, [[1, 0.6], [2, 0.5]]);
    DR.slice(1).forEach(function (x) { p([[x + 58, 74], [x + 58, 22]], C.steam, 7, true); hop(x + 58, 40, "v", 7); });
    // 給水(給水調節弁 → 分離器)
    p([[668, 640], [668, 40], [DR[0] + 100, 40], [DR[0] + 100, 74]], C.feed, 5, false, [[0, 0.82], [1, 0.12], [1, 0.62]]);
    DR.slice(1).forEach(function (x) { p([[x + 100, 40], [x + 100, 74]], C.feed, 5); });
    // 降水管(分離器 → 吸込ヘッダ)・上昇管(炉心 → 分離器)
    p([[40, 380], [40, 132], [DR[3] + 108, 132]], C.mix, 6, false, [[0, 0.35], [1, 0.04]]);
    DR.forEach(function (x) { p([[x + 108, 132], [x + 108, 74]], C.mix, 6); });
    DR.forEach(function (x) { p([[x + 14, 74], [x + 14, 168]], C.cool, 6, true, [[0, 0.82]]); hop(x + 14, 132, "v", 6); });
    p([[DR[0] + 14, 168], [MX[3], 168]], C.cool, 7); p([[DR[2] + 14, 168], [MX[7], 168]], C.cool, 7);
    // 主循環ポンプ
    MX.forEach(function (x, k) {
      p([[x, 168], [x, 330]], C.cool, 5);
      m.valve("sv" + k, x, 188, "v"); m.pump(x, 222, 12, "d"); m.check(x, 250, "v"); m.valve("dv" + k, x, 274, "v");
      tag(String(k + 1), x + 15, 207); m.lamp("mcp" + k, x + 15, 225);
      dig("mf" + k, "", x + 5, 288, 46, 4);
    });
    note("吸込弁", 52, 183); note("主循環ポンプ", 52, 217); note("MCP", 52, 228); note("逆止弁", 52, 245); note("吐出弁", 52, 269); note("流量 m³/h", 52, 294);
    p([[MX[0], 330], [MX[3], 330], [MX[3], 416]], C.cool, 7, false, [[1, 0.6]]);
    p([[MX[4], 330], [MX[7], 330]], C.cool, 7); p([[MX[4], 330], [MX[4], 416]], C.cool, 7, false, [[0, 0.6]]);
    tag("ループ 1", 172, 340); dig("l1", "m³/h", 172, 356, 100, 5); m.strip("l1", 172, 382, 100, "0", "40", "×10³ m³/h");
    tag("ループ 2", 452, 340); dig("l2", "m³/h", 452, 356, 100, 5); m.strip("l2", 452, 382, 100, "0", "40", "×10³ m³/h");
    // RGK → 炉心
    p([[170, 416], [140, 416]], C.cool, 7, false, [[0, 0.5]]);
    m.box(170, 404, 466, 24, "#c8c5b5", 2); tag("RGK 分配群集合管", 180, 409); dig("rgk", "m³/h", 510, 405, 100, 5);
    m.box(18, 380, 122, 168, null, 2.5);
    tag("R-401 " + "炉心", 24, 385, "eq");
    [["mwt", "MWt", 4, 0, "熱出力"], ["orm", "", 3, 1, "ORM"], ["fuelT", "°C", 4, 0, "燃料 最高"], ["outT", "°C", 3, 0, "出口"]].forEach(function (r, i) { note(r[4], 27, 402 + i * 36); dig(r[0], r[1], 26, 413 + i * 36, 106, r[2], r[3]); });
    // ---------- 汽水分離器 ----------
    DR.forEach(function (x, k) { m.drum(x, 56, 116, 36); tag(DS[k], x + 8, 68, "eq"); dig("li" + k, "mm", x + 50, 63, 58, 3); dig("pi" + k, "MPa", x + 30, 98, 70, 3, 2); });
    tag("主蒸気", 576, 52); dig("stm", "t/h", 576, 68, 84, 4);
    tag("多重強制循環系", 8, 1, "sec");
    // ---------- ECCS ----------
    tag("ECCS", 176, 444, "sec");
    p([[186, 620], [EPX[1], 620]], C.eccs, 5, false, [[0, 0.3]]); m.arrow(186, 620, "r", C.eccs); note("ECCS 水源", 180, 626);
    EPX.forEach(function (x, k) { p([[x, 620], [x, 520]], C.eccs, 5); m.pump(x, 574, 12, "u"); tag("P-" + (k + 1), x + 15, 558); m.lamp("ep" + k, x + 15, 576); });
    p([[EPX[0], 520], [380, 520], [380, 428]], C.eccs, 5, false, [[1, 0.5], [1, 0.9]]);
    m.valve("einj", 340, 520, "h", true); note("注入弁", 284, 498);
    tag("注入", 186, 466); dig("ef", "t/h", 186, 482, 84, 4);
    m.box(334, 596, 52, 24, "#c8c5b5", 2); tag("DG", 348, 601); m.lamp("dg", 394, 603); dig("dg", "rpm", 322, 626, 84, 4); note("ディーゼル", 324, 652);
    // ---------- 停止時冷却 ----------
    tag("停止時冷却", 452, 440, "sec");
    p([[440, 428], [440, 466], [SDX[1], 466]], C.cool, 5, false, [[0, 0.6]]);
    SDX.forEach(function (x, k) {
      p([[x, 466], [x, 610]], C.cool, 5); m.valve("si" + k, x, 486, "v"); m.pump(x, 522, 12, "d"); m.valve("so" + k, x, 556, "v");
      tag("ループ " + (k + 1), x + 15, 506); m.lamp("sdc" + k, x + 15, 525); dig("sf" + k, "t/h", x - 36, 618, 72, 4);
    });
    p([[SDX[0], 610], [604, 610], [604, 428]], C.cool, 5, false, [[1, 0.85]]);
    m.box(578, 540, 52, 28, "#c8c5b5", 2); note("熱交換器", 584, 549);
    // ---------- 主蒸気隔離弁・ダンプ・タービン ----------
    m.valve("msiv", 760, 22, "h"); tag("隔離弁", 734, 34);
    p([[700, 22], [700, 196], [800, 196]], C.steam, 5, false, [[1, 0.5]]);
    m.valve("dump", 700, 100, "v", true); tag("ダンプ弁", 714, 80); dig("dumpf", "t/h", 714, 96, 72, 4);
    m.valve("tcv", 800, 48, "v", true); tag("加減弁", 812, 40); dig("tf", "t/h", 856, 34, 80, 4);
    p([[845, 96], [845, 64], [890, 64], [890, 96]], C.steam, 6);
    p([[935, 140], [935, 190]], C.steam, 12);
    m.raw('<path d="M790 112 H1110" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M790 96 L850 82 V142 L790 128 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M880 84 L1000 62 V162 L880 140 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 806, 105); tag("低圧", 920, 105);
    dig("rpm", "rpm", 800, 148, 84, 4); tag("TG-1", 760, 152);
    // 発電機・系統
    m.box(1020, 92, 82, 40, null, 2.5); tag("GEN-1", 1030, 98, "eq"); tag("発電機", 1032, 115);
    p([[1061, 92], [1061, 60], [1250, 60]], m.INK, 2); m.arrow(1258, 60, "r", m.INK);
    m.box(1112, 52, 16, 16, "#151715", 1.5); m.lamp("brk", 1106, 36); tag("遮断器", 1136, 36); tag("系統", 1214, 44);
    dig("mwe", "MWe", 1020, 138, 82, 4); dig("hz", "Hz", 1160, 70, 80, 4, 2);
    // 復水器・ホットウェル
    m.box(800, 176, 210, 46, null, 2.5); tag("復水器", 808, 181, "eq"); dig("vac", "kPa", 924, 188, 76, 3, 1);
    m.box(860, 222, 100, 28, "#c8c5b5", 2); dig("hw", "mm", 878, 225, 64, 3); tag("ホットウェル", 862, 254);
    // 循環水
    p([[1258, 262], [CWX[0], 262]], C.cw, 6, false, [[0, 0.2]]); note("取水", 1256, 244, "ra");
    CWX.forEach(function (x, k) { p([[x, 262], [x, 188]], C.cw, 6); m.pump(x, 232, 12, "u"); tag("CW-" + (k + 1), x + 15, 206); m.lamp("cw" + k, x + 15, 224); });
    p([[CWX[1], 188], [1010, 188]], C.cw, 6, true, [[0, 0.5]]);
    p([[1010, 212], [1090, 212], [1090, 244]], C.cw, 6, false, [[0, 0.5]]); m.arrow(1090, 252, "d", C.cw); note("放水", 1082, 232, "ra");
    tag("循環水 流量", 1172, 271, "ra"); dig("cwf", "m³/h", 1178, 268, 80, 5);
    // ---------- 復水 ----------
    p([[940, 250], [940, 296], [CPX[2], 296]], C.cond, 5, false, [[0, 0.6]]);
    CPX.forEach(function (x, k) { p([[x, 296], [x, 360]], C.cond, 5); m.pump(x, 328, 11, "d"); tag("КЭН-" + (k + 1), x + 15, 304); m.lamp("cp" + k, x + 15, 322); });
    p([[CPX[0], 360], [1240, 360]], C.cond, 5, false, [[0, 0.55]]);
    tag("復水ポンプ", 1006, 274); dig("cpf", "t/h", 1006, 368, 84, 4);
    [1188, 1240].forEach(function (x, k) { p([[x, 360], [x, 462]], C.cond, 5); m.valve("pol" + k, x, 380, "v"); m.box(x - 16, 396, 32, 42, null, 2); tag(k ? "B" : "A", x - 5, 410); });
    tag("脱塩器", 1180, 342 - 2);
    p([[1240, 462], [930, 462], [930, 490]], C.cond, 5, false, [[0, 0.75]]);
    m.valve("dalv", 1040, 462, "h", true); tag("水位調整弁", 1004, 426);
    note("導電率", 1100, 396); dig("cond", "µS/cm", 1094, 408, 72, 3, 2);
    // 脱気器
    p([[900, 420], [900, 490]], C.steam, 4, false, [[0, 0.3]]); m.arrow(900, 414, "d", C.steam); m.valve("dast", 900, 446, "v", true); tag("加熱蒸気", 888, 412, "ra");
    m.drum(780, 474, 160, 32); tag("脱気器", 790, 483, "eq"); dig("dal", "m", 878, 479, 56, 3, 2); dig("dap", "MPa", 790, 444, 72, 3, 2);
    // 給水ポンプ
    p([[860, 490], [860, 530]], C.feed, 5, false, [[0, 0.75]]);
    p([[FX[0], 530], [FX[4], 530]], C.feed, 5);
    FX.forEach(function (x, k) {
      p([[x, 530], [x, 640]], C.feed, 5); m.valve("fi" + k, x, 550, "v"); m.pump(x, 584, 12, "d"); m.valve("fo" + k, x, 618, "v");
      tag(String(k + 1), x + 15, 563); m.lamp("fw" + k, x + 15, 581); dig("ff" + k, "", x - 25, 645, 50, 4);
    });
    p([[668, 640], [FX[4], 640]], C.feed, 5, true, [[0, 0.04]]);
    note("流量 t/h", 692, 670); tag("給水ポンプ", 746, 512);
    m.valve("frv", 668, 500, "v", true); note("給水調節弁", 680, 474);
    tag("給水", 678, 420); dig("fwt", "t/h", 678, 436, 84, 4); dig("frvp", "%", 680, 489, 60, 3);
    tag("タービン", 648, 1, "sec");
    // ---------- 純水・復水貯蔵・補給 (rbmk-bop.js と同じ流れ: 純水製造 → 純水タンク → 補給ポンプ → 復水貯蔵タンク → 補給弁 → ホットウェル) ----------
    m.box(980, 520, 60, 80, null, 2); tag("タンク A", 984, 526); dig("cstA", "%", 984, 556, 52, 3);
    m.box(1050, 520, 60, 80, null, 2); tag("タンク B", 1054, 526); dig("cstB", "%", 1054, 556, 52, 3);
    tag("復水貯蔵タンク", 980, 500);
    m.box(1194, 520, 60, 80, null, 2); dig("dwt", "%", 1198, 556, 52, 3);
    tag("純水タンク", 1252, 500, "ra");
    p([[1224, 478], [1224, 512]], C.cond, 4); m.arrow(1224, 520, "d", C.cond); tag("純水製造", 1216, 470, "ra");
    [540, 584].forEach(function (y, k) { p([[1194, y], [1110, y]], C.cond, 4, false, [[0, 0.2]]); m.pump(1140, y, 11, "l"); tag("MU-" + (k + 1), 1156, y - 22); m.lamp("mu" + k, 1156, y + 6); });
    p([[1010, 600], [1010, 640]], C.cond, 4);
    p([[1080, 600], [1080, 640], [972, 640], [972, 236], [960, 236]], C.cond, 4, true, [[1, 0.5], [2, 0.3]]);
    hop(972, 296, "v", 4); hop(972, 462, "v", 4);
    m.valve("mkv", 972, 380, "v", true); note("補給弁", 944, 373, "ra");
    tag("補給", 1118, 659, "ra"); dig("muf", "t/h", 1124, 656, 76, 3);
    tag("発電機・復水", 968, 1, "sec");
    // 凡例
    [["蒸気", C.steam], ["気水混合", C.mix], ["冷却材", C.cool], ["給水", C.feed], ["復水", C.cond], ["循環水", C.cw], ["ECCS", C.eccs]].forEach(function (r, i) {
      var y = 566 + i * 17; m.raw('<path d="M24 ' + y + ' H52" stroke="' + r[1] + '" stroke-width="6"/>'); note(r[0], 60, y - 6);
    });
    return m;
  }

  var M = null, host = null, inner = null, N = PPMimic.Noise();
  function fit() {
    if (!host || !inner) return;
    var cw = host.clientWidth, ch = host.clientHeight; if (!cw || !ch) return;
    var k = Math.min(cw / W, ch / H);
    inner.style.transform = "translate(" + Math.max(0, (cw - W * k) / 2).toFixed(1) + "px," + Math.max(0, (ch - H * k) / 2).toFixed(1) + "px) scale(" + k.toFixed(4) + ")";
  }
  function mount() {
    var v = document.getElementById("view-diagram"); if (!v) return;
    v.innerHTML = '<div id="sdWrap"><div class="mm" id="sdMimic"></div></div>';
    host = v.querySelector("#sdWrap"); inner = v.querySelector("#sdMimic");
    M = build(); inner.innerHTML = M.html(); M.bind(inner);
    fit(); addEventListener("resize", fit);
    new MutationObserver(fit).observe(v, { attributes: true, attributeFilter: ["class"] });
  }
  function f0(v) { return String(Math.round(v)); }
  function fd(v, d) { return (Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v).toFixed(d); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  // 電動の弁: 開度と、動いている間の行き先(rbmk-bop.js)
  function vv(q, side) { var P = q[side + "P"], T = q[side + "T"]; if (P == null) P = (side === "in" ? q.inl : q.out) ? 1 : 0; return { pos: P, go: T == null ? null : T }; }
  function vf(q) { var V = window.RbmkBOP && RbmkBOP.VF || function (p) { return p; }; return V(vv(q, "in").pos) * V(vv(q, "out").pos); }
  function update(s, bs, ui) {
    if (!M || !s || !bs) return;
    N.step(s.t || 0);
    var n = N.n, D = {}, Mm = {}, S = {}, V = {}, sp = bs.spd || {};
    function lamp(id, on) { var v = sp[id], tr = v != null && (on ? v < 0.95 : v > 0.05); return { on: !!on, blink: tr }; }
    function fl(v, rel, key) { return v > 0.5 ? Math.max(0, v * (1 + n(key, rel, 1.5))) : 0; }
    // 分離器(4 基を別々に計算した、平均からのずれ: rbmk-bop.js の _drums)
    var dr = bs.drums || { lv: [0, 0, 0, 0], dp: [0, 0, 0, 0] };
    for (var k = 0; k < 4; k++) {
      D["li" + k] = f0(cl((s.drumLevelIndicated + dr.lv[k]) * 100 + n("li" + k, 2, 4), -999, 999));
      D["pi" + k] = fd(Math.max(0, s.drumPressureMPa + dr.dp[k] + n("pi" + k, 0.004, 3)), 2);
    }
    // 主循環ポンプ
    var eff = Math.max(bs.mcpEff || 0, 1e-3), l1 = 0, l2 = 0, pumps = ui.pumps || [];
    // 1 台の流量 = 全体の流量 × そのループの割合(ポンプの特性で決まる: rbmk-bop.js の loopFlow)÷ ループの台数
    var LF = bs.loopFlow || [1, 1], lfT = Math.max(LF[0] + LF[1], 1e-3), le = [0, 0];
    function spw(k) { var v = (bs.spd || {})["mcp" + (k + 1)]; return v == null ? 1 : v; }   // 回転割合 (始動・停止の過渡では流量も回転に比例)
    bs.mcp.forEach(function (q, k) { if (pumps[k] && q.inl && q.out && !bs.broken["mcp" + (k + 1)]) le[k >> 2] += vf(q) * spw(k); });
    function pumpQ(k, v) { var L = k >> 2; return le[L] > 0 ? s.flowFrac * 48000 * (LF[L] / lfT) * v / le[L] : 0; }
    bs.mcp.forEach(function (q, k) {
      var on = !!pumps[k], f = (on && q.inl && q.out && !bs.broken["mcp" + (k + 1)]) ? pumpQ(k, vf(q) * spw(k)) : 0;
      var shown = fl(f, 0.006, "mf" + k); if (k < 4) l1 += shown; else l2 += shown;
      D["mf" + k] = f0(cl(shown, 0, 9999)); V["sv" + k] = vv(q, "in"); V["dv" + k] = vv(q, "out"); S["mcp" + k] = lamp("mcp" + (k + 1), q.run);
    });
    D.l1 = f0(l1); D.l2 = f0(l2); Mm.l1 = l1 / 40000; Mm.l2 = l2 / 40000; D.rgk = f0(l1 + l2);
    // 炉心
    D.mwt = f0(cl(s.thermalMW, 0, 9999)); D.orm = fd(s.ormRods, 1); D.fuelT = f0(s.fuelTempC); D.outT = f0(s.coolantTempC + 14 * s.thermalFrac);
    // 主蒸気・タービン
    var gen = Math.max(0, s.thermalFrac * F), dump = Math.max(0, (bs.dumpFrac || 0) * F), tb = bs.tb;
    var toTurb = ((bs.msivP == null ? ui.msivOpen : bs.msivP > 0.02) && !s.turbineTripped) ? Math.max(0, gen - dump) * cl((s.turbineValve || 0) * 1.6, 0, 1) : 0;
    D.stm = f0(cl(fl(gen, 0.004, "stm"), 0, 9999)); D.dumpf = f0(cl(fl(dump, 0.01, "dmp"), 0, 9999)); D.tf = f0(cl(fl(toTurb, 0.005, "tf"), 0, 9999));
    var mP = bs.msivP == null ? (ui.msivOpen ? 1 : 0) : bs.msivP; V.msiv = { pos: mP, go: ui.msivOpen ? (mP < 1 ? 1 : null) : (mP > 0 ? 0 : null) }; V.tcv = { pos: ui.msivOpen ? (s.turbineValve || 0) : 0 }; V.dump = { pos: bs.dump.auto ? cl((bs.dumpFrac || 0) / 0.3, 0, 1) : bs.dump.man };
    D.rpm = f0(cl(tb.rpm, 0, 9999)); D.mwe = f0(cl(s.electricMW, 0, 9999)); D.hz = fd(bs.gridHz, 2); S.brk = !!tb.brk;
    D.vac = fd(cl(bs.cond.vac + n("vac", 0.15, 5), 0, 99.9), 1); D.hw = f0(cl(bs.hw.level + n("hw", 3, 4), -999, 999));
    var cwq = 0;
    bs.cw.forEach(function (r, k) { var v = sp["cw" + (k + 1)]; cwq += fl(40000 * (v == null ? (r ? 1 : 0) : v), 0.008, "cw" + k); S["cw" + k] = lamp("cw" + (k + 1), r); });
    D.cwf = f0(cl(cwq, 0, 99999));
    // 復水・脱気器・給水
    bs.cp.forEach(function (r, k) { S["cp" + k] = lamp("cp" + (k + 1), r); });
    D.cpf = f0(cl(fl(bs.cpFlow || 0, 0.008, "cpf"), 0, 9999));
    bs.pol.forEach(function (q, k) { V["pol" + k] = { pos: q.vP, go: q.vP !== (q.use ? 1 : 0) ? (q.use ? 1 : 0) : null }; });
    D.cond = fd(cl(bs.conductivity + n("cnd", 0.004, 8), 0, 9.99), 2);
    V.dalv = { pos: bs.da.lvValve }; V.dast = { pos: bs.da.stValve };
    D.dal = fd(cl(bs.da.level + n("dal", 0.01, 4), 0, 9.99), 2); D.dap = fd(cl(bs.da.press + n("dap", 0.003, 3), 0, 9.99), 2);
    var fwRun = 0, ft = s.feedFlowFrac * F, fsum = 0;
    bs.fw.forEach(function (f) { if (f.run && f.inl && f.out) fwRun += vf(f); });
    bs.fw.forEach(function (f, k) {
      var v = f.run && f.inl && f.out && fwRun > 0 ? ft * vf(f) / fwRun : 0, sh = fl(v, 0.008, "fw" + k); fsum += sh;
      D["ff" + k] = f0(cl(sh, 0, 9999)); V["fi" + k] = vv(f, "in"); V["fo" + k] = vv(f, "out"); S["fw" + k] = lamp("fw" + (k + 1), f.run);
    });
    D.fwt = f0(cl(fsum, 0, 9999)); V.frv = { pos: ui.feedValve == null ? 0 : ui.feedValve }; D.frvp = f0(cl((ui.feedValve || 0) * 100, 0, 100));
    // ECCS・停止時冷却
    var e = bs.eccs;
    e.p.forEach(function (r, k) { S["ep" + k] = lamp("eccsP" + (k + 1), r); });
    var dset = e.d.set || 1500, dtr = e.d.run ? !(e.d.brk || e.d.brk === undefined && e.d.rpm >= 0.95 * dset) : e.d.rpm > 0.05 * dset;
    S.dg = { on: !!e.d.run, blink: dtr }; D.dg = f0(cl(e.d.rpm, 0, 9999)); V.einj = { pos: e.vPos }; D.ef = f0(cl(fl(e.flow * F, 0.01, "ef"), 0, 9999));
    bs.sdc.forEach(function (q, k) { V["si" + k] = vv(q, "in"); V["so" + k] = vv(q, "out"); S["sdc" + k] = lamp("sdc" + (k + 1), q.run); D["sf" + k] = f0(cl(fl(bs.sdcFlow[k] || 0, 0.01, "sf" + k), 0, 9999)); });
    // 復水貯蔵・補給
    D.cstA = f0(cl(bs.cst[0] * 100, 0, 100)); D.cstB = f0(cl(bs.cst[1] * 100, 0, 100));
    bs.mu.forEach(function (r, k) { S["mu" + k] = lamp("mu" + (k + 1), r); });
    D.dwt = f0(cl(((bs.dw && bs.dw.tank) || 0) * 100, 0, 100)); V.mkv = { pos: (bs.hw && bs.hw.valve) || 0 };
    D.muf = f0(cl(fl(bs.mkFlow || 0, 0.01, "muf"), 0, 999));
    M.set({ d: D, m: Mm, s: S, v: V });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.RbmkSysDiag = { update: update, fit: fit, W: W, H: H, mimic: function () { return M; } };
})();
