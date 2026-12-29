/* 9号機(GTCC M701JAC 1軸 1-on-1 三重圧再熱)の系統図。1号機 RBMK-1000 と同じ配管の盤(js/mimic.js)で描く。
 * 左の盤 = 吸気フィルタ・IGV・圧縮機・燃料ガス系・燃焼器・ガスタービン・潤滑油系、
 * 中 = 単軸発電機・系統・SSSクラッチ・蒸気タービン(HP/IP/LP)・復水器・循環水・復水ポンプ、
 * 右 = 排熱回収ボイラ HRSG(HP/IP/LP 三重圧ドラム)・煙突・給水ポンプ。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 1264, H = 686;
  var C = PPMimic.C;

  var EN = {
    "ガスタービン・燃料系": "GAS TURBINE / FUEL",
    "発電機・蒸気タービン・復水器": "GEN / STEAM TURB / COND",
    "排熱回収ボイラ HRSG": "HRSG TRIPLE-PRESSURE",
    "吸気": "INLET", "吸気温度": "INLET TEMP", "空気流量": "AIR FLOW",
    "圧縮機": "COMPRESSOR", "C-101 15段": "C-101 15-STG",
    "吐出圧": "DISCH P", "吐出温": "DISCH T", "圧力比": "PRESS RATIO",
    "燃料ガス": "FUEL GAS", "遮断弁": "SHUTOFF V", "燃料流量": "FUEL FLOW", "入熱": "FUEL IN",
    "燃焼器": "COMBUSTOR", "CC-101 22缶": "CC-101 22 CANS", "着火": "IGNITED", "TIT 入口温度": "TIT",
    "4段": "4-STG", "GT出力": "GT OUT", "回転数": "SPEED", "GT効率": "GT EFF",
    "GT 排ガス": "GT EXHAUST", "潤滑油系": "LUBE OIL", "油冷却器": "OIL COOLER",
    "発電機": "GENERATOR", "遮断器": "BREAKER", "系統": "GRID",
    "合計出力": "GROSS MW", "送電端": "NET MW", "総合効率": "CC EFF", "ST出力": "ST OUT",
    "HP 主蒸気": "HP STEAM", "低温再熱": "COLD RH",
    "復水器 CD-101": "CONDENSER CD-101", "ホットウェル": "HOTWELL",
    "循環水": "CIRC WATER", "取水": "INTAKE", "放水": "OUTFALL",
    "煙突": "STACK", "大気": "ATM", "ダンパ": "DAMPER", "煙突温度": "STACK T", "回収熱": "RECOVERED",
    "給水ポンプ": "FEED PUMPS", "給水合計": "FEED TOTAL",
    "高圧蒸気": "HP STEAM", "中圧・再熱": "IP / REHEAT", "低圧蒸気": "LP STEAM",
    "給水": "FEEDWATER", "復水": "CONDENSATE", "排ガス": "EXHAUST"
  };
  if (typeof I18N !== "undefined") {
    Object.keys(EN).forEach(function (k) {
      if (I18N[k] == null) I18N[k] = EN[k];
      if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k;
    });
  }

  function build() {
    var m = PPMimic(W, H, { seams: [524, 920] }), p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;

    // ---------- 左盤: 吸気・圧縮機・燃料ガス・燃焼器・GT ----------
    tag("ガスタービン・燃料系", 8, 1, "sec");

    // 吸気ダクト(AF-101 → IGV → 圧縮機)
    p([[80, 204], [146, 204]], C.air, 8, false, [[0, 0.25]]);
    m.valve("igv", 114, 204, "h", true, 8);
    tag("IGV", 114, 168, "ca");
    m.box(18, 174, 62, 60, "#c8c5b5", 2);
    tag("AF-101", 49, 184, "ca"); note("吸気", 49, 208, "ca");
    tag("吸気温度", 18, 118); dig("ambT", "°C", 18, 134, 74, 3, 1);
    tag("空気流量", 18, 246); dig("airF", "kg/s", 18, 262, 84, 4); dig("igvp", "%", 108, 262, 54, 3);

    // 燃料ガス系(上部 → 遮断弁 → 燃料調節弁 → 燃焼器)
    m.box(246, 26, 116, 26, "#c8c5b5", 2); tag("燃料ガス", 304, 32, "ca");
    p([[304, 52], [304, 168]], C.fuel, 5, false, [[0, 0.48]]);
    m.valve("fgv", 304, 82, "v", false, 8); tag("遮断弁", 288, 76, "ra");
    m.valve("fcv", 304, 134, "v", true, 8); tag("FCV-61", 279, 128, "ra");
    tag("燃料流量", 322, 62); dig("fuelF", "kg/s", 322, 78, 84, 3, 1);
    tag("入熱", 322, 108); dig("fuelMW", "MW", 322, 124, 84, 4);

    // GT 排気ダクト(GT 出口 → HRSG)
    p([[420, 242], [420, 388], [944, 388]], C.flue, 10, false, [[1, 0.22], [1, 0.72]]);
    tag("GT 排ガス", 434, 340);
    dig("egt", "°C", 434, 356, 74, 3);
    m.strip("egt", 536, 358, 106, "0", "900", "°C", 780 / 900);
    dig("exhF", "kg/s", 654, 356, 86, 4);

    // 主軸(圧縮機 — 燃焼器 — GT — 発電機 — SSS — 蒸気タービン: 1軸 1-on-1)
    m.raw('<path d="M142 204 H898" stroke="' + m.INK + '" stroke-width="3"/>');
    // 圧縮機 C-101
    m.raw('<path d="M146 160 L236 178 V230 L146 248 Z" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("圧縮機", 191, 186, "ca"); note("C-101 15段", 191, 206, "ca");
    note("吐出圧", 172, 252); dig("cP", "MPa", 172, 264, 74, 3, 2);
    note("吐出温", 172, 292); dig("cT", "°C", 172, 304, 68, 3);
    note("圧力比", 172, 332); dig("pr", "比", 172, 344, 62, 3, 1);

    // 燃焼器 CC-101
    m.box(262, 168, 84, 72, null, 2.5);
    tag("燃焼器", 304, 176, "ca"); note("CC-101 22缶", 304, 194, "ca");
    m.pilot("fire", 282, 218, "a"); note("着火", 298, 217);
    tag("TIT 入口温度", 262, 250); dig("tit", "°C", 262, 266, 84, 4);
    m.strip("tit", 262, 292, 92, "0", "1800", "°C", 1630 / 1800);

    // ガスタービン GT-101
    m.raw('<path d="M374 178 L466 156 V252 L374 230 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("GT-101", 420, 186, "eq ca"); note("4段", 420, 208, "ca");
    tag("GT出力", 430, 56); dig("gtMW", "MW", 430, 72, 82, 3);
    tag("回転数", 430, 102); dig("rpm", "rpm", 430, 118, 82, 4);
    tag("GT効率", 434, 264); dig("gtEta", "%", 434, 280, 74, 3, 1);

    // 潤滑油系(左盤下部)
    tag("潤滑油系", 232, 456, "sec");
    p([[222, 514], [500, 514]], C.oil, 4, false, [[0, 0.53]]); m.arrow(512, 514, "r", C.oil); note("軸受", 516, 508);
    m.box(182, 494, 60, 40, "#c8c5b5", 2); tag("油タンク", 211, 507, "ca");
    [276, 344].forEach(function (x, k) {
      m.pump(x, 514, 11, "r");
      tag(k ? "P-B" : "P-A", x, 488, "ca");
      m.lamp("oil" + k, x - 12, 530);
    });
    m.box(394, 498, 84, 32, "#c8c5b5", 2); tag("油冷却器", 436, 507, "ca");

    // 凡例(左盤下部)
    [
      ["高圧蒸気", C.steam], ["中圧・再熱", C.reheat], ["低圧蒸気", C.mix], ["給水", C.feed],
      ["復水", C.cond], ["燃料ガス", C.fuel], ["吸気", C.air], ["排ガス", C.flue]
    ].forEach(function (r, i) {
      var y = 456 + i * 26;
      m.raw('<path d="M20 ' + y + ' H48" stroke="' + r[1] + '" stroke-width="6"/>');
      note(r[0], 56, y - 5);
    });

    // ---------- 中央盤: 発電機・SSSクラッチ・蒸気タービン・復水器 ----------
    tag("発電機・蒸気タービン・復水器", 532, 1, "sec");

    // HP 主蒸気(HRSG HP → ST HP)
    p([[986, 186], [986, 54], [748, 54], [748, 178]], C.steam, 7, false, [[1, 0.5]]);
    m.valve("hpv", 748, 148, "v", true, 7);
    tag("HP 主蒸気", 778, 27); dig("hpT", "°C", 842, 20, 68, 3);

    // 中圧・再熱蒸気(HRSG IP → ST IP) & 低圧蒸気(HRSG LP → ST LP)
    p([[1058, 186], [1058, 128], [820, 128], [820, 168]], C.reheat, 5, true, [[1, 0.5]]);
    hop(986, 128, "h", 5);
    p([[1130, 186], [1130, 146], [866, 146], [866, 158]], C.mix, 5, true, [[1, 0.55]]);
    hop(1058, 146, "h", 5); hop(986, 146, "h", 5);

    // 低温再熱(ST HP 排気 → HRSG)
    p([[748, 230], [748, 294], [944, 294]], C.reheat, 5, false, [[1, 0.65]]);
    tag("低温再熱", 756, 268); dig("crhT", "°C", 756, 302, 68, 3);

    // ST LP 排気 → 復水器
    p([[848, 246], [848, 462]], C.steam, 12, true);
    hop(848, 294, "v", 12); hop(848, 388, "v", 12);

    // 発電機 G-101 & 送電系統
    m.box(550, 174, 88, 60, null, 2.5);
    tag("G-101", 594, 184, "eq ca"); tag("発電機", 594, 206, "ca");
    p([[594, 174], [594, 68], [728, 68]], m.INK, 2.5); m.arrow(736, 68, "r", m.INK);
    m.box(646, 60, 16, 16, "#151715", 1.5); m.lamp("brk", 640, 42); tag("遮断器", 632, 42, "ra"); tag("系統", 696, 48);

    tag("合計出力", 534, 248); dig("gross", "MW", 534, 264, 82, 3);
    tag("送電端", 622, 248); dig("net", "MW", 622, 264, 82, 3);
    tag("総合効率", 534, 296); dig("eff", "%", 534, 312, 74, 3, 1);

    // SSS クラッチ
    m.box(656, 188, 42, 32, "#c8c5b5", 2);
    tag("SSS", 677, 197, "ca");
    m.lamp("sss", 666, 226);

    // 蒸気タービン ST-101(HP + IP/LP)
    m.raw('<path d="M720 184 L778 172 V236 L720 224 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    m.raw('<path d="M802 174 L894 152 V256 L802 234 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>');
    tag("HP", 749, 196, "ca"); tag("IP / LP", 848, 196, "ca");
    tag("ST出力", 812, 72); dig("stMW", "MW", 812, 88, 82, 3);

    // 復水器 CD-101 & 循環水
    m.box(742, 462, 164, 48, null, 2.5);
    tag("復水器 CD-101", 750, 465, "eq"); dig("vac", "kPa", 826, 484, 72, 3, 1);
    m.box(780, 510, 88, 20, "#c8c5b5", 2); note("ホットウェル", 824, 515, "ca");

    p([[548, 476], [742, 476]], C.cw, 6, false, [[0, 0.7]]); note("取水", 536, 484);
    m.pump(612, 476, 11, "r"); tag("CW-1", 612, 450, "ca"); m.lamp("cw0", 600, 492);
    p([[742, 498], [670, 498], [670, 534]], C.cw, 6, false, [[1, 0.6]]); m.arrow(670, 542, "d", C.cw); note("放水", 678, 526);
    tag("循環水", 548, 518);

    // 復水ポンプ CP → 給水ポンプ(右盤へ)
    p([[824, 530], [824, 578], [964, 578]], C.cond, 5, false, [[1, 0.2]]);
    m.pump(878, 578, 11, "r"); tag("CP", 878, 552, "ca"); m.lamp("cp", 866, 594);

    // ---------- 右盤: 排熱回収ボイラ HRSG (HP/IP/LP 三重圧再熱)・煙突・給水 ----------
    tag("排熱回収ボイラ HRSG", 928, 1, "sec");

    // 排気出口 → 煙突 STK-101(制御盤ミミック図記号・頂部煙突ダンパ・大気放出)
    p([[1176, 384], [1206, 384]], C.flue, 10);
    m.stack(1222, 224, 400, 24, 42, { inletY: 384, inletH: 10, outW: 8, outH: 36 });
    m.valve("stkd", 1222, 224, "v", false, 8);
    note("大気", 1222, 173, "ca");
    tag("ダンパ", 1222, 240, "ca");
    tag("STK-101", 1222, 286, "eq ca");
    tag("煙突", 1222, 310, "ca");
    m.raw('<path d="M1188 384 V418" stroke="#4a4e49" stroke-width="1" stroke-dasharray="3 2"/><circle cx="1188" cy="384" r="2.6" fill="' + m.INK + '"/>');
    tag("煙突温度", 1180, 418); dig("stkT", "°C", 1180, 434, 72, 3);
    m.strip("stkT", 1180, 460, 72, "0", "200", "°C");

    // HRSG ケーシング & 3 圧伝熱セクション(縦直交Uベンド管群・ヘッダ・排ガス流路・仕切)
    m.box(944, 224, 232, 226, "#c8c5b5", 2.5);
    // ケーシング内部: 排ガス流路帯・3圧仕切線・下部給水ヘッダ
    m.raw('<rect x="946" y="310" width="228" height="90" fill="#bebba9"/>'
      + '<path d="M946 310 H1174 M946 400 H1174" stroke="#858376" stroke-width="1"/>'
      + '<path d="M1022 226 V400 M1096 226 V400" stroke="#858376" stroke-width="1" stroke-dasharray="4 3"/>'
      + '<path d="M946 355 H1174" stroke="#7c6955" stroke-width="2" stroke-dasharray="6 6" opacity="0.55"/>'
      + '<path d="M962 351 L968 355 L962 359 M1036 351 L1042 355 L1036 359 M1110 351 L1116 355 L1110 359" fill="none" stroke="#7c6955" stroke-width="1.3" opacity="0.7"/>');
    // 3 圧伝熱管群(直交縦管＋Uベンド＋上下管寄せヘッダ)
    [984, 1059, 1134].forEach(function (cx, idx) {
      var col = [C.steam, C.reheat, C.mix][idx];
      var x0 = cx - 22, x1 = cx - 11, x2 = cx, x3 = cx + 11, x4 = cx + 22;
      m.raw('<path d="M' + x0 + ' 322 H' + x4 + ' M' + x0 + ' 388 H' + x4 + '" stroke="' + m.INK + '" stroke-width="2.4"/>'
        + '<path d="M' + x0 + ' 322 V388 M' + x1 + ' 322 V388 M' + x2 + ' 322 V388 M' + x3 + ' 322 V388 M' + x4 + ' 322 V388" stroke="' + col + '" stroke-width="2"/>'
        + '<path d="M' + x0 + ' 322 A5.5 5.5 0 0 1 ' + x1 + ' 322 M' + x2 + ' 322 A5.5 5.5 0 0 1 ' + x3 + ' 322 M' + x1 + ' 388 A5.5 5.5 0 0 0 ' + x2 + ' 388 M' + x3 + ' 388 A5.5 5.5 0 0 0 ' + x4 + ' 388" fill="none" stroke="' + col + '" stroke-width="1.8"/>');
    });
    // 3 圧ドラム(HP・IP・LP)
    m.drum(954, 186, 64, 26); tag("HP", 986, 192, "eq ca");
    m.drum(1026, 186, 64, 26); tag("IP", 1058, 192, "eq ca");
    m.drum(1098, 186, 64, 26); tag("LP", 1130, 192, "eq ca");
    p([[986, 212], [986, 224]], C.steam, 5);
    p([[1058, 212], [1058, 224]], C.reheat, 5);
    p([[1130, 212], [1130, 224]], C.mix, 5);

    // HP / IP / LP 計器列
    note("HP", 985, 232, "ca"); dig("hpP", "MPa", 948, 246, 72, 4, 2); dig("hpF", "kg/s", 948, 276, 72, 3);
    note("IP", 1059, 232, "ca"); dig("ipP", "MPa", 1024, 246, 70, 3, 2); dig("ipF", "kg/s", 1024, 276, 70, 3);
    note("LP", 1134, 232, "ca"); dig("lpP", "MPa", 1099, 246, 70, 3, 2); dig("lpF", "kg/s", 1099, 276, 70, 3);

    tag("回収熱", 1022, 418, "ra"); dig("hrsgMW", "MW", 1030, 414, 84, 3);

    // 給水ポンプ FWP-A/B → HRSG 節炭器
    p([[964, 548], [964, 616]], C.feed, 5);
    [548, 616].forEach(function (y, k) {
      p([[964, y], [1082, y]], C.feed, 5);
      m.pump(1018, y, 11, "r");
      m.check(1054, y, "r");
      tag(k ? "FWP-B" : "FWP-A", 1018, y - 26, "ca");
      m.lamp("fwp" + k, 1006, y + 16);
    });
    tag("給水ポンプ", 936, 496);
    p([[1082, 616], [1082, 450]], C.feed, 5, false, [[0, 0.55]]);
    tag("給水合計", 1106, 540); dig("fwTot", "kg/s", 1106, 556, 84, 3);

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
    host = document.getElementById("diagWrap");
    if (!host) return;
    host.classList.add("mm-wrap");
    host.innerHTML = '<div class="mm" id="gtccMimic"></div>';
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

    D.ambT = fd(cl(st.ambTempC || 0, -20, 60), 1);
    D.airF = f0(cl(st.airFlowKgS || 0, 0, 9999));
    V.igv = { pos: cl(st.igvFrac || 0, 0, 1) };
    D.igvp = f0(cl((st.igvFrac || 0) * 100, 0, 100));

    D.cP = fd(cl((st.compressorExitKPa || 0) / 1000, 0, 9.99), 2);
    D.cT = f0(cl(st.compressorExitC || 0, 0, 999));
    D.pr = fd(cl(st.pressureRatio || 1, 0, 50), 1);

    D.fuelF = fd(cl(st.fuelFlowKgS || 0, 0, 99.9), 1);
    D.fuelMW = f0(cl(st.fuelInputMW || 0, 0, 9999));
    V.fgv = (st.fuelFlowKgS || 0) > 0.01;
    V.fcv = { pos: cl((st.fuelFlowKgS || 0) / 35, 0, 1) };

    P.fire = !!st.ignited;
    D.tit = f0(cl(st.ignited ? st.titC : st.ambTempC, 0, 2000));
    Mm.tit = cl((st.ignited ? st.titC : st.ambTempC) / 1800, 0, 1);

    D.gtMW = f0(cl(st.gtPowerMW || 0, 0, 999));
    D.rpm = f0(cl(st.speedRpm || 0, 0, 4000));
    D.gtEta = fd(cl((st.gtEta || 0) * 100, 0, 99.9), 1);

    D.egt = f0(cl(st.exhaustTempC || 0, 0, 999));
    Mm.egt = cl((st.exhaustTempC || 0) / 900, 0, 1);
    D.exhF = f0(cl(st.exhaustFlowKgS || 0, 0, 9999));

    var oilOn = st.oilPumpOn || [true, false]; S.oil0 = !!oilOn[0]; S.oil1 = !!oilOn[1];   /* 潤滑油ポンプ表示は実状態に連動(従来は A 固定表示) */

    D.gross = f0(cl(st.grossMW || 0, 0, 999));
    D.net = f0(cl(st.netMW || 0, 0, 999));
    D.eff = fd(cl((st.ccEta || 0) * 100, 0, 99.9), 1);
    S.brk = !!st.synchronized;

    var stActive = !st.stTripped && !!(st.stRolling || st.stCoupled);
    S.sss = stActive;
    D.stMW = f0(cl(st.stPowerMW || 0, 0, 999));
    V.hpv = { pos: stActive ? cl((st.hpSteamFlowKgS || 0) / 120, 0, 1) : 0 };
    D.hpT = f0(cl(st.hpSteamTempC || 0, 0, 700));
    D.crhT = f0(cl(st.coldReheatTempC || 0, 0, 600));

    D.vac = fd(cl(st.condPressureKPa || 0, 0, 105), 1);
    S.cw0 = (st.cwEffFrac == null ? (st.cwFlowFrac || 0) : st.cwEffFrac) > 0.05;   /* 循環水表示は実効流量に連動(BWR の流量連動に合わせる。従来は常時点灯) */

    D.hpP = fd(cl(st.hpSteamPressureMPa || 0, 0, 25), 2);
    D.hpF = f0(cl(st.hpSteamFlowKgS || 0, 0, 999));
    D.ipP = fd(cl(st.ipSteamPressureMPa || 0, 0, 10), 2);
    D.ipF = f0(cl(st.ipSteamFlowKgS || 0, 0, 999));
    D.lpP = fd(cl(st.lpSteamPressureMPa || 0, 0, 5), 2);
    D.lpF = f0(cl(st.lpSteamFlowKgS || 0, 0, 999));
    D.stkT = f0(cl(st.stackTempC || 0, 0, 500));
    Mm.stkT = cl((st.stackTempC || 0) / 200, 0, 1);
    V.stkd = (st.exhaustFlowKgS || 0) > 1 || st.seq === "purge" || (st.speedRpm || 0) > 50;
    D.hrsgMW = f0(cl(st.hrsgRecoveredMW || 0, 0, 999));

    var fwTot = (st.hpSteamFlowKgS || 0) + (st.ipSteamFlowKgS || 0) + (st.lpSteamFlowKgS || 0);
    D.fwTot = f0(cl(fwTot, 0, 999));
    var fwRun = fwTot > 1;
    S.cp = fwRun || stActive;
    S.fwp0 = fwRun; S.fwp1 = fwRun && fwTot > 80;

    M.set({ d: D, m: Mm, s: S, v: V, p: P });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  window.GtccSysDiag = { update: update, fit: fit, W: W, H: H, mimic: function () { return M; } };
})();
