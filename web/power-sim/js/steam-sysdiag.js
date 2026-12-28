/* 8号機(汽力 N600-16.7/538/538 ドラム型再熱ボイラ)の系統図。1号機 RBMK-1000 と同じ配管の盤(js/mimic.js)で描く。
 * 左の盤 = 蒸気ドラム・火炉/水壁(バーナ A〜E)・過熱器 SH・再熱器 RH・節炭器 ECO・燃料・FDF/IDF・煙突、
 * 中 = 主蒸気・スプレイ・MSV/加減弁・高圧/中圧/低圧タービン・低温/高温再熱・復水器・高圧加熱器・給水調節弁、
 * 右 = 発電機・系統・循環水・復水ポンプ・低圧加熱器・脱気器 DA-1・給水ポンプ(BFP-A/B・予備 M-BFP)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 1264, H = 686;
  var C = PPMimic.C;

  var EN = {
    "ボイラ・燃焼・通風系": "BOILER / COMBUSTION / DRAFT",
    "主蒸気・再熱・タービン": "STEAM / REHEAT / TURBINE",
    "発電機・復水・給水系": "GEN / CONDENSATE / FEED",
    "蒸気ドラム": "STEAM DRUM", "ドラム圧力": "DRUM PRESS", "循環": "CIRC",
    "火炉・水壁": "FURNACE / WATERWALL", "入熱": "HEAT IN", "飽和水温": "SAT TEMP",
    "バーナ A〜E": "BURNERS A-E",
    "過熱器 SH": "SUPERHEATER SH", "再熱器 RH": "REHEATER RH", "節炭器 ECO": "ECONOMIZER",
    "煙突": "STACK", "大気": "ATM", "出口ダンパ": "OUTLET DMP", "ダンパ": "DAMPER",
    "排ガス温度": "FLUE TEMP", "排ガス O2": "FLUE O2",
    "燃料": "FUEL", "ミル": "MILLS", "空気流量": "AIR FLOW",
    "主蒸気": "MAIN STEAM", "スプレイ": "SPRAY", "加減弁": "GOV V",
    "高圧": "HP", "中圧": "IP", "低圧": "LP", "金属温": "METAL T",
    "再熱蒸気": "REHEAT STM", "低温再熱": "COLD RH",
    "復水器": "CONDENSER", "ホットウェル": "HOTWELL",
    "高圧加熱器": "HP HEATER", "給水調節弁": "FEED REG V", "給水": "FEEDWATER",
    "発電機": "GENERATOR", "遮断器": "BREAKER", "系統": "GRID",
    "発電出力": "GROSS MW", "送電端": "NET MW", "熱効率": "EFFICIENCY",
    "循環水": "CIRC WATER", "水温": "CW TEMP", "取水": "INTAKE", "放水": "OUTFALL",
    "低圧加熱": "LP HTR", "脱気器 DA-1": "DEAERATOR DA-1", "給水ポンプ": "FEED PUMPS",
    "再熱蒸気": "REHEAT", "気水混合": "STEAM-WATER", "復水": "CONDENSATE", "空気": "AIR", "排ガス": "FLUE GAS"
  };
  if (typeof I18N !== "undefined") {
    Object.keys(EN).forEach(function (k) {
      if (I18N[k] == null) I18N[k] = EN[k];
      if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k;
    });
  }

  var BFX = [992, 1076, 1160];

  function build() {
    var m = PPMimic(W, H, { seams: [576, 944] }), p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;

    // ---------- 左盤: ボイラ・蒸気ドラム・火炉・伝熱部・通風・燃料 ----------
    tag("ボイラ・燃焼・通風系", 8, 1, "sec");

    // 降水管(ドラム → 火炉下部)・上昇管(火炉上部 → ドラム)
    p([[242, 92], [242, 134], [180, 134], [180, 368], [198, 368]], C.cool, 6, false, [[2, 0.5]]);
    p([[356, 190], [356, 92]], C.mix, 6, false, [[0, 0.5]]);
    // ドラム飽和蒸気 → 過熱器 SH
    p([[408, 74], [468, 74], [468, 174]], C.steam, 6, false, [[1, 0.5]]);
    // スプレイ水(給水より分岐 → 主蒸気。主蒸気配管より先に描いてT字の端をきれいにつなぐ)
    p([[586, 128], [586, 48]], C.feed, 3, false, [[0, 0.48]]); m.arrow(586, 132, "u", C.feed);
    tag("スプレイ", 594, 70); dig("spr", "kg/s", 594, 86, 66, 2);
    // 過熱器 SH 出口 → 主蒸気配管(中央盤へ)
    p([[534, 186], [556, 186], [556, 46], [700, 46], [700, 162]], C.steam, 7, false, [[1, 0.5], [2, 0.80], [3, 0.30]]);

    // 排ガス煙道(火炉 → SH → RH → ECO → IDF-A/B・出口ダンパ → 煙突入口ダンパ → 煙突 → 大気)
    p([[374, 200], [468, 200], [468, 330]], C.flue, 8, false, [[0, 0.5]]);
    p([[468, 344], [468, 364], [438, 364], [438, 384]], C.flue, 6);
    p([[408, 384], [468, 384]], C.flue, 6);
    [408, 468].forEach(function (x, k) {
      p([[x, 384], [x, 488]], C.flue, 6);
      m.pump(x, 418, 12, "d");
      m.valve(k ? "idfb" : "idfa", x, 460, "v", false, 8);
      tag(k ? "IDF-B" : "IDF-A", k ? x + 15 : x - 15, 402, k ? "" : "ra");
      m.lamp("idf" + k, k ? x + 15 : x - 39, 420);
    });
    note("出口ダンパ", 392, 455, "ra");
    p([[408, 488], [468, 488]], C.flue, 6);
    p([[438, 488], [438, 616], [522, 616]], C.flue, 6, false, [[0, 0.25]]);
    m.valve("stkd", 474, 616, "h", false, 8);
    tag("ダンパ", 474, 588, "ca");
    // 煙突(制御盤ミミック図記号: 下部煙道フランジ接続 → 頂部開放口より大気放出)
    m.stack(526, 496, 632, 22, 40, { inletY: 616, inletH: 6, outW: 6, outH: 18 });
    note("大気", 526, 463, "ca");
    tag("STK-1", 526, 536, "eq ca");
    tag("煙突", 526, 558, "ca");
    // 排ガス計装(煙道からの導圧・測温タップ線＋O2 実警報帯付き指示計)
    m.raw('<path d="M396 547 H438 M396 601 H438" stroke="#4a4e49" stroke-width="1" stroke-dasharray="3 2"/>'
      + '<circle cx="438" cy="547" r="2.6" fill="' + m.INK + '"/><circle cx="438" cy="601" r="2.6" fill="' + m.INK + '"/>');
    tag("排ガス温度", 322, 520); dig("flueT", "°C", 322, 536, 72, 3);
    tag("排ガス O2", 322, 574); dig("o2", "%", 322, 590, 72, 3, 1);
    m.strip("o2", 322, 616, 72, "0", "10", "%", 6 / 10, 2 / 10);

    // 燃料ライン(ミル A〜E → 燃料調節弁 → 火炉)
    p([[70, 294], [198, 294]], C.fuel, 5, true, [[0, 0.12]]); m.box(20, 284, 52, 20, "#c8c5b5", 2); note("微粉炭機", 46, 289, "ca");
    hop(180, 294, "h", 5);
    m.valve("fcv", 122, 294, "h", true, 8);
    tag("燃料", 24, 248); dig("fuel", "t/h", 24, 264, 78, 3);
    tag("ミル", 24, 308); dig("mills", "", 72, 306, 38, 1);

    // 押込送風機 FDF-A/B(空気ライン → 火炉)
    p([[68, 468], [136, 468]], C.air, 5); p([[102, 468], [102, 486]], C.air, 5); m.arrow(102, 480, "u", C.air); note("大気", 102, 492, "ca");
    [68, 136].forEach(function (x, k) {
      p([[x, 468], [x, 386]], C.air, 5);
      m.pump(x, 434, 12, "u");
      tag(k ? "FDF-B" : "FDF-A", k ? 150 : 52, 418, k ? "" : "ra");
      m.lamp("fdf" + k, k ? 150 : 28, 436);
    });
    p([[68, 386], [198, 386]], C.air, 5, true, [[0, 0.72]]);
    hop(180, 386, "h", 5);
    tag("空気流量", 24, 336); dig("air", "kg/s", 24, 352, 82, 3);

    // 給水(節炭器 ECO → ドラム)
    p([[402, 326], [386, 326], [386, 92]], C.feed, 5, true, [[1, 0.35]]);
    hop(386, 200, "v", 5);

    // 蒸気ドラム
    m.drum(220, 54, 190, 38);
    tag("蒸気ドラム", 228, 66, "eq");
    dig("dL", "mm", 322, 62, 76, 4);
    tag("ドラム圧力", 116, 28); dig("dP", "MPa", 116, 44, 86, 4, 2); m.strip("dP", 116, 70, 86, "0", "22", "MPa", 19.6 / 22);
    m.strip("dL", 220, 28, 190, "-300", "+300", "mm", 500 / 600, 100 / 600);
    tag("循環", 86, 136); dig("circ", "t/h", 86, 152, 88, 5);

    // 火炉・水壁
    m.box(198, 190, 176, 206, null, 2.5);
    tag("火炉・水壁", 206, 196, "eq");
    note("入熱", 206, 222); dig("hin", "MW", 206, 234, 82, 4);
    note("飽和水温", 296, 222); dig("tsat", "°C", 296, 234, 68, 3);
    note("バーナ A〜E", 206, 306);
    ["A", "B", "C", "D", "E"].forEach(function (ch, i) {
      note(ch, 214 + i * 32, 324);
      m.pilot("br" + i, 212 + i * 32, 340, "a");
    });

    // 過熱器 SH・再熱器 RH・節炭器 ECO
    m.box(402, 174, 132, 46, "#c8c5b5", 2); tag("過熱器 SH", 468, 179, "ca"); dig("shM", "°C", 434, 195, 68, 3);
    m.box(402, 240, 132, 46, "#c8c5b5", 2); tag("再熱器 RH", 468, 245, "ca"); dig("rhM", "°C", 434, 261, 68, 3);
    m.box(402, 308, 132, 36, "#c8c5b5", 2); tag("節炭器 ECO", 468, 319, "ca");

    // 凡例(2列×4)
    [
      ["主蒸気", C.steam], ["再熱蒸気", C.reheat], ["気水混合", C.mix], ["給水", C.feed],
      ["復水", C.cond], ["燃料", C.fuel], ["空気", C.air], ["排ガス", C.flue]
    ].forEach(function (r, i) {
      var col = i >> 2, row = i & 3;
      var x = 22 + col * 144, y = 550 + row * 24;
      m.raw('<path d="M' + x + ' ' + y + ' H' + (x + 28) + '" stroke="' + r[1] + '" stroke-width="6"/>');
      note(r[0], x + 36, y - 5);
    });

    // ---------- 中央盤: 主蒸気・再熱・タービン・復水器・高圧加熱器 ----------
    tag("主蒸気・再熱・タービン", 584, 1, "sec");
    m.valve("msv", 636, 46, "h"); tag("MSV", 636, 20, "ca");
    m.valve("gov", 700, 122, "v", true); tag("加減弁", 714, 114);
    tag("主蒸気", 726, 22); dig("msP", "MPa", 726, 38, 86, 4, 2); dig("msT", "°C", 820, 38, 68, 3); dig("msF", "t/h", 820, 66, 84, 4);

    // 低温再熱(HP 排気 → RH) & 高温再熱(RH → IP 入口)
    p([[700, 212], [700, 294], [548, 294], [548, 274], [534, 274]], C.reheat, 6, false, [[1, 0.5]]);
    p([[534, 254], [798, 254], [798, 218]], C.reheat, 6, true, [[0, 0.58]]);
    hop(700, 254, "h", 6);
    tag("再熱蒸気", 596, 228); dig("rhT", "°C", 600, 264, 68, 3);
    note("低温再熱", 620, 300);

    // タービン軸・車室(高圧・中圧・低圧)
    p([[818, 148], [818, 124], [868, 124], [868, 146]], C.reheat, 6);
    p([[892, 232], [892, 342]], C.steam, 12);
    m.raw('<path d="M664 186 H1068" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.raw('<path d="M666 168 L734 154 V218 L666 204 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M766 158 L830 144 V228 L766 214 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M854 148 L930 132 V240 L854 224 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("高圧", 700, 178, "ca"); tag("中圧", 798, 178, "ca"); tag("低圧", 892, 178, "ca");
    tag("TG-1", 748, 98); dig("rpm", "rpm", 790, 94, 82, 4);
    note("金属温", 726, 266); dig("hpM", "°C", 726, 278, 66, 3);

    // 復水器
    m.box(764, 342, 170, 50, null, 2.5);
    tag("復水器", 772, 346, "eq"); dig("vac", "kPa", 852, 366, 76, 3, 1);
    m.box(808, 392, 88, 22, "#c8c5b5", 2); note("ホットウェル", 852, 398, "ca");

    // 給水戻り(右盤 BFP → 高圧加熱器 → 給水調節弁 → 節炭器 ECO)
    p([[BFX[2], 624], [564, 624], [564, 326], [534, 326]], C.feed, 5, true, [[0, 0.35], [1, 0.55]]);
    m.box(752, 608, 108, 32, "#c8c5b5", 2); tag("高圧加熱器", 806, 616, "ca");
    m.valve("lcv", 666, 624, "h", true);
    tag("給水調節弁", 666, 588, "ca"); dig("lcvp", "%", 636, 642, 60, 3);
    tag("給水", 588, 496); dig("fwF", "t/h", 588, 512, 84, 4); dig("fwT", "°C", 588, 540, 68, 3);

    // ---------- 右盤: 発電機・系統・循環水・復水・脱気器・給水ポンプ ----------
    tag("発電機・復水・給水系", 952, 1, "sec");
    m.box(976, 162, 92, 48, null, 2.5);
    tag("GEN-1", 1022, 169, "eq ca"); tag("発電機", 1022, 188, "ca");
    p([[1022, 162], [1022, 74], [1248, 74]], m.INK, 2.5); m.arrow(1256, 74, "r", m.INK);
    m.box(1096, 66, 16, 16, "#151715", 1.5); m.lamp("brk", 1090, 48); tag("遮断器", 1122, 48); tag("系統", 1244, 52, "ra");

    tag("発電出力", 968, 226); dig("mwe", "MW", 968, 242, 82, 3);
    tag("送電端", 1062, 226); dig("net", "MW", 1062, 242, 82, 3);
    tag("熱効率", 1156, 226); dig("eff", "%", 1156, 242, 74, 3, 1);

    // 循環水
    p([[1252, 396], [1114, 396]], C.cw, 6, false, [[0, 0.55]]); note("取水", 1254, 402, "ra");
    [1114, 1186].forEach(function (x, k) {
      p([[x, 396], [x, 350]], C.cw, 6);
      m.pump(x, 372, 11, "u");
      tag("CW-" + (k + 1), x + 14, 354); m.lamp("cw" + k, x + 14, 372);
    });
    p([[1186, 350], [934, 350]], C.cw, 6, true, [[0, 0.55]]);
    p([[934, 376], [1016, 376], [1016, 404]], C.cw, 6, false, [[1, 0.6]]);
    m.arrow(1016, 412, "d", C.cw); note("放水", 1024, 396);
    tag("循環水", 1036, 304); note("水温", 1158, 290); dig("cwT", "°C", 1158, 302, 66, 2);

    // 復水ポンプ・低圧加熱器・脱気器 DA-1
    p([[852, 414], [852, 444], [1222, 444], [1222, 494], [1174, 494]], C.cond, 5, false, [[1, 0.3]]);
    m.pump(1056, 444, 11, "r"); tag("CEP", 1056, 418, "ca"); m.lamp("cep", 1044, 460);
    m.box(1124, 428, 76, 32, "#c8c5b5", 2); tag("低圧加熱", 1162, 437, "ca");
    m.drum(964, 478, 210, 32); tag("脱気器 DA-1", 974, 487, "eq"); dig("daT", "°C", 1104, 483, 62, 3);

    // 給水ポンプ BFP-A / BFP-B / 電動予備 M-BFP
    p([[1076, 510], [1076, 536]], C.feed, 5, false, [[0, 0.55]]);
    p([[BFX[0], 536], [BFX[2], 536]], C.feed, 5);
    ["BFP-A", "BFP-B", "M-BFP"].forEach(function (nm, k) {
      var x = BFX[k];
      p([[x, 536], [x, 624]], C.feed, 5);
      m.pump(x, 574, 12, "d");
      m.check(x, 602, "v");
      tag(nm, x + 15, 556);
      m.lamp("bfp" + k, x + 15, 574);
    });
    tag("給水ポンプ", 960, 516);

    return m;
  }

  var M = null, host = null, inner = null;
  function fit() {
    if (!host || !inner) return;
    var cw = host.clientWidth, ch = host.clientHeight;
    if (!cw || !ch) return;
    var k = PPMimic.fitK(cw, ch, W, H);
    inner.style.transform = "translate(" + Math.max(0, (cw - W * k) / 2).toFixed(1) + "px," + Math.max(0, (ch - H * k) / 2).toFixed(1) + "px) scale(" + k.toFixed(4) + ")";
  }
  function mount() {
    host = document.getElementById("diagbox");
    if (!host) return;
    host.classList.add("mm-wrap");
    host.innerHTML = '<div class="mm" id="steamMimic"></div>';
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

  function update(st) {
    if (!M || !st) return;
    var D = {}, Mm = {}, S = {}, V = {}, P = {};

    D.dP = fd(cl(st.drumPressureMPa, 0, 25), 2);
    Mm.dP = cl(st.drumPressureMPa / 22, 0, 1);
    var lvl = Math.round(st.drumLevelIndicatedMm) || 0;
    D.dL = (lvl > 0 ? "+" : "") + f0(cl(lvl, -300, 300));
    Mm.dL = cl((lvl + 300) / 600, 0, 1);
    D.circ = f0(cl((st.circulationKgS || 0) * 3.6, 0, 99999));

    D.hin = f0(cl(st.heatInputMW || 0, 0, 9999));
    D.tsat = f0(cl(st.drumTsatC || 0, 0, 500));
    var millsOn = (st.burning && st.fuelFlowKgS > 0.5) ? Math.min(st.millsRunning || 0, 5) : 0;
    for (var i = 0; i < 5; i++) P["br" + i] = i < millsOn;

    D.shM = f0(cl(st.shMetalTempC || 0, 0, 999));
    D.rhM = f0(cl(st.reheatMetalTempC || 0, 0, 999));
    D.flueT = f0(cl(st.flueTempC || 0, 0, 999));
    D.o2 = fd(cl(st.excessO2Pct || 0, 0, 21), 1);
    Mm.o2 = cl((st.excessO2Pct || 0) / 10, 0, 1);

    D.fuel = f0(cl((st.fuelFlowKgS || 0) * 3.6, 0, 999));
    D.mills = f0(cl(millsOn, 0, 5));
    V.fcv = { pos: st.burning ? cl((st.fuelCmdKgS || 0) / 75, 0, 1) : 0 };
    D.air = f0(cl(st.airFlowKgS || 0, 0, 999));

    var FF = st.fans || { fdfA: !!st.fanRunning, fdfB: !!(st.fanRunning && st.fansRunning >= 2), idfA: !!st.fanRunning, idfB: !!(st.fanRunning && st.fansRunning >= 2) };
    var fanA = window.PPSpin ? PPSpin.lamp("fdf", FF.fdfA, st.t, 8, 25) : { lit: FF.fdfA, blink: false };
    var fanB = window.PPSpin ? PPSpin.lamp("fdfB", FF.fdfB, st.t, 8, 25) : { lit: FF.fdfB, blink: false };
    S.fdf0 = { on: FF.fdfA, blink: !!fanA.blink };
    S.fdf1 = { on: FF.fdfB, blink: !!fanB.blink };
    S.idf0 = { on: FF.idfA, blink: false }; S.idf1 = { on: FF.idfB, blink: false };
    V.idfa = FF.idfA;
    V.idfb = FF.idfB;
    V.stkd = FF.fdfA || FF.fdfB || FF.idfA || FF.idfB || (st.airFlowKgS || 0) > 5;

    D.spr = f0(cl(st.sprayFlowKgS || 0, 0, 99));
    D.msP = fd(cl(st.mainSteamPressureMPa || 0, 0, 25), 2);
    D.msT = f0(cl(st.mainSteamTempC || 0, 0, 700));
    D.msF = f0(cl((st.steamFlowKgS || 0) * 3.6, 0, 9999));
    V.msv = !st.turbineTripped && st.speedRpm > 1;
    V.gov = { pos: st.turbineTripped ? 0 : cl(st.govValve || 0, 0, 1) };
    D.rhT = f0(cl(st.reheatSteamTempC || 0, 0, 700));
    D.rpm = f0(cl(st.speedRpm || 0, 0, 4000));
    D.hpM = f0(cl(st.hpMetalTempC || 0, 0, 700));

    D.vac = fd(cl(st.condPressureKPa || 0, 0, 105), 1);
    D.cwT = f0(cl(st.cwTempC || 20, 0, 60));
    S.cw0 = (st.cwFlowFrac || 0) > 0.1; S.cw1 = (st.cwFlowFrac || 0) > 0.5;

    D.mwe = f0(cl(st.grossMW || 0, 0, 999));
    D.net = f0(cl(st.netMW || 0, 0, 999));
    D.eff = fd(cl((st.grossEfficiency || 0) * 100, 0, 99.9), 1);
    S.brk = !!st.synchronized;

    var fwRun = st.feedFlowKgS > 1;
    S.cep = (st.steamFlowKgS > 1 || st.synchronized);
    D.daT = f0(cl(st.deaeratorTempC || 0, 0, 300));
    S.bfp0 = fwRun && (st.feedPumpsRunning || 0) >= 1;
    S.bfp1 = fwRun && (st.feedPumpsRunning || 0) >= 2;
    S.bfp2 = !!st.mdbfpRunning;
    V.lcv = { pos: st.feedTripped ? 0 : cl(st.feedValve || 0, 0, 1) };
    D.lcvp = f0(cl((st.feedValve || 0) * 100, 0, 100));
    D.fwF = f0(cl((st.feedFlowKgS || 0) * 3.6, 0, 9999));
    D.fwT = f0(cl(st.feedTempC || 0, 0, 350));

    M.set({ d: D, m: Mm, s: S, v: V, p: P });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  window.SteamSysDiag = { update: update, fit: fit, W: W, H: H, mimic: function () { return M; } };
})();
