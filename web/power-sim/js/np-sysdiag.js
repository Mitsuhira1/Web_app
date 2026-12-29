/* 4〜7号機 (BN-800・CANDU 6・VVER-1200・GTHTR300) の系統盤。ほかの号機と同じ配管の盤 (js/mimic.js) で描く。
 * 左 = 原子炉・1次系 (各号機)、中と右 = 主蒸気・タービン・発電機・復水・給水 (4〜6号機で共通)。7号機はガスタービン直接サイクルなので全部独自。
 * 値はエンジンの getState() と、復水・給水系 (PPBopCommon.createFeedCond) のそのままの値。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var u = (/\/(bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname) || [])[1];
  var host = document.querySelector("#sysTab>.panel"); if (!u || !host) return;
  var W = 1264, H = 686, C = PPMimic.C, NA2 = "#8a5a9e", NA2C = "#a98cb8", HE = "#5b8fa8";
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { v = Math.round(v || 0); return String(v === 0 ? 0 : v); }
  function fd(v, d) { v = v || 0; return (Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v).toFixed(d); }

  // 直角に交わる配管 (どちらの端でもない所) に、上を通る方の縁を付ける
  function hops(m) {
    var S = m.seg, i, j, e = 2;
    for (i = 0; i < S.length; i++) for (j = i + 1; j < S.length; j++) {
      var a = S[i], b = S[j], ah = a[1] === a[3], bh = b[1] === b[3]; if (ah === bh) continue;
      var h = ah ? a : b, v = ah ? b : a, x = v[0], y = h[1];
      if (x > Math.min(h[0], h[2]) + e && x < Math.max(h[0], h[2]) - e && y > Math.min(v[1], v[3]) + e && y < Math.max(v[1], v[3]) - e) m.hop(x, y, bh ? "h" : "v", b[4]);
    }
  }
  function legend(m, x, y, rows) {
    rows.forEach(function (r, i) { m.raw('<path d="M' + x + " " + (y + i * 18) + " h26" + '" stroke="' + r[1] + '" stroke-width="6"/>'); m.note(r[0], x + 32, y - 5 + i * 18); });
  }
  function vessel(m, x, y, w, h, r) { m.raw('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>'); }

  // ---------- 主蒸気・タービン・発電機・復水・給水 (4〜6号機 共通) ----------
  function bop(m, o) {
    var p = m.pipe, tag = m.tag, dig = m.dig, i;
    tag("主蒸気・タービン", 648, 1, "sec"); tag("発電機・復水・給水", 956, 1, "sec");
    // 主蒸気 → 加減弁 → 高圧 → 湿分分離加熱 → 低圧 → 復水器
    p([[o.sx, 44], [724, 44], [724, 172]], C.steam, 7, false, [[0, 0.55]]);
    m.valve("cv", 724, 104, "v", true, 8); tag("加減弁", 742, 98);
    dig("msP", "MPa", 742, 24, 78, 4, 2); dig("msT", "°C", 828, 24, 66, 3); dig("msF", "t/h", 742, 54, 78, 4); 
    m.raw('<path d="M708 192 H980" stroke="' + m.INK + '" stroke-width="3"/>');
    m.raw('<path d="M708 172 L764 156 V228 L708 212 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("高圧", 737, 186, "ca");
    p([[752, 158], [752, 134], [788, 134]], C.reheat, 5); m.drum(788, 122, 84, 24); m.note(o.msr, 830, 129, "ca");
    p([[872, 134], [896, 134], [896, 150]], C.reheat, 5);
    m.raw('<path d="M836 168 L936 138 V246 L836 216 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("低圧", 888, 186, "ca");
    p([[886, 232], [886, 348]], C.steam, 12, true);
    // 発電機・遮断器
    m.box(980, 164, 90, 56, null, 2.5); tag("発電機", 1025, 186, "ca");
    p([[1025, 164], [1025, 72], [1206, 72]], m.INK, 2.5); m.arrow(1214, 72, "r", m.INK); m.box(1102, 64, 16, 16, "#151715", 1.5); m.lamp("brk", 1097, 46); tag("遮断器", 1088, 46, "ra"); tag("系統", 1172, 52);
    tag("電気出力", 1084, 164); dig("mw", "MW", 1084, 180, 86, 4); tag("回転数", 1176, 164); dig("rpm", "rpm", 1176, 180, 82, 4);
    // タービンバイパス
    p([[668, 44], [668, 372], [800, 372]], C.steam, 5, false, [[1, 0.55]]); m.valve("bp", 668, 290, "v", true, 8); tag(o.bp, 686, 284); dig("bp", "%", 686, 300, 60, 3);
    // 復水器・循環水
    m.box(800, 348, 176, 48, null, 2.5); tag("復水器", 808, 354); dig("vac", "kPa", 886, 366, 82, 3, 1);
    m.box(842, 396, 92, 20, "#c8c5b5", 2); m.note("ホットウェル", 888, 401, "ca"); dig("hw", "mm", 746, 408, 88, 4);
    var n = o.cw, step = n > 3 ? 44 : 46, rx = n > 3 ? 1236 : 1244, x0 = rx - (n - 1) * step;
    p([[rx, 430], [x0, 430]], C.cw, 5); p([[rx, 362], [976, 362]], C.cw, 5, false, [[0, 0.72]]);
    for (i = 0; i < n; i++) { var cx = x0 + i * step; p([[cx, 430], [cx, 362]], C.cw, 5); m.pump(cx, 398, 10, "u"); m.lamp("cw" + i, cx - 12, 442); }
    tag("循環水", x0 - 6, 336); m.note("取水", x0 - 12, 425, "ra");
    p([[976, 384], [1034, 384], [1034, 424]], C.cw, 5); m.arrow(1034, 432, "d", C.cw); m.note("放水", 1034, 436, "ca");
    // 復水ポンプ → 低圧給水加熱器 → 脱気器
    p([[888, 416], [888, 492], [950, 492]], C.cond, 5, false, [[1, 0.5]]); p([[950, 462], [950, 522]], C.cond, 5); p([[1036, 462], [1036, 522]], C.cond, 5);
    for (i = 0; i < 3; i++) { p([[950, 462 + i * 30], [1036, 462 + i * 30]], C.cond, 5); m.pump(976, 462 + i * 30, 10, "r"); m.lamp("cp" + i, 992, 472 + i * 30); }
    tag("復水ポンプ", 944, 434, ""); p([[1036, 492], [1216, 492], [1216, 546]], C.cond, 5); m.box(1066, 480, 104, 24, "#c8c5b5", 2); m.note("低圧給水加熱器", 1118, 487, "ca");
    m.drum(1100, 546, 148, 30); tag("脱気器", 1152, 528, "ca"); dig("da", "m", 1138, 550, 72, 3, 2);
    // 給水ポンプ → 高圧給水加熱器 → 蒸気発生器
    p([[1174, 576], [1174, 664]], C.feed, 5); p([[1080, 604], [1080, 664]], C.feed, 5);
    for (i = 0; i < 3; i++) { p([[1174, 604 + i * 30], [1080, 604 + i * 30]], C.feed, 5); m.pump(1150, 604 + i * 30, 10, "l"); m.lamp("fp" + i, 1106, 584 + i * 30); }
    tag("給水ポンプ", 1256, 628, "ra");
    p([[1080, 634], [o.fx, 634]], C.feed, 6, false, [[0, 0.4], [0, 0.93]]); m.box(930, 622, 108, 24, "#c8c5b5", 2); m.note("高圧給水加熱器", 984, 629, "ca");
    m.valve("fv", 860, 634, "h", true, 8); tag("給水調節弁", 860, 600, "ca"); dig("ff", "t/h", 740, 596, 80, 4); dig("ft", "°C", 740, 650, 66, 3); 
  }
  function bopSet(o, g, fc, x) {
    var D = o.d, V = o.v, S = o.s, i;
    D.msP = fd(cl(g.steamP, 0, 99), 2); D.msT = f0(cl(g.steamT, 0, 999)); D.msF = f0(cl(g.steamFlow * 3.6, 0, 9999)); V.cv = { pos: cl(x.cv, 0, 1) };
    D.mw = f0(g.elecMW); D.rpm = f0(g.rpm); S.brk = !!g.brk; V.bp = { pos: cl(x.bp, 0, 1) }; D.bp = f0(x.bp * 100); D.vac = fd(cl(g.vacuum, 0, 101.3), 1);
    D.ff = f0(cl(g.feedFlow * 3.6, 0, 9999)); D.ft = f0(x.ft); V.fv = { pos: cl(x.fv, 0, 1) };
    for (i = 0; i < 3; i++) S["fp" + i] = i < x.fp;
    if (fc) { D.hw = f0(fc.hw.level); D.da = fd(fc.da.level, 2); fc.cp.forEach(function (c, k) { S["cp" + k] = !!c.run; }); fc.cond.cw.forEach(function (c, k) { S["cw" + k] = !!c.run; }); }
  }

  var U = {};
  // ==================== 4号機 BN-800 ====================
  U.bn800 = {
    sim: function () { return window.bn800Sim && window.bn800Sim(); }, bop: function () { return window.__b7bop; },
    build: function () {
      var m = PPMimic(W, H, { seams: [640, 948] }), p = m.pipe, tag = m.tag, dig = m.dig, i;
      tag("原子炉・1次系 (プール型)・2次系 Na", 8, 1, "sec");
      m.under('<rect x="16" y="40" width="262" height="600" rx="26" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>'); m.under('<path d="M17 84 H277" stroke="' + m.INK + '" stroke-width="1.5"/>');
      tag("カバーガス Ar", 30, 56); dig("cg", "kPa", 116, 52, 78, 3, 1);
      m.box(44, 440, 84, 92, "#d9b36a", 2.5); tag("炉心", 86, 448, "ca"); dig("pw", "%", 50, 470, 72, 4, 1); dig("mwt", "MW", 50, 498, 72, 4);
      p([[86, 440], [86, 120], [158, 120], [158, 430]], C.hot, 7, false, [[0, 0.4], [1, 0.2]]);
      p([[258, 194], [258, 600], [86, 600], [86, 532]], C.cool, 7, false, [[1, 0.5]]);
      tag("上部プレナム", 26, 96); dig("to", "°C", 118, 88, 62, 3); tag("液位", 24, 178); dig("lv", "mm", 19, 196, 61, 4);
      tag("圧力プレナム", 80, 612); dig("ti", "°C", 184, 608, 66, 3);
      for (i = 0; i < 3; i++) {
        var y = 150 + i * 150;
        p([[158, y - 20], [186, y - 20]], C.hot, 5); p([[204, y + 30], [204, y + 44], [258, y + 44]], C.cool, 5);
        if (i < 2) { p([[384, y - 14], [384, y - 50]], NA2, 4); p([[418, y + 40], [418, y - 50]], NA2C, 4); }   // 主管より先に描く。冷えた Na は高温側の主管をまたいで低温側(2 次ポンプの吸込側)へ戻る
        p([[222, y - 14], [470, y - 14]], NA2, 5, false, [[0, 0.3]]); p([[470, y + 40], [300, y + 40], [300, y + 12], [222, y + 12]], NA2C, 5, false, [[0, 0.75]]);
        m.box(186, y - 30, 36, 60, "#c8c5b5", 2); tag("IHX-" + (i + 1), 204, y - 6, "ca");
        m.pump(232, y + 44, 10, "r"); m.lamp("p1" + i, 172, y + 58); tag("ГЦН-1-" + (i + 1), 200, y + 58);
        m.pump(394, y + 40, 11, "l"); m.lamp("p2" + i, 412, y + 58); tag("ГЦН-2-" + (i + 1), 404, y + 57, "ra");
        dig("sh" + i, "°C", 300, y - 44, 62, 3); dig("sc" + i, "°C", 306, y + 6, 62, 3);
        m.valve("iso" + i, 446, y - 14, "h", false, 8);
        m.box(470, y - 42, 88, 102, null, 2.5); tag("SG-" + (i + 1), 514, y - 36, "ca"); dig("q" + i, "MW", 476, y - 18, 76, 3); m.note("水素", 478, y + 9); dig("h" + i, "ppm", 476, y + 24, 76, 3, 2);
        p([[558, y - 26], [600, y - 26]], C.steam, 5); p([[626, y + 42], [558, y + 42]], C.feed, 5);
        if (i < 2) { m.box(370, y - 72, 62, 24, "#c8c5b5", 2); tag("AHX-" + (i + 1), 401, y - 66, "ca"); m.lamp("ahx" + i, 440, y - 66); }
      }
      p([[600, 424], [600, 44], [640, 44]], C.steam, 7, false, [[0, 0.75]]); p([[626, 634], [626, 192]], C.feed, 5, false, [[0, 0.2]]);
      bop(m, { sx: 640, fx: 626, bp: "БРУ-К", msr: "蒸気加熱器", cw: 3 });
      legend(m, 300, 560, [["1次 Na (高温)", C.hot], ["1次 Na (低温)", C.cool], ["2次 Na (高温)", NA2], ["2次 Na (低温)", NA2C], ["主蒸気", C.steam]]); legend(m, 430, 560, [["再熱蒸気", C.reheat], ["給水", C.feed], ["復水", C.cond], ["循環水", C.cw]]);
      return m;
    },
    set: function (o, g, fc) {
      var D = o.d, S = o.s, i; D.cg = fd(g.coverGasMPa * 1000, 1); D.pw = fd(g.powerFrac * 100, 1); D.mwt = f0(g.thermalMW); D.to = f0(g.tOut); D.ti = f0(g.tIn); D.lv = f0(g.naLevelMm);
      for (i = 0; i < 3; i++) { S["p1" + i] = g.pumpOn[i]; S["p2" + i] = g.pump2On[i]; D["sh" + i] = f0(g.secHot[i]); D["sc" + i] = f0(g.secCold[i]); D["q" + i] = f0(g.qSgLoop[i]); D["h" + i] = fd(cl(g.h2Sg[i], 0, 9.99), 2); o.v["iso" + i] = !g.sgIsolated[i]; if (i < 2) S["ahx" + i] = g.ahx[i]; }
      bopSet(o, g, fc, { cv: g.tv, bp: g.bypass, ft: g.feedT == null ? 210 : g.feedT, fv: g.feedValve, fp: g.feedOn });
    }
  };
  // ==================== 5号機 CANDU 6 ====================
  U.candu6 = {
    sim: function () { return window.candu6Sim && window.candu6Sim(); }, bop: function () { return window.__c8bop; },
    build: function () {
      var m = PPMimic(W, H, { seams: [640, 948] }), p = m.pipe, tag = m.tag, dig = m.dig;
      tag("原子炉・1次系 (重水)・減速材", 8, 1, "sec");
      // SG の並び: 左端 SG-1・3、右端 SG-2・4。1 ループ = SG-1・HTP-1 → 炉心 → SG-2・HTP-2 → 炉心 (8 の字)
      // [番号, 中心 x, 高温側 x, 低温側 x, 高温側 y, 低温側 y, 炉心の端 x]
      p([[176, 480], [176, 560], [96, 560], [96, 420]], C.cw, 4);   // 停止時冷却(1 次系の管より先に描く)
      [[1, 60, 44, 76, 400, 420, 216], [3, 160, 144, 176, 460, 480, 216], [2, 556, 572, 540, 420, 400, 392], [4, 456, 472, 440, 480, 460, 392]].forEach(function (s) {
        var cx = s[1], k = s[0] - 1, L = s[6] === 216;
        p([[s[6], s[4]], [s[2], s[4]], [s[2], 240]], C.hot, 6, false, [[1, 0.3]]);
        p([[s[3], 240], [s[3], s[5]], [s[6], s[5]]], C.cool, 6, false, [[0, 0.55]]);
        p([[cx, 112], [cx, 88]], C.steam, 5); p([[cx + 40, 64], [cx + 40, 140], [cx + 30, 140]], C.feed, 4);
        m.box(cx - 30, 112, 60, 128, null, 2.5); tag("SG-" + s[0], cx, 118, "ca"); dig("l" + k, "m", cx - 27, 150, 54, 3, 2); dig("q" + k, "MW", cx - 27, 180, 54, 3);
        m.pump(s[3], 286, 11, "d"); tag("HTP-" + s[0], L ? s[3] + 16 : s[3] - 16, 272, L ? "" : "ra"); m.lamp("p" + k, L ? s[3] + 18 : s[3] - 42, 290);
      });
      p([[60, 88], [606, 88], [606, 44], [640, 44]], C.steam, 7, false, [[0, 0.62]]); p([[626, 634], [626, 64], [100, 64]], C.feed, 5, false, [[0, 0.3], [1, 0.4]]);
      // カランドリア
      m.box(216, 376, 176, 130, "#cfd8d6", 2.5); [[400, C.hot], [420, C.hot], [460, C.hot], [480, C.hot]].forEach(function (r) { m.raw('<path d="M217 ' + r[0] + ' H391" stroke="' + r[1] + '" stroke-width="5"/><path d="M217 ' + (r[0] - 5) + " H391 M217 " + (r[0] + 5) + ' H391" stroke="' + m.INK + '" stroke-width="0.8"/>'); });
      tag("カランドリア", 304, 358, "ca"); dig("pw", "%", 222, 429, 72, 4, 1); dig("mwt", "MW", 302, 429, 80, 4);
      tag("出口ヘッダ", 316, 260); dig("to", "°C", 316, 277, 60, 3); tag("入口ヘッダ", 316, 306); dig("ti", "°C", 316, 323, 60, 3);
      // 加圧器
      p([[298, 236], [298, 330], [144, 330]], C.hot, 4); vessel(m, 280, 118, 36, 118, 16); tag("加圧器", 298, 100, "ca"); dig("pp", "MPa", 324, 140, 78, 4, 2); dig("pl", "%", 324, 168, 62, 3); m.pilot("ht", 294, 214, "a");
      // 停止系・ゾーン制御
      tag("停止棒 SDS1", 246, 130, "ca"); m.pilot("s1", 241, 148, "r"); tag("毒物注入 SDS2", 246, 174, "ca"); m.pilot("s2", 241, 192, "r"); tag("ゾーン水位", 324, 197); dig("lz", "%", 324, 214, 62, 3);
      // 減速材
      p([[244, 506], [244, 590], [364, 590], [364, 506]], C.water, 5, false, [[0, 0.4], [2, 0.6]]); m.pump(270, 590, 10, "r"); m.box(296, 578, 50, 24, "#c8c5b5", 2); m.note("熱交換器", 321, 585, "ca"); tag("減速材 (重水)", 256, 534); dig("tm", "°C", 256, 552, 70, 3, 1);
      // 停止時冷却
      m.box(118, 548, 40, 24, "#c8c5b5", 2); m.note("SDC", 138, 555, "ca"); m.lamp("sdc", 124, 580); tag("停止時冷却", 138, 598, "ca");
      bop(m, { sx: 640, fx: 626, bp: "CSDV", msr: "湿分分離再熱器", cw: 3 });
      legend(m, 402, 546, [["1次 重水 (高温)", C.hot], ["1次 重水 (低温)", C.cool], ["減速材", C.water], ["主蒸気", C.steam], ["再熱蒸気", C.reheat]]); legend(m, 530, 546, [["給水", C.feed], ["復水", C.cond], ["循環水", C.cw]]);
      return m;
    },
    set: function (o, g, fc) {
      var D = o.d, S = o.s, i; for (i = 0; i < 4; i++) { D["l" + i] = fd(g.sgLevel[i], 2); D["q" + i] = f0(g.qSg[i]); S["p" + i] = g.pumpOn[i]; }
      D.pw = fd(g.powerFrac * 100, 1); D.mwt = f0(g.thermalMW); D.to = f0(g.tOut); D.ti = f0(g.tIn); D.pp = fd(g.htP, 2); D.pl = f0(g.pzrLevel * 100); D.lz = f0(g.lzc * 100); D.tm = fd(g.tMod, 1); S.sdc = g.sdcOn;
      o.p.s1 = g.sds1Tripped; o.p.s2 = g.sds2Tripped; o.p.ht = g.pzrHeater > 0.01;
      var fv = 0; g.feedValve.forEach(function (v) { fv += v / 4; });
      bopSet(o, g, fc, { cv: g.gv, bp: g.csdv, ft: g.feedT == null ? 187 : g.feedT, fv: fv, fp: g.feedPumps });
    }
  };
  // ==================== 6号機 VVER-1200 ====================
  U.vver1200 = {
    sim: function () { return window.vverSim && window.vverSim(); }, bop: function () { return window.__v9bop; },
    build: function () {
      var m = PPMimic(W, H, { seams: [640, 948] }), p = m.pipe, tag = m.tag, dig = m.dig, i;
      tag("原子炉・1次系・蒸気発生器", 8, 1, "sec");
      p([[230, 512], [230, 634], [114, 634], [114, 466]], C.cw, 4, false, [[2, 0.5]]);   // 余熱除去(1 次系の管より先に描く)
      p([[140, 300], [230, 300]], C.hot, 8, false, [[0, 0.45]]); p([[230, 122], [230, 512]], C.hot, 8); p([[262, 170], [262, 560]], C.cool, 8); p([[262, 396], [140, 396]], C.cool, 8, false, [[0, 0.75]]);
      p([[78, 196], [78, 224], [230, 224]], C.hot, 5); vessel(m, 60, 86, 36, 110, 16); tag("加圧器", 78, 70, "ca"); dig("pp", "MPa", 104, 92, 80, 4, 2); dig("pl", "%", 104, 120, 64, 3); tag("ヒータ", 104, 150); m.pilot("ht", 150, 151, "a"); tag("スプレイ弁", 104, 168); m.pilot("sp", 168, 169, "r");
      vessel(m, 40, 250, 100, 216, 34); m.box(56, 316, 68, 100, "#d9b36a", 2); tag("原子炉", 90, 264, "ca"); tag("炉心", 90, 322, "ca"); dig("pw", "%", 58, 342, 64, 4, 1); dig("mwt", "MW", 58, 370, 64, 4);
      tag("炉出口", 146, 246); dig("to", "°C", 146, 264, 70, 3, 1); tag("炉入口", 146, 406); dig("ti", "°C", 146, 424, 70, 3, 1); tag("ホウ酸", 146, 338); dig("bo", "g/kg", 146, 356, 78, 3, 2);
      for (i = 0; i < 4; i++) {
        var y = 108 + i * 130;
        p([[230, y + 14], [344, y + 14]], C.hot, 6, false, [[0, 0.72]]); p([[414, y + 34], [414, y + 62], [262, y + 62]], C.cool, 6, false, [[1, 0.35]]);
        p([[450, y], [450, y - 20], [566, y - 20]], C.steam, 5); p([[626, y + 18], [494, y + 18]], C.feed, 5);
        m.drum(344, y, 150, 34); dig("l" + i, "m", 356, y + 6, 58, 3, 2); dig("q" + i, "MW", 420, y + 6, 62, 3); tag("ПГ-" + (i + 1), 350, y - 14);
        m.pump(320, y + 62, 11, "l"); tag("ГЦН-" + (i + 1), 338, y + 70); m.lamp("p" + i, 388, y + 71);
        m.valve("ms" + i, 524, y - 20, "h", false, 7); if (i === 0) tag("БЗОК", 512, y - 10);
        p([[476, y - 20], [476, y - 34]], C.steam, 4); m.valve("ba" + i, 476, y - 34, "v", true, 6); 
      }
      tag("БРУ-А", 456, 60, "ra");
      p([[566, 478], [566, 44], [640, 44]], C.steam, 7, false, [[0, 0.6]]); p([[626, 634], [626, 126]], C.feed, 5, false, [[0, 0.12]]);
      // 受動熱除去 СПОТ (主蒸気 → 空冷器)
      p([[566, 44], [408, 44]], C.steam, 4); m.box(296, 32, 112, 24, "#c8c5b5", 2); tag("СПОТ 空冷器", 352, 38, "ca"); m.lamp("spot", 262, 39);
      // 蓄圧注入 ГЕ・余熱除去
      p([[66, 560], [66, 466]], C.eccs, 5, false, [[0, 0.75]]); m.valve("ge", 66, 520, "v", false, 7); m.box(36, 560, 60, 54, null, 2.5); tag("ГЕ ×4", 66, 566, "ca"); dig("ge", "%", 40, 586, 52, 3);
      m.pump(192, 634, 10, "l"); m.lamp("rhr", 176, 652); m.box(128, 622, 40, 24, "#c8c5b5", 2); m.note("冷却器", 148, 629, "ca"); tag("余熱除去", 128, 604);
      bop(m, { sx: 640, fx: 626, bp: "БРУ-К", msr: "湿分分離加熱器", cw: 4 });
      legend(m, 284, 602, [["1次 (高温)", C.hot], ["1次 (低温)", C.cool], ["主蒸気", C.steam], ["再熱蒸気", C.reheat]]); legend(m, 392, 602, [["給水", C.feed], ["復水", C.cond], ["循環水・余熱除去", C.cw], ["蓄圧注入", C.eccs]]);
      return m;
    },
    set: function (o, g, fc) {
      var D = o.d, S = o.s, V = o.v, i, fv = 0, ge = 0;
      for (i = 0; i < 4; i++) { D["l" + i] = fd(g.sgLevel[i], 2); D["q" + i] = f0(g.qSg[i]); S["p" + i] = g.pumpOn[i]; V["ms" + i] = g.msiv[i]; V["ba" + i] = { pos: g.bruA[i] }; fv += g.feedValve[i] / 4; ge += g.ge[i] / 4; }
      D.pp = fd(g.p1, 2); D.pl = f0(g.pzrLevel * 100); o.p.ht = g.pzrHeater > 0.01; o.p.sp = g.pzrSpray > 0.01; D.pw = fd(g.powerFrac * 100, 1); D.mwt = f0(g.thermalMW); D.to = fd(g.tOut, 1); D.ti = fd(g.tIn, 1); D.bo = fd(g.boron, 2);
      S.spot = g.spot; V.ge = !g.geIso; D.ge = f0(ge * 100); S.rhr = g.rhrOn;
      bopSet(o, g, fc, { cv: g.gv, bp: g.bruK, ft: g.feedT == null ? 225 : g.feedT, fv: fv, fp: g.feedPumps });
    }
  };
  // ==================== 7号機 GTHTR300 ====================
  U.gthtr300 = {
    sim: function () { return window.gthtrSim && window.gthtrSim(); }, bop: function () { return null; },
    build: function () {
      var m = PPMimic(W, H, { seams: [392, 948] }), p = m.pipe, tag = m.tag, dig = m.dig, i;
      p([[904, 440], [1040, 440]], HE, 5, false, [[0, 0.75]]);
      tag("原子炉・炉容器冷却", 8, 1, "sec"); tag("ガスタービン・再生器・前置冷却器", 400, 1, "sec"); tag("発電機・ヘリウム貯蔵", 956, 1, "sec");
      // 原子炉 (受動の炉容器冷却パネルが囲む)
      m.under('<path d="M84 150 H92 V508 H84 Z M268 150 H276 V508 H268 Z" fill="none" stroke="' + C.cw + '" stroke-width="3"/>');
      p([[88, 150], [88, 104], [272, 104], [272, 150]], C.cw, 4, false, [[1, 0.12]]); p([[200, 90], [288, 90], [288, 522], [88, 522], [88, 508]], C.cw, 4, true, [[1, 0.35]]); p([[272, 522], [272, 508]], C.cw, 4, true); m.hop(288, 330, "v", 4); m.hop(288, 460, "v", 4); m.hop(150, 522, "h", 4); m.hop(210, 522, "h", 4); m.box(140, 82, 80, 30, "#c8c5b5", 2); m.note("空気冷却器", 180, 92, "ca"); tag("炉容器冷却 VCS", 24, 60); dig("vcs", "MW", 128, 56, 78, 3, 2); 
      vessel(m, 108, 160, 144, 340, 40); m.box(136, 226, 88, 222, "#8d8f8a", 2); m.box(158, 226, 44, 222, "#d9b36a", 2); tag("原子炉", 180, 174, "ca"); tag("炉心", 180, 206, "ca");
      dig("pw", "%", 140, 236, 80, 4, 1); dig("mwt", "MW", 140, 264, 80, 3); m.note("燃料 最高", 180, 294, "ca"); dig("tf", "°C", 140, 309, 80, 4); m.note("黒鉛 平均", 180, 340, "ca"); dig("tg", "°C", 140, 355, 80, 4); m.note("圧力", 180, 386, "ca"); dig("pr", "MPa", 140, 401, 80, 3, 2);
      tag("制御棒", 28, 186); dig("ri", "%", 20, 202, 58, 3); tag("後備停止", 24, 236); m.pilot("rss", 44, 254, "r");
      // 停止時冷却
      p([[150, 500], [150, 584], [210, 584], [210, 500]], HE, 5, false, [[0, 0.5]]); m.pump(180, 584, 11, "r"); m.lamp("scs", 170, 602); tag("停止時冷却 SCS", 180, 620, "ca");
      // 主冷却系: 炉心 → タービン → 再生器 → 前置冷却器 → 圧縮機 → 再生器 → 炉心
      p([[252, 330], [446, 330], [446, 206]], C.steam, 8, false, [[0, 0.62]]); tag("炉出口", 300, 276); dig("to", "°C", 300, 294, 66, 3);
      p([[252, 460], [400, 460], [400, 560], [606, 560], [606, 456]], C.reheat, 7, false, [[1, 0.5], [2, 0.6]].slice(1)); tag("炉入口", 300, 474); dig("ti", "°C", 300, 492, 66, 3);
      p([[516, 222], [516, 376]], C.mix, 8, false, [[0, 0.35]]); dig("tt", "°C", 528, 330, 66, 3);
      p([[516, 456], [516, 508], [736, 508]], C.feed, 7, false, [[1, 0.65]]); dig("rh", "°C", 628, 476, 66, 3);
      p([[856, 508], [904, 508], [904, 286], [620, 286], [620, 220]], C.cool, 7, false, [[2, 0.4]]); dig("ci", "°C", 700, 296, 70, 3, 1);
      p([[680, 196], [680, 356], [606, 356], [606, 376]], C.cond, 7, false, [[0, 0.7]]); dig("co", "°C", 604, 322, 62, 3);
      m.box(480, 376, 170, 80, null, 2.5); m.raw('<path d="M496 416 H634" stroke="' + m.INK + '" stroke-width="1.2" stroke-dasharray="6 4"/>'); tag("再生熱交換器", 565, 396, "ca"); dig("qr", "MW", 526, 424, 78, 4);
      m.box(736, 480, 120, 56, null, 2.5); tag("前置冷却器", 796, 486, "ca"); dig("qp", "MW", 758, 506, 76, 3);
      for (i = 0; i < 4; i++) { var fx = 741 + i * 37; p([[fx, 616], [fx, 540]], C.air, 5); m.pump(fx, 584, 10, "u"); m.lamp("fan" + i, fx - 12, 622); }
      p([[741, 616], [872, 616]], C.air, 5, false, [[0, 0.88]].slice(1)); m.arrow(858, 616, "l", C.air); m.note("大気", 882, 610); tag("送風機", 700, 578, "ra"); 
      // 軸: タービン - 圧縮機 - 発電機
      m.raw('<path d="M430 160 H980" stroke="' + m.INK + '" stroke-width="3"/>');
      m.raw('<path d="M434 128 L530 88 V232 L434 192 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2"/>'); p([[446, 206], [446, 196]], C.steam, 8); tag("ガスタービン", 484, 142, "ca"); m.note("6 段", 484, 164, "ca");
      m.raw('<path d="M600 88 L696 124 V196 L600 232 Z" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2"/>'); tag("圧縮機", 646, 142, "ca"); m.note("20 段", 646, 164, "ca");
      tag("タービン仕事", 430, 40); dig("wt", "MW", 430, 58, 78, 3); tag("圧縮機仕事", 604, 40); dig("wc", "MW", 604, 58, 78, 3);
      // バイパス (圧縮機出口 → 前置冷却器入口)
      p([[680, 332], [796, 332], [796, 480]], C.cond, 5, false, [[0, 0.3]]); m.valve("by", 796, 410, "v", true, 8); tag("バイパス弁", 814, 396); dig("by", "%", 814, 414, 60, 3);
      tag("主流量", 300, 354); dig("fl", "kg/s", 300, 372, 80, 3);
      // 発電機
      m.box(980, 132, 96, 58, null, 2.5); tag("発電機", 1028, 154, "ca"); p([[1028, 132], [1028, 72], [1206, 72]], m.INK, 2.5); m.arrow(1214, 72, "r", m.INK); m.box(1102, 64, 16, 16, "#151715", 1.5); m.lamp("brk", 1097, 46); tag("遮断器", 1088, 46, "ra"); tag("系統", 1172, 52);
      tag("電気出力", 1090, 134); dig("mw", "MW", 1090, 152, 80, 3); tag("回転数", 1176, 134); dig("rpm", "rpm", 1176, 152, 82, 4); tag("起動装置 SFC", 980, 206); m.lamp("sfc", 1062, 207);
      // ヘリウム在庫
      m.valve("iv", 968, 440, "h", true, 8); m.box(1040, 396, 150, 92, null, 2.5); tag("ヘリウム貯蔵タンク", 1115, 402, "ca"); dig("tk", "%", 1078, 424, 74, 3); tag("主系統 在庫量", 1040, 506); dig("in", "%", 1126, 502, 64, 3); 
      legend(m, 980, 560, [["炉出口 He", C.steam], ["タービン出口 He", C.mix], ["再生器 低圧側出口", C.feed], ["圧縮機入口 He", C.cool], ["圧縮機出口 He", C.cond], ["炉入口 He", C.reheat]]);
      legend(m, 1130, 560, [["冷却空気", C.air], ["炉容器冷却", C.cw], ["He 補助系", HE]]);
      return m;
    },
    set: function (o, g) {
      var D = o.d, S = o.s, i;
      D.vcs = fd(g.vcsMW, 2); D.pw = fd(g.powerFrac * 100, 1); D.mwt = f0(g.thermalMW); D.tf = f0(g.tFuel); D.tg = f0(g.tGraph); D.pr = fd(g.p, 2); D.ri = f0(g.rodIn * 100); o.p.rss = g.rssTripped; S.scs = g.scs;
      D.to = f0(g.tCoreOut); D.ti = f0(g.tCoreIn); D.tt = f0(g.tTurbOut); D.rh = f0(g.tRecOut); D.ci = fd(g.tCompIn, 1); D.co = f0(g.tCompOut); D.fl = f0(g.flow); D.qr = f0(g.flowMain * 5.193 * Math.max(0, g.tRecHp - g.tCompOut) / 1000); D.qp = f0(g.qPrecool);
      for (i = 0; i < 4; i++) S["fan" + i] = g.fanOn[i];
      D.wt = f0(g.wT); D.wc = f0(g.wC); o.v.by = { pos: g.bypass }; D.by = f0(g.bypass * 100); D.mw = f0(g.elecMW); D.rpm = f0(g.rpm); S.brk = g.brk; S.sfc = g.sfc; D.tk = f0(g.tank / 1.5 * 100); D.in = f0(g.inv * 100); o.v.iv = { pos: Math.abs(g.inv - g.invTarget) > 0.005 ? 0.5 : 0 };
    }
  };

  var A = U[u], M = A.build(); hops(M);
  host.classList.add("mm-wrap"); host.innerHTML = '<div class="mm" id="npMimic"></div>';
  var inner = host.firstChild; inner.innerHTML = M.html(); M.bind(inner);
  function fit() { var cw = host.clientWidth, ch = host.clientHeight; if (!cw || !ch) return; var k = PPMimic.fitK(cw, ch, W, H); inner.style.transform = "translate(" + Math.max(0, (cw - W * k) / 2).toFixed(1) + "px," + Math.max(0, (ch - H * k) / 2).toFixed(1) + "px) scale(" + k.toFixed(4) + ")"; }
  fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(host);
  window.NPSysDiag = { fit: fit };
  setInterval(function () {
    if (!host.offsetParent) return; var s = A.sim(); if (!s) return; var o = { d: {}, m: {}, s: {}, v: {}, p: {} }, b = A.bop();
    A.set(o, s.getState(), b && b.fc && (b.fc.state || b.fc)); M.set(o);
  }, 250);
})();
